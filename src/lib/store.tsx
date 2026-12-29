import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type {
  AdminUserRow,
  AppRoute,
  AsyncJob,
  CreditCosts,
  CreditTransaction,
  LibraryFolder,
  MediaAsset,
  PlanConfig,
  ScriptProject,
  TimelineClip,
  VoiceProfile,
  WorkspaceUser,
} from "../types/studio";
import { idbDeleteBlob, idbGetBlob, idbPutBlob, loadJson, saveJson } from "./storage";
import { apiRequest, setAuthToken } from "./api";
import { getLanguageOption, getTranslations } from "./i18n";
import type { LanguageOption, SupportedLocale, Translations } from "./i18n";

export const SHOWCASE_IMAGES = {
  hero: "/src/assets/images/hero_studio_console_1798486466369.jpg",
  scripts: "/src/assets/images/thumb_youtube_script_1798486466790.jpg",
  voice: "/src/assets/images/thumb_voice_studio_1798486466339.jpg",
  images: "/src/assets/images/thumb_image_showcase_1798486467160.jpg",
  video: "/src/assets/images/thumb_video_cinema_1798486467672.jpg",
};

export const DEFAULT_PLANS: PlanConfig[] = [
  {
    id: "free",
    name: "Découverte",
    audience: "Pour tester les studios créatifs",
    priceEur: 0,
    billingCycle: "gratuit",
    monthlyCredits: 120,
    storageLimitMb: 250,
    maxResolution: "720p",
    features: [
      "120 crédits IA inclus",
      "Scripts YouTube & optimisation SEO",
      "Voix off IA naturelles (WAV)",
      "Montage multipiste & export WebM",
    ],
  },
  {
    id: "creator_monthly",
    name: "Créateur Mensuel",
    audience: "Pour les vidéastes et chaînes actives",
    priceEur: 24,
    billingCycle: "mois",
    monthlyCredits: 1200,
    storageLimitMb: 2048,
    maxResolution: "1080p",
    features: [
      "1 200 crédits IA / mois",
      "Voix off multi-locuteurs & design vocal",
      "Génération d'images HD & édition",
      "Sous-titres automatiques & export 1080p 60 FPS",
    ],
  },
  {
    id: "creator_annual",
    name: "Créateur Annuel",
    audience: "Pour économiser 25 % sur l'année",
    priceEur: 216,
    billingCycle: "an",
    monthlyCredits: 1500,
    storageLimitMb: 4096,
    maxResolution: "2K",
    features: [
      "1 500 crédits IA / mois",
      "Image-to-Video & Text-to-Video",
      "Traduction illimitée des sous-titres",
      "Export 2K 60 FPS sans limite de projets",
    ],
  },
  {
    id: "pro",
    name: "Studio Professionnel",
    audience: "Pour les agences et équipes de production",
    priceEur: 69,
    billingCycle: "mois",
    monthlyCredits: 5000,
    storageLimitMb: 10240,
    maxResolution: "4K",
    features: [
      "5 000 crédits IA / mois",
      "Console d'administration & quotas",
      "Génération d'images 4K & vidéo Omni Flash",
      "Export 4K 60 FPS & gestion multi-dossiers",
    ],
  },
];

export const DEFAULT_COSTS: CreditCosts = {
  script: 5,
  rewrite: 2,
  tts: 6,
  voiceAnalyze: 8,
  imageStandard: 8,
  imagePro: 16,
  videoAi: 35,
  transcribe: 6,
};

