import type { StatLine } from "@/lib/queries/player-stats";

/**
 * Season awards shared by the Stats page and player profiles. Kept free of
 * "use client" so server pages can compute awards too.
 */
export const AWARDS = {
  crown: { src: "/awards/crown.svg", label: "BDL No. 1" },
  power: { src: "/awards/power.svg", label: "BDL Power (70+)" },
  "triple-double": { src: "/awards/triple-double.svg", label: "Averages a triple-double" },
  scoring: { src: "/awards/scoring.svg", label: "Scoring leader" },
  rebound: { src: "/awards/rebound.svg", label: "Rebounding leader" },
  assist: { src: "/awards/assist.svg", label: "Assists leader" },
  steals: { src: "/awards/steals.svg", label: "Steals leader" },
  sharpshooter: { src: "/awards/sharpshooter.svg", label: "3PT% leader" },
} as const;
export type Award = keyof typeof AWARDS;

export function AwardBadge({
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

/** Awards that go to whoever leads the league in one stat. */
const LEADER_AWARDS: { award: Award; value: (p: StatLine) => number | null }[] = [
  { award: "scoring", value: (p) => p.ppg },
  { award: "rebound", value: (p) => p.rpg },
  { award: "assist", value: (p) => p.apg },
  { award: "steals", value: (p) => p.spg },
  { award: "sharpshooter", value: (p) => p.tpPct },
];

/** Player id → awards, in display order. Pass only ranked players. */
export function computeAwards(ranked: StatLine[]): Map<string, Award[]> {
  const out = new Map<string, Award[]>();
  const add = (id: string, a: Award) => out.set(id, [...(out.get(id) ?? []), a]);
  const leadersOf = (value: (p: StatLine) => number | null) => {
    const top = Math.max(0, ...ranked.map((p) => value(p) ?? 0));
    return top > 0
      ? ranked.filter((p) => Math.abs((value(p) ?? 0) - top) < 1e-9)
      : [];
  };
  const crowned = new Set(leadersOf((p) => p.power).map((p) => p.id));
  for (const p of ranked) {
    if (crowned.has(p.id)) add(p.id, "crown");
    else if (p.power >= 70) add(p.id, "power");
  }
  for (const { award, value } of LEADER_AWARDS) {
    for (const p of leadersOf(value)) add(p.id, award);
  }
  for (const p of ranked) {
    if (p.ppg >= 10 && p.rpg >= 10 && p.apg >= 10) add(p.id, "triple-double");
  }
  return out;
}
