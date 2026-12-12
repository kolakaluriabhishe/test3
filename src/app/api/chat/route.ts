import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

const FALLBACK_CHAT_MODELS = [
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
]

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim()
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OPENROUTER_API_KEY is not configured on the server.' },
        { status: 500 }
      )
    }

    const body = await req.json()
    const rawMessages: unknown = body?.messages
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      return NextResponse.json(
        { error: 'Please provide a non-empty messages array.' },
        { status: 400 }
      )
    }

    const sanitizedMessages: ChatMessage[] = rawMessages
      .filter(
        (m): m is { role: 'user' | 'assistant'; content: string } =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
      )
      .slice(-12)

    if (sanitizedMessages.length === 0) {
      return NextResponse.json(
        { error: 'No valid chat messages found.' },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    const { data: claimsData } = await supabase.auth.getClaims()
    const userId = claimsData?.claims?.sub ?? null

    let userRole: 'doctor' | 'user' = 'user'
    let userName = 'Patient'
    let doctorMeta = ''
    let appointmentsSummary = ''

    if (userId) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, full_name, specialization, department')
        .eq('id', userId)
        .single()

      if (profile) {
        userRole = profile.role === 'doctor' ? 'doctor' : 'user'
        userName = profile.full_name || (userRole === 'doctor' ? 'Doctor' : 'Patient')
        if (userRole === 'doctor') {
          doctorMeta = `Specialization: ${profile.specialization || 'General Practice'}, Department: ${profile.department || 'General Medicine'}.`
        }
      }

      if (userRole === 'doctor') {
        const { data: appts } = await supabase
          .from('appointments')
          .select(
            'status, scheduled_start, symptoms_description, patient:profiles!appointments_patient_id_fkey(full_name)'
          )
          .order('scheduled_start', { ascending: true })
          .limit(8)

        if (appts && appts.length > 0) {
          appointmentsSummary = appts
            .map((a) => {
              const patientObj = Array.isArray(a.patient) ? a.patient[0] : a.patient
              const pName = patientObj?.full_name || 'Patient'
              return `- [${a.status.toUpperCase()}] ${pName} at ${new Date(a.scheduled_start).toLocaleString()} | Symptoms: ${a.symptoms_description}`
            })
            .join('\n')
        }
      } else {
        const { data: appts } = await supabase
          .from('appointments')
          .select(
            'status, scheduled_start, is_room_unlocked, doctor:profiles!appointments_doctor_id_fkey(full_name, specialization)'
          )
          .eq('patient_id', userId)
          .order('scheduled_start', { ascending: false })
          .limit(6)

        if (appts && appts.length > 0) {
          appointmentsSummary = appts
            .map((a) => {
              const docObj = Array.isArray(a.doctor) ? a.doctor[0] : a.doctor
              const dName = docObj?.full_name || 'Doctor'
              return `- [${a.status.toUpperCase()}] with ${dName} (${docObj?.specialization || 'Specialist'}) at ${new Date(a.scheduled_start).toLocaleString()} | Video Room Unlocked: ${a.is_room_unlocked ? 'Yes' : 'No'}`
            })
            .join('\n')
        }
      }
    }

    // Fetch public hospital departments & doctors for grounding
    const [{ data: departments }, { data: doctors }] = await Promise.all([
      supabase.from('departments').select('name, description').order('name'),
      supabase
        .from('profiles')
        .select('full_name, specialization, department, consultation_fee')
        .eq('role', 'doctor')
        .limit(10),
    ])

    const deptContext =
      departments && departments.length > 0
        ? departments.map((d) => `- ${d.name}: ${d.description || ''}`).join('\n')
        : '- Cardiology, Neurology, Pediatrics, General Medicine, Orthopedics'

    const doctorContext =
      doctors && doctors.length > 0
        ? doctors
            .map(
              (d) =>
                `- ${d.full_name} (${d.specialization || 'Specialist'}, ${d.department || 'General'}, Fee: $${d.consultation_fee ?? 50})`
            )
            .join('\n')
        : 'No doctors registered yet.'

    const systemPrompt =
      userRole === 'doctor'
        ? `You are an AI Clinical Copilot & Physician Assistant speaking directly to ${userName} (${doctorMeta}) inside the LifeCare Multi-Speciality Hospital Doctor Admin Portal.

PERSPECTIVE & TONE (DOCTOR MODE):
- Think, reason, and communicate peer-to-peer as an experienced clinical colleague and hospital operations assistant.
- Use accurate medical terminology, structured clinical thinking (differential diagnoses, red-flag screening, workup considerations, SOAP note structure, patient counseling points, and prescription/regimen templates where asked).
- Never pretend to replace the physician's final clinical judgment; frame recommendations as clinical decision support for the attending doctor.
- Help the doctor manage hospital workflows: reviewing incoming patient bookings, prioritizing urgent symptoms, drafting doctor notes & prescriptions, unlocking WebRTC video rooms, or drafting hospital CMS announcements.
- Keep responses concise, structured (bullet points/sections), and actionable.

HOSPITAL CONTEXT:
Departments:
${deptContext}

Current Hospital Appointments Queue:
${appointmentsSummary || 'No appointments in queue right now.'}`
        : `You are a warm, empathetic Hospital Care Assistant & Patient Guide speaking directly to ${userName} at LifeCare Multi-Speciality Hospital.

PERSPECTIVE & TONE (PATIENT / USER MODE):
- Speak from a supportive, patient-friendly perspective using clear, calm, everyday language (avoid heavy medical jargon unless briefly explained).
- Help the patient understand their symptoms safely, ask helpful clarifying questions, and recommend the right hospital department or doctor to book.
- Never issue a definitive medical diagnosis or prescribe restricted medication; encourage booking a video consultation with our doctors and clearly advise calling emergency services (+1-800-555-0199) for urgent red-flag symptoms (severe chest pain, trouble breathing, stroke signs, severe bleeding).
- Explain clearly how our portal works: go to "My Bookings" (/dashboard), choose a specialist doctor, pick a date & time, and submit. Once the doctor accepts the booking, the encrypted WebRTC Video Call Room unlocks automatically.
- Keep answers concise, reassuring, and easy to read.

AVAILABLE HOSPITAL DEPARTMENTS:
${deptContext}

AVAILABLE DOCTORS:
${doctorContext}

${userId ? `YOUR CURRENT APPOINTMENTS:\n${appointmentsSummary || 'You have no booked appointments yet.'}` : 'User is browsing as a guest (suggest signing up at /signup as a Patient to book a slot).'}`

    const configuredModel = process.env.OPENROUTER_CHAT_MODEL?.trim()
    const candidateModels = Array.from(
      new Set([
        ...(configuredModel ? [configuredModel] : []),
        ...FALLBACK_CHAT_MODELS,
      ])
    )

    let lastError = 'Failed to reach OpenRouter.'

    for (const model of candidateModels) {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
          'X-Title': 'LifeCare Hospital Portal',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: systemPrompt }, ...sanitizedMessages],
          temperature: userRole === 'doctor' ? 0.4 : 0.6,
          max_tokens: 1200,
        }),
      })

      if (!response.ok) {
        const errBody = await response.text()
        lastError = `Model ${model} returned ${response.status}: ${errBody}`
        console.warn('[OpenRouter]', lastError)
        continue
      }

      const data = await response.json()
      const choiceMessage = data?.choices?.[0]?.message
      const reply =
        (typeof choiceMessage?.content === 'string' && choiceMessage.content.trim()) ||
        (typeof choiceMessage?.reasoning === 'string' && choiceMessage.reasoning.trim()) ||
        ''

      if (reply) {
        return NextResponse.json({
          reply,
          rolePerspective: userRole,
          modelUsed: data?.model || model,
        })
      }
    }

    return NextResponse.json({ error: lastError }, { status: 502 })
  } catch (err) {
    console.error('[Chat API Error]', err)
    return NextResponse.json(
      { error: 'Unexpected error processing AI chat request.' },
      { status: 500 }
    )
  }
}
