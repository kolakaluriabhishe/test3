import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: claimsData } = await supabase.auth.getClaims()
    const userId = claimsData?.claims?.sub

    if (!userId) {
      return NextResponse.json({ notifications: [] })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single()

    const role = profile?.role === 'doctor' ? 'doctor' : 'user'

    if (role === 'doctor') {
      const { data: appts } = await supabase
        .from('appointments')
        .select(
          `
          id,
          status,
          scheduled_start,
          created_at,
          updated_at,
          room_id,
          is_room_unlocked,
          patient:profiles!appointments_patient_id_fkey(full_name)
        `
        )
        .order('updated_at', { ascending: false })
        .limit(15)

      const notifications = (appts || []).map((a) => {
        const patientObj = Array.isArray(a.patient) ? a.patient[0] : a.patient
        const patientName = patientObj?.full_name || 'A patient'
        const timeStr = new Date(a.scheduled_start).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })

        let title = 'Appointment Update'
        let message = `${patientName}'s appointment (${timeStr}) is ${a.status}.`
        let type = 'info'

        if (a.status === 'pending') {
          title = 'New Appointment Booking'
          message = `${patientName} requested a consultation for ${timeStr}.`
          type = 'booking'
        } else if (a.status === 'accepted') {
          title = 'Appointment Approved'
          message = `You approved ${patientName}'s consultation for ${timeStr}.`
          type = 'approved'
        } else if (a.status === 'completed') {
          title = 'Consultation Completed'
          message = `Consultation with ${patientName} (${timeStr}) marked completed.`
          type = 'completed'
        }

        return {
          id: `appt-${a.id}-${a.status}`,
          title,
          message,
          url: a.status === 'accepted' ? `/room/${a.room_id}` : '/dashboard',
          type,
          createdAt: a.updated_at || a.created_at,
        }
      })

      return NextResponse.json({ notifications })
    }

    // Patient notifications
    const { data: appts } = await supabase
      .from('appointments')
      .select(
        `
        id,
        status,
        scheduled_start,
        created_at,
        updated_at,
        room_id,
        is_room_unlocked,
        doctor:profiles!appointments_doctor_id_fkey(full_name)
      `
      )
      .eq('patient_id', userId)
      .order('updated_at', { ascending: false })
      .limit(15)

    const notifications = (appts || []).map((a) => {
      const doctorObj = Array.isArray(a.doctor) ? a.doctor[0] : a.doctor
      const doctorName = doctorObj?.full_name || 'Your doctor'
      const timeStr = new Date(a.scheduled_start).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })

      let title = 'Booking Pending'
      let message = `Your request with ${doctorName} for ${timeStr} is awaiting approval.`
      let url = '/dashboard'
      let type = 'info'

      if (a.status === 'accepted') {
        title = 'Appointment Approved!'
        message = `${doctorName} approved your booking for ${timeStr}. WebRTC video room is ready!`
        url = `/room/${a.room_id}`
        type = 'approved'
      } else if (a.is_room_unlocked) {
        title = 'Video Room Unlocked'
        message = `${doctorName} unlocked your consultation room early. Tap to join!`
        url = `/room/${a.room_id}`
        type = 'room_unlocked'
      } else if (a.status === 'rejected') {
        title = 'Appointment Declined'
        message = `${doctorName} declined your request for ${timeStr}.`
        type = 'rejected'
      } else if (a.status === 'completed') {
        title = 'Consultation Completed'
        message = `${doctorName} completed your consultation and updated notes/prescription.`
        type = 'completed'
      }

      return {
        id: `appt-${a.id}-${a.status}-${a.is_room_unlocked ? 'open' : 'locked'}`,
        title,
        message,
        url,
        type,
        createdAt: a.updated_at || a.created_at,
      }
    })

    return NextResponse.json({ notifications })
  } catch (err) {
    console.error('[Notifications GET]', err)
    return NextResponse.json({ notifications: [] })
  }
}
