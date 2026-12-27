/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.jsx'],
  theme: {
    extend: {
      fontFamily: { sans: ['Geist', 'system-ui', 'sans-serif'] },
      colors: Object.fromEntries(
        ['page', 'panel', 'raised', 'line', 'control', 'ink', 'muted', 'brand', 'accent', 'danger'].map((name) => [
          name,
          `var(--${name})`,
        ]),
      ),
    },
  },
};