const SEED_ASSETS: MediaAsset[] = [
  {
    id: "demo-arch-01",
    name: "Arches Brutalistes — Horizon.jpg",
    kind: "image",
    mimeType: "image/jpeg",
    sizeBytes: 428_000,
    width: 1440,
    height: 1080,
    aspectRatio: "4:3",
    source: "demo",
    prompt: "Architecture brutaliste face à l'horizon marin, lumière rasante.",
    folderId: null,
    publicUrl: SHOWCASE_IMAGES.images,
    createdAt: new Date(Date.now() - 86400_000 * 3).toISOString(),
  },
  {
    id: "demo-cliffs-02",
    name: "Falaises Volcaniques — Brume.jpg",
    kind: "image",
    mimeType: "image/jpeg",
    sizeBytes: 512_000,
    width: 1440,
    height: 1080,
    aspectRatio: "4:3",
    source: "demo",
    prompt: "Plan aérien cinématographique de falaises volcaniques sous la brume.",
    folderId: null,
    publicUrl: SHOWCASE_IMAGES.video,
    createdAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
  },
  {
    id: "demo-studio-03",
    name: "Suite de Montage — Plan Large.jpg",
    kind: "image",
    mimeType: "image/jpeg",
    sizeBytes: 486_000,
    width: 1600,
    height: 900,
    aspectRatio: "16:9",
    source: "demo",
    prompt: "Salle de montage cinéma minimaliste à lumière chaude.",
    folderId: null,
    publicUrl: SHOWCASE_IMAGES.hero,
    createdAt: new Date(Date.now() - 86400_000).toISOString(),
  },
];

const SEED_ADMIN_USERS: AdminUserRow[] = [
  {
    id: "usr-owner",
    name: "Atelier Principal",
    email: "albandjn@gmail.com",
    role: "admin",
    planId: "pro",
    creditsUsed: 142,
    lastActive: "Aujourd'hui",
  },
  {
    id: "usr-camille",
    name: "Camille Laurent",
    email: "camille@studio-exemple.fr",
    role: "creator",
    planId: "creator_monthly",
    creditsUsed: 418,
    lastActive: "Il y a 2 h",
  },
  {
    id: "usr-lucas",
    name: "Lucas Mercier",
    email: "lucas@media-exemple.fr",
    role: "creator",
    planId: "creator_annual",
    creditsUsed: 890,
    lastActive: "Hier",
  },
  {
    id: "usr-sofia",
    name: "Sofia Benali",
    email: "sofia@atelier-exemple.fr",
    role: "creator",
    planId: "free",
    creditsUsed: 64,
    lastActive: "Il y a 3 jours",
  },
];

export interface ToastMessage {
  id: string;
  kind: "success" | "error" | "info";
  text: string;
}

