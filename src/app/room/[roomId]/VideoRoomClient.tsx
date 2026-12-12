'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  PhoneOff,
  User,
  ShieldCheck,
  RefreshCw,
  Send,
  MessageSquare
} from 'lucide-react'

const iceServers = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
}

export default function VideoRoomClient({
  roomId,
  currentUserId,
  currentUserProfile,
  appointment,
}: {
  roomId: string
  currentUserId: string
  currentUserProfile: any
  appointment: any
}) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null)

  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [isAudioMuted, setIsAudioMuted] = useState(false)
  const [isVideoMuted, setIsVideoMuted] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<string>('Initializing media devices...')
  const [chatMessages, setChatMessages] = useState<{ senderId: string; sender: string; text: string; time: string }[]>([])
  const [chatInput, setChatInput] = useState('')

  const peerConnection = useRef<RTCPeerConnection | null>(null)
  const channelRef = useRef<any>(null)

  useEffect(() => {
    const supabase = createClient()
    let pc: RTCPeerConnection

    async function initWebRTC() {
      try {
        setConnectionStatus('Accessing camera & microphone...')
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        })
        setLocalStream(stream)
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream
        }

        // Initialize PeerConnection
        pc = new RTCPeerConnection(iceServers)
        peerConnection.current = pc

        // Add local tracks to peer connection
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream)
        })

        // Handle remote stream tracks
        pc.ontrack = (event) => {
          if (event.streams && event.streams[0]) {
            setRemoteStream(event.streams[0])
            if (remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = event.streams[0]
            }
            setConnectionStatus('Connected (Peer Stream Active)')
          }
        }

        pc.oniceconnectionstatechange = () => {
          setConnectionStatus(`WebRTC State: ${pc.iceConnectionState}`)
        }

        // Setup Supabase Realtime Signaling Channel for WebRTC
        const channel = supabase.channel(`room:${roomId}`, {
          config: { private: true },
        })
        channelRef.current = channel

        // Listen for ICE Candidates
        pc.onicecandidate = (event) => {
          if (event.candidate) {
            channel.send({
              type: 'broadcast',
              event: 'ice-candidate',
              payload: { candidate: event.candidate, senderId: currentUserId },
            })
          }
        }

        // Listen for Broadcast Signaling Events
        channel
          .on('broadcast', { event: 'offer' }, async ({ payload }) => {
            if (payload.senderId !== currentUserId) {
              setConnectionStatus('Received call offer, connecting...')
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)

              channel.send({
                type: 'broadcast',
                event: 'answer',
                payload: { sdp: answer, senderId: currentUserId },
              })
            }
          })
          .on('broadcast', { event: 'answer' }, async ({ payload }) => {
            if (payload.senderId !== currentUserId) {
              setConnectionStatus('Connected to Peer')
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
            }
          })
          .on('broadcast', { event: 'ice-candidate' }, async ({ payload }) => {
            if (payload.senderId !== currentUserId && payload.candidate) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(payload.candidate))
              } catch (e) {
                console.error('Error adding ICE candidate:', e)
              }
            }
          })
          .on('broadcast', { event: 'chat' }, ({ payload }) => {
            if (payload.senderId !== currentUserId) {
              setChatMessages((prev) => [...prev, payload])
            }
          })
          .subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
              setConnectionStatus('Signaling ready. Click "Start Call" to initiate connection.')
            }
          })
      } catch (err: any) {
        console.error('Media access error:', err)
        setConnectionStatus(`Media device error: ${err.message || 'Permission denied'}`)
      }
    }

    initWebRTC()

    return () => {
      if (pc) pc.close()
      if (channelRef.current) supabase.removeChannel(channelRef.current)
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop())
      }
    }
  }, [roomId, currentUserId])

  // Initiate WebRTC Offer (Start Call)
  const startCall = async () => {
    if (!peerConnection.current || !channelRef.current) return
    setConnectionStatus('Creating call offer...')
    const offer = await peerConnection.current.createOffer()
    await peerConnection.current.setLocalDescription(offer)

    channelRef.current.send({
      type: 'broadcast',
      event: 'offer',
      payload: { sdp: offer, senderId: currentUserId },
    })
  }

  // Toggle Mute Audio
  const toggleAudio = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled
      })
      setIsAudioMuted(!isAudioMuted)
    }
  }

  // Toggle Mute Video
  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = !track.enabled
      })
      setIsVideoMuted(!isVideoMuted)
    }
  }

  // Send Live In-Call Message
  const sendChatMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatInput.trim() || !channelRef.current) return

    const msgObj = {
      senderId: currentUserId,
      sender: currentUserProfile?.full_name || 'User',
      text: chatInput,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }

    channelRef.current.send({
      type: 'broadcast',
      event: 'chat',
      payload: msgObj,
    })

    setChatMessages((prev) => [...prev, msgObj])
    setChatInput('')
  }

  return (
    <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-4 gap-6">
      {/* Main Video Screen Area (3 Cols) */}
      <div className="lg:col-span-3 space-y-4">
        <div className="relative aspect-video bg-slate-900 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl flex items-center justify-center">
          {/* Remote Peer Video */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />

          {/* Placeholder when Remote Video is not yet connected */}
          {!remoteStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-center p-6 space-y-4">
              <div className="w-20 h-20 rounded-full bg-slate-800 text-blue-400 flex items-center justify-center text-3xl font-bold animate-pulse">
                <User className="h-10 w-10" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Waiting for peer to connect...</h3>
                <p className="text-sm text-slate-400 mt-1">{connectionStatus}</p>
              </div>

              <button
                onClick={startCall}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-3 rounded-xl shadow-lg transition flex items-center space-x-2 text-sm"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Start / Re-initiate Call Offer</span>
              </button>
            </div>
          )}

          {/* Picture-in-Picture Local Self Video */}
          <div className="absolute bottom-4 right-4 w-40 sm:w-56 aspect-video bg-slate-950 rounded-2xl overflow-hidden border-2 border-slate-700 shadow-2xl">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${isVideoMuted ? 'hidden' : ''}`}
            />
            {isVideoMuted && (
              <div className="w-full h-full flex items-center justify-center bg-slate-800 text-slate-400 text-xs">
                Camera Off
              </div>
            )}
            <span className="absolute bottom-1 left-2 bg-slate-900/80 px-2 py-0.5 rounded text-[10px] text-white">
              You ({currentUserProfile?.full_name?.split(' ')[0]})
            </span>
          </div>
        </div>

        {/* Video Control Bar */}
        <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
          <div className="text-xs text-slate-400 hidden sm:block">
            Status: <span className="text-emerald-400 font-semibold">{connectionStatus}</span>
          </div>

          <div className="flex items-center space-x-4 mx-auto sm:mx-0">
            <button
              onClick={toggleAudio}
              className={`p-3.5 rounded-full font-bold transition shadow ${
                isAudioMuted ? 'bg-red-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
              title={isAudioMuted ? 'Unmute Audio' : 'Mute Audio'}
            >
              {isAudioMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <button
              onClick={toggleVideo}
              className={`p-3.5 rounded-full font-bold transition shadow ${
                isVideoMuted ? 'bg-red-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
              title={isVideoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              {isVideoMuted ? <VideoOff className="h-5 w-5" /> : <VideoIcon className="h-5 w-5" />}
            </button>

            <a
              href="/dashboard"
              className="p-3.5 bg-red-600 hover:bg-red-700 text-white rounded-full transition shadow"
              title="Leave Call"
            >
              <PhoneOff className="h-5 w-5" />
            </a>
          </div>

          <button
            onClick={startCall}
            className="text-xs text-blue-400 hover:text-blue-300 font-semibold underline hidden sm:block"
          >
            Reconnect Call
          </button>
        </div>
      </div>

      {/* In-Call Live Chat Box (1 Col) */}
      <div className="bg-slate-900 rounded-3xl border border-slate-800 p-4 flex flex-col h-[500px] lg:h-auto">
        <div className="border-b border-slate-800 pb-3 mb-3 flex items-center justify-between">
          <h3 className="font-bold text-sm text-white flex items-center space-x-2">
            <MessageSquare className="h-4 w-4 text-blue-400" />
            <span>Consultation Live Chat</span>
          </h3>
          <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-400">Realtime</span>
        </div>

        {/* Chat Messages Log */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
          {chatMessages.length === 0 ? (
            <p className="text-slate-500 text-center py-10">No messages sent yet during this call.</p>
          ) : (
            chatMessages.map((msg, idx) => {
              const isMe = msg.senderId === currentUserId
              return (
                <div
                  key={idx}
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-[10px] text-slate-400 mb-0.5">
                    {msg.sender} • {msg.time}
                  </span>
                  <div
                    className={`p-2.5 rounded-2xl max-w-[85%] ${
                      isMe ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-slate-800 text-slate-200 rounded-tl-none'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Chat Input */}
        <form onSubmit={sendChatMessage} className="mt-3 pt-3 border-t border-slate-800 flex space-x-2">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Type message..."
            className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
