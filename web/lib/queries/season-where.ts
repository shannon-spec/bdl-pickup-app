import { sql, type SQL } from "drizzle-orm";
import { games } from "@/lib/db";

/** The same test as `inSeason`, for a query's where clause. */
export const seasonWhere = (season: string): SQL | undefined =>
  season === "all"
    ? undefined
    : sql`${games.gameDate}::text LIKE ${`${season}-%`}`;
