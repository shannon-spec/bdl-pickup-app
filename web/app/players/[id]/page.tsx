import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck,
  Flame,
  MessageSquare,
  Pencil,
  Percent,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { readSession } from "@/lib/auth/session";
import {
  canEditPlayer,
  getMyCommissionerLeagueIds,
  getMyMemberLeagueIds,
} from "@/lib/auth/perms";
import { canMessage } from "@/lib/auth/messaging";
import { AWARDS, AwardBadge, type Award } from "@/components/bdl/awards";
import { TopBar } from "@/components/bdl/top-bar";
import { ContextHeader } from "@/components/bdl/context-header/context-header";
import { FilterGroup } from "@/components/bdl/filter-group";
import { GradePill } from "@/components/bdl/grade-pill-color";
import { PageFrame } from "@/components/bdl/page-frame";
import { MobileBottomBar } from "@/components/bdl/mobile-bottom-bar";
import { Pill } from "@/components/bdl/pill";
import { PlayerAvatar } from "@/components/bdl/player-avatar";
import { WhoopConsole } from "@/components/bdl/whoop-console";
import { getActiveLeagueId } from "@/lib/cookies/active-league";
import type { Player } from "@/lib/db";
import { ordinal, todayLocal } from "@/lib/format";
import {
  getPlayerProfile,
  getPlayerSeasonStats,
  getProfilePlayer,
  type GameResult,
  type Place,
  type PlayerLeagueStat,
  type SeasonStats,
} from "@/lib/queries/player-profile";
import {
  getPlayerGradeAggregate,
  getPlayerGradesByLeague,
  isVotableGrade,
  type LeagueGradeRow,
} from "@/lib/queries/player-grades";
import { currentSeason, pickSeason } from "@/lib/season";
import { GameLog } from "./game-log";
import { GradePanel } from "./grade-panel";
import { PrivateField } from "./private-field";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const player = await getProfilePlayer((await params).id);
  return { title: player ? `${player.firstName} ${player.lastName} · BDL` : "Player · BDL" };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const placeText = (p: Place) => `${ordinal(p.place)} of ${p.of}`;

