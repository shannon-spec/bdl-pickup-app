import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  ChevronRight,
  Pencil,
  Plus,
  Users,
  ClipboardList,
} from "lucide-react";
import { readSession } from "@/lib/auth/session";
import { canManageLeague } from "@/lib/auth/perms";
import { getViewCaps } from "@/lib/auth/view";
import { GradePill } from "@/components/bdl/grade-pill";
import { AwardBadge, type Award } from "@/components/bdl/awards";
import { TopBar } from "@/components/bdl/top-bar";
import { ContextHeader } from "@/components/bdl/context-header/context-header";
import { CommissionerStrip } from "@/components/bdl/commissioner-strip";
import { MembersStrip } from "@/components/bdl/members-strip";
import { NextGameCard } from "@/components/bdl/next-game-card";
import { PageFrame, SectionHead } from "@/components/bdl/page-frame";
import { HeroTag, isHeroGame } from "@/components/bdl/hero-tag";
import { LeagueAvatar } from "@/components/bdl/league-avatar";
import { MobileBottomBar } from "@/components/bdl/mobile-bottom-bar";
import type { Player } from "@/lib/db";
import {
  getPlayerById,
  getPlayerLeagues,
  getSeasonStats,
  getLastFive,
  getNextGame,
  getLeaderboard,
  getRecentResults,
  getDiscoverLeagues,
  getFirstRosterPlayer,
} from "@/lib/queries/player-dashboard";
import { getPlayerWinPctsForLeague } from "@/lib/queries/games";
import {
  getPlayerSeasonStats,
  type Place,
  type SeasonStats,
} from "@/lib/queries/player-profile";
import { gamesToQualify } from "@/lib/queries/player-stats";
import { ordinal } from "@/lib/format";
import { currentSeason, seasonOf } from "@/lib/season";
import { getActiveLeagueId } from "@/lib/cookies/active-league";
import { getMyContexts, type MyContext } from "@/lib/queries/contexts";

export const dynamic = "force-dynamic";

