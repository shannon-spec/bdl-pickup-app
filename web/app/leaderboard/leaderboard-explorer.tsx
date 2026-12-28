"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Percent,
  Search,
  Star,
  Target,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { PlayerAvatar } from "@/components/bdl/player-avatar";
import type { LbRow } from "@/lib/queries/leaderboard";

/* ---------------------------------------------------------------- columns */

type ColKey = "gp" | "played" | "wins" | "losses" | "gw" | "hero" | "pct";
type Col = {
  key: ColKey;
  label: string;
  /** Spelled-out name for tooltips and screen readers. */
  name: string;
  /** Null means "not ranked" and always sorts last. */
  value: (p: LbRow, totalGames: number) => number | null;
  format?: (v: number) => string;
  /** Order among players with the same value. */
  tie: (a: LbRow, b: LbRow) => number;
};

const fewerGames = (a: LbRow, b: LbRow) => a.gamesPlayed - b.gamesPlayed;
const moreGames = (a: LbRow, b: LbRow) => b.gamesPlayed - a.gamesPlayed;
const moreWins = (a: LbRow, b: LbRow) => b.wins - a.wins;

const COLS: Col[] = [
  { key: "gp", label: "GP", name: "Games played", value: (p) => p.gamesPlayed, tie: moreWins },
  {
    key: "played",
    label: "Played",
    name: "Share of games played",
    value: (p, total) => (total > 0 ? (p.gamesPlayed / total) * 100 : 0),
    format: (v) => `${Math.round(v)}%`,
    tie: moreWins,
  },
  { key: "wins", label: "W", name: "Wins", value: (p) => p.wins, tie: fewerGames },
  { key: "losses", label: "L", name: "Losses", value: (p) => p.losses, tie: moreGames },
  { key: "gw", label: "GW", name: "Game winners", value: (p) => p.gameWinnerCount, tie: fewerGames },
  { key: "hero", label: "Hero", name: "Heroes", value: (p) => p.heroCount, tie: fewerGames },
  {
    key: "pct",
    label: "Win %",
    name: "Win percentage",
    value: (p) => (p.qualified ? p.pct : null),
    format: (v) => `${v.toFixed(1)}%`,
    tie: moreWins,
  },
];
const colOf = (key: ColKey) => COLS.find((c) => c.key === key)!;

type Sort = { key: ColKey; dir: "asc" | "desc" };

/** Rows shown before "Show all". */
const PREVIEW = 15;

const fullName = (p: LbRow) => `${p.firstName} ${p.lastName}`;
const shortName = (p: LbRow) =>
  p.firstName ? `${p.firstName[0]}. ${p.lastName}` : p.lastName;
const initialsOf = (p: LbRow) =>
  `${p.firstName[0] ?? ""}${p.lastName[0] ?? ""}`.toUpperCase();

