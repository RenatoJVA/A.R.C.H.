/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        nova: {
          base:     '#050810',
          surface:  '#0d1117',
          card:     '#111827',
          'card-hover': '#161f2e',
          border:   'rgba(99,130,255,0.15)',
          'border-focus': 'rgba(99,130,255,0.55)',
          accent:   '#6382ff',
          'accent-2': '#a78bfa',
          success:  '#34d399',
          warning:  '#fbbf24',
          error:    '#f87171',
          info:     '#60a5fa',
          primary:  '#e2e8f0',
          muted:    '#64748b',
          dim:      '#334155',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(99,130,255,0.35)' },
          '50%':       { boxShadow: '0 0 0 8px transparent' },
        },
        gradientShift: {
          '0%':   { backgroundPosition: '0% 50%' },
          '50%':  { backgroundPosition: '100% 50%' },
          '100%': { backgroundPosition: '0% 50%' },
        },
        scanline: {
          '0%':   { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
      },
      animation: {
        'fade-in':      'fadeIn 0.4s ease forwards',
        'pulse-glow':   'pulseGlow 2s infinite',
        'gradient':     'gradientShift 2s linear infinite',
        'scanline':     'scanline 3s linear infinite',
      },
      backgroundSize: {
        '200': '200% 100%',
      },
    },
  },
  plugins: [],
}
