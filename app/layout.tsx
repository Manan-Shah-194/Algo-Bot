import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: "Algo Bot — Stock Advisor",
  description: "AI-powered stock advisory for Indian markets",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
  themeColor: "#0a1628",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/icon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0a1628" />
      </head>
      <body className="min-h-screen bg-paper dark:bg-navy-950 text-ink dark:text-slate-100">
        <Navbar />
        {children}
      </body>
    </html>
  );
}
