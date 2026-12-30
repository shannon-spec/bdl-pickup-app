"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Pill } from "@/components/bdl/pill";
import { HeroTag, isHeroGame } from "@/components/bdl/hero-tag";
import type { GameListRow } from "@/lib/queries/games";

const PAGE_SIZE = 25;
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const fmtDate = (d: string | null) => {
  if (!d) return "Date not set";
  const dt = new Date(d + "T00:00:00");
  return `${WD[dt.getDay()]}, ${MO[dt.getMonth()]} ${dt.getDate()}`;
};
const monthLabel = (key: string) =>
  key ? `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}` : "Not scheduled";

const winnerOf = (g: GameListRow): "A" | "B" | "Tie" | null => {
  if (g.winTeam) return g.winTeam;
  if (g.scoreA === null || g.scoreB === null) return null;
  return g.scoreA > g.scoreB ? "A" : g.scoreB > g.scoreA ? "B" : "Tie";
};

/**
 * Games grouped by month. The parent keys this by filter, so paging starts
 * over whenever the filter changes.
 */
export function GamesListClient({
  rows,
  today,
  showLeague,
  empty,
}: {
  rows: GameListRow[];
  /** YYYY-MM-DD. Separates games still to come from ones missing a score. */
  today: string;
  /** Name each game's league. Only useful when the list mixes leagues. */
  showLeague: boolean;
  /** Shown when there are no rows. */
  empty: string;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);

  if (rows.length === 0) {
    return (
      <div className="rounded-[16px] bg-[color:var(--surface)] px-6 py-14 text-center text-[14px] text-[color:var(--text-2)]">
        {empty}
      </div>
    );
  }

  const totals = new Map<string, number>();
  for (const g of rows) {
    const key = g.gameDate?.slice(0, 7) ?? "";
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  const months = new Map<string, GameListRow[]>();
  for (const g of rows.slice(0, visible)) {
    const key = g.gameDate?.slice(0, 7) ?? "";
    months.set(key, [...(months.get(key) ?? []), g]);
  }
  const left = rows.length - visible;

  return (
    <div className="flex flex-col gap-6">
      {[...months].map(([key, list]) => {
        const total = totals.get(key)!;
        return (
          <section key={key || "none"} aria-label={monthLabel(key)} className="flex flex-col gap-2.5">
            <h2 className="m-0 flex items-baseline gap-2 text-[15px] font-bold">
              {monthLabel(key)}
              <span className="text-[13px] font-medium text-[color:var(--text-3)] num">
                {total} game{total === 1 ? "" : "s"}
              </span>
            </h2>
            <ul className="m-0 list-none overflow-hidden rounded-[16px] bg-[color:var(--surface)] p-0">
              {list.map((g, i) => (
                <GameRow key={g.id} g={g} first={i === 0} today={today} showLeague={showLeague} />
              ))}
            </ul>
          </section>
        );
      })}

      {left > 0 && (
        <button
          type="button"
          onClick={() => setVisible((v) => v + PAGE_SIZE)}
          className="inline-flex h-11 cursor-pointer items-center gap-2 self-center rounded-[12px] bg-[color:var(--surface)] px-5 text-[13px] font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text)]"
        >
          Show more
          <span className="font-medium text-[color:var(--text-3)] num">{left} left</span>
        </button>
      )}
    </div>
  );
}

function GameRow({
  g,
  first,
  today,
  showLeague,
}: {
  g: GameListRow;
  first: boolean;
  today: string;
  showLeague: boolean;
}) {
  const winner = winnerOf(g);
  const hasScore = g.scoreA !== null && g.scoreB !== null;
  const isHero = isHeroGame(g) && !!g.gameWinnerName;
  // A finished, locked game needs no label: the score says it. Only the
  // exceptions get one.
  const status =
    winner !== null ? (
      g.locked ? null : <Pill>Open</Pill>
    ) : g.gameDate && g.gameDate < today ? (
      <Pill tone="warn">No score</Pill>
    ) : (
      <Pill tone="brand">Upcoming</Pill>
    );
  const label = `${fmtDate(g.gameDate)}: ${g.teamAName} ${
    hasScore ? `${g.scoreA}, ${g.teamBName} ${g.scoreB}` : `vs ${g.teamBName}`
  }`;

  return (
    <li
      className={`relative flex items-center gap-x-5 gap-y-2 px-5 py-3 transition-colors hover:bg-[color:var(--surface-2)] max-sm:flex-wrap max-sm:px-4 ${
        first ? "" : "shadow-[inset_0_1px_0_0_var(--hairline)]"
      }`}
    >
      {/* Whole-row link. The box score link sits above it. */}
      <Link
        href={`/games/${g.id}`}
        aria-label={label}
        className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--brand)]"
      />
      <span className="w-[92px] shrink-0 text-[13px] font-medium text-[color:var(--text-2)] num max-sm:w-auto max-sm:flex-1">
        {fmtDate(g.gameDate)}
      </span>

      <span
        className={`grid shrink-0 items-baseline text-[15px] max-sm:order-3 max-sm:w-full ${
          hasScore
            ? "grid-cols-[96px_auto_20px_auto_96px] max-sm:grid-cols-[minmax(0,1fr)_auto_20px_auto_minmax(0,1fr)]"
            : "grid-cols-[96px_100px_96px] max-sm:grid-cols-[minmax(0,1fr)_100px_minmax(0,1fr)]"
        }`}
      >
        <TeamName name={g.teamAName} side="A" winner={winner} />
        {hasScore ? (
          <>
            <Score value={g.scoreA!} side="A" winner={winner} />
            <span aria-hidden className="text-center text-[color:var(--text-4)]">–</span>
            <Score value={g.scoreB!} side="B" winner={winner} />
          </>
        ) : (
          <span className="text-center text-[13px] text-[color:var(--text-3)]">vs</span>
        )}
        <TeamName name={g.teamBName} side="B" winner={winner} />
      </span>

      {(isHero || (showLeague && g.leagueName)) && (
        <span className="flex min-w-0 items-center gap-3 max-sm:order-4 max-sm:w-full max-sm:justify-center">
          {showLeague && g.leagueName && (
            <span className="truncate text-[13px] text-[color:var(--text-3)]">{g.leagueName}</span>
          )}
          {isHero && <HeroTag name={g.gameWinnerName!} size="sm" />}
        </span>
      )}

      <span className="ml-auto flex shrink-0 items-center gap-3">
        {status}
        {g.hasStats && (
          <Link
            href={`/games/${g.id}#box-score`}
            aria-label={`Box score for ${label}`}
            className="relative -my-2 inline-flex h-10 items-center text-[13px] font-semibold text-[color:var(--brand-ink)] hover:underline"
          >
            Box score
          </Link>
        )}
        <ChevronRight size={16} aria-hidden className="text-[color:var(--text-4)]" />
      </span>
    </li>
  );
}

const toneFor = (side: "A" | "B", winner: "A" | "B" | "Tie" | null) =>
  winner === side
    ? "font-extrabold text-[color:var(--text)]"
    : winner === "A" || winner === "B"
      ? "font-medium text-[color:var(--text-3)]"
      : "font-semibold text-[color:var(--text)]";

function TeamName({
  name,
  side,
  winner,
}: {
  name: string;
  side: "A" | "B";
  winner: "A" | "B" | "Tie" | null;
}) {
  return (
    <span
      title={name}
      className={`truncate ${side === "A" ? "text-right" : "text-left"} ${toneFor(side, winner)}`}
    >
      {name}
    </span>
  );
}

function Score({
  value,
  side,
  winner,
}: {
  value: number;
  side: "A" | "B";
  winner: "A" | "B" | "Tie" | null;
}) {
  return (
    <span
      className={`w-10 num ${side === "A" ? "text-right" : "text-left"} ${toneFor(side, winner)}`}
    >
      {value}
    </span>
  );
}
