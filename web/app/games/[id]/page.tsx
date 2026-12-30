import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Send } from "lucide-react";
import { readSession } from "@/lib/auth/session";
import { canManageGame, canViewGame } from "@/lib/auth/perms";
import { getViewCaps } from "@/lib/auth/view";
import { TopBar } from "@/components/bdl/top-bar";
import { ContextHeader } from "@/components/bdl/context-header/context-header";
import { PageFrame } from "@/components/bdl/page-frame";
import { MobileBottomBar } from "@/components/bdl/mobile-bottom-bar";
import { TeamBadge } from "@/components/bdl/team-badge";
import { Pill } from "@/components/bdl/pill";
import { HeroTag, isHeroGame } from "@/components/bdl/hero-tag";
import { ProbabilityBar } from "@/components/bdl/probability-bar";
import { PctPill } from "@/components/bdl/pct-pill";
import { NextGameCard } from "@/components/bdl/next-game-card";
import { formatLabel } from "@/lib/format";
import {
  getGameDetail,
  getGameStats,
  getPlayerWinPctsForLeague,
  getMatchupOdds,
  getPreviousGameSummary,
} from "@/lib/queries/games";
import {
  GameScore,
  GameMetaEditor,
  RosterRow,
  RosterBuilder,
  DangerZone,
} from "./game-detail-client";
import { BoxScoreEditor } from "./box-score-editor";
import { BoxScore } from "./box-score";
import { seasonOf } from "@/lib/season";

export const dynamic = "force-dynamic";

