export type SupportedLocale =
  | "fr"
  | "en"
  | "es"
  | "pt"
  | "de"
  | "it"
  | "nl"
  | "ru"
  | "ar"
  | "zh"
  | "ja"
  | "ko"
  | "hi"
  | "tr"
  | "pl"
  | "id"
  | "vi"
  | "th"
  | "uk"
  | "sw";

export interface LanguageOption {
  code: SupportedLocale;
  nativeName: string;
  englishName: string;
  bcp47: string;
  dir: "ltr" | "rtl";
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "fr", nativeName: "Français", englishName: "French", bcp47: "fr-FR", dir: "ltr" },
  { code: "en", nativeName: "English", englishName: "English", bcp47: "en-US", dir: "ltr" },
  { code: "es", nativeName: "Español", englishName: "Spanish", bcp47: "es-ES", dir: "ltr" },
  { code: "pt", nativeName: "Português", englishName: "Portuguese", bcp47: "pt-BR", dir: "ltr" },
  { code: "de", nativeName: "Deutsch", englishName: "German", bcp47: "de-DE", dir: "ltr" },
  { code: "it", nativeName: "Italiano", englishName: "Italian", bcp47: "it-IT", dir: "ltr" },
  { code: "nl", nativeName: "Nederlands", englishName: "Dutch", bcp47: "nl-NL", dir: "ltr" },
  { code: "ru", nativeName: "Русский", englishName: "Russian", bcp47: "ru-RU", dir: "ltr" },
  { code: "ar", nativeName: "العربية", englishName: "Arabic", bcp47: "ar-SA", dir: "rtl" },
  { code: "zh", nativeName: "中文", englishName: "Chinese (Simplified)", bcp47: "zh-CN", dir: "ltr" },
  { code: "ja", nativeName: "日本語", englishName: "Japanese", bcp47: "ja-JP", dir: "ltr" },
  { code: "ko", nativeName: "한국어", englishName: "Korean", bcp47: "ko-KR", dir: "ltr" },
  { code: "hi", nativeName: "हिन्दी", englishName: "Hindi", bcp47: "hi-IN", dir: "ltr" },
  { code: "tr", nativeName: "Türkçe", englishName: "Turkish", bcp47: "tr-TR", dir: "ltr" },
  { code: "pl", nativeName: "Polski", englishName: "Polish", bcp47: "pl-PL", dir: "ltr" },
  { code: "id", nativeName: "Bahasa Indonesia", englishName: "Indonesian", bcp47: "id-ID", dir: "ltr" },
  { code: "vi", nativeName: "Tiếng Việt", englishName: "Vietnamese", bcp47: "vi-VN", dir: "ltr" },
  { code: "th", nativeName: "ไทย", englishName: "Thai", bcp47: "th-TH", dir: "ltr" },
  { code: "uk", nativeName: "Українська", englishName: "Ukrainian", bcp47: "uk-UA", dir: "ltr" },
  { code: "sw", nativeName: "Kiswahili", englishName: "Swahili", bcp47: "sw-KE", dir: "ltr" },
];

export function getLanguageOption(code: SupportedLocale): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
}

export interface Translations {
  // Groups & Nav
  groupSpace: string;
  groupStudios: string;
  groupManage: string;
  navDashboard: string;
  navScripts: string;
  navVoiceover: string;
  navVoiceclone: string;
  navImages: string;
  navVideo: string;
  navEditor: string;
  navLibrary: string;
  navBilling: string;
  navAdmin: string;
  breadcrumbRoot: string;
  // Common
  credits: string;
  unlimited: string;
  freeAccessActive: string;
  signInAccount: string;
  signOut: string;
  themeLight: string;
  themeDark: string;
  promoLabel: string;
  promoPlaceholder: string;
  promoButton: string;
  promoSuccess: string;
  promoInvalid: string;
  promoActiveDesc: string;
  openEditor: string;
  newScript: string;
  save: string;
  delete: string;
  download: string;
  sendToEditor: string;
  // Dashboard
  heroTitle: string;
  heroSubtitle: string;
  kpiCredits: string;
  kpiScripts: string;
  kpiFiles: string;
  kpiStorage: string;
  studiosHeading: string;
  studiosSub: string;
  recentMedia: string;
  seeAllLibrary: string;
  taskQueue: string;
  noTasks: string;
  // Studio Titles
  scriptsTitle: string;
  scriptsSub: string;
  voiceoverTitle: string;
  voiceoverSub: string;
  voicecloneTitle: string;
  voicecloneSub: string;
  imagesTitle: string;
  imagesSub: string;
  videoTitle: string;
  videoSub: string;
  libraryTitle: string;
  librarySub: string;
  billingTitle: string;
  billingSub: string;
  adminTitle: string;
  adminSub: string;
  // Billing
  balanceLabel: string;
  planCurrent: string;
  planFreeUnlocked: string;
  planSelect: string;
  topupHeading: string;
  historyHeading: string;
  costLabel: string;
  freeWithCode: string;
  languageLabel: string;
  outputLangLabel: string;
  // Studio key action labels
  generateScript: string;
  generating: string;
  sendToVoiceover: string;
  generateVoice: string;
  generateImage: string;
  createVideo: string;
  exportVideo: string;
}

