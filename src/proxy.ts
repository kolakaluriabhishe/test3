import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - custom service worker
     * - Twilio voice webhooks
     * - images, svg, icons
     */
    '/((?!_next/static|_next/image|favicon.ico|sw\\.js|api/voice/.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
