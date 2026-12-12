import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { dispatchHospitalNotification } from '@/lib/notifications'

export async function POST() {
  try {
    const supabase = await createClient()
    const { data: claimsData } = await supabase.auth.getClaims()
    const userId = claimsData?.claims?.sub

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', userId)
      .single()

    const isDoctor = profile?.role === 'doctor'

    await dispatchHospitalNotification({
      targetUserId: userId,
      title: isDoctor ? 'Doctor Alert System Active' : 'Patient Alert System Active',
      message: isDoctor
        ? `Hello ${profile?.full_name || 'Doctor'}, you will receive instant push & live alerts whenever patients book slots.`
        : `Hello ${profile?.full_name || 'Patient'}, you will receive instant push & live alerts when a doctor approves your slot.`,
      url: '/dashboard',
      type: 'test',
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[Test Notification API]', err)
    return NextResponse.json(
      { error: 'Failed to trigger test notification' },
      { status: 500 }
    )
  }
}
