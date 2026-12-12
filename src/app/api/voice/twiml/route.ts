import { NextRequest, NextResponse } from 'next/server'
import {
  escapeXml,
  generateAiVoiceReply,
  signVoiceContext,
  verifyVoiceContext,
  type VoiceCallContext,
} from '@/lib/twilio-voice'

function xmlResponse(twiml: string) {
  return new NextResponse(twiml, {
    status: 200,
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

async function handleTwiml(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const encoded = searchParams.get('ctx') || ''
  const sig = searchParams.get('sig') || ''
  const turn = Number(searchParams.get('turn') || '0')

  const ctx = verifyVoiceContext(encoded, sig)
  if (!ctx) {
    return xmlResponse(
      `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna-Neural">Sorry, we could not verify this hospital call session. Goodbye.</Say>
  <Hangup/>
</Response>`
    )
  }

  let speechResult = ''
  if (req.method === 'POST') {
    try {
      const formText = await req.text()
      const params = new URLSearchParams(formText)
      speechResult = (params.get('SpeechResult') || '').trim()
    } catch {
      speechResult = ''
    }
  }

  // Turn 0: Patient just answered the call -> AI introduces itself & listens
  if (turn === 0) {
    const greeting = `Hello ${ctx.patientName}, this is the AI care coordinator calling from LifeCare Multi-Speciality Hospital on behalf of ${ctx.doctorName}. I am calling regarding your appointment scheduled for ${ctx.scheduledTime}, to ${ctx.purpose}. How are you feeling right now, and can you confirm if that time still works for you?`

    const nextCtx: VoiceCallContext = {
      ...ctx,
      history: [{ role: 'assistant', text: greeting }],
    }
    const nextSigned = signVoiceContext(nextCtx)
    const nextAction = `${req.nextUrl.origin}/api/voice/twiml?ctx=${encodeURIComponent(
      nextSigned.encoded
    )}&sig=${encodeURIComponent(nextSigned.sig)}&turn=1`

    return xmlResponse(
      `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" language="en-US" speechTimeout="auto" action="${escapeXml(
    nextAction
  )}" method="POST">
    <Say voice="Polly.Joanna-Neural">${escapeXml(greeting)}</Say>
  </Gather>
  <Say voice="Polly.Joanna-Neural">I did not catch a response. Please check your LifeCare Hospital dashboard for your appointment details. Goodbye!</Say>
  <Hangup/>
</Response>`
    )
  }

  // Subsequent turns: Patient spoke -> generate AI response via OpenRouter
  const patientInput =
    speechResult || 'I could not hear clearly, please confirm my appointment.'
  const { reply, shouldHangup } = await generateAiVoiceReply(ctx, patientInput)

  if (shouldHangup || turn >= 4) {
    return xmlResponse(
      `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna-Neural">${escapeXml(reply)}</Say>
  <Hangup/>
</Response>`
    )
  }

  const nextCtx: VoiceCallContext = {
    ...ctx,
    history: [
      ...(ctx.history || []).slice(-4),
      { role: 'user', text: patientInput },
      { role: 'assistant', text: reply },
    ],
  }
  const nextSigned = signVoiceContext(nextCtx)
  const nextAction = `${req.nextUrl.origin}/api/voice/twiml?ctx=${encodeURIComponent(
    nextSigned.encoded
  )}&sig=${encodeURIComponent(nextSigned.sig)}&turn=${turn + 1}`

  return xmlResponse(
    `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" language="en-US" speechTimeout="auto" action="${escapeXml(
    nextAction
  )}" method="POST">
    <Say voice="Polly.Joanna-Neural">${escapeXml(reply)}</Say>
  </Gather>
  <Say voice="Polly.Joanna-Neural">Thank you for your time. Dr. ${escapeXml(
    ctx.doctorName
  )} will review your update shortly. Goodbye!</Say>
  <Hangup/>
</Response>`
  )
}

export async function POST(req: NextRequest) {
  return handleTwiml(req)
}

export async function GET(req: NextRequest) {
  return handleTwiml(req)
}
