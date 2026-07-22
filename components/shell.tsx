"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FolderOpen,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  SlidersHorizontal,
  ChevronRight,
  Command,
} from "lucide-react";
import { logoutAction } from "@/app/actions";
import { NotificationsBell } from "./notifications";
import { CommandPalette } from "./command-palette";
import { PresenterOverlay } from "./presenter";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "@/lib/util";
import { OfficialBrand } from "./official-brand";
import type { ReactNode } from "react";

type ShellUser = {
  name: string;
  title?: string | null;
  org?: string;
  role: string;
};

const NAV = {
  APPLICANT: [
    {
      href: "/applicant",
      label: "Dashboard",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      href: "/applicant/submissions",
      label: "My Submissions",
      icon: FolderOpen,
      exact: false,
    },
    {
      href: "/applicant/new",
      label: "New Submission",
      icon: FilePlus2,
      exact: false,
    },
  ],
  ENGINEER: [
    {
      href: "/engineer",
      label: "Dashboard",
      icon: LayoutDashboard,
      exact: true,
    },
  ],
};

function crumbs(path: string): [string, string] {
  if (path === "/applicant")
    return ["Engineering Company", "Company Dashboard"];
  if (path.startsWith("/applicant/new"))
    return ["Engineering Company", "New Surveillance Design Submission"];
  if (path === "/applicant/submissions")
    return ["Engineering Company", "My Submissions"];
  if (path.startsWith("/applicant/submissions"))
    return ["Engineering Company", "Submission Workspace"];
  if (path === "/engineer")
    return ["Monitoring & Control Center", "Engineer Dashboard"];
  if (path.startsWith("/engineer/review"))
    return ["Monitoring & Control Center", "Application Review"];
  if (path.startsWith("/demo")) return ["Platform", "Settings"];
  return ["MCC", "Smart Design Approval"];
}

export function Shell({
  user,
  children,
}: {
  user: ShellUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const nav = NAV[user.role as keyof typeof NAV] ?? [];
  const [section, title] = crumbs(pathname);
  const initials = user.name
    .replace(/^Eng\.\s*/, "")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");

  return (
    <div className="min-h-screen">
      <CommandPalette role={user.role} />
      <PresenterOverlay />

      <aside className="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-ink">
        <div className="px-5 pb-4 pt-5">
          <OfficialBrand priority className="w-[210px]" />
          <div className="mt-3 border-l-2 border-mcc-red/70 pl-2.5 text-[10px] font-medium tracking-wide text-ink">
            Smart Design Approval Platform
          </div>
        </div>
        <div className="mx-5 h-px bg-slate-200" />
        <nav className="flex-1 space-y-1 px-3 py-4">
          {nav.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-200",
                  active
                    ? "bg-mcc-red/5 font-semibold text-mcc-red"
                    : "font-medium text-ink hover:bg-slate-100",
                )}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 animate-pop rounded-r-full bg-mcc-red" />
                )}
                <item.icon className="size-4.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-1 px-3 pb-5">
          <Link
            href="/demo"
            className={cn(
              "relative flex items-center gap-3 rounded-lg px-3 py-2 text-xs transition-colors duration-200",
              pathname.startsWith("/demo")
                ? "bg-mcc-red/5 font-semibold text-mcc-red"
                : "font-medium text-ink hover:bg-slate-100",
            )}
          >
            {pathname.startsWith("/demo") && (
              <span className="absolute left-0 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-mcc-red" />
            )}
            <SlidersHorizontal className="size-4" /> Settings
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-ink transition-colors duration-200 hover:bg-slate-100"
            >
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-mcc-red text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-ink">
                {user.name}
              </div>
              <div className="truncate text-[10px] text-slate-500">
                {user.org ?? user.title ?? ""}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="min-h-screen bg-shell pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sidebar-border bg-white/85 px-8 py-4 backdrop-blur">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {section} <ChevronRight className="size-3" />
              <span className="text-gold-deep">{title}</span>
            </div>
            <h1 className="mt-0.5 text-lg font-bold tracking-tight text-ink">
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() =>
                window.dispatchEvent(
                  new KeyboardEvent("keydown", { key: "k", metaKey: true }),
                )
              }
              className="hidden items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-xs text-slate-400 transition hover:border-gold hover:text-gold-deep md:flex"
            >
              <Command className="size-3.5" /> Search
              <kbd className="rounded border border-line bg-parchment px-1 text-[9px] font-bold">
                ⌘K
              </kbd>
            </button>
            <ThemeToggle />
            <NotificationsBell />
          </div>
        </header>
        <main className="px-8 py-6">{children}</main>
      </div>
    </div>
  );
}
