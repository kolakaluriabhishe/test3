import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import VideoRoomClient from './VideoRoomClient'
import { ArrowLeft, ShieldCheck, Video } from 'lucide-react'

export default async function VideoRoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>
}) {
  const { roomId } = await params
  const supabase = await createClient()

  const { data: claimsData } = await supabase.auth.getClaims()
  const claims = claimsData?.claims

  if (!claims?.sub) {
    redirect(`/login?error=Please sign in to join video consultation`)
  }

  // Fetch appointment record corresponding to room_id
  const { data: appointment } = await supabase
    .from('appointments')
    .select(`
      *,
      patient:profiles!appointments_patient_id_fkey(id, full_name, role),
      doctor:profiles!appointments_doctor_id_fkey(id, full_name, role, specialization)
    `)
    .eq('room_id', roomId)
    .single()

  if (!appointment) {
    return (
      <div className="max-w-xl mx-auto my-20 p-8 bg-white rounded-3xl border border-slate-200 text-center space-y-4 shadow-lg">
        <h2 className="text-2xl font-bold text-slate-900">Video Room Not Found</h2>
        <p className="text-sm text-slate-500">The consultation room requested does not exist.</p>
        <Link href="/dashboard" className="inline-block bg-blue-600 text-white font-semibold px-4 py-2 rounded-xl text-sm">
          Return to Dashboard
        </Link>
      </div>
    )
  }

  // Fetch user profile
  const { data: userProfile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', claims.sub)
    .single()

  const isDoctor = userProfile?.role === 'doctor'
  const isParticipant =
    appointment.patient_id === claims.sub ||
    appointment.doctor_id === claims.sub ||
    isDoctor

  if (!isParticipant) {
    return (
      <div className="max-w-xl mx-auto my-20 p-8 bg-white rounded-3xl border border-red-200 text-center space-y-4 shadow-lg">
        <h2 className="text-2xl font-bold text-red-600">Access Restricted</h2>
        <p className="text-sm text-slate-600">
          You are not authorized to join this private doctor-patient consultation room.
        </p>
        <Link href="/dashboard" className="inline-block bg-slate-800 text-white font-semibold px-4 py-2 rounded-xl text-sm">
          Back to Dashboard
        </Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Consultation Room Topbar */}
      <header className="bg-slate-900/90 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Link
            href="/dashboard"
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition"
            title="Leave Room"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
              <h1 className="font-bold text-lg text-white">Live Telemedicine Consultation</h1>
            </div>
            <p className="text-xs text-slate-400">
              Doctor: <strong className="text-blue-300">{appointment.doctor?.full_name}</strong> • Patient: <strong className="text-emerald-300">{appointment.patient?.full_name}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3 text-xs bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700 text-slate-300">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Peer-to-Peer Encrypted WebRTC</span>
        </div>
      </header>

      {/* Main Client WebRTC Stream Container */}
      <main className="flex-1 p-4 md:p-8 flex items-center justify-center">
        <VideoRoomClient
          roomId={roomId}
          currentUserId={claims.sub}
          currentUserProfile={userProfile}
          appointment={appointment}
        />
      </main>
    </div>
  )
}
