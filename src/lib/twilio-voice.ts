import crypto from 'node:crypto'

export interface VoiceCallContext {
  appointmentId: string
  doctorId: string
  doctorName: string
  doctorSpecialization: string
  patientName: string
  scheduledTime: string
  symptoms: string
  purpose: string
  history?: Array<{ role: 'assistant' | 'user'; text: string }>
}

function getSigningSecret(): string {
  return (
    process.env.TWILIO_AUTH_TOKEN?.trim() ||
    process.env.VAPID_PRIVATE_KEY?.trim() ||
    process.env.OPENROUTER_API_KEY?.trim() ||
    'lifecare-voice-fallback-secret'
  )
}

export function signVoiceContext(ctx: VoiceCallContext): {
  encoded: string
  sig: string
} {
  const encoded = Buffer.from(JSON.stringify(ctx), 'utf8').toString('base64url')
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url')
  return { encoded, sig }
}

export function verifyVoiceContext(
  encoded: string,
  sig: string
): VoiceCallContext | null {
  try {
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(encoded)
      .digest('base64url')

    const a = Buffer.from(sig)
    const b = Buffer.from(expectedSig)
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null
    }

    const json = Buffer.from(encoded, 'base64url').toString('utf8')
    return JSON.parse(json) as VoiceCallContext
  } catch {
    return null
  }
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('+')) {
    return '+' + trimmed.slice(1).replace(/\D/g, '')
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length === 10) {
    return `+1${digits}`
  }
  return `+${digits}`
}

export async function generateAiVoiceReply(
  ctx: VoiceCallContext,
  patientSpeech: string
): Promise<{ reply: string; shouldHangup: boolean }> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim()
  const model =
    process.env.OPENROUTER_CHAT_MODEL?.trim() || 'nvidia/nemotron-3.5-lightning:free'

  const lower = patientSpeech.toLowerCase()
  const userSaidBye =
    /\b(bye|goodbye|thank you|thanks|that's all|nothing else|hang up|ok bye)\b/.test(
      lower
    )

  if (!apiKey) {
    return {
      reply:
        'Thank you for confirming. Please check your LifeCare Hospital dashboard for your appointment updates and video consultation link. Take care!',
      shouldHangup: true,
    }
  }

  const systemPrompt = `You are an empathetic, polite AI Voice Care Coordinator calling on behalf of ${ctx.doctorName} (${ctx.doctorSpecialization}) from LifeCare Multi-Speciality Hospital.
You are currently on a live phone call with patient ${ctx.patientName}.

Appointment Details:
- Scheduled Time: ${ctx.scheduledTime}
- Patient's Reported Symptoms: ${ctx.symptoms}
- Purpose of Call: ${ctx.purpose}

STRICT VOICE RULES:
- Reply in 1 to 2 short, natural spoken sentences ONLY (under 40 words).
- NEVER use markdown, bullet points, asterisks, emojis, or URLs—your text is read aloud by a phone TTS voice.
- Answer the patient's question clearly, confirm their appointment availability or pre-visit instructions, and ask one helpful follow-up question if needed.
- If the patient sounds ready to finish or says goodbye, thank them warmly and tell them Dr. ${ctx.doctorName} looks forward to seeing them.`

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...(ctx.history || []).map((h) => ({
      role: h.role,
      content: h.text,
    })),
    { role: 'user', content: patientSpeech },
  ]

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
        'X-Title': 'LifeCare AI Voice Call',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
        max_tokens: 180,
      }),
    })

    if (res.ok) {
      const data = await res.json()
      const msg = data?.choices?.[0]?.message
      const rawReply =
        (typeof msg?.content === 'string' && msg.content.trim()) || ''
      if (rawReply) {
        const cleaned = rawReply
          .replace(/[*_`#>-]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
        return {
          reply: cleaned,
          shouldHangup: userSaidBye || (ctx.history?.length || 0) >= 6,
        }
      }
    }
  } catch (err) {
    console.warn('[AI Voice] OpenRouter fallback triggered:', err)
  }

  return {
    reply: userSaidBye
      ? `Thank you ${ctx.patientName}. Your update has been noted for ${ctx.doctorName}. Have a healthy day, goodbye!`
      : `Got it, thank you for sharing that, ${ctx.patientName}. I will pass this directly to ${ctx.doctorName} ahead of your ${ctx.scheduledTime} appointment. Is there anything else you would like to add?`,
    shouldHangup: userSaidBye,
  }
}