const fmtWD = (dateStr: string | null) => {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]}, ${
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]
  } ${d.getDate()}`;
};

type HomeKind = "play" | "coach" | "organize" | "watch";

export default async function HomePage() {
  const session = await readSession();
  if (!session) redirect("/login?next=/home");

  const store = await cookies();
  const kind = (store.get("bdl_default_home")?.value as HomeKind) || "play";

  // Watch = the public directory. Send them straight there.
  if (kind === "watch") redirect("/discover");

  if (kind === "coach" || kind === "organize") {
    const contexts = await getMyContexts(session);
    return <RoleHome kind={kind} contexts={contexts} />;
  }

  // ---- PLAY home (the season dashboard) ----
  const me =
    (session?.playerId && (await getPlayerById(session.playerId))) ||
    (await getFirstRosterPlayer());

  // No roster / no league → never a blank screen; send to Discover.
  if (!me) redirect("/discover");

  const myLeagues = await getPlayerLeagues(me.id);
  const activeId = await getActiveLeagueId();
  const currentLeague =
    (activeId && myLeagues.find((l) => l.id === activeId)) || myLeagues[0] || null;
  if (!currentLeague) redirect("/discover");

  const isPreview = !session?.playerId;
  const season = currentSeason();

  const [
    stats,
    lastFive,
    nextGame,
    leaderboard,
    results,
    discover,
    caps,
    canManageThisLeague,
    keyStats,
  ] = await Promise.all([
    getSeasonStats(me.id, currentLeague.id, season),
    getLastFive(me.id, currentLeague.id, season),
    getNextGame(me.id, currentLeague.id),
    getLeaderboard(currentLeague.id, me.id, season, 5),
    getRecentResults(currentLeague.id, 5),
    getDiscoverLeagues(me.id, 5),
    getViewCaps(session),
    session ? canManageLeague(session, currentLeague.id) : Promise.resolve(false),
    // No game log needed: it only feeds the "High 24" notes on the profile.
    getPlayerSeasonStats(me.id, currentLeague.id, [], season),
  ]);
  const last5Wins = lastFive.filter((g) => g.isWin).length;
  const last5Losses = lastFive.filter((g) => !g.isWin && !g.isTie).length;
  const canEditNextGame = caps.canManage && canManageThisLeague;

  const nextWinPcts = nextGame
    ? Object.fromEntries(
        [
          ...(await getPlayerWinPctsForLeague(
            currentLeague.id,
            [...nextGame.rosterA, ...nextGame.rosterB].map((p) => p.id),
            seasonOf(nextGame.date),
          )),
        ].map(([id, v]) => [id, { pct: v.pct }]),
      )
    : undefined;

  return (
    <>
      <TopBar active="/home" />
      <PageFrame>
        {isPreview && (
          <div className="text-[12px] rounded-[10px] border border-[color:var(--hairline-2)] bg-[color:var(--surface-2)] px-3.5 py-2.5 text-[color:var(--text-3)]">
            Preview — your login isn&apos;t linked to a roster player, so this is{" "}
            <strong className="text-[color:var(--text-2)]">
              {me.firstName} {me.lastName}
            </strong>
            &apos;s dashboard.
          </div>
        )}

        <ContextHeader />

        <ProfileNudge player={me} />

        {nextGame && (
          <NextGameCard
            href={`/games/${nextGame.id}`}
            date={nextGame.date}
            time={nextGame.time}
            venue={nextGame.venue}
            teamAName={nextGame.teamAName}
            teamBName={nextGame.teamBName}
            teamARecord={nextGame.teamARecord}
            teamBRecord={nextGame.teamBRecord}
            mySide={nextGame.mySide}
            showStatus
            canEdit={canEditNextGame}
            allGamesHref="/games"
            probA={nextGame.probA}
            probB={nextGame.probB}
            predictedScore={nextGame.predictedScore}
            rosterA={nextGame.rosterA}
            rosterB={nextGame.rosterB}
            winPcts={nextWinPcts}
            meId={me?.id ?? null}
          />
        )}

        <section aria-label={`Your ${season} season`} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <h1 className="m-0 text-[clamp(26px,4vw,34px)] font-extrabold leading-none tracking-[-0.03em]">
                Your {season} season
              </h1>
              <p className="m-0 text-[13px] text-[color:var(--text-2)] num">
                {currentLeague.name} · {stats.leagueCompletedCount} game
                {stats.leagueCompletedCount === 1 ? "" : "s"} played
              </p>
            </div>
            {canEditNextGame && (
              <Link
                href={`/leagues/${currentLeague.id}/edit`}
                className="inline-flex h-10 items-center gap-2 rounded-[12px] bg-[color:var(--surface)] px-3.5 text-[13px] font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text)]"
              >
                <Pencil size={14} aria-hidden /> Edit league
              </Link>
            )}
          </div>

          <dl className="m-0 grid grid-cols-4 gap-3 max-md:grid-cols-2">
            <SeasonStat
              label="Win rate"
              value={stats.winPct !== null ? `${stats.winPct.toFixed(1)}%` : "—"}
              sub={
                lastFive.length > 0
                  ? `${last5Wins}–${last5Losses} in your last ${lastFive.length}`
                  : "No games yet"
              }
            />
            <SeasonStat
              label="Record"
              value={`${stats.wins}–${stats.losses}`}
              sub={`${stats.played} game${stats.played === 1 ? "" : "s"}`}
            />
            <SeasonStat
              label="Attendance"
              value={stats.gamesPlayedPct !== null ? `${stats.gamesPlayedPct}%` : "—"}
              sub={`${stats.myCompletedCount} of ${stats.leagueCompletedCount} games`}
            />
            <SeasonStat
              label="Streak"
              value={stats.streakType ? `${stats.streakType}${stats.streakCount}` : "—"}
              tone={stats.streakType}
              sub={
                stats.streakType
                  ? `${stats.streakCount} straight ${
                      stats.streakType === "W"
                        ? stats.streakCount === 1 ? "win" : "wins"
                        : stats.streakCount === 1 ? "loss" : "losses"
                    }`
                  : "No games yet"
              }
            />
          </dl>
        </section>

        {keyStats && <KeyStats season={keyStats} />}

        {lastFive.length > 0 && (
          <section aria-label="Your last games" className="flex flex-col gap-3">
            <CardHead title={`Your last ${lastFive.length === 1 ? "game" : lastFive.length}`} href="/games" link="All games" />
            <div className="-mx-[clamp(14px,3vw,28px)] flex snap-x scroll-px-[clamp(14px,3vw,28px)] gap-3 overflow-x-auto px-[clamp(14px,3vw,28px)] [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
              {lastFive.map((g) => (
                <Link
                  key={g.id}
                  href={`/games/${g.id}`}
                  className="flex w-[190px] shrink-0 snap-start flex-col gap-2.5 rounded-[16px] bg-[color:var(--surface)] p-4 transition-colors hover:bg-[color:var(--surface-2)] lg:w-auto"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[color:var(--text-2)] num">{fmtWD(g.date)}</span>
                    <span
                      className={`text-[13px] font-bold ${
                        g.isTie
                          ? "text-[color:var(--text-3)]"
                          : g.isWin
                            ? "text-[color:var(--up)]"
                            : "text-[color:var(--down)]"
                      }`}
                    >
                      {g.isTie ? "Tied" : g.isWin ? "Won" : "Lost"}
                    </span>
                  </span>
                  <span className="text-[24px] font-extrabold leading-none tracking-[-0.03em] num">
                    {g.myScore !== null && g.opScore !== null ? (
                      <>
                        {g.myScore}
                        <span className="font-medium text-[color:var(--text-3)]">–{g.opScore}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </span>
                  <span className="text-[13px] text-[color:var(--text-3)]">vs {g.opName}</span>
                  {isHeroGame({ gameWinner: g.heroId, scoreA: g.myScore, scoreB: g.opScore }) &&
                    g.heroName && <HeroTag name={g.heroName} size="sm" />}
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-2 gap-x-4 gap-y-6 max-lg:grid-cols-1">
          <section aria-label="Win rate leaders" className="flex min-w-0 flex-col gap-3">
            <CardHead title="Win rate leaders" href="/leaderboard" link="Full leaderboard" />
            {leaderboard.length === 0 ? (
              <EmptyCard>No {season} games yet. Leaders appear after the first result.</EmptyCard>
            ) : (
              <ol className="m-0 flex-1 list-none overflow-hidden rounded-[16px] bg-[color:var(--surface)] p-0">
                {leaderboard.map((row, i) => (
                  <LbRow key={row.player.id} rank={i + 1} row={row} />
                ))}
              </ol>
            )}
            {stats.leagueCompletedCount > 0 && (
              <p className="m-0 -mt-1 text-[13px] text-[color:var(--text-3)] num">
                At least {gamesToQualify(stats.leagueCompletedCount)} of {stats.leagueCompletedCount} games
                played
              </p>
            )}
          </section>
          <section aria-label="Latest results" className="flex min-w-0 flex-col gap-3">
            <CardHead title="Latest results" href="/games" link="All games" />
            {results.length === 0 ? (
              <EmptyCard>No results yet.</EmptyCard>
            ) : (
              <ul className="m-0 flex-1 list-none overflow-hidden rounded-[16px] bg-[color:var(--surface)] p-0">
                {results.map((r, i) => (
                  <li key={r.id} className={i > 0 ? "shadow-[inset_0_1px_0_0_var(--hairline)]" : ""}>
                    <Link
                      href={`/games/${r.id}`}
                      className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2 text-[14px] transition-colors hover:bg-[color:var(--surface-2)]"
                    >
                      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="num">
                          <strong className="font-bold">{r.winnerName}</strong> beat {r.loserName}
                          {r.winnerScore !== null && r.loserScore !== null
                            ? ` ${r.winnerScore}–${r.loserScore}`
                            : ""}
                        </span>
                        {isHeroGame({ gameWinner: r.heroId, scoreA: r.scoreA, scoreB: r.scoreB }) &&
                          r.heroName && <HeroTag name={r.heroName} size="sm" />}
                      </span>
                      <span className="shrink-0 text-[13px] text-[color:var(--text-3)] num">{fmtWD(r.date)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <CommissionerStrip leagueId={currentLeague.id} />
        <MembersStrip leagueId={currentLeague.id} />

        {discover.length > 0 && (
          <section aria-label="Other leagues" className="flex flex-col gap-3">
            <CardHead title="Other leagues to join" href="/discover" link="All leagues" />
            <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-2 max-sm:grid-cols-1">
              {discover.map((l) => (
                <DiscoverCard
                  key={l.id}
                  name={l.name}
                  schedule={l.schedule ?? l.description ?? "Open league"}
                  playerCount={l.playerCount}
                  spots={l.spots}
                  level={l.level}
                  avatarKind={l.avatarKind}
                  avatarColor={l.avatarColor}
                  avatarEmoji={l.avatarEmoji}
                />
              ))}
            </div>
          </section>
        )}
      </PageFrame>
      <MobileBottomBar active="home" />
    </>
  );
}

/* ============== role homes (coach / organize) ============== */

function RoleHome({ kind, contexts }: { kind: "coach" | "organize"; contexts: MyContext[] }) {
  const teams = contexts.filter((c) => c.type === "TEAM");
  const managed = contexts.filter((c) => c.manage);
  const title = kind === "coach" ? "Coach" : "Organize";
  const blurb =
    kind === "coach"
      ? "Your teams — rosters, lineups, and tournament entries."
      : "Leagues, tournaments, and communities you run.";
  const list = kind === "coach" ? teams : managed;

  return (
    <>
      <TopBar active="/home" />
      <PageFrame>
        <ContextHeader />
        <div className="rounded-[16px] bg-[color:var(--surface-2)] p-5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[10.5px] font-bold tracking-[0.14em] uppercase text-[color:var(--brand-ink)]">
              {title} home
            </span>
            <span className="text-[14px] text-[color:var(--text-2)]">{blurb}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {kind === "organize" ? (
              <>
                <Link href="/leagues/new" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--r-lg)] bg-[color:var(--brand)] text-white text-[12px] font-bold hover:bg-[color:var(--brand-hover)]">
                  <Plus size={14} strokeWidth={2.5} /> Add league
                </Link>
                <Link href="/teams/new" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--r-lg)] bg-[color:var(--surface)] text-[12px] font-bold text-[color:var(--text-2)] hover:bg-[color:var(--surface-2)] shadow-[inset_0_0_0_1px_var(--hairline-2)]">
                  <Plus size={14} strokeWidth={2.5} /> Create team
                </Link>
              </>
            ) : (
              <Link href="/teams" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--r-lg)] bg-[color:var(--brand)] text-white text-[12px] font-bold hover:bg-[color:var(--brand-hover)]">
                <Users size={14} strokeWidth={2.5} /> My teams
              </Link>
            )}
          </div>
        </div>

        <section className="rounded-[16px] bg-[color:var(--surface-2)] p-4">
          <SectionHead title={kind === "coach" ? "Your teams" : "What you manage"} count={<span>{list.length}</span>} />
          {list.length === 0 ? (
            <div className="mt-3 rounded-[12px] bg-[color:var(--surface)] px-4 py-8 text-center text-[13px] text-[color:var(--text-3)]">
              {kind === "coach" ? (
                <>You&apos;re not on a team yet. <Link href="/discover" className="text-[color:var(--brand-ink)] font-semibold">Find one →</Link></>
              ) : (
                <>Nothing to manage yet. <Link href="/leagues/new" className="text-[color:var(--brand-ink)] font-semibold">Create a league →</Link></>
              )}
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-1.5">
              {list.map((c) => (
                <Link
                  key={`${c.type}:${c.id}`}
                  href={c.href}
                  className="group flex items-center gap-3 rounded-[12px] bg-[color:var(--surface)] px-4 py-2.5 hover:shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition-shadow"
                >
                  <LeagueAvatar kind={c.avatarKind} color={c.avatarColor} emoji={c.avatarEmoji} abbr={(c.name[0] ?? "?").toUpperCase()} size={32} />
                  <span className="flex flex-col min-w-0 flex-1">
                    <span className="font-bold text-[14px] truncate">{c.name}</span>
                    <span className="text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--text-4)]">
                      {c.type} · {c.role}
                    </span>
                  </span>
                  <ChevronRight size={16} className="text-[color:var(--text-3)] group-hover:text-[color:var(--text)]" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <Link
          href="/manage"
          className="flex items-center justify-between gap-3 rounded-[16px] bg-[color:var(--surface-2)] px-5 py-4 hover:bg-[color:var(--surface)] transition-colors"
        >
          <span className="inline-flex items-center gap-2.5">
            <ClipboardList size={18} className="text-[color:var(--brand-ink)]" />
            <span className="text-[14px] font-semibold">Manage console</span>
          </span>
          <ChevronRight size={16} className="text-[color:var(--text-3)]" />
        </Link>
      </PageFrame>
      <MobileBottomBar active="home" />
    </>
  );
}

/* ============== local components ============== */

function CardHead({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="m-0 text-[17px] font-bold tracking-[-0.01em]">{title}</h2>
      <Link
        href={href}
        className="-my-2 inline-flex h-10 items-center gap-0.5 text-[13px] font-semibold text-[color:var(--brand-ink)] hover:underline"
      >
        {link} <ChevronRight size={15} aria-hidden />
      </Link>
    </div>
  );
}

function EmptyCard({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 rounded-[16px] bg-[color:var(--surface)] px-5 py-8 text-center text-[14px] text-[color:var(--text-2)]">
      {children}
    </p>
  );
}

function SeasonStat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "W" | "L" | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-[16px] bg-[color:var(--surface)] p-4 sm:p-5">
      <dt className="text-[13px] font-semibold text-[color:var(--text-2)]">{label}</dt>
      <dd
        className={`m-0 text-[clamp(28px,3.6vw,38px)] font-extrabold leading-none tracking-[-0.03em] num ${
          tone === "W" ? "text-[color:var(--up)]" : tone === "L" ? "text-[color:var(--down)]" : ""
        }`}
      >
        {value}
      </dd>
      <dd className="m-0 text-[13px] text-[color:var(--text-3)] num">{sub}</dd>
    </div>
  );
}

/** The Stats leader-card categories, after the BDL rating. */
const KEY_STATS: { award: Award; title: string; key: string }[] = [
  { award: "scoring", title: "Points", key: "pts" },
  { award: "rebound", title: "Rebounds", key: "reb" },
  { award: "assist", title: "Assists", key: "ast" },
  { award: "steals", title: "Steals", key: "stl" },
  { award: "sharpshooter", title: "3-point %", key: "tp" },
];

function KeyStats({ season }: { season: SeasonStats }) {
  const { line, ratingPlace, minGames, trackedGames } = season;
  const place = (p: Place | null) => (p ? `${ordinal(p.place)} of ${p.of}` : null);
  const needed = Math.max(1, minGames - line.gp);
  return (
    <section aria-label="Your key stats" className="flex flex-col gap-3">
      <CardHead title="Your key stats" href="/stats" link="Full stats" />
      <p className="m-0 -mt-1.5 text-[13px] text-[color:var(--text-3)] num">
        Averages from {line.gp} of the {trackedGames} league game
        {trackedGames === 1 ? "" : "s"} with a box score
      </p>
      <dl className="m-0 grid grid-cols-6 gap-3 max-lg:grid-cols-3 max-md:grid-cols-2">
        <KeyStat
          award="crown"
          title="BDL rating"
          value={ratingPlace ? line.power.toFixed(1) : "—"}
          sub={place(ratingPlace) ?? `${needed} more game${needed === 1 ? "" : "s"} to rank`}
        />
        {KEY_STATS.map(({ award, title, key }) => {
          const s = season.stats.find((x) => x.key === key);
          return (
            s && (
              <KeyStat key={key} award={award} title={title} value={s.text} sub={place(s.place)} />
            )
          );
        })}
      </dl>
    </section>
  );
}

function KeyStat({
  award,
  title,
  value,
  sub,
}: {
  award: Award;
  title: string;
  value: string;
  sub: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-[16px] bg-[color:var(--surface)] p-4">
      <dt className="flex items-center gap-2 text-[13px] font-semibold text-[color:var(--text-2)]">
        <AwardBadge k={award} size={26} decorative />
        {title}
      </dt>
      <dd className="m-0 text-[28px] font-extrabold leading-none tracking-[-0.03em] num">{value}</dd>
      {sub && <dd className="m-0 text-[13px] text-[color:var(--text-3)] num">{sub}</dd>}
    </div>
  );
}

function ProfileNudge({ player }: { player: Player }) {
  const hometown = player.city
    ? `${player.city}${player.state ? `, ${player.state}` : ""}`
    : null;
  const checks: Array<{ key: string; label: string; ok: boolean }> = [
    { key: "position", label: "Position", ok: !!player.position },
    { key: "hometown", label: "Hometown", ok: !!hometown },
    { key: "height", label: "Height", ok: player.heightFt !== null },
    { key: "weight", label: "Weight", ok: player.weight !== null },
  ];
  const missing = checks.filter((c) => !c.ok);
  if (missing.length === 0) return null;

  return (
    <Link
      href={`/players/${player.id}/edit`}
      className="rounded-[16px] border border-[color:var(--brand-soft)] bg-[color:var(--brand-soft)]/40 px-5 py-3 flex items-center justify-between gap-3 hover:bg-[color:var(--brand-soft)]/60 transition-colors"
    >
      <div className="text-[12.5px] text-[color:var(--text-2)]">
        <span className="font-bold">Round out your profile</span>
        <span className="text-[color:var(--text-3)]"> · still missing: </span>
        {missing.map((m, i) => (
          <span key={m.key} className="font-semibold text-[color:var(--text-2)]">
            {m.label}
            {i < missing.length - 1 ? ", " : ""}
          </span>
        ))}
      </div>
      <span className="text-[11px] font-bold tracking-[0.06em] uppercase text-[color:var(--brand-ink,var(--brand))] flex-shrink-0">
        Edit →
      </span>
    </Link>
  );
}

function LbRow({
  rank,
  row,
}: {
  rank: number;
  row: {
    player: { id: string; firstName: string; lastName: string };
    wins: number;
    losses: number;
    pct: number;
    isMe: boolean;
  };
}) {
  return (
    <li
      className={`${rank > 1 ? "shadow-[inset_0_1px_0_0_var(--hairline)]" : ""} ${
        row.isMe ? "bg-[color:var(--brand-soft)]" : ""
      }`}
    >
      <Link
        href={`/players/${row.player.id}`}
        className={`flex min-h-[52px] items-center gap-3 px-4 py-2 text-[14px] transition-colors ${
          row.isMe ? "" : "hover:bg-[color:var(--surface-2)]"
        }`}
      >
        <span className="w-4 shrink-0 text-center text-[13px] font-semibold text-[color:var(--text-3)] num">
          {rank}
        </span>
        <span className="min-w-0 flex-1 truncate font-bold">
          {row.player.firstName} {row.player.lastName}
        </span>
        <span className="shrink-0 text-[13px] text-[color:var(--text-3)] num">
          {row.wins}–{row.losses}
        </span>
        <span className="w-14 shrink-0 text-right font-extrabold num">{row.pct.toFixed(1)}%</span>
      </Link>
    </li>
  );
}

function DiscoverCard({
  name,
  schedule,
  playerCount,
  spots,
  level,
  avatarKind,
  avatarColor,
  avatarEmoji,
}: {
  name: string;
  schedule: string;
  playerCount: number;
  spots?: number | null;
  level?: string;
  avatarKind?: string | null;
  avatarColor?: string | null;
  avatarEmoji?: string | null;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-[16px] bg-[color:var(--surface)] p-4">
      <LeagueAvatar kind={avatarKind} color={avatarColor} emoji={avatarEmoji} abbr={(name[0] ?? "?").toUpperCase()} size={32} />
      <div>
        <div className="font-bold text-[15px] leading-tight text-[color:var(--text)]">{name}</div>
        <div className="text-[12px] text-[color:var(--text-3)] mt-1">{schedule}</div>
      </div>
      <div className="flex items-center justify-between gap-2.5 mt-auto">
        <div className="inline-flex gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[color:var(--surface-2)] text-[color:var(--text-2)] border border-[color:var(--hairline)]">
            {playerCount} players
          </span>
          {spots !== null && spots !== undefined && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[color:var(--surface-2)] text-[color:var(--text-2)] border border-[color:var(--hairline)]">
              {spots} spot{spots === 1 ? "" : "s"}
            </span>
          )}
          {level && level !== "Not Rated" && <GradePill level={level} context="league" />}
        </div>
        <Link
          href="/discover"
          aria-label={`Join ${name}`}
          className="inline-flex h-9 items-center rounded-[10px] bg-[color:var(--brand)] px-3.5 text-[13px] font-semibold text-white hover:bg-[color:var(--brand-hover)]"
        >
          Join
        </Link>
      </div>
    </div>
  );
}
