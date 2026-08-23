import "./globals.css";
import Navbar from "@/components/Navbar";
import Providers from "@/components/Providers";
import HelpWidget from "@/components/HelpWidget";
import NotificationMonitor from "@/components/NotificationMonitor";
import type { Viewport } from "next";

export const metadata = {
  title: "Stock Advisor — AI Portfolio Intelligence",
  description: "AI-powered stock advisory for Indian markets",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0F1A",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/icon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0B0F1A" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
      </head>
      <body className="min-h-screen bg-paper dark:bg-void-950 text-ink dark:text-slate-100">
        <Providers>
          <Navbar />
          {children}
          <HelpWidget />
          <NotificationMonitor />
        </Providers>
      </body>
    </html>
  );
}
