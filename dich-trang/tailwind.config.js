/** @type {import('tailwindcss').Config} */
// Colors come from CSS variables set by the active background scene (see src/lib/theme.js).
// surface = frosted glass (opacity from the "độ trong" setting), line = soft hairline, bg = a faint tint.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--ink) / calc(<alpha-value> * .06))',
        surface: 'rgb(var(--surface) / calc(<alpha-value> * var(--glass, .72)))',
        solid: 'rgb(var(--surface) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        accent2: 'rgb(var(--accent2) / <alpha-value>)',
        line: 'rgb(var(--line) / calc(<alpha-value> * .13))',
      },
      fontFamily: {
        display: ['var(--font-display)', 'serif'],
        body: ['var(--font-body)', 'serif'],
        ui: ['"Be Vietnam Pro"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        book: '0 1px 1px rgb(0 0 0 / .08), 0 10px 18px -6px rgb(0 0 0 / .3), 0 30px 50px -20px rgb(0 0 0 / .45)',
        soft: '0 20px 60px -20px rgb(0 0 0 / .35)',
        glow: '0 10px 30px -8px rgb(var(--accent) / .6)',
      },
      borderRadius: { '4xl': '2rem' },
    },
  },
  plugins: [],
};
