import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Building2, Stethoscope, ArrowRight, Activity, Phone, UserCheck } from 'lucide-react'

export default async function DepartmentsPage() {
  const supabase = await createClient()

  const { data: departments } = await supabase
    .from('departments')
    .select(`
      *,
      head_doctor:profiles(id, full_name, specialization)
    `)
    .order('name')

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="text-3xl font-extrabold text-slate-900 flex items-center space-x-3">
          <Building2 className="h-8 w-8 text-blue-600" />
          <span>Hospital Departments</span>
        </h1>
        <p className="text-slate-500 mt-1">
          Explore hospital clinical divisions, specialist teams, and emergency healthcare facilities
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {departments?.map((dept) => (
          <div key={dept.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-blue-300 transition space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                <Activity className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">{dept.name}</h2>
              <p className="text-sm text-slate-600">{dept.description || 'Full outpatient and emergency care wing.'}</p>
              
              {dept.head_doctor && (
                <div className="text-xs bg-blue-50 text-blue-800 p-2.5 rounded-lg border border-blue-100 flex items-center space-x-2">
                  <UserCheck className="h-4 w-4 text-blue-600 shrink-0" />
                  <span>Head of Dept: <strong>{dept.head_doctor.full_name}</strong> ({dept.head_doctor.specialization || 'Specialist'})</span>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100">
              <Link
                href={`/doctors?department=${encodeURIComponent(dept.name)}`}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold py-2.5 rounded-lg text-sm flex items-center justify-center space-x-2 transition"
              >
                <span>View {dept.name} Doctors</span>
                <ArrowRight className="h-4 w-4 text-blue-600" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
