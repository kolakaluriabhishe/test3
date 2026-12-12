import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  removePushSubscription,
  savePushSubscription,
} from '@/lib/notifications'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: claimsData } = await supabase.auth.getClaims()
    const userId = claimsData?.claims?.sub

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const endpoint = body?.endpoint
    const keys = body?.keys

    if (
      typeof endpoint !== 'string' ||
      !endpoint ||
      typeof keys?.p256dh !== 'string' ||
      typeof keys?.auth !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Invalid PushSubscription payload' },
        { status: 400 }
      )
    }

    await savePushSubscription(userId, {
      endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[Subscribe API]', err)
    return NextResponse.json(
      { error: 'Failed to store push subscription' },
      { status: 500 }
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: claimsData } = await supabase.auth.getClaims()
    const userId = claimsData?.claims?.sub

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const endpoint = body?.endpoint
    if (typeof endpoint === 'string' && endpoint) {
      await removePushSubscription(userId, endpoint)
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[Unsubscribe API]', err)
    return NextResponse.json(
      { error: 'Failed to remove push subscription' },
      { status: 500 }
    )
  }
}
