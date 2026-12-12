import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Activity, User, Stethoscope, LogOut, FolderLock } from 'lucide-react'
import NotificationBell from './NotificationBell'
import HospitalChatbot from './HospitalChatbot'

export default async function Navbar() {
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  const claims = claimsData?.claims

  let userProfile = null
  if (claims?.sub) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', claims.sub)
      .single()
    userProfile = data
  }

  return (
    <>
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/95 backdrop-blur shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center space-x-3">
            <Link href="/" className="flex items-center space-x-2 text-blue-600 font-bold text-xl">
              <Activity className="h-7 w-7 text-blue-600" />
              <span>LifeCare Hospital</span>
            </Link>
          </div>

          <nav className="hidden md:flex space-x-6 text-sm font-medium text-slate-600">
            <Link href="/" className="hover:text-blue-600 transition">
              Home
            </Link>
            <Link href="/departments" className="hover:text-blue-600 transition">
              Departments
            </Link>
            <Link href="/doctors" className="hover:text-blue-600 transition">
              Doctors
            </Link>
            <Link href="/announcements" className="hover:text-blue-600 transition">
              Hospital CMS
            </Link>
          </nav>

          <div className="flex items-center space-x-4">
            <NotificationBell userId={claims?.sub ?? null} />
            {claims ? (
              <div className="flex items-center space-x-3">
                <Link
                  href="/files"
                  className="hidden sm:flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-lg text-sm font-medium transition"
                  title="Your Private File Vault"
                >
                  <FolderLock className="h-4 w-4 text-indigo-600" />
                  <span>My Files</span>
                </Link>

                <Link
                  href="/dashboard"
                  className="flex items-center space-x-2 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-lg text-sm font-medium transition"
                >
                  {userProfile?.role === 'doctor' ? (
                    <>
                      <Stethoscope className="h-4 w-4 text-blue-600" />
                      <span>Doctor Portal</span>
                      <span className="bg-blue-100 text-blue-700 text-xs px-2 py-0.5 rounded font-semibold ml-1">
                        Admin
                      </span>
                    </>
                  ) : (
                    <>
                      <User className="h-4 w-4 text-emerald-600" />
                      <span>My Bookings</span>
                    </>
                  )}
                </Link>

                <form action="/auth/signout" method="post">
                  <button
                    type="submit"
                    className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                    title="Sign Out"
                  >
                    <LogOut className="h-5 w-5" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex items-center space-x-3">
                <Link
                  href="/login"
                  className="text-sm font-medium text-slate-600 hover:text-blue-600 px-3 py-2 transition"
                >
                  Log In
                </Link>
                <Link
                  href="/signup"
                  className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-sm transition"
                >
                  Book Appointment / Join
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
    <HospitalChatbot
      key={`${userProfile?.role || 'guest'}-${claims?.sub || 'anon'}`}
      role={(userProfile?.role as 'doctor' | 'user' | undefined) ?? null}
      fullName={userProfile?.full_name ?? null}
      isAuthenticated={Boolean(claims?.sub)}
    />
    </>
  )
}
