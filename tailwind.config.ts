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
          950: "#0B0F1A",
          900: "#111827",
          800: "#1E2433",
          700: "#2A3142",
          600: "#374050",
          500: "#475569",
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
          400: "#8183F0",
          300: "#A8AAF5",
        },
        ink: "#0B0F1A",
        paper: "#F5F7FB",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.08)",
        cardhover: "0 4px 16px rgba(0,0,0,0.16)",
      },
    },
  },
  plugins: [],
};

export default config;