const FR: Translations = {
  groupSpace: "Espace",
  groupStudios: "Studios IA",
  groupManage: "Gestion",
  navDashboard: "Tableau de bord",
  navScripts: "Scripts YouTube",
  navVoiceover: "Voix off IA",
  navVoiceclone: "Clonage vocal",
  navImages: "Images IA",
  navVideo: "Image-to-Video",
  navEditor: "Montage vidéo",
  navLibrary: "Bibliothèque",
  navBilling: "Abonnements",
  navAdmin: "Administration",
  breadcrumbRoot: "Atelier",
  credits: "Crédits",
  unlimited: "Illimité",
  freeAccessActive: "Accès gratuit complet",
  signInAccount: "Connexion / Compte",
  signOut: "Déconnexion",
  themeLight: "Activer le mode clair",
  themeDark: "Activer le mode sombre",
  promoLabel: "Code d'accès gratuit",
  promoPlaceholder: "Entrez le code promo",
  promoButton: "Activer",
  promoSuccess: "Code accepté ! Toutes les fonctionnalités et tous les outils sont désormais gratuits et illimités.",
  promoInvalid: "Code d'accès invalide. Vérifiez la saisie.",
  promoActiveDesc: "Tous les studios, l'export 4K et les générations de la plateforme sont débloqués sans limite de crédits.",
  openEditor: "Ouvrir le montage vidéo",
  newScript: "Nouveau script YouTube",
  save: "Sauvegarder",
  delete: "Supprimer",
  download: "Télécharger",
  sendToEditor: "Ajouter au montage",
  heroTitle: "De l'idée brute à la vidéo exportée, dans un seul studio.",
  heroSubtitle: "Rédigez vos scripts YouTube, produisez des narrations naturelles, générez vos visuels et finalisez votre montage multipiste dans votre langue.",
  kpiCredits: "Crédits restants",
  kpiScripts: "Scripts sauvegardés",
  kpiFiles: "Fichiers multimédias",
  kpiStorage: "Espace utilisé",
  studiosHeading: "Studios de création",
  studiosSub: "Chaque module est connecté à son service dédié et partage la même bibliothèque multimédia.",
  recentMedia: "Médias récents",
  seeAllLibrary: "Voir toute la bibliothèque",
  taskQueue: "File des tâches",
  noTasks: "Aucune tâche récente. Lancez une génération pour suivre son exécution ici.",
  scriptsTitle: "Studio de scripts YouTube",
  scriptsSub: "Générez des scripts structurés avec hooks, indications B-roll, titres, mots-clés et SEO dans la langue choisie.",
  voiceoverTitle: "Studio professionnel de voix off IA",
  voiceoverSub: "Transformez vos scripts en narrations naturelles en solo ou en dialogue multi-locuteurs (WAV 24 kHz).",
  voicecloneTitle: "Studio de clonage et design vocal",
  voicecloneSub: "Analysez vos caractéristiques vocales pour enregistrer des profils prosodiques réutilisables.",
  imagesTitle: "Studio de génération d'images IA",
  imagesSub: "Créez des visuels photoréalistes ou cinématographiques, ou transformez une image de référence existante.",
  videoTitle: "Studio Image-to-Video & Text-to-Video",
  videoSub: "Animez instantanément vos images avec des mouvements de caméra fluides ou utilisez Gemini Omni Flash.",
  libraryTitle: "Bibliothèque multimédia",
  librarySub: "Retrouvez, organisez et téléchargez tous vos scripts, voix off, images et exports vidéo.",
  billingTitle: "Compte, abonnements et crédits",
  billingSub: "Activez votre code d'accès gratuit ou gérez votre formule et votre historique.",
  adminTitle: "Console d'administration",
  adminSub: "Supervisez les utilisateurs, les offres tarifaires, le barème des crédits et les fournisseurs IA.",
  balanceLabel: "Solde actuel",
  planCurrent: "Offre actuelle",
  planFreeUnlocked: "Inclus gratuitement",
  planSelect: "Choisir cette offre",
  topupHeading: "Recharges ponctuelles",
  historyHeading: "Historique de consommation",
  costLabel: "Coût",
  freeWithCode: "Gratuit (accès illimité actif)",
  languageLabel: "Langue",
  outputLangLabel: "Langue de sortie",
  generateScript: "Générer le script complet",
  generating: "Génération en cours...",
  sendToVoiceover: "Envoyer vers Voix Off",
  generateVoice: "Générer la voix off",
  generateImage: "Générer l'image",
  createVideo: "Créer la vidéo animée",
  exportVideo: "Exporter la vidéo",
};

