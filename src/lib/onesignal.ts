const ONESIGNAL_APP_ID =
  process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID || 'd505177d-ceb3-4a7d-9147-0a30ea3456af'

export interface PushNotificationInput {
  targetUserId: string
  title: string
  message: string
  url?: string
  data?: Record<string, string>
}

export async function sendOneSignalNotification({
  targetUserId,
  title,
  message,
  url = '/dashboard',
  data,
}: PushNotificationInput): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.ONESIGNAL_REST_API_KEY?.trim()

  if (!apiKey) {
    console.warn(
      '[OneSignal] ONESIGNAL_REST_API_KEY is not set in .env.local. Skipping OneSignal REST API push.'
    )
    return { sent: false, reason: 'ONESIGNAL_REST_API_KEY not configured' }
  }

  try {
    const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '')
    const fullUrl =
      url.startsWith('http') || !appBaseUrl ? url : `${appBaseUrl}${url}`

    const response = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Authorization: `Key ${apiKey}`,
      },
      body: JSON.stringify({
        app_id: ONESIGNAL_APP_ID,
        target_channel: 'push',
        include_aliases: {
          external_id: [targetUserId],
        },
        headings: { en: title },
        contents: { en: message },
        ...(fullUrl.startsWith('http') ? { url: fullUrl } : {}),
        ...(data ? { data } : {}),
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('[OneSignal] API error:', response.status, errorText)
      return { sent: false, reason: `HTTP ${response.status}: ${errorText}` }
    }

    const result = await response.json()
    if (result.errors) {
      console.warn('[OneSignal] Response warnings/errors:', result.errors)
    }

    return { sent: true }
  } catch (err) {
    console.error('[OneSignal] Failed to send push notification:', err)
    return { sent: false, reason: String(err) }
  }
}

export async function sendRealtimeAlert({
  targetUserId,
  title,
  message,
  url = '/dashboard',
  type = 'info',
}: {
  targetUserId: string
  title: string
  message: string
  url?: string
  type?: 'booking' | 'approved' | 'rejected' | 'completed' | 'room_unlocked' | 'info'
}) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  if (!supabaseUrl || !supabaseKey) return

  try {
    await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `notify:${targetUserId}`,
            event: 'hospital_notification',
            payload: {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              title,
              message,
              url,
              type,
              createdAt: new Date().toISOString(),
            },
          },
        ],
      }),
    })
  } catch (err) {
    console.error('[Realtime Alert] Broadcast error:', err)
  }
}
