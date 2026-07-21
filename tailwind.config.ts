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
        // Galaxy brand — deep navy base + gold accent
        navy: {
          950: "#06122A",
          900: "#0B1E3D",
          800: "#102A52",
          700: "#163566",
          600: "#1E447F",
          500: "#2A5599",
        },
        gold: {
          600: "#A9851F",
          500: "#C9A227",
          400: "#D9B84A",
          300: "#E7CE7E",
        },
        ink: "#0A1729",
        paper: "#F5F7FB",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(11,30,61,0.08), 0 1px 2px rgba(11,30,61,0.04)",
        cardhover: "0 8px 24px rgba(11,30,61,0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
