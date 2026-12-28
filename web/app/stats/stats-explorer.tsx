"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { PlayerAvatar } from "@/components/bdl/player-avatar";
import type { StatLine } from "@/lib/queries/player-stats";

/* ---------------------------------------------------------------- columns */

type Col = {
  key: string;
  label: string;
  /** Spelled-out name for tooltips and screen readers. */
  name: string;
  /** Sort value. Null means "no data" and always sorts last. */
  value: (p: StatLine) => number | null;
  /** Display text, when it isn't just the formatted sort value. */
  text?: (p: StatLine) => string;
  kind?: "int" | "pct";
};

const madeAtt = (made: number, att: number) => `${made}–${att}`;
const perGame = (v: number, gp: number) => (gp > 0 ? v / gp : 0);

const POWER: Col = {
  key: "power",
  label: "BDL",
  name: "BDL Power Score",
  // Players still qualifying don't have a published rating.
  value: (p) => (p.qualified ? p.power : null),
};
const GP: Col = { key: "gp", label: "GP", name: "Games played", value: (p) => p.gp, kind: "int" };
const FG_PCT: Col = { key: "fgPct", label: "FG%", name: "Field goal percentage", value: (p) => p.fgPct, kind: "pct" };
const TP_PCT: Col = { key: "tpPct", label: "3P%", name: "Three-point percentage", value: (p) => p.tpPct, kind: "pct" };

const VIEWS = {
  average: {
    label: "Per game",
    defaultSort: "power",
    cols: [
      GP,
      { key: "pts", label: "PTS", name: "Points per game", value: (p) => p.ppg },
      { key: "reb", label: "REB", name: "Rebounds per game", value: (p) => p.rpg },
      { key: "ast", label: "AST", name: "Assists per game", value: (p) => p.apg },
      { key: "stl", label: "STL", name: "Steals per game", value: (p) => p.spg },
      { key: "blk", label: "BLK", name: "Blocks per game", value: (p) => p.bpg },
      { key: "tpm", label: "3PM", name: "Threes made per game", value: (p) => perGame(p.tpm, p.gp) },
      FG_PCT,
      TP_PCT,
      POWER,
    ],
  },
  total: {
    label: "Totals",
    defaultSort: "pts",
    cols: [
      GP,
      { key: "pts", label: "PTS", name: "Total points", value: (p) => p.pts, kind: "int" },
      { key: "reb", label: "REB", name: "Total rebounds", value: (p) => p.reb, kind: "int" },
      { key: "ast", label: "AST", name: "Total assists", value: (p) => p.ast, kind: "int" },
      { key: "stl", label: "STL", name: "Total steals", value: (p) => p.stl, kind: "int" },
      { key: "blk", label: "BLK", name: "Total blocks", value: (p) => p.blk, kind: "int" },
      { key: "tpm", label: "3PM", name: "Total threes made", value: (p) => p.tpm, kind: "int" },
    ],
  },
  shooting: {
    label: "Shooting",
    defaultSort: "fgPct",
    cols: [
      GP,
      FG_PCT,
      { key: "fgm", label: "FG", name: "Field goals made and attempted", value: (p) => p.fgm, text: (p) => madeAtt(p.fgm, p.fga) },
      TP_PCT,
      { key: "tpma", label: "3P", name: "Threes made and attempted", value: (p) => p.tpm, text: (p) => madeAtt(p.tpm, p.tpa) },
      { key: "ftPct", label: "FT%", name: "Free throw percentage", value: (p) => p.ftPct, kind: "pct" },
      { key: "ftm", label: "FT", name: "Free throws made and attempted", value: (p) => (p.fta > 0 ? p.ftm : null), text: (p) => (p.fta > 0 ? madeAtt(p.ftm, p.fta) : "—") },
    ],
  },
} satisfies Record<string, { label: string; defaultSort: string; cols: Col[] }>;

type ViewKey = keyof typeof VIEWS;
type Pool = "ranked" | "qualifying";
type Sort = { key: string; dir: "asc" | "desc" };

const display = (c: Col, p: StatLine): string => {
  if (c.text) return c.text(p);
  const v = c.value(p);
  if (v === null) return "—";
  if (c.kind === "pct") return `${Math.round(v)}%`;
  return c.kind === "int" ? String(Math.round(v)) : v.toFixed(1);
};

const fullName = (p: StatLine) => `${p.firstName} ${p.lastName}`;
const shortName = (p: StatLine) =>
  p.firstName ? `${p.firstName[0]}. ${p.lastName}` : p.lastName;
