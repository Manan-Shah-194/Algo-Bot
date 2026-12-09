"use client";

import { SessionProvider } from "next-auth/react";
import ScanProvider from "./ScanProvider";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ScanProvider>{children}</ScanProvider>
    </SessionProvider>
  );
}
