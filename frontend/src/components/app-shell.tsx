import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  AlertCircle,
  ChevronLeft,
  FileText,
  FolderTree,
  Hash,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Network,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Star,
  Sun,
  Trash2,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CommandPalette } from "@/components/command-palette";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/lib/auth";
import { useKnowledge } from "@/lib/store";
import { useTheme, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/notes", label: "All Notes", icon: FileText },
  { to: "/favorites", label: "Favorites", icon: Star },
  { to: "/folders", label: "Folders", icon: FolderTree },
  { to: "/tags", label: "Tags", icon: Hash },
  { to: "/graph", label: "Knowledge Graph", icon: Network },
  { to: "/trash", label: "Recently Deleted", icon: Trash2 },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function useCounts() {
  const { activeNotes, favorites, folders, tags, trashedNotes } = useKnowledge();
  return {
    "/notes": activeNotes.length,
    "/favorites": favorites.length,
    "/folders": folders.length,
    "/tags": tags.length,
    "/trash": trashedNotes.length,
  } as Record<string, number>;
}

function NavList({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const counts = useCounts();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav className="flex flex-col gap-1 px-3">
      {NAV.map(({ to, label, icon: Icon }) => {
        const active = to === "/" ? pathname === "/" : pathname.startsWith(to);
        const item = (
          <Link
            key={to}
            to={to}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <Icon className="size-4 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 truncate">{label}</span>
                {(counts[to] ?? 0) > 0 && (
                  <span className="text-xs tabular-nums text-muted-foreground">{counts[to]}</span>
                )}
              </>
            )}
          </Link>
        );
        return collapsed ? (
          <Tooltip key={to}>
            <TooltipTrigger asChild>{item}</TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        ) : (
          item
        );
      })}
    </nav>
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const options: { value: ThemeMode; icon: typeof Sun; label: string }[] = [
    { value: "light", icon: Sun, label: "Light" },
    { value: "dark", icon: Moon, label: "Dark" },
    { value: "system", icon: Monitor, label: "System" },
  ];
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5">
      {options.map(({ value, icon: Icon, label }) => (
        <button
          key={value}
          type="button"
          aria-label={`${label} theme`}
          aria-pressed={theme === value}
          onClick={() => setTheme(value)}
          className={cn(
            "rounded-md p-1.5 transition-colors",
            theme === value
              ? "bg-card text-foreground shadow-[var(--shadow-soft)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}

function SidebarBody({
  collapsed,
  onNavigate,
  onToggle,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
  onToggle?: (() => void) | undefined;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    onNavigate?.();
    toast.success("Anda telah keluar");
    await navigate({ to: "/login", replace: true });
  };

  return (
    <div className="flex h-full flex-col gap-6 py-5">
      <div className={cn("flex items-center gap-2 px-5", collapsed && "justify-center px-0")}>
        <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Sparkles className="size-4" />
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-base font-semibold text-sidebar-foreground">
              Nexora
            </p>
            <p className="truncate text-[0.7rem] text-muted-foreground">
              Personal Knowledge Management
            </p>
          </div>
        )}
      </div>

      <div className={cn("px-3", collapsed && "px-2")}>
        <Button asChild className="w-full" size={collapsed ? "icon" : "default"}>
          <Link to="/notes/new" onClick={onNavigate}>
            <Plus className="size-4" />
            {!collapsed && "New note"}
          </Link>
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <NavList collapsed={collapsed} onNavigate={onNavigate} />
      </div>

      <div className={cn("space-y-3 px-4", collapsed && "flex flex-col items-center px-1")}>
        {collapsed ? (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleLogout()}
                  aria-label="Keluar"
                >
                  <LogOut className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Keluar</TooltipContent>
            </Tooltip>
            <Button variant="ghost" size="icon" onClick={onToggle} aria-label="Expand sidebar">
              <Menu className="size-4" />
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-sidebar-foreground">
                  {user?.name ?? "User"}
                </p>
                <p className="truncate text-[0.7rem] text-muted-foreground">
                  {user?.email ?? "Workspace"}
                </p>
              </div>
              <ThemeToggle />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => void handleLogout()}
            >
              <LogOut className="size-4" /> Keluar
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { error, refreshing, refresh } = useKnowledge();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:block",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <SidebarBody collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SidebarBody collapsed={false} onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 max-w-md flex-1 items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted"
          >
            <Search className="size-4" />
            <span className="truncate">Search everything…</span>
            <kbd className="ml-auto hidden rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[0.65rem] sm:inline">
              ⌘K
            </kbd>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link to="/notes/new">
                <Plus className="size-4" /> New note
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {error && (
            <div
              role="alert"
              className="mx-auto mb-6 flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={refreshing}
                onClick={() => void refresh()}
              >
                <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
                Coba lagi
              </Button>
            </div>
          )}
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
