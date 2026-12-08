import { Lora, Open_Sans, Space_Mono } from "next/font/google";

// Only the three faces used by the Repousse theme. Loading the whole template
// catalogue made `next build` download every Google font at once, and that
// step fails on Coolify ("next/font/google queries have exactly one entry"),
// so the new frontend never reached production.

const openSans = Open_Sans({
  subsets: ["latin"],
  variable: "--font-open-sans",
});

const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
});

export const fontRegistry = {
  openSans: {
    label: "Open Sans",
    font: openSans,
  },
  lora: {
    label: "Lora",
    font: lora,
  },
  spaceMono: {
    label: "Space Mono",
    font: spaceMono,
  },
} as const;

export type FontKey = keyof typeof fontRegistry;

export const fontVars = (Object.values(fontRegistry) as Array<(typeof fontRegistry)[FontKey]>)
  .map((f) => f.font.variable)
  .join(" ");

export const fontOptions = (Object.entries(fontRegistry) as Array<[FontKey, (typeof fontRegistry)[FontKey]]>).map(
  ([key, f]) => ({
    key,
    label: f.label,
    variable: f.font.variable,
  }),
);
