import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth/session";
import {
  isAdminLike,
  getMyCommissionerLeagueIds,
  getMyMemberLeagueIds,
} from "@/lib/auth/perms";
import { getViewCaps } from "@/lib/auth/view";
import { TopBar } from "@/components/bdl/top-bar";
import { ContextHeader } from "@/components/bdl/context-header/context-header";
import { CommissionerStrip } from "@/components/bdl/commissioner-strip";
import { MembersStrip } from "@/components/bdl/members-strip";
import { PageFrame } from "@/components/bdl/page-frame";
import { FilterGroup } from "@/components/bdl/filter-group";
import { TeamBadge } from "@/components/bdl/team-badge";
import { MobileBottomBar } from "@/components/bdl/mobile-bottom-bar";
import { NextGameCard } from "@/components/bdl/next-game-card";
import { GamesListClient } from "./games-list-client";
import {
  getGamesList,
  getGameRosterLite,
  getMatchupOdds,
  getPlayerWinPctsForLeague,
} from "@/lib/queries/games";
import { getLeaguesWithStats } from "@/lib/queries/leagues";
import { todayLocal } from "@/lib/format";
import { currentSeason, seasonOf, seasonOptions } from "@/lib/season";
import type { GameListRow } from "@/lib/queries/games";

type Status = "all" | "upcoming" | "completed" | "unscored";
const STATUSES: Status[] = ["all", "upcoming", "completed", "unscored"];

const isCompleted = (g: GameListRow) =>
  (g.scoreA !== null && g.scoreB !== null) || g.winTeam !== null;

export const dynamic = "force-dynamic";
export const metadata = { title: "Games · BDL" };

