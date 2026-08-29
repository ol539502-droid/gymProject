"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ACHIEVEMENT_BY_ID } from "@/lib/achievements";
import { buildRecommendations } from "@/lib/recommendations";
import { currentStreak, greeting } from "@/lib/stats";
import { useStore } from "./store";
import { Icon, Logo, type IconName } from "./icons";
import { Button, Chip, Modal, Toaster, cn } from "./ui";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

const PRIMARY_NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "home" },
  { href: "/plan", label: "Weekly Plan", icon: "calendar" },
  { href: "/exercises", label: "Exercise Library", icon: "library" },
  { href: "/assistant", label: "AI Coach", icon: "chat" },
];

const TRACK_NAV: NavItem[] = [
  { href: "/progress", label: "Progress", icon: "trending" },
  { href: "/nutrition", label: "Nutrition", icon: "nutrition" },
  { href: "/recovery", label: "Recovery", icon: "heart" },
  { href: "/goals", label: "Goals", icon: "target" },
  { href: "/achievements", label: "Achievements", icon: "trophy" },
];

const ACCOUNT_NAV: NavItem[] = [
  { href: "/profile", label: "Profile", icon: "user" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

const MOBILE_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/plan", label: "Plan", icon: "calendar" },
  { href: "/nutrition", label: "Food", icon: "nutrition" },
  { href: "/progress", label: "Progress", icon: "trending" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* ------------------------------------------------------------------ */
/* Achievement celebration                                             */
/* ------------------------------------------------------------------ */

function Celebration() {
  const { state, markAchievementsSeen } = useStore();
  const unseen = state.achievements.filter((a) => !a.seen);
  const [index, setIndex] = useState(0);

  if (!unseen.length) return null;

  // Clamp rather than resetting via an effect — a new batch of unlocks can
  // arrive while this is open, and an effect would cause a cascading render.
  const safeIndex = Math.min(index, unseen.length - 1);
  const current = ACHIEVEMENT_BY_ID[unseen[safeIndex]?.id];
  if (!current) return null;

  const next = () => {
    if (safeIndex < unseen.length - 1) setIndex(safeIndex + 1);
    else {
      setIndex(0);
      markAchievementsSeen();
    }
  };

  const tierColor =
    current.tier === "gold" ? "var(--primary)" : current.tier === "silver" ? "var(--s3)" : "var(--s4)";

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-6">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={next} />
      <div className="panel panel-hi grain relative z-10 w-full max-w-sm overflow-hidden p-8 text-center animate-pop">
        {/* Radiating burst behind the medal */}
        <div
          className="pointer-events-none absolute left-1/2 top-16 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full animate-glow"
          style={{ background: `radial-gradient(circle, ${tierColor}33, transparent 68%)` }}
        />
        <div
          className="relative mx-auto grid h-20 w-20 place-items-center rounded-2xl"
          style={{ background: tierColor, color: "var(--primary-ink)" }}
        >
          <Icon name="medal" size={38} />
        </div>
        <div className="eyebrow mt-6" style={{ color: tierColor }}>
          Achievement unlocked
        </div>
        <h3 className="display mt-2 text-2xl">{current.name}</h3>
        <p className="mt-2 text-sm text-muted">{current.description}</p>
        <Button variant="primary" size="lg" className="mt-6 w-full" onClick={next}>
          {safeIndex < unseen.length - 1 ? `Next (${unseen.length - safeIndex - 1} more)` : "Nice"}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

function NotificationBell() {
  const { state, dismissRec } = useStore();
  const [open, setOpen] = useState(false);

  const items = useMemo(() => {
    if (!state.profile) return [];
    return buildRecommendations(state).slice(0, 8);
  }, [state]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={`Notifications (${items.length})`}
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:text-text"
      >
        <Icon name="bell" size={17} />
        {items.length > 0 && (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary-dim px-1 text-[10px] font-bold text-primary-ink">
            {items.length}
          </span>
        )}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications"
        sub="Everything here is generated from your own training, food, and recovery data."
      >
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">Nothing needs your attention right now.</p>
        ) : (
          <div className="space-y-2.5">
            {items.map((r) => (
              <div key={r.id} className="rounded-xl border border-line bg-surface-2 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{r.title}</div>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted">{r.why}</p>
                  </div>
                  <button
                    onClick={() => dismissRec(r.id)}
                    aria-label="Dismiss"
                    className="shrink-0 text-faint transition-colors hover:text-text"
                  >
                    <Icon name="x" size={14} />
                  </button>
                </div>
                {r.action && (
                  <Link
                    href={r.action.href}
                    onClick={() => setOpen(false)}
                    className="mt-2.5 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
                  >
                    {r.action.label}
                    <Icon name="right" size={13} />
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */

function NavSection({ items, label, pathname }: { items: NavItem[]; label?: string; pathname: string }) {
  return (
    <div>
      {label && <div className="eyebrow mb-2 px-3">{label}</div>}
      <nav className="space-y-0.5">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
                "transition-[background-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-snap)]",
                "active:scale-[0.98]",
                active
                  ? "bg-primary-soft font-semibold text-primary"
                  : "text-muted hover:translate-x-0.5 hover:bg-surface-2 hover:text-text",
              )}
            >
              {active && (
                <span className="absolute left-0 h-5 w-[3px] -translate-x-1 rounded-full bg-primary enter-fade" />
              )}
              <Icon name={item.icon} size={18} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, hydrated, toasts, dismissToast } = useStore();
  const [moreOpen, setMoreOpen] = useState(false);

  const profile = state.profile;
  const streak = currentStreak(state.sessions);
  const todayWorkoutId = state.plan?.days.find((d) => d.dow === new Date().getDay())?.workoutId ?? null;

  // The exercise library is the one area worth browsing before committing to
  // onboarding — the landing page links straight into it.
  const browsableWithoutProfile = pathname.startsWith("/exercises");

  useEffect(() => {
    if (hydrated && !profile && !browsableWithoutProfile) router.replace("/onboarding");
  }, [hydrated, profile, browsableWithoutProfile, router]);

  if (!hydrated || (!profile && !browsableWithoutProfile)) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <div className="h-1 w-32 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full w-1/2 animate-shimmer rounded-full bg-primary" />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="relative z-10 min-h-screen">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur-xl sm:px-6">
          <Link href="/">
            <Logo />
          </Link>
          <Button variant="primary" size="sm" onClick={() => router.push("/onboarding")}>
            Build my plan
          </Button>
        </header>
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</div>
        <Toaster toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  const firstName = profile.name.split(" ")[0];

  return (
    <div className="relative z-10 min-h-screen">
      {/* ------------------------------------------------ desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-elev/80 backdrop-blur-xl lg:flex">
        <div className="px-5 py-5">
          <Link href="/dashboard">
            <Logo />
          </Link>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-3 pb-6">
          <NavSection items={PRIMARY_NAV} pathname={pathname} />
          <NavSection items={TRACK_NAV} label="Track" pathname={pathname} />
          <NavSection items={ACCOUNT_NAV} label="Account" pathname={pathname} />
        </div>

        <div className="border-t border-line p-3">
          <Link
            href="/profile"
            className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-2"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-dim text-sm font-bold text-primary-ink">
              {firstName.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{profile.name}</span>
              <span className="block text-xs text-faint">
                {streak > 0 ? `${streak} day streak` : "No active streak"}
              </span>
            </span>
          </Link>
        </div>
      </aside>

      {/* -------------------------------------------------- mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Link href="/dashboard">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          {streak > 0 && (
            <Chip tone="primary">
              <Icon name="flame" size={12} />
              {streak}
            </Chip>
          )}
          <NotificationBell />
        </div>
      </header>

      {/* --------------------------------------------------- main content */}
      <div className="lg:pl-[248px]">
        <div className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:pb-12 lg:pt-6">
          {/* Desktop greeting bar */}
          <div className="mb-6 hidden items-center justify-between lg:flex">
            <div>
              <p className="text-sm text-muted">
                {greeting()}, <span className="font-medium text-text">{firstName}</span>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {streak > 0 && (
                <Chip tone="primary">
                  <span className={cn(streak >= 3 && "animate-flame inline-block")}>
                    <Icon name="flame" size={12} />
                  </span>
                  {streak} day streak
                </Chip>
              )}
              {todayWorkoutId && (
                <Button variant="primary" size="sm" icon="play" onClick={() => router.push(`/workout/${todayWorkoutId}`)}>
                  Start today&apos;s workout
                </Button>
              )}
              <NotificationBell />
            </div>
          </div>

          {children}
        </div>
      </div>

      {/* ---------------------------------------------- mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5 items-end px-1 pt-1.5">
          {MOBILE_NAV.slice(0, 2).map((item) => (
            <MobileTab key={item.href} item={item} pathname={pathname} />
          ))}

          {/* Start Workout stays reachable from anywhere, as the spec requires. */}
          <div className="flex justify-center pb-1">
            <Link
              href={todayWorkoutId ? `/workout/${todayWorkoutId}` : "/plan"}
              aria-label="Start workout"
              className="grid h-13 w-13 -translate-y-3 place-items-center rounded-2xl bg-primary-dim text-primary-ink shadow-[0_8px_22px_-14px_var(--primary-edge)] transition-transform active:scale-95"
              style={{ height: 52, width: 52 }}
            >
              <Icon name="play" size={22} />
            </Link>
          </div>

          {MOBILE_NAV.slice(2).map((item) => (
            <MobileTab key={item.href} item={item} pathname={pathname} />
          ))}
        </div>
      </nav>

      {/* More sheet for the secondary destinations on mobile */}
      <button
        onClick={() => setMoreOpen(true)}
        aria-label="More"
        className="fixed bottom-24 right-4 z-40 grid h-11 w-11 place-items-center rounded-full border border-line bg-surface-2/90 text-muted shadow-[var(--shadow-lg)] backdrop-blur transition-colors hover:text-text lg:hidden"
      >
        <Icon name="menu" size={18} />
      </button>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Everything else">
        <div className="space-y-5" onClick={() => setMoreOpen(false)}>
          <NavSection items={[PRIMARY_NAV[2], PRIMARY_NAV[3]]} pathname={pathname} />
          <NavSection items={TRACK_NAV.filter((n) => !MOBILE_NAV.some((m) => m.href === n.href))} label="Track" pathname={pathname} />
          <NavSection items={ACCOUNT_NAV} label="Account" pathname={pathname} />
        </div>
      </Modal>

      <Celebration />
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function MobileTab({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      className={cn(
        "press flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10.5px] font-medium",
        "transition-colors duration-[var(--dur-fast)]",
        active ? "text-primary" : "text-faint",
      )}
    >
      <span className={cn("transition-transform duration-[var(--dur-base)] ease-[var(--ease-spring)]", active && "-translate-y-0.5 scale-110")}>
        <Icon name={item.icon} size={20} />
      </span>
      {item.label}
    </Link>
  );
}
