'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Bell, BellRing, CheckCircle2, Send, X } from 'lucide-react'

interface AlertItem {
  id: string
  title: string
  message: string
  url: string
  type: string
  createdAt: string
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(660, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.3)
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

export default function NotificationBell({
  userId,
}: {
  userId: string | null
}) {
  const router = useRouter()
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [readIds, setReadIds] = useState<string[]>([])
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [activeToast, setActiveToast] = useState<AlertItem | null>(null)
  const [pushState, setPushState] = useState<
    'unknown' | 'granted' | 'denied' | 'default' | 'unsupported'
  >('unknown')
  const [testingPush, setTestingPush] = useState(false)
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null)

  const readStorageKey = userId ? `lifecare_read_notifs_${userId}` : null

  const syncPushSubscription = useCallback(
    async (reg: ServiceWorkerRegistration) => {
      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      if (!vapidPublicKey || !('pushManager' in reg)) return

      try {
        let subscription = await reg.pushManager.getSubscription()
        if (!subscription) {
          const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey)
          subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
          })
        }

        const subJson = subscription.toJSON()
        if (subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth) {
          await fetch('/api/notifications/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              endpoint: subJson.endpoint,
              keys: subJson.keys,
            }),
          })
        }
      } catch (err) {
        console.warn('[WebPush] Subscription sync skipped:', err)
      }
    },
    []
  )

  // Register custom Service Worker (/sw.js) and load persisted notifications
  useEffect(() => {
    if (!userId) return

    let cancelled = false

    async function initNotifications() {
      // Restore read IDs from localStorage
      if (readStorageKey) {
        try {
          const saved = localStorage.getItem(readStorageKey)
          if (saved && !cancelled) {
            setReadIds(JSON.parse(saved))
          }
        } catch {
          // Ignore storage parse error
        }
      }

      // Fetch persisted appointment notifications from Supabase
      try {
        const res = await fetch('/api/notifications')
        if (res.ok && !cancelled) {
          const data = await res.json()
          if (Array.isArray(data.notifications)) {
            setAlerts(data.notifications)
          }
        }
      } catch (err) {
        console.warn('[Notifications] Failed to load history:', err)
      }

      // Register custom Service Worker & check permission
      if (typeof window === 'undefined' || !('Notification' in window)) {
        if (!cancelled) setPushState('unsupported')
        return
      }

      const perm = Notification.permission
      if (!cancelled) setPushState(perm)

      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
          })
          swRegRef.current = reg
          if (perm === 'granted') {
            await syncPushSubscription(reg)
          }
        } catch (err) {
          console.warn('[SW] Service Worker registration failed:', err)
        }
      }
    }

    initNotifications()

    return () => {
      cancelled = true
    }
  }, [userId, readStorageKey, syncPushSubscription])

  // Subscribe to real-time alerts for this user via Supabase Realtime Broadcast
  useEffect(() => {
    if (!userId) return

    const supabase = createClient()
    const channel = supabase
      .channel(`notify:${userId}`)
      .on('broadcast', { event: 'hospital_notification' }, async ({ payload }) => {
        const alert: AlertItem = {
          id: payload?.id || `rt-${payload?.createdAt || ''}`,
          title: payload?.title || 'Hospital Notification',
          message: payload?.message || '',
          url: payload?.url || '/dashboard',
          type: payload?.type || 'info',
          createdAt: payload?.createdAt || new Date().toISOString(),
        }

        setAlerts((prev) => {
          const deduped = prev.filter((item) => item.id !== alert.id)
          return [alert, ...deduped].slice(0, 20)
        })
        setActiveToast(alert)
        playNotificationChime()
        window.dispatchEvent(
          new CustomEvent('hospital-notification', { detail: alert })
        )
        router.refresh()

        // Display native desktop notification via custom Service Worker when tab is open
        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            const reg =
              swRegRef.current ||
              ('serviceWorker' in navigator
                ? await navigator.serviceWorker.ready
                : null)
            if (reg) {
              await reg.showNotification(alert.title, {
                body: alert.message,
                icon: '/next.svg',
                tag: alert.id,
                data: { url: alert.url },
              })
            } else {
              new Notification(alert.title, { body: alert.message })
            }
          } catch {
            // Ignore restricted browser contexts
          }
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, router])

  // Auto-dismiss live toast after 8 seconds
  useEffect(() => {
    if (!activeToast) return
    const timer = setTimeout(() => setActiveToast(null), 8000)
    return () => clearTimeout(timer)
  }, [activeToast])

  const markAllRead = () => {
    const allIds = alerts.map((a) => a.id)
    setReadIds(allIds)
    if (readStorageKey) {
      try {
        localStorage.setItem(readStorageKey, JSON.stringify(allIds))
      } catch {
        // Ignore quota errors
      }
    }
  }

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return

    try {
      const result = await Notification.requestPermission()
      setPushState(result)

      if (result === 'granted' && 'serviceWorker' in navigator) {
        const reg =
          swRegRef.current ||
          (await navigator.serviceWorker.register('/sw.js', { scope: '/' }))
        swRegRef.current = reg
        await syncPushSubscription(reg)
      }
    } catch (err) {
      console.warn('[Notifications] Permission error:', err)
    }
  }

  const handleTestNotification = async () => {
    setTestingPush(true)
    try {
      await fetch('/api/notifications/test', { method: 'POST' })
    } finally {
      setTestingPush(false)
    }
  }

  if (!userId) return null

  const unreadCount = alerts.filter((a) => !readIds.includes(a.id)).length

  return (
    <>
      <div className="relative flex items-center space-x-2">
        {pushState === 'default' && (
          <button
            type="button"
            onClick={handleEnablePush}
            className="hidden sm:inline-flex items-center space-x-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition"
            title="Enable browser desktop notifications for bookings and approvals"
          >
            <BellRing className="h-3.5 w-3.5 text-amber-600" />
            <span>Enable Push Alerts</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            const nextOpen = !dropdownOpen
            setDropdownOpen(nextOpen)
            if (nextOpen) markAllRead()
          }}
          className="relative p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition"
          title="Notifications"
          aria-label="Toggle notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>

        {dropdownOpen && (
          <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Notifications
              </span>

              <div className="flex items-center space-x-2">
                {pushState === 'granted' ? (
                  <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Push Active</span>
                  </span>
                ) : pushState === 'denied' ? (
                  <span className="text-[11px] text-red-600 font-medium">
                    Blocked in Browser
                  </span>
                ) : pushState !== 'unsupported' ? (
                  <button
                    type="button"
                    onClick={handleEnablePush}
                    className="text-[11px] font-semibold text-blue-600 hover:underline"
                  >
                    Enable Web Push
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={handleTestNotification}
                  disabled={testingPush}
                  className="inline-flex items-center space-x-1 bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 py-1 rounded-md text-[11px] font-semibold transition disabled:opacity-50"
                  title="Send yourself a live test notification"
                >
                  <Send className="h-3 w-3" />
                  <span>{testingPush ? 'Sending...' : 'Test'}</span>
                </button>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {alerts.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No notifications yet. You will be notified immediately when appointments are booked or approved.
                </p>
              ) : (
                alerts.map((alert) => (
                  <Link
                    key={alert.id}
                    href={alert.url}
                    onClick={() => setDropdownOpen(false)}
                    className="block p-3.5 hover:bg-blue-50/50 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">
                        {alert.title}
                      </p>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {new Date(alert.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {alert.message}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Popup Toast */}
      {activeToast && (
        <div className="fixed bottom-5 left-5 z-50 max-w-sm bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border border-slate-700 flex items-start space-x-3">
          <div className="p-2 bg-blue-600 rounded-xl shrink-0">
            <BellRing className="h-4 w-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-white">{activeToast.title}</p>
            <p className="text-xs text-slate-300 mt-0.5">
              {activeToast.message}
            </p>
            <Link
              href={activeToast.url}
              onClick={() => setActiveToast(null)}
              className="inline-block mt-2 text-xs font-semibold text-emerald-400 hover:underline"
            >
              View details →
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setActiveToast(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Close notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  )
}
