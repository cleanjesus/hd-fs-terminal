import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Inter",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        // Deep sea scale — dark-first. abyss-950 is the deepest navy,
        // abyss-50 is pale foam-white.
        abyss: {
          50: "#eef6fb",
          100: "#d6e6f0",
          200: "#a8c4d8",
          300: "#7a9fbb",
          400: "#557d9c",
          500: "#3a617f",
          600: "#284a64",
          700: "#1a3547",
          800: "#0f2233",
          900: "#081522",
          950: "#050b14",
        },
        // Bioluminescent cyan — primary accent.
        glow: {
          50: "#ecfeff",
          100: "#cffafe",
          200: "#a5f3fc",
          300: "#67e8f9",
          400: "#22d3ee",
          500: "#06b6d4",
          600: "#0891b2",
          700: "#0e7490",
          800: "#155e75",
          900: "#164e63",
        },
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-dot": {
          "0%, 60%, 100%": { opacity: "0.2" },
          "30%": { opacity: "1" },
        },
      },
      animation: {
        "fade-in": "fade-in 200ms ease-out",
        "pulse-dot": "pulse-dot 1.4s infinite ease-in-out",
      },
    },
  },
  plugins: [],
};

export default config;
