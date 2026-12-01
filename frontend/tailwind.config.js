/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F5F0',
        surface: {
          DEFAULT: '#FFFFFF',
          subtle: '#ECEAE2',
        },
        line: {
          DEFAULT: '#DCD8CC',
          strong: '#BDB7A6',
        },
        primary: {
          soft: '#E9EEF6',
          border: '#C4D2E8',
          DEFAULT: '#132544',
          hover: '#0C182E',
        },
        ink: {
          DEFAULT: '#111827',
          2: '#374151',
          3: '#64748B',
        },
        brand: {
          50: '#EBF2FE',
          100: '#BFD6FC',
          500: '#1D5BD6',
          600: '#1D5BD6',
          700: '#1648AC',
        },
        favor: {
          light: '#EAF7EF',
          border: '#A7DFBD',
          DEFAULT: '#15803D',
          dark: '#116631',
        },
        against: {
          light: '#FDECEC',
          border: '#F3B7B7',
          DEFAULT: '#B91C1C',
          dark: '#991B1B',
        },
        warn: {
          light: '#FEF5E4',
          border: '#F2D399',
          DEFAULT: '#A15C07',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', '"SF Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      borderRadius: {
        control: '10px',
        sub: '8px',
        card: '14px',
        modal: '18px',
        pill: '999px',
      },
      transitionTimingFunction: {
        'ease-out-expo': 'cubic-bezier(0.22, 1, 0.36, 1)',
        'ease-spring': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};