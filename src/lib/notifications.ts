import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { sendNotification, setVapidDetails } from 'web-push'
import { createClient } from '@/lib/supabase/server'

export interface StoredPushSubscription {
  userId: string
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
  createdAt: string
}

export interface HospitalNotificationPayload {
  id?: string
  targetUserId: string
  title: string
  message: string
  url?: string
  type?: 'booking' | 'approved' | 'rejected' | 'completed' | 'room_unlocked' | 'test' | 'info'
}

const SUBSCRIPTIONS_FILE = path.join(os.tmpdir(), 'lifecare-push-subscriptions.json')

// In-memory cache so warm serverless instances don't depend solely on disk
const memoryStore = new Map<string, StoredPushSubscription[]>()

function configureWebPush(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@lifecare-hospital.local'

  if (!publicKey || !privateKey) {
    return false
  }

  setVapidDetails(subject, publicKey, privateKey)
  return true
}

async function readFileStore(): Promise<Record<string, StoredPushSubscription[]>> {
  try {
    const raw = await fs.readFile(SUBSCRIPTIONS_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null ? parsed : {}
  } catch {
    return {}
  }
}

async function writeFileStore(data: Record<string, StoredPushSubscription[]>) {
  try {
    await fs.writeFile(SUBSCRIPTIONS_FILE, JSON.stringify(data, null, 2), 'utf8')
  } catch (err) {
    console.warn('[PushStore] Unable to persist file store:', err)
  }
}

export async function savePushSubscription(
  userId: string,
  sub: { endpoint: string; keys: { p256dh: string; auth: string } }
) {
  const item: StoredPushSubscription = {
    userId,
    endpoint: sub.endpoint,
    keys: sub.keys,
    createdAt: new Date().toISOString(),
  }

  // 1. Try optional Supabase table if user created it
  try {
    const supabase = await createClient()
    const { error } = await supabase.from('push_subscriptions' as never).upsert(
      {
        user_id: userId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      } as never,
      { onConflict: 'endpoint' }
    )
    if (!error) return
  } catch {
    // Table may not exist yet; fall back cleanly
  }

  // 2. Fallback: in-memory + tmp file store
  const store = await readFileStore()
  const existing = store[userId] || memoryStore.get(userId) || []
  const filtered = existing.filter((s) => s.endpoint !== sub.endpoint)
  const updated = [item, ...filtered].slice(0, 5)

  memoryStore.set(userId, updated)
  store[userId] = updated
  await writeFileStore(store)
}

export async function removePushSubscription(userId: string, endpoint: string) {
  try {
    const supabase = await createClient()
    await supabase
      .from('push_subscriptions' as never)
      .delete()
      .eq('user_id', userId)
      .eq('endpoint', endpoint)
  } catch {
    // Ignore if optional table does not exist
  }

  const store = await readFileStore()
  const existing = store[userId] || memoryStore.get(userId) || []
  const updated = existing.filter((s) => s.endpoint !== endpoint)
  memoryStore.set(userId, updated)
  store[userId] = updated
  await writeFileStore(store)
}

async function getUserSubscriptions(userId: string): Promise<StoredPushSubscription[]> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('push_subscriptions' as never)
      .select('user_id, endpoint, p256dh, auth, created_at')
      .eq('user_id', userId)

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map(
        (row: {
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          created_at?: string
        }) => ({
          userId: row.user_id,
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
          createdAt: row.created_at || new Date().toISOString(),
        })
      )
    }
  } catch {
    // Fallback to local store
  }

  const store = await readFileStore()
  return store[userId] || memoryStore.get(userId) || []
}

async function sendWebPush(payload: HospitalNotificationPayload) {
  if (!configureWebPush()) {
    return { sent: 0, reason: 'VAPID keys not configured' }
  }

  const subs = await getUserSubscriptions(payload.targetUserId)
  if (subs.length === 0) {
    return { sent: 0, reason: 'No push subscriptions for user' }
  }

  const notificationData = JSON.stringify({
    title: payload.title,
    body: payload.message,
    url: payload.url || '/dashboard',
    tag: `${payload.type || 'hospital'}-${payload.id || Date.now()}`,
  })

  let sentCount = 0
  for (const sub of subs) {
    try {
      await sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys,
        },
        notificationData
      )
      sentCount += 1
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? (err as { statusCode?: number }).statusCode
          : undefined
      // Clean up expired or revoked subscriptions (404 / 410)
      if (statusCode === 404 || statusCode === 410) {
        await removePushSubscription(payload.targetUserId, sub.endpoint)
      } else {
        console.warn('[WebPush] Delivery error:', err)
      }
    }
  }

  return { sent: sentCount }
}

async function sendRealtimeBroadcast(payload: HospitalNotificationPayload) {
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
            topic: `notify:${payload.targetUserId}`,
            event: 'hospital_notification',
            payload: {
              id:
                payload.id ||
                `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              title: payload.title,
              message: payload.message,
              url: payload.url || '/dashboard',
              type: payload.type || 'info',
              createdAt: new Date().toISOString(),
            },
          },
        ],
      }),
    })
  } catch (err) {
    console.error('[Realtime Notification] Broadcast error:', err)
  }
}

export async function dispatchHospitalNotification(
  payload: HospitalNotificationPayload
) {
  await Promise.allSettled([
    sendWebPush(payload),
    sendRealtimeBroadcast(payload),
  ])
}