const EN: Translations = {
  groupSpace: "Workspace",
  groupStudios: "AI Studios",
  groupManage: "Manage",
  navDashboard: "Dashboard",
  navScripts: "YouTube Scripts",
  navVoiceover: "AI Voiceover",
  navVoiceclone: "Voice Cloning",
  navImages: "AI Images",
  navVideo: "Image-to-Video",
  navEditor: "Video Editor",
  navLibrary: "Library",
  navBilling: "Billing",
  navAdmin: "Admin",
  breadcrumbRoot: "Studio",
  credits: "Credits",
  unlimited: "Unlimited",
  freeAccessActive: "Full Free Access",
  signInAccount: "Sign In / Account",
  signOut: "Sign out",
  themeLight: "Switch to light mode",
  themeDark: "Switch to dark mode",
  promoLabel: "Free access code",
  promoPlaceholder: "Enter promo code",
  promoButton: "Activate",
  promoSuccess: "Code accepted! All features and tools are now completely free and unlimited.",
  promoInvalid: "Invalid access code. Please check your entry.",
  promoActiveDesc: "All studios, 4K export, and platform generations are unlocked with zero credit limits.",
  openEditor: "Open Video Editor",
  newScript: "New YouTube Script",
  save: "Save",
  delete: "Delete",
  download: "Download",
  sendToEditor: "Add to timeline",
  heroTitle: "From raw idea to exported video, in one studio.",
  heroSubtitle: "Write YouTube scripts, produce natural voiceovers, generate visuals, and finish multitrack edits in any language.",
  kpiCredits: "Credits remaining",
  kpiScripts: "Saved scripts",
  kpiFiles: "Media files",
  kpiStorage: "Storage used",
  studiosHeading: "Creation studios",
  studiosSub: "Every tool connects to its dedicated backend service and shares one media library.",
  recentMedia: "Recent media",
  seeAllLibrary: "View full library",
  taskQueue: "Task queue",
  noTasks: "No recent tasks. Start a generation to track progress here.",
  scriptsTitle: "YouTube Script Studio",
  scriptsSub: "Generate structured scripts with hooks, B-roll cues, titles, keywords, and SEO in any language.",
  voiceoverTitle: "AI Voiceover Studio",
  voiceoverSub: "Turn text into natural single-speaker or multi-speaker voiceovers (24 kHz WAV).",
  voicecloneTitle: "Voice Cloning & Design Studio",
  voicecloneSub: "Analyze vocal traits with explicit consent to create reusable prosodic voice profiles.",
  imagesTitle: "AI Image Generation Studio",
  imagesSub: "Create photorealistic or cinematic images, or transform existing reference visuals.",
  videoTitle: "Image-to-Video & Text-to-Video Studio",
  videoSub: "Animate images with smooth local camera motion or Gemini Omni Flash.",
  libraryTitle: "Media Library",
  librarySub: "Browse, organize, preview, and download all scripts, audio, images, and video exports.",
  billingTitle: "Account, Plans & Credits",
  billingSub: "Redeem a free access code or manage your plan and usage ledger.",
  adminTitle: "Admin Console",
  adminSub: "Manage users, pricing plans, credit rates, and modular AI providers.",
  balanceLabel: "Current balance",
  planCurrent: "Current plan",
  planFreeUnlocked: "Included free",
  planSelect: "Choose this plan",
  topupHeading: "One-time top-ups",
  historyHeading: "Usage history",
  costLabel: "Cost",
  freeWithCode: "Free (unlimited access active)",
  languageLabel: "Language",
  outputLangLabel: "Output language",
  generateScript: "Generate full script",
  generating: "Generating...",
  sendToVoiceover: "Send to Voiceover",
  generateVoice: "Generate voiceover",
  generateImage: "Generate image",
  createVideo: "Create animated video",
  exportVideo: "Export video",
};

