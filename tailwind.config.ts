import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background:   '#080808',
        surface:      '#111111',
        'surface-2':  '#1a1a1a',
        'surface-3':  '#222222',
        border:       '#2a2a2a',
        'border-bright': '#333333',
        accent:       '#3b82f6',
        'accent-hover': '#2563eb',
        success:      '#22c55e',
        warning:      '#f59e0b',
        danger:       '#ef4444',
        'text-primary':   '#f1f5f9',
        'text-secondary': '#94a3b8',
        'text-muted':     '#64748b',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        accent:    '0 0 20px rgba(59,130,246,0.3)',
        'accent-lg': '0 0 40px rgba(59,130,246,0.4)',
        card:      '0 4px 24px rgba(0,0,0,0.4)',
        'card-hover': '0 8px 40px rgba(0,0,0,0.6)',
      },
      animation: {
        'pulse-slow':  'pulse 4s cubic-bezier(0.4,0,0.6,1) infinite',
        'count-up':    'countUp 0.5s ease-out',
        'glow-blue':   'glowBlue 2s ease-in-out infinite alternate',
        'fade-in':     'fadeIn 0.3s ease-in',
        'slide-up':    'slideUp 0.3s ease-out',
        shimmer:       'shimmer 2s infinite',
      },
      keyframes: {
        glowBlue: {
          '0%':   { boxShadow: '0 0 5px rgba(59,130,246,0.4)' },
          '100%': { boxShadow: '0 0 20px rgba(59,130,246,0.8), 0 0 40px rgba(59,130,246,0.4)' },
        },
        fadeIn: {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%':   { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        countUp: {
          '0%':   { opacity: '0', transform: 'scale(0.8)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
