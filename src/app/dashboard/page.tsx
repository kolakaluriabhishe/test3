import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import DoctorDashboard from './DoctorDashboard'
import PatientDashboard from './PatientDashboard'
import { Stethoscope, User, Calendar, FolderLock } from 'lucide-react'

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    doctor_id?: string
    tab?: string
    error?: string
    success?: string
  }>
}) {
  const { doctor_id, tab, error, success } = await searchParams
  const supabase = await createClient()

  const { data: claimsData } = await supabase.auth.getClaims()
  const claims = claimsData?.claims

  if (!claims?.sub) {
    redirect('/login?error=Please sign in to access your dashboard')
  }

  // Fetch current user profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', claims.sub)
    .single()

  if (!profile) {
    redirect('/login?error=User profile not found')
  }

  const isDoctor = profile.role === 'doctor'

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Notifications */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-xl text-sm text-red-700 font-medium">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-xl text-sm text-emerald-700 font-medium">
          {success}
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-900 to-slate-900 text-white rounded-3xl p-8 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur border border-white/20 flex items-center justify-center text-3xl font-extrabold text-blue-300">
            {profile.full_name.charAt(0)}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-2xl font-bold">{profile.full_name}</h1>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                isDoctor ? 'bg-blue-500 text-white' : 'bg-emerald-500 text-white'
              }`}>
                {isDoctor ? 'Doctor Admin' : 'Patient Account'}
              </span>
            </div>
            <p className="text-sm text-slate-300 mt-1">
              {isDoctor
                ? `${profile.specialization || 'Specialist'} • ${profile.department || 'General Medicine'}`
                : `User ID: ${profile.id.substring(0, 8)}... • Registered Patient`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/files"
            className="bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold px-4 py-2 rounded-xl text-sm transition flex items-center space-x-2"
          >
            <FolderLock className="h-4 w-4 text-emerald-300" />
            <span>My Private Files</span>
          </Link>
          <Link
            href="/"
            className="bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold px-4 py-2 rounded-xl text-sm transition"
          >
            Hospital Home Page
          </Link>
        </div>
      </div>

      {/* Render Portal based on Role */}
      {isDoctor ? (
        <DoctorDashboard profile={profile} currentTab={tab || 'appointments'} />
      ) : (
        <PatientDashboard profile={profile} preselectedDoctorId={doctor_id} />
      )}
    </div>
  )
}
