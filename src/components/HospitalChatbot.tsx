'use client'

import React, { useEffect, useRef, useState } from 'react'
import {
  Bot,
  Send,
  Stethoscope,
  User,
  X,
  Sparkles,
  Loader2,
  Minimize2,
} from 'lucide-react'

interface MessageItem {
  id: string
  role: 'user' | 'assistant'
  content: string
}

const DOCTOR_PROMPTS = [
  'Summarize my pending appointments',
  'Draft a SOAP note & prescription template',
  'Differential check: acute chest pain & dyspnea',
]

const PATIENT_PROMPTS = [
  'Which department or doctor should I book?',
  'Check my current appointment status',
  'How do I join my video consultation room?',
]

export default function HospitalChatbot({
  role,
  fullName,
  isAuthenticated,
}: {
  role: 'doctor' | 'user' | null
  fullName: string | null
  isAuthenticated: boolean
}) {
  const isDoctor = role === 'doctor'
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const initialGreeting = isDoctor
    ? `Hello${fullName ? `, ${fullName}` : ' Doctor'}. I'm your Clinical AI Copilot. Ask me to review your patient queue, brainstorm differentials, structure SOAP notes, or draft hospital CMS updates.`
    : `Hi${fullName ? ` ${fullName}` : ''}! I'm your LifeCare Care Assistant. Tell me what symptoms you're experiencing or ask how to book a specialist and join your video consultation.`

  const [messages, setMessages] = useState<MessageItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: initialGreeting,
    },
  ])

  const scrollRef = useRef<HTMLDivElement | null>(null)

  // Reset welcome message if auth role switches (e.g. sign in / sign out)
  useEffect(() => {
    setMessages([
      {
        id: `welcome-${role || 'guest'}`,
        role: 'assistant',
        content: initialGreeting,
      },
    ])
  }, [role, fullName, initialGreeting])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, isOpen, loading])

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim()
    if (!content || loading) return

    setErrorMsg(null)
    const userMsg: MessageItem = {
      id: `${Date.now()}-u`,
      role: 'user',
      content,
    }

    const updatedHistory = [...messages, userMsg]
    setMessages(updatedHistory)
    if (!textToSend) setInput('')
    setLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedHistory
            .filter((m) => m.id !== 'welcome' && !m.id.startsWith('welcome-'))
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to get AI response')
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: data.reply,
        },
      ])
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach AI assistant right now.'
      )
    } finally {
      setLoading(false)
    }
  }

  const quickPrompts = isDoctor ? DOCTOR_PROMPTS : PATIENT_PROMPTS

  return (
    <div className="fixed bottom-24 right-5 z-50 flex flex-col items-end">
      {isOpen && (
        <div className="mb-3 w-[calc(100vw-2.5rem)] sm:w-96 h-[520px] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          {/* Header themed by role perspective */}
          <div
            className={`px-5 py-4 text-white flex items-center justify-between ${
              isDoctor
                ? 'bg-gradient-to-r from-blue-800 to-indigo-900'
                : 'bg-gradient-to-r from-emerald-600 to-teal-700'
            }`}
          >
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
                {isDoctor ? (
                  <Stethoscope className="h-5 w-5 text-blue-100" />
                ) : (
                  <Bot className="h-5 w-5 text-emerald-100" />
                )}
              </div>
              <div>
                <div className="flex items-center space-x-1.5">
                  <h3 className="font-bold text-sm">
                    {isDoctor ? 'Clinical AI Copilot' : 'LifeCare Care Assistant'}
                  </h3>
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                </div>
                <p className="text-[11px] text-white/80">
                  {isDoctor
                    ? 'Doctor Perspective • Clinical & Ops'
                    : isAuthenticated
                    ? 'Patient Perspective • Guided Care'
                    : 'Visitor Perspective • Booking Help'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-xl hover:bg-white/15 transition"
              aria-label="Minimize chat"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2 ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {!isUser && (
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        isDoctor
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {isDoctor ? (
                        <Stethoscope className="h-3.5 w-3.5" />
                      ) : (
                        <Bot className="h-3.5 w-3.5" />
                      )}
                    </div>
                  )}

                  <div
                    className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap max-w-[82%] shadow-sm ${
                      isUser
                        ? isDoctor
                          ? 'bg-blue-600 text-white rounded-tr-none'
                          : 'bg-emerald-600 text-white rounded-tr-none'
                        : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {isUser && (
                    <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              )
            })}

            {loading && (
              <div className="flex items-center space-x-2 text-xs text-slate-500 pl-9">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                <span>
                  {isDoctor ? 'Analyzing clinical context...' : 'Thinking...'}
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-2.5 rounded-xl">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Role-specific Quick Prompts */}
          {messages.length <= 2 && !loading && (
            <div className="px-3 py-2 bg-white border-t border-slate-100 flex flex-wrap gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className={`text-[11px] px-2.5 py-1 rounded-full border transition text-left ${
                    isDoctor
                      ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center space-x-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isDoctor
                  ? 'Ask clinical copilot, SOAP notes, queue...'
                  : 'Ask about symptoms, doctors, or booking...'
              }
              disabled={loading}
              className="flex-1 bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className={`p-2.5 rounded-xl text-white transition disabled:opacity-50 ${
                isDoctor
                  ? 'bg-blue-600 hover:bg-blue-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center space-x-2 px-4 py-3 rounded-full text-white font-bold text-xs shadow-xl transition transform hover:scale-105 ${
          isDoctor
            ? 'bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800'
            : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700'
        }`}
      >
        {isOpen ? (
          <>
            <X className="h-4 w-4" />
            <span>Close AI Chat</span>
          </>
        ) : isDoctor ? (
          <>
            <Stethoscope className="h-4 w-4" />
            <span>Doctor AI Copilot</span>
          </>
        ) : (
          <>
            <Bot className="h-4 w-4" />
            <span>Patient AI Assistant</span>
          </>
        )}
      </button>
    </div>
  )
}
