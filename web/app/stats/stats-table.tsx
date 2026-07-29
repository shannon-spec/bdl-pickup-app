"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { StatLine } from "@/lib/queries/player-stats";

type ColKey = keyof StatLine;
type SortKey = ColKey | "name";
const COLS: { key: ColKey; label: string; pct?: boolean; int?: boolean }[] = [
  { key: "gp", label: "GP", int: true },
  { key: "ppg", label: "PPG" },
  { key: "rpg", label: "RPG" },
  { key: "apg", label: "APG" },
  { key: "spg", label: "SPG" },
  { key: "bpg", label: "BPG" },
  { key: "fgPct", label: "FG%", pct: true },
  { key: "tpPct", label: "3P%", pct: true },
  { key: "tpm", label: "3PM", int: true },
  { key: "ftPct", label: "FT%", pct: true },
  { key: "power", label: "BDL" },
];

const fmt = (v: number | null, pct?: boolean, int?: boolean) => {
  if (v === null || v === undefined) return "—";
  if (pct) return `${Math.round(v)}%`;
  if (int) return String(Math.round(v));
  return v.toFixed(1);
};

const ordinal = (n: number): string => {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};

type AwardKeyT =
  | "crown"
  | "power"
  | "scoring"
  | "rebound"
  | "assist"
  | "steals"
  | "sharpshooter"
  | "triple-double";

const AWARDS: Record<AwardKeyT, { src: string; label: string }> = {
  crown: { src: "/awards/crown.png", label: "BDL No. 1" },
  power: { src: "/awards/power.png", label: "BDL Power (70+)" },
  scoring: { src: "/awards/scoring.png", label: "Scoring" },
  rebound: { src: "/awards/rebound.png", label: "Rebounding" },
  assist: { src: "/awards/assist.png", label: "Assists" },
  steals: { src: "/awards/steals.png", label: "Steals" },
  sharpshooter: { src: "/awards/sharpshooter.png", label: "3PT%" },
  "triple-double": { src: "/awards/triple-double.png", label: "Triple-double" },
};

const AWARD_ORDER: AwardKeyT[] = [
  "crown",
  "power",
  "triple-double",
  "scoring",
  "rebound",
  "assist",
  "steals",
  "sharpshooter",
];

function AwardBadge({ k, size = 20 }: { k: AwardKeyT; size?: number }) {
  const a = AWARDS[k];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={a.src}
      alt={a.label}
      title={a.label}
      width={size}
      height={size}
      className="inline-block shrink-0 select-none align-middle drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]"
      style={{ width: size, height: size }}
    />
  );
}

export function AwardKey() {
  return (
    <div className="flex items-center gap-x-5 gap-y-2.5 flex-wrap rounded-[14px] bg-[color:var(--surface)] px-5 py-3.5 shadow-[inset_0_0_0_1px_var(--hairline-2)]">
      <span className="text-[12px] font-bold tracking-[0.12em] uppercase text-[color:var(--text-3)]">
        Key
      </span>
      {AWARD_ORDER.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <AwardBadge k={k} size={26} />
          <span className="text-[14px] text-[color:var(--text-2)]">
            {AWARDS[k].label}
          </span>
        </span>
      ))}
    </div>
  );
}

