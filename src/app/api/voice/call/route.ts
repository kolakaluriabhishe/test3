import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  normalizePhoneNumber,
  signVoiceContext,
  type VoiceCallContext,
} from '@/lib/twilio-voice'

export async function POST(req: NextRequest) {
  try {
    const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim()
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim()
    const fromPhone = process.env.TWILIO_PHONE_NUMBER?.trim()

    if (!accountSid || !authToken || !fromPhone) {
      return NextResponse.json(
        {
          error:
            'Twilio is not configured yet. Please add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER to your environment variables.',
        },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    const { data: claimsData } = await supabase.auth.getClaims()
    const doctorId = claimsData?.claims?.sub

    if (!doctorId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: doctorProfile } = await supabase
      .from('profiles')
      .select('id, role, full_name, specialization')
      .eq('id', doctorId)
      .single()

    if (!doctorProfile || doctorProfile.role !== 'doctor') {
      return NextResponse.json(
        { error: 'Only doctors can initiate AI outbound calls.' },
        { status: 403 }
      )
    }

    const body = await req.json()
    const appointmentId = body?.appointmentId as string
    const overridePhone = body?.toPhone as string | undefined
    const purpose =
      (body?.purpose as string)?.trim() ||
      'Confirm your appointment slot and check if you have any pre-consultation updates'

    if (!appointmentId) {
      return NextResponse.json(
        { error: 'Missing appointmentId.' },
        { status: 400 }
      )
    }

    const { data: appointment } = await supabase
      .from('appointments')
      .select(
        `
        id,
        scheduled_start,
        symptoms_description,
        patient:profiles!appointments_patient_id_fkey(id, full_name, phone)
      `
      )
      .eq('id', appointmentId)
      .single()

    if (!appointment) {
      return NextResponse.json(
        { error: 'Appointment not found.' },
        { status: 404 }
      )
    }

    const patientObj = Array.isArray(appointment.patient)
      ? appointment.patient[0]
      : appointment.patient

    const rawTargetPhone = (overridePhone || patientObj?.phone || '').trim()
    if (!rawTargetPhone) {
      return NextResponse.json(
        {
          error:
            'Patient phone number is missing. Please enter a phone number (e.g. +15551234567).',
        },
        { status: 400 }
      )
    }

    const toPhone = normalizePhoneNumber(rawTargetPhone)

    // Determine public base URL so Twilio servers can reach our TwiML webhook
    const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '')
    const requestOrigin = req.nextUrl.origin.replace(/\/$/, '')
    const publicBaseUrl =
      configuredUrl && !configuredUrl.includes('localhost')
        ? configuredUrl
        : requestOrigin

    if (
      publicBaseUrl.includes('localhost') ||
      publicBaseUrl.includes('127.0.0.1')
    ) {
      return NextResponse.json(
        {
          error:
            'Twilio requires a public HTTPS URL (such as your Vercel URL or ngrok) in NEXT_PUBLIC_APP_URL to fetch TwiML webhooks.',
        },
        { status: 400 }
      )
    }

    const formattedTime = new Date(appointment.scheduled_start).toLocaleString(
      'en-US',
      {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }
    )

    const voiceContext: VoiceCallContext = {
      appointmentId: appointment.id,
      doctorId: doctorProfile.id,
      doctorName: doctorProfile.full_name || 'your doctor',
      doctorSpecialization: doctorProfile.specialization || 'Specialist',
      patientName: patientObj?.full_name || 'Patient',
      scheduledTime: formattedTime,
      symptoms: appointment.symptoms_description || 'general consultation',
      purpose,
      history: [],
    }

    const { encoded, sig } = signVoiceContext(voiceContext)
    const twimlUrl = `${publicBaseUrl}/api/voice/twiml?ctx=${encodeURIComponent(
      encoded
    )}&sig=${encodeURIComponent(sig)}`

    const statusCallbackUrl = `${publicBaseUrl}/api/voice/status?doctorId=${encodeURIComponent(
      doctorProfile.id
    )}&patientName=${encodeURIComponent(voiceContext.patientName)}`

    const twilioForm = new URLSearchParams({
      To: toPhone,
      From: fromPhone,
      Url: twimlUrl,
      Method: 'POST',
      StatusCallback: statusCallbackUrl,
      StatusCallbackMethod: 'POST',
      StatusCallbackEvent: 'initiated ringing answered completed',
    })

    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString(
      'base64'
    )

    const twilioRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
        accountSid
      )}/Calls.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: twilioForm.toString(),
      }
    )

    const twilioData = await twilioRes.json()
    if (!twilioRes.ok) {
      return NextResponse.json(
        {
          error:
            twilioData?.message ||
            `Twilio API error (status ${twilioRes.status})`,
        },
        { status: 502 }
      )
    }

    return NextResponse.json({
      ok: true,
      callSid: twilioData.sid,
      status: twilioData.status,
      to: toPhone,
    })
  } catch (err) {
    console.error('[Voice Call API Error]', err)
    return NextResponse.json(
      { error: 'Failed to initiate Twilio AI voice call.' },
      { status: 500 }
    )
  }
}
