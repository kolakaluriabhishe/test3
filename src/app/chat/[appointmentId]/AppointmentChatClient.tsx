'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Loader2, Lock, Send, Stethoscope, User, Wifi } from 'lucide-react'

interface ChatMessage {
  id: string
  appointment_id: string
  sender_id: string
  sender_role: 'doctor' | 'user'
  sender_name: string
  content: string
  created_at: string
}

const DOCTOR_QUICK_REPLIES = [
  'I have reviewed your symptoms. Please join the video room at your scheduled time.',
  'Could you share any current medications or allergies before our consultation?',
  'Your appointment is confirmed. Let me know if your symptoms worsen before then.',
]

const PATIENT_QUICK_REPLIES = [
  'Hello Doctor, I have booked this slot and wanted to share a quick update.',
  'Is there anything I should prepare before the video consultation?',
  'Thank you! I am ready for the scheduled consultation.',
]

export default function AppointmentChatClient({
  appointmentId,
  roomId,
  status,
  isChatOpen,
  symptoms,
  currentUserId,
  currentUserRole,
  currentUserName,
  peerName,
}: {
  appointmentId: string
  roomId: string
  status: string
  isChatOpen: boolean
  symptoms: string
  currentUserId: string
  currentUserRole: 'doctor' | 'user'
  currentUserName: string
  peerName: string
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [input, setInput] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [realtimeConnected, setRealtimeConnected] = useState(false)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(
    null
  )

  useEffect(() => {
    let cancelled = false

    async function loadMessages() {
      try {
        const res = await fetch(`/api/appointments/${appointmentId}/messages`)
        if (res.ok && !cancelled) {
          const data = await res.json()
          if (Array.isArray(data.messages)) {
            setMessages(data.messages)
          }
        }
      } catch (err) {
        console.warn('[AppointmentChat] Failed to load history:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadMessages()

    // Subscribe to private Realtime channel authorized by room:<room_id> RLS
    const supabase = createClient()
    const channel = supabase
      .channel(`room:${roomId}`, {
        config: { private: true },
      })
      .on('broadcast', { event: 'appointment_chat' }, ({ payload }) => {
        const incoming = payload as ChatMessage | undefined
        if (!incoming?.id) return
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev
          return [...prev, incoming]
        })
      })
      .subscribe((subStatus) => {
        if (!cancelled) {
          setRealtimeConnected(subStatus === 'SUBSCRIBED')
        }
      })

    channelRef.current = channel

    return () => {
      cancelled = true
      supabase.removeChannel(channel)
      channelRef.current = null
    }
  }, [appointmentId, roomId])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, loading])

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim()
    if (!content || sending || !isChatOpen) return

    setErrorMsg(null)
    setSending(true)

    try {
      const res = await fetch(`/api/appointments/${appointmentId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to send message')
      }

      const saved = data.message as ChatMessage
      setMessages((prev) => {
        if (prev.some((m) => m.id === saved.id)) return prev
        return [...prev, saved]
      })

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'appointment_chat',
          payload: saved,
        })
      }

      if (!textOverride) setInput('')
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to send message right now.'
      )
    } finally {
      setSending(false)
    }
  }

  const quickReplies =
    currentUserRole === 'doctor' ? DOCTOR_QUICK_REPLIES : PATIENT_QUICK_REPLIES

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[70vh] min-h-[480px]">
      {/* Consultation Context Banner */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-600">
          <span className="font-semibold text-slate-800">Reported Symptoms:</span>{' '}
          {symptoms}
        </div>
        <div className="inline-flex items-center space-x-1.5 text-[11px] font-semibold">
          <Wifi
            className={`h-3.5 w-3.5 ${
              realtimeConnected ? 'text-emerald-600' : 'text-amber-500'
            }`}
          />
          <span
            className={realtimeConnected ? 'text-emerald-700' : 'text-amber-600'}
          >
            {realtimeConnected ? 'Live Sync Active' : 'Connecting Live Sync...'}
          </span>
        </div>
      </div>

      {/* Messages Feed */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/60"
      >
        {loading ? (
          <div className="h-full flex items-center justify-center text-slate-500 text-sm space-x-2">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Loading appointment conversation...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center">
              {currentUserRole === 'doctor' ? (
                <Stethoscope className="h-6 w-6" />
              ) : (
                <User className="h-6 w-6" />
              )}
            </div>
            <h3 className="font-bold text-slate-800 text-sm">
              Appointment Chat Unlocked
            </h3>
            <p className="text-xs text-slate-500">
              Start messaging with <strong>{peerName}</strong>. Only the doctor and
              patient assigned to this booking can read or send messages here.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === currentUserId
            const isDocSender = msg.sender_role === 'doctor'

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 mb-1 px-1">
                  {isDocSender ? (
                    <Stethoscope className="h-3 w-3 text-blue-600" />
                  ) : (
                    <User className="h-3 w-3 text-emerald-600" />
                  )}
                  <span className="font-semibold text-slate-700">
                    {isMine ? `${currentUserName} (You)` : msg.sender_name}
                  </span>
                  <span>•</span>
                  <span>
                    {new Date(msg.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div
                  className={`px-4 py-2.5 rounded-2xl text-sm max-w-[82%] sm:max-w-[70%] whitespace-pre-wrap shadow-sm ${
                    isMine
                      ? currentUserRole === 'doctor'
                        ? 'bg-blue-600 text-white rounded-tr-none'
                        : 'bg-emerald-600 text-white rounded-tr-none'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="px-4 py-2 bg-red-50 border-t border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Quick Replies & Message Composer */}
      {isChatOpen ? (
        <div className="bg-white border-t border-slate-200 p-3 sm:p-4 space-y-3">
          {messages.length === 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickReplies.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => sendMessage(text)}
                  disabled={sending}
                  className="text-[11px] bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 px-3 py-1.5 rounded-full transition text-left"
                >
                  {text}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="flex items-center space-x-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Message ${peerName}...`}
              disabled={sending}
              className="flex-1 bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className={`px-5 py-3 rounded-xl text-white font-semibold text-sm flex items-center space-x-1.5 transition disabled:opacity-50 ${
                currentUserRole === 'doctor'
                  ? 'bg-blue-600 hover:bg-blue-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="bg-slate-100 border-t border-slate-200 p-4 text-center text-xs text-slate-600 flex items-center justify-center space-x-2">
          <Lock className="h-4 w-4 text-slate-500" />
          <span>
            This appointment is <strong>{status}</strong>. Chat history is
            read-only.
          </span>
        </div>
      )}
    </div>
  )
}
