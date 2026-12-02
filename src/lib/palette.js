import { useTheme } from "../contexts/ThemeContext";

/**
 * Chart colours cannot read CSS custom properties reliably inside SVG
 * presentation attributes, so the palette is mirrored in JS and selected
 * from the active theme. Both sets are derived from the product tokens.
 */
const PALETTE = {
  light: {
    grid: "#e6ddd0",
    axis: "#9c8f82",
    income: "#2e7d5b",
    expense: "#b83b3b",
    accent: "#c2593f",
    surface: "#ffffff",
    tooltipBg: "#231e1a",
    tooltipText: "#faf7f2",
    series: [
      "#c2593f",
      "#4f7a5b",
      "#b08a2e",
      "#9e3b33",
      "#8c5a3c",
      "#6e6359",
      "#6b7a4f",
      "#7a5063",
    ],
  },
  dark: {
    grid: "#362e29",
    axis: "#7e7166",
    income: "#52b788",
    expense: "#f26b6b",
    accent: "#e07a5f",
    surface: "#1f1b18",
    tooltipBg: "#f7f3ee",
    tooltipText: "#161311",
    series: [
      "#e07a5f",
      "#6fa37e",
      "#d3ae52",
      "#d97065",
      "#b98a63",
      "#a89b8e",
      "#93a56c",
      "#a97c91",
    ],
  },
};

export function useChartPalette() {
  const { theme } = useTheme();
  return PALETTE[theme === "dark" ? "dark" : "light"];
}
