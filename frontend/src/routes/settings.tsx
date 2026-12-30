import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePreferences } from "@/lib/preferences";
import { useKnowledge } from "@/lib/store";
import { useTheme, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Nexora" },
      { name: "description", content: "Theme, editor preferences and workspace information." },
      { property: "og:title", content: "Settings — Nexora" },
      {
        property: "og:description",
        content: "Tune the appearance and behaviour of your workspace.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { user, updateProfile, logout } = useAuth();
  const { autosaveDrafts, livePreview, confirmBeforeDelete, setPreference } = usePreferences();
  const { activeNotes, folders, tags, trashedNotes } = useKnowledge();
  const [name, setName] = useState(user?.name ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  const modes: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  const handleSaveProfile = async () => {
    const clean = name.trim();
    if (clean.length < 2) {
      toast.error("Nama minimal 2 karakter");
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile(clean);
      toast.success("Profil berhasil diperbarui");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Gagal memperbarui profil");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success("Anda telah keluar");
    await navigate({ to: "/login", replace: true });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kelola akun, tampilan, dan preferensi workspace Anda.
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-serif text-lg font-semibold text-foreground">Appearance</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {modes.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setTheme(value)}
              aria-pressed={theme === value}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors",
                theme === value
                  ? "border-primary bg-primary-soft/40 text-foreground"
                  : "border-border text-muted-foreground hover:border-primary/40",
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-serif text-lg font-semibold text-foreground">Profile</h2>
        <div className="space-y-1.5">
          <Label htmlFor="display-name">Display name</Label>
          <Input
            id="display-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={savingProfile}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="account-email">Email</Label>
          <Input id="account-email" value={user?.email ?? ""} disabled readOnly />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void handleSaveProfile()} disabled={savingProfile}>
            {savingProfile && <Loader2 className="size-4 animate-spin" />}
            Simpan profil
          </Button>
          <Button size="sm" variant="outline" onClick={() => void handleLogout()}>
            <LogOut className="size-4" /> Keluar
          </Button>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-serif text-lg font-semibold text-foreground">Editor</h2>
        {[
          {
            key: "autosaveDrafts" as const,
            label: "Autosave drafts",
            desc: "Automatically save unsaved drafts in this browser",
            value: autosaveDrafts,
          },
          {
            key: "livePreview" as const,
            label: "Live markdown preview",
            desc: "Show side-by-side markdown preview in the editor",
            value: livePreview,
          },
          {
            key: "confirmBeforeDelete" as const,
            label: "Confirm before deleting",
            desc: "Ask before moving a note to Recently Deleted",
            value: confirmBeforeDelete,
          },
        ].map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-foreground">{row.label}</p>
              <p className="text-xs text-muted-foreground">{row.desc}</p>
            </div>
            <Switch
              checked={row.value}
              onCheckedChange={(checked) => setPreference(row.key, checked)}
              aria-label={row.label}
            />
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-serif text-lg font-semibold text-foreground">Workspace</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["Notes", activeNotes.length],
            ["Folders", folders.length],
            ["Tags", tags.length],
            ["In trash", trashedNotes.length],
          ].map(([label, value]) => (
            <div key={label as string}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
