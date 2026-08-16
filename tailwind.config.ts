import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17211b",
        canvas: "#edf1ec",
        forest: { DEFAULT: "#204f3b", soft: "#e5efe8" },
        lime: "#d9f99d",
        primary: "#204f3b",
        surface: "#ffffff",
        "surface-subtle": "#f8f8f4",
        "text-primary": "#17211b",
        "text-muted": "#6f7771",
      },
      boxShadow: { card: "0 1px 2px rgba(23,33,27,.04), 0 12px 34px rgba(23,33,27,.055)" },
    },
  },
  plugins: [],
};

export default config;
