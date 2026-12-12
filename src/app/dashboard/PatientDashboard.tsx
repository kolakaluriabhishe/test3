'use client'

import React, { useCallback, useState } from 'react'
import Link from 'next/link'
import { createBooking } from './actions'
import { Calendar, Clock, Video, User, CheckCircle2, XCircle, AlertCircle, Plus, Stethoscope, MessageSquare } from 'lucide-react'

export default function PatientDashboard({
  profile,
  preselectedDoctorId,
}: {
  profile: any
  preselectedDoctorId?: string
}) {
  const [appointments, setAppointments] = useState<any[]>([])
  const [doctors, setDoctors] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDoctorId, setSelectedDoctorId] = useState(preselectedDoctorId || '')
  const [scheduledDate, setScheduledDate] = useState('')
  const [scheduledTime, setScheduledTime] = useState('')
  const [symptoms, setSymptoms] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Fetch Patient Appointments and List of Doctors
  const loadData = useCallback(async () => {
    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()

    // Fetch appointments where current user is patient
    const { data: apptData } = await supabase
      .from('appointments')
      .select(`
        *,
        doctor:profiles!appointments_doctor_id_fkey(full_name, specialization, department)
      `)
      .eq('patient_id', profile.id)
      .order('scheduled_start', { ascending: false })

    if (apptData) setAppointments(apptData)

    // Fetch doctors list for booking form
    const { data: docData } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'doctor')

    if (docData) {
      setDoctors(docData)
      setSelectedDoctorId((prev) => prev || (docData.length > 0 ? docData[0].id : ''))
    }

    setLoading(false)
  }, [profile.id])

  React.useEffect(() => {
    loadData()

    const handleNotification = () => {
      loadData()
    }
    window.addEventListener('hospital-notification', handleNotification)
    return () => {
      window.removeEventListener('hospital-notification', handleNotification)
    }
  }, [profile.id, preselectedDoctorId, loadData])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Booking Form (1 Column) */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-xl font-bold text-slate-900 flex items-center space-x-2">
            <Calendar className="h-6 w-6 text-emerald-600" />
            <span>Book Appointment</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Request a consultation slot with a hospital specialist
          </p>
        </div>

        <form
          action={async (formData) => {
            setSubmitting(true)
            formData.append('doctorId', selectedDoctorId)
            await createBooking(formData)
            setSubmitting(false)
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Select Specialist Doctor *
            </label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              required
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 text-sm"
            >
              <option value="">-- Choose Doctor --</option>
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.full_name} ({doc.specialization || 'General'}) - ${doc.consultation_fee || 50}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Date *
              </label>
              <input
                type="date"
                name="scheduledDate"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                required
                min={new Date().toISOString().split('T')[0]}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Time Slot *
              </label>
              <input
                type="time"
                name="scheduledTime"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Reason / Symptoms *
            </label>
            <textarea
              name="symptoms"
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              required
              rows={3}
              placeholder="Describe health concern or symptoms..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedDoctorId}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl shadow-md transition disabled:opacity-50 text-sm"
          >
            {submitting ? 'Submitting Request...' : 'Submit Booking Request'}
          </button>
        </form>
      </div>

      {/* Patient Appointments List (2 Columns) */}
      <div className="lg:col-span-2 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Your Appointment History</h2>
            <p className="text-xs text-slate-500">Track doctor approval & access your WebRTC Video Consultation Rooms</p>
          </div>
          <span className="bg-slate-100 text-slate-700 text-xs font-bold px-3 py-1 rounded-full">
            Total: {appointments.length}
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm">Loading appointment history...</div>
        ) : appointments.length > 0 ? (
          <div className="space-y-4">
            {appointments.map((appt) => {
              const startDate = new Date(appt.scheduled_start)
              const isAccepted = appt.status === 'accepted'
              const canJoinRoom = isAccepted || appt.is_room_unlocked

              return (
                <div key={appt.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center">
                        <Stethoscope className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900">{appt.doctor?.full_name || 'Specialist Doctor'}</h3>
                        <p className="text-xs text-slate-500">{appt.doctor?.specialization || 'Department Specialist'}</p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                        appt.status === 'accepted' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                        appt.status === 'pending' ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                        appt.status === 'completed' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {appt.status}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 bg-slate-50 p-4 rounded-xl">
                    <div className="space-y-1">
                      <p className="flex items-center space-x-1.5 text-slate-800 font-semibold">
                        <Calendar className="h-4 w-4 text-slate-500" />
                        <span>{startDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      </p>
                      <p className="flex items-center space-x-1.5 text-slate-600">
                        <Clock className="h-4 w-4 text-slate-500" />
                        <span>{startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </p>
                    </div>

                    <div>
                      <p className="font-semibold text-slate-700">Symptoms / Note:</p>
                      <p className="text-slate-600 line-clamp-2">{appt.symptoms_description}</p>
                    </div>
                  </div>

                  {/* Doctor Notes / Prescription if available */}
                  {(appt.doctor_notes || appt.prescription) && (
                    <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-xs space-y-1">
                      {appt.doctor_notes && <p><strong>Doctor Notes:</strong> {appt.doctor_notes}</p>}
                      {appt.prescription && <p><strong>Prescription:</strong> {appt.prescription}</p>}
                    </div>
                  )}

                  {/* Appointment Chat & WebRTC Video Room Actions */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                    <Link
                      href={`/chat/${appt.id}`}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-3 rounded-xl flex items-center justify-center space-x-2 shadow-sm transition text-sm shrink-0"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>
                        {appt.status === 'pending' || appt.status === 'accepted'
                          ? 'Chat with Doctor'
                          : 'View Chat History'}
                      </span>
                    </Link>

                    {canJoinRoom ? (
                      <Link
                        href={`/room/${appt.room_id}`}
                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl flex items-center justify-center space-x-2 shadow transition text-sm"
                      >
                        <Video className="h-5 w-5 text-emerald-300 animate-pulse" />
                        <span>Enter WebRTC Video Call Room</span>
                      </Link>
                    ) : (
                      <div className="flex-1 text-center py-3 px-3 bg-slate-100 text-slate-500 text-xs rounded-xl font-medium flex items-center justify-center space-x-2">
                        <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
                        <span>Video Room unlocks once doctor ACCEPTS</span>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="py-12 text-center bg-white rounded-3xl border border-dashed border-slate-300">
            <Calendar className="h-10 w-10 text-slate-400 mx-auto mb-2" />
            <p className="text-slate-600 font-semibold text-sm">No appointment requests yet.</p>
            <p className="text-xs text-slate-400 mt-1">Use the booking form on the left to schedule your consultation.</p>
          </div>
        )}
      </div>
    </div>
  )
}
