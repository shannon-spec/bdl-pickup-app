/**
 * Display label for a league/game format. Hides legacy `*-series`
 * variants and renders the new `series` value as a clean "SERIES".
 * Used by every pill that surfaces a format value so downstream
 * pages stay in sync.
 */
export function formatLabel(format: string): string {
  switch (format) {
    case "5v5":
    case "5v5-series":
      return "5 V 5";
    case "3v3":
    case "3v3-series":
      return "3 V 3";
    case "series":
      return "SERIES";
    default:
      return format.toUpperCase();
  }
}

/**
 * Today's date (YYYY-MM-DD) where the games are played. The server runs on
 * UTC, which rolls over to tomorrow during an evening game.
 */
export function todayLocal(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** 1 → "1st", 12 → "12th". */
export const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix =
    tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};
