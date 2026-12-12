import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AppointmentChatClient from './AppointmentChatClient'
import { ArrowLeft, Calendar, Clock, Lock, ShieldCheck, Video } from 'lucide-react'

export default async function AppointmentChatPage({
  params,
}: {
  params: Promise<{ appointmentId: string }>
}) {
  const { appointmentId } = await params
  const supabase = await createClient()

  const { data: claimsData } = await supabase.auth.getClaims()
  const claims = claimsData?.claims

  if (!claims?.sub) {
    redirect('/login?error=Please sign in to access appointment chat')
  }

  const [{ data: userProfile }, { data: appointment }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', claims.sub).single(),
    supabase
      .from('appointments')
      .select(
        `
        *,
        patient:profiles!appointments_patient_id_fkey(id, full_name, phone),
        doctor:profiles!appointments_doctor_id_fkey(id, full_name, specialization, department)
      `
      )
      .eq('id', appointmentId)
      .single(),
  ])

  if (!appointment) {
    return (
      <div className="max-w-xl mx-auto my-20 p-8 bg-white rounded-3xl border border-slate-200 text-center space-y-4 shadow-lg">
        <h2 className="text-2xl font-bold text-slate-900">Appointment Not Found</h2>
        <p className="text-sm text-slate-500">
          This appointment chat does not exist or has been removed.
        </p>
        <Link
          href="/dashboard"
          className="inline-block bg-blue-600 text-white font-semibold px-5 py-2.5 rounded-xl text-sm"
        >
          Back to Dashboard
        </Link>
      </div>
    )
  }

  const isDoctor = userProfile?.role === 'doctor'
  const isParticipant =
    appointment.patient_id === claims.sub ||
    appointment.doctor_id === claims.sub ||
    isDoctor

  if (!isParticipant) {
    return (
      <div className="max-w-xl mx-auto my-20 p-8 bg-white rounded-3xl border border-red-200 text-center space-y-4 shadow-lg">
        <Lock className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-2xl font-bold text-red-600">Access Restricted</h2>
        <p className="text-sm text-slate-600">
          Only the patient and doctor assigned to this appointment can access this chat.
        </p>
        <Link
          href="/dashboard"
          className="inline-block bg-slate-800 text-white font-semibold px-5 py-2.5 rounded-xl text-sm"
        >
          Return to Dashboard
        </Link>
      </div>
    )
  }

  const patientObj = Array.isArray(appointment.patient)
    ? appointment.patient[0]
    : appointment.patient
  const doctorObj = Array.isArray(appointment.doctor)
    ? appointment.doctor[0]
    : appointment.doctor

  const isChatOpen = ['pending', 'accepted'].includes(appointment.status)
  const canJoinVideo =
    appointment.status === 'accepted' || appointment.is_room_unlocked
  const scheduledDate = new Date(appointment.scheduled_start)

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      {/* Top Info Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <Link
            href="/dashboard"
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition"
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          <div>
            <div className="flex items-center space-x-2">
              <h1 className="font-bold text-slate-900 text-lg">
                {isDoctor
                  ? `Chat with ${patientObj?.full_name || 'Patient'}`
                  : `Chat with ${doctorObj?.full_name || 'Doctor'}`}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                  appointment.status === 'accepted'
                    ? 'bg-emerald-100 text-emerald-800'
                    : appointment.status === 'pending'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {appointment.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
              <span className="inline-flex items-center space-x-1">
                <Calendar className="h-3.5 w-3.5 text-blue-600" />
                <span>{scheduledDate.toLocaleDateString()}</span>
              </span>
              <span className="inline-flex items-center space-x-1">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                <span>
                  {scheduledDate.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </span>
              <span className="inline-flex items-center space-x-1 text-emerald-700 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Private Encrypted Channel</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {canJoinVideo && (
            <Link
              href={`/room/${appointment.room_id}`}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs flex items-center space-x-1.5 shadow transition"
            >
              <Video className="h-4 w-4 text-emerald-300" />
              <span>Join Video Room</span>
            </Link>
          )}
        </div>
      </div>

      {/* Chat Client */}
      <AppointmentChatClient
        appointmentId={appointment.id}
        roomId={appointment.room_id}
        status={appointment.status}
        isChatOpen={isChatOpen}
        symptoms={appointment.symptoms_description}
        currentUserId={claims.sub}
        currentUserRole={isDoctor ? 'doctor' : 'user'}
        currentUserName={
          userProfile?.full_name || (isDoctor ? 'Doctor' : 'Patient')
        }
        peerName={
          isDoctor
            ? patientObj?.full_name || 'Patient'
            : doctorObj?.full_name || 'Doctor'
        }
      />
    </div>
  )
}
