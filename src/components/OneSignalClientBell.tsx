'use client'

import React, { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Bell, BellRing, CheckCircle2, X } from 'lucide-react'

interface OneSignalUserApi {
  externalId?: string | null
  addTag?: (key: string, value: string) => Promise<void>
}

interface OneSignalNotificationsApi {
  permission?: boolean
  requestPermission?: () => Promise<boolean>
}

interface OneSignalInstance {
  User?: OneSignalUserApi
  Notifications?: OneSignalNotificationsApi
  Slidedown?: {
    promptPush?: () => Promise<void>
  }
  login?: (externalId: string) => Promise<void>
  logout?: () => Promise<void>
}

declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: OneSignalInstance) => void | Promise<void>>
  }
}

interface AlertItem {
  id: string
  title: string
  message: string
  url: string
  type: string
  createdAt: string
  read?: boolean
}

export default function OneSignalClientBell({
  userId,
  role,
}: {
  userId: string | null
  role: 'doctor' | 'user' | null
}) {
  const router = useRouter()
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [activeToast, setActiveToast] = useState<AlertItem | null>(null)
  const [pushGranted, setPushGranted] = useState<boolean | null>(null)
  const loggedInRef = useRef<string | null>(null)

  // Sync Supabase authenticated user with OneSignal external_id
  useEffect(() => {
    window.OneSignalDeferred = window.OneSignalDeferred || []
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        if (typeof OneSignal.Notifications?.permission === 'boolean') {
          setPushGranted(OneSignal.Notifications.permission)
        } else if (typeof Notification !== 'undefined') {
          setPushGranted(Notification.permission === 'granted')
        }

        if (userId) {
          if (OneSignal.User?.externalId !== userId && OneSignal.login) {
            await OneSignal.login(userId)
          }
          if (role && OneSignal.User?.addTag) {
            await OneSignal.User.addTag('role', role)
          }
          loggedInRef.current = userId
        } else if (loggedInRef.current || OneSignal.User?.externalId) {
          if (OneSignal.logout) {
            await OneSignal.logout()
          }
          loggedInRef.current = null
        }
      } catch (err) {
        console.warn('[OneSignal] User sync warning:', err)
      }
    })
  }, [userId, role])

  // Subscribe to real-time alerts for this user
  useEffect(() => {
    if (!userId) return

    const supabase = createClient()
    const channel = supabase
      .channel(`notify:${userId}`)
      .on('broadcast', { event: 'hospital_notification' }, ({ payload }) => {
        const alert: AlertItem = {
          id: payload?.id || String(Date.now()),
          title: payload?.title || 'Hospital Notification',
          message: payload?.message || '',
          url: payload?.url || '/dashboard',
          type: payload?.type || 'info',
          createdAt: payload?.createdAt || new Date().toISOString(),
          read: false,
        }

        setAlerts((prev) => [alert, ...prev].slice(0, 15))
        setActiveToast(alert)
        window.dispatchEvent(new CustomEvent('hospital-notification', { detail: alert }))
        router.refresh()

        // Fire browser notification if granted while tab is open
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(alert.title, {
              body: alert.message,
            })
          } catch {
            // Service worker / mobile contexts may disallow direct Notification constructor
          }
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, router])

  // Auto-dismiss active toast after 8 seconds
  useEffect(() => {
    if (!activeToast) return
    const timer = setTimeout(() => setActiveToast(null), 8000)
    return () => clearTimeout(timer)
  }, [activeToast])

  const handleEnablePush = () => {
    window.OneSignalDeferred = window.OneSignalDeferred || []
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        if (OneSignal.Notifications?.requestPermission) {
          const accepted = await OneSignal.Notifications.requestPermission()
          setPushGranted(accepted)
        } else if (OneSignal.Slidedown?.promptPush) {
          await OneSignal.Slidedown.promptPush()
        }
      } catch (err) {
        console.warn('[OneSignal] Permission prompt error:', err)
      }
    })
  }

  if (!userId) return null

  const unreadCount = alerts.filter((a) => !a.read).length

  return (
    <>
      <div className="relative flex items-center space-x-2">
        {pushGranted === false && (
          <button
            type="button"
            onClick={handleEnablePush}
            className="hidden sm:inline-flex items-center space-x-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition"
            title="Allow push notifications for appointment updates"
          >
            <BellRing className="h-3.5 w-3.5 text-amber-600" />
            <span>Enable Push Alerts</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setDropdownOpen((prev) => !prev)
            setAlerts((prev) => prev.map((a) => ({ ...a, read: true })))
          }}
          className="relative p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition"
          title="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>

        {dropdownOpen && (
          <div className="absolute right-0 top-12 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Notifications
              </span>
              {pushGranted ? (
                <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Push Active</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleEnablePush}
                  className="text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  Enable Web Push
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {alerts.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No new notifications yet. You will be alerted here and via push when bookings are created or approved.
                </p>
              ) : (
                alerts.map((alert) => (
                  <Link
                    key={alert.id}
                    href={alert.url}
                    onClick={() => setDropdownOpen(false)}
                    className="block p-3.5 hover:bg-blue-50/50 transition"
                  >
                    <p className="text-xs font-bold text-slate-900">{alert.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{alert.message}</p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {new Date(alert.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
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
            <p className="text-xs text-slate-300 mt-0.5">{activeToast.message}</p>
            <Link
              href={activeToast.url}
              onClick={() => setActiveToast(null)}
              className="inline-block mt-2 text-xs font-semibold text-emerald-400 hover:underline"
            >
              Open now →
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
