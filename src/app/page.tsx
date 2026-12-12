import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import {
  Activity,
  Calendar,
  Stethoscope,
  Video,
  ShieldCheck,
  Building2,
  Bell,
  CheckCircle2,
  ArrowRight,
  PhoneCall,
  Clock
} from 'lucide-react'

export default async function HomePage() {
  const supabase = await createClient()

  // Fetch doctors and hospital CMS info
  const { data: doctors } = await supabase
    .from('profiles')
    .select('*')
    .eq('role', 'doctor')
    .limit(4)

  const { data: hospitalInfo } = await supabase
    .from('hospital_info')
    .select('*')
    .eq('is_published', true)
    .order('created_at', { ascending: false })

  const { data: departments } = await supabase
    .from('departments')
    .select('*')
    .order('name')

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-950 text-white py-20 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center relative z-10">
          <div className="space-y-6">
            <div className="inline-flex items-center space-x-2 bg-blue-500/20 text-blue-200 border border-blue-400/30 px-3 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="h-4 w-4 text-blue-400" />
              <span>Certified Healthcare & 24/7 Telemedicine</span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Modern Hospital Management & Real-Time Video Consultations
            </h1>
            <p className="text-lg text-blue-100 max-w-xl">
              Connect directly with expert doctors, book online appointments, and launch instant WebRTC-powered video rooms right when your booking is accepted.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <Link
                href="/signup"
                className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-6 py-3.5 rounded-xl shadow-lg transition flex items-center justify-center space-x-2"
              >
                <Calendar className="h-5 w-5" />
                <span>Book Appointment Now</span>
              </Link>
              <Link
                href="/doctors"
                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold px-6 py-3.5 rounded-xl transition flex items-center justify-center space-x-2"
              >
                <Stethoscope className="h-5 w-5" />
                <span>Explore Doctors</span>
              </Link>
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-8 rounded-3xl border border-white/20 shadow-2xl space-y-6">
            <div className="flex items-center space-x-4">
              <div className="p-3 bg-blue-500/30 rounded-2xl text-blue-200">
                <Video className="h-8 w-8" />
              </div>
              <div>
                <h3 className="text-xl font-bold">Encrypted WebRTC Room</h3>
                <p className="text-sm text-blue-200">Direct peer-to-peer video room for doctors & patients</p>
              </div>
            </div>
            <div className="space-y-3 border-t border-white/10 pt-4 text-sm text-blue-100">
              <div className="flex items-start space-x-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>Doctor accepts patient appointment request</span>
              </div>
              <div className="flex items-start space-x-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>Virtual room auto-generates with high-definition WebRTC stream</span>
              </div>
              <div className="flex items-start space-x-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>Complete doctor administrative CMS & patient medical portal</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hospital Announcements & Live Info (CMS) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center space-x-2">
              <Bell className="h-6 w-6 text-blue-600" />
              <span>Hospital Announcements & News</span>
            </h2>
            <p className="text-slate-500 text-sm">Official notices and department updates from hospital administration</p>
          </div>
          <Link href="/announcements" className="text-blue-600 hover:text-blue-800 text-sm font-semibold flex items-center space-x-1">
            <span>View All</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {hospitalInfo && hospitalInfo.length > 0 ? (
            hospitalInfo.slice(0, 4).map((info) => (
              <div key={info.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between">
                <div className="space-y-3">
                  <span className={`inline-block text-xs font-bold uppercase px-2.5 py-1 rounded-full ${
                    info.category === 'announcement' ? 'bg-amber-100 text-amber-800' :
                    info.category === 'service' ? 'bg-blue-100 text-blue-800' :
                    info.category === 'contact_emergency' ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-800'
                  }`}>
                    {info.category.replace('_', ' ')}
                  </span>
                  <h3 className="font-bold text-slate-900 leading-snug">{info.title}</h3>
                  <p className="text-sm text-slate-600 line-clamp-3">{info.content}</p>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-100 flex items-center text-xs text-slate-400">
                  <Clock className="h-3.5 w-3.5 mr-1" />
                  <span>{new Date(info.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            ))
          ) : (
            <p className="text-slate-500 text-sm">No hospital announcements yet.</p>
          )}
        </div>
      </section>

      {/* Hospital Departments */}
      <section className="bg-slate-100/70 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-extrabold text-slate-900">Clinical Departments</h2>
            <p className="text-slate-600 mt-2">Specialized medical wings equipped with board-certified physicians</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {departments && departments.map((dept) => (
              <div key={dept.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-300 transition space-y-3">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Building2 className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">{dept.name}</h3>
                <p className="text-sm text-slate-600">{dept.description}</p>
                <Link
                  href={`/doctors?department=${encodeURIComponent(dept.name)}`}
                  className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-800 pt-2"
                >
                  <span>Book {dept.name} Specialist</span>
                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Doctors Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center space-x-2">
              <Stethoscope className="h-6 w-6 text-blue-600" />
              <span>Our Medical Specialists</span>
            </h2>
            <p className="text-slate-500 text-sm">Doctor Admin team members available for online video consultations</p>
          </div>
          <Link href="/doctors" className="text-blue-600 hover:text-blue-800 text-sm font-semibold flex items-center space-x-1">
            <span>View All Doctors</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {doctors && doctors.length > 0 ? (
            doctors.map((doc) => (
              <div key={doc.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition text-center space-y-4">
                <div className="w-20 h-20 mx-auto rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-2xl font-extrabold border-2 border-blue-200">
                  {doc.full_name.charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">{doc.full_name}</h3>
                  <p className="text-sm font-medium text-blue-600">{doc.specialization || 'Specialist'}</p>
                  <p className="text-xs text-slate-400 mt-1">{doc.department || 'General Medicine'}</p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>Fee: ${doc.consultation_fee || 50}</span>
                  <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold">Available</span>
                </div>
                <Link
                  href={`/signup?doctor=${doc.id}`}
                  className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 rounded-lg text-sm transition"
                >
                  Book Consultation
                </Link>
              </div>
            ))
          ) : (
            <div className="col-span-full text-center py-8 bg-white rounded-2xl border border-dashed border-slate-300">
              <p className="text-slate-500 text-sm mb-3">No doctors registered yet.</p>
              <Link href="/signup" className="bg-blue-600 text-white font-semibold px-4 py-2 rounded-lg text-sm">
                Register as First Doctor Admin
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
