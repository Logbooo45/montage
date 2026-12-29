import { useEffect, useState } from "react";
import { Copy, Download, Loader2, Mic, Save, Trash2, Wand2 } from "lucide-react";
import type { GeneratedScript, ScriptLength, ScriptProject, ScriptStyle } from "../types/studio";
import { apiRequest } from "../lib/api";
import { SUPPORTED_LANGUAGES } from "../lib/i18n";
import { useStudio } from "../lib/store";
import { triggerDownload } from "../lib/audioUtils";

const STYLES: Array<{ id: ScriptStyle; label: string }> = [
  { id: "éducatif", label: "Éducatif" },
  { id: "documentaire", label: "Documentaire" },
  { id: "storytelling", label: "Storytelling" },
  { id: "commercial", label: "Commercial" },
  { id: "divertissement", label: "Divertissement" },
  { id: "motivation", label: "Motivation" },
  { id: "actualité", label: "Actualité" },
  { id: "analyse", label: "Analyse" },
];

export function ScriptsStudio() {
  const {
    scripts,
    saveScript,
    deleteScript,
    costs,
    consumeCredits,
    startJob,
    updateJob,
    sendTextToVoiceover,
    notify,
    languageInfo,
    t,
    unlimitedAccess,
  } = useStudio();

  const [topic, setTopic] = useState("");
  const [style, setStyle] = useState<ScriptStyle>("documentaire");
  const [tone, setTone] = useState("Captivant, précis et naturel");
  const [audience, setAudience] = useState("Créateurs et curieux francophones");
  const [length, setLength] = useState<ScriptLength>("moyen");
  const [targetMinutes, setTargetMinutes] = useState(10);
  const [outputLanguage, setOutputLanguage] = useState(languageInfo.englishName);
  const [customLanguage, setCustomLanguage] = useState("");

  useEffect(() => {
    setOutputLanguage(languageInfo.englishName);
  }, [languageInfo.englishName]);

  const resolvedLanguage =
    outputLanguage === "__custom__" ? customLanguage.trim() || languageInfo.englishName : outputLanguage;

  const [generating, setGenerating] = useState(false);
  const [rewritingSection, setRewritingSection] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GeneratedScript | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const handleGenerate = async () => {
    if (!topic.trim()) {
      setError("Veuillez décrire le sujet de votre vidéo YouTube.");
      return;
    }
    if (!consumeCredits(costs.script, `Script YouTube : ${topic.slice(0, 32)}`, "Scripts")) {
      return;
    }
    setError(null);
    setGenerating(true);
    const jobId = startJob("script", `Script : ${topic.slice(0, 36)}`);

    try {
      const res = await apiRequest<{ script: GeneratedScript }>("/api/ai/script", {
        method: "POST",
        body: JSON.stringify({
          topic,
          style,
          tone,
          audience,
          length,
          targetMinutes,
          outputLanguage: resolvedLanguage,
        }),
      });
      setDraft(res.script);
      const bestTitle = res.script.titles?.[0] || topic;
      setDraftTitle(bestTitle);
      const newProject: ScriptProject = {
        id: crypto.randomUUID(),
        title: bestTitle,
        topic,
        style,
        tone,
        length,
        targetMinutes,
        content: res.script,
        folderId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveScript(newProject);
      setActiveId(newProject.id);
      updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
      notify("Script généré et sauvegardé dans vos projets.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur lors de la génération du script.";
      setError(msg);
      updateJob(jobId, { status: "failed", error: msg });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveCurrent = () => {
    if (!draft) return;
    const now = new Date().toISOString();
    const id = activeId || crypto.randomUUID();
    const existing = scripts.find((s) => s.id === id);
    saveScript({
      id,
      title: draftTitle || draft.titles[0] || "Script sans titre",
      topic: topic || existing?.topic || "",
      style,
      tone,
      length,
      targetMinutes,
      content: draft,
      folderId: existing?.folderId || null,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    setActiveId(id);
    notify("Modifications enregistrées.", "success");
  };

  const handleRewrite = async (key: string, currentText: string, instruction: string, apply: (next: string) => void) => {
    if (!currentText.trim()) return;
    if (!consumeCredits(costs.rewrite, `Réécriture (${instruction})`, "Scripts")) return;
    setRewritingSection(key);
    setError(null);
    try {
      const res = await apiRequest<{ text: string }>("/api/ai/script/rewrite", {
        method: "POST",
        body: JSON.stringify({ text: currentText, instruction, outputLanguage: resolvedLanguage }),
      });
      apply(res.text);
      notify("Passage amélioré.", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la réécriture.");
    } finally {
      setRewritingSection(null);
    }
  };

  const buildFullNarration = (s: GeneratedScript): string => {
    const parts = [s.hook, s.intro, ...s.sections.map((sec) => sec.narration), s.conclusion, s.cta];
    return parts.filter(Boolean).join("\n\n");
  };

  const exportMarkdown = () => {
    if (!draft) return;
    const md = [
      `# ${draftTitle || draft.titles[0]}`,
      "",
      "## Titres proposés",
      ...draft.titles.map((t) => `- ${t}`),
      "",
      "## Hook",
      draft.hook,
      "",
      "## Introduction",
      draft.intro,
      "",
      "## Développement",
      ...draft.sections.flatMap((sec) => [
        `### ${sec.timestamp} — ${sec.heading}`,
        sec.narration,
        `*Visuel / B-roll : ${sec.visualCue}*`,
        "",
      ]),
      "## Conclusion",
      draft.conclusion,
      "",
      "## Appel à l'action",
      draft.cta,
      "",
      "## Description SEO",
      draft.seoDescription,
      "",
      `**Mots-clés :** ${draft.keywords.join(", ")}`,
      `**Hashtags :** ${draft.hashtags.join(" ")}`,
    ].join("\n");
    triggerDownload(new Blob([md], { type: "text/markdown;charset=utf-8" }), `${(draftTitle || "script").slice(0, 40)}.md`);
  };

  const openSaved = (p: ScriptProject) => {
    setActiveId(p.id);
    setDraft(p.content);
    setDraftTitle(p.title);
    setTopic(p.topic);
    setStyle(p.style);
    setTone(p.tone);
    setLength(p.length);
    setTargetMinutes(p.targetMinutes);
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.scriptsTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.scriptsSub}
          </p>
        </div>
        <span
          className={`text-xs font-mono tabular-nums ${
            unlimitedAccess
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          {unlimitedAccess
            ? t.freeWithCode
            : `${t.costLabel} : ${costs.script} ${t.credits.toLowerCase()} / script · ${costs.rewrite} / réécriture`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Configuration & Saved Scripts */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Sujet de la vidéo
              </label>
              <textarea
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                rows={3}
                placeholder="ex. Comment la photographie argentique revient en force chez les jeunes créateurs..."
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Style rédactionnel
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStyle(s.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                      style === s.id
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Format
                </label>
                <select
                  value={length}
                  onChange={(e) => {
                    const next = e.target.value as ScriptLength;
                    setLength(next);
                    setTargetMinutes(next === "court" ? 2 : next === "long" ? 18 : 10);
                  }}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  <option value="court">Court (1–3 min)</option>
                  <option value="moyen">Moyen (8–12 min)</option>
                  <option value="long">Long (15–25 min)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Durée (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={45}
                  value={targetMinutes}
                  onChange={(e) => setTargetMinutes(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Ton éditorial
              </label>
              <input
                type="text"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Audience cible
              </label>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                {t.outputLangLabel}
              </label>
              <select
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.englishName}>
                    {lang.nativeName} ({lang.englishName})
                  </option>
                ))}
                <option value="__custom__">+ Other / Autre langue…</option>
              </select>
              {outputLanguage === "__custom__" && (
                <input
                  type="text"
                  value={customLanguage}
                  onChange={(e) => setCustomLanguage(e.target.value)}
                  placeholder="ex. Catalan, Bambara, Persian, Greek..."
                  className="mt-2 w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                />
              )}
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white transition-colors"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              {generating ? t.generating : t.generateScript}
            </button>
          </div>

          {/* Saved scripts */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Scripts enregistrés ({scripts.length})
              </h2>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-72 overflow-y-auto">
              {scripts.length === 0 ? (
                <p className="p-4 text-xs text-zinc-500 dark:text-zinc-400">
                  Vos scripts générés apparaîtront ici automatiquement.
                </p>
              ) : (
                scripts.map((s) => (
                  <div
                    key={s.id}
                    className={`p-3 flex items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors ${
                      activeId === s.id ? "bg-blue-50/70 dark:bg-blue-950/30" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openSaved(s)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {s.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                        {s.style} · {s.targetMinutes} min
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteScript(s.id)}
                      className="p-1.5 text-zinc-400 hover:text-red-500 transition-colors"
                      aria-label="Supprimer le script"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        {/* Right: Script Editor */}
        <section className="lg:col-span-8">
          {!draft ? (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-12 text-center bg-white/50 dark:bg-[#13151b]/60">
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
                Prêt à structurer votre prochaine vidéo
              </h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2 max-w-md mx-auto">
                Saisissez un sujet à gauche, choisissez le style et la durée. Le script complet inclura les titres, le hook d'ouverture, les plans visuels et les métadonnées SEO.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-6 space-y-6">
              {/* Header Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="flex-1 min-w-[220px] text-xl font-semibold bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveCurrent}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Sauvegarder
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(buildFullNarration(draft));
                      notify("Narration copiée dans le presse-papiers.", "success");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copier
                  </button>
                  <button
                    type="button"
                    onClick={exportMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .MD
                  </button>
                  <button
                    type="button"
                    onClick={() => sendTextToVoiceover(buildFullNarration(draft))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    {t.sendToVoiceover}
                  </button>
                </div>
              </div>

              {/* Titles suggestions */}
              <div>
                <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
                  Propositions de titres accrocheurs
                </h3>
                <div className="space-y-1.5">
                  {draft.titles.map((t, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setDraftTitle(t)}
                      className="block w-full text-left text-sm px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 text-zinc-800 dark:text-zinc-200 transition-colors"
                    >
                      0{i + 1}. {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hook */}
              <div className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Hook (00:00 – 00:10)
                  </h3>
                  <button
                    type="button"
                    disabled={rewritingSection === "hook"}
                    onClick={() =>
                      handleRewrite(
                        "hook",
                        draft.hook,
                        "Rends ce hook encore plus percutant et direct pour maximiser la rétention des 10 premières secondes.",
                        (next) => setDraft({ ...draft, hook: next })
                      )
                    }
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    {rewritingSection === "hook" ? "Optimisation..." : "Optimiser le hook"}
                  </button>
                </div>
                <textarea
                  value={draft.hook}
                  onChange={(e) => setDraft({ ...draft, hook: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm leading-relaxed text-zinc-900 dark:text-zinc-100"
                />
              </div>

              {/* Intro */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Introduction
                  </h3>
                  <button
                    type="button"
                    disabled={rewritingSection === "intro"}
                    onClick={() =>
                      handleRewrite("intro", draft.intro, "Corrige le style et rends le rythme plus fluide et oral.", (next) =>
                        setDraft({ ...draft, intro: next })
                      )
                    }
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    {rewritingSection === "intro" ? "Réécriture..." : "Améliorer"}
                  </button>
                </div>
                <textarea
                  value={draft.intro}
                  onChange={(e) => setDraft({ ...draft, intro: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm leading-relaxed text-zinc-900 dark:text-zinc-100"
                />
              </div>

              {/* Sections */}
              <div className="space-y-4 border-t border-zinc-200 dark:border-zinc-800 pt-5">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Développement détaillé
                </h3>
                {draft.sections.map((sec, idx) => (
                  <div key={idx} className="space-y-2 pb-4 border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        <span className="font-mono tabular-nums text-xs text-zinc-500 dark:text-zinc-400">
                          {sec.timestamp}
                        </span>
                        <span>·</span>
                        <span>{sec.heading}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={rewritingSection === `sec-${idx}`}
                          onClick={() =>
                            handleRewrite(
                              `sec-${idx}`,
                              sec.narration,
                              "Raccourcis légèrement pour un rythme plus nerveux tout en gardant les faits clés.",
                              (next) => {
                                const sections = [...draft.sections];
                                sections[idx] = { ...sec, narration: next };
                                setDraft({ ...draft, sections });
                              }
                            )
                          }
                          className="text-xs text-zinc-500 hover:text-blue-600 whitespace-nowrap"
                        >
                          Raccourcir
                        </button>
                        <button
                          type="button"
                          disabled={rewritingSection === `sec-${idx}`}
                          onClick={() =>
                            handleRewrite(
                              `sec-${idx}`,
                              sec.narration,
                              "Développe davantage avec un exemple concret et des transitions naturelles.",
                              (next) => {
                                const sections = [...draft.sections];
                                sections[idx] = { ...sec, narration: next };
                                setDraft({ ...draft, sections });
                              }
                            )
                          }
                          className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                        >
                          Enrichir
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={sec.narration}
                      onChange={(e) => {
                        const sections = [...draft.sections];
                        sections[idx] = { ...sec, narration: e.target.value };
                        setDraft({ ...draft, sections });
                      }}
                      rows={4}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm leading-relaxed text-zinc-900 dark:text-zinc-100"
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Indication visuelle / B-roll : {sec.visualCue}
                    </p>
                  </div>
                ))}
              </div>

              {/* Conclusion & CTA */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-zinc-200 dark:border-zinc-800 pt-5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Conclusion
                  </label>
                  <textarea
                    value={draft.conclusion}
                    onChange={(e) => setDraft({ ...draft, conclusion: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Appel à l'action (CTA)
                  </label>
                  <textarea
                    value={draft.cta}
                    onChange={(e) => setDraft({ ...draft, cta: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              {/* SEO Metadata */}
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-5 space-y-3">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Description YouTube SEO
                </h3>
                <textarea
                  value={draft.seoDescription}
                  onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100"
                />
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">Mots-clés :</span>{" "}
                  {draft.keywords.join(" · ")}
                </p>
                <p className="text-xs text-blue-600 dark:text-blue-400">
                  {draft.hashtags.join(" ")}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
