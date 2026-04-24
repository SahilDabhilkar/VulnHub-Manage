/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0c10',
        surface: '#12151c',
        surface2: '#1a1e28',
        surface3: '#222835',
        border: 'rgba(255,255,255,0.07)',
        border2: 'rgba(255,255,255,0.12)',
        muted: '#7c8298',
        accent: '#4af0a0',
        accent2: '#4ab8f0',
        warn: '#f0b84a',
        danger: '#f05a4a',
        purple: '#7c6af5',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['IBM Plex Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
