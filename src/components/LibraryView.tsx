import { useMemo, useState } from "react";
import { Download, Film, FolderPlus, Search, Trash2, Upload, Video, X } from "lucide-react";
import { formatFileSize, triggerDownload } from "../lib/audioUtils";
import { useStudio } from "../lib/store";
import type { MediaAsset, MediaKind } from "../types/studio";
import { AssetThumb } from "./AssetMedia";

export function LibraryView() {
  const {
    assets,
    scripts,
    deleteScript,
    folders,
    createFolder,
    deleteFolder,
    addAssetWithBlob,
    deleteAsset,
    moveAssetToFolder,
    getAssetUrl,
    sendAssetToEditor,
    sendImageToVideo,
    user,
    plans,
    notify,
    t,
    unlimitedAccess,
  } = useStudio();

  const [filterKind, setFilterKind] = useState<"all" | MediaKind>("all");
  const [selectedFolder, setSelectedFolder] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const activePlan = plans.find((p) => p.id === user.planId) || plans[0];
  const totalBytes = assets.reduce((sum, a) => sum + (a.sizeBytes || 0), 0);
  const maxBytes = activePlan.storageLimitMb * 1024 * 1024;
  const pct = Math.min(100, Math.round((totalBytes / maxBytes) * 100));

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (filterKind !== "all" && a.kind !== filterKind) return false;
      if (selectedFolder !== "all") {
        if (selectedFolder === "root" && a.folderId !== null) return false;
        if (selectedFolder !== "root" && a.folderId !== selectedFolder) return false;
      }
      if (search.trim() && !a.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [assets, filterKind, selectedFolder, search]);

  const filteredScripts = useMemo(() => {
    if (filterKind !== "all" && filterKind !== "script") return [];
    return scripts.filter((s) =>
      search.trim() ? s.title.toLowerCase().includes(search.toLowerCase()) : true
    );
  }, [scripts, filterKind, search]);

  const handleCreateFolder = () => {
    if (!newFolderName.trim()) return;
    createFolder(newFolderName.trim());
    setNewFolderName("");
    notify("Dossier créé.", "success");
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      let kind: MediaKind = "image";
      if (file.type.startsWith("video/")) kind = "video";
      else if (file.type.startsWith("audio/")) kind = "audio";
      else if (!file.type.startsWith("image/")) continue;

      await addAssetWithBlob(
        {
          id: crypto.randomUUID(),
          name: file.name,
          kind,
          mimeType: file.type,
          sizeBytes: file.size,
          source: "upload",
          folderId: selectedFolder !== "all" && selectedFolder !== "root" ? selectedFolder : null,
          createdAt: new Date().toISOString(),
        },
        file
      );
    }
    notify("Import terminé.", "success");
  };

  const openPreview = async (asset: MediaAsset) => {
    setPreviewAsset(asset);
    const url = await getAssetUrl(asset);
    setPreviewUrl(url);
  };

  const handleDownload = async (asset: MediaAsset) => {
    const url = await getAssetUrl(asset);
    if (!url) return;
    const blob = await (await fetch(url)).blob();
    triggerDownload(blob, asset.name);
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.libraryTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.librarySub}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white cursor-pointer whitespace-nowrap">
          <Upload className="w-4 h-4" /> Importer des fichiers
          <input
            type="file"
            multiple
            accept="image/*,video/*,audio/*"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files)}
          />
        </label>
      </div>

      {/* Storage bar + Search + Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 w-fit">
          {[
            { id: "all", label: "Tout" },
            { id: "video", label: "Vidéos" },
            { id: "image", label: "Images" },
            { id: "audio", label: "Audio" },
            { id: "script", label: "Scripts" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterKind(t.id as "all" | MediaKind)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterKind === t.id
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un fichier..."
              className="pl-9 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] text-sm text-zinc-900 dark:text-zinc-100 w-56"
            />
          </div>
          <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {unlimitedAccess
              ? `${formatFileSize(totalBytes)} · ${t.unlimited}`
              : `${formatFileSize(totalBytes)} / ${activePlan.storageLimitMb} Mo (${pct}%)`}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Folders Sidebar */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-4 space-y-3">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Dossiers</h2>
            <div className="space-y-1 text-sm">
              {[
                { id: "all", name: "Tous les fichiers" },
                { id: "root", name: "Non classés" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFolder(f.id)}
                  className={`block w-full text-left px-3 py-1.5 rounded-md transition-colors ${
                    selectedFolder === f.id
                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {f.name}
                </button>
              ))}
              {folders.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-1 group">
                  <button
                    type="button"
                    onClick={() => setSelectedFolder(f.id)}
                    className={`flex-1 text-left px-3 py-1.5 rounded-md truncate transition-colors ${
                      selectedFolder === f.id
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium"
                        : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {f.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFolder(f.id)}
                    className="p-1 text-zinc-400 hover:text-red-500 opacity-0 group-hover:opacity-100"
                    aria-label="Supprimer le dossier"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex gap-1.5">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
                placeholder="Nouveau dossier..."
                className="flex-1 min-w-0 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1 text-xs"
              />
              <button
                type="button"
                onClick={handleCreateFolder}
                className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label="Créer le dossier"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Assets Grid */}
        <section className="lg:col-span-9 space-y-6">
          {filterKind !== "script" && (
            <div>
              {filteredAssets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  Aucun média ne correspond à ces critères.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredAssets.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-hidden flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => openPreview(a)}
                        className="aspect-[16/10] bg-zinc-900 overflow-hidden"
                      >
                        <AssetThumb asset={a} />
                      </button>
                      <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{a.name}</p>
                          <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {a.kind.toUpperCase()} · {formatFileSize(a.sizeBytes)}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                          <select
                            value={a.folderId || ""}
                            onChange={(e) => moveAssetToFolder(a.id, e.target.value || null)}
                            className="text-[11px] rounded border border-zinc-200 dark:border-zinc-800 bg-transparent px-1.5 py-0.5 text-zinc-600 dark:text-zinc-400 max-w-[100px]"
                          >
                            <option value="">Sans dossier</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1">
                            {a.kind === "image" && (
                              <button
                                type="button"
                                onClick={() => sendImageToVideo(a.id)}
                                className="p-1.5 text-zinc-500 hover:text-blue-600"
                                title="Animer en vidéo"
                              >
                                <Video className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => sendAssetToEditor(a)}
                              className="p-1.5 text-zinc-500 hover:text-blue-600"
                              title="Envoyer au montage"
                            >
                              <Film className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(a)}
                              className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                              title="Télécharger"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteAsset(a.id)}
                              className="p-1.5 text-zinc-500 hover:text-red-500"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {filteredScripts.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Scripts sauvegardés ({filteredScripts.length})
              </h3>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredScripts.map((s) => (
                  <div key={s.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{s.title}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {s.style} · {s.targetMinutes} min · {s.content.sections.length} sections
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteScript(s.id)}
                      className="p-1.5 text-zinc-400 hover:text-red-500"
                      aria-label="Supprimer le script"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Preview Lightbox */}
      {previewAsset && previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setPreviewAsset(null)}>
          <div
            className="max-w-3xl w-full rounded-xl border border-zinc-800 bg-[#13151b] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <p className="text-sm font-medium text-zinc-100 truncate">{previewAsset.name}</p>
              <button type="button" onClick={() => setPreviewAsset(null)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-black flex items-center justify-center max-h-[70vh]">
              {previewAsset.kind === "image" && (
                <img src={previewUrl} alt={previewAsset.name} className="max-h-[65vh] object-contain" />
              )}
              {previewAsset.kind === "video" && (
                <video src={previewUrl} controls autoPlay className="max-h-[65vh]" />
              )}
              {previewAsset.kind === "audio" && (
                <audio src={previewUrl} controls autoPlay className="w-full max-w-md" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
