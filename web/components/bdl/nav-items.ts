import type { View } from "@/lib/auth/view";

export type NavItem = {
  label: string;
  href: string;
  views: View[];
  /** Hide from guests (no session). Profile-oriented surfaces. */
  signedInOnly?: boolean;
  /** Small badge after the label, e.g. "new". */
  badge?: string;
};

/** What the nav renderers actually consume — no gating fields. */
export type NavLink = { label: string; href: string; badge?: string };

// Primary nav — the few things most people want; the context switcher
// (under the bar) handles which league/team is active.
export const PRIMARY_NAV: NavItem[] = [
  { label: "Home", href: "/home", views: ["player", "commissioner", "admin"], signedInOnly: true },
  { label: "Games", href: "/games", views: ["player", "commissioner", "admin"] },
  { label: "Stats", href: "/stats", views: ["player", "commissioner", "admin"] },
  { label: "Leaderboard", href: "/leaderboard", views: ["player", "commissioner", "admin"] },
  { label: "Players", href: "/players", views: ["player", "commissioner", "admin"] },
  { label: "Discover", href: "/discover", views: ["player", "commissioner", "admin"] },
  { label: "Manage", href: "/manage", views: ["player", "commissioner", "admin"], signedInOnly: true },
];

/**
 * The nav a given viewer is allowed to see. Single source of truth for the
 * desktop top bar and the mobile drawer, so the two can't drift apart.
 */
export function visibleNav(view: View, isSignedIn: boolean) {
  const canSee = (i: NavItem) =>
    i.views.includes(view) && (isSignedIn || !i.signedInOnly);
  const plain = (i: NavItem): NavLink => ({
    label: i.label,
    href: i.href,
    badge: i.badge,
  });
  return PRIMARY_NAV.filter(canSee).map(plain);
}
