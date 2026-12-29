import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, players, leagues, games, gameStats, gameRoster } from "@/lib/db";

export type StatLine = {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  team: string | null;
  gp: number;
  pts: number;
  reb: number;
  oreb: number;
  dreb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  fgPct: number | null;
  tpPct: number | null;
  ftPct: number | null;
  /** BDL Power Score — production × efficiency × winning × sample. */
  power: number;
  /** Whether the player has appeared in enough games (≥30% of the league's
   *  games with stats) to earn a BDL rating and join the ranking. */
  qualified: boolean;
};

export type LeaguePlayerStatsData = {
  players: StatLine[];
  totalGames: number;
  /** Games with stats a player must reach (≥30% of totalGames) to qualify. */
  minGamesToQualify: number;
  /** The league these numbers cover. Null only when none is available. */
  leagueId: string | null;
  leagueOptions: { id: string; name: string }[];
  yearOptions: string[];
};

/** A player must appear in at least this percentage of the league's games with
 *  stats to earn a BDL rating and enter the ranking. */
export const QUALIFY_PERCENT = 30;

/** Games a player needs, out of `totalGames`, to qualify for a ranking. */
export const gamesToQualify = (totalGames: number) =>
  totalGames > 0 ? Math.max(1, Math.ceil((totalGames * QUALIFY_PERCENT) / 100)) : 0;

const n = (v: number | null) => v ?? 0;

/** Stat tracking starts this week — games before this date don't count
 *  toward player stats. (Monday of the current week.) */
export const STATS_START_DATE = "2026-06-22";

/**
 * Per-player aggregate box-score stats across one league's games. An unknown
 * or out-of-scope league falls back to the first one available, so the numbers
 * always belong to the league returned as `leagueId`. Totals + per-game averages +
 * shooting %s. Mirrors the leaderboard's league scoping / year filter.
 */
