import { useState } from "react";
import {
  AudioLines,
  Clapperboard,
  CreditCard,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  Shield,
  Sun,
  User,
  X,
} from "lucide-react";
import { StudioProvider, useStudio } from "./lib/store";
import { SUPPORTED_LANGUAGES } from "./lib/i18n";
import type { SupportedLocale } from "./lib/i18n";
import type { AppRoute } from "./types/studio";
import { DashboardView } from "./components/DashboardView";
import { ScriptsStudio } from "./components/ScriptsStudio";
import { VoiceoverStudio } from "./components/VoiceoverStudio";
import { VoiceCloneStudio } from "./components/VoiceCloneStudio";
import { ImageStudio } from "./components/ImageStudio";
import { VideoGenStudio } from "./components/VideoGenStudio";
import { VideoEditorStudio } from "./components/VideoEditorStudio";
import { LibraryView } from "./components/LibraryView";
import { BillingView } from "./components/BillingView";
import { AdminView } from "./components/AdminView";
import { AuthModal } from "./components/AuthModal";

function WorkspaceShell() {
  const {
    route,
    setRoute,
    theme,
    toggleTheme,
    locale,
    setLocale,
    t,
    unlimitedAccess,
    user,
    signOut,
    setAuthModalOpen,
    toasts,
    dismissToast,
  } = useStudio();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navGroups: Array<{
    title: string;
    items: Array<{ id: AppRoute; label: string; Icon: typeof LayoutDashboard }>;
  }> = [
    {
      title: t.groupSpace,
      items: [{ id: "dashboard", label: t.navDashboard, Icon: LayoutDashboard }],
    },
    {
      title: t.groupStudios,
      items: [
        { id: "scripts", label: t.navScripts, Icon: FileText },
        { id: "voiceover", label: t.navVoiceover, Icon: Mic },
        { id: "voiceclone", label: t.navVoiceclone, Icon: AudioLines },
        { id: "images", label: t.navImages, Icon: ImageIcon },
        { id: "video", label: t.navVideo, Icon: Clapperboard },
        { id: "editor", label: t.navEditor, Icon: Film },
      ],
    },
    {
      title: t.groupManage,
      items: [
        { id: "library", label: t.navLibrary, Icon: FolderOpen },
        { id: "billing", label: t.navBilling, Icon: CreditCard },
        { id: "admin", label: t.navAdmin, Icon: Shield },
      ],
    },
  ];

  const routeTitles: Record<AppRoute, string> = {
    dashboard: t.navDashboard,
    scripts: t.navScripts,
    voiceover: t.navVoiceover,
    voiceclone: t.navVoiceclone,
    images: t.navImages,
    video: t.navVideo,
    editor: t.navEditor,
    library: t.libraryTitle,
    billing: t.navBilling,
    admin: t.navAdmin,
  };

  const creditLabel = unlimitedAccess
    ? t.unlimited
    : user.credits.toLocaleString(locale);

  const navigate = (id: AppRoute) => {
    setRoute(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-zinc-50 dark:bg-[#0b0c0f] text-zinc-900 dark:text-zinc-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101217] flex flex-col transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => navigate("dashboard")}
            className="text-base font-bold tracking-tight font-display text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            Atelier Média
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-zinc-500"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[11px] font-medium text-zinc-400 dark:text-zinc-500 mb-1.5">
                {group.title}
              </p>
              {group.items.map(({ id, label, Icon }) => {
                const active = route === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-blue-600 text-white"
                        : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="px-2 py-1.5 flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-500 dark:text-zinc-400">{t.credits}</span>
            <span
              className={`font-mono tabular-nums font-medium ${
                unlimitedAccess
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-zinc-900 dark:text-zinc-100"
              }`}
            >
              {creditLabel}
            </span>
          </div>
          {user.isGuest ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <User className="w-3.5 h-3.5 shrink-0" /> {t.signInAccount}
            </button>
          ) : (
            <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900">
              <div className="min-w-0">
                <p className="text-xs font-medium truncate text-zinc-900 dark:text-zinc-100">{user.name}</p>
                <p className="text-[11px] truncate text-zinc-500">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                title={t.signOut}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-[#0b0c0f]/90 backdrop-blur px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-zinc-600 dark:text-zinc-300"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-400 hidden sm:inline">{t.breadcrumbRoot}</span>
              <span className="text-zinc-400 hidden sm:inline">/</span>
              <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {routeTitles[route]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-300">
              <Globe className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <select
                value={locale}
                onChange={(e) => setLocale(e.target.value as SupportedLocale)}
                aria-label={t.languageLabel}
                className="bg-transparent text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none cursor-pointer max-w-[120px]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  >
                    {lang.nativeName}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label={theme === "dark" ? t.themeLight : t.themeDark}
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate("billing")}
              className={`hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums whitespace-nowrap transition-colors ${
                unlimitedAccess
                  ? "border-emerald-300 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                  : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              {unlimitedAccess
                ? `${t.unlimited}`
                : `${user.credits.toLocaleString(locale)} ${t.credits.toLowerCase()}`}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto">
          {route === "dashboard" && <DashboardView />}
          {route === "scripts" && <ScriptsStudio />}
          {route === "voiceover" && <VoiceoverStudio />}
          {route === "voiceclone" && <VoiceCloneStudio />}
          {route === "images" && <ImageStudio />}
          {route === "video" && <VideoGenStudio />}
          {route === "editor" && <VideoEditorStudio />}
          {route === "library" && <LibraryView />}
          {route === "billing" && <BillingView />}
          {route === "admin" && <AdminView />}
        </main>
      </div>

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-lg border px-4 py-3 text-sm shadow-lg flex items-start justify-between gap-3 ${
              t.kind === "error"
                ? "border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950 text-red-800 dark:text-red-200"
                : t.kind === "success"
                ? "border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200"
                : "border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
            }`}
          >
            <span>{t.text}</span>
            <button type="button" onClick={() => dismissToast(t.id)} className="opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <StudioProvider>
      <WorkspaceShell />
    </StudioProvider>
  );
}
