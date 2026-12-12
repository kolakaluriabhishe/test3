import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { dispatchHospitalNotification } from '@/lib/notifications'

export interface AppointmentChatMessage {
  id: string
  appointment_id: string
  sender_id: string
  sender_role: 'doctor' | 'user'
  sender_name: string
  content: string
  created_at: string
}

const FALLBACK_CHAT_FILE = path.join(
  os.tmpdir(),
  'lifecare-appointment-chats.json'
)
const memoryChats = new Map<string, AppointmentChatMessage[]>()

async function readFallbackStore(): Promise<
  Record<string, AppointmentChatMessage[]>
> {
  try {
    const raw = await fs.readFile(FALLBACK_CHAT_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null ? parsed : {}
  } catch {
    return {}
  }
}

async function writeFallbackStore(
  data: Record<string, AppointmentChatMessage[]>
) {
  try {
    await fs.writeFile(
      FALLBACK_CHAT_FILE,
      JSON.stringify(data, null, 2),
      'utf8'
    )
  } catch (err) {
    console.warn('[ChatFallback] Write error:', err)
  }
}

async function authorizeParticipant(appointmentId: string) {
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub

  if (!userId) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }

  const [{ data: profile }, { data: appointment }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, role, full_name')
      .eq('id', userId)
      .single(),
    supabase
      .from('appointments')
      .select('id, patient_id, doctor_id, status, room_id')
      .eq('id', appointmentId)
      .single(),
  ])

  if (!appointment) {
    return {
      error: NextResponse.json(
        { error: 'Appointment not found' },
        { status: 404 }
      ),
    }
  }

  const isDoctor = profile?.role === 'doctor'
  const isParticipant =
    appointment.patient_id === userId ||
    appointment.doctor_id === userId ||
    isDoctor

  if (!isParticipant) {
    return {
      error: NextResponse.json(
        { error: 'Only appointment participants can access this chat' },
        { status: 403 }
      ),
    }
  }

  return { supabase, userId, profile, appointment }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ appointmentId: string }> }
) {
  const { appointmentId } = await context.params
  const auth = await authorizeParticipant(appointmentId)
  if (auth.error) return auth.error

  // 1. Try reading from Supabase appointment_messages table if present
  try {
    const { data, error } = await auth.supabase
      .from('appointment_messages' as never)
      .select('*')
      .eq('appointment_id', appointmentId)
      .order('created_at', { ascending: true })

    if (!error && Array.isArray(data)) {
      return NextResponse.json({ messages: data })
    }
  } catch {
    // Table may not exist yet; use fallback
  }

  // 2. Fallback store
  const store = await readFallbackStore()
  const msgs = store[appointmentId] || memoryChats.get(appointmentId) || []
  return NextResponse.json({ messages: msgs })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ appointmentId: string }> }
) {
  const { appointmentId } = await context.params
  const auth = await authorizeParticipant(appointmentId)
  if (auth.error) return auth.error

  const { appointment, profile, userId, supabase } = auth

  if (!['pending', 'accepted'].includes(appointment.status)) {
    return NextResponse.json(
      {
        error: `Chat is closed because this appointment is ${appointment.status}.`,
      },
      { status: 400 }
    )
  }

  const body = await req.json()
  const content = typeof body?.content === 'string' ? body.content.trim() : ''
  if (!content) {
    return NextResponse.json(
      { error: 'Message cannot be empty' },
      { status: 400 }
    )
  }

  const senderRole: 'doctor' | 'user' =
    profile?.role === 'doctor' ? 'doctor' : 'user'
  const senderName =
    profile?.full_name || (senderRole === 'doctor' ? 'Doctor' : 'Patient')

  let savedMessage: AppointmentChatMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    appointment_id: appointmentId,
    sender_id: userId,
    sender_role: senderRole,
    sender_name: senderName,
    content: content.slice(0, 2000),
    created_at: new Date().toISOString(),
  }

  // 1. Try saving in Supabase appointment_messages table
  let persistedInDb = false
  try {
    const { data, error } = await supabase
      .from('appointment_messages' as never)
      .insert({
        appointment_id: appointmentId,
        sender_id: userId,
        sender_role: senderRole,
        sender_name: senderName,
        content: savedMessage.content,
      } as never)
      .select('*')
      .single()

    if (!error && data) {
      savedMessage = data as AppointmentChatMessage
      persistedInDb = true
    }
  } catch {
    // Fallback below
  }

  // 2. Fallback persistence if table not created yet
  if (!persistedInDb) {
    const store = await readFallbackStore()
    const existing = store[appointmentId] || memoryChats.get(appointmentId) || []
    const updated = [...existing, savedMessage].slice(-200)
    memoryChats.set(appointmentId, updated)
    store[appointmentId] = updated
    await writeFallbackStore(store)
  }

  // 3. Notify the other participant (Doctor <-> Patient) via Web Push + Realtime
  const recipientId =
    userId === appointment.patient_id
      ? appointment.doctor_id
      : appointment.patient_id

  if (recipientId && recipientId !== userId) {
    await dispatchHospitalNotification({
      targetUserId: recipientId,
      id: `chat-${savedMessage.id}`,
      title: `New Message from ${senderName}`,
      message: savedMessage.content.slice(0, 120),
      url: `/chat/${appointmentId}`,
      type: 'info',
    })
  }

  return NextResponse.json({ message: savedMessage })
}
