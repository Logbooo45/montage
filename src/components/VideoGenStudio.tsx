import { useEffect, useState } from "react";
import { Clapperboard, Download, Film, Loader2, Upload, Video } from "lucide-react";
import { apiRequest } from "../lib/api";
import { base64ToBlob, blobToBase64, formatFileSize, triggerDownload } from "../lib/audioUtils";
import { renderKenBurnsVideo } from "../lib/videoExport";
import type { CameraMotion } from "../lib/videoExport";
import { useStudio } from "../lib/store";
import type { FilterPreset, MediaAsset } from "../types/studio";
import { AssetThumb } from "./AssetMedia";

const MOTION_PRESETS: Array<{ id: CameraMotion; label: string; prompt: string }> = [
  { id: "zoom-in", label: "Zoom avant lent", prompt: "Travelling avant cinématographique lent et fluide vers le sujet principal." },
  { id: "zoom-out", label: "Zoom arrière", prompt: "Mouvement de recul progressif révélant l'ensemble de l'environnement." },
  { id: "pan-right", label: "Panoramique droite", prompt: "Panoramique horizontal doux de la gauche vers la droite." },
  { id: "pan-left", label: "Panoramique gauche", prompt: "Panoramique horizontal doux de la droite vers la gauche." },
  { id: "tilt-up", label: "Inclinaison haute", prompt: "Mouvement vertical ascendant révélant l'horizon et la lumière." },
  { id: "orbit", label: "Orbite légère", prompt: "Dérive caméra organique en légère orbite autour de la scène." },
];