export default async function GamesPage({
  searchParams,
}: {
  searchParams: Promise<{
    league?: string;
    status?: string;
    year?: string;
  }>;
}) {
  const session = await readSession();
  const caps = await getViewCaps(session);
  const isAdmin = isAdminLike(session);
  // Lens-driven scoping:
  //   - admin lens (real admin) → all leagues
  //   - commissioner lens → leagues they commission
  //   - player lens → leagues they're a member of
  //   - guest (no session) → all leagues, read-only
  const useAdminScope =
    !session || (caps.view === "admin" && isAdmin);
  const scopedLeagueIds = useAdminScope
    ? null
    : caps.view === "commissioner"
      ? await getMyCommissionerLeagueIds(session!)
      : await getMyMemberLeagueIds(session!);
  // A signed-in player with no league memberships still has a home,
  // so kick them there. Guests + admins fall through.
  if (
    session &&
    !useAdminScope &&
    (!scopedLeagueIds || scopedLeagueIds.length === 0)
  ) {
    redirect("/");
  }

  const sp = await searchParams;
  const filter = {
    leagueId: sp.league || null,
    status: STATUSES.find((v) => v === sp.status) ?? "all",
    year: sp.year || null,
  };

  const [rowsAll, allLeaguesAll] = await Promise.all([
    getGamesList({ leagueId: filter.leagueId }),
    getLeaguesWithStats(useAdminScope ? undefined : { scopeIds: scopedLeagueIds! }),
  ]);

  const rows = useAdminScope
    ? rowsAll
    : rowsAll.filter((g) => g.leagueId && scopedLeagueIds!.includes(g.leagueId));
  const allLeagues = allLeaguesAll;

  const today = todayLocal();
  // Past its date with no result entered: not upcoming, not completed.
  const isUnscored = (g: GameListRow) =>
    !isCompleted(g) && !!g.gameDate && g.gameDate < today;
  const isUpcoming = (g: GameListRow) => !isCompleted(g) && !isUnscored(g);

  // The soonest upcoming game gets a hero card above the list. It stays in
  // the list too. Skipped when the filter only shows past games.
  const heroGame =
    filter.status === "completed" || filter.status === "unscored"
      ? null
      : rows
          .filter((g) => isUpcoming(g) && !!g.gameDate)
          .sort((a, b) =>
            (a.gameDate ?? "").localeCompare(b.gameDate ?? "") ||
            (a.gameTime ?? "").localeCompare(b.gameTime ?? ""),
          )[0] ?? null;

  // Default to the current season; the URL can pick another.
  const availableYears = seasonOptions(
    rows.map((g) => g.gameDate?.slice(0, 4)).filter(Boolean) as string[],
  );
  const activeYear = filter.year || currentSeason();
  // Games without a date belong to no year, so they show under every one.
  const yearRows = rows.filter((g) => !g.gameDate || g.gameDate.startsWith(activeYear));
  const byStatus: Record<Status, GameListRow[]> = {
    all: yearRows,
    upcoming: yearRows.filter(isUpcoming),
    completed: yearRows.filter(isCompleted),
    unscored: yearRows.filter(isUnscored),
  };
  const listRows = byStatus[filter.status];

  // Roster for the next-up hero, if attendance is set. Empty arrays
  // render no roster block — the hero falls back to just the matchup.
  const heroRoster = heroGame
    ? await getGameRosterLite(heroGame.id)
    : { A: [], B: [] };

  // Which side (if any) the signed-in player is rostered on — drives the
  // "You're in" status in the hero module.
  const myPlayerId = session?.playerId ?? null;
  const heroMySide: "A" | "B" | null = myPlayerId
    ? heroRoster.A.some((p) => p.id === myPlayerId)
      ? "A"
      : heroRoster.B.some((p) => p.id === myPlayerId)
        ? "B"
        : null
    : null;

  // Blended matchup odds for the hero game (last-8 team trend +
  // average roster win %). Same algorithm as /games/[id].
  const heroProb =
    heroGame && heroGame.leagueId
      ? await getMatchupOdds(
          heroGame.leagueId,
          heroRoster.A.map((p) => p.id),
          heroRoster.B.map((p) => p.id),
          { format: heroGame.format, season: seasonOf(heroGame.gameDate) },
        )
      : null;

  // Per-player win % for the hero rosters (sorting + pills).
  const heroWinPcts =
    heroGame && heroGame.leagueId
      ? Object.fromEntries(
          [
            ...(await getPlayerWinPctsForLeague(
              heroGame.leagueId,
              [...heroRoster.A, ...heroRoster.B].map((p) => p.id),
              seasonOf(heroGame.gameDate),
            )),
          ].map(([id, v]) => [id, { pct: v.pct }]),
        )
      : undefined;

  // Team-vs-team season stats hero. Only meaningful when the listing
  // is scoped to a single league (otherwise White / Dark may differ
  // per-league and the lumped count is misleading).
  type TeamStats = {
    name: string;
    wins: number;
    losses: number;
    pct: number | null;
    streakType: "W" | "L" | null;
    streakCount: number;
    bestWinStreak: number;
    avgWinMargin: number | null;
  };
  let teamStats: { a: TeamStats; b: TeamStats; totalCompleted: number } | null = null;
  const distinctLeagues = new Set(yearRows.map((r) => r.leagueId).filter(Boolean));
  if (distinctLeagues.size === 1) {
    const completed = yearRows
      .filter(isCompleted)
      .sort((a, b) => (a.gameDate ?? "").localeCompare(b.gameDate ?? ""));
    // Per-side accumulators for record, streaks (current + best), and
    // average point margins. Margin uses scoreA/scoreB when present;
    // games scored only via winTeam contribute to the record but not
    // the differential.
    const sideStats = (forSide: "A" | "B") => {
      let wins = 0;
      let losses = 0;
      let curType: "W" | "L" | null = null;
      let curCount = 0;
      let bestWin = 0;
      let winMarginSum = 0;
      let winMarginN = 0;
      for (const g of completed) {
        const w =
          g.winTeam ??
          (g.scoreA !== null && g.scoreB !== null
            ? g.scoreA > g.scoreB ? "A" : g.scoreB > g.scoreA ? "B" : "Tie"
            : null);
        if (!w || w === "Tie") continue;
        const won = w === forSide;
        if (won) wins++; else losses++;
        if (curType === (won ? "W" : "L")) {
          curCount++;
        } else {
          curType = won ? "W" : "L";
          curCount = 1;
        }
        if (won) bestWin = Math.max(bestWin, curCount);
        if (g.scoreA !== null && g.scoreB !== null) {
          const myScore = forSide === "A" ? g.scoreA : g.scoreB;
          const oppScore = forSide === "A" ? g.scoreB : g.scoreA;
          const margin = Math.abs(myScore - oppScore);
          if (won) { winMarginSum += margin; winMarginN++; }
        }
      }
      return {
        wins,
        losses,
        streakType: curType,
        streakCount: curCount,
        bestWinStreak: bestWin,
        avgWinMargin: winMarginN > 0 ? winMarginSum / winMarginN : null,
      };
    };
    const a = sideStats("A");
    const b = sideStats("B");
    const sample = completed[0] ?? yearRows[0];
    const aName = sample?.teamAName ?? "White";
    const bName = sample?.teamBName ?? "Dark";
    teamStats = {
      totalCompleted: completed.length,
      a: {
        name: aName,
        pct: a.wins + a.losses > 0 ? (a.wins / (a.wins + a.losses)) * 100 : null,
        ...a,
      },
      b: {
        name: bName,
        pct: b.wins + b.losses > 0 ? (b.wins / (b.wins + b.losses)) * 100 : null,
        ...b,
      },
    };
  }

  return (
    <>
      <TopBar active="/games" />
      <PageFrame>
        <ContextHeader />
        {renderListing()}
        {caps.canManage && (
          <>
            <CommissionerStrip leagueId={filter.leagueId ?? undefined} />
            <MembersStrip leagueId={filter.leagueId ?? undefined} />
          </>
        )}
      </PageFrame>
      <MobileBottomBar active="home" />
    </>
  );

  function renderListing() {
    return (
      <>
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="m-0 text-[clamp(26px,4vw,34px)] font-extrabold leading-none tracking-[-0.03em]">
              Games
            </h1>
            <p className="m-0 text-[13px] text-[color:var(--text-2)] num">
              {distinctLeagues.size === 1 && yearRows[0]?.leagueName
                ? `${yearRows[0].leagueName} · `
                : ""}
              {byStatus.completed.length} played
              {byStatus.upcoming.length > 0 && ` · ${byStatus.upcoming.length} upcoming`}
              {` in ${activeYear}`}
            </p>
          </div>
          <Filters
            status={filter.status}
            leagueId={filter.leagueId}
            leagues={allLeagues}
            years={availableYears}
            activeYear={activeYear}
            unscored={caps.canManage ? byStatus.unscored.length : 0}
          />
        </header>

        {heroGame && (
          <NextGameCard
            href={`/games/${heroGame.id}`}
            label="Next up"
            date={heroGame.gameDate}
            time={heroGame.gameTime}
            venue={heroGame.venue}
            leagueName={heroGame.leagueName}
            teamAName={heroGame.teamAName}
            teamBName={heroGame.teamBName}
            mySide={heroMySide}
            showStatus={heroMySide !== null}
            canEdit={caps.canManage}
            probA={heroProb?.probA ?? null}
            probB={heroProb?.probB ?? null}
            predictedScore={heroProb?.predictedScore ?? null}
            rosterA={heroRoster.A}
            rosterB={heroRoster.B}
            winPcts={heroWinPcts}
            meId={session?.playerId ?? null}
          />
        )}

        {teamStats && teamStats.totalCompleted > 0 && (
          <SeriesCard a={teamStats.a} b={teamStats.b} year={activeYear} />
        )}

        <GamesListClient
          key={`${filter.leagueId}:${activeYear}:${filter.status}`}
          rows={listRows}
          today={today}
          showLeague={distinctLeagues.size > 1}
          empty={
            yearRows.length === 0 && activeYear === currentSeason()
              ? `No ${activeYear} games yet.`
              : "No games to show here."
          }
        />
      </>
    );
  }
}

