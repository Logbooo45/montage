import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

// ─── Modular Gemini SDK Clients (server-side only) ────────────────────────────
const USER_AGENT_HEADERS = { "User-Agent": "aistudio-build" };

function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: { headers: USER_AGENT_HEADERS },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  apiVersion: "v1beta",
  httpOptions: { timeout: 120_000, headers: USER_AGENT_HEADERS },
});

const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  apiVersion: "v1beta",
  httpOptions: { timeout: 300_000, headers: USER_AGENT_HEADERS },
});

// ─── Auth Secret & Lightweight In-Memory Store ─────────────────────────────────
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: "admin" | "creator";
  passwordHash: string;
  salt: string;
  createdAt: string;
}

const usersByEmail = new Map<string, UserRecord>();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function createSignedToken(payload: { sub: string; email: string; name: string; role: string }): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifySignedToken(token: string): { sub: string; email: string; name: string; role: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return { sub: parsed.sub, email: parsed.email, name: parsed.name, role: parsed.role };
  } catch {
    return null;
  }
}

// ─── Modular Rate Limiting (per-IP fixed window) ───────────────────────────────
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || "local"}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (bucket.count >= maxPerMinute) {
      res.status(429).json({
        error: "Trop de requêtes envoyées en peu de temps. Merci de patienter quelques secondes.",
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
function extractApiError(err: unknown): { status: number; message: string; code?: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === "object" && err !== null && "status" in err && typeof (err as { status: unknown }).status === "number"
      ? (err as { status: number }).status
      : 500;

  if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("PERMISSION_DENIED") || status === 403) {
    return {
      status: 403,
      code: "KEY_PERMISSION",
      message:
        "La clé API Gemini n'est pas autorisée pour ce modèle ou est absente. Vérifiez la configuration dans Paramètres > Secrets.",
    };
  }
  if (rawMessage.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      code: "QUOTA_EXCEEDED",
      message:
        "Quota atteint pour ce modèle. Ce studio utilise un modèle nécessitant une clé facturée ou un délai d'attente avant nouvelle tentative.",
    };
  }
  if (rawMessage.includes("NOT_FOUND") || status === 404) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: "Le modèle demandé n'est pas disponible sur cet endpoint. Vérifiez l'accès dans Paramètres > Secrets.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage || "Erreur serveur lors du traitement de la requête IA.",
  };
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function isAllowedMime(mime: string, prefixes: string[]): boolean {
  return prefixes.some((p) => mime.startsWith(p));
}

function formatErrorForLog(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}

// ─── Express App Setup ─────────────────────────────────────────────────────────
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "30mb" }));

// ─── Health & Modular Provider Registry ────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, aiConfigured: hasGeminiKey() });
});

// ─── Free Unlimited Access Code Redemption ─────────────────────────────────────
const FREE_ACCESS_CODE = (process.env.PROMO_ACCESS_CODE || "CHRIST23").trim().toUpperCase();

app.post("/api/access/redeem", rateLimit(10), (req, res) => {
  const submitted = cleanString(req.body?.code, 64).toUpperCase();
  if (!submitted) {
    res.status(400).json({ error: "Veuillez saisir un code d'accès." });
    return;
  }
  const a = Buffer.from(submitted, "utf8");
  const b = Buffer.from(FREE_ACCESS_CODE, "utf8");
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    res.status(403).json({ error: "Code d'accès invalide." });
    return;
  }
  res.json({
    unlocked: true,
    planId: "pro",
    label: "Accès complet gratuit et illimité",
  });
});

app.get("/api/providers", (_req, res) => {
  const configured = hasGeminiKey();
  res.json({
    providers: [
      {
        id: "text-scripts",
        category: "Génération de scripts & SEO",
        provider: "Google Gemini",
        model: "gemini-helium",
        status: configured ? "ready" : "unconfigured",
        endpoint: "/api/ai/script",
        tier: "standard",
      },
      {
        id: "tts-standard",
        category: "Synthèse vocale (Text-to-Speech)",
        provider: "Google Gemini Audio",
        model: "gemini-3.8-flash-lite-tts",
        status: configured ? "ready" : "unconfigured",
        endpoint: "/api/ai/tts",
        tier: "standard",
      },
      {
        id: "tts-design",
        category: "Design vocal & Multi-locuteurs",
        provider: "Google Gemini Audio",
        model: "gemini-3.8-flash-tts",
        status: configured ? "ready" : "unconfigured",
        endpoint: "/api/ai/tts",
        tier: "standard",
      },
      {
        id: "transcription",
        category: "Reconnaissance vocale & Sous-titres",
        provider: "Google Gemini Transcribe",
        model: "gemini-3.5-transcribe",
        status: configured ? "ready" : "unconfigured",
        endpoint: "/api/ai/transcribe",
        tier: "standard",
      },
      {
        id: "image-gen",
        category: "Génération & édition d'images",
        provider: "Google Gemini Image",
        model: "gemini-3.1-flash-lite-image / gemini-nano-banana-3",
        status: configured ? "requires_billing" : "unconfigured",
        endpoint: "/api/ai/image",
        tier: "paid",
      },
      {
        id: "image-to-video",
        category: "Génération vidéo (Image-to-Video & Text-to-Video)",
        provider: "Google Gemini Omni Flash",
        model: "gemini-omni-1.2-flash",
        status: configured ? "requires_billing" : "unconfigured",
        endpoint: "/api/ai/video",
        tier: "paid",
      },
    ],
  });
});

