export interface AudioAnalysis {
  durationSec: number;
  sampleRate: number;
  channels: number;
  rms: number;
  peakDb: number;
  estimatedPitchHz: number;
  waveform: number[];
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export async function analyzeAudioBlob(blob: Blob, bars = 80): Promise<AudioAnalysis> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const data = audioBuffer.getChannelData(0);
    const len = data.length;
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < len; i += 1) {
      const v = data[i];
      sumSq += v * v;
      const abs = Math.abs(v);
      if (abs > peak) peak = abs;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, len));
    const peakDb = peak > 0 ? 20 * Math.log10(peak) : -96;

    // Downsample waveform peaks
    const blockSize = Math.max(1, Math.floor(len / bars));
    const waveform: number[] = [];
    for (let b = 0; b < bars; b += 1) {
      const start = b * blockSize;
      let localPeak = 0;
      for (let i = 0; i < blockSize && start + i < len; i += 1) {
        const a = Math.abs(data[start + i]);
        if (a > localPeak) localPeak = a;
      }
      waveform.push(Number(localPeak.toFixed(3)));
    }

    // Simple autocorrelation pitch estimate on a voiced central window
    const sampleRate = audioBuffer.sampleRate;
    const winStart = Math.floor(len * 0.25);
    const winLen = Math.min(2048, len - winStart);
    let estimatedPitchHz = 0;
    if (winLen > 512) {
      const minLag = Math.floor(sampleRate / 350);
      const maxLag = Math.min(Math.floor(sampleRate / 70), winLen - 1);
      let bestCorr = 0;
      let bestLag = 0;
      for (let lag = minLag; lag < maxLag; lag += 1) {
        let corr = 0;
        for (let i = 0; i < winLen - lag; i += 1) {
          corr += data[winStart + i] * data[winStart + i + lag];
        }
        if (corr > bestCorr) {
          bestCorr = corr;
          bestLag = lag;
        }
      }
      if (bestLag > 0) {
        estimatedPitchHz = Math.round(sampleRate / bestLag);
      }
    }

    return {
      durationSec: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      channels: audioBuffer.numberOfChannels,
      rms,
      peakDb: Number(peakDb.toFixed(1)),
      estimatedPitchHz,
      waveform,
    };
  } finally {
    await ctx.close();
  }
}

export async function detectSilences(
  blob: Blob,
  threshold = 0.025,
  minSilenceSec = 0.45
): Promise<Array<{ start: number; end: number }>> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const data = audioBuffer.getChannelData(0);
    const sr = audioBuffer.sampleRate;
    const step = Math.floor(sr * 0.05); // 50ms windows
    const silences: Array<{ start: number; end: number }> = [];
    let silenceStart: number | null = null;

    for (let i = 0; i < data.length; i += step) {
      let sum = 0;
      const end = Math.min(data.length, i + step);
      for (let j = i; j < end; j += 1) sum += data[j] * data[j];
      const rms = Math.sqrt(sum / Math.max(1, end - i));
      const t = i / sr;
      if (rms < threshold) {
        if (silenceStart === null) silenceStart = t;
      } else if (silenceStart !== null) {
        if (t - silenceStart >= minSilenceSec) {
          silences.push({ start: Number(silenceStart.toFixed(2)), end: Number(t.toFixed(2)) });
        }
        silenceStart = null;
      }
    }
    if (silenceStart !== null) {
      const total = data.length / sr;
      if (total - silenceStart >= minSilenceSec) {
        silences.push({ start: Number(silenceStart.toFixed(2)), end: Number(total.toFixed(2)) });
      }
    }
    return silences;
  } finally {
    await ctx.close();
  }
}

function encodeWavFromFloat32(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function synthesizeSfx(type: "whoosh" | "impact" | "ding" | "riser" | "ambient"): {
  blob: Blob;
  durationSec: number;
  name: string;
} {
  const sr = 24000;
  let durationSec = 1.2;
  let name = "Effet sonore";
  if (type === "whoosh") {
    durationSec = 0.85;
    name = "Transition Whoosh.wav";
  } else if (type === "impact") {
    durationSec = 1.1;
    name = "Impact Cinéma.wav";
  } else if (type === "ding") {
    durationSec = 1.0;
    name = "Notification Claire.wav";
  } else if (type === "riser") {
    durationSec = 2.4;
    name = "Montée Riser.wav";
  } else {
    durationSec = 4.0;
    name = "Nappe Ambiante.wav";
  }

  const len = Math.floor(sr * durationSec);
  const out = new Float32Array(len);

  for (let i = 0; i < len; i += 1) {
    const t = i / sr;
    const p = t / durationSec;
    if (type === "whoosh") {
      const env = Math.sin(Math.PI * p) ** 2;
      const noise = (Math.random() * 2 - 1) * 0.6;
      const sweep = Math.sin(2 * Math.PI * (120 + 680 * p) * t) * 0.25;
      out[i] = (noise + sweep) * env * 0.65;
    } else if (type === "impact") {
      const env = Math.exp(-t * 4.5);
      const freq = 135 * Math.exp(-t * 3.8) + 38;
      const sub = Math.sin(2 * Math.PI * freq * t);
      const grit = (Math.random() * 2 - 1) * Math.exp(-t * 16) * 0.35;
      out[i] = (sub * 0.85 + grit) * env * 0.8;
    } else if (type === "ding") {
      const env = Math.exp(-t * 4.0);
      out[i] = (Math.sin(2 * Math.PI * 880 * t) * 0.5 + Math.sin(2 * Math.PI * 1320 * t) * 0.25) * env;
    } else if (type === "riser") {
      const env = p ** 1.8 * (p > 0.94 ? (1 - p) / 0.06 : 1);
      const freq = 90 * Math.pow(8, p);
      out[i] = (Math.sin(2 * Math.PI * freq * t) * 0.45 + (Math.random() * 2 - 1) * 0.2 * p) * env * 0.7;
    } else {
      const env = Math.sin(Math.PI * p);
      out[i] =
        (Math.sin(2 * Math.PI * 110 * t) * 0.2 +
          Math.sin(2 * Math.PI * 164.81 * t) * 0.16 +
          Math.sin(2 * Math.PI * 220 * t) * 0.12) *
        env *
        0.55;
    }
  }

  return { blob: encodeWavFromFloat32(out, sr), durationSec, name };
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