export function StatsTable({
  rows,
  meId,
  variant = "ranked",
  minGames = 0,
}: {
  rows: StatLine[];
  meId: string | null;
  /** "holding" hides the BDL rating/awards and sorts by games played —
   *  used for the Qualifying list of not-yet-qualified players. */
  variant?: "ranked" | "holding";
  minGames?: number;
}) {
  const isHolding = variant === "holding";
  const [sortKey, setSortKey] = useState<SortKey>(isHolding ? "gp" : "power");
  const [dir, setDir] = useState<"asc" | "desc">("desc");

  // Category leaders → award badges by the player's name.
  const maxOf = (sel: (r: StatLine) => number | null) => {
    let m = -Infinity;
    for (const r of rows) {
      const v = sel(r);
      if (v !== null && v > m) m = v;
    }
    return m;
  };
  const leaders = {
    ppg: maxOf((r) => r.ppg),
    rpg: maxOf((r) => r.rpg),
    apg: maxOf((r) => r.apg),
    spg: maxOf((r) => r.spg),
    tp: maxOf((r) => r.tpPct),
    power: maxOf((r) => r.power),
  };
  const eq = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  const awardsFor = (p: StatLine): AwardKeyT[] => {
    const a: AwardKeyT[] = [];
    // BDL Power tiers: crown → the single #1 rating; otherwise any 70+ score.
    if (p.power !== null) {
      if (leaders.power > -Infinity && eq(p.power, leaders.power)) a.push("crown");
      else if (p.power >= 70) a.push("power");
    }
    if (p.ppg > 0 && eq(p.ppg, leaders.ppg)) a.push("scoring");
    if (p.rpg > 0 && eq(p.rpg, leaders.rpg)) a.push("rebound");
    if (p.apg > 0 && eq(p.apg, leaders.apg)) a.push("assist");
    if (p.spg > 0 && eq(p.spg, leaders.spg)) a.push("steals");
    if (p.tpPct !== null && leaders.tp > -Infinity && eq(p.tpPct, leaders.tp))
      a.push("sharpshooter");
    if (p.ppg >= 10 && p.rpg >= 10 && p.apg >= 10) a.push("triple-double");
    return a;
  };

  // BDL percentile: where a player's power sits within this league/filter,
  // using a midrank formula so the top of N lands in the high 90s (not 100)
  // and the bottom isn't a flat 0. Gives the intuitive "/100" read alongside
  // the absolute rating.
  const powered = rows.filter((r) => r.power !== null && r.power !== undefined);
  const pctlOf = (power: number | null): number | null => {
    if (power === null || power === undefined || powered.length <= 1) return null;
    let below = 0;
    let equal = 0;
    for (const r of powered) {
      if (r.power < power) below++;
      else if (r.power === power) equal++;
    }
    return Math.round(((below + equal / 2) / powered.length) * 100);
  };

  // Hide any stat column the league doesn't track — a column is shown only
  // if at least one player has a non-null value for it (e.g. CPA League has
  // no FT% data, so the FT% column drops out entirely).
  // Qualifying list shows box-score stats only — no BDL rating.
  const cols = isHolding ? COLS.filter((c) => c.key !== "power") : COLS;
  const visibleCols = cols.filter((c) =>
    rows.some((r) => {
      const v = r[c.key];
      return v !== null && v !== undefined;
    }),
  );

  const onSort = (key: SortKey) => {
    if (key === sortKey) {
      setDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      // Names default A→Z; stat columns default high→low.
      setDir(key === "name" ? "asc" : "desc");
    }
  };

  const sorted = [...rows].sort((a, b) => {
    let cmp: number;
    if (sortKey === "name") {
      cmp = `${a.lastName} ${a.firstName}`.localeCompare(
        `${b.lastName} ${b.firstName}`,
      );
    } else {
      const av = a[sortKey as ColKey];
      const bv = b[sortKey as ColKey];
      const an = typeof av === "number" ? av : -Infinity;
      const bn = typeof bv === "number" ? bv : -Infinity;
      cmp = an - bn;
    }
    return dir === "asc" ? cmp : -cmp;
  });

  const arrow = (active: boolean) =>
    !active ? null : dir === "desc" ? (
      <ChevronDown size={12} className="inline -mt-0.5" />
    ) : (
      <ChevronUp size={12} className="inline -mt-0.5" />
    );

  const headCls = (active: boolean) =>
    `cursor-pointer select-none transition-colors ${
      active ? "text-[color:var(--brand-ink)]" : "hover:text-[color:var(--text)]"
    }`;

  return (
    <div className="overflow-x-auto rounded-[16px] bg-[color:var(--surface)] shadow-[inset_0_0_0_1px_var(--hairline-2)]">
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-[10px] font-bold tracking-[0.08em] uppercase text-[color:var(--text-3)]">
            <th
              onClick={() => onSort("name")}
              className={`sticky left-0 z-10 bg-[color:var(--surface)] text-left px-4 py-2.5 min-w-[170px] ${headCls(
                sortKey === "name",
              )}`}
            >
              Player {arrow(sortKey === "name")}
            </th>
            {visibleCols.map((c) => (
              <th
                key={c.key}
                onClick={() => onSort(c.key)}
                className={`px-3 py-2.5 text-center whitespace-nowrap ${headCls(
                  sortKey === c.key,
                )}`}
              >
                {c.label} {arrow(sortKey === c.key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p, i) => {
            const isMe = p.id === meId;
            return (
              <tr
                key={p.id}
                className={`shadow-[inset_0_-1px_0_0_var(--hairline)] ${
                  isMe ? "bg-[color:var(--brand-soft)]" : ""
                }`}
              >
                <td
                  className={`sticky left-0 z-10 px-4 py-2 min-w-[170px] ${
                    isMe ? "bg-[color:var(--brand-soft)]" : "bg-[color:var(--surface)]"
                  }`}
                >
                  <Link
                    href={`/players/${p.id}`}
                    className="flex items-center gap-2 hover:text-[color:var(--brand)]"
                  >
                    <span className="text-[color:var(--text-4)] font-[family-name:var(--mono)] text-[11px] num w-5 text-right shrink-0">
                      {i + 1}
                    </span>
                    <span className="flex flex-col leading-tight min-w-0">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-[13.5px]">
                          {p.firstName} {p.lastName}
                        </span>
                        {!isHolding &&
                          awardsFor(p).map((aw) => (
                            <AwardBadge key={aw} k={aw} />
                          ))}
                      </span>
                      {p.team && (
                        <span className="text-[10.5px] uppercase tracking-[0.06em] text-[color:var(--text-4)] truncate">
                          {p.team}
                        </span>
                      )}
                    </span>
                  </Link>
                </td>
                {visibleCols.map((c) => {
                  const v = p[c.key] as number | null;
                  const headline = c.key === sortKey;
                  const pctl = c.key === "power" ? pctlOf(p.power) : null;
                  return (
                    <td
                      key={c.key}
                      className={`px-3 py-2 text-center text-[13px] num font-[family-name:var(--mono)] ${
                        headline
                          ? "font-extrabold text-[color:var(--brand-ink)]"
                          : "text-[color:var(--text-2)]"
                      }`}
                    >
                      {c.key === "power" ? (
                        <span className="inline-flex flex-col items-center leading-none gap-1">
                          <span>{fmt(v, c.pct, c.int)}</span>
                          {pctl !== null && (
                            <span className="text-[9.5px] font-semibold tracking-[0.02em] text-[color:var(--text-4)] num">
                              {ordinal(pctl)} pct
                            </span>
                          )}
                        </span>
                      ) : c.key === "tpm" ? (
                        <span className="inline-flex flex-col items-center leading-none gap-1">
                          <span>{fmt(v, c.pct, c.int)}</span>
                          {p.gp > 0 && (
                            <span className="text-[9.5px] font-semibold tracking-[0.02em] text-[color:var(--text-4)] num">
                              {(p.tpm / p.gp).toFixed(1)}/g
                            </span>
                          )}
                        </span>
                      ) : c.key === "gp" && isHolding ? (
                        <span className="inline-flex flex-col items-center leading-none gap-1">
                          <span>{fmt(v, c.pct, c.int)}</span>
                          {minGames > p.gp && (
                            <span className="text-[9.5px] font-semibold tracking-[0.02em] text-[color:var(--brand-ink)] num">
                              {minGames - p.gp} to go
                            </span>
                          )}
                        </span>
                      ) : (
                        fmt(v, c.pct, c.int)
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
