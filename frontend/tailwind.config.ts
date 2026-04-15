import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0b0d10",
        panel: "#12151a",
        border: "#1f242c",
        accent: "#1d9bf0",
        accentHover: "#1a8cd8",
        muted: "#6b7280",
        text: "#e5e7eb",
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Inter"],
      },
    },
  },
  plugins: [],
} satisfies Config;
