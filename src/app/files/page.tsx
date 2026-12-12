import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import FileVaultClient, { type UserFileRecord } from './FileVaultClient'
import { ArrowLeft, FolderLock, ShieldCheck, Stethoscope, User } from 'lucide-react'

export default async function FilesPage() {
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub

  if (!userId) {
    redirect('/login?error=Please sign in to access your private file vault')
  }

  const [{ data: profile }, { data: files }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, role, full_name, specialization, department')
      .eq('id', userId)
      .single(),
    supabase
      .from('user_files')
      .select('*')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false }),
  ])

  if (!profile) {
    redirect('/login?error=User profile not found')
  }

  const isDoctor = profile.role === 'doctor'

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div
        className={`rounded-3xl p-7 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
          isDoctor
            ? 'bg-gradient-to-r from-blue-900 to-indigo-950'
            : 'bg-gradient-to-r from-emerald-800 to-teal-950'
        }`}
      >
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <FolderLock className="h-7 w-7 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold">
                {isDoctor ? 'Doctor Private File Vault' : 'My Personal Medical Files'}
              </h1>
              <span className="inline-flex items-center space-x-1 bg-white/15 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                {isDoctor ? (
                  <>
                    <Stethoscope className="h-3.5 w-3.5" />
                    <span>Doctor Only</span>
                  </>
                ) : (
                  <>
                    <User className="h-3.5 w-3.5" />
                    <span>Patient Only</span>
                  </>
                )}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-white/80 mt-1 flex items-center space-x-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
              <span>
                Strictly private to <strong>{profile.full_name}</strong> — no other user or doctor can see your files.
              </span>
            </p>
          </div>
        </div>

        <Link
          href="/dashboard"
          className="bg-white/15 hover:bg-white/25 border border-white/20 text-white font-semibold px-4 py-2.5 rounded-xl text-xs sm:text-sm flex items-center space-x-2 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <FileVaultClient
        userId={userId}
        role={isDoctor ? 'doctor' : 'user'}
        initialFiles={(files as UserFileRecord[]) || []}
      />
    </div>
  )
}
