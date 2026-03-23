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
          base:     '#0a0c0f',
          surface:  '#111318',
          card:     '#16191f',
          'card-hover': '#1c1f27',
          border:   'rgba(255,255,255,0.07)',
          'border-focus': 'rgba(255,255,255,0.18)',
          accent:   '#4f6ef7',
          'accent-2': '#7c8cf8',
          success:  '#3ecf8e',
          warning:  '#e5a047',
          error:    '#e05252',
          info:     '#4f9cf7',
          primary:  '#d1d5db',
          muted:    '#6b7280',
          dim:      '#374151',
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
        gradientShift: {
          '0%':   { backgroundPosition: '0% 50%' },
          '50%':  { backgroundPosition: '100% 50%' },
          '100%': { backgroundPosition: '0% 50%' },
        },
      },
      animation: {
        'fade-in':      'fadeIn 0.3s ease forwards',
        'gradient':     'gradientShift 2s linear infinite',
      },
      backgroundSize: {
        '200': '200% 100%',
      },
    },
  },
  plugins: [],
}
