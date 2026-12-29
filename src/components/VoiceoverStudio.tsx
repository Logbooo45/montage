import { useEffect, useRef, useState } from "react";
import { Download, Film, Loader2, Play, Plus, Square, Trash2, Volume2 } from "lucide-react";
import { apiRequest } from "../lib/api";
import { analyzeAudioBlob, base64ToBlob, formatFileSize, triggerDownload } from "../lib/audioUtils";
import { useStudio } from "../lib/store";
import { SUPPORTED_LANGUAGES } from "../lib/i18n";
import type { MediaAsset } from "../types/studio";

const VOICES = [
  { id: "Kore", label: "Kore", desc: "Féminine · Claire et posée" },
  { id: "Zephyr", label: "Zephyr", desc: "Féminine · Douce et narrative" },
  { id: "Puck", label: "Puck", desc: "Masculine · Dynamique et expressive" },
  { id: "Charon", label: "Charon", desc: "Masculine · Grave et documentaire" },
  { id: "Fenrir", label: "Fenrir", desc: "Masculine · Ferme et journalistique" },
] as const;

const LANGUAGES = [
  ...SUPPORTED_LANGUAGES.map((l) => ({
    id: l.bcp47,
    label: `${l.nativeName} (${l.englishName})`,
  })),
  { id: "fr-CA", label: "Français (Canada)" },
  { id: "en-GB", label: "English (UK)" },
  { id: "es-MX", label: "Español (México)" },
  { id: "pt-PT", label: "Português (Portugal)" },
];

const STYLE_PRESETS = [
  { id: "naturel", label: "Naturel", prompt: "Voix française naturelle, chaleureuse et fluide, diction nette." },
  { id: "documentaire", label: "Documentaire", prompt: "Ton posé, profond, documentaire cinéma, pauses respirées." },
  { id: "dynamique", label: "Dynamique", prompt: "Rythme enjoué, énergique, idéal pour vidéo YouTube ou publicité." },
  { id: "journaliste", label: "Actualité", prompt: "Ton journalistique professionnel, clair, neutre et précis." },
  { id: "story", label: "Storytelling", prompt: "Intonation narrative captivante, nuances émotionnelles mesurées." },
];

interface DialogueLine {
  id: string;
  speaker: string;
  voice: string;
  style: string;
  text: string;
}

