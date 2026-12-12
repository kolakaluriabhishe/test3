import { NextRequest, NextResponse } from 'next/server'
import { dispatchHospitalNotification } from '@/lib/notifications'

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const doctorId = searchParams.get('doctorId') || ''
    const patientName = searchParams.get('patientName') || 'Patient'

    const formText = await req.text()
    const params = new URLSearchParams(formText)
    const callStatus = params.get('CallStatus') || 'unknown'
    const callSid = params.get('CallSid') || ''

    if (doctorId) {
      const statusLabel =
        callStatus === 'in-progress'
          ? 'Patient answered — AI voice conversation active'
          : callStatus === 'ringing'
          ? 'Phone is ringing...'
          : callStatus === 'completed'
          ? 'AI voice call completed'
          : callStatus === 'no-answer'
          ? 'No answer from patient'
          : callStatus === 'busy'
          ? 'Patient line busy'
          : callStatus === 'failed'
          ? 'Call failed to connect'
          : `Call status: ${callStatus}`

      await dispatchHospitalNotification({
        targetUserId: doctorId,
        id: `voice-${callSid}-${callStatus}`,
        title: `AI Call Update (${patientName})`,
        message: statusLabel,
        url: '/dashboard',
        type: 'info',
      })
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('[Voice Status Webhook]', err)
    return NextResponse.json({ received: false }, { status: 200 })
  }
}
