import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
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
        term: {
          bg: "#0b0d10",
          panel: "#11151a",
          border: "#1f2630",
          green: "#7ee787",
          amber: "#f2cc60",
          cyan: "#79c0ff",
          muted: "#7d8590",
        },
      },
    },
  },
  plugins: [],
};

export default config;