interface StudioContextValue {
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  languageInfo: LanguageOption;
  t: Translations;
  unlimitedAccess: boolean;
  redeemAccessCode: (code: string) => Promise<{ ok: boolean; message: string }>;
  user: WorkspaceUser;
  setUser: (user: WorkspaceUser) => void;
  signOut: () => void;
  plans: PlanConfig[];
  updatePlan: (plan: PlanConfig) => void;
  costs: CreditCosts;
  updateCosts: (costs: CreditCosts) => void;
  transactions: CreditTransaction[];
  consumeCredits: (amount: number, label: string, category: string) => boolean;
  grantCredits: (amount: number, label: string) => void;
  changePlan: (planId: PlanConfig["id"]) => void;
  scripts: ScriptProject[];
  saveScript: (script: ScriptProject) => void;
  deleteScript: (id: string) => void;
  voiceProfiles: VoiceProfile[];
  saveVoiceProfile: (profile: VoiceProfile) => void;
  renameVoiceProfile: (id: string, name: string) => void;
  deleteVoiceProfile: (id: string) => void;
  assets: MediaAsset[];
  addAssetWithBlob: (asset: MediaAsset, blob?: Blob) => Promise<MediaAsset>;
  deleteAsset: (id: string) => Promise<void>;
  moveAssetToFolder: (assetId: string, folderId: string | null) => void;
  getAssetUrl: (asset: MediaAsset) => Promise<string | null>;
  folders: LibraryFolder[];
  createFolder: (name: string) => LibraryFolder;
  deleteFolder: (id: string) => void;
  jobs: AsyncJob[];
  startJob: (type: AsyncJob["type"], title: string) => string;
  updateJob: (id: string, patch: Partial<AsyncJob>) => void;
  clearCompletedJobs: () => void;
  adminUsers: AdminUserRow[];
  updateAdminUserRole: (id: string, role: "admin" | "creator") => void;
  // Cross-studio handoff state
  pendingVoiceText: string | null;
  sendTextToVoiceover: (text: string) => void;
  clearPendingVoiceText: () => void;
  pendingVideoAssetId: string | null;
  sendImageToVideo: (assetId: string) => void;
  clearPendingVideoAssetId: () => void;
  pendingEditorClips: TimelineClip[];
  sendAssetToEditor: (asset: MediaAsset) => void;
  consumePendingEditorClips: () => TimelineClip[];
  toasts: ToastMessage[];
  notify: (text: string, kind?: ToastMessage["kind"]) => void;
  dismissToast: (id: string) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const KEY_PREFIX = "atelier_media_v1_";

export function StudioProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<AppRoute>("dashboard");
  const [theme, setTheme] = useState<"dark" | "light">(() => loadJson(`${KEY_PREFIX}theme`, "dark"));
  const [locale, setLocaleState] = useState<SupportedLocale>(() => loadJson(`${KEY_PREFIX}locale`, "fr"));
  const [unlimitedAccess, setUnlimitedAccess] = useState<boolean>(() =>
    loadJson(`${KEY_PREFIX}unlimited`, false)
  );
  const [user, setUserState] = useState<WorkspaceUser>(() =>
    loadJson<WorkspaceUser>(`${KEY_PREFIX}user`, {
      id: "local-creator",
      email: "albandjn@gmail.com",
      name: "Atelier Principal",
      role: "admin",
      planId: "creator_monthly",
      credits: 1200,
      isGuest: true,
    })
  );
  const [plans, setPlans] = useState<PlanConfig[]>(() => loadJson(`${KEY_PREFIX}plans`, DEFAULT_PLANS));
  const [costs, setCosts] = useState<CreditCosts>(() => loadJson(`${KEY_PREFIX}costs`, DEFAULT_COSTS));
  const [transactions, setTransactions] = useState<CreditTransaction[]>(() =>
    loadJson(`${KEY_PREFIX}tx`, [
      {
        id: "tx-welcome",
        label: "Allocation mensuelle de démarrage",
        category: "Abonnement",
        amount: 1200,
        balanceAfter: 1200,
        createdAt: new Date().toISOString(),
      },
    ])
  );
  const [scripts, setScripts] = useState<ScriptProject[]>(() => loadJson(`${KEY_PREFIX}scripts`, []));
  const [voiceProfiles, setVoiceProfiles] = useState<VoiceProfile[]>(() => loadJson(`${KEY_PREFIX}voices`, []));
  const [assets, setAssets] = useState<MediaAsset[]>(() => loadJson(`${KEY_PREFIX}assets`, SEED_ASSETS));
  const [folders, setFolders] = useState<LibraryFolder[]>(() =>
    loadJson(`${KEY_PREFIX}folders`, [
      { id: "fld-youtube", name: "Vidéos YouTube", createdAt: new Date().toISOString() },
      { id: "fld-voix", name: "Narrations & Audio", createdAt: new Date().toISOString() },
    ])
  );
  const [jobs, setJobs] = useState<AsyncJob[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>(() =>
    loadJson(`${KEY_PREFIX}admin_users`, SEED_ADMIN_USERS)
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Cross-studio handoffs
  const [pendingVoiceText, setPendingVoiceText] = useState<string | null>(null);
  const [pendingVideoAssetId, setPendingVideoAssetId] = useState<string | null>(null);
  const [pendingEditorClips, setPendingEditorClips] = useState<TimelineClip[]>([]);

  // Object URL cache for IndexedDB blobs
  const [urlCache] = useState<Map<string, string>>(() => new Map());

  const languageInfo = getLanguageOption(locale);
  const t = getTranslations(locale);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveJson(`${KEY_PREFIX}theme`, theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = languageInfo.dir;
    saveJson(`${KEY_PREFIX}locale`, locale);
  }, [locale, languageInfo.dir]);

  useEffect(() => saveJson(`${KEY_PREFIX}unlimited`, unlimitedAccess), [unlimitedAccess]);
  useEffect(() => saveJson(`${KEY_PREFIX}user`, user), [user]);
  useEffect(() => saveJson(`${KEY_PREFIX}plans`, plans), [plans]);
  useEffect(() => saveJson(`${KEY_PREFIX}costs`, costs), [costs]);
  useEffect(() => saveJson(`${KEY_PREFIX}tx`, transactions), [transactions]);
  useEffect(() => saveJson(`${KEY_PREFIX}scripts`, scripts), [scripts]);
  useEffect(() => saveJson(`${KEY_PREFIX}voices`, voiceProfiles), [voiceProfiles]);
  useEffect(() => saveJson(`${KEY_PREFIX}assets`, assets), [assets]);
  useEffect(() => saveJson(`${KEY_PREFIX}folders`, folders), [folders]);
  useEffect(() => saveJson(`${KEY_PREFIX}admin_users`, adminUsers), [adminUsers]);

  const notify = useCallback((text: string, kind: ToastMessage["kind"] = "info") => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const setUser = useCallback((u: WorkspaceUser) => setUserState(u), []);

  const signOut = useCallback(() => {
    setAuthToken(null);
    setUserState((prev) => ({
      ...prev,
      isGuest: true,
    }));
    notify("Session fermée. Vous travaillez en mode espace local.", "info");
  }, [notify]);

  const setLocale = useCallback((next: SupportedLocale) => {
    setLocaleState(next);
  }, []);

  const redeemAccessCode = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
      const code = rawCode.trim();
      if (!code) {
        return { ok: false, message: t.promoInvalid };
      }
      try {
        await apiRequest<{ unlocked: boolean; planId: PlanConfig["id"]; label: string }>(
          "/api/access/redeem",
          {
            method: "POST",
            body: JSON.stringify({ code }),
          }
        );
        setUnlimitedAccess(true);
        setUserState((prev) => ({
          ...prev,
          planId: "pro",
          unlimitedAccess: true,
        }));
        setTransactions((prev) => [
          {
            id: crypto.randomUUID(),
            label: `${t.freeAccessActive} (${code.toUpperCase()})`,
            category: "Accès",
            amount: 0,
            balanceAfter: user.credits,
            createdAt: new Date().toISOString(),
          },
          ...prev.slice(0, 99),
        ]);
        notify(t.promoSuccess, "success");
        return { ok: true, message: t.promoSuccess };
      } catch (err) {
        const msg = err instanceof Error ? err.message : t.promoInvalid;
        notify(msg, "error");
        return { ok: false, message: msg };
      }
    },
    [notify, t.freeAccessActive, t.promoInvalid, t.promoSuccess, user.credits]
  );

