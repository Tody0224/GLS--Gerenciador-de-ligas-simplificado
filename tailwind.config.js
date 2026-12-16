/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        gls: {
          bg: '#080A0E',
          surface: '#11151B',
          elevated: '#1A2029',
          border: '#28313C',
          text: '#F0F2F5',
          muted: '#8793A1',
          accent: '#38C8E8',
        },
        arena: {
          bg: '#080A0E',
          surface: '#11151B',
          card: '#11151B',
          elevated: '#1A2029',
          border: '#28313C',
        },
      },
      boxShadow: {
        'arena-glow': '0 0 32px -14px rgba(56, 200, 232, 0.22)',
        'card-subtle': '0 12px 28px -16px rgba(0, 0, 0, 0.9)',
      },
      keyframes: {
        'toast-in': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'gls-fade': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'gls-spin': {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'toast-in': 'toast-in 0.18s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'gls-fade': 'gls-fade 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'gls-spin': 'gls-spin 3.2s linear infinite',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [],
};
