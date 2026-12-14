/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#09090b",
        panel: "#18181b",
        panel2: "#1f1f23",
        border: "#27272a",
        "border-strong": "#3f3f46",
        text: "#f4f4f5",
        text2: "#e4e4e7",
        muted: "#a1a1aa",
        faint: "#71717a",
        dim: "#52525b",
        accent: {
          DEFAULT: "#22d3ee",
          soft: "rgba(34,211,238,.12)",
          strong: "#06b6d4",
        },
        ok: "#34d399",
        warn: "#fbbf24",
        danger: "#fb7185",
      },
      borderRadius: {
        DEFAULT: "10px",
        sm: "6px",
      },
      fontFamily: {
        ui: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        overlay: "0 24px 60px rgba(0,0,0,.6)",
      },
    },
  },
  plugins: [],
};