  const consumeCredits = useCallback(
    (amount: number, label: string, category: string) => {
      if (unlimitedAccess) {
        setTransactions((prev) => [
          {
            id: crypto.randomUUID(),
            label: `${label} (${t.unlimited})`,
            category,
            amount: 0,
            balanceAfter: user.credits,
            createdAt: new Date().toISOString(),
          },
          ...prev.slice(0, 99),
        ]);
        return true;
      }
      if (user.credits < amount) {
        notify(`Crédits insuffisants (${user.credits} restants, ${amount} requis).`, "error");
        return false;
      }
      const next = user.credits - amount;
      setUserState((prev) => ({ ...prev, credits: prev.credits - amount }));
      setTransactions((prev) => [
        {
          id: crypto.randomUUID(),
          label,
          category,
          amount: -amount,
          balanceAfter: next,
          createdAt: new Date().toISOString(),
        },
        ...prev.slice(0, 99),
      ]);
      if (next < 50) {
        notify(`Attention : il ne vous reste que ${next} crédits IA.`, "info");
      }
      return true;
    },
    [user.credits, unlimitedAccess, notify, t.unlimited]
  );

  const grantCredits = useCallback(
    (amount: number, label: string) => {
      setUserState((prev) => {
        const next = prev.credits + amount;
        setTransactions((tprev) => [
          {
            id: crypto.randomUUID(),
            label,
            category: "Recharge",
            amount,
            balanceAfter: next,
            createdAt: new Date().toISOString(),
          },
          ...tprev.slice(0, 99),
        ]);
        return { ...prev, credits: next };
      });
      notify(`+${amount} crédits ajoutés au compte.`, "success");
    },
    [notify]
  );

