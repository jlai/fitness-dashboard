import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // brand and status
        primary: "rgb(var(--mui-palette-primary-mainChannel) / <alpha-value>)",
        secondary:
          "rgb(var(--mui-palette-secondary-mainChannel) / <alpha-value>)",
        success: "rgb(var(--mui-palette-success-mainChannel) / <alpha-value>)",
        warning: "rgb(var(--mui-palette-warning-mainChannel) / <alpha-value>)",
        error: "rgb(var(--mui-palette-error-mainChannel) / <alpha-value>)",
        info: "rgb(var(--mui-palette-info-mainChannel) / <alpha-value>)",

        // text
        content: "var(--mui-palette-text-primary)",
        muted: "var(--mui-palette-text-secondary)",
        disabled: "var(--mui-palette-text-disabled)",

        // surfaces and lines
        page: "var(--mui-palette-background-default)",
        paper: "var(--mui-palette-background-paper)",
        divider: "var(--mui-palette-divider)",
        hover: "var(--mui-palette-action-hover)",
        selected: "var(--mui-palette-action-selected)",
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic":
          "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
      keyframes: {
        "wobble-z": {
          "0%": { rotate: "z 0deg" },
          "25%": { rotate: "z -6deg" },
          "50%": { rotate: "z -0deg" },
          "75%": { rotate: "z 6deg" },
          "100%": { rotate: "z 0deg" },
        },
      },
      animation: {
        "wobble-z": "wobble-z 1.5s linear infinite",
      },
    },
  },
  plugins: [],
  variants: {
    extend: {
      animation: ["hover", "motion-safe"],
    },
  },
};
export default config;
