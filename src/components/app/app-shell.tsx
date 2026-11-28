"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BarChart3,
  ClipboardList,
  FileText,
  HardHat,
  LayoutDashboard,
  Menu,
  ScrollText,
  Settings,
  Truck,
  Users,
  Building2,
  X,
  LogOut,
  KeyRound,
  ChevronDown,
  Briefcase,
} from "lucide-react";
import { Brand } from "@/components/app/brand";
import { GlobalSearch } from "@/components/app/global-search";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/actions/auth";
import { ROLE_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Role = "admin" | "office" | "operator";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  countKey?: "cards" | "invoices" | "notifications";
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "office"] },
  { href: "/my-jobs", label: "My Jobs", icon: HardHat, roles: ["operator"] },
  { href: "/jobs", label: "Jobs", icon: Briefcase, roles: ["admin", "office"] },
  { href: "/job-cards", label: "Job Cards", icon: ClipboardList, roles: ["admin", "office"], countKey: "cards" },
  { href: "/customers", label: "Customers", icon: Building2, roles: ["admin", "office"] },
  { href: "/equipment", label: "Equipment", icon: Truck, roles: ["admin", "office"] },
  { href: "/invoices", label: "Invoices", icon: FileText, roles: ["admin", "office"], countKey: "invoices" },
  { href: "/reports", label: "Reports", icon: BarChart3, roles: ["admin", "office"] },
  { href: "/notifications", label: "Notifications", icon: Bell, roles: ["admin", "office", "operator"], countKey: "notifications" },
  { href: "/users", label: "Users", icon: Users, roles: ["admin"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["admin"] },
  { href: "/audit", label: "Audit Log", icon: ScrollText, roles: ["admin"] },
];

export interface ShellProps {
  user: { name: string; email: string; role: Role };
  branding: { companyName: string; tagline: string; logoUrl: string | null };
  counts: { cards: number; invoices: number; notifications: number };
  children: React.ReactNode;
}

export function AppShell({ user, branding, counts, children }: ShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const items = NAV.filter((n) => n.roles.includes(user.role));
  const isOperator = user.role === "operator";

  React.useEffect(() => setMobileOpen(false), [pathname]);

  const nav = (
    <nav className="flex flex-col gap-0.5 px-3 py-4">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const count = item.countKey ? counts[item.countKey] : 0;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "group flex items-center gap-3 rounded-md px-3 py-2 text-[15px] font-medium transition-colors",
              active ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white",
            )}
          >
            <span className={cn("h-5 w-0.5 -ml-3 mr-0 rounded-r", active ? "bg-brand" : "bg-transparent")} aria-hidden />
            <Icon className={cn("h-[18px] w-[18px]", active ? "text-brand" : "text-white/50 group-hover:text-white/80")} />
            <span className="flex-1">{item.label}</span>
            {count > 0 && (
              <span className="rounded bg-brand px-1.5 py-0.5 text-[11px] font-bold leading-none text-ink tabular">{count > 99 ? "99+" : count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-ink lg:flex">
        <div className="hazard-stripe h-1.5 shrink-0" aria-hidden />
        <Link href={isOperator ? "/my-jobs" : "/dashboard"} className="block border-b border-white/10 px-5 py-4">
          <Brand name={branding.companyName} logoUrl={branding.logoUrl} size="sm" />
        </Link>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        <div className="border-t border-white/10 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">
          {branding.tagline}
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-ink">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <Brand name={branding.companyName} logoUrl={branding.logoUrl} size="sm" />
              <button onClick={() => setMobileOpen(false)} className="text-white/70" aria-label="Close menu">
                <X className="h-6 w-6" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{nav}</div>
          </aside>
        </div>
      )}

      <div className="lg:pl-60 print:pl-0">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-white/95 px-3 backdrop-blur sm:px-5">
          <button className="rounded p-1.5 text-ink lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="h-6 w-6" />
          </button>
          <Link href={isOperator ? "/my-jobs" : "/dashboard"} className="lg:hidden">
            <Brand name={branding.companyName} logoUrl={branding.logoUrl} size="sm" tone="dark" compact />
          </Link>
          <div className="flex-1">{!isOperator && <GlobalSearch />}</div>
          <Link
            href="/notifications"
            className="relative rounded-md p-2 text-ink-3 hover:bg-canvas hover:text-ink"
            aria-label={`Notifications${counts.notifications ? ` (${counts.notifications} unread)` : ""}`}
          >
            <Bell className="h-5 w-5" />
            {counts.notifications > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                {counts.notifications > 9 ? "9+" : counts.notifications}
              </span>
            )}
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-canvas">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink font-display text-sm font-bold text-brand">
                {initials(user.name)}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-sm font-semibold leading-tight text-ink">{user.name}</span>
                <span className="block text-[11px] leading-tight text-muted">{ROLE_LABEL[user.role]}</span>
              </span>
              <ChevronDown className="hidden h-4 w-4 text-muted sm:block" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/reset-password">
                  <KeyRound /> Change password
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void signOut()}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className={cn("mx-auto w-full px-3 py-5 sm:px-5 lg:px-8", isOperator ? "max-w-3xl" : "max-w-[1400px]")}>{children}</main>
      </div>
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
