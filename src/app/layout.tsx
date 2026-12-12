import './globals.css'
import Navbar from '@/components/Navbar'

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 font-sans antialiased min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="bg-slate-900 text-slate-400 border-t border-slate-800 py-8 text-center text-sm">
          <div className="max-w-7xl mx-auto px-4">
            <p>© 2026 LifeCare Multi-Speciality Hospital & Telemedicine. All rights reserved.</p>
            <p className="mt-1 text-xs text-slate-500">
              Powered by Next.js, Supabase Database & Auth, and WebRTC Direct Peer Video Consultations.
            </p>
          </div>
        </footer>
      </body>
    </html>
  )
}
