"use client";

import { useState } from "react";
import Link from "next/link";
import type { GameLogRow, GameResult } from "@/lib/queries/player-profile";

/** Rows shown before "Show all". */
const PREVIEW = 10;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-22" → "Dec 22". Other years get the year added. */
function shortDate(d: string | null, thisYear: string): string {
  if (!d) return "No date";
  const [y, m, day] = d.split("-");
  const text = `${MONTHS[Number(m) - 1]} ${Number(day)}`;
  return y === thisYear ? text : `${text}, ${y}`;
}

const RESULT: Record<GameResult, { word: string; className: string }> = {
  W: { word: "Win", className: "bg-[color:var(--up-soft)] text-[color:var(--up)]" },
  L: { word: "Loss", className: "bg-[color:var(--down-soft)] text-[color:var(--down)]" },
  T: { word: "Tie", className: "bg-[color:var(--surface-2)] text-[color:var(--text-2)]" },
};

function ResultChip({ result }: { result: GameResult }) {
  const r = RESULT[result];
  return (
    <span
      aria-label={r.word}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[12px] font-extrabold ${r.className}`}
    >
      {result}
    </span>
  );
}

const score = (g: GameLogRow) =>
  g.myScore !== null && g.opScore !== null ? `${g.myScore}–${g.opScore}` : "No score";

const COLS: { label: string; name: string; text: (b: NonNullable<GameLogRow["box"]>) => string }[] = [
  { label: "PTS", name: "Points", text: (b) => String(b.pts) },
  { label: "REB", name: "Rebounds", text: (b) => String(b.reb) },
  { label: "AST", name: "Assists", text: (b) => String(b.ast) },
  { label: "STL", name: "Steals", text: (b) => String(b.stl) },
  { label: "BLK", name: "Blocks", text: (b) => String(b.blk) },
  { label: "3PM", name: "Threes made", text: (b) => String(b.tpm) },
  { label: "FG", name: "Field goals made and attempted", text: (b) => `${b.fgm}–${b.fga}` },
];

export function GameLog({
  games,
  showEvent,
  thisYear,
}: {
  games: GameLogRow[];
  /** Name the league or tournament on each row. */
  showEvent: boolean;
  thisYear: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? games : games.slice(0, PREVIEW);
  const hasBoxes = games.some((g) => g.box);
  const versus = (g: GameLogRow) =>
    `vs ${g.opName}${showEvent && g.eventName ? ` · ${g.eventName}` : ""}`;

  return (
    <section aria-labelledby="game-log" className="flex min-w-0 flex-col gap-3">
      <h2 id="game-log" className="m-0 text-[17px] font-bold tracking-[-0.01em]">
        Game log
      </h2>

      {/* Phones: one row per game, box score on its own line. */}
      <ol className="m-0 list-none overflow-hidden rounded-[16px] bg-[color:var(--surface)] p-0 sm:hidden">
        {rows.map((g, i) => (
          <li key={g.id} className={i > 0 ? "shadow-[inset_0_1px_0_0_var(--hairline)]" : ""}>
            <Link href={`/games/${g.id}`} className="flex items-center gap-3 px-3.5 py-3">
              <ResultChip result={g.result} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-[14px] font-bold leading-tight">
                  {shortDate(g.date, thisYear)}{" "}
                  <span className="font-medium text-[color:var(--text-2)]">{versus(g)}</span>
                </span>
                {hasBoxes && (
                  <span className="truncate text-[12.5px] leading-tight text-[color:var(--text-2)] num">
                    {g.box
                      ? `${g.box.pts} PTS · ${g.box.reb} REB · ${g.box.ast} AST`
                      : "No box score"}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-[14px] font-bold num">{score(g)}</span>
            </Link>
          </li>
        ))}
      </ol>

      <div className="hidden overflow-x-auto rounded-[16px] bg-[color:var(--surface)] sm:block">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr className="text-[12px] text-[color:var(--text-3)]">
              <th scope="col" className="h-11 pl-4 pr-3 text-left font-semibold">
                Game
              </th>
              <th scope="col" className="px-2.5 text-right font-semibold last:pr-5">
                Score
              </th>
              {hasBoxes &&
                COLS.map((c) => (
                  <th
                    key={c.label}
                    scope="col"
                    title={c.name}
                    aria-label={c.name}
                    className="px-2.5 text-right font-semibold last:pr-5"
                  >
                    {c.label}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => {
              const cell =
                "shadow-[inset_0_1px_0_0_var(--hairline)] transition-colors group-hover:bg-[color:var(--surface-2)]";
              return (
                <tr key={g.id} className="group">
                  <td className={`py-2 pl-4 pr-3 ${cell}`}>
                    <Link
                      href={`/games/${g.id}`}
                      className="flex items-center gap-3 hover:text-[color:var(--brand-ink)]"
                    >
                      <ResultChip result={g.result} />
                      <span className="flex flex-col gap-0.5 whitespace-nowrap">
                        <span className="text-[14px] font-bold leading-tight">
                          {shortDate(g.date, thisYear)}
                        </span>
                        <span className="text-[12px] leading-tight text-[color:var(--text-3)]">
                          {versus(g)}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className={`whitespace-nowrap px-2.5 text-right text-[14px] font-bold num last:pr-5 ${cell}`}>
                    {score(g)}
                  </td>
                  {hasBoxes &&
                    COLS.map((c) => (
                      <td
                        key={c.label}
                        className={`whitespace-nowrap px-2.5 text-right text-[14px] font-medium text-[color:var(--text-2)] num last:pr-5 ${cell}`}
                      >
                        {g.box ? c.text(g.box) : "–"}
                      </td>
                    ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {games.length > PREVIEW && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
          className="h-11 cursor-pointer self-center rounded-[12px] bg-[color:var(--surface)] px-5 text-[13px] font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text)]"
        >
          {showAll ? "Show fewer" : `Show all ${games.length} games`}
        </button>
      )}
    </section>
  );
}
