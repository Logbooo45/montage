import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Loader2,
  Lock,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Sliders,
  Subtitles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  blobToBase64,
  detectSilences,
  formatSrtTime,
  formatTimecode,
  synthesizeSfx,
  triggerDownload,
} from "../lib/audioUtils";
import { drawTimelineFrame, pickSupportedMime } from "../lib/videoExport";
import { SUPPORTED_LANGUAGES } from "../lib/i18n";
import { useStudio } from "../lib/store";
import type {
  FilterPreset,
  MediaAsset,
  TextAnimation,
  TimelineClip,
  TimelineTrack,
  TransitionType,
} from "../types/studio";
import { AssetThumb } from "./AssetMedia";

const INITIAL_TRACKS: TimelineTrack[] = [
  { id: "trk-text", name: "Texte / Sous-titres", type: "text", muted: false, locked: false, hidden: false },
  { id: "trk-overlay", name: "Incrustation / B-roll", type: "overlay", muted: false, locked: false, hidden: false },
  { id: "trk-video", name: "Piste vidéo principale", type: "video", muted: false, locked: false, hidden: false },
  { id: "trk-audio", name: "Voix off / Audio", type: "audio", muted: false, locked: false, hidden: false },
  { id: "trk-music", name: "Musique & Effets", type: "music", muted: false, locked: false, hidden: false },
];

const ASPECT_DIMS: Record<"16:9" | "9:16" | "1:1" | "4:5", { w: number; h: number }> = {
  "16:9": { w: 1280, h: 720 },
  "9:16": { w: 720, h: 1280 },
  "1:1": { w: 900, h: 900 },
  "4:5": { w: 720, h: 900 },
};

const TITLE_TEMPLATES = [
  { label: "Titre principal", text: "VOTRE TITRE ICI", fontSize: 52, textY: 50, textBg: "transparent", textAnimation: "pop" as TextAnimation },
  { label: "Bandeau inférieur", text: "Chapitre 01 — Introduction", fontSize: 32, textY: 84, textBg: "rgba(11,12,15,0.78)", textAnimation: "slide-up" as TextAnimation },
  { label: "Sous-titre net", text: "Texte du sous-titre synchronisé", fontSize: 30, textY: 86, textBg: "rgba(0,0,0,0.65)", textAnimation: "fade" as TextAnimation },
];

