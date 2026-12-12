import './globals.css'
import Script from 'next/script'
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
        <Script
          src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
          strategy="afterInteractive"
        />
        <Script id="onesignal-init" strategy="afterInteractive">
          {`
            window.OneSignalDeferred = window.OneSignalDeferred || [];
            OneSignalDeferred.push(async function(OneSignal) {
              await OneSignal.init({
                appId: "d505177d-ceb3-4a7d-9147-0a30ea3456af",
                safari_web_id: "web.onesignal.auto.27841aa0-90c9-472e-b116-e68b5f82c9c6",
                notifyButton: {
                  enable: true,
                },
              });
            });
          `}
        </Script>
      </body>
    </html>
  )
}
