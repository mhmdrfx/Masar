// Tailwind is only used by the report window and the update card. Its palette is
// mapped onto the theme variables in src/style.css, so both follow every theme.
const v = (name) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

const scale = (map) => Object.fromEntries(Object.entries(map).map(([k, name]) => [k, v(name)]));
const single = (name) =>
  scale({ 200: name, 300: name, 400: name, 500: name, 600: name, 700: name, 800: name, 900: name, 950: name });

const status = {
  sky: single("accent"),
  cyan: single("accent"),
  indigo: single("accent"),
  emerald: single("good"),
  amber: single("warn"),
  red: single("bad"),
  purple: single("data"),
};

const slateSurface = scale({ 600: "edge", 700: "edge", 800: "line", 900: "panel", 950: "bg" });

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--sans)"], mono: ["var(--mono)"] },
      fontSize: { xs: ["13px", "19px"] },
      borderRadius: { xl: "6px", "2xl": "8px", "3xl": "8px" },
      colors: { ...status, slate: slateSurface },
      textColor: {
        white: "var(--ink)",
        slate: {
          ...scale({ 100: "ink", 200: "ink", 300: "ink", 400: "mute", 500: "mute", 600: "mute", 800: "ink" }),
          950: "var(--on)",
        },
      },
      // The old gradient buttons become one flat accent colour.
      gradientColorStops: { sky: single("accent"), cyan: single("accent"), emerald: single("accent") },
      boxShadow: { sm: "none", md: "none", lg: "none", xl: "none", "2xl": "none", inner: "none" },
    },
  },
  plugins: [],
};
