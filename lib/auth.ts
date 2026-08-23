import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { all, one, run } from "@/lib/db";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "galaxyhome.llp10@gmail.com";

export async function ensureUsersTable() {
  await run(`
    CREATE TABLE IF NOT EXISTS auth_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT,
      image TEXT,
      approved INTEGER NOT NULL DEFAULT 0,
      admin INTEGER NOT NULL DEFAULT 0,
      requested_at TEXT DEFAULT CURRENT_TIMESTAMP,
      approved_at TEXT
    )
  `);
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false;
      await ensureUsersTable();
      const existing = await one<{ id: string; approved: number }>(
        "SELECT id, approved FROM auth_users WHERE email = ?",
        [user.email]
      );
      if (!existing) {
        const isAdmin = user.email === ADMIN_EMAIL;
        await run(
          "INSERT INTO auth_users (id, email, name, image, approved, admin) VALUES (?, ?, ?, ?, ?, ?)",
          [
            crypto.randomUUID(),
            user.email,
            user.name ?? "",
            user.image ?? "",
            isAdmin ? 1 : 0,
            isAdmin ? 1 : 0,
          ]
        );
      }
      return true;
    },

    async jwt({ token }) {
      if (token.email) {
        const dbUser = await one<{ approved: number; admin: number }>(
          "SELECT approved, admin FROM auth_users WHERE email = ?",
          [token.email as string]
        );
        if (dbUser) {
          token.approved = dbUser.approved === 1;
          token.admin = dbUser.admin === 1;
        }
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        (session.user as any).approved = token.approved ?? false;
        (session.user as any).admin = token.admin ?? false;
      }
      return session;
    },
  },
};
