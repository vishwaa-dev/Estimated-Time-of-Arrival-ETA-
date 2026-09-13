import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#060b16",
          900: "#0a1120",
          850: "#0d1729",
          800: "#111d33",
          700: "#1a2a45",
          600: "#24395c",
        },
        rail: {
          amber: "#f5a524",
          cyan: "#22d3ee",
          emerald: "#34d399",
          rose: "#fb7185",
          violet: "#a78bfa",
        },
      },
      boxShadow: {
        glow: "0 0 24px rgba(34, 211, 238, 0.12)",
      },
      fontFamily: {
        sans: [
          "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI",
          "Roboto", "Helvetica Neue", "Arial", "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
