import type { FilterPreset, TimelineClip } from "../types/studio";

export type CameraMotion =
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "tilt-up"
  | "orbit";

export function getFilterCss(
  filter: FilterPreset,
  brightness = 100,
  contrast = 100,
  saturation = 100,
  blur = 0
): string {
  const base = [`brightness(${brightness}%)`, `contrast(${contrast}%)`, `saturate(${saturation}%)`];
  if (blur > 0) base.push(`blur(${blur}px)`);
  switch (filter) {
    case "cinema":
      base.push("contrast(112%)", "saturate(88%)", "sepia(12%)");
      break;
    case "noir":
      base.push("grayscale(100%)", "contrast(124%)");
      break;
    case "warm":
      base.push("sepia(22%)", "saturate(115%)");
      break;
    case "cool":
      base.push("hue-rotate(12deg)", "saturate(92%)");
      break;
    case "vintage":
      base.push("sepia(34%)", "contrast(94%)", "brightness(104%)");
      break;
    case "vivid":
      base.push("saturate(138%)", "contrast(108%)");
      break;
    default:
      break;
  }
  return base.join(" ");
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

export function pickSupportedMime(preferMp4: boolean): string {
  const candidates = preferMp4
    ? ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  for (const m of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return "video/webm";
}

export async function renderKenBurnsVideo(options: {
  imageSrc: string;
  motion: CameraMotion;
  durationSec: number;
  width: number;
  height: number;
  fps?: number;
  filter?: FilterPreset;
  onProgress?: (pct: number) => void;
}): Promise<{ blob: Blob; mimeType: string }> {
  const { imageSrc, motion, durationSec, width, height, fps = 30, filter = "none", onProgress } = options;

  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Impossible de charger l'image source."));
    img.src = imageSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponible.");

  const mimeType = pickSupportedMime(false);
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const totalMs = Math.max(1500, durationSec * 1000);

  return new Promise<{ blob: Blob; mimeType: string }>((resolve, reject) => {
    recorder.onerror = () => reject(new Error("Erreur d'encodage vidéo."));
    recorder.onstop = () => {
      resolve({ blob: new Blob(chunks, { type: mimeType }), mimeType });
    };

    const drawFrame = (progress: number) => {
      const e = easeInOutSine(Math.max(0, Math.min(1, progress)));
      let scale = 1.08;
      let tx = 0;
      let ty = 0;
      if (motion === "zoom-in") {
        scale = 1.02 + e * 0.22;
      } else if (motion === "zoom-out") {
        scale = 1.24 - e * 0.22;
      } else if (motion === "pan-left") {
        scale = 1.22;
        tx = (0.5 - e) * width * 0.14;
      } else if (motion === "pan-right") {
        scale = 1.22;
        tx = (e - 0.5) * width * 0.14;
      } else if (motion === "tilt-up") {
        scale = 1.22;
        ty = (0.5 - e) * height * 0.14;
      } else {
        scale = 1.15 + Math.sin(e * Math.PI) * 0.08;
        tx = Math.sin(e * Math.PI * 2) * width * 0.04;
        ty = Math.cos(e * Math.PI * 2) * height * 0.025;
      }

      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);
      ctx.filter = getFilterCss(filter);

      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const canvasAspect = width / height;
      let drawW = width;
      let drawH = height;
      if (imgAspect > canvasAspect) {
        drawW = height * imgAspect;
      } else {
        drawH = width / imgAspect;
      }

      ctx.translate(width / 2 + tx, height / 2 + ty);
      ctx.scale(scale, scale);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // Subtle cinematic vignette
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.35,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,0.34)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    };

    drawFrame(0);
    recorder.start(120);
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const p = Math.min(1, elapsed / totalMs);
      drawFrame(p);
      onProgress?.(Math.round(p * 100));
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        setTimeout(() => recorder.stop(), 100);
      }
    };
    requestAnimationFrame(step);
  });
}