// ─── Auth Routes (in-memory scrypt + HMAC Bearer token) ────────────────────────
app.post("/api/auth/register", rateLimit(15), (req, res) => {
  const email = cleanString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const name = cleanString(req.body?.name, 80) || email.split("@")[0];

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "Veuillez saisir une adresse e-mail valide." });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: "Le mot de passe doit contenir au moins 8 caractères." });
    return;
  }
  if (usersByEmail.has(email)) {
    res.status(409).json({ error: "Un compte existe déjà avec cette adresse e-mail." });
    return;
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const isFirstUser = usersByEmail.size === 0;
  const user: UserRecord = {
    id: crypto.randomUUID(),
    email,
    name,
    role: isFirstUser ? "admin" : "creator",
    passwordHash: hashPassword(password, salt),
    salt,
    createdAt: new Date().toISOString(),
  };
  usersByEmail.set(email, user);

  const token = createSignedToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
  res.status(201).json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, createdAt: user.createdAt },
  });
});

app.post("/api/auth/login", rateLimit(20), (req, res) => {
  const email = cleanString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const user = usersByEmail.get(email);
  if (!user) {
    res.status(401).json({ error: "Identifiants invalides." });
    return;
  }
  const candidate = Buffer.from(hashPassword(password, user.salt), "hex");
  const stored = Buffer.from(user.passwordHash, "hex");
  if (candidate.length !== stored.length || !crypto.timingSafeEqual(candidate, stored)) {
    res.status(401).json({ error: "Identifiants invalides." });
    return;
  }
  const token = createSignedToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, createdAt: user.createdAt },
  });
});

app.get("/api/auth/me", (req, res) => {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Non authentifié." });
    return;
  }
  const payload = verifySignedToken(authHeader.slice(7));
  if (!payload) {
    res.status(401).json({ error: "Session expirée ou invalide." });
    return;
  }
  res.json({
    user: { id: payload.sub, email: payload.email, name: payload.name, role: payload.role },
  });
});