export async function getLeaguePlayerStats(opts: {
  leagueId?: string | null;
  year?: string | null;
  scopeLeagueIds?: string[] | null;
}): Promise<LeaguePlayerStatsData> {
  const leagueOptionsAll = await db
    .select({ id: leagues.id, name: leagues.name })
    .from(leagues)
    .orderBy(asc(leagues.name));
  const leagueOptions = opts.scopeLeagueIds
    ? leagueOptionsAll.filter((l) => opts.scopeLeagueIds!.includes(l.id))
    : leagueOptionsAll;

  const effectiveLeagueId =
    opts.leagueId && leagueOptions.some((l) => l.id === opts.leagueId)
      ? opts.leagueId
      : (leagueOptions[0]?.id ?? null);
  if (!effectiveLeagueId) {
    return {
      players: [],
      totalGames: 0,
      minGamesToQualify: 0,
      leagueId: null,
      leagueOptions,
      yearOptions: [],
    };
  }

  const yearPrefix = opts.year && opts.year !== "all" ? `${opts.year}-` : null;

  const gameWhere = and(
    eq(games.leagueId, effectiveLeagueId),
    // Stat tracking begins this week.
    sql`${games.gameDate} >= ${STATS_START_DATE}`,
  );

  // All of the league's games, so the year options stay complete while a
  // single year is selected; the year filter narrows the ids below.
  const leagueGames = await db
    .select({ id: games.id, gameDate: games.gameDate })
    .from(games)
    .where(gameWhere);
  const scopeIds = leagueGames
    .filter((g) => !yearPrefix || g.gameDate?.startsWith(yearPrefix))
    .map((g) => g.id);

  const yearOptions = Array.from(
    new Set(leagueGames.map((g) => g.gameDate?.slice(0, 4)).filter(Boolean) as string[]),
  )
    .sort()
    .reverse();

  if (scopeIds.length === 0) {
    return {
      players: [],
      totalGames: 0,
      minGamesToQualify: 0,
      leagueId: effectiveLeagueId,
      leagueOptions,
      yearOptions,
    };
  }

  const rows = await db
    .select({
      gameId: gameStats.gameId,
      playerId: gameStats.playerId,
      firstName: players.firstName,
      lastName: players.lastName,
      avatarUrl: players.avatarUrl,
      teamAName: games.teamAName,
      teamBName: games.teamBName,
      side: gameRoster.side,
      scoreA: games.scoreA,
      scoreB: games.scoreB,
      winTeam: games.winTeam,
      minutes: gameStats.minutes,
      points: gameStats.points,
      rebounds: gameStats.rebounds,
      oreb: gameStats.oreb,
      dreb: gameStats.dreb,
      assists: gameStats.assists,
      steals: gameStats.steals,
      blocks: gameStats.blocks,
      turnovers: gameStats.turnovers,
      fouls: gameStats.fouls,
      fgm: gameStats.fgm,
      fga: gameStats.fga,
      tpm: gameStats.tpm,
      tpa: gameStats.tpa,
      ftm: gameStats.ftm,
      fta: gameStats.fta,
    })
    .from(gameStats)
    .innerJoin(players, eq(players.id, gameStats.playerId))
    .innerJoin(games, eq(games.id, gameStats.gameId))
    .leftJoin(
      gameRoster,
      and(
        eq(gameRoster.gameId, gameStats.gameId),
        eq(gameRoster.playerId, gameStats.playerId),
      ),
    )
    .where(inArray(gameStats.gameId, scopeIds));

  const gamesWithStats = new Set<string>();
  const agg = new Map<
    string,
    StatLine & {
      _games: Set<string>;
      _teams: Map<string, number>;
      _w: number;
      _l: number;
    }
  >();
  for (const r of rows) {
    gamesWithStats.add(r.gameId);
    let s = agg.get(r.playerId);
    if (!s) {
      s = {
        id: r.playerId,
        firstName: r.firstName,
        lastName: r.lastName,
        avatarUrl: r.avatarUrl,
        team: null,
        gp: 0,
        pts: 0,
        reb: 0,
        oreb: 0,
        dreb: 0,
        ast: 0,
        stl: 0,
        blk: 0,
        tov: 0,
        pf: 0,
        fgm: 0,
        fga: 0,
        tpm: 0,
        tpa: 0,
        ftm: 0,
        fta: 0,
        ppg: 0,
        rpg: 0,
        apg: 0,
        spg: 0,
        bpg: 0,
        fgPct: null,
        tpPct: null,
        ftPct: null,
        power: 0,
        qualified: false,
        _games: new Set<string>(),
        _teams: new Map<string, number>(),
        _w: 0,
        _l: 0,
      };
      agg.set(r.playerId, s);
    }
    s._games.add(r.gameId);
    const teamName =
      r.side === "A" ? r.teamAName : r.side === "B" ? r.teamBName : null;
    if (teamName) s._teams.set(teamName, (s._teams.get(teamName) ?? 0) + 1);
    // Win/loss attribution for this player's side in this game.
    if (r.side === "A" || r.side === "B") {
      const decided =
        r.winTeam ??
        (r.scoreA !== null && r.scoreB !== null
          ? r.scoreA > r.scoreB
            ? "A"
            : r.scoreB > r.scoreA
              ? "B"
              : "Tie"
          : null);
      if (decided === "A" || decided === "B") {
        if (decided === r.side) s._w++;
        else s._l++;
      }
    }
    s.pts += n(r.points);
    s.reb += n(r.rebounds);
    s.oreb += n(r.oreb);
    s.dreb += n(r.dreb);
    s.ast += n(r.assists);
    s.stl += n(r.steals);
    s.blk += n(r.blocks);
    s.tov += n(r.turnovers);
    s.pf += n(r.fouls);
    s.fgm += n(r.fgm);
    s.fga += n(r.fga);
    s.tpm += n(r.tpm);
    s.tpa += n(r.tpa);
    s.ftm += n(r.ftm);
    s.fta += n(r.fta);
  }

  // A player qualifies for a BDL rating by appearing in ≥30% of the league's
  // games that have a stats record.
  const totalGames = gamesWithStats.size;
  const minGamesToQualify = gamesToQualify(totalGames);

  const out: StatLine[] = [];
  for (const { _games, _teams, _w, _l, ...s } of agg.values()) {
    const gp = _games.size;
    const per = (v: number) => (gp > 0 ? v / gp : 0);
    const pctOf = (m: number, a: number) => (a > 0 ? (m / a) * 100 : null);
    // Most-frequent team across this player's statted games.
    let team: string | null = null;
    let best = 0;
    for (const [name, count] of _teams) {
      if (count > best) {
        best = count;
        team = name;
      }
    }
    // BDL Power Score: production × efficiency × winning × sample.
    const tovpg = per(s.tov);
    const base =
      per(s.pts) +
      1.5 * per(s.reb) +
      1.5 * per(s.ast) +
      2.5 * per(s.stl) +
      2.5 * per(s.blk) -
      1.0 * tovpg;
    const tsDenom = s.fga + 0.44 * s.fta;
    const ts = tsDenom > 0 ? s.pts / (2 * tsDenom) : null;
    const eff = ts !== null ? 0.6 + 0.8 * ts : 1.0;
    const decided = _w + _l;
    const winPct = decided > 0 ? _w / decided : null;
    const win = winPct !== null ? 0.8 + 0.4 * winPct : 1.0;
    const conf = gp > 0 ? gp / (gp + 2) : 0;
    // Raw (unscaled) power. Anchored to a 50-point league average in a second
    // pass below, so the score reads like a rating without min/max volatility.
    const raw = base * eff * win * conf;

    out.push({
      ...s,
      team,
      gp,
      ppg: per(s.pts),
      rpg: per(s.reb),
      apg: per(s.ast),
      spg: per(s.stl),
      bpg: per(s.blk),
      fgPct: pctOf(s.fgm, s.fga),
      tpPct: pctOf(s.tpm, s.tpa),
      ftPct: pctOf(s.ftm, s.fta),
      power: raw, // placeholder — rescaled to the 50-point anchor below
      qualified: gp > 0 && minGamesToQualify > 0 && gp >= minGamesToQualify,
    });
  }

  // Anchor the (filtered) league average to 50: a typical player ≈ 50, strong
  // ≈ 75, elite ≈ 90–100+. Linear, so it never caps and a standout season can
  // exceed 100; floored at 0 so weak lines never go negative. Centering on the
  // mean (not min/max) keeps a player's number driven by their own production.
  // Anchor over every player with a game so the ~50 average stays stable and
  // familiar (a typical player ≈ 50, stars 90–100+). Qualification only gates
  // who appears in the ranking vs. the Qualifying list — it does not rescale.
  const raws = out.filter((p) => p.gp > 0).map((p) => p.power);
  const meanRaw = raws.length
    ? raws.reduce((a, b) => a + b, 0) / raws.length
    : 0;
  for (const p of out) {
    p.power =
      meanRaw > 0
        ? Math.max(0, Math.round((50 * p.power) / meanRaw * 10) / 10)
        : 0;
  }

  out.sort((a, b) => b.power - a.power || b.ppg - a.ppg);

  return {
    players: out,
    totalGames,
    minGamesToQualify,
    leagueId: effectiveLeagueId,
    leagueOptions,
    yearOptions,
  };
}