const initialsOf = (p: StatLine) =>
  `${p.firstName[0] ?? ""}${p.lastName[0] ?? ""}`.toUpperCase();

/* ----------------------------------------------------------------- awards */

const AWARDS = {
  crown: { src: "/awards/crown.png", label: "BDL No. 1" },
  power: { src: "/awards/power.png", label: "BDL Power (70+)" },
  "triple-double": { src: "/awards/triple-double.png", label: "Averages a triple-double" },
  scoring: { src: "/awards/scoring.png", label: "Scoring leader" },
  rebound: { src: "/awards/rebound.png", label: "Rebounding leader" },
  assist: { src: "/awards/assist.png", label: "Assists leader" },
  steals: { src: "/awards/steals.png", label: "Steals leader" },
  sharpshooter: { src: "/awards/sharpshooter.png", label: "3PT% leader" },
} as const;
type Award = keyof typeof AWARDS;

function AwardBadge({
  k,
  size = 20,
  decorative = false,
}: {
  k: Award;
  size?: number;
  decorative?: boolean;
}) {
  const a = AWARDS[k];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={a.src}
      alt={decorative ? "" : a.label}
      title={a.label}
      width={size}
      height={size}
      className="inline-block shrink-0 select-none"
      style={{ width: size, height: size }}
    />
  );
}

export function AwardKey() {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2.5 p-0">
      {(Object.keys(AWARDS) as Award[]).map((k) => (
        <li key={k} className="inline-flex items-center gap-2 text-[13px] text-[color:var(--text-2)]">
          <AwardBadge k={k} size={24} decorative />
          {AWARDS[k].label}
        </li>
      ))}
    </ul>
  );
}

/** Categories on the leader cards. `sort` is the column a card sorts by. */
const CATEGORIES: { award: Award; title: string; sort: string }[] = [
  { award: "crown", title: "BDL rating", sort: "power" },
  { award: "scoring", title: "Points", sort: "pts" },
  { award: "rebound", title: "Rebounds", sort: "reb" },
  { award: "assist", title: "Assists", sort: "ast" },
  { award: "steals", title: "Steals", sort: "stl" },
  { award: "sharpshooter", title: "3-point %", sort: "tpPct" },
];

const averageCol = (key: string): Col =>
  VIEWS.average.cols.find((c) => c.key === key)!;

/** Everyone with a positive value in the category, best first. */
const rankBy = (players: StatLine[], col: Col) =>
  players
    .filter((p) => (col.value(p) ?? 0) > 0)
    .sort((a, b) => col.value(b)! - col.value(a)!);

function computeAwards(ranked: StatLine[]): Map<string, Award[]> {
  const out = new Map<string, Award[]>();
  const add = (id: string, a: Award) => out.set(id, [...(out.get(id) ?? []), a]);
  const leadersOf = (sort: string) => {
    const col = averageCol(sort);
    const order = rankBy(ranked, col);
    const top = order[0] ? col.value(order[0])! : 0;
    return order.filter((p) => Math.abs(col.value(p)! - top) < 1e-9);
  };
  const crowned = new Set(leadersOf("power").map((p) => p.id));
  for (const p of ranked) {
    if (crowned.has(p.id)) add(p.id, "crown");
    else if (p.power >= 70) add(p.id, "power");
  }
  for (const c of CATEGORIES.slice(1)) {
    for (const p of leadersOf(c.sort)) add(p.id, c.award);
  }
  for (const p of ranked) {
    if (p.ppg >= 10 && p.rpg >= 10 && p.apg >= 10) add(p.id, "triple-double");
  }
  return out;
}

/* --------------------------------------------------------------- explorer */