  const changePlan = useCallback(
    (planId: PlanConfig["id"]) => {
      const target = plans.find((p) => p.id === planId);
      if (!target) return;
      setUserState((prev) => ({ ...prev, planId, credits: Math.max(prev.credits, target.monthlyCredits) }));
      setTransactions((prev) => [
        {
          id: crypto.randomUUID(),
          label: `Passage à l'offre ${target.name}`,
          category: "Abonnement",
          amount: target.monthlyCredits,
          balanceAfter: Math.max(user.credits, target.monthlyCredits),
          createdAt: new Date().toISOString(),
        },
        ...prev.slice(0, 99),
      ]);
      notify(`Offre ${target.name} activée (simulation locale).`, "success");
    },
    [plans, user.credits, notify]
  );

  const updatePlan = useCallback((plan: PlanConfig) => {
    setPlans((prev) => prev.map((p) => (p.id === plan.id ? plan : p)));
    notify(`Tarif « ${plan.name} » mis à jour.`, "success");
  }, [notify]);

  const updateCosts = useCallback((next: CreditCosts) => {
    setCosts(next);
    notify("Barème de crédits enregistré.", "success");
  }, [notify]);

  const saveScript = useCallback((script: ScriptProject) => {
    setScripts((prev) => {
      const exists = prev.some((s) => s.id === script.id);
      return exists ? prev.map((s) => (s.id === script.id ? script : s)) : [script, ...prev];
    });
  }, []);

  const deleteScript = useCallback((id: string) => {
    setScripts((prev) => prev.filter((s) => s.id !== id));
    notify("Script supprimé.", "info");
  }, [notify]);

  const saveVoiceProfile = useCallback((profile: VoiceProfile) => {
    setVoiceProfiles((prev) => [profile, ...prev]);
  }, []);

  const renameVoiceProfile = useCallback((id: string, name: string) => {
    setVoiceProfiles((prev) => prev.map((v) => (v.id === id ? { ...v, name } : v)));
  }, []);

  const deleteVoiceProfile = useCallback((id: string) => {
    setVoiceProfiles((prev) => prev.filter((v) => v.id !== id));
    notify("Profil vocal supprimé.", "info");
  }, [notify]);

  const addAssetWithBlob = useCallback(async (asset: MediaAsset, blob?: Blob) => {
    if (blob) {
      await idbPutBlob(asset.id, blob);
      const url = URL.createObjectURL(blob);
      urlCache.set(asset.id, url);
    }
    setAssets((prev) => [asset, ...prev]);
    return asset;
  }, [urlCache]);

  const deleteAsset = useCallback(
    async (id: string) => {
      setAssets((prev) => prev.filter((a) => a.id !== id));
      const cached = urlCache.get(id);
      if (cached) {
        URL.revokeObjectURL(cached);
        urlCache.delete(id);
      }
      await idbDeleteBlob(id).catch(() => {});
      notify("Fichier supprimé de la bibliothèque.", "info");
    },
    [urlCache, notify]
  );

  const moveAssetToFolder = useCallback((assetId: string, folderId: string | null) => {
    setAssets((prev) => prev.map((a) => (a.id === assetId ? { ...a, folderId } : a)));
  }, []);

  const getAssetUrl = useCallback(
    async (asset: MediaAsset): Promise<string | null> => {
      if (asset.publicUrl) return asset.publicUrl;
      const existing = urlCache.get(asset.id);
      if (existing) return existing;
      const blob = await idbGetBlob(asset.id);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      urlCache.set(asset.id, url);
      return url;
    },
    [urlCache]
  );

