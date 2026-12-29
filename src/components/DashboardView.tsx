import { ArrowRight, CheckCircle2, AlertCircle, Loader2, Trash2 } from "lucide-react";
import { SHOWCASE_IMAGES, useStudio } from "../lib/store";
import { formatFileSize } from "../lib/audioUtils";
import { AssetThumb } from "./AssetMedia";
import type { AppRoute } from "../types/studio";

export function DashboardView() {
  const {
    user,
    plans,
    scripts,
    assets,
    voiceProfiles,
    jobs,
    clearCompletedJobs,
    setRoute,
    sendAssetToEditor,
    t,
    locale,
    unlimitedAccess,
  } = useStudio();

  const activePlan = plans.find((p) => p.id === user.planId) || plans[0];
  const totalBytes = assets.reduce((sum, a) => sum + (a.sizeBytes || 0), 0);
  const storagePct = Math.min(100, Math.round((totalBytes / (activePlan.storageLimitMb * 1024 * 1024)) * 100));

  const studios: Array<{
    route: AppRoute;
    title: string;
    subtitle: string;
    meta: string;
    image: string;
  }> = [
    {
      route: "scripts",
      title: "01. Scripts YouTube",
      subtitle: "Sujet, hook, plan détaillé, narration B-roll et description SEO générés en quelques secondes.",
      meta: `${scripts.length} sauvegardé${scripts.length > 1 ? "s" : ""} · Gemini Helium`,
      image: SHOWCASE_IMAGES.scripts,
    },
    {
      route: "voiceover",
      title: "02. Voix off IA",
      subtitle: "Synthèse vocale française naturelle, mode multi-locuteurs et export WAV 24 kHz prêt pour le montage.",
      meta: `${voiceProfiles.length} profil${voiceProfiles.length > 1 ? "s" : ""} · Gemini Audio`,
      image: SHOWCASE_IMAGES.voice,
    },
    {
      route: "images",
      title: "03. Images photoréalistes",
      subtitle: "Créez et transformez vos visuels en 1:1, 16:9, 9:16 ou 4:5 jusqu'à la résolution 4K.",
      meta: `${assets.filter((a) => a.kind === "image").length} visuel${assets.filter((a) => a.kind === "image").length > 1 ? "s" : ""} · Édition & Référence`,
      image: SHOWCASE_IMAGES.images,
    },
    {
      route: "video",
      title: "04. Image-to-Video",
      subtitle: "Animez vos images avec caméra cinématographique locale ou via Gemini Omni Flash.",
      meta: `${assets.filter((a) => a.kind === "video").length} vidéo${assets.filter((a) => a.kind === "video").length > 1 ? "s" : ""} · Export WebM / MP4`,
      image: SHOWCASE_IMAGES.video,
    },
  ];

  return (
    <div className="space-y-10 pb-12">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
        <img
          src={SHOWCASE_IMAGES.hero}
          alt="Suite de montage vidéo professionnelle Atelier Média"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b0c0f]/95 via-[#0b0c0f]/75 to-transparent" />
        <div className="relative z-10 p-8 md:p-12 max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-zinc-300 mb-3">
            {unlimitedAccess
              ? `${t.freeAccessActive} · ${t.unlimited}`
              : `${activePlan.name} · ${user.credits.toLocaleString(locale)} ${t.credits.toLowerCase()}`}
          </p>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-white [text-wrap:balance] leading-tight">
            {t.heroTitle}
          </h1>
          <p className="mt-4 text-sm md:text-base text-zinc-300 leading-relaxed max-w-xl">
            {t.heroSubtitle}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setRoute("editor")}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t.openEditor}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setRoute("scripts")}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 px-5 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t.newScript}
            </button>
          </div>
        </div>
      </section>

      {/* KPI Strip — unboxed hairline dividers, tabular numerals */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-zinc-200 dark:border-zinc-800 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-zinc-800">
        <div className="py-5 px-4 lg:px-6 first:pl-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.kpiCredits}</p>
          <p
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              unlimitedAccess
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-zinc-900 dark:text-zinc-100"
            }`}
          >
            {unlimitedAccess ? t.unlimited : user.credits.toLocaleString(locale)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {unlimitedAccess
              ? t.freeAccessActive
              : `${activePlan.monthlyCredits.toLocaleString(locale)} / ${activePlan.billingCycle}`}
          </p>
        </div>
        <div className="py-5 px-4 lg:px-6">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.kpiScripts}</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {scripts.length}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {t.navVoiceover}
          </p>
        </div>
        <div className="py-5 px-4 lg:px-6">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.kpiFiles}</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {assets.length}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            IndexedDB
          </p>
        </div>
        <div className="py-5 px-4 lg:px-6">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.kpiStorage}</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {formatFileSize(totalBytes)}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${Math.max(2, storagePct)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Studios Grid */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              {t.studiosHeading}
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              {t.studiosSub}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {studios.map((s) => (
            <button
              key={s.route}
              type="button"
              onClick={() => setRoute(s.route)}
              className="group text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-hidden hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-zinc-900">
                <img
                  src={s.image}
                  alt={s.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{s.meta}</p>
                  <h3 className="mt-1.5 text-lg font-semibold text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-2">
                    <span>{s.title}</span>
                    <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </h3>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {s.subtitle}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Bottom 2-col: Recent Library + Async Jobs */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {t.recentMedia}
            </h2>
            <button
              type="button"
              onClick={() => setRoute("library")}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              {t.seeAllLibrary}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {assets.slice(0, 3).map((asset) => (
              <div
                key={asset.id}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-hidden"
              >
                <div className="aspect-[4/3] bg-zinc-900">
                  <AssetThumb asset={asset} />
                </div>
                <div className="p-3">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {asset.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                    {asset.kind.toUpperCase()} · {formatFileSize(asset.sizeBytes)}
                  </p>
                  <button
                    type="button"
                    onClick={() => sendAssetToEditor(asset)}
                    className="mt-2.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {t.sendToEditor}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {t.taskQueue}
            </h2>
            {jobs.some((j) => j.status !== "running") && (
              <button
                type="button"
                onClick={clearCompletedJobs}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.delete}
              </button>
            )}
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] divide-y divide-zinc-200 dark:divide-zinc-800">
            {jobs.length === 0 ? (
              <div className="p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                {t.noTasks}
              </div>
            ) : (
              jobs.slice(0, 5).map((job) => (
                <div key={job.id} className="p-3.5 flex items-start gap-3">
                  {job.status === "running" && (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin mt-0.5 shrink-0" />
                  )}
                  {job.status === "completed" && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  )}
                  {job.status === "failed" && (
                    <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {job.title}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {job.status === "running"
                        ? "En cours..."
                        : job.status === "completed"
                        ? "Terminé"
                        : job.error || "Échec"}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