const PARTIAL_TRANSLATIONS: Partial<Record<SupportedLocale, Partial<Translations>>> = {
  es: {
    groupSpace: "Espacio", groupStudios: "Estudios IA", groupManage: "Gestión",
    navDashboard: "Panel principal", navScripts: "Guiones YouTube", navVoiceover: "Voz en off IA",
    navVoiceclone: "Clonación vocal", navImages: "Imágenes IA", navVideo: "Imagen a Vídeo",
    navEditor: "Editor de vídeo", navLibrary: "Biblioteca", navBilling: "Suscripciones", navAdmin: "Administración",
    credits: "Créditos", unlimited: "Ilimitado", freeAccessActive: "Acceso gratuito completo",
    signInAccount: "Entrar / Cuenta", promoLabel: "Código de acceso gratuito", promoPlaceholder: "Introduce el código",
    promoButton: "Activar", promoSuccess: "¡Código aceptado! Todas las funciones son gratuitas e ilimitadas.",
    openEditor: "Abrir editor de vídeo", newScript: "Nuevo guion", heroTitle: "De la idea al vídeo exportado en un solo estudio.",
    scriptsTitle: "Estudio de guiones YouTube", voiceoverTitle: "Estudio de voz en off IA",
    voicecloneTitle: "Clonación y diseño vocal", imagesTitle: "Estudio de imágenes IA",
    videoTitle: "Estudio Imagen a Vídeo", libraryTitle: "Biblioteca multimedia",
    billingTitle: "Cuenta, planes y créditos", adminTitle: "Consola de administración",
    generateScript: "Generar guion", generateVoice: "Generar voz en off", generateImage: "Generar imagen",
    exportVideo: "Exportar vídeo", freeWithCode: "Gratis (ilimitado)", languageLabel: "Idioma",
  },
  pt: {
    groupSpace: "Espaço", groupStudios: "Estúdios IA", groupManage: "Gestão",
    navDashboard: "Painel", navScripts: "Roteiros YouTube", navVoiceover: "Locução IA",
    navVoiceclone: "Clonagem vocal", navImages: "Imagens IA", navVideo: "Imagem para Vídeo",
    navEditor: "Editor de vídeo", navLibrary: "Biblioteca", navBilling: "Assinaturas", navAdmin: "Administração",
    credits: "Créditos", unlimited: "Ilimitado", freeAccessActive: "Acesso gratuito completo",
    signInAccount: "Entrar / Conta", promoLabel: "Código de acesso gratuito", promoPlaceholder: "Digite o código",
    promoButton: "Ativar", promoSuccess: "Código aceito! Todos os recursos agora são gratuitos e ilimitados.",
    openEditor: "Abrir editor de vídeo", newScript: "Novo roteiro", heroTitle: "Da ideia ao vídeo exportado em um só estúdio.",
    scriptsTitle: "Estúdio de roteiros YouTube", voiceoverTitle: "Estúdio de locução IA",
    imagesTitle: "Estúdio de imagens IA", videoTitle: "Estúdio Imagem para Vídeo",
    libraryTitle: "Biblioteca de mídia", billingTitle: "Conta, planos e créditos", adminTitle: "Administração",
    exportVideo: "Exportar vídeo", freeWithCode: "Grátis (ilimitado)", languageLabel: "Idioma",
  },
  de: {
    groupSpace: "Bereich", groupStudios: "KI-Studios", groupManage: "Verwaltung",
    navDashboard: "Übersicht", navScripts: "YouTube-Skripte", navVoiceover: "KI-Voiceover",
    navVoiceclone: "Stimmklonen", navImages: "KI-Bilder", navVideo: "Bild zu Video",
    navEditor: "Videoschnitt", navLibrary: "Mediathek", navBilling: "Abos & Credits", navAdmin: "Admin",
    credits: "Credits", unlimited: "Unbegrenzt", freeAccessActive: "Voller kostenloser Zugang",
    signInAccount: "Anmelden / Konto", promoLabel: "Kostenloser Zugangscode", promoPlaceholder: "Code eingeben",
    promoButton: "Aktivieren", promoSuccess: "Code akzeptiert! Alle Funktionen sind jetzt kostenlos und unbegrenzt.",
    openEditor: "Videoschnitt öffnen", newScript: "Neues Skript", heroTitle: "Von der Idee zum fertigen Video in einem Studio.",
    scriptsTitle: "YouTube-Skript-Studio", voiceoverTitle: "KI-Voiceover-Studio",
    imagesTitle: "KI-Bildstudio", videoTitle: "Bild-zu-Video-Studio",
    libraryTitle: "Mediathek", billingTitle: "Konto, Tarife & Credits", adminTitle: "Verwaltung",
    exportVideo: "Video exportieren", freeWithCode: "Kostenlos (unbegrenzt)", languageLabel: "Sprache",
  },
  it: {
    groupSpace: "Spazio", groupStudios: "Studio IA", groupManage: "Gestione",
    navDashboard: "Dashboard", navScripts: "Script YouTube", navVoiceover: "Voiceover IA",
    navVoiceclone: "Clonazione vocale", navImages: "Immagini IA", navVideo: "Immagine in Video",
    navEditor: "Montaggio video", navLibrary: "Libreria", navBilling: "Abbonamenti", navAdmin: "Admin",
    credits: "Crediti", unlimited: "Illimitato", freeAccessActive: "Accesso gratuito completo",
    promoLabel: "Codice di accesso gratuito", promoButton: "Attiva", promoPlaceholder: "Inserisci codice",
    openEditor: "Apri editor video", newScript: "Nuovo script", exportVideo: "Esporta video",
    freeWithCode: "Gratuito (illimitato)", languageLabel: "Lingua",
  },
  ar: {
    groupSpace: "مساحة العمل", groupStudios: "استوديوهات الذكاء الاصطناعي", groupManage: "الإدارة",
    navDashboard: "لوحة التحكم", navScripts: "نصوص يوتيوب", navVoiceover: "التعليق الصوتي",
    navVoiceclone: "استنساخ الصوت", navImages: "توليد الصور", navVideo: "تحويل الصورة لفيديو",
    navEditor: "مونتاج الفيديو", navLibrary: "المكتبة", navBilling: "الاشتراكات", navAdmin: "الإدارة",
    credits: "الرصيد", unlimited: "غير محدود", freeAccessActive: "وصول مجاني كامل",
    signInAccount: "تسجيل الدخول", promoLabel: "رمز الوصول المجاني", promoPlaceholder: "أدخل الرمز",
    promoButton: "تفعيل", promoSuccess: "تم قبول الرمز! جميع الأدوات أصبحت مجانية وغير محدودة.",
    openEditor: "فتح محرر الفيديو", newScript: "نص جديد", heroTitle: "من الفكرة إلى الفيديو الجاهز في استوديو واحد.",
    scriptsTitle: "استوديو نصوص يوتيوب", voiceoverTitle: "استوديو التعليق الصوتي بالذكاء الاصطناعي",
    imagesTitle: "استوديو توليد الصور", videoTitle: "استوديو تحويل الصورة إلى فيديو",
    libraryTitle: "مكتبة الوسائط", billingTitle: "الحساب والباقات والرصيد", adminTitle: "لوحة الإدارة",
    exportVideo: "تصدير الفيديو", freeWithCode: "مجاني (غير محدود)", languageLabel: "اللغة",
  },
  zh: {
    groupSpace: "工作区", groupStudios: "AI 工作室", groupManage: "管理",
    navDashboard: "控制台", navScripts: "YouTube 脚本", navVoiceover: "AI 配音",
    navVoiceclone: "声音克隆", navImages: "AI 图像", navVideo: "图生视频",
    navEditor: "视频剪辑", navLibrary: "素材库", navBilling: "订阅与额度", navAdmin: "管理后台",
    credits: "额度", unlimited: "无限制", freeAccessActive: "全部功能免费解锁",
    promoLabel: "免费激活码", promoPlaceholder: "输入激活码", promoButton: "激活",
    openEditor: "打开视频编辑器", newScript: "新建脚本", heroTitle: "一站式从创意到高清视频导出。",
    exportVideo: "导出视频", freeWithCode: "免费（无限制）", languageLabel: "语言",
  },
  ja: {
    groupSpace: "ワークスペース", groupStudios: "AI スタジオ", groupManage: "管理",
    navDashboard: "ダッシュボード", navScripts: "YouTube台本", navVoiceover: "AI音声",
    navVoiceclone: "ボイスクローン", navImages: "AI画像", navVideo: "画像から動画",
    navEditor: "動画編集", navLibrary: "ライブラリ", navBilling: "プラン・クレジット", navAdmin: "管理画面",
    credits: "クレジット", unlimited: "無制限", freeAccessActive: "全機能無料アクセス",
    promoLabel: "無料アクセスコード", promoPlaceholder: "コードを入力", promoButton: "有効化",
    openEditor: "動画エディタを開く", exportVideo: "動画を書き出す", freeWithCode: "無料（無制限）", languageLabel: "言語",
  },
  ko: {
    groupSpace: "워크스페이스", groupStudios: "AI 스튜디오", groupManage: "관리",
    navDashboard: "대시보드", navScripts: "YouTube 스크립트", navVoiceover: "AI 더빙",
    navVoiceclone: "보이스 클로닝", navImages: "AI 이미지", navVideo: "이미지-비디오",
    navEditor: "비디오 편집기", navLibrary: "라이브러리", navBilling: "요금제", navAdmin: "관리자",
    credits: "크레딧", unlimited: "무제한", freeAccessActive: "전체 무료 이용 가능",
    promoLabel: "무료 액세스 코드", promoPlaceholder: "코드 입력", promoButton: "활성화",
    openEditor: "편집기 열기", exportVideo: "비디오 내보내기", freeWithCode: "무료 (무제한)", languageLabel: "언어",
  },
  ru: {
    groupSpace: "Пространство", groupStudios: "ИИ-студии", groupManage: "Управление",
    navDashboard: "Главная", navScripts: "Сценарии YouTube", navVoiceover: "ИИ-озвучка",
    navVoiceclone: "Клонирование голоса", navImages: "ИИ-изображения", navVideo: "Фото в видео",
    navEditor: "Видеоредактор", navLibrary: "Библиотека", navBilling: "Подписки", navAdmin: "Админ",
    credits: "Кредиты", unlimited: "Безлимит", freeAccessActive: "Полный бесплатный доступ",
    promoLabel: "Код бесплатного доступа", promoPlaceholder: "Введите код", promoButton: "Активировать",
    openEditor: "Открыть редактор", exportVideo: "Экспорт видео", freeWithCode: "Бесплатно (безлимит)", languageLabel: "Язык",
  },
  hi: {
    groupSpace: "कार्यक्षेत्र", groupStudios: "AI स्टूडियो", groupManage: "प्रबंधन",
    navDashboard: "डैशबोर्ड", navScripts: "YouTube स्क्रिप्ट", navVoiceover: "AI वॉइसओवर",
    navVoiceclone: "वॉइस क्लोनिंग", navImages: "AI छवियां", navVideo: "इमेज से वीडियो",
    navEditor: "वीडियो संपादक", navLibrary: "लाइब्रेरी", navBilling: "सदस्यता", navAdmin: "एडमिन",
    credits: "क्रेडिट", unlimited: "असीमित", freeAccessActive: "पूर्ण निःशुल्क एक्सेस",
    promoLabel: "निःशुल्क एक्सेस कोड", promoPlaceholder: "कोड दर्ज करें", promoButton: "सक्रिय करें",
    openEditor: "वीडियो संपादक खोलें", exportVideo: "वीडियो निर्यात करें", freeWithCode: "निःशुल्क (असीमित)", languageLabel: "भाषा",
  },
  tr: {
    groupSpace: "Alan", groupStudios: "Yapay Zeka Stüdyoları", groupManage: "Yönetim",
    navDashboard: "Panel", navScripts: "YouTube Senaryoları", navVoiceover: "Seslendirme",
    navVoiceclone: "Ses Klonlama", navImages: "AI Görseller", navVideo: "Görselden Videoya",
    navEditor: "Video Düzenleyici", navLibrary: "Kütüphane", navBilling: "Abonelikler", navAdmin: "Yönetim",
    credits: "Kredi", unlimited: "Sınırsız", freeAccessActive: "Tam Ücretsiz Erişim",
    promoLabel: "Ücretsiz erişim kodu", promoPlaceholder: "Kodu girin", promoButton: "Etkinleştir",
    openEditor: "Editörü aç", exportVideo: "Videoyu dışa aktar", freeWithCode: "Ücretsiz (sınırsız)", languageLabel: "Dil",
  },
  nl: {
    navDashboard: "Dashboard", navScripts: "YouTube-scripts", navVoiceover: "AI-voice-over",
    navEditor: "Video-editor", navLibrary: "Bibliotheek", navBilling: "Abonnementen",
    credits: "Credits", unlimited: "Onbeperkt", freeAccessActive: "Volledig gratis toegang",
    promoLabel: "Gratis toegangscode", promoButton: "Activeren", languageLabel: "Taal",
  },
  pl: {
    navDashboard: "Panel", navScripts: "Scenariusze YouTube", navVoiceover: "Lektor AI",
    navEditor: "Edytor wideo", navLibrary: "Biblioteka", navBilling: "Subskrypcje",
    credits: "Kredyty", unlimited: "Bez limitu", freeAccessActive: "Pełny darmowy dostęp",
    promoLabel: "Kod darmowego dostępu", promoButton: "Aktywuj", languageLabel: "Język",
  },
  id: {
    navDashboard: "Dasbor", navScripts: "Skrip YouTube", navVoiceover: "Sulih Suara AI",
    navEditor: "Editor Video", navLibrary: "Pustaka", navBilling: "Langganan",
    credits: "Kredit", unlimited: "Tak Terbatas", freeAccessActive: "Akses Gratis Penuh",
    promoLabel: "Kode akses gratis", promoButton: "Aktifkan", languageLabel: "Bahasa",
  },
  vi: {
    navDashboard: "Bảng điều khiển", navScripts: "Kịch bản YouTube", navVoiceover: "Lồng tiếng AI",
    navEditor: "Trình dựng video", navLibrary: "Thư viện", navBilling: "Gói cước",
    credits: "Tín dụng", unlimited: "Không giới hạn", freeAccessActive: "Miễn phí toàn bộ",
    promoLabel: "Mã truy cập miễn phí", promoButton: "Kích hoạt", languageLabel: "Ngôn ngữ",
  },
  th: {
    navDashboard: "แดชบอร์ด", navScripts: "สคริปต์ YouTube", navVoiceover: "เสียงพากย์ AI",
    navEditor: "ตัดต่อวิดีโอ", navLibrary: "คลังสื่อ", navBilling: "แพ็กเกจ",
    credits: "เครดิต", unlimited: "ไม่จำกัด", freeAccessActive: "ใช้งานฟรีทั้งหมด",
    promoLabel: "รหัสใช้งานฟรี", promoButton: "เปิดใช้งาน", languageLabel: "ภาษา",
  },
  uk: {
    navDashboard: "Панель", navScripts: "Сценарії YouTube", navVoiceover: "ШІ-озвучка",
    navEditor: "Відеоредактор", navLibrary: "Бібліотека", navBilling: "Підписки",
    credits: "Кредити", unlimited: "Безліміт", freeAccessActive: "Повний безкоштовний доступ",
    promoLabel: "Код безкоштовного доступу", promoButton: "Активувати", languageLabel: "Мова",
  },
  sw: {
    navDashboard: "Dashibodi", navScripts: "Skripti za YouTube", navVoiceover: "Sauti ya AI",
    navEditor: "Kihariri Video", navLibrary: "Maktaba", navBilling: "Usajili",
    credits: "Mikopo", unlimited: "Bila kikomo", freeAccessActive: "Ufikiaji kamili wa bure",
    promoLabel: "Msimbo wa ufikiaji wa bure", promoButton: "Washa", languageLabel: "Lugha",
  },
};

export function getTranslations(locale: SupportedLocale): Translations {
  if (locale === "fr") return FR;
  if (locale === "en") return EN;
  return { ...EN, ...(PARTIAL_TRANSLATIONS[locale] || {}) };
}