export default async function PlayerProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ league?: string | string[]; year?: string | string[] }>;
}) {
  const [{ id }, sp, session] = await Promise.all([params, searchParams, readSession()]);
  const year = pickSeason(sp.year);
  const profile = await getPlayerProfile(id, year);
  if (!profile) notFound();
  const { player, byLeague, gameLog, seasons } = profile;
  const linkFor = (leagueId: string | null, y: string) => {
    const params = new URLSearchParams();
    if (leagueId) params.set("league", leagueId);
    if (y !== currentSeason()) params.set("year", y);
    const qs = params.toString();
    return `/players/${id}${qs ? `?${qs}` : ""}`;
  };

  const [grades, activeLeagueId, memberIds, commishIds] = await Promise.all([
    getPlayerGradesByLeague(id),
    getActiveLeagueId(),
    session ? getMyMemberLeagueIds(session) : [],
    session ? getMyCommissionerLeagueIds(session) : [],
  ]);

  // The league the page is about: the one asked for, then the viewer's active
  // league, then one they share with this player (so they land where they can
  // vote), then the league this player is most active in.
  const viewerLeagues = new Set([...memberIds, ...commishIds]);
  const byActivity = [...byLeague].sort((a, b) => b.played - a.played);
  const league =
    byLeague.find((l) => l.leagueId === sp.league) ??
    byLeague.find(
      (l) =>
        l.leagueId === activeLeagueId &&
        (viewerLeagues.size === 0 || viewerLeagues.has(l.leagueId)),
    ) ??
    byActivity.find((l) => viewerLeagues.has(l.leagueId)) ??
    byActivity[0] ??
    null;

  const isMe = session?.playerId === player.id;
  const [season, gradeAgg, canEdit, canDm] = await Promise.all([
    league ? getPlayerSeasonStats(id, league.leagueId, gameLog, year) : null,
    league ? getPlayerGradeAggregate(id, league.leagueId, session) : null,
    canEditPlayer(session, player.id),
    !isMe && canMessage(session, player.id),
  ]);

  // Admin-set baseline: the league's own setting, else the player's overall
  // level.
  const adminLevelIn = (leagueId: string) =>
    grades.find((g) => g.leagueId === leagueId)?.adminLevel ??
    (isVotableGrade(player.level) ? player.level : null);

  return (
    <>
      <TopBar active="/players" />
      <PageFrame>
        <ContextHeader />
        <Link
          href="/players"
          className="-my-2 inline-flex h-9 items-center gap-1.5 self-start text-[13px] text-[color:var(--text-2)] hover:text-[color:var(--text)]"
        >
          <ArrowLeft size={14} aria-hidden /> Players
        </Link>

        <Header
          player={player}
          awards={season?.awards ?? []}
          isMe={isMe}
          canEdit={canEdit}
          canDm={canDm}
        />

        {(league || seasons.length > 1) && (
          <div className="flex">
            <FilterGroup
              label="Season"
              items={[...seasons, "all"].map((y) => ({
                key: y,
                label: y === "all" ? "All time" : y,
                href: linkFor(league?.leagueId ?? null, y),
                active: y === year,
              }))}
            />
          </div>
        )}

        {!league && seasons.length === 1 && gameLog.length === 0 && (
          <div className="rounded-[16px] bg-[color:var(--surface)] px-6 py-12 text-center text-[14px] text-[color:var(--text-2)]">
            {player.firstName} isn&apos;t in a league yet. Stats and results
            appear here after the first game.
          </div>
        )}

        {league && (
          <section aria-labelledby="league" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="league" className="m-0 text-[17px] font-bold tracking-[-0.01em]">
                <Link
                  href={`/leagues/${league.leagueId}`}
                  className="hover:text-[color:var(--brand-ink)]"
                >
                  {league.leagueName}
                </Link>
              </h2>
              {byLeague.length > 1 && (
                <FilterGroup
                  label="League"
                  items={byLeague.map((l) => ({
                    key: l.leagueId,
                    label: l.leagueName,
                    href: linkFor(l.leagueId, year),
                    active: l === league,
                  }))}
                />
              )}
            </div>
            {league.played > 0 ? (
              <Summary league={league} season={season} />
            ) : (
              <div className="rounded-[16px] bg-[color:var(--surface)] px-6 py-12 text-center text-[14px] text-[color:var(--text-2)]">
                {year === "all"
                  ? "No finished games in this league yet."
                  : `No finished ${year} games in this league${year === currentSeason() ? " yet" : ""}.`}
              </div>
            )}
            {season && <PerGame season={season} />}
          </section>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-6">
            {gameLog.length > 0 && (
              <GameLog
                games={gameLog}
                showEvent={gameLog.some((g) => g.eventName !== gameLog[0].eventName)}
                thisYear={todayLocal().slice(0, 4)}
              />
            )}
            {byLeague.length > 1 && (
              <LeagueTable
                hrefFor={(leagueId) => linkFor(leagueId, year)}
                rows={byLeague}
                grades={grades}
                adminLevelIn={adminLevelIn}
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {league && gradeAgg && (
              <GradePanel
                key={league.leagueId}
                targetId={player.id}
                leagueId={league.leagueId}
                leagueName={league.leagueName}
                agg={gradeAgg}
                adminLevel={adminLevelIn(league.leagueId)}
              />
            )}
            <Details player={player} />
            {isMe && <PrivateContact player={player} />}
          </div>
        </div>

        {/* Whoop is only ever shown to the player themselves. */}
        {isMe && <WhoopConsole playerId={player.id} />}
      </PageFrame>
      <MobileBottomBar active="profile" />
    </>
  );
}

/* ----------------------------------------------------------------- header */

const POSITIONS: Record<string, string> = {
  G: "Guard",
  PG: "Point guard",
  SG: "Shooting guard",
  F: "Forward",
  SF: "Small forward",
  PF: "Power forward",
  C: "Center",
};

const hometownOf = (p: Player) =>
  p.city ? `${p.city}${p.state ? `, ${p.state}` : ""}` : null;

function Header({
  player,
  awards,
  isMe,
  canEdit,
  canDm,
}: {
  player: Player;
  awards: Award[];
  isMe: boolean;
  canEdit: boolean;
  canDm: boolean;
}) {
  const meta = [
    player.position && (POSITIONS[player.position.trim().toUpperCase()] ?? player.position),
    hometownOf(player),
  ].filter(Boolean);
  const missing = [
    !player.avatarUrl && "a photo",
    !player.position && "your position",
    !player.city && "your hometown",
    player.heightFt === null && "your height",
    player.weight === null && "your weight",
  ].filter((m): m is string => !!m);
  const button =
    "inline-flex h-11 items-center justify-center gap-2 rounded-[12px] px-4 text-[13px] font-semibold transition-colors max-sm:flex-1";
  const quiet = `${button} bg-[color:var(--surface-2)] text-[color:var(--text)] hover:text-[color:var(--brand-ink)]`;
  const primary = `${button} bg-[color:var(--brand)] text-white hover:bg-[color:var(--brand-hover)]`;

  const awardList = awards.length > 0 && (
    <ul aria-label="Awards" className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2.5 p-0">
      {awards.map((a) => (
        <li
          key={a}
          className="inline-flex items-center gap-2 text-[13px] font-semibold text-[color:var(--text-2)]"
        >
          <AwardBadge k={a} size={26} decorative />
          {AWARDS[a].label}
        </li>
      ))}
    </ul>
  );
  const status = player.status !== "Active" && (
    <Pill tone={player.status === "IR" ? "loss" : "neutral"}>
      {player.status === "IR" ? "Injured" : player.status}
    </Pill>
  );

  return (
    <header className="flex flex-col gap-4 rounded-[16px] bg-[color:var(--surface)] p-5 max-sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        {isMe ? (
          // The bar above already shows your own name and photo.
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center gap-2">
              <h2 className="m-0 text-[17px] font-bold tracking-[-0.01em]">Your profile</h2>
              {status}
            </div>
            {awardList}
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <PlayerAvatar
              url={player.avatarUrl}
              initials={`${player.firstName[0] ?? ""}${player.lastName[0] ?? ""}`.toUpperCase()}
              size={88}
            />
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="m-0 text-[clamp(24px,4vw,34px)] font-extrabold leading-[1.05] tracking-[-0.03em] [overflow-wrap:anywhere]">
                {player.firstName} {player.lastName}
              </h1>
              {(meta.length > 0 || status) && (
                <div className="flex flex-wrap items-center gap-2 text-[14px] text-[color:var(--text-2)]">
                  {status}
                  {meta.join(" · ")}
                </div>
              )}
            </div>
          </div>
        )}
        {(isMe || canDm || canEdit) && (
          <div className="flex items-center gap-2 max-sm:w-full">
            {isMe && (
              <Link href="/account" className={quiet}>
                Account
              </Link>
            )}
            {canEdit && (
              <Link href={`/players/${player.id}/edit`} className={isMe ? primary : quiet}>
                <Pencil size={15} aria-hidden /> Edit profile
              </Link>
            )}
            {canDm && (
              <Link href={`/messages/${player.id}`} className={primary}>
                <MessageSquare size={15} aria-hidden /> Message
              </Link>
            )}
          </div>
        )}
      </div>
      {!isMe && awardList}
      {isMe && canEdit && missing.length > 0 && (
        <p className="m-0 text-[13px] text-[color:var(--text-2)]">
          <Link
            href={`/players/${player.id}/edit`}
            className="font-semibold text-[color:var(--brand-ink)] hover:underline"
          >
            Finish your profile
          </Link>
          : add {new Intl.ListFormat("en").format(missing)}.
        </p>
      )}
    </header>
  );
}

/* ---------------------------------------------------------------- summary */

function IconDisc({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span
      aria-hidden
      className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-white"
      style={{ background: color }}
    >
      <Icon size={14} strokeWidth={2.5} />
    </span>
  );
}

function Card({
  icon,
  title,
  value,
  children,
  wide = false,
}: {
  icon: React.ReactNode;
  title: string;
  value: React.ReactNode;
  children: React.ReactNode;
  /** Below the five-across layout, fill the row with the value at the right. */
  wide?: boolean;
}) {
  return (
    <article
      className={`flex min-w-0 flex-col gap-3 rounded-[16px] bg-[color:var(--surface)] p-4 ${
        wide ? "max-lg:col-span-full max-lg:flex-row max-lg:items-center max-lg:justify-between" : ""
      }`}
    >
      <h3 className="m-0 flex items-center gap-2 text-[13px] font-semibold text-[color:var(--text-2)]">
        {icon}
        {title}
      </h3>
      <div className={`flex flex-col gap-2 ${wide ? "max-lg:items-end" : ""}`}>
        <span className="text-[30px] font-extrabold leading-none tracking-[-0.03em] num">
          {value}
        </span>
        <span className="text-[13px] leading-snug text-[color:var(--text-2)] num">{children}</span>
      </div>
    </article>
  );
}

/** Recent results, oldest to newest: wins sit high, losses sit low. */
function Form({ results }: { results: GameResult[] }) {
  const wins = results.filter((r) => r === "W").length;
  const losses = results.filter((r) => r === "L").length;
  const label = `${wins}–${losses} in the last ${results.length}`;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {label}
      <span aria-hidden className="flex h-4 gap-[3px]">
        {results.map((r, i) => (
          <span
            key={i}
            className={`h-2 w-[5px] rounded-[2px] ${
              r === "W"
                ? "self-start bg-[color:var(--up)]"
                : r === "L"
                  ? "self-end bg-[color:var(--down)]"
                  : "self-center bg-[color:var(--text-4)]"
            }`}
          />
        ))}
      </span>
    </span>
  );
}

function Summary({
  league: l,
  season,
}: {
  league: PlayerLeagueStat;
  season: SeasonStats | null;
}) {
  const needs = (n: number) => `${plural(Math.max(1, n), "more game")} to be ranked`;
  return (
    <div
      className={`grid grid-cols-2 gap-3 md:grid-cols-4 ${season ? "lg:grid-cols-5" : ""}`}
    >
      {season && (
        <Card
          icon={<AwardBadge k="crown" size={26} decorative />}
          title="BDL rating"
          value={season.ratingPlace ? season.line.power.toFixed(1) : "–"}
          wide
        >
          {season.ratingPlace
            ? placeText(season.ratingPlace)
            : needs(season.minGames - season.line.gp)}
        </Card>
      )}
      <Card
        icon={<IconDisc icon={Percent} color="#2E9E50" />}
        title="Win %"
        value={l.pct !== null ? `${l.pct.toFixed(1)}%` : "–"}
      >
        {l.pctPlace ? placeText(l.pctPlace) : needs(l.minGames - l.played)}
      </Card>
      <Card
        icon={<IconDisc icon={Trophy} color="#C08A12" />}
        title="Record"
        value={`${l.wins}–${l.losses}`}
      >
        {l.gameWinners > 0 ? plural(l.gameWinners, "game winner") : plural(l.played, "game")}
      </Card>
      <Card
        icon={<IconDisc icon={CalendarCheck} color="#1F78D1" />}
        title="Games played"
        value={l.played}
      >
        {Math.round(l.playedPct ?? 0)}% of {l.leagueGames}
        {l.playedPlace &&
          l.playedPlace.place <= 10 &&
          `, ${l.playedPlace.place === 1 ? "the" : ordinal(l.playedPlace.place)} most`}
      </Card>
      <Card
        icon={<IconDisc icon={Flame} color="#D2452F" />}
        title="Streak"
        value={
          l.streak ? (
            <span className={l.streak.result === "W" ? "text-[color:var(--up)]" : "text-[color:var(--down)]"}>
              {l.streak.result}
              {l.streak.count}
            </span>
          ) : (
            "–"
          )
        }
      >
        <Form results={l.form} />
      </Card>
    </div>
  );
}

function PerGame({ season }: { season: SeasonStats }) {
  return (
    <div className="flex flex-col gap-4 rounded-[16px] bg-[color:var(--surface)] p-5 max-sm:p-4">
      <h3 className="m-0 flex flex-wrap items-baseline gap-x-2 text-[14px] font-bold">
        Per game
        <span className="text-[13px] font-medium text-[color:var(--text-2)] num">
          {plural(season.line.gp, "box score")}
          {season.ratingPlace && ` · places are among ${season.ratingPlace.of} ranked players`}
        </span>
      </h3>
      <dl className="m-0 grid grid-cols-4 gap-x-3 gap-y-5 lg:grid-cols-8">
        {season.stats.map((s) => (
          <div key={s.key} className="flex min-w-0 flex-col gap-1.5">
            <dt className="text-[12px] font-semibold text-[color:var(--text-3)]">
              <abbr title={s.name} className="no-underline">
                {s.label}
              </abbr>
            </dt>
            <dd className="m-0 flex flex-col gap-1.5 num">
              <span className="text-[22px] font-extrabold leading-none tracking-[-0.03em] sm:text-[26px]">
                {s.text}
              </span>
              {s.place && (
                <span
                  className={`text-[12.5px] font-semibold leading-tight ${
                    s.place.place <= 3
                      ? "text-[color:var(--brand-ink)]"
                      : "text-[color:var(--text-2)]"
                  }`}
                >
                  {ordinal(s.place.place)}
                </span>
              )}
              {s.note && (
                <span className="whitespace-nowrap text-[12px] leading-tight text-[color:var(--text-3)]">
                  {s.note}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ---------------------------------------------------------------- leagues */

function LeagueTable({
  hrefFor,
  rows,
  grades,
  adminLevelIn,
}: {
  hrefFor: (leagueId: string) => string;
  rows: PlayerLeagueStat[];
  grades: LeagueGradeRow[];
  adminLevelIn: (leagueId: string) => LeagueGradeRow["adminLevel"];
}) {
  const cell = "px-2.5 text-right text-[14px] num last:pr-4";
  return (
    <section aria-labelledby="all-leagues" className="flex min-w-0 flex-col gap-3">
      <h2 id="all-leagues" className="m-0 text-[17px] font-bold tracking-[-0.01em]">
        All leagues
      </h2>
      <div className="overflow-x-auto rounded-[16px] bg-[color:var(--surface)]">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr className="text-[12px] text-[color:var(--text-3)]">
              <th scope="col" className="h-11 pl-4 pr-2.5 text-left font-semibold">League</th>
              <th scope="col" className="px-2.5 text-right font-semibold">Record</th>
              <th scope="col" className="px-2.5 text-right font-semibold">Win %</th>
              <th scope="col" className="px-2.5 text-right font-semibold max-sm:hidden">Played</th>
              <th scope="col" className="px-2.5 pr-4 text-right font-semibold max-sm:hidden">Grade</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => {
              const grade =
                grades.find((g) => g.leagueId === l.leagueId)?.crowdGrade ??
                adminLevelIn(l.leagueId);
              return (
                <tr key={l.leagueId} className="[&>td]:h-[52px] [&>td]:shadow-[inset_0_1px_0_0_var(--hairline)]">
                  <td className="pl-4 pr-2.5">
                    <Link
                      href={hrefFor(l.leagueId)}
                      className="text-[14px] font-bold hover:text-[color:var(--brand-ink)]"
                    >
                      {l.leagueName}
                    </Link>
                  </td>
                  <td className={`whitespace-nowrap font-medium text-[color:var(--text-2)] ${cell}`}>
                    {l.wins}–{l.losses}
                  </td>
                  <td className={`font-extrabold ${cell}`}>
                    {l.pct !== null ? `${l.pct.toFixed(1)}%` : "–"}
                  </td>
                  <td className={`font-medium text-[color:var(--text-2)] max-sm:hidden ${cell}`}>
                    {l.playedPct !== null ? `${Math.round(l.playedPct)}%` : "–"}
                  </td>
                  <td className={`max-sm:hidden ${cell}`}>
                    {grade ? <GradePill grade={grade} /> : "–"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- details */

const ageOf = (birthday: string | null): number | null => {
  if (!birthday || !/^\d{4}-\d{2}-\d{2}/.test(birthday)) return null;
  const today = todayLocal();
  const years = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4));
  return today.slice(5) < birthday.slice(5, 10) ? years - 1 : years;
};

const cardTitle = "m-0 text-[14px] font-bold";
const card = "flex flex-col gap-3 rounded-[16px] bg-[color:var(--surface)] p-5 max-sm:p-4";

/** Birthday, ZIP, cell and email are never shown here; age is just a number. */
function Details({ player }: { player: Player }) {
  const age = ageOf(player.birthday);
  const rows: [string, string | null][] = [
    [
      "Height",
      player.heightFt !== null || player.heightIn !== null
        ? `${player.heightFt ?? 0}'${player.heightIn ?? 0}"`
        : null,
    ],
    ["Weight", player.weight !== null ? `${player.weight} lbs` : null],
    ["Age", age !== null ? String(age) : null],
    ["College", player.college],
    ["Highest level", player.highestLevel],
    ["Sport", player.sport],
  ];
  const known = rows.filter((r): r is [string, string] => !!r[1]);
  if (known.length === 0) return null;
  return (
    <section className={card}>
      <h2 className={cardTitle}>Details</h2>
      <dl className="m-0 flex flex-col gap-2.5">
        {known.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 text-[13px]">
            <dt className="shrink-0 text-[color:var(--text-2)]">{label}</dt>
            <dd className="m-0 min-w-0 text-right font-semibold [overflow-wrap:anywhere] num">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Self-view only. Other players reach you through Messages. */
function PrivateContact({ player }: { player: Player }) {
  return (
    <section className={card}>
      <h2 className={cardTitle}>Your contact info</h2>
      {player.cell && <PrivateField label="Cell" value={player.cell} />}
      {player.email && <PrivateField label="Email" value={player.email} />}
      <p className="m-0 text-[13px] leading-relaxed text-[color:var(--text-2)]">
        {player.cell || player.email
          ? "Only you see this here. Other players reach you through "
          : "No cell or email on file. Add them in Edit profile to get league updates. Other players reach you through "}
        <Link
          href="/messages"
          className="font-semibold text-[color:var(--brand-ink)] hover:underline"
        >
          Messages
        </Link>
        .
      </p>
    </section>
  );
}
