import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  metadataBase: new URL("https://www.af0db.radio"),
  title: "AF0DB Radio Dashboard",
  description: "Live Amateur Radio Station Profile and QRZ Logbook Stream",
  openGraph: {
    title: "AF0DB Radio Dashboard",
    description: "Live amateur radio station dashboard for AF0DB — Ottawa, KS (EM28): real-time QRZ logbook, PSK Reporter spots, POTA activations, and solar/band conditions.",
    url: "https://www.af0db.radio",
    siteName: "AF0DB Radio",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "AF0DB Radio Dashboard",
    description: "Live amateur radio station dashboard for AF0DB — Ottawa, KS (EM28): real-time QRZ logbook, PSK Reporter spots, POTA activations, and solar/band conditions.",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="bg-[#030712] text-[#f3f4f6]">{children}</body>
    </html>
  )
}
