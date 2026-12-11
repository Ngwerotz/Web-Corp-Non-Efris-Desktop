import type { Metadata, Viewport } from "next"
import { Manrope } from "next/font/google"
import { RegisterSW } from "./register-sw"
import "./globals.css"

const sans = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
})

export const metadata: Metadata = {
  title: "Web Corporation",
  description: "Point of sale for desktop and POS terminals. Not an EFRIS system.",
  applicationName: "Web Corporation",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/mark.png" },
  appleWebApp: { capable: true, title: "Web Corporation" },
}

export const viewport: Viewport = {
  themeColor: "#D80100",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={sans.variable}>
      <body>
        <style>{`
          .rail, .ticket, .product, .search, .form, .table-wrap, .stats article,
          .modal-card, .login form, .tabs, .page-head input, .more-sheet, .create-grid button {
            backdrop-filter: blur(18px) saturate(140%);
          }
        `}</style>
        {children}
        <RegisterSW />
      </body>
    </html>
  )
}