function Filters({
  status,
  leagueId,
  leagues,
  years,
  activeYear,
  unscored,
}: {
  status: Status;
  leagueId: string | null;
  leagues: { id: string; name: string }[];
  years: string[];
  activeYear: string;
  /** Past games missing a score. Zero hides that filter. */
  unscored: number;
}) {
  const linkFor = (next: { status?: Status; lid?: string | null; year?: string | null }) => {
    const { status: st, lid, year } = { status, lid: leagueId, year: activeYear, ...next };
    const params = new URLSearchParams();
    if (st !== "all") params.set("status", st);
    if (lid) params.set("league", lid);
    if (year) params.set("year", year);
    const qs = params.toString();
    return qs ? `/games?${qs}` : "/games";
  };
  const statusItem = (key: Status, label: string, count?: number) => ({
    key,
    label,
    count,
    href: linkFor({ status: key }),
    active: status === key,
  });
  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      {leagues.length > 1 && (
        <FilterGroup
          label="League"
          // Years differ by league, so switching league resets the year.
          items={[{ id: null, name: "All leagues" }, ...leagues].map((l) => ({
            key: l.id ?? "all",
            label: l.name,
            href: linkFor({ lid: l.id, year: null }),
            active: l.id === leagueId,
          }))}
        />
      )}
      {years.length > 1 && (
        <FilterGroup
          label="Year"
          items={years.map((y) => ({
            key: y,
            label: y,
            href: linkFor({ year: y }),
            active: y === activeYear,
          }))}
        />
      )}
      <FilterGroup
        label="Status"
        items={[
          statusItem("all", "All"),
          statusItem("upcoming", "Upcoming"),
          statusItem("completed", "Completed"),
          ...(unscored > 0 || status === "unscored"
            ? [statusItem("unscored", "Needs score", unscored)]
            : []),
        ]}
      />
    </div>
  );
}

