import { eq } from "drizzle-orm";
import { TopBar } from "@/components/bdl/top-bar";
import { ContextHeader } from "@/components/bdl/context-header/context-header";
import { PageFrame } from "@/components/bdl/page-frame";
import { MobileBottomBar } from "@/components/bdl/mobile-bottom-bar";
import { getLeaderboard } from "@/lib/queries/leaderboard";
import { readSession } from "@/lib/auth/session";
import { getViewCaps } from "@/lib/auth/view";
import {
  getMyMemberLeagueIds,
  getMyCommissionerLeagueIds,
} from "@/lib/auth/perms";
import { db, leagues } from "@/lib/db";
import { pickSeason } from "@/lib/season";
import { LeaderboardView } from "./leaderboard-view";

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
export const metadata = { title: "Leaderboard · BDL" };

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ league?: string; year?: string }>;
}) {
  const sp = await searchParams;

  // Scope the leaderboard to the viewer's leagues unless they're in
  // admin view. Player view + commissioner view both see only the
  // leagues they're personally connected to (member or commissioner).
  // For unsigned-in viewers or signed-in users without league access,
  // fall back to the CPA League as the public example.
  const session = await readSession();
  const meId = session?.playerId ?? null;
  const caps = await getViewCaps(session);
  let scopeLeagueIds: string[] | null = null;
  let isExample = false;
  if (caps.view !== "admin") {
    const [memberIds, commishIds] = await Promise.all([
      getMyMemberLeagueIds(session),
      getMyCommissionerLeagueIds(session),
    ]);
    scopeLeagueIds = Array.from(new Set([...memberIds, ...commishIds]));
    if (scopeLeagueIds.length === 0) {
      const exampleId = await getExampleLeagueId();
      if (exampleId) {
        scopeLeagueIds = [exampleId];
        isExample = true;
      }
    }
  }

  const year = pickSeason(sp.year);
  const data = await getLeaderboard({
    leagueId: sp.league || null,
    year,
    scopeLeagueIds,
  });

  return (
    <>
      <TopBar active="/leaderboard" />
      <PageFrame>
        <ContextHeader />
        <LeaderboardView
          data={data}
          year={year}
          meId={meId}
          isExample={isExample}
          signedIn={!!session}
        />
      </PageFrame>
      <MobileBottomBar active="leaderboard" />
    </>
  );
}
