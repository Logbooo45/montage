import { useState } from "react";
import { Download, Film, ImagePlus, Loader2, RefreshCw, Upload, Video, X } from "lucide-react";
import { apiRequest } from "../lib/api";
import { base64ToBlob, blobToBase64, formatFileSize, triggerDownload } from "../lib/audioUtils";
import { useStudio } from "../lib/store";
import type { MediaAsset } from "../types/studio";
import { AssetThumb } from "./AssetMedia";

const IMAGE_STYLES = [
  "Photoréaliste éditorial",
  "Cinématographique 35mm",
  "Portrait professionnel de studio",
  "Paysage naturel grand angle",
  "Illustration contemporaine",
  "Photographie publicitaire produit",
];

const ASPECT_RATIOS = ["16:9", "1:1", "9:16", "4:5"] as const;

export function ImageStudio() {
  const {
    assets,
    addAssetWithBlob,
    getAssetUrl,
    costs,
    consumeCredits,
    startJob,
    updateJob,
    sendImageToVideo,
    sendAssetToEditor,
    notify,
    t,
    unlimitedAccess,
  } = useStudio();

  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState(IMAGE_STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState<(typeof ASPECT_RATIOS)[number]>("16:9");
  const [quality, setQuality] = useState<"standard" | "pro">("standard");
  const [imageSize, setImageSize] = useState<"1K" | "2K" | "4K">("1K");

  const [refBase64, setRefBase64] = useState<string>("");
  const [refMime, setRefMime] = useState<string>("");
  const [refPreview, setRefPreview] = useState<string>("");

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<MediaAsset | null>(null);

  const imageAssets = assets.filter((a) => a.kind === "image");
  const creditCost = quality === "pro" ? costs.imagePro : costs.imageStandard;

  const handleUploadRef = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) {
      setError("Veuillez sélectionner une image valide (PNG, JPEG, WebP).");
      return;
    }
    const base64 = await blobToBase64(file);
    setRefBase64(base64);
    setRefMime(file.type);
    setRefPreview(URL.createObjectURL(file));
    setError(null);
  };

  const handleUseAssetAsRef = async (asset: MediaAsset) => {
    const url = await getAssetUrl(asset);
    if (!url) return;
    const res = await fetch(url);
    const blob = await res.blob();
    const base64 = await blobToBase64(blob);
    setRefBase64(base64);
    setRefMime(blob.type || asset.mimeType);
    setRefPreview(url);
    if (asset.prompt) setPrompt(asset.prompt);
    notify("Image chargée comme référence pour transformation.", "info");
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError("Décrivez l'image que vous souhaitez générer.");
      return;
    }
    if (!consumeCredits(creditCost, `Image IA (${aspectRatio}, ${quality})`, "Images")) return;

    setGenerating(true);
    setError(null);
    const jobId = startJob("image", `Image : ${prompt.slice(0, 32)}`);

    try {
      const res = await apiRequest<{ imageBase64: string; mimeType: string; model: string }>("/api/ai/image", {
        method: "POST",
        body: JSON.stringify({
          prompt,
          style,
          aspectRatio,
          quality,
          imageSize,
          referenceBase64: refBase64 || undefined,
          referenceMime: refMime || undefined,
        }),
      });

      const blob = base64ToBlob(res.imageBase64, res.mimeType || "image/png");
      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        name: `${prompt.slice(0, 36).replace(/[^\w\sÀ-ÿ-]/g, "").trim() || "Image IA"}.png`,
        kind: "image",
        mimeType: res.mimeType || "image/png",
        sizeBytes: blob.size,
        aspectRatio,
        source: "ai-image",
        model: res.model,
        prompt,
        folderId: null,
        createdAt: new Date().toISOString(),
      };
      await addAssetWithBlob(asset, blob);
      setSelectedAsset(asset);
      updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
      notify("Image générée et sauvegardée dans la bibliothèque.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur lors de la génération d'image.";
      setError(msg);
      updateJob(jobId, { status: "failed", error: msg });
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (asset: MediaAsset) => {
    const url = await getAssetUrl(asset);
    if (!url) return;
    const res = await fetch(url);
    const blob = await res.blob();
    triggerDownload(blob, asset.name);
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.imagesTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.imagesSub}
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
            : `${t.costLabel} : ${creditCost} ${t.credits.toLowerCase()} / image`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Prompt Controls */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Description de l'image
              </label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={4}
                placeholder="ex. Un studio d'architecture minimaliste en bois clair et béton brut, lumière dorée du matin traversant de grandes baies vitrées..."
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Direction artistique
              </label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              >
                {IMAGE_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Format
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {ASPECT_RATIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`rounded-md py-1.5 text-xs font-mono tabular-nums border transition-colors ${
                      aspectRatio === r
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Moteur
                </label>
                <select
                  value={quality}
                  onChange={(e) => setQuality(e.target.value as "standard" | "pro")}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  <option value="standard">Standard (Rapide)</option>
                  <option value="pro">Pro (Nano Banana 3)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Résolution
                </label>
                <select
                  value={imageSize}
                  onChange={(e) => setImageSize(e.target.value as "1K" | "2K" | "4K")}
                  disabled={quality !== "pro"}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
                >
                  <option value="1K">1K</option>
                  <option value="2K">2K</option>
                  <option value="4K">4K</option>
                </select>
              </div>
            </div>

            {/* Optional reference image */}
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Image de référence (optionnel)
                </label>
                {refPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setRefBase64("");
                      setRefMime("");
                      setRefPreview("");
                    }}
                    className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-red-500"
                  >
                    <X className="w-3.5 h-3.5" /> Retirer
                  </button>
                )}
              </div>
              {refPreview ? (
                <div className="aspect-[16/9] rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
                  <img src={refPreview} alt="Référence" className="w-full h-full object-cover" />
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 py-4 text-xs text-zinc-500 hover:border-blue-600 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  Importer une image à modifier
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadRef(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              {generating ? t.generating : refBase64 ? "Transformer l'image" : t.generateImage}
            </button>

            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Les modèles Gemini Image (Flash Lite & Nano Banana 3) nécessitent une clé API avec facturation activée dans Paramètres &gt; Secrets.
            </p>
          </div>
        </aside>

        {/* Right: Gallery & Inspector */}
        <section className="lg:col-span-8 space-y-5">
          {selectedAsset && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-hidden">
              <div className="aspect-[16/9] max-h-[420px] w-full bg-zinc-950 flex items-center justify-center">
                <AssetThumb asset={selectedAsset} className="max-h-[420px] w-full object-contain" />
              </div>
              <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {selectedAsset.name}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {selectedAsset.aspectRatio || "—"} · {formatFileSize(selectedAsset.sizeBytes)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleUseAssetAsRef(selectedAsset)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => sendImageToVideo(selectedAsset.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Video className="w-3.5 h-3.5" /> Animer
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAssetToEditor(selectedAsset)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    <Film className="w-3.5 h-3.5" /> Montage
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(selectedAsset)}
                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200"
                    aria-label="Télécharger"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
              Historique et galerie ({imageAssets.length})
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {imageAssets.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedAsset(img)}
                  className={`group text-left rounded-lg border overflow-hidden transition-colors bg-white dark:bg-[#13151b] ${
                    selectedAsset?.id === img.id
                      ? "border-blue-600"
                      : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600"
                  }`}
                >
                  <div className="aspect-[4/3] bg-zinc-900 overflow-hidden">
                    <AssetThumb asset={img} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">{img.name}</p>
                    <p className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {img.aspectRatio || "4:3"} · {formatFileSize(img.sizeBytes)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
