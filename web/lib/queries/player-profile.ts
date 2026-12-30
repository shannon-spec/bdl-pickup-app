import { cache } from "react";
import { and, asc, eq, inArray } from "drizzle-orm";
import { decryptPlayerPii } from "@/lib/crypto/player";
import {
  db,
  players,
  leagues,
  leaguePlayers,
  games,
  gameRoster,
  gameStats,
  type Player,
} from "@/lib/db";
import { computeAwards, type Award } from "@/components/bdl/awards";
import { inSeason, seasonOptions } from "@/lib/season";
import { getLeaderboard } from "@/lib/queries/leaderboard";
import {
  getLeaguePlayerStats,
  STATS_START_DATE,
  type StatLine,
} from "@/lib/queries/player-stats";

export type GameResult = "W" | "L" | "T";

/** 1-indexed place among `of` ranked players. Equal values share a place. */
export type Place = { place: number; of: number };

export type PlayerLeagueStat = {
  leagueId: string;
  leagueName: string;
  wins: number;
  losses: number;
  /** Null until the player has a decided game. */
  pct: number | null;
  /** Same ranking and minimum games as the Leaderboard page. */
  pctPlace: Place | null;
  /** Games needed for a win % ranking. */
  minGames: number;
  played: number;
  leagueGames: number;
  playedPct: number | null;
  playedPlace: Place | null;
  gameWinners: number;
  streak: { result: "W" | "L"; count: number } | null;
  /** Up to ten most recent results, oldest first. */
  form: GameResult[];
};

export type GameLogRow = {
  id: string;
  date: string | null;
  leagueId: string | null;
  /** League or tournament name. */
  eventName: string | null;
  opName: string;
  result: GameResult;
  myScore: number | null;
  opScore: number | null;
  /** Null when no box score was entered for the player. */
  box: {
    pts: number;
    reb: number;
    ast: number;
    stl: number;
    blk: number;
    tpm: number;
    fgm: number;
    fga: number;
  } | null;
};

export type PlayerProfile = {
  player: Player;
  byLeague: PlayerLeagueStat[];
  /** The season's completed games, newest first, tournaments included. */
  gameLog: GameLogRow[];
  /** Seasons to pick from, newest first. */
  seasons: string[];
};

type GameRow = typeof games.$inferSelect;

const winnerOf = (g: GameRow): "A" | "B" | "Tie" | null => {
  if (g.winTeam) return g.winTeam;
  if (g.scoreA === null || g.scoreB === null) return null;
  return g.scoreA > g.scoreB ? "A" : g.scoreB > g.scoreA ? "B" : "Tie";
};

/** Place of `mine` among `values`, highest first. */
const placeOf = (mine: number, values: number[]): Place => ({
  place: 1 + values.filter((v) => v > mine).length,
  of: values.length,
});

/** Cached per request so page metadata and the page share one lookup. */
export const getProfilePlayer = cache(
  async (playerId: string): Promise<Player | null> => {
    const [raw] = await db
      .select()
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);
    // Decrypt PII fields (cell, email, birthday) once at the read
    // boundary so the rest of the app can use plain values.
    return raw ? decryptPlayerPii(raw) : null;
  },
);

export async function getPlayerProfile(
  playerId: string,
  /** A year, or "all". */
  season: string,
): Promise<PlayerProfile | null> {
  const player = await getProfilePlayer(playerId);
  if (!player) return null;

  const [rosterRows, statRows, myLeagues] = await Promise.all([
    db
      .select({ side: gameRoster.side, game: games })
      .from(gameRoster)
      .innerJoin(games, eq(games.id, gameRoster.gameId))
      .where(
        and(
          eq(gameRoster.playerId, playerId),
          inArray(gameRoster.side, ["A", "B"]),
        ),
      ),
    db.select().from(gameStats).where(eq(gameStats.playerId, playerId)),
    db
      .select({ id: leagues.id, name: leagues.name })
      .from(leagues)
      .innerJoin(leaguePlayers, eq(leaguePlayers.leagueId, leagues.id))
      .where(eq(leaguePlayers.playerId, playerId))
      .orderBy(asc(leagues.name)),
  ]);
  const statByGame = new Map(statRows.map((s) => [s.gameId, s]));

  const newestFirst = (a: GameRow, b: GameRow) =>
    (b.gameDate ?? "").localeCompare(a.gameDate ?? "") ||
    (b.gameTime ?? "").localeCompare(a.gameTime ?? "");

  const allGames: GameLogRow[] = [];
  for (const { side, game: g } of [...rosterRows].sort((a, b) =>
    newestFirst(a.game, b.game),
  )) {
    const winner = winnerOf(g);
    if (!winner) continue;
    const s = statByGame.get(g.id);
    allGames.push({
      id: g.id,
      date: g.gameDate,
      leagueId: g.leagueId,
      eventName: g.leagueName ?? g.tournamentName,
      opName: side === "A" ? g.teamBName : g.teamAName,
      result: winner === "Tie" ? "T" : winner === side ? "W" : "L",
      myScore: side === "A" ? g.scoreA : g.scoreB,
      opScore: side === "A" ? g.scoreB : g.scoreA,
      box: s
        ? {
            pts: s.points ?? 0,
            reb: s.rebounds ?? 0,
            ast: s.assists ?? 0,
            stl: s.steals ?? 0,
            blk: s.blocks ?? 0,
            tpm: s.tpm ?? 0,
            fgm: s.fgm ?? 0,
            fga: s.fga ?? 0,
          }
        : null,
    });
  }

  const gameLog = allGames.filter((g) => inSeason(g.date, season));
  const seasons = seasonOptions(
    allGames.map((g) => g.date?.slice(0, 4)).filter((y): y is string => !!y),
  );

  const byLeague = await Promise.all(
    myLeagues.map(async (l): Promise<PlayerLeagueStat> => {
      // Reuse the leaderboard so a player's numbers and places always
      // match what that page shows.
      const board = await getLeaderboard({
        leagueId: l.id,
        year: season,
        scopeLeagueIds: [l.id],
      });
      const me = board.players.find((p) => p.id === playerId);
      const played = me?.gamesPlayed ?? 0;
      const decided = me ? me.wins + me.losses : 0;

      const results = gameLog
        .filter((g) => g.leagueId === l.id)
        .map((g) => g.result);
      const last = results[0];
      let count = 0;
      while (count < results.length && results[count] === last) count++;

      return {
        leagueId: l.id,
        leagueName: l.name,
        wins: me?.wins ?? 0,
        losses: me?.losses ?? 0,
        pct: me && decided > 0 ? me.pct : null,
        pctPlace: me?.qualified
          ? placeOf(me.pct, board.players.filter((p) => p.qualified).map((p) => p.pct))
          : null,
        minGames: board.minGames,
        played,
        leagueGames: board.totalCompleted,
        playedPct:
          board.totalCompleted > 0 ? (played / board.totalCompleted) * 100 : null,
        playedPlace:
          played > 0
            ? placeOf(
                played,
                board.players.map((p) => p.gamesPlayed).filter((n) => n > 0),
              )
            : null,
        gameWinners: me?.gameWinnerCount ?? 0,
        streak: last === "W" || last === "L" ? { result: last, count } : null,
        form: results.slice(0, 10).reverse(),
      };
    }),
  );

  return { player, byLeague, gameLog, seasons };
}

