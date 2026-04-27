/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./App.tsx",
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // 新UI主色调 - 粉紫渐变系
        primary: '#c41e3a',
        'primary-light': '#e85d75',
        'primary-soft': '#d4a5a5',
        'primary-pale': '#e8d5d5',
        secondary: '#f5eded',
        dark: '#2d1810',
        'light-bg': '#fdf8f8',
        'header-bg': '#ffffff',
        'active-bg': '#c41e3a',
        // 辅助色
        'text-primary': '#2d1810',
        'text-secondary': '#5c4033',
        'text-muted': '#8b6b6b',
        'bg-primary': '#fdf8f8',
        'bg-secondary': '#ffffff',
        'bg-tertiary': '#f5eded',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'Noto Sans SC', 'sans-serif'],
        display: ['Georgia', 'Cambria', 'Times New Roman', 'Times', 'serif'],
      },
      boxShadow: {
        'sm': '0 2px 8px rgba(196, 30, 58, 0.06)',
        'md': '0 8px 24px rgba(196, 30, 58, 0.1)',
        'lg': '0 16px 48px rgba(196, 30, 58, 0.12)',
        'xl': '0 24px 64px rgba(196, 30, 58, 0.15)',
      },
      borderRadius: {
        'sharp': '0px',
        'subtle': '4px',
        'soft': '12px',
        'round': '24px',
      },
    },
  },
  plugins: [],
}