export function drawTimelineFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTime: number,
  clips: TimelineClip[],
  mutedTrackIds: Set<string>,
  hiddenTrackIds: Set<string>,
  mediaElements: Map<string, HTMLImageElement | HTMLVideoElement>
) {
  ctx.save();
  ctx.fillStyle = "#090a0d";
  ctx.fillRect(0, 0, width, height);

  const visualClips = clips
    .filter(
      (c) =>
        (c.kind === "video" || c.kind === "image") &&
        !hiddenTrackIds.has(c.trackId) &&
        currentTime >= c.startSec &&
        currentTime < c.startSec + c.durationSec
    )
    .sort((a, b) => a.startSec - b.startSec);

  for (const clip of visualClips) {
    const el = clip.assetId ? mediaElements.get(clip.assetId) : undefined;
    if (!el) continue;
    const isVideo = el instanceof HTMLVideoElement;
    const iw = isVideo ? el.videoWidth : el.naturalWidth;
    const ih = isVideo ? el.videoHeight : el.naturalHeight;
    if (!iw || !ih) continue;

    const localT = currentTime - clip.startSec;
    const remaining = clip.durationSec - localT;

    // Transitions math
    let alpha = clip.opacity;
    let tScale = 1;
    let tX = 0;

    const trInDur = Math.min(0.6, clip.durationSec / 2);
    const trOutDur = Math.min(0.6, clip.durationSec / 2);

    if (localT < trInDur && clip.transitionIn !== "none") {
      const p = localT / trInDur;
      if (clip.transitionIn === "fade") alpha *= p;
      if (clip.transitionIn === "zoom") {
        alpha *= p;
        tScale *= 1.18 - p * 0.18;
      }
      if (clip.transitionIn === "slide") {
        tX += (1 - p) * -width * 0.25;
        alpha *= p;
      }
      if (clip.transitionIn === "flash") {
        ctx.fillStyle = `rgba(255,255,255,${(1 - p) * 0.7})`;
      }
    }

    if (remaining < trOutDur && clip.transitionOut !== "none") {
      const p = remaining / trOutDur;
      if (clip.transitionOut === "fade") alpha *= p;
      if (clip.transitionOut === "zoom") {
        alpha *= p;
        tScale *= 1 + (1 - p) * 0.16;
      }
      if (clip.transitionOut === "slide") {
        tX += (1 - p) * width * 0.25;
        alpha *= p;
      }
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.filter = getFilterCss(clip.filter, clip.brightness, clip.contrast, clip.saturation, clip.blur);

    const imgAspect = iw / ih;
    const canvasAspect = width / height;
    let drawW = width;
    let drawH = height;
    if (imgAspect > canvasAspect) {
      drawW = height * imgAspect;
    } else {
      drawH = width / imgAspect;
    }

    ctx.translate(width / 2 + clip.offsetX + tX, height / 2 + clip.offsetY);
    ctx.rotate((clip.rotation * Math.PI) / 180);
    ctx.scale(clip.scale * tScale, clip.scale * tScale);
    ctx.drawImage(el, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (localT < trInDur && clip.transitionIn === "flash") {
      const p = localT / trInDur;
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${(1 - p) * 0.65})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // Render text / subtitle overlays
  const textClips = clips.filter(
    (c) =>
      c.kind === "text" &&
      !hiddenTrackIds.has(c.trackId) &&
      !mutedTrackIds.has(c.trackId) &&
      currentTime >= c.startSec &&
      currentTime < c.startSec + c.durationSec
  );

  for (const clip of textClips) {
    const rawText = clip.text || "";
    if (!rawText) continue;
    const localT = currentTime - clip.startSec;
    const animDur = Math.min(0.45, clip.durationSec * 0.35);
    const p = Math.min(1, localT / Math.max(0.01, animDur));
    let displayText = rawText;
    let alpha = clip.opacity;
    let dy = 0;
    let s = 1;

    if (clip.textAnimation === "fade") alpha *= p;
    if (clip.textAnimation === "pop") s = 0.72 + Math.sin(p * Math.PI * 0.5) * 0.28;
    if (clip.textAnimation === "slide-up") {
      dy = (1 - p) * 28;
      alpha *= p;
    }
    if (clip.textAnimation === "typewriter") {
      const chars = Math.max(1, Math.floor(rawText.length * Math.min(1, localT / Math.max(0.5, clip.durationSec * 0.65))));
      displayText = rawText.slice(0, chars);
    }

    const scaledFontSize = Math.round(((clip.fontSize || 42) / 720) * height);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `700 ${scaledFontSize}px "${clip.fontFamily || "Plus Jakarta Sans"}", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const centerX = width / 2 + clip.offsetX;
    const centerY = ((clip.textY ?? 82) / 100) * height + dy + clip.offsetY;
    ctx.translate(centerX, centerY);
    ctx.scale(s, s);

    const lines = displayText.split("\n");
    const lineHeight = scaledFontSize * 1.24;
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 40);
    const totalH = lines.length * lineHeight;

    if (clip.textBg && clip.textBg !== "transparent") {
      const padX = Math.round(scaledFontSize * 0.45);
      const padY = Math.round(scaledFontSize * 0.24);
      ctx.fillStyle = clip.textBg;
      ctx.beginPath();
      ctx.roundRect(-maxW / 2 - padX, -totalH / 2 - padY, maxW + padX * 2, totalH + padY * 2, 10);
      ctx.fill();
    }

    ctx.fillStyle = clip.textColor || "#FFFFFF";
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;

    lines.forEach((line, idx) => {
      const y = (idx - (lines.length - 1) / 2) * lineHeight;
      ctx.fillText(line, 0, y);
    });

    ctx.restore();
  }

  ctx.restore();
}
