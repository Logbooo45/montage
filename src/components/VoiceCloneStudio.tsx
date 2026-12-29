import { useRef, useState } from "react";
import { Download, Loader2, Mic, Pencil, Play, ShieldCheck, Square, Trash2, Upload } from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  analyzeAudioBlob,
  base64ToBlob,
  blobToBase64,
  formatFileSize,
  triggerDownload,
} from "../lib/audioUtils";
import { useStudio } from "../lib/store";
import type { MediaAsset, VoiceProfile } from "../types/studio";

export function VoiceCloneStudio() {
  const {
    voiceProfiles,
    saveVoiceProfile,
    renameVoiceProfile,
    deleteVoiceProfile,
    costs,
    consumeCredits,
    addAssetWithBlob,
    startJob,
    updateJob,
    notify,
    languageInfo,
    t,
    unlimitedAccess,
  } = useStudio();

  const [profileName, setProfileName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);

  const [sampleBlob, setSampleBlob] = useState<Blob | null>(null);
  const [sampleName, setSampleName] = useState("");
  const [sampleStats, setSampleStats] = useState<{
    durationSec: number;
    sampleRate: number;
    estimatedPitchHz: number;
    peakDb: number;
    waveform: number[];
  } | null>(null);

  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Synthesis from saved profile
  const [selectedId, setSelectedId] = useState<string>("");
  const [narrationText, setNarrationText] = useState("Bonjour, voici un test de narration généré à partir de mon profil vocal enregistré.");
  const [synthLoading, setSynthLoading] = useState(false);
  const [synthUrl, setSynthUrl] = useState<string | null>(null);
  const [synthBlob, setSynthBlob] = useState<Blob | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const processAudioFile = async (blob: Blob, name: string) => {
    setSampleBlob(blob);
    setSampleName(name);
    setError(null);
    try {
      const stats = await analyzeAudioBlob(blob, 56);
      setSampleStats(stats);
    } catch {
      setSampleStats({
        durationSec: 0,
        sampleRate: 24000,
        estimatedPitchHz: 0,
        peakDb: -12,
        waveform: Array.from({ length: 40 }, () => 0.3),
      });
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setError("Veuillez importer un fichier audio valide (WAV, MP3, WebM, M4A).");
      return;
    }
    await processAudioFile(file, file.name);
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        await processAudioFile(blob, "Enregistrement micro.webm");
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Accès au microphone refusé ou indisponible. Vous pouvez importer un fichier audio à la place.");
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const handleCreateProfile = async () => {
    if (!consentChecked || !ownerName.trim()) {
      setError("Veuillez confirmer explicitement le consentement et indiquer le titulaire de la voix.");
      return;
    }
    if (!profileName.trim()) {
      setError("Donnez un nom à ce profil vocal.");
      return;
    }
    if (!sampleBlob) {
      setError("Importez ou enregistrez d'abord un extrait audio de référence.");
      return;
    }
    if (!consumeCredits(costs.voiceAnalyze, `Profil vocal : ${profileName}`, "Voix")) return;

    setAnalyzing(true);
    setError(null);
    const jobId = startJob("voice-analyze", `Analyse vocale : ${profileName}`);

    try {
      const base64 = await blobToBase64(sampleBlob);
      const acousticHints = sampleStats
        ? `Durée ${sampleStats.durationSec.toFixed(1)}s, fréquence ${sampleStats.sampleRate}Hz, hauteur fondamentale estimée ${sampleStats.estimatedPitchHz}Hz, crête ${sampleStats.peakDb}dB.`
        : "";

      const res = await apiRequest<{
        analysis: {
          baseVoice: VoiceProfile["baseVoice"];
          stylePrompt: string;
          toneSummary: string;
          recommendedPace: string;
          transcriptSample: string;
        };
      }>("/api/ai/voice-analyze", {
        method: "POST",
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: sampleBlob.type || "audio/wav",
          profileName,
          consentConfirmed: true,
          acousticHints,
          outputLanguage: languageInfo.englishName,
        }),
      });

      const refAsset: MediaAsset = {
        id: crypto.randomUUID(),
        name: `Référence — ${profileName}.webm`,
        kind: "audio",
        mimeType: sampleBlob.type || "audio/webm",
        sizeBytes: sampleBlob.size,
        durationSec: sampleStats?.durationSec,
        source: "upload",
        folderId: "fld-voix",
        createdAt: new Date().toISOString(),
      };
      await addAssetWithBlob(refAsset, sampleBlob);

      const newProfile: VoiceProfile = {
        id: crypto.randomUUID(),
        name: profileName.trim(),
        baseVoice: res.analysis.baseVoice,
        language: languageInfo.bcp47,
        stylePrompt: res.analysis.stylePrompt,
        toneSummary: res.analysis.toneSummary,
        recommendedPace: res.analysis.recommendedPace,
        transcriptSample: res.analysis.transcriptSample,
        consentConfirmedAt: new Date().toISOString(),
        consentOwnerName: ownerName.trim(),
        referenceDurationSec: sampleStats?.durationSec,
        referenceAssetId: refAsset.id,
        createdAt: new Date().toISOString(),
      };
      saveVoiceProfile(newProfile);
      setSelectedId(newProfile.id);
      setProfileName("");
      setConsentChecked(false);
      updateJob(jobId, { status: "completed", progress: 100, completedAt: new Date().toISOString() });
      notify(`Profil vocal « ${newProfile.name} » créé.`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur lors de l'analyse vocale.";
      setError(msg);
      updateJob(jobId, { status: "failed", error: msg });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSynthesizeWithProfile = async () => {
    const profile = voiceProfiles.find((p) => p.id === selectedId) || voiceProfiles[0];
    if (!profile) {
      setError("Créez ou sélectionnez un profil vocal.");
      return;
    }
    if (!narrationText.trim()) return;
    if (!consumeCredits(costs.tts, `Synthèse (${profile.name})`, "Voix")) return;

    setSynthLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ audioBase64: string; mimeType: string; model: string }>("/api/ai/tts", {
        method: "POST",
        body: JSON.stringify({
          mode: "single",
          text: narrationText,
          voice: profile.baseVoice,
          language: profile.language,
          style: profile.stylePrompt,
          voiceDesign: true,
        }),
      });
      const blob = base64ToBlob(res.audioBase64, res.mimeType || "audio/wav");
      if (synthUrl) URL.revokeObjectURL(synthUrl);
      setSynthBlob(blob);
      setSynthUrl(URL.createObjectURL(blob));
      await addAssetWithBlob(
        {
          id: crypto.randomUUID(),
          name: `${profile.name} — Narration.wav`,
          kind: "audio",
          mimeType: "audio/wav",
          sizeBytes: blob.size,
          source: "ai-tts",
          model: res.model,
          folderId: "fld-voix",
          createdAt: new Date().toISOString(),
        },
        blob
      );
      notify("Narration générée avec ce profil.", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de synthèse.");
    } finally {
      setSynthLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.voicecloneTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.voicecloneSub}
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
            : `${costs.voiceAnalyze} / ${costs.tts} ${t.credits.toLowerCase()}`}
        </span>
      </div>

      {/* Consent Notice */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-[#13151b] p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
          Protection contre l'usurpation d'identité : l'analyse vocale est strictement réservée à votre propre voix ou à une voix pour laquelle vous détenez une autorisation écrite explicite. Le moteur Gemini Voice Design reproduit le style, le rythme et le registre prosodique sans stocker votre empreinte biométrique brute côté serveur.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Profile */}
        <section className="lg:col-span-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            01. Créer un profil vocal
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Nom du profil
              </label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="ex. Ma voix documentaire"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Titulaire autorisé de la voix
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Nom et prénom"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
              <Upload className="w-4 h-4" />
              Importer un échantillon
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              onClick={recording ? stopRecording : startRecording}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                recording
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4" />}
              {recording ? "Arrêter l'enregistrement" : "Enregistrer au micro"}
            </button>
          </div>

          {sampleStats && (
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">{sampleName}</span>
                <span className="font-mono tabular-nums">{sampleBlob ? formatFileSize(sampleBlob.size) : ""}</span>
              </div>
              <div className="h-14 flex items-center gap-[2px]">
                {sampleStats.waveform.map((p, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-full bg-zinc-400 dark:bg-zinc-600"
                    style={{ height: `${Math.max(10, Math.round(p * 100))}%` }}
                  />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                <span>Durée : {sampleStats.durationSec.toFixed(1)} s</span>
                <span>Pitch : {sampleStats.estimatedPitchHz || "—"} Hz</span>
                <span>Crête : {sampleStats.peakDb} dB</span>
              </div>
            </div>
          )}

          <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 accent-blue-600"
            />
            <span>
              Je certifie qu'il s'agit de ma propre voix ou que je dispose de l'autorisation explicite du titulaire pour analyser cet enregistrement et créer un profil de synthèse.
            </span>
          </label>

          <button
            type="button"
            onClick={handleCreateProfile}
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white"
          >
            {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
            {analyzing ? "Analyse acoustique & prosodique..." : "Analyser et enregistrer le profil"}
          </button>
        </section>

        {/* Profiles & Synthesis */}
        <section className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Profils enregistrés ({voiceProfiles.length})
              </h2>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {voiceProfiles.length === 0 ? (
                <p className="p-5 text-sm text-zinc-500 dark:text-zinc-400">
                  Aucun profil enregistré pour le moment. Importez ou enregistrez un échantillon de 5 à 30 secondes pour commencer.
                </p>
              ) : (
                voiceProfiles.map((p) => (
                  <div
                    key={p.id}
                    className={`p-4 space-y-2 ${
                      selectedId === p.id ? "bg-blue-50/50 dark:bg-blue-950/25" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {editingId === p.id ? (
                        <div className="flex items-center gap-2 flex-1">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="flex-1 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (editingName.trim()) renameVoiceProfile(p.id, editingName.trim());
                              setEditingId(null);
                            }}
                            className="text-xs font-medium text-blue-600"
                          >
                            Valider
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedId(p.id)}
                          className="text-left flex-1 min-w-0"
                        >
                          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {p.name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Base : {p.baseVoice} · Rythme : {p.recommendedPace} · Titulaire : {p.consentOwnerName}
                          </p>
                        </button>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(p.id);
                            setEditingName(p.name);
                          }}
                          className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                          aria-label="Renommer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteVoiceProfile(p.id)}
                          className="p-1.5 text-zinc-400 hover:text-red-500"
                          aria-label="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {p.stylePrompt}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151b] p-5 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              02. Générer une narration avec ce profil
            </h2>
            <textarea
              value={narrationText}
              onChange={(e) => setNarrationText(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSynthesizeWithProfile}
                disabled={synthLoading || voiceProfiles.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-sm font-medium text-white"
              >
                {synthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Générer la voix
              </button>
              {synthUrl && (
                <>
                  <audio controls src={synthUrl} className="h-9 flex-1 min-w-[200px]" />
                  {synthBlob && (
                    <button
                      type="button"
                      onClick={() => triggerDownload(synthBlob, "narration-profil.wav")}
                      className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200"
                      aria-label="Télécharger WAV"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