function sortRows(players: LbRow[], sort: Sort, total: number): LbRow[] {
  const col = colOf(sort.key);
  const flip = sort.dir === "asc" ? 1 : -1;
  return [...players].sort((a, b) => {
    const av = col.value(a, total);
    const bv = col.value(b, total);
    const byName = `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
    // Closest to qualifying first.
    if (av === null && bv === null) return moreGames(a, b) || byName;
    if (av === null) return 1;
    if (bv === null) return -1;
    return flip * (av - bv) || col.tie(a, b) || byName;
  });
}

/** Player id → place. Equal values share a place; unranked players have none. */
function placesOf(sorted: LbRow[], col: Col, total: number): Map<string, number> {
  const out = new Map<string, number>();
  let place = 0;
  let prev: number | null = null;
  sorted.forEach((p, i) => {
    const v = col.value(p, total);
    if (v === null) return;
    if (v !== prev) place = i + 1;
    prev = v;
    out.set(p.id, place);
  });
  return out;
}

/* --------------------------------------------------------------- explorer */

export function LeaderboardExplorer({
  players,
  meId,
  minGames,
  totalGames,
}: {
  players: LbRow[];
  meId: string | null;
  minGames: number;
  totalGames: number;
}) {
  const [sort, setSort] = useState<Sort>({ key: "pct", dir: "desc" });
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const col = colOf(sort.key);
  const sorted = sortRows(players, sort, totalGames);
  // Search results keep each player's place in the full ranking.
  const places = placesOf(sorted, col, totalGames);
  const q = query.trim().toLowerCase();
  const matches = q
    ? sorted.filter((p) => fullName(p).toLowerCase().includes(q))
    : sorted;
  const canCollapse = !q && matches.length > PREVIEW;
  const rows = canCollapse && !showAll ? matches.slice(0, PREVIEW) : matches;

  const text = (c: Col, p: LbRow) => {
    const v = c.value(p, totalGames);
    return v === null ? "–" : (c.format?.(v) ?? String(v));
  };
  const onSort = (key: ColKey) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }));
  const onPick = (key: ColKey) => {
    setQuery("");
    setSort({ key, dir: "desc" });
  };

  const rowProps = { rows, sort, onSort, meId, minGames, places, text };

  return (
    <>
      <Leaders
        players={players}
        totalGames={totalGames}
        text={text}
        activeSort={!q && sort.dir === "desc" ? sort.key : null}
        onPick={onPick}
      />

      <section aria-label="All players" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-[17px] font-bold tracking-[-0.01em]">All players</h2>
          <label className="relative flex w-full min-w-0 items-center sm:w-[220px]">
            <span className="sr-only">Find a player</span>
            <Search
              size={16}
              aria-hidden
              className="pointer-events-none absolute left-3 text-[color:var(--text-3)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a player"
              autoComplete="off"
              className="h-11 w-full rounded-[12px] bg-[color:var(--surface)] pl-9 pr-10 text-[16px] text-[color:var(--text)] placeholder:text-[color:var(--text-3)] sm:text-[13px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] text-[color:var(--text-3)] hover:text-[color:var(--text)]"
              >
                <X size={16} />
              </button>
            )}
          </label>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-[16px] bg-[color:var(--surface)] px-6 py-12 text-center text-[14px] text-[color:var(--text-2)]">
            No players match “{query.trim()}”.
          </div>
        ) : (
          <>
            <PhoneList {...rowProps} />
            <DesktopTable {...rowProps} />
          </>
        )}

        {canCollapse && (
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
            className="h-11 cursor-pointer self-center rounded-[12px] bg-[color:var(--surface)] px-5 text-[13px] font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text)]"
          >
            {showAll ? "Show fewer" : `Show all ${matches.length} players`}
          </button>
        )}
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- leaders */

const CATEGORIES: { sort: ColKey; title: string; icon: LucideIcon; color: string }[] = [
  { sort: "pct", title: "Win %", icon: Percent, color: "#2E9E50" },
  { sort: "wins", title: "Wins", icon: Trophy, color: "#C08A12" },
  { sort: "gp", title: "Games played", icon: CalendarCheck, color: "#1F78D1" },
  { sort: "gw", title: "Game winners", icon: Target, color: "#7A4FD0" },
  { sort: "hero", title: "Heroes", icon: Star, color: "#D2452F" },
];

function Leaders({
  players,
  totalGames,
  text,
  activeSort,
  onPick,
}: {
  players: LbRow[];
  totalGames: number;
  text: (c: Col, p: LbRow) => string;
  activeSort: ColKey | null;
  onPick: (key: ColKey) => void;
}) {
  return (
    <section
      aria-label="League leaders"
      className="-mx-[clamp(14px,3vw,28px)] flex snap-x scroll-px-[clamp(14px,3vw,28px)] gap-3 overflow-x-auto px-[clamp(14px,3vw,28px)] py-0.5 [scrollbar-width:none] lg:mx-0 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:overflow-visible lg:px-0"
    >
      {CATEGORIES.map(({ sort, title, icon: Icon, color }) => {
        const col = colOf(sort);
        const [first, ...rest] = sortRows(players, { key: sort, dir: "desc" }, totalGames)
          .filter((p) => (col.value(p, totalGames) ?? 0) > 0)
          .slice(0, 3);
        if (!first) return null;
        const active = activeSort === sort;
        return (
          <article
            key={sort}
            className={`flex w-[190px] shrink-0 snap-start flex-col gap-3 rounded-[16px] bg-[color:var(--surface)] p-4 lg:w-auto lg:min-w-0 ${
              active ? "shadow-[inset_0_0_0_1.5px_var(--brand)]" : ""
            }`}
          >
            <button
              type="button"
              aria-pressed={active}
              title={`Sort players by ${col.name.toLowerCase()}`}
              onClick={() => onPick(sort)}
              className="-m-2 flex cursor-pointer items-center gap-2 rounded-[10px] p-2 text-left text-[13px] font-semibold text-[color:var(--text-2)] hover:text-[color:var(--text)]"
            >
              <span
                aria-hidden
                className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-white"
                style={{ background: color }}
              >
                <Icon size={14} strokeWidth={2.5} />
              </span>
              {title}
            </button>
            <Link href={`/players/${first.id}`} className="group flex flex-col gap-1.5">
              <span className="text-[30px] font-extrabold leading-none tracking-[-0.03em] num">
                {text(col, first)}
              </span>
              <span className="truncate text-[14px] font-bold group-hover:text-[color:var(--brand-ink)]">
                {fullName(first)}
              </span>
            </Link>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {rest.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/players/${p.id}`}
                    className="flex items-baseline justify-between gap-2 text-[12.5px] text-[color:var(--text-2)] hover:text-[color:var(--brand-ink)]"
                  >
                    <span className="truncate">{shortName(p)}</span>
                    <span className="font-semibold num">{text(col, p)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </section>
  );
}

/* ------------------------------------------------------------------- rows */

type RowsProps = {
  rows: LbRow[];
  sort: Sort;
  onSort: (key: ColKey) => void;
  meId: string | null;
  minGames: number;
  places: Map<string, number>;
  text: (c: Col, p: LbRow) => string;
};

const SortIcon = ({ dir }: { dir: Sort["dir"] }) =>
  dir === "desc" ? (
    <ChevronDown size={13} aria-hidden className="shrink-0" />
  ) : (
    <ChevronUp size={13} aria-hidden className="shrink-0" />
  );

/** Only relevant while ranking by win %, the one column with a minimum. */
const toGo = (p: LbRow, sort: Sort, minGames: number) =>
  sort.key !== "pct" || p.gamesPlayed >= minGames
    ? null
    : `${minGames - p.gamesPlayed} more to qualify`;

/** Phones: one stat at a time, chosen with the chips, so nothing scrolls off. */
function PhoneList({ rows, sort, onSort, meId, minGames, places, text }: RowsProps) {
  // Win % is the last table column, but its chip leads so the default sort is
  // visible without scrolling the row.
  const chips = [colOf("pct"), ...COLS.filter((c) => c.key !== "pct")];
  const sortCol = colOf(sort.key);
  return (
    <div className="flex flex-col gap-3 sm:hidden">
      <div
        role="group"
        aria-label="Sort by"
        className="-mx-[clamp(14px,3vw,28px)] flex gap-1.5 overflow-x-auto px-[clamp(14px,3vw,28px)] py-0.5 [scrollbar-width:none]"
      >
        {chips.map((c) => {
          const active = c.key === sort.key;
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={active}
              aria-label={`${c.name}${active ? (sort.dir === "desc" ? ", high to low" : ", low to high") : ""}`}
              onClick={() => onSort(c.key)}
              className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1 rounded-full px-3.5 text-[13px] font-semibold ${
                active
                  ? "bg-[color:var(--text)] text-[color:var(--bg)]"
                  : "bg-[color:var(--surface)] text-[color:var(--text-2)]"
              }`}
            >
              {c.label}
              {active && <SortIcon dir={sort.dir} />}
            </button>
          );
        })}
      </div>

      <ol className="m-0 list-none overflow-hidden rounded-[16px] bg-[color:var(--surface)] p-0">
        {rows.map((p, i) => {
          const need = toGo(p, sort, minGames);
          return (
            <li
              key={p.id}
              className={`${i > 0 ? "shadow-[inset_0_1px_0_0_var(--hairline)]" : ""} ${
                p.id === meId ? "bg-[color:var(--brand-soft)]" : ""
              }`}
            >
              <Link href={`/players/${p.id}`} className="flex items-center gap-3 px-3.5 py-3">
                <span className="w-5 shrink-0 text-center text-[13px] font-semibold text-[color:var(--text-3)] num">
                  {places.get(p.id) ?? "–"}
                </span>
                <PlayerAvatar url={p.avatarUrl} initials={initialsOf(p)} size={36} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-[14.5px] font-bold leading-tight">
                    {fullName(p)}
                  </span>
                  <span className="truncate text-[12px] leading-tight text-[color:var(--text-2)] num">
                    {p.wins}–{p.losses} · {p.gamesPlayed} GP
                  </span>
                  {need && (
                    <span className="text-[12px] font-semibold leading-tight text-[color:var(--brand-ink)] num">
                      {need}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-[19px] font-extrabold leading-none tracking-[-0.02em] num">
                    {text(sortCol, p)}
                  </span>
                  <span className="text-[11px] font-semibold leading-none text-[color:var(--text-3)]">
                    {sortCol.label}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function DesktopTable({ rows, sort, onSort, meId, minGames, places, text }: RowsProps) {
  return (
    <div className="hidden overflow-x-auto rounded-[16px] bg-[color:var(--surface)] sm:block">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th
              scope="col"
              className="h-11 pl-[94px] pr-3 text-left text-[12px] font-semibold text-[color:var(--text-3)]"
            >
              Player
            </th>
            {COLS.map((c) => {
              const active = sort.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={
                    active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
                  }
                  className="px-3 last:pr-5"
                >
                  <button
                    type="button"
                    title={c.name}
                    aria-label={c.name}
                    onClick={() => onSort(c.key)}
                    className={`inline-flex h-11 w-full cursor-pointer items-center justify-end gap-0.5 whitespace-nowrap text-[12px] font-semibold transition-colors ${
                      active
                        ? "text-[color:var(--brand-ink)]"
                        : "text-[color:var(--text-3)] hover:text-[color:var(--text)]"
                    }`}
                  >
                    {active && <SortIcon dir={sort.dir} />}
                    {c.label}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const need = toGo(p, sort, minGames);
            const cell = `shadow-[inset_0_1px_0_0_var(--hairline)] transition-colors ${
              p.id === meId
                ? "bg-[color:var(--brand-soft)]"
                : "group-hover:bg-[color:var(--surface-2)]"
            }`;
            return (
              <tr key={p.id} className="group">
                <td className={`py-2.5 pl-4 pr-3 ${cell}`}>
                  <Link
                    href={`/players/${p.id}`}
                    className="flex items-center gap-3 hover:text-[color:var(--brand-ink)]"
                  >
                    <span className="w-5 shrink-0 text-right text-[13px] font-semibold text-[color:var(--text-3)] num">
                      {places.get(p.id) ?? "–"}
                    </span>
                    <PlayerAvatar url={p.avatarUrl} initials={initialsOf(p)} size={34} />
                    <span className="flex min-w-0 flex-col gap-0.5 whitespace-nowrap">
                      <span className="text-[14px] font-bold leading-tight">{fullName(p)}</span>
                      {need && (
                        <span className="text-[12px] font-semibold leading-tight text-[color:var(--brand-ink)] num">
                          {need}
                        </span>
                      )}
                    </span>
                  </Link>
                </td>
                {COLS.map((c) => (
                  <td
                    key={c.key}
                    className={`whitespace-nowrap px-3 text-right text-[14px] last:pr-5 num ${cell} ${
                      c.key === sort.key
                        ? "font-extrabold text-[color:var(--text)]"
                        : "font-medium text-[color:var(--text-2)]"
                    }`}
                  >
                    {text(c, p)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