export function StatsExplorer({
  players,
  meId,
  minGames,
  totalGames,
}: {
  players: StatLine[];
  meId: string | null;
  minGames: number;
  totalGames: number;
}) {
  const ranked = useMemo(() => players.filter((p) => p.qualified), [players]);
  const qualifying = useMemo(() => players.filter((p) => !p.qualified), [players]);
  const awards = useMemo(() => computeAwards(ranked), [ranked]);

  const [pool, setPool] = useState<Pool>(ranked.length > 0 ? "ranked" : "qualifying");
  const [view, setView] = useState<ViewKey>("average");
  const [sort, setSort] = useState<Sort>({
    key: ranked.length > 0 ? "power" : "gp",
    dir: "desc",
  });
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  // Search looks at everyone, so a player is findable from either tab.
  const base = q
    ? players.filter((p) => fullName(p).toLowerCase().includes(q))
    : pool === "ranked"
      ? ranked
      : qualifying;

  // Drop columns the league doesn't track (e.g. free throws) and the rating
  // column when nobody on screen has one.
  const cols = (VIEWS[view].cols as Col[]).filter((c) =>
    (c.key === "power" ? base : players).some((p) => c.value(p) !== null),
  );
  const sortCol = cols.find((c) => c.key === sort.key) ?? null;

  const compare = (a: StatLine, b: StatLine) => {
    const flip = sort.dir === "asc" ? 1 : -1;
    const byName = `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
    if (sort.key === "name") return flip * byName;
    const av = sortCol?.value(a) ?? null;
    const bv = sortCol?.value(b) ?? null;
    if (av === null && bv === null) return byName;
    if (av === null) return 1;
    if (bv === null) return -1;
    return flip * (av - bv) || byName;
  };
  const rows = [...base].sort(compare);
  // Search results keep each player's place in the full ranking; players
  // still qualifying have no place to show.
  const places = new Map(
    (q || pool === "ranked" ? [...ranked].sort(compare) : rows).map(
      (p, i) => [p.id, i + 1] as const,
    ),
  );

  const onSort = (key: string) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "desc" ? "asc" : "desc" }
        : { key, dir: key === "name" ? "asc" : "desc" },
    );

  const changeView = (next: ViewKey) => {
    setView(next);
    const has = VIEWS[next].cols.some(
      (c) => c.key === sort.key && !(c.key === "power" && pool === "qualifying"),
    );
    if (!has && sort.key !== "name") {
      const key = VIEWS[next].defaultSort;
      setSort({ key: key === "power" && pool === "qualifying" ? "gp" : key, dir: "desc" });
    }
  };

  const changePool = (next: Pool) => {
    setPool(next);
    setQuery("");
    if (next === "qualifying") setSort({ key: "gp", dir: "desc" });
    else setSort({ key: VIEWS[view].defaultSort, dir: "desc" });
  };

  const showCategory = (key: string) => {
    setQuery("");
    setPool("ranked");
    setView("average");
    setSort({ key, dir: "desc" });
  };

  const rowProps = { meId, awards, minGames, places };

  return (
    <>
      {ranked.length > 0 && (
        <Leaders
          ranked={ranked}
          activeSort={!q && pool === "ranked" && view === "average" ? sort.key : null}
          onPick={showCategory}
        />
      )}

      <section aria-label="All players" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Players shown"
            value={q ? null : pool}
            onChange={changePool}
            options={[
              { value: "ranked", label: "Ranked", count: ranked.length },
              { value: "qualifying", label: "Qualifying", count: qualifying.length },
            ]}
          />
          <Segmented
            label="Stat type"
            className="max-sm:hidden"
            value={view}
            onChange={changeView}
            options={(Object.keys(VIEWS) as ViewKey[]).map((v) => ({
              value: v,
              label: VIEWS[v].label,
            }))}
          />
          {/* Phones get a compact menu so it can share a row with search. */}
          <label className="relative flex shrink-0 items-center sm:hidden">
            <span className="sr-only">Stat type</span>
            <select
              value={view}
              onChange={(e) => changeView(e.target.value as ViewKey)}
              className="h-11 cursor-pointer appearance-none rounded-[12px] bg-[color:var(--surface)] pl-3.5 pr-9 text-[16px] font-semibold text-[color:var(--text)]"
            >
              {(Object.keys(VIEWS) as ViewKey[]).map((v) => (
                <option key={v} value={v}>
                  {VIEWS[v].label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={16}
              aria-hidden
              className="pointer-events-none absolute right-3 text-[color:var(--text-3)]"
            />
          </label>
          <label className="relative ml-auto flex min-w-0 flex-1 items-center sm:w-[220px] sm:flex-none">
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

        {!q && pool === "qualifying" && qualifying.length > 0 && (
          <p className="m-0 text-[13px] leading-relaxed text-[color:var(--text-2)]">
            Players join the ranking after {minGames} of the league&apos;s{" "}
            {totalGames} games.
          </p>
        )}

        {rows.length === 0 ? (
          <div className="rounded-[16px] bg-[color:var(--surface)] px-6 py-12 text-center text-[14px] text-[color:var(--text-2)]">
            {q
              ? `No players match “${query.trim()}”.`
              : pool === "ranked"
                ? `No one has played the ${minGames} games needed to be ranked yet.`
                : "Everyone with a stat line has qualified."}
          </div>
        ) : (
          <>
            <PhoneList
              rows={rows}
              cols={cols}
              sort={sort}
              sortCol={sortCol ?? cols[0]}
              onSort={onSort}
              {...rowProps}
            />
            <DesktopTable rows={rows} cols={cols} sort={sort} onSort={onSort} {...rowProps} />
          </>
        )}
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- leaders */

function Leaders({
  ranked,
  activeSort,
  onPick,
}: {
  ranked: StatLine[];
  activeSort: string | null;
  onPick: (key: string) => void;
}) {
  return (
    <section
      aria-label="League leaders"
      className="-mx-[clamp(14px,3vw,28px)] flex snap-x scroll-px-[clamp(14px,3vw,28px)] gap-3 overflow-x-auto px-[clamp(14px,3vw,28px)] py-0.5 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 xl:grid-cols-6"
    >
      {CATEGORIES.map((c) => {
        const col = averageCol(c.sort);
        const [first, ...rest] = rankBy(ranked, col).slice(0, 3);
        if (!first) return null;
        const active = activeSort === c.sort;
        return (
          <article
            key={c.sort}
            className={`flex w-[178px] shrink-0 snap-start flex-col gap-3 rounded-[16px] bg-[color:var(--surface)] p-4 md:w-auto ${
              active ? "shadow-[inset_0_0_0_1.5px_var(--brand)]" : ""
            }`}
          >
            <button
              type="button"
              aria-pressed={active}
              title={`Sort players by ${col.name.toLowerCase()}`}
              onClick={() => onPick(c.sort)}
              className="-m-2 flex cursor-pointer items-center gap-2 rounded-[10px] p-2 text-left text-[13px] font-semibold text-[color:var(--text-2)] hover:text-[color:var(--text)]"
            >
              <AwardBadge k={c.award} size={26} decorative />
              {c.title}
            </button>
            <Link href={`/players/${first.id}`} className="group flex flex-col gap-1.5">
              <span className="text-[30px] font-extrabold leading-none tracking-[-0.03em] num">
                {display(col, first)}
              </span>
              <span className="truncate text-[14px] font-bold group-hover:text-[color:var(--brand-ink)]">
                {fullName(first)}
              </span>
            </Link>
            <ol start={2} className="m-0 flex list-none flex-col gap-1 p-0">
              {rest.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/players/${p.id}`}
                    className="flex items-baseline justify-between gap-2 text-[12.5px] text-[color:var(--text-2)] hover:text-[color:var(--brand-ink)]"
                  >
                    <span className="truncate">{shortName(p)}</span>
                    <span className="font-semibold num">{display(col, p)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </article>
        );
      })}
    </section>
  );
}

