/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF9F6',
        surface: '#FFFFFF',
        subtle: '#F3F1EB',
        border: '#E5E1D8',
        charcoal: '#1E211E',
        muted: '#5F635E',
        forest: {
          DEFAULT: '#364B3B',
          hover: '#2B3D2F',
          soft: '#EBF0EC',
          border: '#C8D6CB',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Instrument Serif', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      keyframes: {
        waveBar: {
          '0%, 100%': { transform: 'scaleY(0.35)' },
          '50%': { transform: 'scaleY(1)' },
        },
      },
      animation: {
        'wave-bar': 'waveBar 1.1s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
