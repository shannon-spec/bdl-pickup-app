"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  BarChart3,
  CalendarDays,
  Compass,
  Dumbbell,
  Handshake,
  Home,
  LogOut,
  Mail,
  Menu,
  Settings,
  Shield,
  SlidersHorizontal,
  Trophy,
  User,
  Users2,
  X,
} from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "@/lib/utils";

type Item = { label: string; href: string; badge?: string };

/** Icons keyed by route so the server component can keep passing plain data. */
const ICONS: Record<string, React.ReactNode> = {
  "/home": <Home size={17} />,
  "/discover": <Compass size={17} />,
  "/leaderboard": <Trophy size={17} />,
  "/training": <Dumbbell size={17} />,
  "/manage": <SlidersHorizontal size={17} />,
  "/games": <CalendarDays size={17} />,
  "/players": <Users2 size={17} />,
  "/stats": <BarChart3 size={17} />,
  "/activity": <Activity size={17} />,
  "/sponsor": <Handshake size={17} />,
  "/leagues": <Shield size={17} />,
  "/admin/commissioners": <Shield size={17} />,
};

/**
 * Hamburger + slide-in drawer (mobile only). The top bar hides its nav
 * below `sm`, so this is the only way to reach anything past the five
 * slots in the bottom bar.
 */
export function MobileNav({
  primary,
  more,
  active,
  isSignedIn,
  isAdmin,
  profileHref,
  unreadCount,
  signOutAction,
  className,
}: {
  primary: Item[];
  more: Item[];
  active?: string;
  isSignedIn: boolean;
  isAdmin: boolean;
  /** The viewer's own player page, or null for accounts without one. */
  profileHref: string | null;
  unreadCount: number;
  signOutAction: () => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  // Close on Escape, and freeze the page behind the drawer while it's open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Every row here is a dead end for someone who can't reach it: /messages
  // bounces guests to /login and /settings is admin-only.
  const account: Item[] = [
    ...(isSignedIn ? [{ label: "Message Center", href: "/messages" }] : []),
    ...(profileHref ? [{ label: "My Profile", href: profileHref }] : []),
    ...(isSignedIn ? [{ label: "Account", href: "/account" }] : []),
    ...(isAdmin ? [{ label: "Settings", href: "/settings" }] : []),
    ...(isAdmin ? [{ label: "Admin", href: "/admin" }] : []),
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        className={cn(
          "sm:hidden relative inline-flex items-center justify-center",
          "w-[34px] h-[34px] rounded-[var(--r-lg)]",
          className,
        )}
      >
        <Menu size={18} />
      </button>

      {/* Portaled to <body>: the top bar is a stacking context at
          `--z-sticky`, so a drawer rendered inside it would sit *below*
          the mobile bottom bar no matter how high its own z-index goes. */}
      {open && createPortal(
        <div className="sm:hidden fixed inset-0 z-[var(--z-modal)]">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 w-full h-full bg-black/45 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className={cn(
              "absolute inset-y-0 right-0 w-[86%] max-w-[330px]",
              "flex flex-col overflow-hidden",
              "bg-[color:var(--surface)] border-l border-[color:var(--hairline-2)]",
              "shadow-[-12px_0_40px_rgba(0,0,0,.28)]",
            )}
            style={{
              paddingTop: "var(--safe-top)",
              paddingBottom: "var(--safe-bottom)",
            }}
          >
            <div className="shrink-0 flex items-center justify-between h-[64px] px-4 border-b border-[color:var(--hairline)]">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[color:var(--text-3)]">
                Menu
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className={cn(
                  "inline-flex items-center justify-center w-[34px] h-[34px] rounded-[var(--r-lg)]",
                  "border border-[color:var(--hairline-2)] bg-[color:var(--surface)]",
                  "text-[color:var(--text-2)] hover:text-[color:var(--text)] transition-colors",
                )}
              >
                <X size={17} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 py-3">
              <Section
                heading="Navigate"
                items={primary}
                active={active}
                onNavigate={() => setOpen(false)}
              />
              <Section
                heading="More"
                items={more}
                active={active}
                onNavigate={() => setOpen(false)}
              />
              <Section
                heading="You"
                items={account}
                active={active}
                unreadCount={unreadCount}
                onNavigate={() => setOpen(false)}
              />
            </div>

            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-t border-[color:var(--hairline)]">
              <ThemeToggle />
              {isSignedIn ? (
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className={cn(
                      "inline-flex items-center gap-2 h-[34px] px-3 rounded-[var(--r-lg)]",
                      "border border-[color:var(--hairline-2)] bg-[color:var(--surface)]",
                      "text-[12px] font-bold uppercase tracking-[0.06em]",
                      "text-[color:var(--text-2)] hover:text-[color:var(--text)] transition-colors",
                    )}
                  >
                    <LogOut size={15} />
                    Sign out
                  </button>
                </form>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className={cn(
                    "inline-flex items-center h-[34px] px-3 rounded-[var(--r-lg)]",
                    "bg-[color:var(--brand)] text-white",
                    "text-[12px] font-bold uppercase tracking-[0.06em]",
                  )}
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function Section({
  heading,
  items,
  active,
  unreadCount = 0,
  onNavigate,
}: {
  heading: string;
  items: Item[];
  active?: string;
  unreadCount?: number;
  onNavigate: () => void;
}) {
  if (!items.length) return null;
  return (
    <div className="mb-4 last:mb-0">
      <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--text-3)]">
        {heading}
      </div>
      {items.map((i) => {
        const isActive = i.href === active;
        const showUnread = i.href === "/messages" && unreadCount > 0;
        return (
          <Link
            key={i.href}
            href={i.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 px-3 h-[44px] rounded-[10px] text-[14px] font-semibold transition-colors",
              isActive
                ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-ink)]"
                : "text-[color:var(--text-2)] active:bg-[color:var(--surface-2)]",
            )}
          >
            <span className="shrink-0 opacity-80">
              {ICONS[i.href] ?? <FallbackIcon href={i.href} />}
            </span>
            <span className="flex-1 truncate">{i.label}</span>
            {i.badge && (
              <span className="inline-flex items-center h-[15px] px-1.5 rounded-full bg-[color:var(--brand-soft)] text-[color:var(--brand-ink)] text-[8.5px] font-bold uppercase tracking-[0.06em]">
                {i.badge}
              </span>
            )}
            {showUnread && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[color:var(--brand)] text-white text-[10px] font-bold">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/** Account rows and any future route without an entry in ICONS. */
function FallbackIcon({ href }: { href: string }) {
  if (href === "/messages") return <Mail size={17} />;
  if (href === "/admin") return <Shield size={17} />;
  if (href === "/settings") return <Settings size={17} />;
  return <User size={17} />;
}
