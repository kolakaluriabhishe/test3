'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function createBooking(formData: FormData) {
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  const claims = claimsData?.claims

  if (!claims?.sub) {
    redirect('/login?error=Please log in to book an appointment')
  }

  const doctorId = formData.get('doctorId') as string
  const scheduledDate = formData.get('scheduledDate') as string
  const scheduledTime = formData.get('scheduledTime') as string
  const symptoms = formData.get('symptoms') as string

  if (!doctorId || !scheduledDate || !scheduledTime || !symptoms) {
    redirect('/dashboard?error=Please fill in all appointment fields')
  }

  const startIso = new Date(`${scheduledDate}T${scheduledTime}:00`).toISOString()
  const endDate = new Date(new Date(startIso).getTime() + 30 * 60 * 1000) // 30 minute slot
  const endIso = endDate.toISOString()

  // Generate unique WebRTC room id
  const roomId = `room-${Math.random().toString(36).substring(2, 10)}-${Date.now()}`

  const { error } = await supabase.from('appointments').insert({
    patient_id: claims.sub,
    doctor_id: doctorId,
    scheduled_start: startIso,
    scheduled_end: endIso,
    status: 'pending',
    symptoms_description: symptoms,
    room_id: roomId,
    is_room_unlocked: false,
  })

  if (error) {
    console.error('Error creating booking:', error)
    redirect(`/dashboard?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard')
  redirect('/dashboard?success=Appointment request submitted successfully')
}

export async function updateAppointmentStatus(formData: FormData) {
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  if (!claimsData?.claims?.sub) {
    redirect('/login')
  }

  const appointmentId = formData.get('appointmentId') as string
  const newStatus = formData.get('status') as 'accepted' | 'rejected' | 'completed' | 'cancelled'
  const doctorNotes = (formData.get('doctorNotes') as string) || null
  const prescription = (formData.get('prescription') as string) || null

  const updatePayload: Record<string, any> = {
    status: newStatus,
    updated_at: new Date().toISOString(),
  }

  if (newStatus === 'accepted') {
    updatePayload.is_room_unlocked = true // Unlock WebRTC room upon acceptance
  }
  if (doctorNotes) updatePayload.doctor_notes = doctorNotes
  if (prescription) updatePayload.prescription = prescription

  const { error } = await supabase
    .from('appointments')
    .update(updatePayload)
    .eq('id', appointmentId)

  if (error) {
    console.error('Error updating appointment:', error)
  }

  revalidatePath('/dashboard')
}

export async function toggleRoomUnlock(appointmentId: string, currentUnlockedState: boolean) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('appointments')
    .update({ is_room_unlocked: !currentUnlockedState })
    .eq('id', appointmentId)

  if (error) {
    console.error('Error toggling room state:', error)
  }
  revalidatePath('/dashboard')
}

export async function createAnnouncement(formData: FormData) {
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  if (!claimsData?.claims?.sub) {
    redirect('/login')
  }

  const title = formData.get('title') as string
  const content = formData.get('content') as string
  const category = (formData.get('category') as any) || 'announcement'

  if (!title || !content) {
    redirect('/dashboard?tab=cms&error=Please provide title and content')
  }

  const { error } = await supabase.from('hospital_info').insert({
    title,
    content,
    category,
    is_published: true,
    author_id: claimsData.claims.sub,
  })

  if (error) {
    console.error('Error publishing announcement:', error)
  }

  revalidatePath('/')
  revalidatePath('/announcements')
  revalidatePath('/dashboard')
  redirect('/dashboard?tab=cms&success=Announcement published')
}
