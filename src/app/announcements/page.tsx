import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Bell, Plus, ShieldCheck, AlertCircle, Calendar } from 'lucide-react'

export default async function AnnouncementsPage() {
  const supabase = await createClient()

  const { data: claimsData } = await supabase.auth.getClaims()
  const claims = claimsData?.claims

  let isDoctor = false
  if (claims?.sub) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', claims.sub)
      .single()
    isDoctor = profile?.role === 'doctor'
  }

  const { data: announcements } = await supabase
    .from('hospital_info')
    .select(`
      *,
      author:profiles(full_name, specialization)
    `)
    .order('created_at', { ascending: false })

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 flex items-center space-x-3">
            <Bell className="h-8 w-8 text-blue-600" />
            <span>Hospital CMS & Announcements</span>
          </h1>
          <p className="text-slate-500 mt-1">
            Official hospital operational updates, service releases, and emergency notices
          </p>
        </div>

        {isDoctor && (
          <Link
            href="/dashboard?tab=cms"
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 rounded-lg text-sm shadow transition flex items-center space-x-2"
          >
            <Plus className="h-4 w-4" />
            <span>Publish New CMS Announcement (Admin)</span>
          </Link>
        )}
      </div>

      <div className="space-y-4">
        {announcements && announcements.length > 0 ? (
          announcements.map((item) => (
            <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-bold uppercase px-3 py-1 rounded-full ${
                  item.category === 'announcement' ? 'bg-amber-100 text-amber-800' :
                  item.category === 'service' ? 'bg-blue-100 text-blue-800' :
                  item.category === 'contact_emergency' ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-800'
                }`}>
                  {item.category.replace('_', ' ')}
                </span>
                <span className="text-xs text-slate-400">
                  {new Date(item.created_at).toLocaleString()}
                </span>
              </div>

              <h2 className="text-xl font-bold text-slate-900">{item.title}</h2>
              <p className="text-slate-700 text-sm whitespace-pre-line leading-relaxed">{item.content}</p>

              {item.author && (
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center space-x-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                  <span>Published by <strong>{item.author.full_name}</strong> ({item.author.specialization || 'Doctor Admin'})</span>
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-slate-300">
            <AlertCircle className="h-10 w-10 text-slate-400 mx-auto mb-2" />
            <p className="text-slate-500 text-sm">No hospital CMS announcements published yet.</p>
          </div>
        )}
      </div>
    </div>
  )
}
