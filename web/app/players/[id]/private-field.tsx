"use client";

import { useState } from "react";

/** One of your own private details, hidden until you ask to see it. */
export function PrivateField({ label, value }: { label: string; value: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-[color:var(--text-2)]">{label}</span>
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-semibold num">{shown ? value : "••••••••"}</span>
        <button
          type="button"
          aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`}
          onClick={() => setShown((v) => !v)}
          className="-my-2 -mr-2 h-9 shrink-0 cursor-pointer rounded-[8px] px-2 text-[13px] font-semibold text-[color:var(--brand-ink)] hover:underline"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </span>
    </div>
  );
}
