import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#0a0e1a",
          900: "#111827",
          800: "#1a2036",
          700: "#2a3348",
          600: "#3a4560",
          500: "#4f5d78",
        },
        gold: {
          600: "#A9851F",
          500: "#C9A227",
          400: "#D9B84A",
          300: "#E7CE7E",
        },
        accent: {
          700: "#3F42C0",
          600: "#4C4FD8",
          500: "#5457E5",
          400: "#818CF8",
          300: "#A5B4FC",
        },
        ink: "#0B0F1A",
        paper: "#F5F7FB",
        void: {
          950: "#0a0e1a",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "Segoe UI", "sans-serif"],
      },
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.4" }],
        sm: ["0.875rem", { lineHeight: "1.5" }],
      },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,0.3), 0 0 0 1px rgba(255,255,255,0.05), inset 0 1px 0 rgba(255,255,255,0.03)",
        cardhover: "0 8px 24px rgba(0,0,0,0.35), 0 0 0 1px rgba(99,102,241,0.12), inset 0 1px 0 rgba(255,255,255,0.04)",
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.25rem",
      },
    },
  },
  plugins: [],
};

export default config;
