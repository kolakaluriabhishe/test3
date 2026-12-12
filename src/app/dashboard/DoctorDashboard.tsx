'use client'

import React, { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { updateAppointmentStatus, toggleRoomUnlock, createAnnouncement } from './actions'
import DoctorAnalytics, { type AnalyticsAppointment } from './DoctorAnalytics'
import {
  Video,
  User,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Unlock,
  Lock,
  Bell,
  PhoneCall,
  Loader2,
  MessageSquare,
  BarChart3
} from 'lucide-react'

interface DoctorProfile {
  id: string
  full_name: string
  role: string
  specialization?: string | null
  department?: string | null
}

export default function DoctorDashboard({
  profile,
  currentTab,
}: {
  profile: DoctorProfile
  currentTab: string
}) {
  const [activeTab, setActiveTab] = useState<'analytics' | 'appointments' | 'cms'>(
    currentTab === 'cms'
      ? 'cms'
      : currentTab === 'appointments'
      ? 'appointments'
      : 'analytics'
  )

  const [appointments, setAppointments] = useState<AnalyticsAppointment[]>([])
  const [messageCount, setMessageCount] = useState<number>(0)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loadingAppts, setLoadingAppts] = useState(true)

  // Selected appointment for Doctor Notes / Prescription Modal
  const [selectedAppt, setSelectedAppt] = useState<AnalyticsAppointment | null>(null)
  const [notes, setNotes] = useState('')
  const [prescription, setPrescription] = useState('')
  const [actionStatus, setActionStatus] = useState<'accepted' | 'rejected' | 'completed'>('accepted')

  // CMS Form State
  const [cmsTitle, setCmsTitle] = useState('')
  const [cmsContent, setCmsContent] = useState('')
  const [cmsCategory, setCmsCategory] = useState<'announcement' | 'service' | 'facility' | 'contact_emergency'>('announcement')

  // AI Voice Call (Twilio) Modal State
  const [callTargetAppt, setCallTargetAppt] = useState<AnalyticsAppointment | null>(null)
  const [callPhone, setCallPhone] = useState('')
  const [callPurpose, setCallPurpose] = useState('confirm your appointment slot and check if you have any new symptoms')
  const [calling, setCalling] = useState(false)
  const [callFeedback, setCallFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const handleLaunchAiCall = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!callTargetAppt || calling) return
    setCalling(true)
    setCallFeedback(null)

    try {
      const res = await fetch('/api/voice/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentId: callTargetAppt.id,
          toPhone: callPhone,
          purpose: callPurpose,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setCallFeedback({ ok: false, text: data?.error || 'Failed to place AI call.' })
      } else {
        setCallFeedback({
          ok: true,
          text: `AI call initiated to ${data.to} (SID: ${data.callSid}). Live call status updates will appear in your notifications.`,
        })
      }
    } catch {
      setCallFeedback({ ok: false, text: 'Network error contacting Twilio call API.' })
    } finally {
      setCalling(false)
    }
  }

  // Fetch appointments & chat message count for Doctor Admin
  const loadData = useCallback(async () => {
    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()

    const [{ data }, { count }] = await Promise.all([
      supabase
        .from('appointments')
        .select(`
          *,
          patient:profiles!appointments_patient_id_fkey(full_name, phone)
        `)
        .order('created_at', { ascending: false }),
      supabase
        .from('appointment_messages')
        .select('id', { count: 'exact', head: true }),
    ])

    if (data) setAppointments(data as AnalyticsAppointment[])
    if (typeof count === 'number') setMessageCount(count)
    setLoadingAppts(false)
  }, [])

  const quickSummary = useMemo(() => {
    const total = appointments.length
    const pending = appointments.filter((a) => a.status === 'pending').length
    const approved = appointments.filter(
      (a) => a.status === 'accepted' || a.status === 'completed'
    ).length
    const responded = total - pending
    const responseRate = total > 0 ? Math.round((responded / total) * 100) : 0
    return { total, pending, approved, responseRate }
  }, [appointments])

  const filteredAppointments = useMemo(() => {
    if (statusFilter === 'all') return appointments
    return appointments.filter((a) => a.status === statusFilter)
  }, [appointments, statusFilter])

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void loadData()
    }, 0)

    const handleNotification = () => {
      void loadData()
    }
    window.addEventListener('hospital-notification', handleNotification)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('hospital-notification', handleNotification)
    }
  }, [profile.id, loadData])

  return (
    <div className="space-y-6">
      {/* Live Top Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Requests</p>
          <p className="text-2xl font-extrabold text-slate-900">{quickSummary.total}</p>
        </div>
        <div className="bg-white border border-amber-200 rounded-2xl px-4 py-3 shadow-sm">
          <p className="text-[11px] font-semibold text-amber-700 uppercase">Pending Action</p>
          <p className="text-2xl font-extrabold text-amber-700">{quickSummary.pending}</p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-2xl px-4 py-3 shadow-sm">
          <p className="text-[11px] font-semibold text-emerald-700 uppercase">Approved / Done</p>
          <p className="text-2xl font-extrabold text-emerald-700">{quickSummary.approved}</p>
        </div>
        <div className="bg-white border border-indigo-200 rounded-2xl px-4 py-3 shadow-sm">
          <p className="text-[11px] font-semibold text-indigo-700 uppercase">Response Rate</p>
          <p className="text-2xl font-extrabold text-indigo-700">{quickSummary.responseRate}%</p>
        </div>
      </div>

      {/* Doctor Admin Navigation Tabs */}
      <div className="flex flex-wrap gap-3 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center space-x-2 px-5 py-2.5 rounded-xl font-bold text-sm transition ${
            activeTab === 'analytics'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Analytics & Overview</span>
        </button>

        <button
          onClick={() => setActiveTab('appointments')}
          className={`flex items-center space-x-2 px-5 py-2.5 rounded-xl font-bold text-sm transition ${
            activeTab === 'appointments'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>Appointments & Requests</span>
          <span className={`ml-1 text-xs px-2 py-0.5 rounded-full ${
            activeTab === 'appointments' ? 'bg-white/20' : 'bg-slate-100 text-slate-700'
          }`}>
            {appointments.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('cms')}
          className={`flex items-center space-x-2 px-5 py-2.5 rounded-xl font-bold text-sm transition ${
            activeTab === 'cms'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>Hospital CMS & Announcements</span>
        </button>
      </div>

      {/* Tab 0: Executive Analytics Dashboard */}
      {activeTab === 'analytics' && (
        loadingAppts ? (
          <div className="py-12 text-center text-slate-500 text-sm">Loading doctor analytics...</div>
        ) : (
          <DoctorAnalytics
            appointments={appointments}
            doctorId={profile.id}
            messageCount={messageCount}
            onGoToRequests={() => setActiveTab('appointments')}
          />
        )
      )}

      {/* Tab 1: Appointments Management */}
      {activeTab === 'appointments' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Hospital Patient Consultations</h2>
              <p className="text-xs text-slate-500">
                Accept booking requests to automatically trigger WebRTC video consultation room access
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['all', 'pending', 'accepted', 'completed', 'rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                    statusFilter === st
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {loadingAppts ? (
            <div className="py-12 text-center text-slate-500 text-sm">Loading appointment requests...</div>
          ) : filteredAppointments.length > 0 ? (
            <div className="grid grid-cols-1 gap-4">
              {filteredAppointments.map((appt) => {
                const startDate = new Date(appt.scheduled_start)
                const isAccepted = appt.status === 'accepted'

                return (
                  <div key={appt.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center">
                          <User className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900">{appt.patient?.full_name || 'Patient'}</h3>
                          <p className="text-xs text-slate-500">
                            Phone: {appt.patient?.phone || 'Not provided'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                          appt.status === 'accepted' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                          appt.status === 'pending' ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                          appt.status === 'completed' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {appt.status}
                        </span>

                        {/* Room Manual Unlock Toggle */}
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleRoomUnlock(appt.id, appt.is_room_unlocked)
                            await loadData()
                          }}
                          className={`flex items-center space-x-1 px-3 py-1 rounded-lg text-xs font-semibold border transition ${
                            appt.is_room_unlocked
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                          title="Doctor can force unlock video room anytime"
                        >
                          {appt.is_room_unlocked ? <Unlock className="h-3.5 w-3.5 text-emerald-600" /> : <Lock className="h-3.5 w-3.5" />}
                          <span>{appt.is_room_unlocked ? 'Room Unlocked' : 'Unlock Room'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 bg-slate-50 p-4 rounded-xl">
                      <div className="space-y-1">
                        <p className="flex items-center space-x-1.5 text-slate-800 font-semibold">
                          <Calendar className="h-4 w-4 text-blue-600" />
                          <span>{startDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        </p>
                        <p className="flex items-center space-x-1.5 text-slate-600">
                          <Clock className="h-4 w-4 text-blue-600" />
                          <span>{startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </p>
                      </div>

                      <div>
                        <p className="font-semibold text-slate-700">Patient Symptoms:</p>
                        <p className="text-slate-600 line-clamp-2">{appt.symptoms_description}</p>
                      </div>
                    </div>

                    {(appt.doctor_notes || appt.prescription) && (
                      <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-xs space-y-1">
                        {appt.doctor_notes && <p><strong>Doctor Notes:</strong> {appt.doctor_notes}</p>}
                        {appt.prescription && <p><strong>Prescription:</strong> {appt.prescription}</p>}
                      </div>
                    )}

                    {/* Doctor Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex items-center space-x-2">
                        {appt.status === 'pending' && (
                          <>
                            <button
                              onClick={() => {
                                setSelectedAppt(appt)
                                setActionStatus('accepted')
                                setNotes(appt.doctor_notes || '')
                                setPrescription(appt.prescription || '')
                              }}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-sm flex items-center space-x-1 transition"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>Accept Booking</span>
                            </button>

                            <button
                              onClick={() => {
                                setSelectedAppt(appt)
                                setActionStatus('rejected')
                              }}
                              className="bg-red-50 hover:bg-red-100 text-red-700 font-semibold px-4 py-2 rounded-xl text-xs border border-red-200 transition"
                            >
                              <XCircle className="h-4 w-4" />
                              <span>Decline</span>
                            </button>
                          </>
                        )}

                        {appt.status === 'accepted' && (
                          <button
                            onClick={() => {
                              setSelectedAppt(appt)
                              setActionStatus('completed')
                              setNotes(appt.doctor_notes || '')
                              setPrescription(appt.prescription || '')
                            }}
                            className="bg-slate-800 hover:bg-slate-900 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-sm transition"
                          >
                            Mark Completed & Add Notes
                          </button>
                        )}

                        <Link
                          href={`/chat/${appt.id}`}
                          className="bg-teal-600 hover:bg-teal-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-sm flex items-center space-x-1.5 transition"
                          title="Open private chat with this patient"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Open Chat</span>
                        </Link>

                        <button
                          type="button"
                          onClick={() => {
                            setCallTargetAppt(appt)
                            setCallPhone(appt.patient?.phone || '')
                            setCallPurpose(
                              appt.status === 'pending'
                                ? 'confirm your requested appointment slot and gather any pre-visit symptom updates'
                                : 'remind you about your upcoming consultation and check how you are feeling'
                            )
                            setCallFeedback(null)
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-sm flex items-center space-x-1.5 transition"
                          title="Have AI automatically call this patient via Twilio"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          <span>Call AI</span>
                        </button>
                      </div>

                      {/* Video Room Button */}
                      {(appt.is_room_unlocked || isAccepted) && (
                        <Link
                          href={`/room/${appt.room_id}`}
                          className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center space-x-2 shadow transition"
                        >
                          <Video className="h-4 w-4 text-emerald-300 animate-pulse" />
                          <span>Join WebRTC Video Room</span>
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-12 text-center bg-white rounded-3xl border border-dashed border-slate-300">
              <Calendar className="h-10 w-10 text-slate-400 mx-auto mb-2" />
              <p className="text-slate-600 font-semibold text-sm">No appointment requests found.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Hospital CMS Publishing */}
      {activeTab === 'cms' && (
        <div className="max-w-2xl bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-900 flex items-center space-x-2">
              <Bell className="h-6 w-6 text-blue-600" />
              <span>Publish Hospital Announcement</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Doctor Admin feature: Publish announcements, new services, or emergency hotlines to the hospital portal
            </p>
          </div>

          <form action={createAnnouncement} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Announcement Title *
              </label>
              <input
                type="text"
                name="title"
                value={cmsTitle}
                onChange={(e) => setCmsTitle(e.target.value)}
                required
                placeholder="e.g. New Pediatric ICU Wing Launched"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Category *
              </label>
              <select
                name="category"
                value={cmsCategory}
                onChange={(e) =>
                  setCmsCategory(
                    e.target.value as
                      | 'announcement'
                      | 'service'
                      | 'facility'
                      | 'contact_emergency'
                  )
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-slate-800 text-sm"
              >
                <option value="announcement">Hospital Announcement</option>
                <option value="service">Medical Service</option>
                <option value="facility">Facility & Wing</option>
                <option value="contact_emergency">Emergency Hotline Notice</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Content Details *
              </label>
              <textarea
                name="content"
                value={cmsContent}
                onChange={(e) => setCmsContent(e.target.value)}
                required
                rows={5}
                placeholder="Write announcement body..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-slate-800 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow transition text-sm"
            >
              Publish to Hospital Website
            </button>
          </form>
        </div>
      )}

      {/* Appointment Update Modal */}
      {selectedAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              Update Appointment ({actionStatus.toUpperCase()})
            </h3>
            <p className="text-xs text-slate-500">
              Patient: <strong>{selectedAppt.patient?.full_name}</strong>
            </p>

            <form
              action={async (formData) => {
                formData.append('appointmentId', selectedAppt.id)
                formData.append('status', actionStatus)
                formData.append('doctorNotes', notes)
                formData.append('prescription', prescription)
                await updateAppointmentStatus(formData)
                await loadData()
                setSelectedAppt(null)
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Doctor Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Clinical observation notes..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Medical Prescription
                </label>
                <textarea
                  value={prescription}
                  onChange={(e) => setPrescription(e.target.value)}
                  rows={2}
                  placeholder="Prescribed medications and dosage..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none"
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedAppt(null)}
                  className="w-1/2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2.5 rounded-xl text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs shadow transition"
                >
                  Confirm & Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Voice Call (Twilio) Modal */}
      {callTargetAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center space-x-2.5">
              <div className="p-2.5 bg-indigo-100 text-indigo-700 rounded-xl">
                <PhoneCall className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  AI Outbound Voice Call
                </h3>
                <p className="text-xs text-slate-500">
                  Calling <strong>{callTargetAppt.patient?.full_name || 'Patient'}</strong> via Twilio
                </p>
              </div>
            </div>

            {callFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border ${
                  callFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {callFeedback.text}
              </div>
            )}

            <form onSubmit={handleLaunchAiCall} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Patient Phone Number (E.164) *
                </label>
                <input
                  type="tel"
                  required
                  value={callPhone}
                  onChange={(e) => setCallPhone(e.target.value)}
                  placeholder="+15551234567 or +919876543210"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  AI Call Objective / Script Prompt *
                </label>
                <textarea
                  required
                  rows={3}
                  value={callPurpose}
                  onChange={(e) => setCallPurpose(e.target.value)}
                  placeholder="What should the AI coordinator discuss with the patient?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCallTargetAppt(null)}
                  className="w-1/2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2.5 rounded-xl text-xs transition"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={calling}
                  className="w-1/2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs shadow transition flex items-center justify-center space-x-1.5 disabled:opacity-50"
                >
                  {calling ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Dialing...</span>
                    </>
                  ) : (
                    <>
                      <PhoneCall className="h-3.5 w-3.5" />
                      <span>Start AI Call</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
