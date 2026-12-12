'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { sendOneSignalNotification, sendRealtimeAlert } from '@/lib/onesignal'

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

  const { data: createdAppt, error } = await supabase
    .from('appointments')
    .insert({
      patient_id: claims.sub,
      doctor_id: doctorId,
      scheduled_start: startIso,
      scheduled_end: endIso,
      status: 'pending',
      symptoms_description: symptoms,
      room_id: roomId,
      is_room_unlocked: false,
    })
    .select('id, scheduled_start')
    .single()

  if (error) {
    console.error('Error creating booking:', error)
    redirect(`/dashboard?error=${encodeURIComponent(error.message)}`)
  }

  // Look up patient name for clear notification text
  const { data: patientProfile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', claims.sub)
    .single()

  const patientName = patientProfile?.full_name || 'A patient'
  const formattedTime = new Date(
    createdAppt?.scheduled_start || startIso
  ).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const notifTitle = 'New Appointment Booking'
  const notifMessage = `${patientName} requested a consultation for ${formattedTime}.`

  await Promise.allSettled([
    sendOneSignalNotification({
      targetUserId: doctorId,
      title: notifTitle,
      message: notifMessage,
      url: '/dashboard',
      data: {
        appointmentId: createdAppt?.id || '',
        type: 'booking',
      },
    }),
    sendRealtimeAlert({
      targetUserId: doctorId,
      title: notifTitle,
      message: notifMessage,
      url: '/dashboard',
      type: 'booking',
    }),
  ])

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

  const updatePayload: Record<string, string | boolean | null> = {
    status: newStatus,
    updated_at: new Date().toISOString(),
  }

  if (newStatus === 'accepted') {
    updatePayload.is_room_unlocked = true // Unlock WebRTC room upon acceptance
  }
  if (doctorNotes) updatePayload.doctor_notes = doctorNotes
  if (prescription) updatePayload.prescription = prescription

  const { data: updatedAppt, error } = await supabase
    .from('appointments')
    .update(updatePayload)
    .eq('id', appointmentId)
    .select('id, patient_id, doctor_id, room_id, scheduled_start')
    .single()

  if (error) {
    console.error('Error updating appointment:', error)
  } else if (updatedAppt?.patient_id) {
    const { data: doctorProfile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', claimsData.claims.sub)
      .single()

    const doctorName = doctorProfile?.full_name || 'Your doctor'
    const formattedTime = new Date(updatedAppt.scheduled_start).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

    let notifTitle = 'Appointment Update'
    let notifMessage = `${doctorName} updated your appointment for ${formattedTime}.`
    let notifUrl = '/dashboard'
    let alertType: 'approved' | 'rejected' | 'completed' | 'info' = 'info'

    if (newStatus === 'accepted') {
      notifTitle = 'Appointment Approved!'
      notifMessage = `${doctorName} approved your booking for ${formattedTime}. Your WebRTC video room is ready!`
      notifUrl = `/room/${updatedAppt.room_id}`
      alertType = 'approved'
    } else if (newStatus === 'rejected') {
      notifTitle = 'Appointment Declined'
      notifMessage = `${doctorName} declined your booking request for ${formattedTime}.`
      alertType = 'rejected'
    } else if (newStatus === 'completed') {
      notifTitle = 'Consultation Completed'
      notifMessage = `${doctorName} completed your consultation and updated your clinical notes.`
      alertType = 'completed'
    }

    await Promise.allSettled([
      sendOneSignalNotification({
        targetUserId: updatedAppt.patient_id,
        title: notifTitle,
        message: notifMessage,
        url: notifUrl,
        data: {
          appointmentId: updatedAppt.id,
          roomId: updatedAppt.room_id,
          type: alertType,
        },
      }),
      sendRealtimeAlert({
        targetUserId: updatedAppt.patient_id,
        title: notifTitle,
        message: notifMessage,
        url: notifUrl,
        type: alertType,
      }),
    ])
  }

  revalidatePath('/dashboard')
}

export async function toggleRoomUnlock(appointmentId: string, currentUnlockedState: boolean) {
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  const nextUnlockedState = !currentUnlockedState

  const { data: updatedAppt, error } = await supabase
    .from('appointments')
    .update({ is_room_unlocked: nextUnlockedState })
    .eq('id', appointmentId)
    .select('id, patient_id, room_id')
    .single()

  if (error) {
    console.error('Error toggling room state:', error)
    return
  }

  if (nextUnlockedState && updatedAppt?.patient_id) {
    let doctorName = 'Your doctor'
    if (claimsData?.claims?.sub) {
      const { data: doctorProfile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', claimsData.claims.sub)
        .single()
      if (doctorProfile?.full_name) doctorName = doctorProfile.full_name
    }

    const notifTitle = 'Video Consultation Room Unlocked'
    const notifMessage = `${doctorName} opened your WebRTC video room. Tap to join now!`
    const notifUrl = `/room/${updatedAppt.room_id}`

    await Promise.allSettled([
      sendOneSignalNotification({
        targetUserId: updatedAppt.patient_id,
        title: notifTitle,
        message: notifMessage,
        url: notifUrl,
        data: {
          appointmentId: updatedAppt.id,
          roomId: updatedAppt.room_id,
          type: 'room_unlocked',
        },
      }),
      sendRealtimeAlert({
        targetUserId: updatedAppt.patient_id,
        title: notifTitle,
        message: notifMessage,
        url: notifUrl,
        type: 'room_unlocked',
      }),
    ])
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
  const category =
    (formData.get('category') as 'announcement' | 'service' | 'facility' | 'contact_emergency') ||
    'announcement'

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
