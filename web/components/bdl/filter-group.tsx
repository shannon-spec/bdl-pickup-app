import Link from "next/link";

export type FilterItem = {
  key: string;
  label: string;
  href: string;
  active: boolean;
  count?: number;
};

/** A row of link pills where one is active. Matches the Stats page filters. */
export function FilterGroup({ label, items }: { label: string; items: FilterItem[] }) {
  return (
    <nav
      aria-label={label}
      className="flex max-w-full gap-1 overflow-x-auto rounded-[12px] bg-[color:var(--surface)] p-1 [scrollbar-width:none]"
    >
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          scroll={false}
          aria-current={i.active ? "true" : undefined}
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-[13px] font-semibold transition-colors ${
            i.active
              ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-ink)]"
              : "text-[color:var(--text-2)] hover:text-[color:var(--text)]"
          }`}
        >
          {i.label}
          {i.count !== undefined && <span className="font-medium num">{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
