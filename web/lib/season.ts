import { todayLocal } from "@/lib/format";

/**
 * Seasons are calendar years, taken from each game's date. Nothing is copied
 * or deleted when a season ends: its games keep their date, so they stay in
 * that season, and pages open on the new one.
 */

/** The 2026 season was closed on Dec 30, 2026, so 2027 opened early. */
const EARLIEST_CURRENT_SEASON = "2027";

/** Season new stats count toward, e.g. "2027". Rolls over every January 1. */
export function currentSeason(): string {
  const year = todayLocal().slice(0, 4);
  return year > EARLIEST_CURRENT_SEASON ? year : EARLIEST_CURRENT_SEASON;
}

/** Season picked in the URL: a year or "all". Defaults to the current one. */
export function pickSeason(param: string | string[] | null | undefined): string {
  return typeof param === "string" && /^(all|\d{4})$/.test(param)
    ? param
    : currentSeason();
}

/** Season a game counts toward. Undated games count toward the current one. */
export const seasonOf = (gameDate: string | null): string =>
  gameDate?.slice(0, 4) ?? currentSeason();

/** Whether a game belongs to a picked season. */
export const inSeason = (gameDate: string | null, season: string): boolean =>
  season === "all" || (gameDate ?? "").startsWith(`${season}-`);

/** Picker choices, newest first, always including the current season. */
export const seasonOptions = (years: string[]): string[] =>
  Array.from(new Set([currentSeason(), ...years])).sort().reverse();

/**
 * A league's season label. A plain past year means the league is ongoing, so
 * it moves to the current season; custom text such as "Fall 2026" is kept.
 */
export const leagueSeasonLabel = (season: string | null): string | null =>
  season && /^\d{4}$/.test(season.trim()) && season.trim() < currentSeason()
    ? currentSeason()
    : season;