export function VoiceoverStudio() {
  const {
    pendingVoiceText,
    clearPendingVoiceText,
    voiceProfiles,
    costs,
    consumeCredits,
    startJob,
    updateJob,
    addAssetWithBlob,
    sendAssetToEditor,
    notify,
    languageInfo,
    t,
    unlimitedAccess,
  } = useStudio();

  const [mode, setMode] = useState<"single" | "dialogue">("single");
  const [text, setText] = useState(
    "Bienvenue dans cet épisode. Aujourd'hui, nous allons découvrir comment construire une narration visuelle mémorable avec un rythme précis."
  );
  const [voice, setVoice] = useState<string>("Kore");
  const [language, setLanguage] = useState(languageInfo.bcp47);
  const [stylePreset, setStylePreset] = useState("naturel");
  const [customStyle, setCustomStyle] = useState(STYLE_PRESETS[0].prompt);
  const [speed, setSpeed] = useState(1.0);
  const [selectedProfileId, setSelectedProfileId] = useState<string>("");

  const [lines, setLines] = useState<DialogueLine[]>([
    {
      id: "l1",
      speaker: "Camille",
      voice: "Kore",
      style: "Animatrice curieuse et chaleureuse",
      text: "Salut tout le monde ! On parle aujourd'hui du montage vidéo moderne.",
    },
    {
      id: "l2",
      speaker: "Julien",
      voice: "Puck",
      style: "Invité expert, naturel et posé",
      text: "Oui, et le plus important reste la qualité de la voix off dès la première seconde.",
    },
  ]);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedAsset, setGeneratedAsset] = useState<MediaAsset | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (pendingVoiceText) {
      setMode("single");
      setText(pendingVoiceText);
      clearPendingVoiceText();
      notify("Script importé dans le studio Voix Off.", "info");
    }
  }, [pendingVoiceText, clearPendingVoiceText, notify]);

  useEffect(() => {
    setLanguage(languageInfo.bcp47);
  }, [languageInfo.bcp47]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  const applyProfile = (profileId: string) => {
    setSelectedProfileId(profileId);
    const p = voiceProfiles.find((vp) => vp.id === profileId);
    if (p) {
      setVoice(p.baseVoice);
      setCustomStyle(p.stylePrompt);
      setLanguage(p.language || "fr-FR");
    }
  };

  const handleGenerate = async () => {
    if (mode === "single" && !text.trim()) {
      setError("Veuillez saisir un texte à synthétiser.");
      return;
    }
    if (!consumeCredits(costs.tts, mode === "dialogue" ? "Voix off multi-locuteurs" : `Voix off (${voice})`, "Audio")) {
      return;
    }
    setError(null);
    setGenerating(true);
    const jobId = startJob("tts", mode === "dialogue" ? "Synthèse dialogue multi-voix" : `Voix off ${voice}`);

    try {
      const payload =
        mode === "dialogue"
          ? { mode: "dialogue", language, lines }
          : {
              mode: "single",
              text,
              voice,
              language,
              style: customStyle,
              voiceDesign: Boolean(selectedProfileId),
            };

      const res = await apiRequest<{ audioBase64: string; mimeType: string; model: string }>("/api/ai/tts", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const blob = base64ToBlob(res.audioBase64, res.mimeType || "audio/wav");
      const analysis = await analyzeAudioBlob(blob, 72).catch(() => ({
        durationSec: 0,
        waveform: Array.from({ length: 48 }, () => 0.35),
      }));

      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const nextUrl = URL.createObjectURL(blob);
      setAudioBlob(blob);
      setAudioUrl(nextUrl);
      setWaveform(analysis.waveform);
      setDuration(analysis.durationSec);

      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        name: mode === "dialogue" ? "Dialogue multi-voix.wav" : `Voix off ${voice}.wav`,
        kind: "audio",
        mimeType: res.mimeType || "audio/wav",
        sizeBytes: blob.size,
        durationSec: analysis.durationSec,
        source: "ai-tts",
        model: res.model,
        prompt: mode === "single" ? text.slice(0, 140) : `${lines.length} répliques`,
        folderId: "fld-voix",
        createdAt: new Date().toISOString(),
      };
      await addAssetWithBlob(asset, blob);
      setGeneratedAsset(asset);
      updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
      notify("Voix off générée et enregistrée dans la bibliothèque.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur lors de la génération vocale.";
      setError(msg);
      updateJob(jobId, { status: "failed", error: msg });
    } finally {
      setGenerating(false);
    }
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.playbackRate = speed;
      el.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.voiceoverTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.voiceoverSub}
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
            : `${t.costLabel} : ${costs.tts} ${t.credits.toLowerCase()}`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Controls */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 w-fit">
            <button
              type="button"
              onClick={() => setMode("single")}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === "single"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              Narration solo
            </button>
            <button
              type="button"
              onClick={() => setMode("dialogue")}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === "dialogue"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              Multi-locuteurs / Podcast
            </button>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-5">
            {mode === "single" ? (
              <>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Texte de la narration
                    </label>
                    <button
                      type="button"
                      onClick={() => setText((prev) => `${prev.trim()} ... `)}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      + Insérer une pause
                    </button>
                  </div>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={7}
                    placeholder="Collez ou écrivez votre texte en français..."
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-sm leading-relaxed text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
                  />
                  <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-1">
                    {text.length} / 5 000 caractères · ~{Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 2.4))} s estimées
                  </p>
                </div>

                {voiceProfiles.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Utiliser un profil vocal enregistré
                    </label>
                    <select
                      value={selectedProfileId}
                      onChange={(e) => applyProfile(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="">Voix standard du studio</option>
                      {voiceProfiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.baseVoice})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Voix
                    </label>
                    <select
                      value={voice}
                      onChange={(e) => setVoice(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    >
                      {VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} — {v.desc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Langue et accent
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Ton et émotion
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {STYLE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setStylePreset(p.id);
                          setCustomStyle(p.prompt);
                        }}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium border transition-colors whitespace-nowrap ${
                          stylePreset === p.id
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={customStyle}
                    onChange={(e) => setCustomStyle(e.target.value)}
                    placeholder="Direction d'intonation personnalisée..."
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {lines.map((line, idx) => (
                  <div
                    key={line.id}
                    className="pb-4 border-b border-zinc-200 dark:border-zinc-800 last:border-b-0 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={line.speaker}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...line, speaker: e.target.value };
                          setLines(next);
                        }}
                        className="w-32 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                        placeholder="Locuteur"
                      />
                      <select
                        value={line.voice}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...line, voice: e.target.value };
                          setLines(next);
                        }}
                        className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                      >
                        {VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={line.style}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...line, style: e.target.value };
                          setLines(next);
                        }}
                        className="flex-1 min-w-[140px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-300"
                        placeholder="Style (ex. enthousiaste)"
                      />
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLines(lines.filter((l) => l.id !== line.id))}
                          className="p-1 text-zinc-400 hover:text-red-500"
                          aria-label="Retirer la réplique"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <textarea
                      value={line.text}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...line, text: e.target.value };
                        setLines(next);
                      }}
                      rows={2}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setLines([
                      ...lines,
                      {
                        id: crypto.randomUUID(),
                        speaker: "Intervenant",
                        voice: "Zephyr",
                        style: "Naturel et attentif",
                        text: "",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter une réplique
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                  Vitesse de lecture
                </label>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="studio-slider w-28"
                />
                <span className="text-xs font-mono tabular-nums text-zinc-800 dark:text-zinc-200 w-10">
                  {speed.toFixed(2)}x
                </span>
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
                {generating ? t.generating : t.generateVoice}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Waveform Preview & Export */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-5">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Prévisualisation audio
            </h2>

            {!audioUrl ? (
              <div className="py-16 text-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700">
                <Volume2 className="w-8 h-8 mx-auto text-zinc-400 mb-2" />
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Votre piste audio apparaîtra ici avec sa forme d'onde.
                </p>
              </div>
            ) : (
              <>
                <audio
                  ref={audioRef}
                  src={audioUrl}
                  onEnded={() => setPlaying(false)}
                  className="hidden"
                />

                {/* Waveform display */}
                <div className="rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 h-36 flex items-center justify-between gap-[2px]">
                  {waveform.map((peak, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-full bg-blue-600/80 dark:bg-blue-500/85"
                      style={{ height: `${Math.max(8, Math.round(peak * 100))}%` }}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  <span>WAV · 24 kHz Mono</span>
                  <span>
                    {duration.toFixed(1)} s · {audioBlob ? formatFileSize(audioBlob.size) : ""}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-4 py-2 text-sm font-medium"
                  >
                    {playing ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {playing ? "Arrêter" : "Écouter"}
                  </button>
                  {audioBlob && (
                    <button
                      type="button"
                      onClick={() => triggerDownload(audioBlob, generatedAsset?.name || "voix-off.wav")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Download className="w-4 h-4" />
                      Télécharger WAV
                    </button>
                  )}
                  {generatedAsset && (
                    <button
                      type="button"
                      onClick={() => sendAssetToEditor(generatedAsset)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-sm font-medium text-white"
                    >
                      <Film className="w-4 h-4" />
                      Ajouter au montage
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