export function VideoEditorStudio() {
  const {
    assets,
    addAssetWithBlob,
    getAssetUrl,
    consumePendingEditorClips,
    costs,
    consumeCredits,
    startJob,
    updateJob,
    notify,
    languageInfo,
    t,
  } = useStudio();

  const [tracks, setTracks] = useState<TimelineTrack[]>(INITIAL_TRACKS);
  const [clips, setClips] = useState<TimelineClip[]>(() => [
    {
      id: "seed-c1",
      trackId: "trk-video",
      kind: "image",
      assetId: "demo-arch-01",
      name: "Arches Brutalistes.jpg",
      startSec: 0,
      durationSec: 4.5,
      trimStartSec: 0,
      sourceDurationSec: 12,
      speed: 1,
      volume: 1,
      fadeInSec: 0.4,
      fadeOutSec: 0,
      scale: 1,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
      brightness: 100,
      contrast: 106,
      saturation: 95,
      blur: 0,
      filter: "cinema",
      transitionIn: "fade",
      transitionOut: "none",
    },
    {
      id: "seed-c2",
      trackId: "trk-video",
      kind: "image",
      assetId: "demo-cliffs-02",
      name: "Falaises Volcaniques.jpg",
      startSec: 4.5,
      durationSec: 4.5,
      trimStartSec: 0,
      sourceDurationSec: 12,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0.5,
      scale: 1,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
      brightness: 100,
      contrast: 105,
      saturation: 100,
      blur: 0,
      filter: "cool",
      transitionIn: "zoom",
      transitionOut: "fade",
    },
    {
      id: "seed-t1",
      trackId: "trk-text",
      kind: "text",
      name: "Titre d'ouverture",
      startSec: 0.4,
      durationSec: 3.6,
      trimStartSec: 0,
      sourceDurationSec: 10,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      scale: 1,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      blur: 0,
      filter: "none",
      transitionIn: "none",
      transitionOut: "none",
      text: "L'architecture du silence",
      fontSize: 48,
      fontFamily: "Plus Jakarta Sans",
      textColor: "#FFFFFF",
      textBg: "rgba(11,12,15,0.65)",
      textY: 82,
      textAnimation: "slide-up",
    },
  ]);

  const [historyPast, setHistoryPast] = useState<TimelineClip[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<TimelineClip[][]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>("seed-c1");
  const [leftTab, setLeftTab] = useState<"media" | "text" | "audio" | "ai">("media");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1" | "4:5">("16:9");
  const [pxPerSec, setPxPerSec] = useState(64);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Smart AI & Export states
  const [aiBusy, setAiBusy] = useState(false);
  const [translateLang, setTranslateLang] = useState("English");
  const [customTranslateLang, setCustomTranslateLang] = useState("");
  const [autoGoal, setAutoGoal] = useState("Documentaire moderne rythmé");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"webm" | "mp4">("webm");
  const [exportRes, setExportRes] = useState<"480p" | "720p" | "1080p" | "2K" | "4K">("1080p");
  const [exportFps, setExportFps] = useState<24 | 25 | 30 | 50 | 60>(30);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaElsRef = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const draggingRef = useRef<{
    clipId: string;
    mode: "move" | "trim-end";
    startX: number;
    origStart: number;
    origDur: number;
  } | null>(null);

  const totalDuration = useMemo(() => {
    const maxEnd = clips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 9);
    return Math.ceil(maxEnd + 2);
  }, [clips]);

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) || null,
    [clips, selectedClipId]
  );

  // Push history helper
  const commitClips = useCallback(
    (updater: (prev: TimelineClip[]) => TimelineClip[]) => {
      setClips((prev) => {
        setHistoryPast((h) => [...h.slice(-24), prev]);
        setHistoryFuture([]);
        return updater(prev);
      });
    },
    []
  );

  const undo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((f) => [clips, ...f]);
      setClips(previous);
      return past.slice(0, -1);
    });
  }, [clips]);

  const redo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setHistoryPast((p) => [...p, clips]);
      setClips(next);
      return fut.slice(1);
    });
  }, [clips]);

  // Consume cross-studio handoff clips
  useEffect(() => {
    const incoming = consumePendingEditorClips();
    if (incoming.length > 0) {
      commitClips((prev) => {
        let next = [...prev];
        for (const c of incoming) {
          const sameTrack = next.filter((x) => x.trackId === c.trackId);
          const end = sameTrack.reduce((m, x) => Math.max(m, x.startSec + x.durationSec), 0);
          next.push({ ...c, startSec: end });
        }
        return next;
      });
      setSelectedClipId(incoming[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preload media elements for canvas & audio playback
  useEffect(() => {
    let active = true;
    const neededAssetIds = new Set(clips.map((c) => c.assetId).filter((x): x is string => Boolean(x)));
    for (const id of neededAssetIds) {
      const asset = assets.find((a) => a.id === id);
      if (!asset) continue;
      if (asset.kind === "audio" && !audioElsRef.current.has(id)) {
        getAssetUrl(asset).then((url) => {
          if (!url || !active) return;
          const el = new Audio(url);
          el.preload = "auto";
          audioElsRef.current.set(id, el);
        });
      } else if ((asset.kind === "image" || asset.kind === "video") && !mediaElsRef.current.has(id)) {
        getAssetUrl(asset).then((url) => {
          if (!url || !active) return;
          if (asset.kind === "image") {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => renderNow(currentTime);
            img.src = url;
            mediaElsRef.current.set(id, img);
          } else {
            const vid = document.createElement("video");
            vid.crossOrigin = "anonymous";
            vid.src = url;
            vid.muted = true;
            vid.playsInline = true;
            vid.preload = "auto";
            mediaElsRef.current.set(id, vid);
          }
        });
      }
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, assets, getAssetUrl]);

  const mutedTrackIds = useMemo(() => new Set(tracks.filter((t) => t.muted).map((t) => t.id)), [tracks]);
  const hiddenTrackIds = useMemo(() => new Set(tracks.filter((t) => t.hidden).map((t) => t.id)), [tracks]);

  const renderNow = useCallback(
    (t: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawTimelineFrame(ctx, canvas.width, canvas.height, t, clips, mutedTrackIds, hiddenTrackIds, mediaElsRef.current);
    },
    [clips, mutedTrackIds, hiddenTrackIds]
  );

  useEffect(() => {
    renderNow(currentTime);
  }, [currentTime, clips, aspect, renderNow]);

  // Playback loop (synchronizes video/audio elements + canvas)
  useEffect(() => {
    if (!playing) {
      audioElsRef.current.forEach((a) => a.pause());
      mediaElsRef.current.forEach((m) => {
        if (m instanceof HTMLVideoElement) m.pause();
      });
      return;
    }

    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration - 1) {
          setPlaying(false);
          return 0;
        }
        // Sync media elements
        for (const clip of clips) {
          if (!clip.assetId) continue;
          const inside = next >= clip.startSec && next < clip.startSec + clip.durationSec;
          const muted = mutedTrackIds.has(clip.trackId);
          if (clip.kind === "audio") {
            const a = audioElsRef.current.get(clip.assetId);
            if (!a) continue;
            if (inside && !muted) {
              const targetT = clip.trimStartSec + (next - clip.startSec) * clip.speed;
              if (Math.abs(a.currentTime - targetT) > 0.25) a.currentTime = targetT;
              a.playbackRate = clip.speed;
              a.volume = Math.max(0, Math.min(1, clip.volume));
              if (a.paused) a.play().catch(() => {});
            } else if (!a.paused) {
              a.pause();
            }
          } else if (clip.kind === "video") {
            const v = mediaElsRef.current.get(clip.assetId);
            if (!(v instanceof HTMLVideoElement)) continue;
            if (inside && !hiddenTrackIds.has(clip.trackId)) {
              const targetT = clip.trimStartSec + (next - clip.startSec) * clip.speed;
              if (Math.abs(v.currentTime - targetT) > 0.28) v.currentTime = targetT;
              v.playbackRate = clip.speed;
              v.muted = muted || clip.volume === 0;
              v.volume = Math.max(0, Math.min(1, clip.volume));
              if (v.paused) v.play().catch(() => {});
            } else if (!v.paused) {
              v.pause();
            }
          }
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, clips, totalDuration, mutedTrackIds, hiddenTrackIds]);

  // Split, Duplicate, Delete
  const splitSelected = useCallback(() => {
    if (!selectedClip) return;
    if (currentTime <= selectedClip.startSec + 0.15 || currentTime >= selectedClip.startSec + selectedClip.durationSec - 0.15) {
      notify("Placez la tête de lecture à l'intérieur du clip sélectionné pour le diviser.", "info");
      return;
    }
    const leftDur = currentTime - selectedClip.startSec;
    const rightDur = selectedClip.durationSec - leftDur;
    const rightClip: TimelineClip = {
      ...selectedClip,
      id: crypto.randomUUID(),
      startSec: currentTime,
      durationSec: rightDur,
      trimStartSec: selectedClip.trimStartSec + leftDur * selectedClip.speed,
    };
    commitClips((prev) =>
      prev.flatMap((c) => (c.id === selectedClip.id ? [{ ...c, durationSec: leftDur }, rightClip] : [c]))
    );
    setSelectedClipId(rightClip.id);
    notify("Séquence divisée.", "success");
  }, [selectedClip, currentTime, commitClips, notify]);

  const duplicateSelected = useCallback(() => {
    if (!selectedClip) return;
    const dup: TimelineClip = {
      ...selectedClip,
      id: crypto.randomUUID(),
      startSec: selectedClip.startSec + selectedClip.durationSec,
    };
    commitClips((prev) => [...prev, dup]);
    setSelectedClipId(dup.id);
  }, [selectedClip, commitClips]);

  const deleteSelected = useCallback(() => {
    if (!selectedClip) return;
    commitClips((prev) => prev.filter((c) => c.id !== selectedClip.id));
    setSelectedClipId(null);
  }, [selectedClip, commitClips]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "s" || e.key === "S") {
        splitSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        deleteSelected();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [splitSelected, deleteSelected, undo, redo]);

  // Pointer drag on timeline clips
  useEffect(() => {
    const onMove = (ev: MouseEvent) => {
      const d = draggingRef.current;
      if (!d) return;
      const dx = ev.clientX - d.startX;
      const dt = dx / pxPerSec;
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== d.clipId) return c;
          if (d.mode === "move") {
            return { ...c, startSec: Math.max(0, Number((d.origStart + dt).toFixed(2))) };
          }
          return { ...c, durationSec: Math.max(0.5, Number((d.origDur + dt).toFixed(2))) };
        })
      );
    };
    const onUp = () => {
      draggingRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [pxPerSec]);

  // Import local file directly into editor & library
  const handleUploadMedia = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      let kind: MediaAsset["kind"] = "image";
      if (file.type.startsWith("video/")) kind = "video";
      else if (file.type.startsWith("audio/")) kind = "audio";
      else if (!file.type.startsWith("image/")) continue;

      let durationSec = kind === "image" ? 5 : 6;
      if (kind === "video" || kind === "audio") {
        const tmpUrl = URL.createObjectURL(file);
        const mediaEl = document.createElement(kind === "video" ? "video" : "audio");
        mediaEl.src = tmpUrl;
        await new Promise<void>((res) => {
          mediaEl.onloadedmetadata = () => {
            if (Number.isFinite(mediaEl.duration) && mediaEl.duration > 0) durationSec = mediaEl.duration;
            res();
          };
          mediaEl.onerror = () => res();
        });
        URL.revokeObjectURL(tmpUrl);
      }

      const asset: MediaAsset = {
        id: crypto.randomUUID(),
        name: file.name,
        kind,
        mimeType: file.type,
        sizeBytes: file.size,
        durationSec,
        source: "upload",
        folderId: null,
        createdAt: new Date().toISOString(),
      };
      await addAssetWithBlob(asset, file);
      addClipFromAsset(asset);
    }
  };

  const addClipFromAsset = (asset: MediaAsset, targetTrackId?: string) => {
    const trackId = targetTrackId || (asset.kind === "audio" ? "trk-audio" : "trk-video");
    const sameTrack = clips.filter((c) => c.trackId === trackId);
    const end = sameTrack.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 0);
    const dur = asset.kind === "image" ? 5 : Math.max(0.8, asset.durationSec || 6);
    const clip: TimelineClip = {
      id: crypto.randomUUID(),
      trackId,
      kind: asset.kind === "audio" ? "audio" : asset.kind === "image" ? "image" : "video",
      assetId: asset.id,
      name: asset.name,
      startSec: end,
      durationSec: dur,
      trimStartSec: 0,
      sourceDurationSec: dur,
      speed: 1,
      volume: 1,
      fadeInSec: 0.2,
      fadeOutSec: 0,
      scale: 1,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      blur: 0,
      filter: "none",
      transitionIn: "fade",
      transitionOut: "none",
    };
    commitClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
  };

  const addTitleTemplate = (tpl: (typeof TITLE_TEMPLATES)[number]) => {
    const clip: TimelineClip = {
      id: crypto.randomUUID(),
      trackId: "trk-text",
      kind: "text",
      name: tpl.label,
      startSec: currentTime,
      durationSec: 3.5,
      trimStartSec: 0,
      sourceDurationSec: 15,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      scale: 1,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      blur: 0,
      filter: "none",
      transitionIn: "none",
      transitionOut: "none",
      text: tpl.text,
      fontSize: tpl.fontSize,
      fontFamily: "Plus Jakarta Sans",
      textColor: "#FFFFFF",
      textBg: tpl.textBg,
      textY: tpl.textY,
      textAnimation: tpl.textAnimation,
    };
    commitClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
  };

  const addSfx = async (type: "whoosh" | "impact" | "ding" | "riser" | "ambient") => {
    const { blob, durationSec, name } = synthesizeSfx(type);
    const asset: MediaAsset = {
      id: crypto.randomUUID(),
      name,
      kind: "audio",
      mimeType: "audio/wav",
      sizeBytes: blob.size,
      durationSec,
      source: "sfx",
      folderId: "fld-voix",
      createdAt: new Date().toISOString(),
    };
    await addAssetWithBlob(asset, blob);
    addClipFromAsset(asset, "trk-music");
    notify(`Effet « ${name} » ajouté à la piste Musique & Effets.`, "success");
  };

  const updateSelected = (patch: Partial<TimelineClip>) => {
    if (!selectedClipId) return;
    setClips((prev) => prev.map((c) => (c.id === selectedClipId ? { ...c, ...patch } : c)));
  };

  // Smart AI: Auto-subtitles
  const runAutoSubtitles = async () => {
    const audioClip =
      (selectedClip && (selectedClip.kind === "audio" || selectedClip.kind === "video") ? selectedClip : null) ||
      clips.find((c) => c.kind === "audio" || c.kind === "video");
    if (!audioClip?.assetId) {
      notify("Ajoutez d'abord une piste audio ou vidéo pour générer les sous-titres.", "info");
      return;
    }
    const asset = assets.find((a) => a.id === audioClip.assetId);
    if (!asset) return;
    if (!consumeCredits(costs.transcribe, "Sous-titrage automatique IA", "Montage")) return;

    setAiBusy(true);
    const jobId = startJob("transcribe", "Sous-titres automatiques IA");
    try {
      const url = await getAssetUrl(asset);
      if (!url) throw new Error("Fichier média introuvable.");
      const blob = await (await fetch(url)).blob();
      const base64 = await blobToBase64(blob);
      const res = await apiRequest<{
        segments: Array<{ start: number; end: number; text: string }>;
      }>("/api/ai/transcribe", {
        method: "POST",
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: blob.type || asset.mimeType,
          durationSec: audioClip.durationSec,
        }),
      });
      const subClips: TimelineClip[] = res.segments.map((seg) => ({
        id: crypto.randomUUID(),
        trackId: "trk-text",
        kind: "text",
        name: seg.text.slice(0, 22),
        startSec: audioClip.startSec + seg.start,
        durationSec: Math.max(0.6, seg.end - seg.start),
        trimStartSec: 0,
        sourceDurationSec: 15,
        speed: 1,
        volume: 1,
        fadeInSec: 0,
        fadeOutSec: 0,
        scale: 1,
        rotation: 0,
        offsetX: 0,
        offsetY: 0,
        opacity: 1,
        brightness: 100,
        contrast: 100,
        saturation: 100,
        blur: 0,
        filter: "none",
        transitionIn: "none",
        transitionOut: "none",
        text: seg.text,
        fontSize: 30,
        fontFamily: "Plus Jakarta Sans",
        textColor: "#FFFFFF",
        textBg: "rgba(0,0,0,0.7)",
        textY: 86,
        textAnimation: "fade",
      }));
      commitClips((prev) => [...prev, ...subClips]);
      updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
      notify(`${subClips.length} sous-titres synchronisés ajoutés sur la timeline.`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur de transcription.";
      updateJob(jobId, { status: "failed", error: msg });
      notify(msg, "error");
    } finally {
      setAiBusy(false);
    }
  };

  // Smart AI: Real silence detection & removal report
  const runSilenceDetection = async () => {
    const audioClip = clips.find((c) => c.kind === "audio" && c.assetId);
    if (!audioClip?.assetId) {
      notify("Ajoutez une piste audio (voix off) sur la timeline pour détecter les silences.", "info");
      return;
    }
    const asset = assets.find((a) => a.id === audioClip.assetId);
    if (!asset) return;
    const url = await getAssetUrl(asset);
    if (!url) return;
    const blob = await (await fetch(url)).blob();
    const silences = await detectSilences(blob);
    if (silences.length === 0) {
      notify("Aucun silence prolongé détecté sur la piste audio.", "success");
    } else {
      notify(`${silences.length} silence(s) détecté(s) (${silences.map((s) => `${s.start}–${s.end}s`).slice(0, 3).join(", ")}).`, "info");
    }
  };

  // Translate existing subtitle clips
  const runTranslateSubtitles = async () => {
    const textClips = clips.filter((c) => c.kind === "text");
    if (textClips.length === 0) {
      notify("Aucun texte ou sous-titre à traduire.", "info");
      return;
    }
    const targetLang =
      translateLang === "__custom__" ? customTranslateLang.trim() || "English" : translateLang;
    if (!consumeCredits(costs.rewrite, `Traduction sous-titres (${targetLang})`, "Montage")) return;
    setAiBusy(true);
    try {
      const payload = textClips.map((c) => ({ start: c.startSec, end: c.startSec + c.durationSec, text: c.text || "" }));
      const res = await apiRequest<{ segments: Array<{ start: number; end: number; text: string }> }>(
        "/api/ai/translate-subtitles",
        {
          method: "POST",
          body: JSON.stringify({ segments: payload, targetLang }),
        }
      );
      commitClips((prev) => {
        let i = 0;
        return prev.map((c) => {
          if (c.kind !== "text") return c;
          const tr = res.segments[i];
          i += 1;
          return tr ? { ...c, text: tr.text, name: tr.text.slice(0, 22) } : c;
        });
      });
      notify(`Sous-titres traduits (${targetLang}).`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erreur de traduction.", "error");
    } finally {
      setAiBusy(false);
    }
  };

  const exportSrt = () => {
    const textClips = clips.filter((c) => c.kind === "text").sort((a, b) => a.startSec - b.startSec);
    if (textClips.length === 0) {
      notify("Aucun sous-titre à exporter.", "info");
      return;
    }
    const content = textClips
      .map(
        (c, idx) =>
          `${idx + 1}\n${formatSrtTime(c.startSec)} --> ${formatSrtTime(c.startSec + c.durationSec)}\n${c.text || ""}\n`
      )
      .join("\n");
    triggerDownload(new Blob([content], { type: "text/plain;charset=utf-8" }), "sous-titres.srt");
  };

  const runAutoMontage = async () => {
    const visualClips = clips.filter((c) => c.kind === "image" || c.kind === "video");
    if (visualClips.length === 0) return;
    if (!consumeCredits(costs.rewrite, "Montage automatique assisté IA", "Montage")) return;
    setAiBusy(true);
    try {
      const res = await apiRequest<{
        plan: {
          filter: string;
          transition: string;
          recommendedAspect: string;
          pacingNotes: string;
          clipDurations: number[];
        };
      }>("/api/ai/auto-montage", {
        method: "POST",
        body: JSON.stringify({
          goal: autoGoal,
          clipCount: visualClips.length,
          style: autoGoal,
          outputLanguage: languageInfo.englishName,
        }),
      });
      const allowedFilters: FilterPreset[] = ["cinema", "noir", "warm", "cool", "vintage", "vivid", "none"];
      const allowedTr: TransitionType[] = ["fade", "slide", "zoom", "flash", "none"];
      const chosenFilter = allowedFilters.includes(res.plan.filter as FilterPreset)
        ? (res.plan.filter as FilterPreset)
        : "cinema";
      const chosenTr = allowedTr.includes(res.plan.transition as TransitionType)
        ? (res.plan.transition as TransitionType)
        : "fade";

      commitClips((prev) => {
        let cursor = 0;
        let idx = 0;
        return prev.map((c) => {
          if (c.trackId !== "trk-video") return c;
          const dur = Math.max(1.8, Math.min(8, Number(res.plan.clipDurations?.[idx]) || c.durationSec));
          const updated: TimelineClip = {
            ...c,
            startSec: cursor,
            durationSec: dur,
            filter: chosenFilter,
            transitionIn: chosenTr,
          };
          cursor += dur;
          idx += 1;
          return updated;
        });
      });
      notify(res.plan.pacingNotes || "Montage automatique appliqué.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erreur de montage automatique.", "error");
    } finally {
      setAiBusy(false);
    }
  };

  // Real Video Export via Canvas + MediaRecorder
  const runExportVideo = async () => {
    setExporting(true);
    setExportPct(0);
    setPlaying(false);
    const jobId = startJob("export", `Export ${exportRes} · ${exportFps} FPS`);

    try {
      const scaleMap = { "480p": 0.66, "720p": 1, "1080p": 1.5, "2K": 2, "4K": 3 };
      const factor = scaleMap[exportRes];
      const base = ASPECT_DIMS[aspect];
      const w = Math.round(base.w * factor);
      const h = Math.round(base.h * factor);

      const offscreen = document.createElement("canvas");
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponible.");

      const mimeType = pickSupportedMime(exportFormat === "mp4");
      const stream = offscreen.captureStream(exportFps);
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: exportRes === "4K" ? 16_000_000 : exportRes === "2K" ? 10_000_000 : 6_000_000,
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const renderDuration = Math.max(2, clips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 3));
      const totalMs = renderDuration * 1000;

      const blob = await new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("Échec de l'encodage vidéo."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));

        drawTimelineFrame(ctx, w, h, 0, clips, mutedTrackIds, hiddenTrackIds, mediaElsRef.current);
        recorder.start(150);
        const startTime = performance.now();

        const loop = (now: number) => {
          const elapsed = now - startTime;
          const t = Math.min(renderDuration, elapsed / 1000);
          drawTimelineFrame(ctx, w, h, t, clips, mutedTrackIds, hiddenTrackIds, mediaElsRef.current);
          const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
          setExportPct(pct);
          updateJob(jobId, { progress: pct });
          if (elapsed < totalMs) {
            requestAnimationFrame(loop);
          } else {
            setTimeout(() => recorder.stop(), 120);
          }
        };
        requestAnimationFrame(loop);
      });

      const ext = mimeType.includes("mp4") ? "mp4" : "webm";
      const fileName = `atelier-montage-${exportRes}.${ext}`;
      triggerDownload(blob, fileName);

      await addAssetWithBlob(
        {
          id: crypto.randomUUID(),
          name: fileName,
          kind: "video",
          mimeType,
          sizeBytes: blob.size,
          durationSec: renderDuration,
          width: w,
          height: h,
          aspectRatio: aspect,
          source: "export",
          folderId: null,
          createdAt: new Date().toISOString(),
        },
        blob
      );
      updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
      notify(`Export terminé et téléchargé (${fileName}).`, "success");
      setExportOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur d'exportation.";
      updateJob(jobId, { status: "failed", error: msg });
      notify(msg, "error");
    } finally {
      setExporting(false);
    }
  };

  const canvasDim = ASPECT_DIMS[aspect];

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)] min-h-[680px] -mx-4 md:-mx-6 -mt-4 md:-mt-6 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0b0c0f]">
      {/* Editor Toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={undo}
            disabled={historyPast.length === 0}
            className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
            title="Annuler (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={historyFuture.length === 0}
            className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
            title="Rétablir (Ctrl+Shift+Z)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-1" />
          <button
            type="button"
            onClick={splitSelected}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5" /> Diviser (S)
          </button>
          <button
            type="button"
            onClick={duplicateSelected}
            disabled={!selectedClip}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" /> Dupliquer
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            disabled={!selectedClip}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-35 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" /> Supprimer
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <select
            value={aspect}
            onChange={(e) => setAspect(e.target.value as "16:9" | "9:16" | "1:1" | "4:5")}
            className="rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1 text-xs font-mono text-zinc-800 dark:text-zinc-200"
          >
            <option value="16:9">16:9 (YouTube)</option>
            <option value="9:16">9:16 (Shorts / Reels)</option>
            <option value="1:1">1:1 (Carré)</option>
            <option value="4:5">4:5 (Portrait)</option>
          </select>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportVideo}
          </button>
        </div>
      </div>

      {/* Main 3-Pane Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left Library Panel */}
        <div className="lg:col-span-3 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] flex flex-col min-h-0">
          <div className="grid grid-cols-4 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium shrink-0">
            {[
              { id: "media", label: "Médias", Icon: Film },
              { id: "text", label: "Textes", Icon: Type },
              { id: "audio", label: "Audio", Icon: Music },
              { id: "ai", label: "Outils IA", Icon: Wand2 },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftTab(id as typeof leftTab)}
                className={`py-2.5 flex flex-col items-center gap-1 transition-colors border-b-2 ${
                  leftTab === id
                    ? "border-blue-600 text-blue-600 dark:text-blue-400"
                    : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {leftTab === "media" && (
              <>
                <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 py-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-blue-600 cursor-pointer">
                  <Upload className="w-4 h-4" /> Importer vidéos / images / audio
                  <input
                    type="file"
                    multiple
                    accept="video/*,image/*,audio/*"
                    className="hidden"
                    onChange={(e) => handleUploadMedia(e.target.files)}
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {assets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => addClipFromAsset(asset)}
                      className="group text-left rounded-md border border-zinc-200 dark:border-zinc-800 overflow-hidden hover:border-blue-600 transition-colors"
                      title="Cliquer pour ajouter sur la timeline"
                    >
                      <div className="aspect-[4/3] bg-zinc-900 relative">
                        <AssetThumb asset={asset} />
                        <span className="absolute right-1 bottom-1 w-5 h-5 rounded bg-blue-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <p className="p-1.5 text-[11px] font-medium truncate text-zinc-800 dark:text-zinc-200">
                        {asset.name}
                      </p>
                    </button>
                  ))}
                </div>
              </>
            )}

            {leftTab === "text" && (
              <div className="space-y-2.5">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Ajoutez un modèle de titre ou de sous-titre à la position de la tête de lecture.
                </p>
                {TITLE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => addTitleTemplate(tpl)}
                    className="w-full text-left p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-blue-600 transition-colors"
                  >
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{tpl.label}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 truncate">{tpl.text}</p>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={exportSrt}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Subtitles className="w-4 h-4" /> Exporter les sous-titres (.SRT)
                </button>
              </div>
            )}

            {leftTab === "audio" && (
              <div className="space-y-2">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Effets sonores synthétisés instantanément en WAV haute qualité :
                </p>
                {[
                  { id: "whoosh" as const, label: "Whoosh de transition", meta: "0.85 s" },
                  { id: "impact" as const, label: "Impact cinéma", meta: "1.1 s" },
                  { id: "ding" as const, label: "Accent clair", meta: "1.0 s" },
                  { id: "riser" as const, label: "Montée dramatique", meta: "2.4 s" },
                  { id: "ambient" as const, label: "Nappe ambiante", meta: "4.0 s" },
                ].map((sfx) => (
                  <button
                    key={sfx.id}
                    type="button"
                    onClick={() => addSfx(sfx.id)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-blue-600 text-left transition-colors"
                  >
                    <div>
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">{sfx.label}</p>
                      <p className="text-[11px] font-mono tabular-nums text-zinc-500">{sfx.meta}</p>
                    </div>
                    <Plus className="w-4 h-4 text-blue-600 shrink-0" />
                  </button>
                ))}
              </div>
            )}

            {leftTab === "ai" && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Sous-titrage automatique</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Transcrit la piste audio sélectionnée via Gemini Transcribe et place les segments synchronisés.
                  </p>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={runAutoSubtitles}
                    className="w-full rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-50 py-1.5 text-xs font-medium text-white"
                  >
                    {aiBusy ? "Analyse..." : "Générer les sous-titres"}
                  </button>
                </div>

                <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Détection des silences</p>
                  <button
                    type="button"
                    onClick={runSilenceDetection}
                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Analyser les pauses audio
                  </button>
                </div>

                <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Traduire les sous-titres</p>
                  <select
                    value={translateLang}
                    onChange={(e) => setTranslateLang(e.target.value)}
                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5 text-xs"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.englishName}>
                        {lang.nativeName} ({lang.englishName})
                      </option>
                    ))}
                    <option value="__custom__">+ Other / Autre langue…</option>
                  </select>
                  {translateLang === "__custom__" && (
                    <input
                      type="text"
                      value={customTranslateLang}
                      onChange={(e) => setCustomTranslateLang(e.target.value)}
                      placeholder="ex. Catalan, Greek, Persian..."
                      className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                    />
                  )}
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={runTranslateSubtitles}
                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Traduire la piste texte
                  </button>
                </div>

                <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Montage automatique IA</p>
                  <input
                    type="text"
                    value={autoGoal}
                    onChange={(e) => setAutoGoal(e.target.value)}
                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={runAutoMontage}
                    className="w-full rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 py-1.5 text-xs font-medium"
                  >
                    Optimiser le rythme & le style
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center Preview Monitor */}
        <div className="lg:col-span-6 flex flex-col items-center justify-between p-4 bg-zinc-200/70 dark:bg-[#08090c] min-h-0 overflow-hidden">
          <div className="flex-1 w-full flex items-center justify-center min-h-0">
            <canvas
              ref={canvasRef}
              width={canvasDim.w}
              height={canvasDim.h}
              className="max-w-full max-h-full rounded-lg shadow-2xl bg-black border border-zinc-300 dark:border-zinc-800"
            />
          </div>
          <div className="mt-3 flex items-center gap-4 px-4 py-1.5 rounded-lg bg-white dark:bg-[#13151b] border border-zinc-200 dark:border-zinc-800 shrink-0">
            <span className="font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300 w-24">
              {formatTimecode(currentTime)}
            </span>
            <button
              type="button"
              onClick={() => setCurrentTime((t) => Math.max(0, t - 1 / 30))}
              className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              aria-label="Image précédente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center"
              aria-label={playing ? "Pause" : "Lecture"}
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => setCurrentTime((t) => Math.min(totalDuration, t + 1 / 30))}
              className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              aria-label="Image suivante"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="font-mono tabular-nums text-xs text-zinc-400 w-20 text-right">
              / {formatTimecode(totalDuration - 2)}
            </span>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <div className="lg:col-span-3 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-4 overflow-y-auto space-y-4">
          <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
            <Sliders className="w-4 h-4 text-zinc-500" />
            <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Propriétés du clip
            </h2>
          </div>

          {!selectedClip ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Sélectionnez un clip sur la timeline pour modifier sa durée, sa vitesse, son étalonnage, ses transitions ou son texte.
            </p>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{selectedClip.name}</p>
                <p className="font-mono tabular-nums text-zinc-500 mt-0.5">
                  Début {selectedClip.startSec.toFixed(1)}s · Durée {selectedClip.durationSec.toFixed(1)}s
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-zinc-500 mb-1">Durée (s)</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.1}
                    value={selectedClip.durationSec}
                    onChange={(e) => updateSelected({ durationSec: Math.max(0.5, Number(e.target.value)) })}
                    className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-zinc-500 mb-1">Vitesse</label>
                  <select
                    value={selectedClip.speed}
                    onChange={(e) => updateSelected({ speed: Number(e.target.value) })}
                    className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono"
                  >
                    <option value={0.5}>0.5x (Ralenti)</option>
                    <option value={0.75}>0.75x</option>
                    <option value={1}>1.0x</option>
                    <option value={1.25}>1.25x</option>
                    <option value={1.5}>1.5x</option>
                    <option value={2}>2.0x</option>
                  </select>
                </div>
              </div>

              {selectedClip.kind === "text" && (
                <div className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-3">
                  <div>
                    <label className="block text-zinc-500 mb-1">Contenu du texte</label>
                    <textarea
                      value={selectedClip.text || ""}
                      onChange={(e) => updateSelected({ text: e.target.value, name: e.target.value.slice(0, 22) })}
                      rows={2}
                      className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-zinc-500 mb-1">Taille</label>
                      <input
                        type="number"
                        min={16}
                        max={120}
                        value={selectedClip.fontSize || 36}
                        onChange={(e) => updateSelected({ fontSize: Number(e.target.value) })}
                        className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-500 mb-1">Animation</label>
                      <select
                        value={selectedClip.textAnimation || "none"}
                        onChange={(e) => updateSelected({ textAnimation: e.target.value as TextAnimation })}
                        className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1"
                      >
                        <option value="none">Aucune</option>
                        <option value="fade">Fondu</option>
                        <option value="pop">Pop</option>
                        <option value="slide-up">Glissement haut</option>
                        <option value="typewriter">Machine à écrire</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="flex justify-between text-zinc-500 mb-1">
                      <span>Position verticale</span>
                      <span className="font-mono">{selectedClip.textY ?? 82}%</span>
                    </label>
                    <input
                      type="range"
                      min={12}
                      max={92}
                      value={selectedClip.textY ?? 82}
                      onChange={(e) => updateSelected({ textY: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-zinc-500">Couleur</label>
                    <input
                      type="color"
                      value={selectedClip.textColor || "#FFFFFF"}
                      onChange={(e) => updateSelected({ textColor: e.target.value })}
                      className="h-6 w-10 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </div>
                </div>
              )}

              {(selectedClip.kind === "video" || selectedClip.kind === "image") && (
                <div className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-3">
                  <div>
                    <label className="block text-zinc-500 mb-1">Filtre colorimétrique</label>
                    <select
                      value={selectedClip.filter}
                      onChange={(e) => updateSelected({ filter: e.target.value as FilterPreset })}
                      className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5"
                    >
                      <option value="none">Aucun</option>
                      <option value="cinema">Cinéma</option>
                      <option value="noir">Noir & Blanc</option>
                      <option value="warm">Chaud</option>
                      <option value="cool">Froid</option>
                      <option value="vintage">Argentique</option>
                      <option value="vivid">Vif</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-zinc-500 mb-1">Transition entrée</label>
                      <select
                        value={selectedClip.transitionIn}
                        onChange={(e) => updateSelected({ transitionIn: e.target.value as TransitionType })}
                        className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1"
                      >
                        <option value="none">Aucune</option>
                        <option value="fade">Fondu</option>
                        <option value="zoom">Zoom</option>
                        <option value="slide">Glissement</option>
                        <option value="flash">Flash</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-zinc-500 mb-1">Transition sortie</label>
                      <select
                        value={selectedClip.transitionOut}
                        onChange={(e) => updateSelected({ transitionOut: e.target.value as TransitionType })}
                        className="w-full rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1"
                      >
                        <option value="none">Aucune</option>
                        <option value="fade">Fondu</option>
                        <option value="zoom">Zoom</option>
                        <option value="slide">Glissement</option>
                      </select>
                    </div>
                  </div>

                  {[
                    { key: "scale" as const, label: "Échelle", min: 0.4, max: 2.5, step: 0.05, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: "rotation" as const, label: "Rotation", min: -180, max: 180, step: 1, fmt: (v: number) => `${v}°` },
                    { key: "brightness" as const, label: "Luminosité", min: 30, max: 180, step: 1, fmt: (v: number) => `${v}%` },
                    { key: "contrast" as const, label: "Contraste", min: 30, max: 180, step: 1, fmt: (v: number) => `${v}%` },
                    { key: "saturation" as const, label: "Saturation", min: 0, max: 200, step: 1, fmt: (v: number) => `${v}%` },
                    { key: "blur" as const, label: "Flou", min: 0, max: 16, step: 0.5, fmt: (v: number) => `${v}px` },
                  ].map((s) => (
                    <div key={s.key}>
                      <div className="flex justify-between text-zinc-500 mb-1">
                        <span>{s.label}</span>
                        <span className="font-mono tabular-nums">{s.fmt(selectedClip[s.key])}</span>
                      </div>
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        step={s.step}
                        value={selectedClip[s.key]}
                        onChange={(e) => updateSelected({ [s.key]: Number(e.target.value) })}
                        className="studio-slider w-full"
                      />
                    </div>
                  ))}
                </div>
              )}

              {(selectedClip.kind === "audio" || selectedClip.kind === "video") && (
                <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                  <div className="flex justify-between text-zinc-500 mb-1">
                    <span>Volume audio</span>
                    <span className="font-mono tabular-nums">{Math.round(selectedClip.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={selectedClip.volume}
                    onChange={(e) => updateSelected({ volume: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Multitrack Timeline */}
      <div className="h-60 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101217] flex flex-col shrink-0">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-zinc-200 dark:border-zinc-800 text-xs">
          <span className="font-medium text-zinc-600 dark:text-zinc-400">
            Timeline multipiste
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.max(28, z - 12))}
              className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              aria-label="Zoom arrière timeline"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums text-[11px] text-zinc-500">{pxPerSec}px/s</span>
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.min(140, z + 12))}
              className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              aria-label="Zoom avant timeline"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Track Headers */}
          <div className="w-44 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#13151b]">
            <div className="h-6 border-b border-zinc-200 dark:border-zinc-800" />
            {tracks.map((tr) => (
              <div
                key={tr.id}
                className="h-9 px-2.5 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80 text-[11px]"
              >
                <span className="truncate font-medium text-zinc-700 dark:text-zinc-300">{tr.name}</span>
                <div className="flex items-center gap-1 shrink-0">
                  {(tr.type === "video" || tr.type === "overlay" || tr.type === "text") && (
                    <button
                      type="button"
                      onClick={() =>
                        setTracks((prev) => prev.map((x) => (x.id === tr.id ? { ...x, hidden: !x.hidden } : x)))
                      }
                      className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      {tr.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    </button>
                  )}
                  {(tr.type === "audio" || tr.type === "music" || tr.type === "video") && (
                    <button
                      type="button"
                      onClick={() =>
                        setTracks((prev) => prev.map((x) => (x.id === tr.id ? { ...x, muted: !x.muted } : x)))
                      }
                      className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      {tr.muted ? <VolumeX className="w-3 h-3 text-red-500" /> : <Volume2 className="w-3 h-3" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setTracks((prev) => prev.map((x) => (x.id === tr.id ? { ...x, locked: !x.locked } : x)))
                    }
                    className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    {tr.locked ? <Lock className="w-3 h-3 text-amber-500" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Scrollable Ruler & Lanes */}
          <div className="flex-1 overflow-x-auto overflow-y-hidden relative">
            <div style={{ width: `${totalDuration * pxPerSec}px` }} className="relative h-full">
              {/* Time Ruler */}
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX - rect.left;
                  setCurrentTime(Math.max(0, Math.min(totalDuration, x / pxPerSec)));
                }}
                className="h-6 border-b border-zinc-200 dark:border-zinc-800 relative cursor-pointer select-none bg-zinc-50/50 dark:bg-zinc-950/50"
              >
                {Array.from({ length: totalDuration + 1 }).map((_, sec) => (
                  <div
                    key={sec}
                    style={{ left: `${sec * pxPerSec}px` }}
                    className="absolute top-0 h-full border-l border-zinc-300/70 dark:border-zinc-800 pl-1 text-[10px] font-mono tabular-nums text-zinc-400"
                  >
                    {sec}s
                  </div>
                ))}
              </div>

              {/* Track Lanes */}
              {tracks.map((tr) => (
                <div
                  key={tr.id}
                  className="h-9 border-b border-zinc-200/70 dark:border-zinc-800/60 relative"
                >
                  {clips
                    .filter((c) => c.trackId === tr.id)
                    .map((c) => {
                      const isSel = c.id === selectedClipId;
                      const colorClass =
                        c.kind === "text"
                          ? "bg-amber-600/85 text-white"
                          : c.kind === "audio"
                          ? "bg-emerald-600/85 text-white"
                          : "bg-blue-600/85 text-white";
                      return (
                        <div
                          key={c.id}
                          style={{
                            left: `${c.startSec * pxPerSec}px`,
                            width: `${Math.max(24, c.durationSec * pxPerSec)}px`,
                          }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(c.id);
                            if (tr.locked) return;
                            draggingRef.current = {
                              clipId: c.id,
                              mode: "move",
                              startX: e.clientX,
                              origStart: c.startSec,
                              origDur: c.durationSec,
                            };
                          }}
                          className={`absolute top-1 bottom-1 rounded px-2 flex items-center text-[11px] font-medium cursor-grab active:cursor-grabbing select-none overflow-hidden ${colorClass} ${
                            isSel ? "ring-2 ring-white shadow-md z-10" : "opacity-90 hover:opacity-100"
                          }`}
                        >
                          <span className="truncate pr-2">{c.name}</span>
                          {!tr.locked && (
                            <div
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setSelectedClipId(c.id);
                                draggingRef.current = {
                                  clipId: c.id,
                                  mode: "trim-end",
                                  startX: e.clientX,
                                  origStart: c.startSec,
                                  origDur: c.durationSec,
                                };
                              }}
                              className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-black/25 hover:bg-white/60"
                              title="Redimensionner la durée"
                            />
                          )}
                        </div>
                      );
                    })}
                </div>
              ))}

              {/* Playhead */}
              <div
                style={{ left: `${currentTime * pxPerSec}px` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-blue-500 z-20"
              >
                <div className="w-2.5 h-2.5 -ml-[4px] bg-blue-500 rounded-b-sm" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Export Modal */}
      {exportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Exporter le montage vidéo
              </h2>
              <button
                type="button"
                disabled={exporting}
                onClick={() => setExportOpen(false)}
                className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Format</label>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as "webm" | "mp4")}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  <option value="webm">WebM</option>
                  <option value="mp4">MP4 (si pris en charge)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Résolution</label>
                <select
                  value={exportRes}
                  onChange={(e) => setExportRes(e.target.value as typeof exportRes)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  <option value="480p">480p</option>
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                  <option value="2K">2K</option>
                  <option value="4K">4K</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">FPS</label>
                <select
                  value={exportFps}
                  onChange={(e) => setExportFps(Number(e.target.value) as typeof exportFps)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-xs font-mono"
                >
                  <option value={24}>24</option>
                  <option value={25}>25</option>
                  <option value={30}>30</option>
                  <option value={50}>50</option>
                  <option value={60}>60</option>
                </select>
              </div>
            </div>

            {exporting && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono tabular-nums text-zinc-500">
                  <span>Rendu des images...</span>
                  <span>{exportPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-blue-600 transition-all" style={{ width: `${exportPct}%` }} />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={runExportVideo}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {exporting ? `Export en cours (${exportPct}%)` : "Lancer le rendu et télécharger"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