type SeriesSide = {
  name: string;
  wins: number;
  streakType: "W" | "L" | null;
  streakCount: number;
  bestWinStreak: number;
  avgWinMargin: number | null;
};

/** The two sides' head-to-head record. One card, because each side's
 *  losses and losing margin are just the other side's wins. */
function SeriesCard({ a, b, year }: { a: SeriesSide; b: SeriesSide; year: string | null }) {
  const decided = a.wins + b.wins;
  if (decided === 0) return null;
  const pctA = (a.wins / decided) * 100;
  const hot = a.streakType === "W" ? a : b.streakType === "W" ? b : null;
  const margin = (m: number | null) => (m === null ? "—" : m.toFixed(1));
  return (
    <section
      aria-label={`${a.name} vs ${b.name} record`}
      className="flex flex-col gap-4 rounded-[16px] bg-[color:var(--surface)] p-5 max-sm:p-4"
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <SeriesTeam side={a} team="white" pct={pctA} />
        <span className="text-center text-[13px] font-medium text-[color:var(--text-3)]">
          {year ? `${year} series` : "Series"}
        </span>
        <SeriesTeam side={b} team="dark" pct={100 - pctA} />
      </div>
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        <div style={{ width: `${pctA}%` }} className="bg-[color:var(--brand)]" />
        <div className="flex-1 bg-[color:var(--text-4)]" />
      </div>
      <dl className="m-0 grid grid-cols-3 gap-4 max-sm:grid-cols-1 max-sm:gap-2">
        <Fact term="Current streak">
          {hot ? `${hot.name}, ${hot.streakCount} win${hot.streakCount === 1 ? "" : "s"}` : "—"}
        </Fact>
        <Fact term="Longest win streak">
          {a.name} {a.bestWinStreak} · {b.name} {b.bestWinStreak}
        </Fact>
        <Fact term="Average winning margin">
          {a.name} {margin(a.avgWinMargin)} · {b.name} {margin(b.avgWinMargin)}
        </Fact>
      </dl>
    </section>
  );
}

function SeriesTeam({
  side,
  team,
  pct,
}: {
  side: SeriesSide;
  team: "white" | "dark";
  pct: number;
}) {
  return (
    <div className={`flex min-w-0 items-center gap-3 ${team === "dark" ? "flex-row-reverse text-right" : ""}`}>
      {/* The badge letters are W and D, so only show it for those names. */}
      {side.name.toLowerCase() === team && (
        <TeamBadge team={team} size={40} className="shrink-0 max-sm:hidden" />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-[14px] font-semibold text-[color:var(--text-2)]">
          {side.name}
        </span>
        <span className="text-[30px] font-extrabold leading-none tracking-[-0.03em] num">
          {side.wins}
        </span>
        <span className="text-[12px] text-[color:var(--text-3)] num">{pct.toFixed(1)}% of games</span>
      </div>
    </div>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 max-sm:flex-row max-sm:justify-between max-sm:gap-3">
      <dt className="text-[12px] text-[color:var(--text-3)]">{term}</dt>
      <dd className="m-0 text-[13px] font-semibold num">{children}</dd>
    </div>
  );
}
