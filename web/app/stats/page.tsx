import Link from "next/link";
import { eq } from "drizzle-orm";
import { ChevronDown } from "lucide-react";
import { TopBar } from "@/components/bdl/top-bar";
import { ContextHeader } from "@/components/bdl/context-header/context-header";
import { PageFrame } from "@/components/bdl/page-frame";
import { MobileBottomBar } from "@/components/bdl/mobile-bottom-bar";
import { readSession } from "@/lib/auth/session";
import { getViewCaps } from "@/lib/auth/view";
import {
  getMyMemberLeagueIds,
  getMyCommissionerLeagueIds,
} from "@/lib/auth/perms";
import { db, leagues } from "@/lib/db";
import { getActiveLeagueId } from "@/lib/cookies/active-league";
import { getLeaguePlayerStats, QUALIFY_PERCENT } from "@/lib/queries/player-stats";
import { currentSeason, pickSeason, seasonOptions } from "@/lib/season";
import { AwardKey } from "@/components/bdl/awards";
import { StatsExplorer } from "./stats-explorer";

const EXAMPLE_LEAGUE_NAME = "CPA League";

async function getExampleLeagueId(): Promise<string | null> {
  const [row] = await db
    .select({ id: leagues.id })
    .from(leagues)
    .where(eq(leagues.name, EXAMPLE_LEAGUE_NAME))
    .limit(1);
  return row?.id ?? null;
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Player Stats · BDL" };

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ league?: string; year?: string }>;
}) {
  const sp = await searchParams;
  const session = await readSession();
  const meId = session?.playerId ?? null;
  const caps = await getViewCaps(session);

  let scopeLeagueIds: string[] | null = null;
  if (caps.view !== "admin") {
    const [memberIds, commishIds] = await Promise.all([
      getMyMemberLeagueIds(session),
      getMyCommissionerLeagueIds(session),
    ]);
    scopeLeagueIds = Array.from(new Set([...memberIds, ...commishIds]));
    if (scopeLeagueIds.length === 0) {
      const exampleId = await getExampleLeagueId();
      if (exampleId) scopeLeagueIds = [exampleId];
    }
  }

  // Stats are always scoped to a single league (no "All leagues" view).
  // Default to the explicit param → active-league cookie → first in scope.
  const activeLeagueId = await getActiveLeagueId();
  const year = pickSeason(sp.year);
  const data = await getLeaguePlayerStats({
    leagueId: sp.league || activeLeagueId || scopeLeagueIds?.[0] || null,
    year,
    scopeLeagueIds,
  });

  const leagueName = data.leagueOptions.find((l) => l.id === data.leagueId)?.name;

  return (
    <>
      <TopBar active="/stats" />
      <PageFrame>
        <ContextHeader />

        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="m-0 text-[clamp(26px,4vw,34px)] font-extrabold leading-none tracking-[-0.03em]">
              Player Stats
            </h1>
            <p className="m-0 text-[13px] text-[color:var(--text-2)] num">
              {leagueName ? `${leagueName} · ` : ""}
              {data.players.length} player{data.players.length === 1 ? "" : "s"} ·{" "}
              {data.totalGames} game{data.totalGames === 1 ? "" : "s"} tracked
            </p>
          </div>
          <Filters
            leagueId={data.leagueId}
            year={year}
            leagues={data.leagueOptions}
            years={seasonOptions(data.yearOptions)}
          />
        </header>

        {data.players.length === 0 ? (
          <div className="rounded-[16px] bg-[color:var(--surface)] px-6 py-14 text-center text-[14px] text-[color:var(--text-2)]">
            {year === currentSeason() ? (
              `The ${year} season starts fresh. Player stats appear here once a game's box score is entered.`
            ) : (
              <>No box scores recorded{year === "all" ? " yet" : ` for ${year}`}.</>
            )}
          </div>
        ) : (
          <>
            <StatsExplorer
              key={`${data.leagueId}:${year}`}
              players={data.players}
              meId={meId}
              minGames={data.minGamesToQualify}
              totalGames={data.totalGames}
            />
            <RatingExplainer
              minGames={data.minGamesToQualify}
              totalGames={data.totalGames}
            />
          </>
        )}
      </PageFrame>
      <MobileBottomBar active="home" />
    </>
  );
}

