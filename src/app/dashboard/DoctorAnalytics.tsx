'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  TrendingUp,
  Users,
  Video,
  XCircle,
} from 'lucide-react'

export interface AnalyticsAppointment {
  id: string
  patient_id: string
  doctor_id: string
  scheduled_start: string
  scheduled_end: string
  status: 'pending' | 'accepted' | 'rejected' | 'completed' | 'cancelled'
  symptoms_description: string
  doctor_notes: string | null
  prescription: string | null
  room_id: string
  is_room_unlocked: boolean
  created_at: string
  updated_at: string
  patient?: { full_name?: string; phone?: string | null } | null
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  const totalMinutes = Math.round(ms / 60000)
  if (totalMinutes < 1) return '< 1m'
  if (totalMinutes < 60) return `${totalMinutes}m`
  const hours = totalMinutes / 60
  if (hours < 24) return `${hours.toFixed(1)}h`
  return `${(hours / 24).toFixed(1)}d`
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'have',
  'has',
  'from',
  'that',
  'this',
  'been',
  'last',
  'since',
  'days',
  'feeling',
  'pain',
  'issue',
  'problem',
  'need',
  'please',
  'doctor',
  'very',
  'some',
  'about',
])

export default function DoctorAnalytics({
  appointments,
  doctorId,
  messageCount,
  onGoToRequests,
}: {
  appointments: AnalyticsAppointment[]
  doctorId: string
  messageCount: number
  onGoToRequests: () => void
}) {
  const [scope, setScope] = useState<'all' | 'mine'>('all')
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('all')
  const [nowMs, setNowMs] = useState<number>(0)

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setNowMs(Date.now())
    })
    return () => cancelAnimationFrame(id)
  }, [appointments])

  const filtered = useMemo(() => {
    const cutoff =
      range === '7d' && nowMs > 0
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : range === '30d' && nowMs > 0
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0

    return appointments.filter((a) => {
      if (scope === 'mine' && a.doctor_id !== doctorId) return false
      if (cutoff > 0 && new Date(a.created_at).getTime() < cutoff) return false
      return true
    })
  }, [appointments, scope, range, doctorId, nowMs])

  const stats = useMemo(() => {
    const total = filtered.length
    const pending = filtered.filter((a) => a.status === 'pending').length
    const accepted = filtered.filter((a) => a.status === 'accepted').length
    const completed = filtered.filter((a) => a.status === 'completed').length
    const rejected = filtered.filter((a) => a.status === 'rejected').length
    const cancelled = filtered.filter((a) => a.status === 'cancelled').length

    const responded = total - pending
    const responseRate = total > 0 ? Math.round((responded / total) * 100) : 0

    const reviewedDecisions = accepted + completed + rejected
    const approvedCount = accepted + completed
    const approvalRate =
      reviewedDecisions > 0
        ? Math.round((approvedCount / reviewedDecisions) * 100)
        : 0

    const completionRate =
      approvedCount > 0 ? Math.round((completed / approvedCount) * 100) : 0

    const unlockedRooms = filtered.filter((a) => a.is_room_unlocked).length
    const uniquePatients = new Set(filtered.map((a) => a.patient_id)).size

    const documentedCount = filtered.filter(
      (a) =>
        (a.status === 'accepted' || a.status === 'completed') &&
        (Boolean(a.doctor_notes?.trim()) || Boolean(a.prescription?.trim()))
    ).length
    const documentationRate =
      approvedCount > 0
        ? Math.round((documentedCount / approvedCount) * 100)
        : 0

    // Response speed buckets based on updated_at - created_at for reviewed requests
    let fastCount = 0
    let sameDayCount = 0
    let slowCount = 0
    let totalResponseMs = 0
    let measuredResponses = 0

    for (const a of filtered) {
      if (a.status === 'pending') continue
      const diff = Math.max(
        0,
        new Date(a.updated_at).getTime() - new Date(a.created_at).getTime()
      )
      totalResponseMs += diff
      measuredResponses += 1
      const hours = diff / (1000 * 60 * 60)
      if (hours <= 1) fastCount += 1
      else if (hours <= 24) sameDayCount += 1
      else slowCount += 1
    }

    const avgResponseMs =
      measuredResponses > 0 ? totalResponseMs / measuredResponses : 0

    // Top symptom keywords
    const wordCounts = new Map<string, number>()
    for (const a of filtered) {
      const words = (a.symptoms_description || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
      for (const w of words) {
        if (w.length < 4 || STOP_WORDS.has(w)) continue
        wordCounts.set(w, (wordCounts.get(w) || 0) + 1)
      }
    }
    const topSymptoms = Array.from(wordCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)

    // 7-day trend buckets
    const days: Array<{
      key: string
      label: string
      total: number
      approved: number
    }> = []

    if (nowMs > 0) {
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(nowMs - i * 24 * 60 * 60 * 1000)
        const key = d.toISOString().slice(0, 10)
        const label = d.toLocaleDateString(undefined, { weekday: 'short' })
        days.push({ key, label, total: 0, approved: 0 })
      }
      const dayMap = new Map(days.map((d) => [d.key, d]))
      for (const a of filtered) {
        const key = new Date(a.created_at).toISOString().slice(0, 10)
        const bucket = dayMap.get(key)
        if (bucket) {
          bucket.total += 1
          if (a.status === 'accepted' || a.status === 'completed') {
            bucket.approved += 1
          }
        }
      }
    }

    return {
      total,
      pending,
      accepted,
      completed,
      rejected,
      cancelled,
      responded,
      responseRate,
      approvalRate,
      completionRate,
      unlockedRooms,
      uniquePatients,
      documentationRate,
      avgResponseMs,
      fastCount,
      sameDayCount,
      slowCount,
      topSymptoms,
      days,
    }
  }, [filtered, nowMs])

  // Donut segments calculation
  const donutSegments = useMemo(() => {
    const raw = [
      { label: 'Accepted', value: stats.accepted, color: '#10b981' },
      { label: 'Completed', value: stats.completed, color: '#2563eb' },
      { label: 'Pending', value: stats.pending, color: '#f59e0b' },
      { label: 'Declined', value: stats.rejected, color: '#ef4444' },
      { label: 'Cancelled', value: stats.cancelled, color: '#94a3b8' },
    ]
    const total = stats.total || 1
    const radius = 52
    const circumference = 2 * Math.PI * radius
    let offset = 0

    return raw.map((seg) => {
      const fraction = stats.total > 0 ? seg.value / total : 0
      const dash = fraction * circumference
      const item = {
        ...seg,
        pct: stats.total > 0 ? Math.round((seg.value / total) * 100) : 0,
        dashArray: `${dash} ${circumference - dash}`,
        dashOffset: -offset,
      }
      offset += dash
      return item
    })
  }, [stats])

  const maxDayTotal = Math.max(1, ...stats.days.map((d) => d.total))
  const pendingList = filtered.filter((a) => a.status === 'pending').slice(0, 4)

  return (
    <div className="space-y-6">
      {/* Analytics Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            <span>Doctor Request & Response Analytics</span>
          </h2>
          <p className="text-xs text-slate-500">
            Real-time breakdown of incoming patient requests, approval rates, response speed, and telemedicine activity
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-lg transition ${
                scope === 'all'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Hospital
            </button>
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={`px-3 py-1.5 rounded-lg transition ${
                scope === 'mine'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Assigned to Me
            </button>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            {(
              [
                ['7d', '7 Days'],
                ['30d', '30 Days'],
                ['all', 'All Time'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`px-3 py-1.5 rounded-lg transition ${
                  range === key
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Incoming Requests
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900">
            {stats.total}
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-amber-700 font-semibold">
              {stats.pending} pending review
            </span>
            <span className="text-slate-500 inline-flex items-center space-x-1">
              <Users className="h-3.5 w-3.5" />
              <span>{stats.uniquePatients} patients</span>
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Response Rate
            </span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900">
            {stats.responseRate}%
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-indigo-600 h-full rounded-full transition-all"
              style={{ width: `${stats.responseRate}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            {stats.responded} of {stats.total} handled • Avg:{' '}
            <strong className="text-slate-800">
              {formatDuration(stats.avgResponseMs)}
            </strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Approval Rate
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-emerald-700">
            {stats.approvalRate}%
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all"
              style={{ width: `${stats.approvalRate}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            {stats.accepted + stats.completed} approved vs {stats.rejected}{' '}
            declined
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Video & Clinical Ops
            </span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-xl">
              <Video className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900">
            {stats.unlockedRooms}
          </div>
          <p className="text-xs text-slate-600">
            Active WebRTC rooms •{' '}
            <strong className="text-blue-700">{stats.completed}</strong>{' '}
            completed ({stats.completionRate}%)
          </p>
          <p className="text-[11px] text-slate-400">
            Notes/Rx documented: {stats.documentationRate}%
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Day Request & Response Volume Bar Chart (2 cols) */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                7-Day Patient Request & Approval Trend
              </h3>
              <p className="text-xs text-slate-500">
                Daily incoming bookings compared against accepted/completed consultations
              </p>
            </div>
            <div className="flex items-center space-x-4 text-xs">
              <span className="inline-flex items-center space-x-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" />
                <span>Total Requests</span>
              </span>
              <span className="inline-flex items-center space-x-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                <span>Approved</span>
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-2 pt-4 border-b border-slate-100 pb-2">
            {stats.days.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                Loading daily trend...
              </div>
            ) : (
              stats.days.map((day) => {
                const totalHeightPct = Math.round((day.total / maxDayTotal) * 100)
                const approvedHeightPct = Math.round(
                  (day.approved / maxDayTotal) * 100
                )

                return (
                  <div
                    key={day.key}
                    className="flex-1 flex flex-col items-center h-full justify-end group"
                  >
                    <div className="text-[10px] font-bold text-slate-500 mb-1">
                      {day.total > 0 ? day.total : ''}
                    </div>
                    <div className="w-full max-w-[44px] flex-1 flex items-end justify-center gap-1">
                      <div
                        className="w-1/2 bg-blue-500 rounded-t-md transition-all group-hover:bg-blue-600"
                        style={{
                          height: `${Math.max(day.total > 0 ? 10 : 3, totalHeightPct)}%`,
                        }}
                        title={`${day.label}: ${day.total} requests`}
                      />
                      <div
                        className="w-1/2 bg-emerald-500 rounded-t-md transition-all group-hover:bg-emerald-600"
                        style={{
                          height: `${Math.max(
                            day.approved > 0 ? 10 : 3,
                            approvedHeightPct
                          )}%`,
                        }}
                        title={`${day.label}: ${day.approved} approved`}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 mt-2">
                      {day.label}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Status Distribution Donut Chart (1 col) */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">
              Request Status Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Share of all patient booking outcomes
            </p>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-36 h-36">
              <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
                <circle
                  cx="64"
                  cy="64"
                  r="52"
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="16"
                />
                {stats.total > 0 &&
                  donutSegments.map((seg) =>
                    seg.value > 0 ? (
                      <circle
                        key={seg.label}
                        cx="64"
                        cy="64"
                        r="52"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                      />
                    ) : null
                  )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold text-slate-900">
                  {stats.total}
                </span>
                <span className="text-[10px] font-semibold text-slate-500 uppercase">
                  Requests
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {donutSegments.map((seg) => (
              <div
                key={seg.label}
                className="flex items-center justify-between"
              >
                <div className="flex items-center space-x-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-700 font-medium">{seg.label}</span>
                </div>
                <span className="font-bold text-slate-900">
                  {seg.value}{' '}
                  <span className="text-slate-400 font-normal">
                    ({seg.pct}%)
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Insights Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Response Speed & Engagement */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
            <Clock className="h-4 w-4 text-indigo-600" />
            <span>Response Speed & Engagement</span>
          </h3>

          <div className="space-y-3 text-xs">
            {[
              {
                label: 'Fast Response (< 1 hr)',
                count: stats.fastCount,
                barColor: 'bg-emerald-500',
              },
              {
                label: 'Same-Day (1–24 hrs)',
                count: stats.sameDayCount,
                barColor: 'bg-blue-500',
              },
              {
                label: 'Over 24 hrs',
                count: stats.slowCount,
                barColor: 'bg-amber-500',
              },
              {
                label: 'Awaiting Response',
                count: stats.pending,
                barColor: 'bg-red-400',
              },
            ].map((row) => {
              const pct =
                stats.total > 0 ? Math.round((row.count / stats.total) * 100) : 0
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-medium">
                      {row.label}
                    </span>
                    <span className="font-bold text-slate-800">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`${row.barColor} h-full rounded-full`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-50 p-3 rounded-xl">
              <div className="text-slate-500 flex items-center space-x-1">
                <MessageSquare className="h-3.5 w-3.5 text-teal-600" />
                <span>Chat Messages</span>
              </div>
              <p className="text-lg font-extrabold text-slate-900 mt-0.5">
                {messageCount}
              </p>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl">
              <div className="text-slate-500 flex items-center space-x-1">
                <FileText className="h-3.5 w-3.5 text-blue-600" />
                <span>Notes Coverage</span>
              </div>
              <p className="text-lg font-extrabold text-slate-900 mt-0.5">
                {stats.documentationRate}%
              </p>
            </div>
          </div>
        </div>

        {/* Top Symptom Topics */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
            <Activity className="h-4 w-4 text-rose-600" />
            <span>Top Reported Symptoms / Topics</span>
          </h3>

          {stats.topSymptoms.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Symptom trends will populate as patients submit appointment requests.
            </p>
          ) : (
            <div className="space-y-2.5">
              {stats.topSymptoms.map(([word, count]) => {
                const maxCount = stats.topSymptoms[0][1] || 1
                const pct = Math.round((count / maxCount) * 100)
                return (
                  <div key={word} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="capitalize font-semibold text-slate-800">
                        {word}
                      </span>
                      <span className="text-slate-500">
                        {count} mention{count === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="bg-rose-500 h-full rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Pending Action Queue */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
                <XCircle className="h-4 w-4 text-amber-500" />
                <span>Awaiting Doctor Action</span>
              </h3>
              <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                {stats.pending} pending
              </span>
            </div>

            {pendingList.length === 0 ? (
              <div className="py-8 text-center text-xs text-emerald-700 bg-emerald-50 rounded-2xl border border-emerald-100">
                All incoming patient requests have been responded to!
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingList.map((appt) => (
                  <div
                    key={appt.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {appt.patient?.full_name || 'Patient'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {new Date(appt.scheduled_start).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-slate-600 line-clamp-1">
                      {appt.symptoms_description}
                    </p>
                    <div className="flex items-center space-x-2 pt-1">
                      <Link
                        href={`/chat/${appt.id}`}
                        className="text-teal-700 font-semibold hover:underline"
                      >
                        Chat
                      </Link>
                      <span className="text-slate-300">•</span>
                      <button
                        type="button"
                        onClick={onGoToRequests}
                        className="text-blue-600 font-semibold hover:underline"
                      >
                        Review & Accept →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToRequests}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl text-xs transition shadow-sm"
          >
            Manage All Appointments & Requests
          </button>
        </div>
      </div>
    </div>
  )
}
