import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { FilterGroup } from "@/components/bdl/filter-group";
import type { LeaderboardData } from "@/lib/queries/leaderboard";
import { currentSeason, seasonOptions } from "@/lib/season";
import { LeaderboardExplorer } from "./leaderboard-explorer";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Page body: heading, filters, rankings and the rules behind them. */
export function LeaderboardView({
  data,
  year,
  meId,
  isExample,
  signedIn,
}: {
  data: LeaderboardData;
  year: string;
  meId: string | null;
  isExample: boolean;
  signedIn: boolean;
}) {
  const { leagueId, leagueOptions, players, minGames, totalCompleted } = data;
  const leagueName =
    leagueOptions.length === 1
      ? leagueOptions[0].name
      : (leagueOptions.find((l) => l.id === leagueId)?.name ?? "All leagues");

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="m-0 text-[clamp(26px,4vw,34px)] font-extrabold leading-none tracking-[-0.03em]">
            Leaderboard
          </h1>
          <p className="m-0 text-[13px] text-[color:var(--text-2)] num">
            {leagueName} · {plural(players.length, "player")} ·{" "}
            {plural(totalCompleted, "game")}
          </p>
          {isExample && (
            <p className="m-0 text-[13px] text-[color:var(--text-2)]">
              This league is shown as an example.{" "}
              {!signedIn && (
                <>
                  <Link
                    href="/login"
                    className="font-semibold text-[color:var(--brand-ink)] hover:underline"
                  >
                    Sign in
                  </Link>{" "}
                  to see your own.
                </>
              )}
            </p>
          )}
        </div>
        <Filters
          leagueId={leagueId}
          year={year}
          leagues={leagueOptions}
          years={seasonOptions(data.yearOptions)}
        />
      </header>

      {players.length === 0 ? (
        <div className="rounded-[16px] bg-[color:var(--surface)] px-6 py-14 text-center text-[14px] text-[color:var(--text-2)]">
          {year === currentSeason() ? (
            `The ${year} season starts fresh. Players appear here once a game's final score is entered.`
          ) : (
            <>No results{year === "all" ? " yet" : ` for ${year}`}.</>
          )}
        </div>
      ) : (
        <>
          <LeaderboardExplorer
            key={`${leagueId ?? "all"}:${year}`}
            players={players}
            meId={meId}
            minGames={minGames}
            totalGames={totalCompleted}
          />
          <Rules minGames={minGames} totalGames={totalCompleted} />
        </>
      )}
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
    return qs ? `/leaderboard?${qs}` : "/leaderboard";
  };

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      {leagues.length > 1 && (
        <FilterGroup
          label="League"
          items={[{ id: null, name: "All leagues" }, ...leagues].map((l) => ({
            key: l.id ?? "all",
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

function Rule({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[13px] font-bold">{term}</dt>
      <dd className="m-0 text-[13px] leading-relaxed text-[color:var(--text-2)]">
        {children}
      </dd>
    </div>
  );
}

function Rules({ minGames, totalGames }: { minGames: number; totalGames: number }) {
  return (
    <details className="group rounded-[16px] bg-[color:var(--surface)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-[14px] font-bold [&::-webkit-details-marker]:hidden">
        How the leaderboard works
        <ChevronDown
          size={18}
          aria-hidden
          className="shrink-0 text-[color:var(--text-3)] transition-transform group-open:rotate-180"
        />
      </summary>
      <dl className="m-0 grid gap-4 px-5 pb-5 sm:grid-cols-2">
        <Rule term="Win %">
          Players are ranked once they have played 40% of the games. Right now
          that&apos;s {minGames} of {totalGames}. The other columns include
          everyone.
        </Rule>
        <Rule term="Played %">
          The share of completed games a player has been in. A tie counts as a
          game played, but not as a win or a loss.
        </Rule>
        <Rule term="Game winners">
          Credited with the winning play in a game decided by 10 points or
          fewer.
        </Rule>
        <Rule term="Heroes">
          A game winner in a game decided by 3 points or fewer. Each one also
          counts as a game winner.
        </Rule>
      </dl>
    </details>
  );
}