export function VideoGenStudio() {
  const {
    assets,
    addAssetWithBlob,
    getAssetUrl,
    pendingVideoAssetId,
    clearPendingVideoAssetId,
    costs,
    consumeCredits,
    startJob,
    updateJob,
    sendAssetToEditor,
    notify,
    t,
    unlimitedAccess,
  } = useStudio();

  const [mode, setMode] = useState<"image-to-video" | "text-to-video">("image-to-video");
  const [engine, setEngine] = useState<"local-ken-burns" | "gemini-omni">("local-ken-burns");
  const [prompt, setPrompt] = useState(
    "Mouvement de caméra cinématographique lent, brume légère en déplacement naturel, profondeur de champ douce."
  );
  const [motion, setMotion] = useState<CameraMotion>("zoom-in");
  const [filter, setFilter] = useState<FilterPreset>("cinema");
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [resolution, setResolution] = useState<"360p" | "720p" | "1080p" | "4k">("720p");
  const [durationSec, setDurationSec] = useState(5);

  const [sourceAssetId, setSourceAssetId] = useState<string>("");
  const [sourceUrl, setSourceUrl] = useState<string>("");
  const [sourceBase64, setSourceBase64] = useState<string>("");
  const [sourceMime, setSourceMime] = useState<string>("image/jpeg");

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultAsset, setResultAsset] = useState<MediaAsset | null>(null);

  const imageAssets = assets.filter((a) => a.kind === "image");
  const videoAssets = assets.filter((a) => a.kind === "video");

  const selectSourceAsset = async (asset: MediaAsset) => {
    setSourceAssetId(asset.id);
    const url = await getAssetUrl(asset);
    if (!url) return;
    setSourceUrl(url);
    const res = await fetch(url);
    const blob = await res.blob();
    setSourceBase64(await blobToBase64(blob));
    setSourceMime(blob.type || asset.mimeType);
  };

  useEffect(() => {
    if (pendingVideoAssetId) {
      const target = assets.find((a) => a.id === pendingVideoAssetId);
      if (target) {
        setMode("image-to-video");
        selectSourceAsset(target);
      }
      clearPendingVideoAssetId();
    } else if (!sourceAssetId && imageAssets[0]) {
      selectSourceAsset(imageAssets[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingVideoAssetId]);

  const handleUploadImage = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) {
      setError("Veuillez importer une image valide.");
      return;
    }
    const url = URL.createObjectURL(file);
    setSourceAssetId("upload");
    setSourceUrl(url);
    setSourceBase64(await blobToBase64(file));
    setSourceMime(file.type);
    setError(null);
  };

  const handleGenerate = async () => {
    setError(null);
    if (engine === "local-ken-burns") {
      if (!sourceUrl) {
        setError("Sélectionnez ou importez une image à animer.");
        return;
      }
      setGenerating(true);
      setProgress(0);
      const jobId = startJob("video", `Animation caméra (${motion})`);
      try {
        const w = aspectRatio === "16:9" ? (resolution === "1080p" ? 1920 : 1280) : resolution === "1080p" ? 1080 : 720;
        const h = aspectRatio === "16:9" ? (resolution === "1080p" ? 1080 : 720) : resolution === "1080p" ? 1920 : 1280;
        const { blob, mimeType } = await renderKenBurnsVideo({
          imageSrc: sourceUrl,
          motion,
          durationSec,
          width: w,
          height: h,
          fps: 30,
          filter,
          onProgress: (p) => {
            setProgress(p);
            updateJob(jobId, { progress: p });
          },
        });
        if (resultUrl) URL.revokeObjectURL(resultUrl);
        setResultBlob(blob);
        setResultUrl(URL.createObjectURL(blob));

        const asset: MediaAsset = {
          id: crypto.randomUUID(),
          name: `Animation-${motion}-${durationSec}s.webm`,
          kind: "video",
          mimeType,
          sizeBytes: blob.size,
          durationSec,
          width: w,
          height: h,
          aspectRatio,
          source: "ken-burns",
          prompt: `Animation locale ${motion} (${filter})`,
          folderId: null,
          createdAt: new Date().toISOString(),
        };
        await addAssetWithBlob(asset, blob);
        setResultAsset(asset);
        updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
        notify("Vidéo animée générée et ajoutée à votre bibliothèque.", "success");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erreur de rendu local.";
        setError(msg);
        updateJob(jobId, { status: "failed", error: msg });
      } finally {
        setGenerating(false);
      }
      return;
    }

    // Real Gemini Omni Flash API call
    if (mode === "image-to-video" && !sourceBase64) {
      setError("Sélectionnez une image source pour le mode Image-to-Video.");
      return;
    }
    if (!prompt.trim()) {
      setError("Décrivez le mouvement ou la scène souhaitée.");
      return;
    }
    if (!consumeCredits(costs.videoAi, `Vidéo IA (${durationSec}s, ${resolution})`, "Vidéo")) return;

    setGenerating(true);
    setProgress(25);
    const jobId = startJob("video", `Gemini Omni Flash (${durationSec}s)`);

    try {
      const res = await apiRequest<{ videoBase64: string; mimeType: string; model: string }>("/api/ai/video", {
        method: "POST",
        body: JSON.stringify({
          prompt,
          imageBase64: mode === "image-to-video" ? sourceBase64 : undefined,
          imageMime: sourceMime,
          aspectRatio,
          resolution,
          durationSec,
        }),
      });
      const blob = base64ToBlob(res.videoBase64, res.mimeType || "video/mp4");
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      setResultBlob(blob);
      setResultUrl(URL.createObjectURL(blob));

      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        name: `Video-IA-${durationSec}s.mp4`,
        kind: "video",
        mimeType: res.mimeType || "video/mp4",
        sizeBytes: blob.size,
        durationSec,
        aspectRatio,
        source: "ai-video",
        model: res.model,
        prompt,
        folderId: null,
        createdAt: new Date().toISOString(),
      };
      await addAssetWithBlob(asset, blob);
      setResultAsset(asset);
      updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
      notify("Vidéo IA générée avec succès.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur lors de la génération vidéo IA.";
      setError(msg);
      updateJob(jobId, { status: "failed", error: msg });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.videoTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.videoSub}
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
            : `Local : 0 € · Gemini Omni : ${costs.videoAi} ${t.credits.toLowerCase()}`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
            {/* Engine Switch */}
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Moteur de génération
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => {
                    setEngine("local-ken-burns");
                    setMode("image-to-video");
                  }}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    engine === "local-ken-burns"
                      ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  Animateur caméra local
                </button>
                <button
                  type="button"
                  onClick={() => setEngine("gemini-omni")}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    engine === "gemini-omni"
                      ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  IA Gemini Omni Flash
                </button>
              </div>
            </div>

            {engine === "gemini-omni" && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode("image-to-video")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium border ${
                    mode === "image-to-video"
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
                  }`}
                >
                  Image-to-Video
                </button>
                <button
                  type="button"
                  onClick={() => setMode("text-to-video")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium border ${
                    mode === "text-to-video"
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
                  }`}
                >
                  Text-to-Video
                </button>
              </div>
            )}

            {/* Source image picker */}
            {mode === "image-to-video" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Image source
                  </label>
                  <label className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Importer
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadImage(e.target.files?.[0])}
                    />
                  </label>
                </div>
                {sourceUrl && (
                  <div className="aspect-[16/9] rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
                    <img src={sourceUrl} alt="Source" className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="grid grid-cols-4 gap-2">
                  {imageAssets.slice(0, 4).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => selectSourceAsset(a)}
                      className={`aspect-[4/3] rounded overflow-hidden border-2 transition-colors ${
                        sourceAssetId === a.id ? "border-blue-600" : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                    >
                      <AssetThumb asset={a} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Motion Presets */}
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Mouvement de caméra
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {MOTION_PRESETS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMotion(m.id);
                      if (engine === "gemini-omni") setPrompt(m.prompt);
                    }}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium border text-left transition-colors ${
                      motion === m.id
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {engine === "gemini-omni" ? (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Description du mouvement / de la scène
                </label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Étalonnage / Filtre
                </label>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as FilterPreset)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  <option value="none">Original</option>
                  <option value="cinema">Cinéma</option>
                  <option value="noir">Noir & Blanc</option>
                  <option value="warm">Tons chauds</option>
                  <option value="cool">Tons froids</option>
                  <option value="vintage">Argentique</option>
                  <option value="vivid">Contrasté vif</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Format
                </label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as "16:9" | "9:16")}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-2 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Résolution
                </label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as "360p" | "720p" | "1080p" | "4k")}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-2 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="360p">360p</option>
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                  {engine === "gemini-omni" && <option value="4k">4K</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Durée (s)
                </label>
                <input
                  type="number"
                  min={3}
                  max={15}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-xs font-mono tabular-nums text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clapperboard className="w-4 h-4" />}
              {generating
                ? engine === "local-ken-burns"
                  ? `Rendu en cours (${progress}%)`
                  : "Génération vidéo IA..."
                : engine === "local-ken-burns"
                ? t.createVideo
                : "Gemini Omni"}
            </button>

            {engine === "gemini-omni" && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Le moteur génératif IA Gemini Omni Flash nécessite une clé API facturée dans Paramètres &gt; Secrets. L'animateur caméra local fonctionne immédiatement hors-ligne en export WebM réel.
              </p>
            )}
          </div>
        </aside>

        {/* Right: Video Preview & Recent Videos */}
        <section className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Prévisualisation vidéo
            </h2>

            {!resultUrl ? (
              <div className="aspect-[16/9] rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 flex flex-col items-center justify-center text-center p-6">
                <Video className="w-9 h-9 text-zinc-400 mb-2" />
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Lancez un rendu pour prévisualiser et exporter votre séquence vidéo.
                </p>
              </div>
            ) : (
              <>
                <video
                  src={resultUrl}
                  controls
                  autoPlay
                  loop
                  className="w-full rounded-lg bg-black max-h-[420px]"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {aspectRatio} · {durationSec} s · {resultBlob ? formatFileSize(resultBlob.size) : ""}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {resultBlob && (
                      <button
                        type="button"
                        onClick={() => triggerDownload(resultBlob, resultAsset?.name || "video.webm")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                      >
                        <Download className="w-3.5 h-3.5" /> Télécharger
                      </button>
                    )}
                    {resultAsset && (
                      <button
                        type="button"
                        onClick={() => sendAssetToEditor(resultAsset)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-medium text-white"
                      >
                        <Film className="w-3.5 h-3.5" /> Envoyer au montage
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {videoAssets.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                Vidéos enregistrées ({videoAssets.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {videoAssets.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-hidden"
                  >
                    <div className="aspect-[16/9] bg-black">
                      <AssetThumb asset={v} />
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">{v.name}</p>
                        <p className="text-[11px] font-mono tabular-nums text-zinc-500">
                          {v.durationSec ? `${v.durationSec.toFixed(1)}s` : "Vidéo"} · {formatFileSize(v.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => sendAssetToEditor(v)}
                        className="text-xs font-medium text-blue-600 hover:underline shrink-0"
                      >
                        Monter
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
