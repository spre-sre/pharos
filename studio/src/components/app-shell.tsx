import {
  Activity,
  ChevronLeft,
  ChevronRight,
  FileText,
  HeartPulse,
  History,
  LineChart,
  Moon,
  Network,
  PanelLeft,
  Play,
  Plug,
  ScrollText,
  Settings,
  Shield,
  Stethoscope,
  Sun,
  Workflow,
  Wrench,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

type NavItem = { to: string; label: string; icon: LucideIcon };

const NAV_SECTIONS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Workspace",
    items: [
      { to: "/", label: "Overview", icon: Activity },
      { to: "/clusters", label: "Clusters", icon: Plug },
      { to: "/explorer", label: "Resource Explorer", icon: Network },
    ],
  },
  {
    title: "Investigations",
    items: [
      { to: "/pipelines", label: "Pipeline Investigation", icon: Workflow },
      { to: "/investigate/logs", label: "Log Analysis", icon: ScrollText },
      { to: "/investigate/events", label: "Event Analysis", icon: FileText },
      { to: "/investigate/health", label: "Cluster Health", icon: HeartPulse },
      { to: "/investigate/predict", label: "Predictive Analytics", icon: LineChart },
      { to: "/investigate/certificates", label: "Certificate Health", icon: Shield },
    ],
  },
  {
    title: "Developer Tools",
    items: [
      { to: "/playground", label: "MCP Playground", icon: Play },
      { to: "/history", label: "Execution History", icon: History },
      { to: "/diagnostics", label: "Diagnostics", icon: Stethoscope },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("pharos-theme") === "dark");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("pharos-theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <div className="flex h-full min-h-0">
      <aside
        className={cn(
          "flex shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-card)] transition-[width]",
          collapsed ? "w-14" : "w-60",
        )}
      >
        <div className="flex h-12 items-center gap-2 border-b border-[var(--color-border)] px-3">
          <PanelLeft className="h-4 w-4 shrink-0 opacity-70" />
          {!collapsed && <span className="truncate text-sm font-semibold">Pharos Studio</span>}
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>
        <nav className="flex flex-1 flex-col gap-3 overflow-y-auto p-2">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              {!collapsed ? (
                <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {section.title}
                </p>
              ) : (
                <div className="my-1 border-t border-[var(--color-border)]" title={section.title} />
              )}
              <div className="flex flex-col gap-0.5">
                {section.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === "/"}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-2 rounded-md px-2 py-2 text-sm text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-foreground)]",
                        isActive &&
                          "bg-[var(--color-accent)] font-medium text-[var(--color-foreground)]",
                      )
                    }
                    title={label}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-[var(--color-border)] p-2">
          {!collapsed ? (
            <p className="mb-2 flex items-center gap-1 px-2 text-[10px] text-[var(--color-muted-foreground)]">
              <Wrench className="h-3 w-3" /> Read-only Pharos MCP layer
            </p>
          ) : null}
          <Button
            variant="ghost"
            size={collapsed ? "icon" : "default"}
            className={cn("w-full", !collapsed && "justify-start")}
            onClick={() => setDark((d) => !d)}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {!collapsed && (dark ? "Light mode" : "Dark mode")}
          </Button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="min-h-0 flex-1 overflow-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}