  const createFolder = useCallback((name: string) => {
    const folder: LibraryFolder = {
      id: crypto.randomUUID(),
      name: name.trim(),
      createdAt: new Date().toISOString(),
    };
    setFolders((prev) => [...prev, folder]);
    return folder;
  }, []);

  const deleteFolder = useCallback((id: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== id));
    setAssets((prev) => prev.map((a) => (a.folderId === id ? { ...a, folderId: null } : a)));
  }, []);

  const startJob = useCallback((type: AsyncJob["type"], title: string) => {
    const id = crypto.randomUUID();
    setJobs((prev) => [
      { id, type, title, status: "running", progress: 18, createdAt: new Date().toISOString() },
      ...prev.slice(0, 24),
    ]);
    return id;
  }, []);

  const updateJob = useCallback((id: string, patch: Partial<AsyncJob>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }, []);

  const clearCompletedJobs = useCallback(() => {
    setJobs((prev) => prev.filter((j) => j.status === "running"));
  }, []);

  const updateAdminUserRole = useCallback((id: string, role: "admin" | "creator") => {
    setAdminUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
    notify("Rôle utilisateur mis à jour.", "success");
  }, [notify]);

  const sendTextToVoiceover = useCallback((text: string) => {
    setPendingVoiceText(text);
    setRoute("voiceover");
  }, []);

  const clearPendingVoiceText = useCallback(() => setPendingVoiceText(null), []);

  const sendImageToVideo = useCallback((assetId: string) => {
    setPendingVideoAssetId(assetId);
    setRoute("video");
  }, []);

  const clearPendingVideoAssetId = useCallback(() => setPendingVideoAssetId(null), []);

  const sendAssetToEditor = useCallback(
    (asset: MediaAsset) => {
      const trackId = asset.kind === "audio" ? "trk-audio" : "trk-video";
      const dur = asset.kind === "image" ? 5 : Math.max(1, asset.durationSec || 6);
      const clip: TimelineClip = {
        id: crypto.randomUUID(),
        trackId,
        kind: asset.kind === "audio" ? "audio" : asset.kind === "image" ? "image" : "video",
        assetId: asset.id,
        name: asset.name,
        startSec: 0,
        durationSec: dur,
        trimStartSec: 0,
        sourceDurationSec: dur,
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
        transitionIn: "fade",
        transitionOut: "none",
      };
      setPendingEditorClips((prev) => [...prev, clip]);
      setRoute("editor");
      notify(`« ${asset.name} » envoyé au studio de montage.`, "success");
    },
    [notify]
  );

  const consumePendingEditorClips = useCallback(() => {
    const out = pendingEditorClips;
    if (out.length > 0) setPendingEditorClips([]);
    return out;
  }, [pendingEditorClips]);

  return (
    <StudioContext.Provider
      value={{
        route,
        setRoute,
        theme,
        toggleTheme,
        locale,
        setLocale,
        languageInfo,
        t,
        unlimitedAccess,
        redeemAccessCode,
        user,
        setUser,
        signOut,
        plans,
        updatePlan,
        costs,
        updateCosts,
        transactions,
        consumeCredits,
        grantCredits,
        changePlan,
        scripts,
        saveScript,
        deleteScript,
        voiceProfiles,
        saveVoiceProfile,
        renameVoiceProfile,
        deleteVoiceProfile,
        assets,
        addAssetWithBlob,
        deleteAsset,
        moveAssetToFolder,
        getAssetUrl,
        folders,
        createFolder,
        deleteFolder,
        jobs,
        startJob,
        updateJob,
        clearCompletedJobs,
        adminUsers,
        updateAdminUserRole,
        pendingVoiceText,
        sendTextToVoiceover,
        clearPendingVoiceText,
        pendingVideoAssetId,
        sendImageToVideo,
        clearPendingVideoAssetId,
        pendingEditorClips,
        sendAssetToEditor,
        consumePendingEditorClips,
        toasts,
        notify,
        dismissToast,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error("useStudio doit être utilisé dans StudioProvider.");
  return ctx;
}
