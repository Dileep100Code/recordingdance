/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Telugu"', "system-ui", "sans-serif"],
        telugu: ['"Noto Sans Telugu"', '"Plus Jakarta Sans"', "sans-serif"],
      },
      colors: {
        brand: {
          50: "#FFF4ED",
          100: "#FFE6D5",
          500: "#FF5A1F",
          600: "#EA450C",
          700: "#C23508",
        },
      },
    },
  },
  plugins: [],
};