/* --------------------------------------------------------------- controls */

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  className = "max-sm:w-full",
}: {
  label: string;
  className?: string;
  value: T | null;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex gap-1 rounded-[12px] bg-[color:var(--surface)] p-1 ${className}`}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-[13px] font-semibold transition-colors max-sm:flex-1 ${
              active
                ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-ink)]"
                : "text-[color:var(--text-2)] hover:text-[color:var(--text)]"
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className="text-[12px] font-medium opacity-75 num">{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------- rows */

type RowsProps = {
  rows: StatLine[];
  cols: Col[];
  sort: Sort;
  onSort: (key: string) => void;
  meId: string | null;
  awards: Map<string, Award[]>;
  minGames: number;
  /** Player id → number shown beside the name. */
  places: Map<string, number>;
};

function Badges({ list, size }: { list: Award[] | undefined; size: number }) {
  if (!list?.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {list.map((a) => (
        <AwardBadge key={a} k={a} size={size} />
      ))}
    </span>
  );
}

const SortIcon = ({ dir }: { dir: Sort["dir"] }) =>
  dir === "desc" ? (
    <ChevronDown size={13} aria-hidden className="shrink-0" />
  ) : (
    <ChevronUp size={13} aria-hidden className="shrink-0" />
  );

const toGo = (p: StatLine, minGames: number) =>
  p.qualified ? null : `${Math.max(1, minGames - p.gp)} more to qualify`;

/** Phones: one stat at a time, chosen with the chips, so nothing scrolls off. */
function PhoneList({
  rows,
  cols,
  sort,
  sortCol,
  onSort,
  meId,
  awards,
  minGames,
  places,
}: RowsProps & { sortCol: Col }) {
  // The rating is the last table column, but its chip leads so the default
  // sort is visible without scrolling the row.
  const chips = [
    ...cols.filter((c) => c.key === "power"),
    ...cols.filter((c) => c.key !== "power"),
  ];
  // Up to three supporting stats that aren't already the headline number.
  const support = cols
    .filter((c) => c.key !== sortCol.key && c.key !== "gp" && c.key !== "power" && !c.text)
    .slice(0, 3);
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
        {rows.map((p, i) => (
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
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[14.5px] font-bold leading-tight">
                    {fullName(p)}
                  </span>
                  <Badges list={awards.get(p.id)} size={16} />
                </span>
                <span className="truncate text-[12px] leading-tight text-[color:var(--text-2)] num">
                  {support.map((c) => `${display(c, p)} ${c.label.replace("%", "")}`).join(" · ")}
                </span>
                {!p.qualified && (
                  <span className="text-[12px] font-semibold leading-tight text-[color:var(--brand-ink)] num">
                    {toGo(p, minGames)}
                  </span>
                )}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-[19px] font-extrabold leading-none tracking-[-0.02em] num">
                  {display(sortCol, p)}
                </span>
                <span className="text-[11px] font-semibold leading-none text-[color:var(--text-3)]">
                  {sortCol.label}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DesktopTable({ rows, cols, sort, onSort, meId, awards, minGames, places }: RowsProps) {
  const ariaSort = (key: string) =>
    sort.key !== key ? undefined : sort.dir === "asc" ? "ascending" : "descending";
  const headBtn = (key: string) =>
    `inline-flex h-11 w-full cursor-pointer items-center gap-0.5 text-[12px] font-semibold transition-colors ${
      sort.key === key
        ? "text-[color:var(--brand-ink)]"
        : "text-[color:var(--text-3)] hover:text-[color:var(--text)]"
    }`;
  // Keep the rating on screen when a narrow window scrolls the table.
  const pinned = (c: Col) => (c.key === "power" ? "sticky right-0" : "");
  return (
    <div className="hidden overflow-x-auto rounded-[16px] bg-[color:var(--surface)] sm:block">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th
              scope="col"
              aria-sort={ariaSort("name")}
              className="sticky left-0 z-10 bg-[color:var(--surface)] pl-14 pr-3 text-left"
            >
              <button type="button" onClick={() => onSort("name")} className={headBtn("name")}>
                Player
                {sort.key === "name" && <SortIcon dir={sort.dir} />}
              </button>
            </th>
            {cols.map((c) => (
              <th key={c.key} scope="col" aria-sort={ariaSort(c.key)} className={`bg-[color:var(--surface)] px-3 last:pr-5 ${pinned(c)}`}>
                <button
                  type="button"
                  title={c.name}
                  aria-label={c.name}
                  onClick={() => onSort(c.key)}
                  className={`${headBtn(c.key)} justify-end`}
                >
                  {sort.key === c.key && <SortIcon dir={sort.dir} />}
                  {c.label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            // The frozen column needs an opaque fill, so tints are layered
            // over the surface color instead of replacing it.
            const fill =
              p.id === meId
                ? "bg-[color:var(--surface)] bg-[linear-gradient(var(--brand-soft),var(--brand-soft))]"
                : "bg-[color:var(--surface)] group-hover:bg-[color:var(--surface-2)]";
            const cell = `${fill} shadow-[inset_0_1px_0_0_var(--hairline)] transition-colors`;
            return (
              <tr key={p.id} className="group">
                <td className={`sticky left-0 z-10 py-2.5 pl-4 pr-3 ${cell}`}>
                  <Link
                    href={`/players/${p.id}`}
                    className="flex items-center gap-3 hover:text-[color:var(--brand-ink)]"
                  >
                    <span className="w-5 shrink-0 text-right text-[13px] font-semibold text-[color:var(--text-3)] num">
                      {places.get(p.id) ?? "–"}
                    </span>
                    <PlayerAvatar url={p.avatarUrl} initials={initialsOf(p)} size={34} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className="text-[14px] font-bold leading-tight">{fullName(p)}</span>
                        <Badges list={awards.get(p.id)} size={18} />
                      </span>
                      {(p.team || !p.qualified) && (
                        <span className="whitespace-nowrap text-[12px] leading-tight text-[color:var(--text-3)] num">
                          {p.team}
                          {p.team && !p.qualified && " · "}
                          {!p.qualified && (
                            <span className="font-semibold text-[color:var(--brand-ink)]">
                              {toGo(p, minGames)}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </Link>
                </td>
                {cols.map((c) => (
                  <td
                    key={c.key}
                    className={`whitespace-nowrap px-3 text-right text-[14px] last:pr-5 num ${pinned(c)} ${cell} ${
                      c.key === sort.key
                        ? "font-extrabold text-[color:var(--text)]"
                        : "font-medium text-[color:var(--text-2)]"
                    }`}
                  >
                    {display(c, p)}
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