/** Season picker, plus a league picker when there's a choice of league. */
function Filters({
  leagueId,
  year,
  leagues,
  years,
}: {
  leagueId: string | null;
  year: string;
  leagues: { id: string; name: string }[];
  years: string[];
}) {
  const linkFor = (lid: string | null, y: string) => {
    const params = new URLSearchParams();
    if (lid) params.set("league", lid);
    if (y !== currentSeason()) params.set("year", y);
    const qs = params.toString();
    return qs ? `/stats?${qs}` : "/stats";
  };

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      {leagues.length > 1 && (
        <FilterGroup
          label="League"
          items={leagues.map((l) => ({
            key: l.id,
            label: l.name,
            // Years differ by league, so switching league resets the season.
            href: linkFor(l.id, currentSeason()),
            active: l.id === leagueId,
          }))}
        />
      )}
      <FilterGroup
        label="Season"
        items={[...years, "all"].map((y) => ({
          key: y,
          label: y === "all" ? "All time" : y,
          href: linkFor(leagueId, y),
          active: y === year,
        }))}
      />
    </div>
  );
}

function FilterGroup({
  label,
  items,
}: {
  label: string;
  items: { key: string; label: string; href: string; active: boolean }[];
}) {
  return (
    <nav
      aria-label={label}
      className="flex max-w-full gap-1 overflow-x-auto rounded-[12px] bg-[color:var(--surface)] p-1 [scrollbar-width:none]"
    >
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          scroll={false}
          aria-current={i.active ? "true" : undefined}
          className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[8px] px-3 text-[13px] font-semibold transition-colors ${
            i.active
              ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-ink)]"
              : "text-[color:var(--text-2)] hover:text-[color:var(--text)]"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

function Factor({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[13px] font-bold">{term}</dt>
      <dd className="m-0 text-[13px] leading-relaxed text-[color:var(--text-2)]">
        {children}
      </dd>
    </div>
  );
}

function RatingExplainer({
  minGames,
  totalGames,
}: {
  minGames: number;
  totalGames: number;
}) {
  return (
    <details className="group rounded-[16px] bg-[color:var(--surface)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-[14px] font-bold [&::-webkit-details-marker]:hidden">
        How BDL ratings and badges work
        <ChevronDown
          size={18}
          aria-hidden
          className="shrink-0 text-[color:var(--text-3)] transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-5 px-5 pb-5">
        <p className="m-0 max-w-[70ch] text-[13px] leading-relaxed text-[color:var(--text-2)]">
          The BDL Power Score blends production, efficiency, winning and sample
          size into one rating for the league and season you&apos;re viewing.
          About <strong>50</strong> is average, <strong>75</strong> is strong,
          and <strong>90 and up</strong> is elite. It has no upper limit and
          never goes below zero.
        </p>
        <dl className="m-0 grid gap-4 sm:grid-cols-2">
          <Factor term="Production">
            Per-game value: PTS + 1.5 × (REB + AST) + 2.5 × (STL + BLK) − TOV.
          </Factor>
          <Factor term="Efficiency">
            Scaled by True Shooting %, which is points per shot counting free
            throws, so the same line rewards the better shooter.
          </Factor>
          <Factor term="Winning">
            A small boost for players whose teams win more of their games.
          </Factor>
          <Factor term="Sample size">
            Early results count for less until a player has more games, so one
            big night doesn&apos;t dominate.
          </Factor>
          <Factor term="Qualifying">
            Players are ranked once they have a stat line in at least {QUALIFY_PERCENT}% of
            the league&apos;s games. Right now that&apos;s {minGames} of{" "}
            {totalGames}.
          </Factor>
        </dl>
        <AwardKey />
      </div>
    </details>
  );
}