const fmtDate = (d: string | null) => {
  if (!d) return "—";
  const dt = new Date(d + "T00:00:00");
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getDay()]} · ${
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][dt.getMonth()]
  } ${dt.getDate()}, ${dt.getFullYear()}`;
};
const fmtTime = (t: string | null) => {
  if (!t) return "";
  const [h, m] = t.split(":");
  const hr = Number(h);
  return `${hr % 12 || 12}:${m} ${hr >= 12 ? "PM" : "AM"}`;
};

export default async function GameDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await readSession();
  const { id } = await params;
  // Signed-in users still go through the league-membership gate so a
  // private league's games stay scoped to its members. Guests get a
  // read-only view of everything (same surface as /discover).
  if (session) {
    const canView = await canViewGame(session, id);
    if (!canView) redirect("/games");
  }
  // Gate editing on BOTH the underlying perm AND the active view —
  // an admin in "player" lens shouldn't see Edit / Add controls,
  // since the action gate (requireManageView) would reject anyway.
  const caps = await getViewCaps(session);
  const canEdit =
    !!session &&
    caps.canManage &&
    (await canManageGame(session, id));
  // Invite Manager is admin-only (commissioners no longer see it).
  const canManageInvites = canEdit && caps.view === "admin";

  const detail = await getGameDetail(id);
  if (!detail) notFound();

  // For the "load previous game's teams" shortcut on the roster editor.
  const previousGame = canEdit ? await getPreviousGameSummary(id) : null;

  // Box score: saved stat lines (read-only for everyone, editable for
  // managers) keyed by player, plus the rostered players for the editor.
  const statRows = await getGameStats(id);
  const statByPlayer = Object.fromEntries(statRows.map((r) => [r.playerId, r]));
  const statPlayers = [
    ...detail.rosterA.map((p) => ({ ...p, side: "A" as const })),
    ...detail.rosterB.map((p) => ({ ...p, side: "B" as const })),
  ];

  const { game } = detail;
  const completed =
    (game.scoreA !== null && game.scoreB !== null) || game.winTeam !== null;

  // Which side is the current viewer on (for the "You're in" hero card)?
  const myId = session?.playerId ?? null;
  const mySide: "A" | "B" | null = myId
    ? detail.rosterA.some((p) => p.id === myId)
      ? "A"
      : detail.rosterB.some((p) => p.id === myId)
        ? "B"
        : null
    : null;

  // Per-player win % within this league and season + blended matchup odds
  // for the upcoming-game probability bar. Only fetched when the game
  // has a league and (for odds) is still upcoming — saves a roundtrip
  // on completed games where the bar would be redundant with the score.
  const rosterIds = [
    ...detail.rosterA,
    ...detail.rosterB,
    ...detail.invited,
  ].map((p) => p.id);
  const rosterAIds = detail.rosterA.map((p) => p.id);
  const rosterBIds = detail.rosterB.map((p) => p.id);
  const [winPcts, matchupOdds] = await Promise.all([
    game.leagueId && rosterIds.length > 0
      ? getPlayerWinPctsForLeague(game.leagueId, rosterIds, seasonOf(game.gameDate))
      : Promise.resolve(new Map<string, { wins: number; losses: number; pct: number | null }>()),
    !completed && game.leagueId
      ? getMatchupOdds(game.leagueId, rosterAIds, rosterBIds, {
          format: game.format,
          season: seasonOf(game.gameDate),
        })
      : Promise.resolve(null),
  ]);

  const heroName = (() => {
    if (
      !isHeroGame({
        gameWinner: game.gameWinner,
        scoreA: game.scoreA,
        scoreB: game.scoreB,
      })
    ) {
      return null;
    }
    const all = [...detail.rosterA, ...detail.rosterB, ...detail.invited];
    const p = all.find((x) => x.id === game.gameWinner);
    return p ? `${p.firstName} ${p.lastName}` : null;
  })();

  return (
    <>
      <TopBar active="/games" />
      <PageFrame>
        <ContextHeader />
        <Link
          href="/games"
          className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--text-3)] hover:text-[color:var(--text)] -mb-2"
        >
          <ArrowLeft size={13} /> Games
        </Link>

        {completed ? (
        <div className="rounded-[16px] border border-[color:var(--hairline-2)] bg-[color:var(--surface)] px-6 py-5">
          <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
            <div>
              <div className="text-[10.5px] font-semibold tracking-[0.16em] uppercase text-[color:var(--text-3)]">
                {game.leagueName ??
                  (game.tournamentName
                    ? `${game.tournamentName}${game.tournamentRound ? ` · ${game.tournamentRound}` : ""}`
                    : game.gameType === "exhibition"
                      ? "Exhibition"
                      : "—")}{" "}
                · {formatLabel(game.format)}
              </div>
              <h1 className="text-[22px] font-extrabold tracking-[-0.03em] mt-0.5">
                {fmtDate(game.gameDate)}
                {game.gameTime ? ` · ${fmtTime(game.gameTime)}` : ""}
              </h1>
              {game.venue && (
                <div className="text-[13px] text-[color:var(--text-3)] mt-0.5">{game.venue}</div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {completed ? (
                game.locked ? (
                  <Pill tone="win" dot>
                    Final
                  </Pill>
                ) : (
                  <Pill tone="warn">Open</Pill>
                )
              ) : (
                <Pill tone="neutral">Upcoming</Pill>
              )}
            </div>
          </div>

          {/* Big score */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 my-6 max-sm:grid-cols-1 max-sm:gap-3">
            <div className="flex items-center gap-3 max-sm:justify-center">
              <TeamBadge team="white" size={56} />
              <div className="flex flex-col">
                <div className="font-extrabold text-[18px]">{game.teamAName ?? "White"}</div>
                <div className="text-[11px] text-[color:var(--text-3)] uppercase tracking-[0.12em] font-semibold">
                  Team A
                </div>
              </div>
            </div>
            <div className="font-[family-name:var(--mono)] font-extrabold tracking-[-0.03em] num text-center text-[clamp(40px,8vw,72px)] leading-none">
              <span className={game.winTeam === "A" ? "" : "text-[color:var(--text-3)]"}>
                {game.scoreA ?? "—"}
              </span>
              <span className="text-[color:var(--text-4)] mx-3">—</span>
              <span className={game.winTeam === "B" ? "" : "text-[color:var(--text-3)]"}>
                {game.scoreB ?? "—"}
              </span>
            </div>
            <div className="flex items-center gap-3 max-sm:justify-center justify-end">
              <div className="flex flex-col text-right max-sm:text-left max-sm:order-2">
                <div className="font-extrabold text-[18px]">{game.teamBName ?? "Dark"}</div>
                <div className="text-[11px] text-[color:var(--text-3)] uppercase tracking-[0.12em] font-semibold">
                  Team B
                </div>
              </div>
              <TeamBadge team="dark" size={56} />
            </div>
          </div>

          {heroName && (
            <div className="flex items-center justify-center -mt-1 mb-4">
              <HeroTag name={heroName} />
            </div>
          )}

          {!completed && matchupOdds && (
            <div className="mt-1 mb-4">
              <ProbabilityBar
                aLabel={game.teamAName ?? "White"}
                bLabel={game.teamBName ?? "Dark"}
                a={matchupOdds.probA}
                b={matchupOdds.probB}
              />
              <div className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-[color:var(--text-3)] mt-1.5 text-center">
                {matchupOdds.basis === "blend"
                  ? `Matchup odds · last ${matchupOdds.sample.teamGames} + roster`
                  : matchupOdds.basis === "roster"
                    ? "Matchup odds · roster only"
                    : `Matchup odds · last ${matchupOdds.sample.teamGames} games`}
              </div>
              {matchupOdds.predictedScore && (() => {
                const aScore = matchupOdds.predictedScore.a;
                const bScore = matchupOdds.predictedScore.b;
                const spread = Math.abs(aScore - bScore);
                const favorite =
                  aScore > bScore
                    ? game.teamAName ?? "White"
                    : bScore > aScore
                      ? game.teamBName ?? "Dark"
                      : null;
                return (
                  <>
                    <div className="mt-1.5 flex items-center justify-center gap-2 text-[11.5px] font-[family-name:var(--mono)] num font-semibold text-[color:var(--text-2)]">
                      <span className="text-[10.5px] tracking-[0.14em] uppercase text-[color:var(--text-3)] font-semibold">
                        Projected
                      </span>
                      <span>
                        {game.teamAName ?? "White"} {aScore}
                        <span className="mx-1.5 text-[color:var(--text-3)]">—</span>
                        {bScore} {game.teamBName ?? "Dark"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex justify-center">
                      <Pill tone="neutral">
                        Spread · {favorite ? `${favorite} −${spread}` : "Pick"}
                      </Pill>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {canEdit && <GameScore detail={detail} />}
        </div>
        ) : (
          <>
            <NextGameCard
              href={`/games/${game.id}`}
              label="Next up"
              date={game.gameDate}
              time={game.gameTime}
              venue={game.venue}
              leagueName={game.leagueName ?? game.tournamentName ?? null}
              teamAName={game.teamAName ?? "White"}
              teamBName={game.teamBName ?? "Dark"}
              mySide={mySide}
              showStatus={mySide !== null}
              probA={matchupOdds?.probA ?? null}
              probB={matchupOdds?.probB ?? null}
              predictedScore={matchupOdds?.predictedScore ?? null}
              rosterA={detail.rosterA}
              rosterB={detail.rosterB}
              winPcts={Object.fromEntries(winPcts)}
              meId={myId}
            />
            {canEdit && <GameScore detail={detail} />}
          </>
        )}

        {detail.subgames.length > 0 && (
          <SeriesBreakdown
            teamA={game.teamAName ?? "White"}
            teamB={game.teamBName ?? "Dark"}
            subgames={detail.subgames}
          />
        )}

        <BoxScore
          teamAName={game.teamAName ?? "White"}
          teamBName={game.teamBName ?? "Dark"}
          players={statPlayers}
          stats={statByPlayer}
        />

        {canEdit && <GameMetaEditor detail={detail} />}

        {canEdit ? (
          <RosterBuilder
            gameId={game.id}
            teamAName={game.teamAName ?? "White"}
            teamBName={game.teamBName ?? "Dark"}
            format={game.format}
            eligible={detail.eligible}
            eligibleA={detail.eligibleA}
            eligibleB={detail.eligibleB}
            isTeamGame={!game.leagueId && !!(game.teamAId || game.teamBId)}
            rosterA={detail.rosterA}
            rosterB={detail.rosterB}
            rosterTBD={detail.tbd}
            winPcts={Object.fromEntries(winPcts)}
            previousGame={previousGame}
          />
        ) : completed ? (
          <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
            <div className="flex flex-col gap-3">
              <TeamSectionHead
                variant="white"
                name={game.teamAName ?? "White"}
                count={detail.rosterA.length}
              />
              <RosterPanel detail={detail} side="A" canEdit={canEdit} winPcts={winPcts} />
            </div>
            <div className="flex flex-col gap-3">
              <TeamSectionHead
                variant="dark"
                name={game.teamBName ?? "Dark"}
                count={detail.rosterB.length}
              />
              <RosterPanel detail={detail} side="B" canEdit={canEdit} winPcts={winPcts} />
            </div>
          </div>
        ) : null}

        {canEdit && (
          <section className="rounded-[16px] bg-[color:var(--surface-2)] p-4">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10.5px] font-bold tracking-[0.16em] uppercase text-[color:var(--brand-ink)]">
                Edit Box Score
              </span>
            </div>
            <p className="text-[12px] text-[color:var(--text-3)] mb-3">
              Enter per-player stats for this game.
            </p>
            <BoxScoreEditor
              gameId={game.id}
              teamAName={game.teamAName ?? "White"}
              teamBName={game.teamBName ?? "Dark"}
              players={statPlayers}
              initial={statByPlayer}
            />
          </section>
        )}

        {canEdit && (
          <>
            {canManageInvites && (
              <Link
                href={`/games/${game.id}/invites`}
                className="flex items-center justify-between gap-3 rounded-[16px] bg-[color:var(--surface)] px-5 py-4 hover:bg-[color:var(--surface-2)] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-[12px] bg-[color:var(--brand-soft)] text-[color:var(--brand)]">
                    <Send size={18} />
                  </span>
                  <div className="flex flex-col leading-tight">
                    <span className="font-extrabold text-[15px] text-[color:var(--text)]">
                      Invite Manager
                    </span>
                    <span className="text-[11.5px] text-[color:var(--text-3)]">
                      Send, track, and manage invites for this game
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-[color:var(--brand)]">
                  Open →
                </span>
              </Link>
            )}

            {canManageInvites && (
              <>
                <TeamSectionHead
                  variant="invited"
                  name="Invited"
                  count={detail.invited.length}
                />
                <RosterPanel
                  detail={detail}
                  side="invited"
                  canEdit={canEdit}
                  winPcts={winPcts}
                />
              </>
            )}

            <DangerZone gameId={game.id} />
          </>
        )}
      </PageFrame>
      <MobileBottomBar active="home" />
    </>
  );
}

/**
 * Team-tinted section header for the roster panels. Silver for White
 * (A side), gold for Dark (B side), neutral for Invited — same
 * vocabulary used elsewhere (winner pills, season hero cards).
 */
function TeamSectionHead({
  variant,
  name,
  count,
}: {
  variant: "white" | "dark" | "invited";
  name: string;
  count: number;
}) {
  const tint =
    variant === "white"
      ? { bg: "rgba(170,178,192,.18)", border: "rgba(170,178,192,.45)" }
      : variant === "dark"
        ? { bg: "rgba(212,175,55,.18)", border: "rgba(212,175,55,.55)" }
        : { bg: "var(--surface-2)", border: "var(--hairline-2)" };
  return (
    <div
      className="flex items-center gap-3 rounded-[12px] border px-3.5 py-2.5"
      style={{
        background: `linear-gradient(135deg, ${tint.bg}, transparent 70%), var(--surface)`,
        borderColor: tint.border,
      }}
    >
      {variant === "invited" ? (
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-[10px] bg-[color:var(--surface-2)] text-[color:var(--text-3)] font-extrabold text-[14px] border border-[color:var(--hairline-2)]">
          ?
        </span>
      ) : (
        <TeamBadge team={variant} size={36} />
      )}
      <div className="flex flex-col leading-tight">
        <span className="font-extrabold text-[16px] text-[color:var(--text)]">
          {name}
        </span>
        <span className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-[color:var(--text-3)]">
          {count} {variant === "invited" ? "invited" : count === 1 ? "player" : "players"}
        </span>
      </div>
    </div>
  );
}

function SeriesBreakdown({
  teamA,
  teamB,
  subgames,
}: {
  teamA: string;
  teamB: string;
  subgames: NonNullable<Awaited<ReturnType<typeof getGameDetail>>>["subgames"];
}) {
  return (
    <div>
      <div className="text-[10.5px] font-semibold tracking-[0.16em] uppercase text-[color:var(--text-3)] mb-2">
        Game by Game
      </div>
      <div className="rounded-[16px] border border-[color:var(--hairline-2)] bg-[color:var(--surface)] overflow-hidden">
        <div className="grid grid-cols-[60px_1fr_72px_1fr_72px] items-center gap-3 px-5 py-2.5 text-[10px] font-semibold tracking-[0.14em] uppercase text-[color:var(--text-3)] border-b border-[color:var(--hairline)]">
          <span>Game</span>
          <span className="text-right">{teamA}</span>
          <span></span>
          <span>{teamB}</span>
          <span className="text-right">Won</span>
        </div>
        {subgames.map((s) => {
          const won = s.winTeam;
          return (
            <div
              key={s.id}
              className="grid grid-cols-[60px_1fr_72px_1fr_72px] items-center gap-3 px-5 py-3 border-t border-[color:var(--hairline)] first:border-t-0 text-[14px]"
            >
              <span className="font-bold text-[13px] text-[color:var(--text-2)]">
                Game {s.gameIndex + 1}
              </span>
              <span
                className={`font-[family-name:var(--mono)] num font-extrabold text-right ${
                  won === "A" ? "text-[color:var(--text)]" : "text-[color:var(--text-3)]"
                }`}
              >
                {s.scoreA ?? "—"}
              </span>
              <span className="text-center text-[color:var(--text-4)] font-medium">—</span>
              <span
                className={`font-[family-name:var(--mono)] num font-extrabold ${
                  won === "B" ? "text-[color:var(--text)]" : "text-[color:var(--text-3)]"
                }`}
              >
                {s.scoreB ?? "—"}
              </span>
              <span
                className={`text-right font-bold text-[11.5px] tracking-[0.08em] uppercase ${
                  won === "A"
                    ? "text-[color:var(--up)]"
                    : won === "B"
                      ? "text-[color:var(--down)]"
                      : "text-[color:var(--text-4)]"
                }`}
              >
                {won === "A" ? teamA : won === "B" ? teamB : won === "Tie" ? "Tie" : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RosterPanel({
  detail,
  side,
  canEdit,
  winPcts,
}: {
  detail: NonNullable<Awaited<ReturnType<typeof getGameDetail>>>;
  side: "A" | "B" | "invited";
  canEdit: boolean;
  winPcts: Map<string, { wins: number; losses: number; pct: number | null }>;
}) {
  const list =
    side === "A" ? detail.rosterA : side === "B" ? detail.rosterB : detail.invited;
  return (
    <div className="rounded-[16px] border border-[color:var(--hairline-2)] bg-[color:var(--surface)] overflow-hidden">
      {list.length === 0 ? (
        <div className="px-5 py-6 text-center text-[color:var(--text-3)] text-[13px]">
          No players.
        </div>
      ) : !canEdit ? (
        list.map((p) => {
          const s = winPcts.get(p.id);
          return (
            <Link
              key={p.id}
              href={`/players/${p.id}`}
              className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[color:var(--hairline)] first:border-t-0 text-[14px] hover:bg-[color:var(--surface-2)]"
            >
              <span className="font-bold text-[color:var(--text)] hover:text-[color:var(--brand)] truncate">
                {p.firstName} {p.lastName}
              </span>
              {s && s.pct !== null ? (
                <span className="flex items-center gap-1.5 flex-shrink-0">
                  <PctPill pct={s.pct} />
                  <span className="font-[family-name:var(--mono)] num text-[11.5px] text-[color:var(--text-4)]">
                    {s.wins}-{s.losses}
                  </span>
                </span>
              ) : null}
            </Link>
          );
        })
      ) : (
        list.map((p) => {
          const s = winPcts.get(p.id);
          return (
            <RosterRow
              key={p.id}
              gameId={detail.game.id}
              playerId={p.id}
              name={`${p.firstName} ${p.lastName}`}
              currentSide={side}
              teamAName={detail.game.teamAName ?? "White"}
              teamBName={detail.game.teamBName ?? "Dark"}
              pct={s?.pct ?? null}
              record={s ? `${s.wins}-${s.losses}` : null}
            />
          );
        })
      )}
    </div>
  );
}