export type SeasonStat = {
  key: string;
  label: string;
  /** Spelled-out name for tooltips and screen readers. */
  name: string;
  text: string;
  place: Place | null;
  /** Supporting line: best game, or makes and attempts. */
  note: string | null;
};

export type SeasonStats = {
  line: StatLine;
  ratingPlace: Place | null;
  /** Box scores needed to be ranked. */
  minGames: number;
  /** League games that have a box score. */
  trackedGames: number;
  awards: Award[];
  stats: SeasonStat[];
};

/**
 * A player's box-score averages in one league and season, with their place among ranked
 * players. Same numbers and qualifying rule as the Stats page. Null when the
 * player has no box scores there.
 */
export async function getPlayerSeasonStats(
  playerId: string,
  leagueId: string,
  gameLog: GameLogRow[],
  season: string,
): Promise<SeasonStats | null> {
  const data = await getLeaguePlayerStats({
    leagueId,
    year: season,
    scopeLeagueIds: [leagueId],
  });
  const line = data.players.find((p) => p.id === playerId);
  if (!line) return null;

  const ranked = data.players.filter((p) => p.qualified);
  const boxes = gameLog.flatMap((g) =>
    g.leagueId === leagueId && g.box && (g.date ?? "") >= STATS_START_DATE
      ? [g.box]
      : [],
  );
  const best = (key: "pts" | "reb" | "ast" | "stl" | "blk" | "tpm") =>
    boxes.length > 0 ? `High ${Math.max(...boxes.map((b) => b[key]))}` : null;

  const stat = (
    key: string,
    label: string,
    name: string,
    value: (p: StatLine) => number | null,
    note: string | null,
    percent = false,
  ): SeasonStat => {
    const v = value(line);
    return {
      key,
      label,
      name,
      text: v === null ? "–" : percent ? `${Math.round(v)}%` : v.toFixed(1),
      place:
        line.qualified && v !== null && v > 0
          ? placeOf(v, ranked.map((p) => value(p) ?? 0))
          : null,
      note,
    };
  };

  return {
    line,
    ratingPlace: line.qualified
      ? placeOf(line.power, ranked.map((p) => p.power))
      : null,
    minGames: data.minGamesToQualify,
    trackedGames: data.totalGames,
    awards: computeAwards(ranked).get(playerId) ?? [],
    stats: [
      stat("pts", "PTS", "Points per game", (p) => p.ppg, best("pts")),
      stat("reb", "REB", "Rebounds per game", (p) => p.rpg, best("reb")),
      stat("ast", "AST", "Assists per game", (p) => p.apg, best("ast")),
      stat("stl", "STL", "Steals per game", (p) => p.spg, best("stl")),
      stat("blk", "BLK", "Blocks per game", (p) => p.bpg, best("blk")),
      stat("tpm", "3PM", "Threes made per game", (p) => (p.gp > 0 ? p.tpm / p.gp : 0), best("tpm")),
      stat("fg", "FG%", "Field goal percentage", (p) => p.fgPct, line.fga > 0 ? `${line.fgm}–${line.fga}` : null, true),
      stat("tp", "3P%", "Three-point percentage", (p) => p.tpPct, line.tpa > 0 ? `${line.tpm}–${line.tpa}` : null, true),
    ],
  };
}
