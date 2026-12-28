"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  castPlayerGrade,
  clearPlayerGrade,
} from "@/lib/actions/player-grades";
import type {
  GradeKey,
  PlayerGradeAggregate,
} from "@/lib/queries/player-grades";
import { GRADE_PALETTE, GradePill } from "@/components/bdl/grade-pill-color";

const VOTABLE: GradeKey[] = [
  "Novice",
  "Intermediate",
  "Advanced",
  "Game Changer",
  "Pro",
];

export function GradePanel({
  targetId,
  leagueId,
  leagueName,
  agg,
  adminLevel,
}: {
  targetId: string;
  /** League the vote is being cast in. The action validates voter +
   *  target are both members of this league. */
  leagueId: string;
  /** Pretty name for the active vote-context league, rendered as
   *  context so the voter knows which league this grade applies to. */
  leagueName: string;
  agg: PlayerGradeAggregate;
  /** Admin-set baseline for THIS league (per-league override, or the
   *  global level as seed). Used as the displayed grade when no
   *  peer/commissioner votes exist yet. */
  adminLevel: GradeKey | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<GradeKey | "">(agg.myVote ?? "");

  const onSubmit = (formData: FormData) => {
    setError(null);
    start(async () => {
      const res = await castPlayerGrade(formData);
      if (res.ok) router.refresh();
      else setError(res.error);
    });
  };

  const onClear = () => {
    setError(null);
    start(async () => {
      const res = await clearPlayerGrade(targetId, leagueId);
      if (res.ok) {
        setPick("");
        router.refresh();
      } else setError(res.error);
    });
  };

  const totalVotes = agg.peerCount + agg.commissionerCount;
  const displayGrade = agg.crowdGrade ?? adminLevel;

  return (
    <section className="flex flex-col gap-4 rounded-[16px] bg-[color:var(--surface)] p-5 max-sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-[14px] font-bold">Player grade</h2>
        <Link
          href="/grades?context=player"
          className="-my-2 inline-flex h-9 items-center text-[13px] font-semibold text-[color:var(--brand-ink)] hover:underline"
        >
          About grades
        </Link>
      </div>

      <div className="flex flex-col items-start gap-2.5">
        {displayGrade ? (
          <GradePill grade={displayGrade} size="lg" />
        ) : (
          <span className="text-[20px] font-extrabold leading-none tracking-[-0.02em] text-[color:var(--text-3)]">
            Not graded yet
          </span>
        )}
        <p className="m-0 text-[13px] leading-relaxed text-[color:var(--text-2)]">
          {totalVotes > 0
            ? `From ${totalVotes} anonymous ${totalVotes === 1 ? "vote" : "votes"} in ${leagueName}.`
            : adminLevel
              ? `Set by an admin. No votes in ${leagueName} yet.`
              : `No votes in ${leagueName} yet.`}
        </p>
      </div>

      {agg.canVote && (
        <form action={onSubmit} className="flex flex-col gap-3">
          <input type="hidden" name="targetId" value={targetId} />
          <input type="hidden" name="leagueId" value={leagueId} />
          <input type="hidden" name="grade" value={pick} />
          <div role="group" aria-label="Your grade" className="flex flex-col gap-2">
            <span aria-hidden className="text-[13px] font-semibold">
              Your grade
            </span>
            <div className="flex flex-wrap gap-2">
              {VOTABLE.map((g) => {
                const active = pick === g;
                const p = GRADE_PALETTE[g];
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setPick(g)}
                    className="h-9 cursor-pointer rounded-full px-3 text-[13px] font-semibold transition-colors"
                    style={
                      active
                        ? { background: p.text, color: "white" }
                        : { background: p.bg, color: p.text }
                    }
                    aria-pressed={active}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={pending || pick === "" || pick === agg.myVote}
              className="h-11 cursor-pointer rounded-[12px] bg-[color:var(--brand)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--brand-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Saving…" : agg.myVote ? "Update grade" : "Submit grade"}
            </button>
            {agg.myVote && (
              <button
                type="button"
                onClick={onClear}
                disabled={pending}
                className="h-11 cursor-pointer rounded-[12px] px-3 text-[13px] font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text)] disabled:opacity-50"
              >
                Clear
              </button>
            )}
          </div>
          {error && (
            <p
              role="alert"
              className="m-0 rounded-[8px] bg-[color:var(--down-soft)] px-3 py-2 text-[13px] text-[color:var(--down)]"
            >
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
