import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Stethoscope, User, Calendar, Plus, Building2, Phone, Mail } from 'lucide-react'

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: Promise<{ department?: string }>
}) {
  const { department } = await searchParams
  const supabase = await createClient()

  let query = supabase.from('profiles').select('*').eq('role', 'doctor')
  if (department) {
    query = query.eq('department', department)
  }
  const { data: doctors } = await query

  const { data: departments } = await supabase.from('departments').select('*')

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 flex items-center space-x-3">
            <Stethoscope className="h-8 w-8 text-blue-600" />
            <span>Hospital Doctors & Specialists</span>
          </h1>
          <p className="text-slate-500 mt-1">
            Browse certified hospital doctors available for in-person or online video consultations
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <Link
            href="/signup"
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 rounded-lg text-sm shadow transition flex items-center space-x-2"
          >
            <Plus className="h-4 w-4" />
            <span>Register New Doctor Account</span>
          </Link>
        </div>
      </div>

      {/* Filter by Department */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-sm font-semibold text-slate-600 mr-2">Filter Department:</span>
        <Link
          href="/doctors"
          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
            !department ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          All Departments
        </Link>
        {departments?.map((dept) => (
          <Link
            key={dept.id}
            href={`/doctors?department=${encodeURIComponent(dept.name)}`}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
              department === dept.name ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
          >
            {dept.name}
          </Link>
        ))}
      </div>

      {/* Doctor Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {doctors && doctors.length > 0 ? (
          doctors.map((doc) => (
            <div key={doc.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-blue-300 transition space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center space-x-4">
                  <div className="w-16 h-16 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-2xl font-extrabold border-2 border-blue-200 shrink-0">
                    {doc.full_name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg">{doc.full_name}</h3>
                    <p className="text-sm font-semibold text-blue-600">{doc.specialization || 'Doctor Admin'}</p>
                    <span className="inline-block bg-slate-100 text-slate-700 text-xs px-2 py-0.5 rounded mt-1">
                      {doc.department || 'General Medicine'}
                    </span>
                  </div>
                </div>

                <div className="text-sm text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {doc.license_number && (
                    <p className="text-xs text-slate-500">License: <span className="font-mono text-slate-700">{doc.license_number}</span></p>
                  )}
                  {doc.phone && (
                    <p className="text-xs text-slate-500 flex items-center space-x-1">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      <span>{doc.phone}</span>
                    </p>
                  )}
                  <p className="text-xs text-slate-500">Consultation Fee: <span className="font-semibold text-emerald-700">${doc.consultation_fee || 50}</span></p>
                </div>

                {doc.bio && <p className="text-xs text-slate-500 line-clamp-2">{doc.bio}</p>}
              </div>

              <div className="pt-4 border-t border-slate-100">
                <Link
                  href={`/dashboard?doctor_id=${doc.id}`}
                  className="block w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-lg text-sm text-center shadow-sm transition"
                >
                  Book Appointment Slot
                </Link>
              </div>
            </div>
          ))
        ) : (
          <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-dashed border-slate-300">
            <Stethoscope className="h-12 w-12 text-slate-400 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-800">No Doctors Found</h3>
            <p className="text-slate-500 text-sm mt-1 mb-4">
              {department ? `No doctors listed under ${department} yet.` : 'No doctor accounts registered.'}
            </p>
            <Link href="/signup" className="bg-blue-600 text-white font-semibold px-4 py-2 rounded-lg text-sm">
              Create First Doctor Account
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
