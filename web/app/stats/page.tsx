import Link from "next/link";
import { eq } from "drizzle-orm";
import { TopBar } from "@/components/bdl/top-bar";
import { ContextHeader } from "@/components/bdl/context-header/context-header";
import { PageFrame, SectionHead } from "@/components/bdl/page-frame";
import { MobileBottomBar } from "@/components/bdl/mobile-bottom-bar";
import { readSession } from "@/lib/auth/session";
import { getViewCaps } from "@/lib/auth/view";
import {
  getMyMemberLeagueIds,
  getMyCommissionerLeagueIds,
} from "@/lib/auth/perms";
import { db, leagues } from "@/lib/db";
import { getActiveLeagueId } from "@/lib/cookies/active-league";
import {
  getLeaguePlayerStats,
  type StatLine,
} from "@/lib/queries/player-stats";
import { StatsTable, AwardKey } from "./stats-table";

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
  const selectedLeagueId =
    sp.league || activeLeagueId || scopeLeagueIds?.[0] || null;

  const data = await getLeaguePlayerStats({
    leagueId: selectedLeagueId,
    year: sp.year || null,
    scopeLeagueIds,
  });
  // If nothing resolved yet (e.g. admin without an active league), fall back
  // to the first available league so a real league is always selected.
  const effectiveLeagueId = selectedLeagueId || data.leagueOptions[0]?.id || null;

  const qualified = data.players.filter((p) => p.qualified);
  const holding = data.players.filter((p) => !p.qualified);

  return (
    <>
      <TopBar active="/stats" />
      <PageFrame>
        <ContextHeader />
        <SectionHead
          title="Player Stats"
          count={
            <span>
              {data.players.length} player{data.players.length === 1 ? "" : "s"} ·{" "}
              {data.totalGames} game{data.totalGames === 1 ? "" : "s"} with stats
            </span>
          }
        />

        <FilterBar
          leagueId={effectiveLeagueId}
          year={sp.year || "all"}
          leagues={data.leagueOptions}
          years={data.yearOptions}
        />

        {data.players.length === 0 ? (
          <div className="rounded-[16px] bg-[color:var(--surface)] p-12 text-center text-[color:var(--text-3)] text-[14px] shadow-[inset_0_0_0_1px_var(--hairline-2)]">
            No box-score stats recorded yet. Enter a game&apos;s box score to see
            player stats here.
          </div>
        ) : (
          <>
            <AwardKey />
            {qualified.length > 0 ? (
              <StatsTable rows={qualified} meId={meId} />
            ) : (
              <div className="rounded-[16px] bg-[color:var(--surface)] p-8 text-center text-[13px] text-[color:var(--text-3)] shadow-[inset_0_0_0_1px_var(--hairline-2)]">
                No players have qualified for a BDL rating yet — everyone is in
                the Holding Tank below until they reach {data.minGamesToQualify}{" "}
                game{data.minGamesToQualify === 1 ? "" : "s"}.
              </div>
            )}
            {holding.length > 0 && (
              <HoldingTank
                rows={holding}
                meId={meId}
                minGames={data.minGamesToQualify}
                totalGames={data.totalGames}
              />
            )}
            <PowerExplainer />
          </>
        )}
      </PageFrame>
      <MobileBottomBar active="home" />
    </>
  );
}

function HoldingTank({
  rows,
  meId,
  minGames,
  totalGames,
}: {
  rows: StatLine[];
  meId: string | null;
  minGames: number;
  totalGames: number;
}) {
  return (
    <section className="flex flex-col gap-3">
      <SectionHead
        title="Holding Tank"
        count={
          <span>
            {rows.length} not yet qualified
          </span>
        }
      />
      <p className="text-[13px] leading-relaxed text-[color:var(--text-2)]">
        Players earn a BDL rating and enter the ranking once they&apos;ve played
        at least 40% of the league&apos;s games with a recorded stat line —{" "}
        <strong>
          {minGames} of {totalGames} game{totalGames === 1 ? "" : "s"}
        </strong>
        . These players aren&apos;t there yet, so they&apos;re held out of the
        ranking for now.
      </p>
      <StatsTable rows={rows} meId={meId} variant="holding" minGames={minGames} />
    </section>
  );
}

function Factor({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-0.5">
      <span className="text-[12.5px] font-bold text-[color:var(--text)]">{term}</span>
      <span className="text-[12.5px] leading-snug text-[color:var(--text-3)]">
        {children}
      </span>
    </li>
  );
}

function PowerExplainer() {
  return (
    <section className="flex flex-col gap-4 rounded-[16px] bg-[color:var(--surface)] p-5 shadow-[inset_0_0_0_1px_var(--hairline-2)]">
      <div className="flex flex-col gap-1">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[color:var(--text-3)]">
          How the BDL Power Score works
        </h2>
        <p className="text-[13px] leading-relaxed text-[color:var(--text-2)]">
          BDL is a single rating that blends four things, then scales the result
          so an average player in the league and time frame you&apos;re viewing
          lands around <strong>50</strong>.
        </p>
      </div>

      <ul className="grid gap-3.5 sm:grid-cols-2">
        <Factor term="Production">
          Per-game box-score value: PTS + 1.5×(REB + AST) + 2.5×(STL + BLK) − TOV.
        </Factor>
        <Factor term="Efficiency">
          Scaled by True Shooting % — points per shot, counting free throws — so
          the same line rewards the better shooter.
        </Factor>
        <Factor term="Winning">
          A small boost for players whose teams win more of their games.
        </Factor>
        <Factor term="Sample">
          Early lines are pulled toward average until a player has more games, so
          a single big night doesn&apos;t dominate.
        </Factor>
      </ul>

      <p className="text-[12.5px] leading-relaxed text-[color:var(--text-3)]">
        The blended score is anchored to whatever league and year you&apos;re
        viewing: <strong className="text-[color:var(--text-2)]">~50</strong> is
        average, <strong className="text-[color:var(--text-2)]">~75</strong> is
        strong, and{" "}
        <strong className="text-[color:var(--text-2)]">90–100+</strong> is elite.
        It&apos;s never capped and never negative. The small “Nth&nbsp;pct” under
        each rating is where that player ranks within the current filter.
      </p>
    </section>
  );
}

function FilterBar({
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
    if (y && y !== "all") params.set("year", y);
    const qs = params.toString();
    return qs ? `/stats?${qs}` : "/stats";
  };
  const FilterPill = ({
    href,
    active,
    children,
  }: {
    href: string;
    active: boolean;
    children: React.ReactNode;
  }) => (
    <Link
      href={href}
      className={`inline-flex items-center h-8 px-3 rounded-full text-[12px] font-semibold tracking-[0.04em] uppercase transition-colors border ${
        active
          ? "bg-[color:var(--brand)] text-white border-transparent"
          : "bg-[color:var(--surface)] border-[color:var(--hairline-2)] text-[color:var(--text-2)] hover:text-[color:var(--text)]"
      }`}
    >
      {children}
    </Link>
  );

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {leagues.map((l) => (
        <FilterPill key={l.id} href={linkFor(l.id, year)} active={leagueId === l.id}>
          {l.name}
        </FilterPill>
      ))}
      <span className="mx-1 text-[color:var(--text-4)]">·</span>
      <FilterPill href={linkFor(leagueId, "all")} active={year === "all"}>
        All time
      </FilterPill>
      {years.map((y) => (
        <FilterPill key={y} href={linkFor(leagueId, y)} active={year === y}>
          {y}
        </FilterPill>
      ))}
    </div>
  );
}
