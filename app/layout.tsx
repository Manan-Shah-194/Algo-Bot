import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: "Stock Advisor",
  description: "Market data, portfolio tracking, and AI-powered recommendations",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-paper dark:bg-navy-950 text-ink dark:text-slate-100">
        <Navbar />
        {children}
      </body>
    </html>
  );
}