// ─── 1. YouTube Script Generator (gemini-helium) ───────────────────────────────
app.post("/api/ai/script", rateLimit(20), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({
      error: "Clé API Gemini non configurée sur le serveur. Ajoutez GEMINI_API_KEY dans Paramètres > Secrets.",
    });
    return;
  }

  const topic = cleanString(req.body?.topic, 500);
  const style = cleanString(req.body?.style, 60) || "documentaire";
  const tone = cleanString(req.body?.tone, 80) || "captivant et naturel";
  const length = cleanString(req.body?.length, 20) || "moyen";
  const targetMinutes = Number(req.body?.targetMinutes) || (length === "court" ? 2 : length === "long" ? 18 : 10);
  const audience = cleanString(req.body?.audience, 200) || "audience générale";
  const outputLanguage = cleanString(req.body?.outputLanguage, 80) || "French";

  if (!topic) {
    res.status(400).json({ error: "Veuillez indiquer un sujet de vidéo." });
    return;
  }

  const wordTarget = length === "court" ? "280 à 450 mots" : length === "long" ? "1600 à 2300 mots" : "850 à 1200 mots";
  const sectionCount = length === "court" ? "3" : length === "long" ? "6 à 7" : "4 à 5";

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: `You are a senior YouTube scriptwriter specialized in audience retention, storytelling, and video SEO. Write EVERY field of the JSON output natively in ${outputLanguage}. Craft authentic, voiceover-ready scripts with concrete visual B-roll cues.`,
      input: [
        `Output language (strictly required): ${outputLanguage}`,
        `Topic: ${topic}`,
        `Writing style: ${style}`,
        `Tone: ${tone}`,
        `Target audience: ${audience}`,
        `Target duration: ~${targetMinutes} minutes (${length}, aim for ${wordTarget} total).`,
        `Create ${sectionCount} well-developed sections with full narration and concrete visual/B-roll notes.`,
        "Also provide 3 catchy titles, a strong 10-second opening hook, an engaging intro, a conclusion with CTA, an SEO-optimized YouTube description, 8-12 keywords, and 6-8 hashtags.",
      ].join("\n"),
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            titles: { type: "array", items: { type: "string" } },
            hook: { type: "string" },
            intro: { type: "string" },
            outline: { type: "array", items: { type: "string" } },
            sections: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  heading: { type: "string" },
                  timestamp: { type: "string" },
                  narration: { type: "string" },
                  visualCue: { type: "string" },
                },
                required: ["heading", "timestamp", "narration", "visualCue"],
              },
            },
            conclusion: { type: "string" },
            cta: { type: "string" },
            seoDescription: { type: "string" },
            keywords: { type: "array", items: { type: "string" } },
            hashtags: { type: "array", items: { type: "string" } },
          },
          required: [
            "titles",
            "hook",
            "intro",
            "outline",
            "sections",
            "conclusion",
            "cta",
            "seoDescription",
            "keywords",
            "hashtags",
          ],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "Le modèle n'a retourné aucun contenu de script." });
      return;
    }
    const script = JSON.parse(raw);
    res.json({ script, model: "gemini-helium" });
  } catch (err) {
    console.error("[/api/ai/script]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

app.post("/api/ai/script/rewrite", rateLimit(25), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }
  const text = cleanString(req.body?.text, 12000);
  const instruction = cleanString(req.body?.instruction, 400);
  const outputLanguage = cleanString(req.body?.outputLanguage, 80) || "";
  if (!text || !instruction) {
    res.status(400).json({ error: "Texte et instruction de réécriture requis." });
    return;
  }
  try {
    const langDirective = outputLanguage ? ` Write the output in ${outputLanguage}.` : " Keep the same language as the source text.";
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: `You are a professional YouTube script editor. Rewrite only the requested text according to the instruction, with no intro comments or extra quotes.${langDirective}`,
      input: `Instruction: ${instruction}\n\nText to improve:\n${text}`,
      store: false,
    });
    const output = interaction.output_text?.trim();
    if (!output) {
      res.status(502).json({ error: "Aucune réécriture retournée." });
      return;
    }
    res.json({ text: output });
  } catch (err) {
    console.error("[/api/ai/script/rewrite]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// ─── 2. Text-to-Speech & Voice Design (gemini-3.8-flash-lite-tts / flash-tts) ──
const ALLOWED_VOICES = new Set(["Kore", "Zephyr", "Puck", "Charon", "Fenrir"]);

app.post("/api/ai/tts", rateLimit(20), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }

  const mode = req.body?.mode === "dialogue" ? "dialogue" : "single";
  const language = cleanString(req.body?.language, 20) || "fr-FR";

  try {
    if (mode === "dialogue") {
      const lines = Array.isArray(req.body?.lines) ? req.body.lines.slice(0, 20) : [];
      if (lines.length === 0) {
        res.status(400).json({ error: "Ajoutez au moins une réplique pour le mode multi-voix." });
        return;
      }

      const speakersMap = new Map<string, string>();
      const blocks = lines
        .map((line: { speaker?: string; voice?: string; style?: string; text?: string }) => {
          const speaker = cleanString(line.speaker, 40) || "Narrateur";
          const voice = ALLOWED_VOICES.has(String(line.voice)) ? String(line.voice) : "Kore";
          const style = cleanString(line.style, 200) || "Naturel, clair et expressif";
          const text = cleanString(line.text, 1200);
          if (!text) return null;
          if (!speakersMap.has(speaker)) {
            speakersMap.set(speaker, voice);
          }
          return {
            type: "text" as const,
            text: `${speaker}: ${text}`,
            annotations: [
              {
                type: "speech_metadata" as const,
                speaker,
                style,
              },
            ],
          };
        })
        .filter((b: unknown): b is {
          type: "text";
          text: string;
          annotations: Array<{ type: "speech_metadata"; speaker: string; style: string }>;
        } => b !== null);

      if (blocks.length === 0) {
        res.status(400).json({ error: "Les répliques ne peuvent pas être vides." });
        return;
      }

      const speakers = Array.from(speakersMap.entries()).map(([speaker, voice]) => ({
        speaker,
        voice,
      }));

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-tts",
        input: blocks,
        response_format: { type: "audio" },
        generation_config: {
          speech_config: {
            speakers,
          } as unknown as Array<{ language?: string; voice?: string }>,
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "Aucun flux audio généré par le modèle multi-voix." });
        return;
      }
      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
        model: "gemini-3.8-flash-tts",
      });
      return;
    }

    // Single speaker / Voice Design
    const text = cleanString(req.body?.text, 5000);
    const voice = ALLOWED_VOICES.has(String(req.body?.voice)) ? String(req.body.voice) : "Kore";
    const style = cleanString(req.body?.style, 400) || "Voix française naturelle, chaleureuse, articulation nette";
    const useDesignModel = Boolean(req.body?.voiceDesign);

    if (!text) {
      res.status(400).json({ error: "Veuillez saisir un texte à convertir en voix off." });
      return;
    }

    const modelName = useDesignModel ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";
    const interaction = await audioAi.interactions.create({
      model: modelName,
      input: [
        {
          type: "text",
          text,
          annotations: [
            {
              type: "speech_metadata",
              style,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "Aucun fichier audio retourné par le service de synthèse vocale." });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
      model: modelName,
    });
  } catch (err) {
    console.error("[/api/ai/tts]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// ─── 3. Voice Sample Analysis (Consent-gated Voice Design Profile) ─────────────
app.post("/api/ai/voice-analyze", rateLimit(15), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }

  const audioBase64 = typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : "";
  const mimeType = cleanString(req.body?.mimeType, 60) || "audio/wav";
  const profileName = cleanString(req.body?.profileName, 80) || "Ma voix";
  const consentConfirmed = req.body?.consentConfirmed === true;

  if (!consentConfirmed) {
    res.status(400).json({
      error: "La confirmation explicite du consentement et de la propriété de la voix est obligatoire.",
    });
    return;
  }
  if (!audioBase64 || !isAllowedMime(mimeType, ["audio/"])) {
    res.status(400).json({ error: "Fichier audio de référence invalide." });
    return;
  }

  try {
    const normalizedMime = mimeType === "audio/mp3" ? "audio/mpeg" : mimeType;
    const transcribeRes = await audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        { type: "audio", data: audioBase64, mime_type: normalizedMime },
        { type: "text", text: "Transcris cet extrait vocal et décris brièvement le rythme et le registre de la voix." },
      ],
      store: false,
    });

    const transcript = transcribeRes.output_text?.trim() || "";
    const acousticHints = cleanString(req.body?.acousticHints, 300);
    const outputLanguage = cleanString(req.body?.outputLanguage, 80) || "French";

    const personaRes = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        `You design prosodic voice-synthesis profiles in JSON. Recommend the best base voice from ['Kore','Zephyr','Puck','Charon','Fenrir'] and write stylePrompt/toneSummary in ${outputLanguage}.`,
      input: `Profile: ${profileName}\nAcoustic cues: ${acousticHints}\nTranscript & notes: ${transcript}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            baseVoice: { type: "string" },
            stylePrompt: { type: "string" },
            toneSummary: { type: "string" },
            recommendedPace: { type: "string" },
            transcriptSample: { type: "string" },
          },
          required: ["baseVoice", "stylePrompt", "toneSummary", "recommendedPace", "transcriptSample"],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(personaRes.output_text?.trim() || "{}");
    const baseVoice = ALLOWED_VOICES.has(parsed.baseVoice) ? parsed.baseVoice : "Kore";
    res.json({
      analysis: {
        baseVoice,
        stylePrompt: parsed.stylePrompt || "Voix française claire, posée et naturelle.",
        toneSummary: parsed.toneSummary || "Registre équilibré",
        recommendedPace: parsed.recommendedPace || "1.0x",
        transcriptSample: parsed.transcriptSample || transcript.slice(0, 260),
      },
    });
  } catch (err) {
    console.error("[/api/ai/voice-analyze]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// ─── 4. Audio Transcription & Auto-Subtitles (gemini-3.5-transcribe) ───────────
app.post("/api/ai/transcribe", rateLimit(15), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }
  const audioBase64 = typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : "";
  const mimeType = cleanString(req.body?.mimeType, 60) || "audio/wav";
  const durationSec = Number(req.body?.durationSec) || 10;

  if (!audioBase64 || !isAllowedMime(mimeType, ["audio/", "video/"])) {
    res.status(400).json({ error: "Veuillez fournir un fichier audio ou vidéo valide." });
    return;
  }

  try {
    const normalizedMime = mimeType === "audio/mp3" ? "audio/mpeg" : mimeType;
    const transcribeRes = await audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        { type: "audio", data: audioBase64, mime_type: normalizedMime },
        { type: "text", text: "Transcris fidèlement la parole avec la ponctuation." },
      ],
      store: false,
    });

    const fullText = transcribeRes.output_text?.trim() || "";
    if (!fullText) {
      res.status(422).json({ error: "Aucune parole détectée dans cet enregistrement." });
      return;
    }

    const segmentRes = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "Découpe cette transcription en sous-titres courts et lisibles (max 7 à 10 mots par segment), synchronisés sur la durée totale indiquée en secondes.",
      input: `Durée totale : ${durationSec.toFixed(1)} secondes.\nTranscription :\n${fullText}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            segments: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  start: { type: "number" },
                  end: { type: "number" },
                  text: { type: "string" },
                },
                required: ["start", "end", "text"],
              },
            },
          },
          required: ["segments"],
        },
      },
      store: false,
    });

    const data = JSON.parse(segmentRes.output_text?.trim() || '{"segments":[]}');
    res.json({ transcript: fullText, segments: Array.isArray(data.segments) ? data.segments : [] });
  } catch (err) {
    console.error("[/api/ai/transcribe]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

app.post("/api/ai/translate-subtitles", rateLimit(20), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }
  const segments = Array.isArray(req.body?.segments) ? req.body.segments.slice(0, 120) : [];
  const targetLang = cleanString(req.body?.targetLang, 80) || "English";
  if (segments.length === 0) {
    res.status(400).json({ error: "Aucun sous-titre à traduire." });
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        `Translate the provided subtitles natively into ${targetLang}, strictly preserving start and end timestamps and the exact number of segments.`,
      input: `Target language: ${targetLang}\nSegments JSON:\n${JSON.stringify(segments)}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            segments: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  start: { type: "number" },
                  end: { type: "number" },
                  text: { type: "string" },
                },
                required: ["start", "end", "text"],
              },
            },
          },
          required: ["segments"],
        },
      },
      store: false,
    });
    const data = JSON.parse(interaction.output_text?.trim() || '{"segments":[]}');
    res.json({ segments: data.segments || [] });
  } catch (err) {
    console.error("[/api/ai/translate-subtitles]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// ─── 5. Image Generation & Editing (gemini-3.1-flash-lite-image / nano-banana-3)
app.post("/api/ai/image", rateLimit(15), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }
  const prompt = cleanString(req.body?.prompt, 1500);
  const style = cleanString(req.body?.style, 80);
  const aspectRatioRaw = cleanString(req.body?.aspectRatio, 10) || "16:9";
  const imageSizeRaw = cleanString(req.body?.imageSize, 10) || "1K";
  const quality = req.body?.quality === "pro" ? "pro" : "standard";
  const referenceBase64 = typeof req.body?.referenceBase64 === "string" ? req.body.referenceBase64 : "";
  const referenceMime = cleanString(req.body?.referenceMime, 40) || "image/png";

  const allowedRatios = new Set(["1:1", "16:9", "9:16", "4:5", "4:3", "3:4"]);
  const aspectRatio = allowedRatios.has(aspectRatioRaw) ? aspectRatioRaw : "16:9";
  const allowedSizes = new Set(["1K", "2K", "4K"]);
  const imageSize = allowedSizes.has(imageSizeRaw) ? imageSizeRaw : "1K";

  if (!prompt) {
    res.status(400).json({ error: "Veuillez décrire l'image à générer." });
    return;
  }

  const enrichedPrompt = style ? `${prompt}. Style visuel : ${style}. Qualité éditoriale professionnelle.` : prompt;
  const model = quality === "pro" ? "gemini-nano-banana-3" : "gemini-3.1-flash-lite-image";

  try {
    const inputPayload = referenceBase64 && isAllowedMime(referenceMime, ["image/"])
      ? [
          { type: "image" as const, data: referenceBase64, mime_type: referenceMime },
          { type: "text" as const, text: enrichedPrompt },
        ]
      : enrichedPrompt;

    const interaction = await ai.interactions.create({
      model,
      input: inputPayload,
      response_format: {
        type: "image",
        aspect_ratio: aspectRatio as "1:1" | "16:9" | "9:16" | "4:5" | "4:3" | "3:4",
        ...(quality === "pro" ? { image_size: imageSize as "1K" | "2K" | "4K" } : {}),
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({ error: "Aucune image retournée par le modèle." });
      return;
    }
    res.json({
      imageBase64: img.data,
      mimeType: img.mime_type || "image/png",
      model,
    });
  } catch (err) {
    console.error("[/api/ai/image]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// ─── 6. Video Generation: Image-to-Video & Text-to-Video (gemini-omni-1.2-flash)
app.post("/api/ai/video", rateLimit(6), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }
  const prompt = cleanString(req.body?.prompt, 1200);
  const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64 : "";
  const imageMime = cleanString(req.body?.imageMime, 40) || "image/jpeg";
  const aspectRatio = req.body?.aspectRatio === "9:16" ? "9:16" : "16:9";
  const allowedResolutions = new Set(["360p", "720p", "1080p", "4k"]);
  const resolution = allowedResolutions.has(String(req.body?.resolution)) ? String(req.body.resolution) : "720p";
  const rawDuration = Number(req.body?.durationSec) || 5;
  const clampedDuration = Math.max(3, Math.min(15, Math.round(rawDuration)));

  if (!prompt) {
    res.status(400).json({ error: "Veuillez décrire le mouvement ou la scène vidéo." });
    return;
  }

  try {
    const input =
      imageBase64 && isAllowedMime(imageMime, ["image/"])
        ? [
            { type: "image" as const, data: imageBase64, mime_type: imageMime },
            { type: "text" as const, text: prompt },
          ]
        : prompt;

    const interaction = await mediaBetaAi.interactions.create(
      {
        model: "gemini-omni-1.2-flash",
        input,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: "video",
          aspect_ratio: aspectRatio,
          duration: `${clampedDuration}s` as "3s" | "5s" | "8s" | "10s" | "15s",
          resolution: resolution as "360p" | "720p" | "1080p" | "4k",
        },
      },
      { timeout: 300_000 }
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer;
    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, "base64");
    } else if (videoPart?.uri) {
      const parsedUri = new URL(videoPart.uri);
      if (parsedUri.protocol !== "https:" || parsedUri.hostname !== "generativelanguage.googleapis.com") {
        throw new Error(`Hôte de sortie vidéo inattendu : ${parsedUri.origin}`);
      }
      const upstream = await fetch(parsedUri, {
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY || "" },
      });
      if (!upstream.ok) {
        throw new Error(`Échec du téléchargement vidéo : HTTP ${upstream.status}`);
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    } else {
      res.status(502).json({
        error: `Aucune vidéo retournée (statut : ${interaction.status ?? "inconnu"}).`,
      });
      return;
    }

    res.json({
      videoBase64: videoBuffer.toString("base64"),
      mimeType: videoPart?.mime_type || "video/mp4",
      model: "gemini-omni-1.2-flash",
    });
  } catch (err) {
    console.error("[/api/ai/video]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// ─── 7. Smart Auto-Montage Assistant (gemini-helium) ───────────────────────────
app.post("/api/ai/auto-montage", rateLimit(15), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(503).json({ error: "Clé API Gemini non configurée." });
    return;
  }
  const goal = cleanString(req.body?.goal, 500);
  const clipCount = Math.max(1, Math.min(20, Number(req.body?.clipCount) || 3));
  const style = cleanString(req.body?.style, 80) || "dynamique";
  const outputLanguage = cleanString(req.body?.outputLanguage, 80) || "French";

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        `You are a senior video editor. Propose a concrete edit plan (transitions, color filter, durations, and overlay titles) with pacingNotes and overlayTitles written in ${outputLanguage}.`,
      input: `Goal: ${goal || "Engaging creator video"}\nAvailable clips: ${clipCount}\nStyle: ${style}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            filter: { type: "string" },
            transition: { type: "string" },
            recommendedAspect: { type: "string" },
            pacingNotes: { type: "string" },
            clipDurations: { type: "array", items: { type: "number" } },
            overlayTitles: { type: "array", items: { type: "string" } },
          },
          required: ["filter", "transition", "recommendedAspect", "pacingNotes", "clipDurations", "overlayTitles"],
        },
      },
      store: false,
    });
    res.json({ plan: JSON.parse(interaction.output_text?.trim() || "{}") });
  } catch (err) {
    console.error("[/api/ai/auto-montage]", formatErrorForLog(err));
    const parsed = extractApiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// ─── Vite Dev Middleware / Production Static Serve ─────────────────────────────
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Atelier Média server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Atelier Média server:", err);
  process.exit(1);
});
