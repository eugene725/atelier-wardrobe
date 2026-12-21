import { renderGarmentDataUrl, SAMPLE_DROP_PRESETS, renderSampleDropImage } from './garment-art.js';
import { CATEGORIES, SEASONS, COLOR_FAMILIES, STYLES, OCCASIONS, STARTER_ITEMS, STARTER_OUTFITS } from './starter-data.js';
import { analyzeImagePixels, buildCutoutDataUrl, recognizeImageFile, recognizeImageItems, prepareHdPhotoDataUrl, matchNamedColor } from './vision-engine.js';
import { scoreOutfit, generateSmartOutfits, planCapsulePacking, auditWardrobe, simulatePurchase, askStylist, generateOutfitLookImage, buildCopyableLookPrompt, resolveEffectiveImageConfig, DEFAULT_AI_CONFIG, DEFAULT_IMAGE_API_CONFIG, IMAGE_RESOLUTION_PRESETS, GEMINI_MODEL_PRESETS, LEGACY_GEMINI_MODELS, LOOK_STYLE_PRESETS, LOOK_SCENE_PRESETS, LOOK_FRAMING_PRESETS, DEFAULT_LOOK_OPTIONS, listGeminiModels, testAiConnection } from './ai-engine.js';
import { loadWardrobeState, saveWardrobeState, triggerBackupDownload, parseBackupFile, getCachedImage, setCachedImage } from './storage.js';
import { renderQrToCanvas } from './qrcode.js';
import { DEFAULT_SYNC_CONFIG, PUBLIC_APP_URL, buildPairingUrl, consumePairingHash, testGitHubConnection, fetchPrivateImageAsDataUrl, syncWithGitHub } from './github-sync.js';
import { parseNotionCsvAndTsv, parseNotionZipFile } from './notion-importer.js';
import {
  batchDeleteItems,
  batchDeleteOutfits,
  batchUpdateItemsMetadata,
  batchUpdateOutfitsMetadata,
  findDuplicateItemCandidates,
  findBestDuplicateItem,
  inferOutfitClimate,
  resolveUploadDraftsCommit,
  toggleOutfitItemLink,
  swapOutfitItem,
  duplicateOutfitRecord,
} from './batch-ops.js';

const STARTER_ITEM_ID_SET = new Set(STARTER_ITEMS.map(i => i.id));
const STARTER_OUTFIT_ID_SET = new Set(STARTER_OUTFITS.map(o => o.id));

function buildStarterTombstones(ts = new Date().toISOString()) {
  const map = {};
  for (const id of STARTER_ITEM_ID_SET) map[id] = ts;
  for (const id of STARTER_OUTFIT_ID_SET) map[id] = ts;
  return map;
}

function uiEsc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function isDarkThemeActive() {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  if (root.classList.contains('light')) return false;
  if (root.classList.contains('dark')) return true;
  try {
    const bg = getComputedStyle(document.body).backgroundColor;
    const m = bg.match(/\d+/g);
    if (m && m.length >= 3) {
      const lum = (0.299 * +m[0] + 0.587 * +m[1] + 0.114 * +m[2]);
      return lum < 128;
    }
  } catch {
    // ignore
  }
  return false;
}

function applyThemeMode(mode) {
  appState.themeMode = mode;
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    if (mode === 'light') root.classList.add('light');
    else if (mode === 'dark') root.classList.add('dark');
  }
  try {
    localStorage.setItem('atelier_theme_mode', mode);
  } catch {
    // ignore
  }
}

function getItemVisualSrc(item) {
  if (item.imageDataUrl) {
    if (item.useCutout && item.cutoutDataUrl) return item.cutoutDataUrl;
    return item.imageDataUrl;
  }
  if (item.artSpec) {
    return renderGarmentDataUrl(item.artSpec, isDarkThemeActive());
  }
  return renderGarmentDataUrl({
    shape: item.category === '外套' ? 'blazer' : (item.category === '下装' ? 'trousers' : (item.category === '连衣裙' ? 'dress' : (item.category === '鞋履' ? 'loafer' : (item.category === '包袋' ? 'tote' : 'shirt')))),
    color: item.color?.hex || '#C7B49B',
    pattern: item.pattern || '纯色',
  }, isDarkThemeActive());
}

const ICONS = {
  sparkles: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>`,
  hanger: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6a2 2 0 1 0-2-2c0 1.1.9 2 2 2v2l8.5 5.2a1.8 1.8 0 0 1-.9 3.3H4.4a1.8 1.8 0 0 1-.9-3.3L12 8"/></svg>`,
  layers: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>`,
  grid: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  upload: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  settings: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  close: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  search: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  plus: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  check: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  link: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  trash: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  filter: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`,
  send: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  cloud: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
  sun: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  moon: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  camera: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  qr: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></svg>`,
  sync: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
  image: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`,
};

function detectViewportBucket() {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth || 1200;
  if (w < 600) return 'folded';
  if (w < 1100) return 'unfolded';
  return 'desktop';
}

const GRID_ZOOM_LIMITS = {
  items: {
    folded: { min: 1, max: 4, def: 2 },
    unfolded: { min: 2, max: 6, def: 3 },
    desktop: { min: 2, max: 7, def: 4 },
  },
  outfits: {
    folded: { min: 1, max: 3, def: 1 },
    unfolded: { min: 1, max: 4, def: 2 },
    desktop: { min: 2, max: 5, def: 3 },
  },
};

function loadSavedGridZoom() {
  const defaults = {
    items: { folded: 2, unfolded: 3, desktop: 4 },
    outfits: { folded: 1, unfolded: 2, desktop: 3 },
  };
  try {
    const raw = localStorage.getItem('atelier_grid_zoom_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      for (const target of ['items', 'outfits']) {
        for (const bucket of ['folded', 'unfolded', 'desktop']) {
          const v = Number(parsed?.[target]?.[bucket]);
          const lim = GRID_ZOOM_LIMITS[target][bucket];
          if (Number.isFinite(v)) {
            defaults[target][bucket] = Math.max(lim.min, Math.min(lim.max, Math.round(v)));
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return defaults;
}

function getGridColumns(target) {
  const bucket = appState.viewportBucket || detectViewportBucket();
  const lim = GRID_ZOOM_LIMITS[target]?.[bucket] || { min: 1, max: 4, def: 2 };
  const val = Number(appState.gridZoom?.[target]?.[bucket]);
  return Number.isFinite(val) ? Math.max(lim.min, Math.min(lim.max, val)) : lim.def;
}

function isCompactGridDensity(target, cols) {
  const bucket = appState.viewportBucket || detectViewportBucket();
  if (target === 'items') {
    if (bucket === 'folded') return cols >= 3;
    if (bucket === 'unfolded') return cols >= 5;
    return cols >= 6;
  }
  if (bucket === 'folded') return cols >= 2;
  if (bucket === 'unfolded') return cols >= 4;
  return cols >= 5;
}

function setGridColumns(target, nextCols, silent = false) {
  const bucket = appState.viewportBucket || detectViewportBucket();
  const lim = GRID_ZOOM_LIMITS[target]?.[bucket];
  if (!lim) return false;
  const clamped = Math.max(lim.min, Math.min(lim.max, Math.round(nextCols)));
  const prev = getGridColumns(target);
  if (clamped === prev) return false;
  appState.gridZoom[target][bucket] = clamped;
  try {
    localStorage.setItem('atelier_grid_zoom_v1', JSON.stringify(appState.gridZoom));
  } catch {
    // ignore
  }
  if (!silent) {
    const label = target === 'items' ? '单品库' : '搭配库';
    showToast(`${label}已缩放为 ${clamped} 列视图`);
  }
  return true;
}

function renderZoomStepper(target) {
  const bucket = appState.viewportBucket || detectViewportBucket();
  const lim = GRID_ZOOM_LIMITS[target]?.[bucket] || { min: 1, max: 4, def: 2 };
  const cols = getGridColumns(target);
  const canLarger = cols > lim.min; // '+' makes cards larger (fewer cols)
  const canSmaller = cols < lim.max; // '-' makes cards smaller (more cols)
  return `
    <div class="zoom-stepper" title="调整卡片缩放大小（折叠屏 / 手机支持双指捏合缩放）">
      <button type="button" class="zoom-stepper-btn" data-action="grid-zoom" data-target="${target}" data-dir="out" ${canSmaller ? '' : 'disabled'} aria-label="缩小卡片（增加列数）">−</button>
      <span class="px-1.5 text-[11px] font-medium text-[var(--muted-foreground)] tabular-nums select-none">${cols}列</span>
      <button type="button" class="zoom-stepper-btn" data-action="grid-zoom" data-target="${target}" data-dir="in" ${canLarger ? '' : 'disabled'} aria-label="放大卡片（减少列数）">+</button>
    </div>
  `;
}

const appState = {
  items: [],
  outfits: [],
  deletedIds: {},
  starterPurgedV1: false,
  updatedAt: '',
  themeMode: 'auto',
  viewportBucket: detectViewportBucket(),
  gridZoom: loadSavedGridZoom(),
  apiConfig: { ...DEFAULT_AI_CONFIG },
  imageApiConfig: { ...DEFAULT_IMAGE_API_CONFIG },
  syncConfig: { ...DEFAULT_SYNC_CONFIG },
  syncState: { status: 'idle', message: '仅本地', detail: '' },
  activeTab: 'items', // items | outfits | studio | ai
  mobileFiltersOpen: false,
  selection: {
    mode: null, // null | 'items' | 'outfits'
    ids: [],
    confirmDelete: false,
    editPanel: null, // null | 'season' | 'category'
    draftSeasons: ['春', '秋'],
  },

  itemFilters: {
    category: '全部',
    season: '四季',
    groupBy: 'none', // none | category | season | color
    sortBy: 'recent', // recent | wearCount | cpw | linked
    search: '',
  },

  outfitFilters: {
    season: '四季',
    occasion: '全部场合',
    style: '全部风格',
    groupBy: 'none', // none | season | occasion | style
    search: '',
  },

  studio: {
    editingOutfitId: null,
    itemIds: [],
    temperature: 18,
    occasion: '日常通勤',
    name: '',
    style: '极简通勤',
    seasons: ['春', '秋'],
    notes: '',
    imageDataUrl: '',
    aiGeneratedLook: false,
    lookBusy: false,
    lookOpts: { ...DEFAULT_LOOK_OPTIONS },
    autoGenerateOnSave: false,
    pickerCategory: '全部',
    pickerSeason: '四季',
  },

  ai: {
    subTab: 'recommend', // recommend | chat | packing | audit | purchase
    recOpts: {
      temperature: 15,
      weather: '晴朗',
      occasion: '日常通勤',
      style: '',
      mustIncludeItemId: '',
      prioritizeUnderworn: false,
    },
    lookOpts: { ...DEFAULT_LOOK_OPTIONS },
    recResults: [],
    batchLookBusy: false,
    batchLookDone: 0,
    batchLookTotal: 0,
    generatingRecIdx: {},
    chatHistory: [
      {
        role: 'assistant',
        text: '你好，我是**素衣顾问**。我已读取你衣橱中的全部单品档案与关联图谱。直接告诉我今天的温度、场合，或者想拯救哪件闲置单品，我马上从你的真实衣橱里出方案。',
        outfits: [],
      },
    ],
    chatInput: '',
    chatBusy: false,
    packingOpts: { days: 5, tempMin: 12, tempMax: 22, occasion: '差旅出行' },
    packingResult: null,
    packingChecked: {},
    purchaseCandidate: {
      name: '藏青双排扣羊毛大衣',
      category: '外套',
      subCategory: '羊毛大衣',
      colorName: '藏青',
      hex: '#263652',
      family: '蓝丹宁',
      warmth: 5,
      style: '极简通勤',
      seasons: ['秋', '冬'],
    },
    purchaseResult: null,
  },

  selectedItemId: null,
  selectedOutfitId: null,
  outfitEditor: {
    pickerOpen: false,
    category: '全部',
    search: '',
    swappingItemId: '',
  },
  confirmDeleteItemId: null,
  confirmDeleteOutfitId: null,
  outfitViewMode: {}, // outfitId -> 'look' | 'collage'
  generatingLookIds: {}, // outfitId -> true while AI Look is generating
  pendingLookUploadTarget: null, // { type: 'outfit', id } | { type: 'studio' }
  lightbox: null, // { src, title, zoom }

  uploadModal: {
    open: false,
    tab: 'photo', // photo | manual | notion
    analyzing: false,
    saveAsOutfit: true,
    drafts: [],
    manualForm: {
      name: '',
      category: '上装',
      seasons: ['春', '秋'],
      colorHex: '#23201E',
      colorName: '碳黑',
      family: '黑白灰',
      style: '极简通勤',
      fabric: '精选面料',
      warmth: 2,
      brand: '',
      price: '',
      notes: '',
    },
    notionDraft: {
      rawText: '',
      items: [],
      outfits: [],
      tableKind: '',
      sourceName: '',
    },
  },
  settingsModal: {
    open: false,
    confirmReset: false,
    testStatus: '',
    testBusy: false,
    aiTestStatus: '',
    aiTestBusy: false,
    imgTestStatus: '',
    imgTestBusy: false,
    discoveredModels: [],
    includeAiInQr: true,
    pairingUrl: '',
  },

  globalDragging: false,
  toast: null,
};

let dragDepth = 0;
let toastTimer = null;
let cloudSyncTimer = null;
let syncInFlight = false;
let syncInFlightPromise = null;
let pendingResync = false;
const hydratingPaths = new Set();

function touchNow() {
  const iso = new Date().toISOString();
  appState.updatedAt = iso;
  return iso;
}

function getPairingBaseUrl() {
  try {
    if (
      typeof window !== 'undefined' &&
      window.location.protocol.startsWith('http') &&
      window.location.hostname !== '127.0.0.1' &&
      window.location.hostname !== 'localhost'
    ) {
      return `${window.location.origin}${window.location.pathname}`;
    }
  } catch {
    // ignore
  }
  return PUBLIC_APP_URL;
}

function getSyncDraftConfigFromDom() {
  const form = typeof document !== 'undefined' ? document.getElementById('sync-settings-form') : null;
  if (!form) return appState.syncConfig;
  return {
    ...appState.syncConfig,
    enabled: Boolean(form.elements.enabled?.checked),
    owner: String(form.elements.owner?.value || appState.syncConfig.owner).trim(),
    repo: String(form.elements.repo?.value || appState.syncConfig.repo).trim(),
    branch: String(form.elements.branch?.value || appState.syncConfig.branch || 'main').trim(),
    token: String(form.elements.token?.value || '').trim(),
  };
}

function getAiDraftConfigFromDom() {
  const form = typeof document !== 'undefined' ? document.getElementById('api-settings-form') : null;
  if (!form) return appState.apiConfig;
  const provider = String(form.elements.provider?.value || appState.apiConfig.provider || 'gemini').trim();
  const defaultModel = provider === 'gemini' ? 'gemini-3.8-flash' : 'gpt-4o-mini';
  let baseUrl = String(form.elements.baseUrl?.value || '').trim();
  if (provider === 'gemini' && /^https?:\/\/generativelanguage\.googleapis\.com(\/.*)?$/i.test(baseUrl)) {
    baseUrl = '';
  }
  return {
    ...appState.apiConfig,
    enabled: Boolean(form.elements.enabled?.checked),
    provider,
    model: String(form.elements.model?.value || defaultModel).trim() || defaultModel,
    baseUrl,
    apiKey: String(form.elements.apiKey?.value || '').trim(),
  };
}

function getImageApiDraftConfigFromDom() {
  const form = typeof document !== 'undefined' ? document.getElementById('image-api-settings-form') : null;
  if (!form) return appState.imageApiConfig;
  const provider = String(form.elements.provider?.value || appState.imageApiConfig.provider || 'hunyuan_v35').trim();
  const defaultModel = provider === 'hunyuan_v35'
    ? 'hy-image-v3.5-preview'
    : (provider === 'openai_image' ? 'doubao-seedream-4-5' : 'gemini-2.5-flash-image');
  return {
    ...appState.imageApiConfig,
    provider,
    model: String(form.elements.model?.value || defaultModel).trim() || defaultModel,
    apiKey: String(form.elements.apiKey?.value || '').trim(),
    baseUrl: String(form.elements.baseUrl?.value || '').trim(),
    resolution: String(form.elements.resolution?.value || appState.imageApiConfig.resolution || '2k').trim(),
  };
}

function showToast(message, type = 'info') {
  appState.toast = { message, type };
  renderToastOnly();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    appState.toast = null;
    renderToastOnly();
  }, 3200);
}

function scheduleCloudSync() {
  if (!appState.syncConfig?.enabled || !appState.syncConfig?.token) return;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(() => {
    cloudSyncTimer = null;
    runCloudSync(false);
  }, 1500);
}

async function hydrateMissingCloudImages() {
  let updatedAny = false;
  const fetchOne = async (path) => {
    if (!path || hydratingPaths.has(path)) return '';
    hydratingPaths.add(path);
    try {
      let dataUrl = await getCachedImage(path);
      if (!dataUrl && appState.syncConfig?.token) {
        dataUrl = await fetchPrivateImageAsDataUrl(appState.syncConfig, path);
        if (dataUrl) await setCachedImage(path, dataUrl);
      }
      return dataUrl || '';
    } catch {
      return '';
    } finally {
      hydratingPaths.delete(path);
    }
  };

  const tasks = [];
  for (const outfit of appState.outfits) {
    if (outfit.imagePath && !outfit.imageDataUrl) {
      tasks.push(async () => {
        const dataUrl = await fetchOne(outfit.imagePath);
        if (dataUrl) {
          outfit.imageDataUrl = dataUrl;
          updatedAny = true;
        }
      });
    }
  }
  for (const item of appState.items) {
    if (item.imagePath && !item.imageDataUrl) {
      tasks.push(async () => {
        const dataUrl = await fetchOne(item.imagePath);
        if (dataUrl) {
          item.imageDataUrl = dataUrl;
          updatedAny = true;
        }
      });
    }
    if (item.cutoutPath && !item.cutoutDataUrl) {
      tasks.push(async () => {
        const cutUrl = await fetchOne(item.cutoutPath);
        if (cutUrl) {
          item.cutoutDataUrl = cutUrl;
          updatedAny = true;
        }
      });
    }
  }

  // Hydrate in batches of 4 so 4K/2K Look photos appear progressively and quickly
  for (let i = 0; i < tasks.length; i += 4) {
    await Promise.all(tasks.slice(i, i + 4).map(fn => fn()));
    if (updatedAny) render();
  }
}

async function runCloudSync(manual = false) {
  const cfg = appState.syncConfig;
  if (!cfg?.enabled || !cfg?.token || !cfg?.owner || !cfg?.repo) return false;
  if (cloudSyncTimer) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
  }
  if (syncInFlight) {
    pendingResync = true;
    if (manual && syncInFlightPromise) {
      await syncInFlightPromise.catch(() => false);
      if (cloudSyncTimer) {
        clearTimeout(cloudSyncTimer);
        cloudSyncTimer = null;
      }
      pendingResync = false;
      return runCloudSync(true);
    }
    return false;
  }

  syncInFlight = true;
  appState.syncState = { status: 'syncing', message: '同步中…', detail: '' };
  render();

  const execPromise = (async () => {
    try {
      const res = await syncWithGitHub(
        {
          items: appState.items,
          outfits: appState.outfits,
          deletedIds: appState.deletedIds,
          updatedAt: appState.updatedAt,
        },
        cfg,
        { get: getCachedImage, set: setCachedImage }
      );

      // Preserve in-memory cached imageDataUrl on merged items & outfits when imagePath matches
      const memImgMap = new Map(appState.items.filter(i => i.imageDataUrl).map(i => [i.id, { path: i.imagePath || '', img: i.imageDataUrl, cut: i.cutoutDataUrl, cutPath: i.cutoutPath || '' }]));
      appState.items = res.merged.items.map(it => {
        const mem = memImgMap.get(it.id);
        if (mem && !it.imageDataUrl && (!it.imagePath || !mem.path || it.imagePath === mem.path)) {
          return {
            ...it,
            imageDataUrl: mem.img,
            cutoutDataUrl: it.cutoutDataUrl || ((!it.cutoutPath || !mem.cutPath || it.cutoutPath === mem.cutPath) ? mem.cut : ''),
          };
        }
        return it;
      });
      const memOutfitImgMap = new Map(appState.outfits.filter(o => o.imageDataUrl).map(o => [o.id, { path: o.imagePath || '', img: o.imageDataUrl }]));
      appState.outfits = res.merged.outfits.map(o => {
        const mem = memOutfitImgMap.get(o.id);
        if (mem && !o.imageDataUrl && (!o.imagePath || !mem.path || o.imagePath === mem.path)) {
          return { ...o, imageDataUrl: mem.img };
        }
        return o;
      });
      appState.deletedIds = res.merged.deletedIds || {};
      appState.updatedAt = res.merged.updatedAt;
      appState.syncConfig.lastSha = res.sha || appState.syncConfig.lastSha;
      appState.syncConfig.lastSyncedAt = res.syncedAt;
      appState.syncState = { status: 'synced', message: '已同步', detail: '' };

      persistState(false);
      render();
      hydrateMissingCloudImages();
      if (manual) showToast('云端双向同步完成');
      return true;
    } catch (err) {
      appState.syncState = { status: 'error', message: '同步异常', detail: err?.message || '同步失败' };
      render();
      if (manual) showToast(err?.message || '云端同步失败', 'error');
      return false;
    } finally {
      syncInFlight = false;
      syncInFlightPromise = null;
      if (pendingResync) {
        pendingResync = false;
        scheduleCloudSync();
      }
    }
  })();

  syncInFlightPromise = execPromise;
  return execPromise;
}

async function handleTestGitHubConnectionFromModal() {
  const draftCfg = getSyncDraftConfigFromDom();
  appState.syncConfig = { ...appState.syncConfig, ...draftCfg };
  if (!draftCfg.owner || !draftCfg.repo || !draftCfg.token) {
    appState.settingsModal.testStatus = 'err:请先填写 GitHub 用户名、私有仓库名与 Fine-Grained Token';
    render();
    return;
  }
  appState.settingsModal.testBusy = true;
  appState.settingsModal.testStatus = 'info:正在验证 GitHub 仓库与 Token 权限…';
  render();
  try {
    const info = await testGitHubConnection(draftCfg);
    appState.settingsModal.testStatus = `ok:连接成功！仓库 ${info.fullName}（${info.isPrivate ? '私有库 ✓' : '公开库'} · 分支 ${info.defaultBranch}）。可点击「保存并立即同步」。`;
  } catch (err) {
    appState.settingsModal.testStatus = `err:${err?.message || '连接失败'}`;
  } finally {
    appState.settingsModal.testBusy = false;
    render();
  }
}

async function handleTestAiConnectionFromModal() {
  const draft = getAiDraftConfigFromDom();
  appState.apiConfig = { ...appState.apiConfig, ...draft };
  if (!draft.apiKey) {
    appState.settingsModal.aiTestStatus = 'err:请先粘贴你的 Gemini API Key（以 AQ. 或 AIza 开头）';
    render();
    return;
  }
  appState.settingsModal.aiTestBusy = true;
  appState.settingsModal.aiTestStatus = `info:正在测试 ${draft.provider === 'gemini' ? 'Google Gemini' : 'AI'} 模型（${draft.model}）连通性…`;
  render();
  try {
    const info = await testAiConnection(draft);
    appState.apiConfig = { ...appState.apiConfig, ...draft, enabled: true };
    persistState(false);
    appState.settingsModal.aiTestStatus = `ok:连接成功！已启用 ${info.provider === 'gemini' ? 'Google Gemini' : 'AI'}（${info.model} · 响应 ${info.latencyMs}ms），拍照识图与 AI 造型顾问现已升级生效。`;
  } catch (err) {
    appState.settingsModal.aiTestStatus = `err:${err?.message || '模型连接测试失败，请检查 API Key 或网络代理'}`;
  } finally {
    appState.settingsModal.aiTestBusy = false;
    render();
  }
}

async function handleFetchGeminiModelsFromModal() {
  const draft = getAiDraftConfigFromDom();
  appState.apiConfig = { ...appState.apiConfig, ...draft };
  if (!draft.apiKey) {
    appState.settingsModal.aiTestStatus = 'err:请先粘贴你的 Gemini API Key 再拉取可用模型';
    render();
    return;
  }
  appState.settingsModal.aiTestBusy = true;
  appState.settingsModal.aiTestStatus = 'info:正在查询当前 API Key 可用的 Gemini 模型列表…';
  render();
  try {
    const models = await listGeminiModels(draft);
    appState.settingsModal.discoveredModels = models.slice(0, 8);
    if (models.length > 0) {
      appState.settingsModal.aiTestStatus = `ok:已获取到 ${models.length} 个可用模型，点击上方标签即可一键切换，然后点「测试连接」。`;
    } else {
      appState.settingsModal.aiTestStatus = 'err:未能获取到可用模型列表，请检查 Key 是否有效或当前网络能否直连 Google API。';
    }
  } catch (err) {
    appState.settingsModal.aiTestStatus = `err:${err?.message || '查询模型列表失败'}`;
  } finally {
    appState.settingsModal.aiTestBusy = false;
    render();
  }
}

async function handleTestImageApiFromModal() {
  const draft = getImageApiDraftConfigFromDom();
  appState.imageApiConfig = { ...appState.imageApiConfig, ...draft };
  if (draft.provider !== 'gemini' && !draft.apiKey) {
    appState.settingsModal.imgTestStatus = 'err:请先粘贴生图 API Key（例如腾讯云 TokenHub 的 sk-...）';
    render();
    return;
  }
  const effective = resolveEffectiveImageConfig(appState.apiConfig, draft);
  if (!effective) {
    appState.settingsModal.imgTestStatus = 'err:请先填写生图 API Key，或在上方启用 Gemini Key';
    render();
    return;
  }
  appState.settingsModal.imgTestBusy = true;
  const provLabel = draft.provider === 'hunyuan_v35'
    ? `腾讯混元 ${draft.model}`
    : (draft.provider === 'openai_image' ? draft.model : 'Google Gemini');
  appState.settingsModal.imgTestStatus = `info:正在调用 ${provLabel} 生成 1 张测试 Look（首次调用混元会自动为您创建在线推理服务，约需 8–20 秒）…`;
  render();
  try {
    const sampleItems = appState.items.slice(0, 2).length
      ? appState.items.slice(0, 2)
      : [{ name: '藏青纯棉短袖T恤', category: '上装', color: { name: '藏青' }, fabric: '纯棉', silhouette: 'regular' }];
    const res = await generateOutfitLookImage(
      { name: '连通性测试 Look', style: '极简通勤', occasion: '日常通勤' },
      sampleItems,
      appState.apiConfig,
      DEFAULT_LOOK_OPTIONS,
      { ...draft, resolution: '1.5k' }
    );
    appState.imageApiConfig = { ...appState.imageApiConfig, ...draft };
    persistState(false);
    const tokenHint = res.tokensUsed ? ` · 消耗 ${res.tokensUsed} tokens` : '';
    appState.settingsModal.imgTestStatus = `ok:生图测试成功！（${res.model}${tokenHint}）配置已保存，现在可以直接在搭配库、搭配台与 AI 造型中一键生成 Look！`;
    appState.lightbox = { src: res.dataUrl, title: `生图测试成功 · ${res.model}`, zoom: 1 };
  } catch (err) {
    appState.settingsModal.imgTestStatus = `err:${err?.message || '生图测试失败，请检查 Key、模型名或跨域代理'}`;
  } finally {
    appState.settingsModal.imgTestBusy = false;
    render();
  }
}

async function handleCopyPairingUrlFromModal() {
  const cfg = getSyncDraftConfigFromDom();
  if (!cfg.token) {
    showToast('请先输入 Fine-Grained Token 再生成配对链接', 'warning');
    return;
  }
  const aiCfg = appState.settingsModal.includeAiInQr ? getAiDraftConfigFromDom() : null;
  const imgCfg = appState.settingsModal.includeAiInQr ? getImageApiDraftConfigFromDom() : null;
  const url = buildPairingUrl(cfg, getPairingBaseUrl(), aiCfg, imgCfg);
  appState.settingsModal.pairingUrl = url;
  try {
    await navigator.clipboard.writeText(url);
    showToast((aiCfg?.enabled && aiCfg?.apiKey) || imgCfg?.apiKey
      ? '已复制手机配对链接（含云端同步 + AI 识图/生图配置）！'
      : '已复制手机配对链接！发送到微信/备忘录或直接手机打开即可免填同步');
  } catch {
    showToast('已生成配对链接，请直接用手机扫描上方二维码', 'info');
  }
}

function persistState(triggerCloud = true) {
  if (!appState.updatedAt) touchNow();
  saveWardrobeState({
    items: appState.items,
    outfits: appState.outfits,
    deletedIds: appState.deletedIds,
    updatedAt: appState.updatedAt,
    starterPurgedV1: appState.starterPurgedV1,
    apiConfig: appState.apiConfig,
    imageApiConfig: appState.imageApiConfig,
    syncConfig: appState.syncConfig,
  });
  if (triggerCloud) scheduleCloudSync();
}

function getLinkedOutfitsForItem(itemId) {
  return appState.outfits.filter(o => (o.itemIds || []).includes(itemId));
}

function getItemById(itemId) {
  return appState.items.find(i => i.id === itemId) || null;
}

function getOutfitItems(outfit) {
  const order = { '外套': 1, '连衣裙': 2, '上装': 3, '下装': 4, '鞋履': 5, '包袋': 6, '配饰': 7 };
  return (outfit.itemIds || [])
    .map(id => getItemById(id))
    .filter(Boolean)
    .sort((a, b) => (order[a.category] || 9) - (order[b.category] || 9));
}

function wearOutfitOnce(outfitId) {
  const outfit = appState.outfits.find(o => o.id === outfitId);
  if (!outfit) return;
  const today = new Date().toISOString().slice(0, 10);
  const now = touchNow();
  outfit.wearCount = (outfit.wearCount || 0) + 1;
  outfit.lastWorn = today;
  outfit.updatedAt = now;
  const linkedNames = [];
  for (const id of (outfit.itemIds || [])) {
    const item = getItemById(id);
    if (item) {
      item.wearCount = (item.wearCount || 0) + 1;
      item.lastWorn = today;
      item.updatedAt = now;
      linkedNames.push(item.name);
    }
  }
  persistState();
  showToast(`已记录「${outfit.name}」穿着 +1，同步更新 ${linkedNames.length} 件单品数据`);
  render();
}

function wearItemOnce(itemId) {
  const item = getItemById(itemId);
  if (!item) return;
  const now = touchNow();
  item.wearCount = (item.wearCount || 0) + 1;
  item.lastWorn = now.slice(0, 10);
  item.updatedAt = now;
  persistState();
  showToast(`「${item.name}」穿着次数 +1（累计 ${item.wearCount} 次）`);
  render();
}

function saveRecommendedOutfitToLibrary(rec) {
  const now = touchNow();
  const newOutfit = {
    id: uid('outfit'),
    name: rec.name || 'AI 灵感搭配',
    itemIds: [...(rec.itemIds || rec.items.map(i => i.id))],
    seasons: rec.seasons?.length ? [...rec.seasons] : ['春', '秋'],
    occasion: rec.occasion || '日常通勤',
    style: rec.style || '极简通勤',
    tempRange: rec.tempRange || [12, 22],
    rating: rec.score?.total >= 88 ? 5 : 4,
    wearCount: 0,
    lastWorn: '',
    imageDataUrl: rec.imageDataUrl || '',
    aiGeneratedLook: Boolean(rec.imageDataUrl && rec.aiGeneratedLook !== false),
    notes: rec.score?.feedback || '由素衣 AI 造型师根据色彩与温控规则生成。',
    createdAt: now,
    updatedAt: now,
  };
  appState.outfits.unshift(newOutfit);
  persistState();
  showToast(
    newOutfit.imageDataUrl
      ? `已将「${newOutfit.name}」（含 Look 效果图）存入搭配库`
      : `已将「${newOutfit.name}」存入搭配库`
  );
  render();
}

function loadOutfitIntoStudio(outfitOrRec, asEdit = false) {
  appState.studio.editingOutfitId = asEdit && outfitOrRec.id ? outfitOrRec.id : null;
  appState.studio.itemIds = [...(outfitOrRec.itemIds || (outfitOrRec.items || []).map(i => i.id))];
  appState.studio.name = asEdit ? (outfitOrRec.name || '') : `${outfitOrRec.name || '灵感搭配'}`;
  appState.studio.occasion = outfitOrRec.occasion || '日常通勤';
  appState.studio.style = outfitOrRec.style || '极简通勤';
  appState.studio.seasons = outfitOrRec.seasons?.length ? [...outfitOrRec.seasons] : ['春', '秋'];
  appState.studio.notes = outfitOrRec.notes || outfitOrRec.score?.feedback || '';
  appState.studio.imageDataUrl = outfitOrRec.imageDataUrl || '';
  appState.studio.aiGeneratedLook = Boolean(outfitOrRec.imageDataUrl && outfitOrRec.aiGeneratedLook);
  appState.studio.lookBusy = false;
  if (outfitOrRec.tempRange && outfitOrRec.tempRange.length === 2) {
    appState.studio.temperature = Math.round((outfitOrRec.tempRange[0] + outfitOrRec.tempRange[1]) / 2);
  }
  appState.selectedItemId = null;
  appState.selectedOutfitId = null;
  appState.activeTab = 'studio';
  render();
}

async function handleUploadOutfitLookPhoto(file) {
  if (!file) return;
  const target = appState.pendingLookUploadTarget;
  appState.pendingLookUploadTarget = null;
  try {
    showToast('正在保存超清搭配 Look 图…');
    const hdDataUrl = await prepareHdPhotoDataUrl(file);
    if (target?.type === 'studio') {
      appState.studio.imageDataUrl = hdDataUrl;
      appState.studio.aiGeneratedLook = false;
      showToast('已添加超清搭配 Look 图到工作台');
      render();
      return;
    }
    const outfitId = target?.id || appState.selectedOutfitId;
    const outfit = appState.outfits.find(o => o.id === outfitId);
    if (!outfit) return;
    outfit.imageDataUrl = hdDataUrl;
    outfit.imageDirty = true;
    outfit.aiGeneratedLook = false;
    outfit.updatedAt = touchNow();
    appState.outfitViewMode[outfit.id] = 'look';
    persistState();
    showToast(`已更新「${outfit.name}」的超清 Look 效果图`);
    render();
  } catch (err) {
    showToast(err?.message || '读取搭配照片失败', 'error');
  }
}

async function handleGenerateOutfitLook(outfitId, customLookOpts = null) {
  const outfit = appState.outfits.find(o => o.id === outfitId);
  if (!outfit || appState.generatingLookIds[outfitId]) return;
  const items = getOutfitItems(outfit);
  if (!items.length) {
    showToast('该搭配暂无关联单品，请先添加单品', 'warning');
    return;
  }
  const effectiveImg = resolveEffectiveImageConfig(appState.apiConfig, appState.imageApiConfig);
  if (!effectiveImg) {
    showToast('请先在设置中配置「AI 生图接口（推荐腾讯混元 Hy-Image-3.5-preview）」', 'warning');
    return;
  }
  appState.generatingLookIds[outfitId] = true;
  render();
  const lookOpts = customLookOpts || appState.studio.lookOpts || DEFAULT_LOOK_OPTIONS;
  const styleLabel = LOOK_STYLE_PRESETS.find(p => p.id === lookOpts.stylePreset)?.label || '极简都市男装';
  const engineName = effectiveImg.provider === 'hunyuan_v35' ? '腾讯混元' : (effectiveImg.provider === 'openai_image' ? effectiveImg.model : 'Gemini');
  showToast(`正在调用 ${engineName} 生成「${styleLabel}」Lookbook 效果图…`);
  try {
    const res = await generateOutfitLookImage(outfit, items, appState.apiConfig, lookOpts, appState.imageApiConfig);
    outfit.imageDataUrl = res.dataUrl;
    outfit.imageDirty = true;
    outfit.aiGeneratedLook = true;
    outfit.updatedAt = touchNow();
    appState.outfitViewMode[outfit.id] = 'look';
    persistState();
    showToast(`已为「${outfit.name}」生成 AI Look 效果图（${res.model}）`);
  } catch (err) {
    showToast(err?.message || 'AI 生成 Look 效果图失败', 'error');
  } finally {
    delete appState.generatingLookIds[outfitId];
    render();
  }
}

async function handleGenerateStudioLook() {
  if (appState.studio.lookBusy) return;
  const items = appState.studio.itemIds.map(id => getItemById(id)).filter(Boolean);
  if (items.length < 2) {
    showToast('请先在画布中挑选至少 2 件单品再生成 Look 效果图', 'warning');
    return;
  }
  const effectiveImg = resolveEffectiveImageConfig(appState.apiConfig, appState.imageApiConfig);
  if (!effectiveImg) {
    showToast('请先在设置中配置「AI 生图接口（推荐腾讯混元 Hy-Image-3.5-preview）」', 'warning');
    return;
  }
  const lookOpts = { ...DEFAULT_LOOK_OPTIONS, ...(appState.studio.lookOpts || {}) };
  const styleLabel = LOOK_STYLE_PRESETS.find(p => p.id === lookOpts.stylePreset)?.label || '极简都市男装';
  const engineName = effectiveImg.provider === 'hunyuan_v35' ? '腾讯混元' : (effectiveImg.provider === 'openai_image' ? effectiveImg.model : 'Gemini');
  appState.studio.lookBusy = true;
  render();
  showToast(`正在调用 ${engineName} 按「${styleLabel}」风格生成搭配台 Look…`);
  try {
    const res = await generateOutfitLookImage(
      { name: appState.studio.name, style: appState.studio.style, occasion: appState.studio.occasion },
      items,
      appState.apiConfig,
      lookOpts,
      appState.imageApiConfig
    );
    appState.studio.imageDataUrl = res.dataUrl;
    appState.studio.aiGeneratedLook = true;
    showToast(`AI Look 效果图已生成（${res.model}），保存搭配后将自动同步`);
  } catch (err) {
    showToast(err?.message || 'AI 生成 Look 效果图失败', 'error');
  } finally {
    appState.studio.lookBusy = false;
    render();
  }
}

async function handleGenerateAiRecLook(idx) {
  const rec = appState.ai.recResults[idx];
  if (!rec || appState.ai.generatingRecIdx[idx]) return;
  const effectiveImg = resolveEffectiveImageConfig(appState.apiConfig, appState.imageApiConfig);
  if (!effectiveImg) {
    showToast('请先在设置中配置「AI 生图接口（推荐腾讯混元 Hy-Image-3.5-preview）」', 'warning');
    return;
  }
  appState.ai.generatingRecIdx[idx] = true;
  rec.lookError = '';
  render();
  try {
    const res = await generateOutfitLookImage(rec, rec.items, appState.apiConfig, appState.ai.lookOpts, appState.imageApiConfig);
    rec.imageDataUrl = res.dataUrl;
    rec.aiGeneratedLook = true;
    rec.lookModel = res.model;
    showToast(`已生成方案 ${idx + 1}「${rec.name}」的 Look 效果图（${res.model}）`);
  } catch (err) {
    rec.lookError = err?.message || '生成失败';
    showToast(`方案 ${idx + 1} Look 生成失败：${rec.lookError}`, 'error');
  } finally {
    delete appState.ai.generatingRecIdx[idx];
    render();
  }
}

async function copyLookPromptToClipboard(outfit, items, lookOpts) {
  const prompt = buildCopyableLookPrompt(outfit, items, lookOpts);
  try {
    await navigator.clipboard.writeText(prompt);
    showToast('已复制 Look 提示词！可直接粘贴到 Gemini / 即梦 / 豆包 免费生图后上传');
  } catch {
    window.prompt('复制以下 Look 提示词：', prompt);
  }
}

async function handleGenerateThreeAiLooks() {
  if (appState.ai.batchLookBusy) return;
  const effectiveImg = resolveEffectiveImageConfig(appState.apiConfig, appState.imageApiConfig);
  if (!effectiveImg) {
    showToast('请先在设置中配置「AI 生图接口（推荐腾讯混元 Hy-Image-3.5-preview）」', 'warning');
    return;
  }
  // Ensure up to 3 recommended outfits exist for current conditions
  if (!appState.ai.recResults.length) {
    appState.ai.recResults = generateSmartOutfits(appState.items, { ...appState.ai.recOpts, limit: 3 });
  }
  const targets = appState.ai.recResults.slice(0, 3);
  if (!targets.length) {
    showToast('当前条件暂未匹配到完整穿搭方案，请放宽条件后重试', 'warning');
    return;
  }

  const isParallelFriendly = effectiveImg.provider === 'hunyuan_v35' || effectiveImg.provider === 'openai_image';
  const engineName = effectiveImg.provider === 'hunyuan_v35' ? '腾讯混元' : (effectiveImg.provider === 'openai_image' ? effectiveImg.model : 'Gemini');
  appState.ai.batchLookBusy = true;
  appState.ai.batchLookDone = 0;
  appState.ai.batchLookTotal = targets.length;
  targets.forEach((rec) => { rec.lookError = ''; });
  render();
  showToast(
    isParallelFriendly
      ? `开始调用 ${engineName} 并行同时生成 ${targets.length} 套 Look 效果图…`
      : `开始调用 ${engineName} 依次生成 ${targets.length} 套 Look 效果图…`
  );

  let okCount = 0;
  let lastErr = '';
  let stoppedForZeroQuota = false;
  const lookOpts = { ...DEFAULT_LOOK_OPTIONS, ...(appState.ai.lookOpts || {}) };

  const runSingleTarget = async (rec, i) => {
    appState.ai.generatingRecIdx[i] = true;
    render();
    try {
      let res;
      try {
        res = await generateOutfitLookImage(rec, rec.items, appState.apiConfig, lookOpts, appState.imageApiConfig);
      } catch (firstErr) {
        if (firstErr?.isRateLimit && !firstErr?.isZeroQuota) {
          await new Promise(r => setTimeout(r, 3000));
          res = await generateOutfitLookImage(rec, rec.items, appState.apiConfig, lookOpts, appState.imageApiConfig);
        } else {
          throw firstErr;
        }
      }
      rec.imageDataUrl = res.dataUrl;
      rec.aiGeneratedLook = true;
      rec.lookModel = res.model;
      okCount++;
    } catch (err) {
      rec.lookError = err?.message || '生成失败';
      lastErr = rec.lookError;
      if (err?.isZeroQuota) {
        stoppedForZeroQuota = true;
      }
    } finally {
      delete appState.ai.generatingRecIdx[i];
      appState.ai.batchLookDone++;
      render();
    }
  };

  try {
    if (isParallelFriendly) {
      await Promise.all(targets.map((rec, i) => runSingleTarget(rec, i)));
    } else {
      for (let i = 0; i < targets.length; i++) {
        await runSingleTarget(targets[i], i);
        if (stoppedForZeroQuota) break;
        if (i < targets.length - 1) {
          await new Promise(r => setTimeout(r, 1200));
        }
      }
    }

    if (okCount === targets.length) {
      showToast(`已生成全部 ${okCount} 套 AI Look 效果图！点击「带 Look 存入搭配库」即可入库`);
    } else if (okCount > 0) {
      showToast(`已完成 ${okCount}/${targets.length} 套 Look（部分失败：${lastErr}）`, 'warning');
    } else if (stoppedForZeroQuota) {
      showToast(lastErr, 'error');
    } else {
      showToast(lastErr || '3 套 Look 生成失败，请检查生图 API Key 或网络', 'error');
    }
  } finally {
    appState.ai.batchLookBusy = false;
    render();
  }
}

// ---------- Filtering & Grouping ----------

function getFilteredItems() {
  const f = appState.itemFilters;
  const kw = f.search.trim().toLowerCase();
  let list = appState.items.filter(item => {
    if (f.category !== '全部' && item.category !== f.category) return false;
    if (f.season !== '四季' && !(item.seasons || []).includes(f.season)) return false;
    if (kw) {
      const hay = `${item.name} ${item.category} ${item.subCategory} ${item.color?.name || ''} ${item.fabric || ''} ${item.brand || ''} ${item.style || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  if (f.sortBy === 'wearCount') {
    list.sort((a, b) => (b.wearCount || 0) - (a.wearCount || 0));
  } else if (f.sortBy === 'cpw') {
    const cpw = it => (it.price ? it.price / Math.max(1, it.wearCount || 0) : 999999);
    list.sort((a, b) => cpw(a) - cpw(b));
  } else if (f.sortBy === 'linked') {
    list.sort((a, b) => getLinkedOutfitsForItem(b.id).length - getLinkedOutfitsForItem(a.id).length);
  } else {
    list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }
  return list;
}

function groupItemsList(list, groupBy) {
  if (groupBy === 'none') return [{ title: '全部单品', items: list }];
  if (groupBy === 'category') {
    return CATEGORIES.map(cat => ({
      title: cat,
      items: list.filter(i => i.category === cat),
    })).filter(g => g.items.length > 0);
  }
  if (groupBy === 'season') {
    const groups = SEASONS.map(s => ({
      title: `${s}季适穿`,
      items: list.filter(i => (i.seasons || []).includes(s)),
    })).filter(g => g.items.length > 0);
    return groups;
  }
  if (groupBy === 'color') {
    return COLOR_FAMILIES.map(fam => ({
      title: fam,
      items: list.filter(i => (i.color?.family || '中性色') === fam),
    })).filter(g => g.items.length > 0);
  }
  return [{ title: '全部单品', items: list }];
}

function getFilteredOutfits() {
  const f = appState.outfitFilters;
  const kw = f.search.trim().toLowerCase();
  return appState.outfits.filter(o => {
    if (f.season !== '四季' && !(o.seasons || []).includes(f.season)) return false;
    if (f.occasion !== '全部场合' && o.occasion !== f.occasion) return false;
    if (f.style !== '全部风格' && o.style !== f.style) return false;
    if (kw) {
      const itemsText = getOutfitItems(o).map(i => i.name).join(' ');
      const hay = `${o.name} ${o.occasion} ${o.style} ${o.notes || ''} ${itemsText}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

function groupOutfitsList(list, groupBy) {
  if (groupBy === 'none') return [{ title: '全部搭配', outfits: list }];
  if (groupBy === 'season') {
    return SEASONS.map(s => ({
      title: `${s}季搭配`,
      outfits: list.filter(o => (o.seasons || []).includes(s)),
    })).filter(g => g.outfits.length > 0);
  }
  if (groupBy === 'occasion') {
    return OCCASIONS.map(occ => ({
      title: occ,
      outfits: list.filter(o => o.occasion === occ),
    })).filter(g => g.outfits.length > 0);
  }
  if (groupBy === 'style') {
    return STYLES.map(st => ({
      title: st,
      outfits: list.filter(o => o.style === st),
    })).filter(g => g.outfits.length > 0);
  }
  return [{ title: '全部搭配', outfits: list }];
}

// ---------- Upload & Drag Recognition Flow ----------

async function handleNotionFileImport(file) {
  if (!file) return;
  try {
    appState.uploadModal.open = true;
    appState.uploadModal.tab = 'notion';
    appState.uploadModal.analyzing = true;
    render();

    let res;
    if (/\.zip$/i.test(file.name) || file.type === 'application/zip' || file.type === 'application/x-zip-compressed') {
      res = await parseNotionZipFile(file);
    } else {
      const rawText = await file.text();
      res = parseNotionCsvAndTsv(rawText);
    }
    appState.uploadModal.analyzing = false;

    if (!res || (!res.items.length && !res.outfits.length)) {
      showToast('未在该 Notion 文件中解析到单品或搭配记录，请确认导出为 Markdown & CSV', 'warning');
      render();
      return;
    }

    appState.uploadModal.notionDraft = {
      rawText: '',
      items: res.items,
      outfits: res.outfits,
      tableKind: res.tableKind || 'items',
      sourceName: file.name,
    };
    showToast(`已解析「${file.name}」：${res.items.length} 件单品，${res.outfits.length} 套搭配`);
    render();
  } catch (err) {
    appState.uploadModal.analyzing = false;
    showToast(err.message || 'Notion 文件解析失败', 'error');
    render();
  }
}

function commitNotionImport() {
  const nd = appState.uploadModal.notionDraft;
  if (!nd || (!nd.items.length && !nd.outfits.length)) return;
  const now = touchNow();
  const norm = (s) => String(s || '').trim().toLowerCase();

  const existingByNameCat = new Map();
  const nameToId = new Map();
  for (const it of appState.items) {
    nameToId.set(norm(it.name), it.id);
    existingByNameCat.set(`${norm(it.name)}|${it.category}`, it);
  }

  const idRemap = new Map();
  let newItems = 0;
  let mergedItems = 0;

  for (const rawItem of nd.items) {
    const key = `${norm(rawItem.name)}|${rawItem.category}`;
    let existing = existingByNameCat.get(key);
    if (!existing) {
      const fuzzy = findBestDuplicateItem(rawItem, appState.items, 82);
      if (fuzzy) existing = fuzzy.item;
    }
    if (existing) {
      idRemap.set(rawItem.id, existing.id);
      if (rawItem.imageDataUrl && !existing.imageDataUrl) existing.imageDataUrl = rawItem.imageDataUrl;
      if (rawItem.brand && !existing.brand) existing.brand = rawItem.brand;
      if (rawItem.price && !existing.price) existing.price = rawItem.price;
      if (rawItem.notes && (!existing.notes || existing.notes.includes('示例'))) existing.notes = rawItem.notes;
      existing.updatedAt = now;
      nameToId.set(norm(existing.name), existing.id);
      mergedItems++;
    } else {
      const cloned = { ...rawItem, updatedAt: now, createdAt: rawItem.createdAt || now };
      delete appState.deletedIds[cloned.id];
      appState.items.unshift(cloned);
      existingByNameCat.set(key, cloned);
      nameToId.set(norm(cloned.name), cloned.id);
      idRemap.set(rawItem.id, cloned.id);
      newItems++;
    }
  }

  let newOutfits = 0;
  for (const rawOutfit of nd.outfits) {
    const resolvedIds = new Set();
    for (const id of (rawOutfit.itemIds || [])) {
      resolvedIds.add(idRemap.get(id) || id);
    }
    for (const nm of (rawOutfit.itemNames || [])) {
      const matchedId = nameToId.get(norm(nm));
      if (matchedId) resolvedIds.add(matchedId);
    }
    const finalIds = Array.from(resolvedIds).filter(id => appState.items.some(it => it.id === id));
    if (!finalIds.length) continue;

    const existingOutfit = appState.outfits.find(o => norm(o.name) === norm(rawOutfit.name));
    if (existingOutfit) {
      const unionIds = Array.from(new Set([...(existingOutfit.itemIds || []), ...finalIds]));
      existingOutfit.itemIds = unionIds;
      existingOutfit.updatedAt = now;
    } else {
      const { itemNames, ...cleanOutfit } = rawOutfit;
      appState.outfits.unshift({
        ...cleanOutfit,
        itemIds: finalIds,
        createdAt: rawOutfit.createdAt || now,
        updatedAt: now,
      });
      newOutfits++;
    }
  }

  appState.uploadModal.notionDraft = { rawText: '', items: [], outfits: [], tableKind: '', sourceName: '' };
  appState.uploadModal.open = false;
  appState.activeTab = 'items';
  persistState();
  const detail = mergedItems ? `（新增 ${newItems}，合并更新 ${mergedItems}）` : '';
  showToast(`已从 Notion 导入 ${newItems + mergedItems} 件单品${detail}${newOutfits ? `，构建 ${newOutfits} 套关联搭配` : ''}`);
  render();
}

function commitManualItem(fd) {
  const name = String(fd.get('name') || '').trim();
  if (!name) {
    showToast('请填写单品名称', 'warning');
    return;
  }
  const category = String(fd.get('category') || '上装');
  const mf = appState.uploadModal.manualForm;
  const colorName = String(fd.get('colorName') || mf.colorName || '中性色').trim();
  const colorHex = String(fd.get('colorHex') || mf.colorHex || '#888888');
  const family = String(fd.get('family') || mf.family || '中性色');
  const shapeByCat = {
    '外套': 'blazer',
    '连衣裙': 'dress',
    '上装': 'shirt',
    '下装': 'trousers',
    '鞋履': 'loafer',
    '包袋': 'tote',
    '配饰': 'scarf',
  };
  const now = touchNow();
  const newItem = {
    id: uid('item'),
    name,
    category,
    subCategory: category,
    seasons: mf.seasons?.length ? [...mf.seasons] : ['春', '秋'],
    color: { name: colorName, hex: colorHex, family, tone: 'neutral' },
    secondaryHex: '',
    pattern: '纯色',
    fabric: mf.fabric || '精选面料',
    warmth: Math.max(1, Math.min(5, Number(fd.get('warmth')) || 2)),
    silhouette: category === '外套' ? 'oversized' : 'regular',
    style: String(fd.get('style') || '极简通勤'),
    occasions: ['日常通勤', '周末漫步'],
    brand: String(fd.get('brand') || '').trim(),
    price: Number(fd.get('price')) || 0,
    wearCount: 0,
    lastWorn: '',
    artSpec: { shape: shapeByCat[category] || 'shirt', color: colorHex, pattern: '纯色' },
    imageDataUrl: '',
    cutoutDataUrl: '',
    useCutout: false,
    notes: String(fd.get('notes') || '').trim() || '手动录入衣橱单品',
    createdAt: now,
    updatedAt: now,
  };
  appState.items.unshift(newItem);
  mf.name = '';
  mf.brand = '';
  mf.price = '';
  mf.notes = '';
  appState.uploadModal.open = false;
  appState.activeTab = 'items';
  persistState();
  showToast(`已将「${newItem.name}」录入单品库`);
  render();
}

function attachDuplicateHintsToDraft(draft) {
  const cands = findDuplicateItemCandidates(draft, appState.items, { minScore: 48, limit: 4 });
  draft.duplicateCandidates = cands.map(c => ({
    itemId: c.item.id,
    score: c.score,
    reasons: c.reasons,
  }));
  if (!draft.forceCreateNew && !draft.linkedExistingItemId && cands[0] && cands[0].score >= 72) {
    draft.linkedExistingItemId = cands[0].item.id;
    draft.autoMatchedDuplicate = true;
    draft.autoMatchScore = cands[0].score;
  } else {
    draft.linkedExistingItemId = draft.linkedExistingItemId || '';
    draft.autoMatchedDuplicate = false;
    draft.autoMatchScore = cands[0]?.score || 0;
  }
  return draft;
}

async function handleIncomingFiles(fileList) {
  const allFiles = Array.from(fileList || []).filter(Boolean);
  const notionFiles = allFiles.filter(f => /\.(zip|csv|tsv)$/i.test(f.name) || f.type === 'application/zip' || f.type === 'text/csv');
  if (notionFiles.length > 0) {
    await handleNotionFileImport(notionFiles[0]);
    return;
  }

  const files = allFiles.filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name));
  if (!files.length) {
    showToast('请拖入衣物图片（PNG / JPG / WebP）或 Notion 导出（.zip / .csv）', 'warning');
    return;
  }

  appState.uploadModal.open = true;
  appState.uploadModal.tab = 'photo';
  appState.uploadModal.analyzing = true;
  render();

  const batch = files.slice(0, 8);
  const newDrafts = [];
  const multiSummaries = [];
  const CONCURRENCY = 3;

  for (let start = 0; start < batch.length; start += CONCURRENCY) {
    const chunk = batch.slice(start, start + CONCURRENCY);
    const settled = await Promise.all(
      chunk.map(async (file) => {
        try {
          const res = await recognizeImageItems(file, file.name, appState.apiConfig);
          return { ok: true, file, res };
        } catch {
          return { ok: false, file };
        }
      })
    );
    for (const entry of settled) {
      if (!entry.ok) {
        showToast(`「${entry.file.name}」读取失败，已跳过`, 'error');
        continue;
      }
      const { file, res } = entry;
      const detectedItems = Array.isArray(res?.items) && res.items.length > 0 ? res.items : [];
      const groupId = uid('grp');
      const sourceLookUrl = res?.sourceImageDataUrl || '';
      let autoReusedInGroup = 0;
      for (let i = 0; i < detectedItems.length; i++) {
        const rec = detectedItems[i];
        const draft = attachDuplicateHintsToDraft({
          draftId: uid('draft'),
          fileName: file.name,
          sourceGroupId: groupId,
          sourceGroupSize: detectedItems.length,
          sourceIndex: i + 1,
          sourceOutfitName: res.outfitName || '',
          sourceOutfitSeasons: Array.isArray(res.outfitSeasons) ? res.outfitSeasons : [],
          sourceOutfitTempRange: Array.isArray(res.outfitTempRange) ? res.outfitTempRange : null,
          sourceImageDataUrl: sourceLookUrl,
          ...rec,
          brand: '',
          price: '',
        });
        if (draft.linkedExistingItemId) autoReusedInGroup++;
        newDrafts.push(draft);
      }
      if (detectedItems.length > 1) {
        const cats = detectedItems.map(it => it.subCategory || it.category).join('、');
        const sec = res.elapsedMs ? ` · ${(res.elapsedMs / 1000).toFixed(1)}s` : '';
        const reuseHint = autoReusedInGroup > 0 ? `，其中 ${autoReusedInGroup} 件自动匹配衣橱已有单品` : '';
        multiSummaries.push(`已拆出 ${detectedItems.length} 件单品（${cats}）${reuseHint}${sec}`);
      } else if (autoReusedInGroup > 0) {
        multiSummaries.push('检测到衣橱中已有相似单品，已默认设为「复用已有，不重复新建」');
      }
    }
  }

  appState.uploadModal.drafts.push(...newDrafts);
  appState.uploadModal.analyzing = false;
  if (multiSummaries.length > 0) {
    showToast(multiSummaries[0]);
  }
  render();
}

async function handleSamplePresetRecognize(presetKey) {
  const preset = SAMPLE_DROP_PRESETS.find(p => p.key === presetKey);
  if (!preset) return;
  appState.uploadModal.open = true;
  appState.uploadModal.tab = 'photo';
  appState.uploadModal.analyzing = true;
  render();

  await new Promise(r => setTimeout(r, 120));
  const sample = renderSampleDropImage(preset);
  if (sample) {
    const res = await recognizeImageItems(sample.dataUrl, sample.fileName, appState.apiConfig);
    const groupId = uid('grp');
    const sourceLookUrl = res?.sourceImageDataUrl || '';
    for (let i = 0; i < (res.items || []).length; i++) {
      const rec = res.items[i];
      appState.uploadModal.drafts.push(attachDuplicateHintsToDraft({
        draftId: uid('draft'),
        fileName: sample.fileName,
        sourceGroupId: groupId,
        sourceGroupSize: res.items.length,
        sourceIndex: i + 1,
        sourceOutfitName: res.outfitName || '',
        sourceOutfitSeasons: Array.isArray(res.outfitSeasons) ? res.outfitSeasons : [],
        sourceOutfitTempRange: Array.isArray(res.outfitTempRange) ? res.outfitTempRange : null,
        sourceImageDataUrl: sourceLookUrl,
        ...rec,
        brand: 'Atelier Sample',
        price: '',
      }));
    }
  }
  appState.uploadModal.analyzing = false;
  render();
}

function commitUploadDrafts() {
  const drafts = appState.uploadModal.drafts;
  if (!drafts.length) return;
  const now = touchNow();

  const { createdItems, reusedItems, createdOutfits } = resolveUploadDraftsCommit(drafts, appState.items, {
    saveAsOutfit: Boolean(appState.uploadModal.saveAsOutfit),
    nowIso: now,
    makeItemId: () => uid('item'),
    makeOutfitId: () => uid('outfit'),
    seasonsOrder: SEASONS,
    autoDedupeWithinBatch: true,
  });

  if (createdItems.length > 0) {
    appState.items.unshift(...createdItems);
  }
  if (createdOutfits.length > 0) {
    appState.outfits.unshift(...createdOutfits);
  }

  const addedCount = createdItems.length;
  const reusedCount = reusedItems.length;
  const outfitCount = createdOutfits.length;

  appState.uploadModal.drafts = [];
  appState.uploadModal.open = false;
  appState.activeTab = outfitCount > 0 ? 'outfits' : 'items';
  persistState();

  let msg = '';
  if (reusedCount > 0 && addedCount > 0) {
    msg = outfitCount > 0
      ? `已新建 ${addedCount} 件、复用 ${reusedCount} 件已有单品，并关联创建 ${outfitCount} 套 Look 搭配`
      : `已新建 ${addedCount} 件、复用 ${reusedCount} 件已有单品（未重复建档）`;
  } else if (reusedCount > 0 && addedCount === 0) {
    msg = outfitCount > 0
      ? `已复用全部 ${reusedCount} 件已有单品（未重复建档），并关联创建 ${outfitCount} 套 Look 搭配`
      : `已全部匹配衣橱已有单品（${reusedCount} 件），未重复新建`;
  } else {
    msg = outfitCount > 0
      ? `已入库 ${addedCount} 件单品，并关联创建 ${outfitCount} 套搭配（含 Look 效果图）`
      : `已成功识别并入库 ${addedCount} 件新单品`;
  }
  showToast(msg);
  render();
}

// ---------- Multi-Select Helpers ----------

function isSelectionActive(kind) {
  return appState.selection?.mode === kind;
}

function isCardSelected(kind, id) {
  return appState.selection?.mode === kind && appState.selection.ids.includes(id);
}

function enterSelectionMode(kind, initialId = '') {
  const prevSame = appState.selection.mode === kind;
  const nextIds = prevSame ? [...appState.selection.ids] : [];
  if (initialId && !nextIds.includes(initialId)) {
    nextIds.push(initialId);
  }
  appState.selection = {
    mode: kind,
    ids: nextIds,
    confirmDelete: false,
    editPanel: null,
    draftSeasons: appState.selection.draftSeasons?.length ? [...appState.selection.draftSeasons] : ['春', '秋'],
  };
  appState.selectedItemId = null;
  appState.selectedOutfitId = null;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(18);
    }
  } catch {
    // ignore unsupported haptics
  }
  render();
}

function toggleCardSelection(kind, id) {
  if (!id) return;
  if (appState.selection.mode !== kind) {
    enterSelectionMode(kind, id);
    return;
  }
  const idx = appState.selection.ids.indexOf(id);
  if (idx >= 0) appState.selection.ids.splice(idx, 1);
  else appState.selection.ids.push(id);
  appState.selection.confirmDelete = false;
  render();
}

function exitSelectionMode() {
  if (!appState.selection.mode) return;
  appState.selection = {
    mode: null,
    ids: [],
    confirmDelete: false,
    editPanel: null,
    draftSeasons: appState.selection.draftSeasons?.length ? [...appState.selection.draftSeasons] : ['春', '秋'],
  };
}

function renderSelectionBar() {
  const sel = appState.selection;
  if (!sel || !sel.mode) return '';
  if ((sel.mode === 'items' && appState.activeTab !== 'items') || (sel.mode === 'outfits' && appState.activeTab !== 'outfits')) {
    return '';
  }
  const isItems = sel.mode === 'items';
  const unit = isItems ? '件' : '套';
  const visibleIds = (isItems ? getFilteredItems() : getFilteredOutfits()).map(x => x.id);
  const validIds = sel.ids.filter(id => (isItems ? appState.items : appState.outfits).some(x => x.id === id));
  const count = validIds.length;
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => validIds.includes(id));

  return `
    <div id="selection-floating-bar" class="fixed bottom-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-xl z-50 selection-action-bar border border-[var(--border)] rounded-2xl p-3 space-y-2.5">
      ${sel.editPanel === 'season' ? `
        <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-[var(--foreground)]">批量设置适用季节（已选 ${count} ${unit}）</span>
            <button type="button" class="text-[var(--muted-foreground)] hover:text-[var(--foreground)]" data-action="batch-close-panel">收起</button>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              ${SEASONS.map(s => `
                <button type="button" class="chip-btn ${(sel.draftSeasons || []).includes(s) ? 'is-active' : ''}" data-action="batch-draft-season" data-val="${s}">${s}</button>
              `).join('')}
            </div>
            <button type="button" class="btn-primary !py-1.5 !px-3 text-xs" data-action="batch-apply-season" ${count === 0 ? 'disabled' : ''}>应用季节</button>
          </div>
        </div>
      ` : ''}

      ${isItems && sel.editPanel === 'category' ? `
        <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-[var(--foreground)]">一键修改已选 ${count} 件单品的分类</span>
            <button type="button" class="text-[var(--muted-foreground)] hover:text-[var(--foreground)]" data-action="batch-close-panel">收起</button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${CATEGORIES.map(cat => `
              <button type="button" class="chip-btn hover:border-[var(--primary)]" data-action="batch-apply-category" data-val="${uiEsc(cat)}" ${count === 0 ? 'disabled' : ''}>${uiEsc(cat)}</button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="flex items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <span class="font-semibold text-[var(--foreground)] tabular-nums">已选 ${count} ${unit}</span>
          <button type="button" class="text-[var(--link)] hover:underline font-medium shrink-0" data-action="batch-select-all">
            ${allVisibleSelected ? '取消全选' : `全选当前 (${visibleIds.length})`}
          </button>
        </div>
        <button type="button" class="px-2.5 py-1 rounded-lg bg-[var(--content,var(--background))] border border-[var(--border)] text-[var(--foreground)] font-medium shrink-0" data-action="exit-selection">
          完成
        </button>
      </div>

      ${sel.confirmDelete ? `
        <div class="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border border-[var(--error)] bg-[var(--content,var(--background))] text-xs">
          <span class="text-[var(--error)] font-medium">确认删除这 ${count} ${unit}${isItems ? '单品（同时清理空搭配）' : '搭配'}？</span>
          <div class="flex items-center gap-1.5 ml-auto">
            <button type="button" class="btn-secondary !py-1.5 !px-2.5 text-xs" data-action="batch-cancel-delete">取消</button>
            <button type="button" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--error)] text-white" data-action="batch-confirm-delete">确认删除 (${count})</button>
          </div>
        </div>
      ` : `
        <div class="flex flex-wrap items-center gap-1.5">
          ${isItems ? `
            <button type="button" class="btn-secondary flex-1 !py-2 !px-2.5 text-xs touch-target" data-action="batch-to-studio" ${count === 0 ? 'disabled' : ''}>
              ${ICONS.grid}<span>去搭配台</span>
            </button>
            <button type="button" class="btn-secondary !py-2 !px-2.5 text-xs touch-target ${sel.editPanel === 'season' ? 'border-[var(--primary)] text-[var(--primary)]' : ''}" data-action="batch-open-season" ${count === 0 ? 'disabled' : ''}>
              改季节
            </button>
            <button type="button" class="btn-secondary !py-2 !px-2.5 text-xs touch-target ${sel.editPanel === 'category' ? 'border-[var(--primary)] text-[var(--primary)]' : ''}" data-action="batch-open-category" ${count === 0 ? 'disabled' : ''}>
              改分类
            </button>
          ` : `
            <button type="button" class="btn-secondary flex-1 !py-2 !px-2.5 text-xs touch-target" data-action="batch-wear-outfits" ${count === 0 ? 'disabled' : ''}>
              批量穿 +1
            </button>
            <button type="button" class="btn-secondary !py-2 !px-2.5 text-xs touch-target ${sel.editPanel === 'season' ? 'border-[var(--primary)] text-[var(--primary)]' : ''}" data-action="batch-open-season" ${count === 0 ? 'disabled' : ''}>
              改季节
            </button>
          `}
          <button type="button" class="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold border border-[var(--error)] text-[var(--error)] bg-[var(--card)] hover:bg-[var(--error)] hover:text-white transition-colors touch-target disabled:opacity-40" data-action="batch-ask-delete" ${count === 0 ? 'disabled' : ''}>
            ${ICONS.trash}<span>删除${count > 0 ? ` (${count})` : ''}</span>
          </button>
        </div>
      `}
    </div>
  `;
}

// ---------- View Renderers ----------

function renderItemCard(item) {
  const linkedCount = getLinkedOutfitsForItem(item.id).length;
  const imgSrc = getItemVisualSrc(item);
  const cpw = item.price ? Math.round(item.price / Math.max(1, item.wearCount || 0)) : null;
  const selecting = isSelectionActive('items');
  const selected = isCardSelected('items', item.id);

  return `
    <article class="garment-card selectable-card ${selected ? 'is-selected' : ''} rounded-xl overflow-hidden flex flex-col cursor-pointer group" data-longpress-kind="items" data-longpress-id="${uiEsc(item.id)}" data-action="${selecting ? 'toggle-select-card' : 'open-item'}" data-kind="items" data-id="${uiEsc(item.id)}">
      <div class="card-img-frame relative aspect-[4/5] studio-frame flex items-center justify-center p-2.5 sm:p-3 overflow-hidden">
        <img src="${uiEsc(imgSrc)}" alt="${uiEsc(item.name)}" class="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.03]" loading="lazy" draggable="false" />
        <div class="absolute top-2 left-2 flex items-center gap-1">
          <span class="card-badge-compact inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium pill-surface border border-[var(--border)] text-[var(--foreground)] backdrop-blur-sm">
            ${uiEsc(item.category)}
          </span>
        </div>
        ${selecting ? `
          <div class="absolute top-2 right-2">
            <span class="select-check-badge ${selected ? 'is-checked' : ''}" aria-hidden="true">${ICONS.check}</span>
          </div>
        ` : `
          <div class="absolute top-2 right-2">
            <span class="card-badge-compact inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${linkedCount > 0 ? 'pill-surface text-[var(--foreground)] border-[var(--border)]' : 'badge-soft-warning'} backdrop-blur-sm">
              ${ICONS.link}
              <span>${linkedCount > 0 ? `${linkedCount} 套` : '待搭'}</span>
            </span>
          </div>
          <div class="card-hover-actions absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium pill-surface border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]" data-action="ai-from-item" data-id="${uiEsc(item.id)}">
              AI 找搭子
            </button>
            <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium bg-[var(--primary)] text-[var(--primary-foreground)]" data-action="wear-item" data-id="${uiEsc(item.id)}">
              +1 穿
            </button>
          </div>
        `}
      </div>
      <div class="card-meta-pad p-2.5 sm:p-3 flex flex-col gap-1.5 flex-1">
        <div class="flex items-start justify-between gap-1.5">
          <h3 class="card-title text-xs sm:text-sm font-semibold text-[var(--foreground)] leading-snug truncate">${uiEsc(item.name)}</h3>
        </div>
        <div class="flex items-center justify-between gap-1.5 text-xs text-[var(--muted-foreground)]">
          <span class="inline-flex items-center gap-1 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0 border border-[var(--border)]" style="background:${uiEsc(item.color?.hex || '#999')}"></span>
            <span class="truncate">${uiEsc(item.color?.name || '中性色')}</span>
          </span>
          <span class="shrink-0 tabular-nums whitespace-nowrap">${item.wearCount || 0}次${cpw ? `·¥${cpw}` : ''}</span>
        </div>
        <div class="card-secondary-row flex flex-wrap items-center gap-1 pt-0.5">
          ${(item.seasons || []).map(s => `<span class="px-1.5 py-0.5 rounded text-xs bg-[var(--content,var(--background))] border border-[var(--border)] text-[var(--muted-foreground)]">${uiEsc(s)}</span>`).join('')}
          <span class="ml-auto text-xs text-[var(--muted-foreground)]">${uiEsc(item.style || '')}</span>
        </div>
      </div>
    </article>
  `;
}

function renderItemsGridContent() {
  if (appState.items.length === 0) {
    return `
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-8 sm:p-10 text-center space-y-3">
        <p class="text-base font-semibold text-[var(--foreground)]">你的电子衣橱已清空，等待导入个人衣物</p>
        <p class="text-xs sm:text-sm text-[var(--muted-foreground)] max-w-md mx-auto leading-relaxed">
          支持一键导入 Notion 导出压缩包（.zip / .csv，自动关联搭配与图片）、粘贴表格文本，或直接拍照 / 拖入单品照片智能识别建档。
        </p>
        <div class="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button type="button" class="btn-primary touch-target" data-action="open-upload" data-tab="notion">${ICONS.upload}<span>从 Notion 导入</span></button>
          <button type="button" class="btn-secondary touch-target" data-action="open-upload" data-tab="photo">${ICONS.camera}<span>拍照 / 识图添加</span></button>
          <button type="button" class="btn-secondary touch-target" data-action="open-settings">${ICONS.cloud}<span>云端同步设置</span></button>
        </div>
      </div>
    `;
  }

  const filtered = getFilteredItems();
  if (!filtered.length) {
    return `
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-10 text-center space-y-3">
        <p class="text-sm font-medium text-[var(--foreground)]">当前筛选条件下暂无单品</p>
        <p class="text-xs text-[var(--muted-foreground)]">可以清空搜索词，或直接拖入衣物图片让 AI 自动识别添加。</p>
        <div class="flex items-center justify-center gap-2 pt-2">
          <button type="button" class="btn-secondary" data-action="reset-item-filters">重置筛选</button>
          <button type="button" class="btn-primary" data-action="open-upload">${ICONS.upload}<span>识别新单品</span></button>
        </div>
      </div>
    `;
  }

  const cols = getGridColumns('items');
  const compact = isCompactGridDensity('items', cols);
  const gapRem = compact ? '0.5rem' : (cols <= 2 ? '0.9rem' : '0.75rem');
  const groups = groupItemsList(filtered, appState.itemFilters.groupBy);
  return groups.map(g => `
    <section class="space-y-3">
      ${appState.itemFilters.groupBy !== 'none' ? `
        <div class="flex items-center justify-between border-b border-[var(--border)] pb-2">
          <div class="flex items-center gap-2">
            <h2 class="text-sm font-semibold text-[var(--foreground)]">${uiEsc(g.title)}</h2>
            <span class="px-2 py-0.5 rounded-full text-xs bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)] tabular-nums">${g.items.length} 件</span>
          </div>
        </div>
      ` : ''}
      <div class="zoomable-grid ${compact ? 'zoom-density-compact' : ''}" style="--grid-cols:${cols};--grid-gap:${gapRem};">
        ${g.items.map(renderItemCard).join('')}
      </div>
    </section>
  `).join('');
}

function renderItemsView() {
  const f = appState.itemFilters;
  const totalCount = appState.items.length;
  const unlinkedCount = appState.items.filter(i => getLinkedOutfitsForItem(i.id).length === 0).length;
  const selecting = isSelectionActive('items');

  return `
    <div class="space-y-4">
      <!-- Filter & Grouping Bar -->
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-3 sm:p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
            ${['全部', ...CATEGORIES].map(cat => `
              <button type="button" class="chip-btn ${f.category === cat ? 'is-active' : ''}" data-action="item-cat" data-val="${uiEsc(cat)}">${uiEsc(cat)}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-2 shrink-0 ml-auto">
            <span class="text-xs text-[var(--muted-foreground)] tabular-nums hidden xs:inline sm:inline">共 ${totalCount} 件${unlinkedCount ? ` · ${unlinkedCount} 待搭` : ''}</span>
            ${totalCount > 0 ? `
              <button type="button" class="btn-secondary !py-1 !px-2.5 text-xs ${selecting ? 'border-[var(--primary)] text-[var(--primary)] font-semibold' : ''}" data-action="toggle-selection-mode" data-kind="items" title="长按任意单品卡片也可快速进入多选">
                ${selecting ? '退出多选' : '多选'}
              </button>
            ` : ''}
            ${renderZoomStepper('items')}
            <button type="button" id="btn-mobile-filters" class="sm:hidden btn-secondary !py-1.5 !px-2.5" data-action="toggle-mobile-filters">
              ${ICONS.filter}<span>筛选</span>
            </button>
          </div>
        </div>

        <div class="${appState.mobileFiltersOpen ? 'flex' : 'hidden'} sm:flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[var(--border)]">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-xs text-[var(--muted-foreground)] mr-1">季节</span>
            ${['四季', ...SEASONS].map(s => `
              <button type="button" class="chip-btn ${f.season === s ? 'is-active' : ''}" data-action="item-season" data-val="${uiEsc(s)}">${uiEsc(s)}</button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--content,var(--background))] p-0.5">
              ${[
                ['none', '平铺'],
                ['category', '按分类'],
                ['season', '按季节'],
                ['color', '按色系'],
              ].map(([key, label]) => `
                <button type="button" class="px-2.5 py-1 rounded-md text-xs transition-colors ${f.groupBy === key ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}" data-action="item-group" data-val="${key}">${label}</button>
              `).join('')}
            </div>

            <select id="item-sort-select" class="field-input !w-auto !py-1.5 text-xs" data-action="item-sort">
              <option value="recent" ${f.sortBy === 'recent' ? 'selected' : ''}>最近入库</option>
              <option value="wearCount" ${f.sortBy === 'wearCount' ? 'selected' : ''}>穿着次数最多</option>
              <option value="cpw" ${f.sortBy === 'cpw' ? 'selected' : ''}>单次成本最低</option>
              <option value="linked" ${f.sortBy === 'linked' ? 'selected' : ''}>关联搭配最多</option>
            </select>

            <div class="relative flex-1 sm:w-44 min-w-[140px]">
              <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] pointer-events-none">${ICONS.search}</span>
              <input id="item-search-input" type="search" value="${uiEsc(f.search)}" placeholder="搜单品 / 颜色 / 面料..." class="field-input !pl-8 !py-1.5 text-xs" />
            </div>
          </div>
        </div>
      </div>

      <div id="items-grid-region" data-pinch-grid="items" class="space-y-6">
        ${renderItemsGridContent()}
      </div>
    </div>
  `;
}

function renderOutfitCollage(items) {
  const show = items.slice(0, 4);
  if (show.length === 0) {
    return `<div class="h-full flex items-center justify-center text-xs text-[var(--muted-foreground)]">暂无单品</div>`;
  }
  if (show.length === 1) {
    return `<img src="${uiEsc(getItemVisualSrc(show[0]))}" alt="${uiEsc(show[0].name)}" class="w-full h-full object-contain p-3" />`;
  }
  if (show.length === 2) {
    return `
      <div class="grid grid-cols-2 gap-1.5 w-full h-full p-2">
        ${show.map(it => `<div class="flex items-center justify-center overflow-hidden"><img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="w-full h-full object-contain" /></div>`).join('')}
      </div>
    `;
  }
  return `
    <div class="grid grid-cols-2 grid-rows-2 gap-1.5 w-full h-full p-2">
      ${show.map(it => `<div class="flex items-center justify-center overflow-hidden"><img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="w-full h-full object-contain" /></div>`).join('')}
    </div>
  `;
}

function renderOutfitCard(outfit) {
  const items = getOutfitItems(outfit);
  const avgTemp = outfit.tempRange ? Math.round((outfit.tempRange[0] + outfit.tempRange[1]) / 2) : 18;
  const evalRes = scoreOutfit(items, { temperature: avgTemp, occasion: outfit.occasion });
  const hasLook = Boolean(outfit.imageDataUrl);
  const showLook = hasLook && appState.outfitViewMode[outfit.id] !== 'collage';
  const isGenerating = Boolean(appState.generatingLookIds[outfit.id]);
  const selecting = isSelectionActive('outfits');
  const selected = isCardSelected('outfits', outfit.id);

  return `
    <article class="garment-card selectable-card ${selected ? 'is-selected' : ''} rounded-xl overflow-hidden flex flex-col group ${selecting ? 'cursor-pointer' : ''}" data-longpress-kind="outfits" data-longpress-id="${uiEsc(outfit.id)}" ${selecting ? `data-action="toggle-select-card" data-kind="outfits" data-id="${uiEsc(outfit.id)}"` : ''}>
      <div class="relative aspect-[4/5] studio-frame cursor-pointer overflow-hidden flex items-center justify-center" ${selecting ? '' : `data-action="open-outfit" data-id="${uiEsc(outfit.id)}"`}>
        ${showLook ? `
          <img src="${uiEsc(outfit.imageDataUrl)}" alt="${uiEsc(outfit.name)}" class="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.02]" loading="lazy" draggable="false" />
        ` : renderOutfitCollage(items)}
        <div class="absolute top-2 left-2 flex items-center gap-1">
          <span class="card-badge-compact px-2 py-0.5 rounded-full text-xs font-semibold pill-surface border border-[var(--border)] text-[var(--foreground)] tabular-nums backdrop-blur-sm">
            AI ${evalRes.total}分
          </span>
          ${hasLook ? `
            <span class="card-badge-compact px-2 py-0.5 rounded-full text-[11px] font-medium pill-surface border border-[var(--border)] text-[var(--primary)] backdrop-blur-sm">
              ${outfit.aiGeneratedLook ? 'AI Look' : 'Look 实拍'}
            </span>
          ` : ''}
        </div>
        ${selecting ? `
          <div class="absolute top-2 right-2">
            <span class="select-check-badge ${selected ? 'is-checked' : ''}" aria-hidden="true">${ICONS.check}</span>
          </div>
        ` : `
          <div class="card-secondary-row absolute top-2 right-2">
            <span class="card-badge-compact px-2 py-0.5 rounded-full text-xs pill-surface border border-[var(--border)] text-[var(--muted-foreground)] backdrop-blur-sm">
              ${uiEsc(outfit.occasion || '通勤')}
            </span>
          </div>
          <div class="card-hover-actions absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5">
            ${hasLook ? `
              <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium pill-surface border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] backdrop-blur-sm" data-action="open-lightbox" data-outfit-id="${uiEsc(outfit.id)}" title="查看超清大图">
                高清大图
              </button>
              <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium pill-surface border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] backdrop-blur-sm" data-action="toggle-outfit-view" data-id="${uiEsc(outfit.id)}">
                ${showLook ? '单品拼图' : '看 Look 图'}
              </button>
            ` : `
              <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium pill-surface border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] backdrop-blur-sm inline-flex items-center gap-1" data-action="generate-outfit-look" data-id="${uiEsc(outfit.id)}" ${isGenerating ? 'disabled' : ''}>
                ${ICONS.sparkles}
                <span>${isGenerating ? 'AI 生成中…' : 'AI 生成 Look'}</span>
              </button>
              <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium pill-surface border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] backdrop-blur-sm" data-action="trigger-outfit-photo" data-id="${uiEsc(outfit.id)}">
                上传 Look
              </button>
            `}
          </div>
        `}
      </div>

      <div class="card-meta-pad p-3 sm:p-3.5 flex flex-col gap-2 flex-1">
        <div class="flex items-start justify-between gap-2 cursor-pointer" ${selecting ? '' : `data-action="open-outfit" data-id="${uiEsc(outfit.id)}"`}>
          <div class="min-w-0">
            <h3 class="card-title text-sm font-semibold text-[var(--foreground)] leading-snug truncate">${uiEsc(outfit.name)}</h3>
            <p class="text-[11px] sm:text-xs text-[var(--muted-foreground)] mt-0.5 truncate">
              ${(outfit.seasons || []).join('·')} · ${outfit.tempRange ? `${outfit.tempRange[0]}~${outfit.tempRange[1]}°C` : '四季'} · ${uiEsc(outfit.style || '')}
            </p>
          </div>
          <span class="card-secondary-row text-xs text-[var(--muted-foreground)] shrink-0 tabular-nums">穿 ${outfit.wearCount || 0} 次</span>
        </div>

        <!-- Clickable linked item chips (Bidirectional Link!) -->
        <div class="card-secondary-row flex flex-wrap gap-1.5">
          ${items.map(it => `
            <button type="button" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-[var(--content,var(--background))] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] transition-colors max-w-[145px]" ${selecting ? 'disabled' : `data-action="open-item" data-id="${uiEsc(it.id)}"`} title="点击查看单品详情">
              <span class="w-2 h-2 rounded-full shrink-0" style="background:${uiEsc(it.color?.hex || '#888')}"></span>
              <span class="truncate">${uiEsc(it.name)}</span>
            </button>
          `).join('')}
        </div>

        ${selecting ? '' : `
          <div class="card-secondary-row mt-auto pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2">
            <button type="button" class="btn-secondary !py-1.5 !px-2.5" data-action="open-outfit" data-id="${uiEsc(outfit.id)}">查看细节</button>
            <button type="button" class="btn-primary !py-1.5 !px-3" data-action="wear-outfit" data-id="${uiEsc(outfit.id)}">今日穿这套 (+1)</button>
          </div>
        `}
      </div>
    </article>
  `;
}

function renderOutfitsGridContent() {
  const filtered = getFilteredOutfits();
  if (!filtered.length) {
    if (appState.outfits.length === 0) {
      return `
        <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-10 text-center space-y-3">
          <p class="text-sm font-medium text-[var(--foreground)]">搭配库暂无方案，先导入单品或从 Notion 同步搭配</p>
          <p class="text-xs text-[var(--muted-foreground)]">支持直接导入 Notion 搭配与关联单品表，或在搭配工作台与 AI 造型师中快速生成。</p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button type="button" class="btn-primary" data-action="open-upload" data-tab="notion">${ICONS.upload}<span>从 Notion 导入</span></button>
            <button type="button" class="btn-secondary" data-action="go-studio">打开搭配台</button>
            <button type="button" class="btn-secondary" data-action="go-ai">${ICONS.sparkles}<span>AI 生成搭配</span></button>
          </div>
        </div>
      `;
    }
    return `
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-10 text-center space-y-3">
        <p class="text-sm font-medium text-[var(--foreground)]">暂无符合条件的搭配方案</p>
        <p class="text-xs text-[var(--muted-foreground)]">去搭配工作台自由组合，或让 AI 造型师根据今天气温帮您生成。</p>
        <div class="flex items-center justify-center gap-2 pt-2">
          <button type="button" class="btn-secondary" data-action="go-studio">打开搭配台</button>
          <button type="button" class="btn-primary" data-action="go-ai">${ICONS.sparkles}<span>AI 生成搭配</span></button>
        </div>
      </div>
    `;
  }

  const cols = getGridColumns('outfits');
  const compact = isCompactGridDensity('outfits', cols);
  const gapRem = compact ? '0.55rem' : (cols <= 2 ? '0.95rem' : '0.85rem');
  const groups = groupOutfitsList(filtered, appState.outfitFilters.groupBy);
  return groups.map(g => `
    <section class="space-y-3">
      ${appState.outfitFilters.groupBy !== 'none' ? `
        <div class="flex items-center gap-2 border-b border-[var(--border)] pb-2">
          <h2 class="text-sm font-semibold text-[var(--foreground)]">${uiEsc(g.title)}</h2>
          <span class="px-2 py-0.5 rounded-full text-xs bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)] tabular-nums">${g.outfits.length} 套</span>
        </div>
      ` : ''}
      <div class="zoomable-grid ${compact ? 'zoom-density-compact' : ''}" style="--grid-cols:${cols};--grid-gap:${gapRem};">
        ${g.outfits.map(renderOutfitCard).join('')}
      </div>
    </section>
  `).join('');
}

function renderOutfitsView() {
  const f = appState.outfitFilters;
  const selecting = isSelectionActive('outfits');
  return `
    <div class="space-y-4">
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-3 sm:p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            <span class="text-xs text-[var(--muted-foreground)] mr-1 shrink-0">季节</span>
            ${['四季', ...SEASONS].map(s => `
              <button type="button" class="chip-btn ${f.season === s ? 'is-active' : ''}" data-action="outfit-season" data-val="${uiEsc(s)}">${uiEsc(s)}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-2 ml-auto shrink-0">
            <span class="text-xs text-[var(--muted-foreground)] tabular-nums hidden sm:inline">共 ${appState.outfits.length} 套</span>
            ${appState.outfits.length > 0 ? `
              <button type="button" class="btn-secondary !py-1 !px-2.5 text-xs ${selecting ? 'border-[var(--primary)] text-[var(--primary)] font-semibold' : ''}" data-action="toggle-selection-mode" data-kind="outfits" title="长按任意搭配卡片也可快速进入多选">
                ${selecting ? '退出多选' : '多选'}
              </button>
            ` : ''}
            ${renderZoomStepper('outfits')}
            <button type="button" class="btn-primary !py-1.5" data-action="new-studio-outfit">${ICONS.plus}<span>新建搭配</span></button>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[var(--border)]">
          <div class="flex flex-wrap items-center gap-2">
            <select class="field-input !w-auto !py-1.5 text-xs" data-action="outfit-occasion">
              <option value="全部场合">全部场合</option>
              ${OCCASIONS.map(occ => `<option value="${uiEsc(occ)}" ${f.occasion === occ ? 'selected' : ''}>${uiEsc(occ)}</option>`).join('')}
            </select>
            <select class="field-input !w-auto !py-1.5 text-xs" data-action="outfit-style">
              <option value="全部风格">全部风格</option>
              ${STYLES.map(st => `<option value="${uiEsc(st)}" ${f.style === st ? 'selected' : ''}>${uiEsc(st)}</option>`).join('')}
            </select>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--content,var(--background))] p-0.5">
              ${[
                ['none', '全部'],
                ['season', '按季节'],
                ['occasion', '按场合'],
                ['style', '按风格'],
              ].map(([key, label]) => `
                <button type="button" class="px-2.5 py-1 rounded-md text-xs transition-colors ${f.groupBy === key ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}" data-action="outfit-group" data-val="${key}">${label}</button>
              `).join('')}
            </div>
            <div class="relative flex-1 sm:w-44 min-w-[140px]">
              <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] pointer-events-none">${ICONS.search}</span>
              <input id="outfit-search-input" type="search" value="${uiEsc(f.search)}" placeholder="搜搭配名称或单品..." class="field-input !pl-8 !py-1.5 text-xs" />
            </div>
          </div>
        </div>
      </div>

      <div id="outfits-grid-region" data-pinch-grid="outfits" class="space-y-6">
        ${renderOutfitsGridContent()}
      </div>
    </div>
  `;
}

function renderStudioView() {
  const st = appState.studio;
  const order = { '外套': 1, '连衣裙': 2, '上装': 3, '下装': 4, '鞋履': 5, '包袋': 6, '配饰': 7 };
  const selectedItems = st.itemIds
    .map(id => getItemById(id))
    .filter(Boolean)
    .sort((a, b) => (order[a.category] || 9) - (order[b.category] || 9));

  const evalRes = scoreOutfit(selectedItems, {
    temperature: st.temperature,
    occasion: st.occasion,
    wardrobe: appState.items,
  });

  const pickerPool = appState.items.filter(it => {
    if (st.pickerCategory !== '全部' && it.category !== st.pickerCategory) return false;
    if (st.pickerSeason !== '四季' && !(it.seasons || []).includes(st.pickerSeason)) return false;
    return true;
  });

  const scoreTone = evalRes.total >= 85
    ? 'text-[var(--success)]'
    : (evalRes.total >= 70 ? 'text-[var(--primary)]' : 'text-[var(--warning)]');

  const lookOpts = st.lookOpts || DEFAULT_LOOK_OPTIONS;

  return `
    <div class="space-y-4">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 foldable-split-2">
        <!-- Left: Interactive Flat-Lay Canvas -->
        <div class="lg:col-span-7 foldable-left-6 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-semibold text-[var(--foreground)]">搭配画布 · 平铺预览</h2>
              <p class="text-xs text-[var(--muted-foreground)]">点击或拖入下方单品到画布，实时评估色彩与温控协调度</p>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" class="btn-secondary !py-1.5" data-action="studio-random">${ICONS.sparkles}<span>随机灵感</span></button>
              <button type="button" class="btn-secondary !py-1.5" data-action="studio-clear">清空</button>
            </div>
          </div>

          <div id="studio-drop-stage" class="studio-frame rounded-xl p-4 min-h-[280px] flex flex-col justify-center">
            ${selectedItems.length === 0 ? `
              <div class="text-center py-10 space-y-2">
                <p class="text-sm font-medium text-[var(--foreground)]">画布暂空</p>
                <p class="text-xs text-[var(--muted-foreground)]">从下方单品池点击任意衣物加入搭配</p>
              </div>
            ` : `
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                ${selectedItems.map(it => `
                  <div class="relative bg-[var(--card)] border border-[var(--border)] rounded-xl p-2 flex flex-col items-center gap-1.5">
                    <button type="button" class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[var(--content,var(--background))] border border-[var(--border)] flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--error)]" data-action="studio-toggle-item" data-id="${uiEsc(it.id)}" title="移出画布">
                      ${ICONS.close}
                    </button>
                    <div class="w-full h-28 flex items-center justify-center cursor-pointer" data-action="open-item" data-id="${uiEsc(it.id)}">
                      <img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="max-h-full max-w-full object-contain" />
                    </div>
                    <div class="w-full text-center">
                      <div class="text-xs font-medium text-[var(--foreground)] truncate">${uiEsc(it.name)}</div>
                      <div class="text-xs text-[var(--muted-foreground)]">${uiEsc(it.category)} · 保暖${it.warmth}</div>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>

        <!-- Right: Live AI Evaluation + Save Form -->
        <div class="lg:col-span-5 foldable-right-6 space-y-4">
          <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">AI 实时搭配评估</span>
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--content,var(--background))] border border-[var(--border)]">${uiEsc(evalRes.verdict)}</span>
              </div>
              <div class="text-2xl font-bold tabular-nums ${scoreTone}">${evalRes.total}<span class="text-xs font-normal text-[var(--muted-foreground)]"> / 100</span></div>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-1">
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>目标气温：<strong class="text-[var(--foreground)] tabular-nums">${st.temperature}°C</strong></span>
                <input type="range" min="-5" max="35" value="${st.temperature}" class="w-full accent-[var(--primary)]" data-action="studio-temp" />
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>穿着场合</span>
                <select class="field-input !py-1 text-xs" data-action="studio-occasion">
                  ${OCCASIONS.map(occ => `<option value="${uiEsc(occ)}" ${st.occasion === occ ? 'selected' : ''}>${uiEsc(occ)}</option>`).join('')}
                </select>
              </label>
            </div>

            <!-- 4-axis breakdown -->
            <div class="grid grid-cols-4 gap-2 pt-1">
              ${[
                ['色彩', evalRes.colorScore],
                ['温控', evalRes.thermalScore],
                ['风格', evalRes.styleScore],
                ['比例', evalRes.proportionScore],
              ].map(([lbl, val]) => `
                <div class="p-2 rounded-lg bg-[var(--content,var(--background))] border border-[var(--border)] text-center">
                  <div class="text-xs text-[var(--muted-foreground)]">${lbl}</div>
                  <div class="text-sm font-semibold tabular-nums text-[var(--foreground)]">${val}</div>
                </div>
              `).join('')}
            </div>

            <p class="text-xs leading-relaxed text-[var(--muted-foreground)]">${uiEsc(evalRes.feedback)}</p>

            ${evalRes.swapSuggestions.length > 0 ? `
              <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] flex items-center justify-between gap-2">
                <div class="text-xs min-w-0">
                  <div class="font-medium text-[var(--foreground)]">AI 提分建议 (+${evalRes.swapSuggestions[0].scoreDelta}分)</div>
                  <div class="text-[var(--muted-foreground)] truncate">将「${uiEsc(evalRes.swapSuggestions[0].removeItemName)}」换为「${uiEsc(evalRes.swapSuggestions[0].addItemName)}」</div>
                </div>
                <button type="button" class="btn-primary !py-1 !px-2.5 shrink-0" data-action="studio-apply-swap" data-remove="${uiEsc(evalRes.swapSuggestions[0].removeItemId)}" data-add="${uiEsc(evalRes.swapSuggestions[0].addItemId)}">采纳替换</button>
              </div>
            ` : ''}
          </div>

          <!-- Save Outfit Form + Look Generation Options -->
          <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-[var(--foreground)]">${st.editingOutfitId ? '更新搭配档案' : '保存到搭配库'}</h3>
              ${st.editingOutfitId ? `<button type="button" class="text-xs text-[var(--link)] hover:underline" data-action="studio-detach-edit">转为新建</button>` : ''}
            </div>
            <input id="studio-outfit-name" type="text" value="${uiEsc(st.name)}" placeholder="输入搭配名称（如：周二质感会议装）" class="field-input" />
            <div class="grid grid-cols-2 gap-2">
              <select class="field-input text-xs" data-action="studio-style">
                ${STYLES.map(s => `<option value="${uiEsc(s)}" ${st.style === s ? 'selected' : ''}>${uiEsc(s)}</option>`).join('')}
              </select>
              <div class="flex items-center gap-1">
                ${SEASONS.map(s => `
                  <button type="button" class="flex-1 py-1.5 rounded-lg text-xs border transition-colors ${st.seasons.includes(s) ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold' : 'bg-[var(--content,var(--background))] border-[var(--border)] text-[var(--muted-foreground)]'}" data-action="studio-season" data-val="${s}">${s}</button>
                `).join('')}
              </div>
            </div>
            <input id="studio-outfit-notes" type="text" value="${uiEsc(st.notes)}" placeholder="备注穿搭心得（可选）" class="field-input text-xs" />

            <!-- Studio Look Photo & Generation Options Section -->
            <div class="p-3 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[var(--foreground)]">搭配 Look 效果图 · 生成选项</span>
                ${st.imageDataUrl ? `<button type="button" class="text-[11px] text-[var(--error)] hover:underline" data-action="clear-studio-photo">清除照片</button>` : ''}
              </div>

              ${st.imageDataUrl ? `
                <div class="relative aspect-[3/4] max-h-56 mx-auto studio-frame rounded-lg overflow-hidden flex items-center justify-center cursor-zoom-in" data-action="open-lightbox" data-studio-look="1" title="点击放大查看超清图">
                  <img src="${uiEsc(st.imageDataUrl)}" alt="搭配 Look 预览" class="w-full h-full object-contain" />
                  <span class="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium pill-surface border border-[var(--border)] text-[var(--primary)]">${st.aiGeneratedLook ? 'AI Look' : '实拍 Look'}</span>
                </div>
              ` : ''}

              <div class="space-y-2">
                <div class="space-y-1">
                  <span class="text-[11px] text-[var(--muted-foreground)]">AI Look 风格</span>
                  <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    ${LOOK_STYLE_PRESETS.map(p => `
                      <button type="button" class="chip-btn !py-1 !px-2.5 !text-[11px] ${lookOpts.stylePreset === p.id ? 'is-active' : ''}" data-action="studio-look-style" data-val="${uiEsc(p.id)}">${uiEsc(p.label)}</button>
                    `).join('')}
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <label class="text-[11px] text-[var(--muted-foreground)] space-y-1">
                    <span>场景与光线</span>
                    <select class="field-input !py-1 text-xs" data-action="studio-look-scene">
                      ${LOOK_SCENE_PRESETS.map(p => `<option value="${uiEsc(p.id)}" ${lookOpts.scenePreset === p.id ? 'selected' : ''}>${uiEsc(p.label)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="text-[11px] text-[var(--muted-foreground)] space-y-1">
                    <span>构图景别</span>
                    <select class="field-input !py-1 text-xs" data-action="studio-look-framing">
                      ${LOOK_FRAMING_PRESETS.map(p => `<option value="${uiEsc(p.id)}" ${lookOpts.framingPreset === p.id ? 'selected' : ''}>${uiEsc(p.label)}</option>`).join('')}
                    </select>
                  </label>
                </div>

                <input id="studio-look-custom" type="text" value="${uiEsc(lookOpts.customPrompt || '')}" placeholder="自定义画面微调（可选，如：背黑色托特包、自然站姿）" class="field-input !py-1.5 text-xs" />

                <label class="flex items-center gap-2 text-[11px] text-[var(--muted-foreground)] cursor-pointer pt-0.5">
                  <input type="checkbox" ${st.autoGenerateOnSave ? 'checked' : ''} class="accent-[var(--primary)]" data-action="studio-auto-look-save" />
                  <span>保存搭配时若尚未配图，自动按上述选项 AI 生成 Look</span>
                </label>
              </div>

              <div class="grid grid-cols-2 gap-2 pt-0.5">
                <button type="button" class="btn-secondary justify-center !py-1.5 text-xs touch-target" data-action="trigger-studio-photo">
                  ${ICONS.camera}
                  <span>${st.imageDataUrl ? '更换 Look 图' : '上传 Look 图'}</span>
                </button>
                <button type="button" class="btn-primary justify-center !py-1.5 text-xs touch-target" data-action="generate-studio-look" ${st.lookBusy ? 'disabled' : ''}>
                  ${ICONS.sparkles}
                  <span>${st.lookBusy ? 'AI 生成中…' : (st.imageDataUrl ? '重新生成 Look' : 'AI 生成 Look')}</span>
                </button>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-[var(--muted-foreground)]">
                <button type="button" class="text-[var(--link)] hover:underline font-medium" data-action="open-image-api-settings">
                  ${appState.imageApiConfig?.apiKey && appState.imageApiConfig?.provider === 'hunyuan_v35'
                    ? `生图引擎：混元 ${(appState.imageApiConfig.resolution || '2k').toUpperCase()}（切换）`
                    : '配置混元 3.5 生图接口 →'}
                </button>
                <button type="button" class="hover:text-[var(--foreground)] underline-offset-2 hover:underline" data-action="copy-studio-look-prompt">
                  复制 Look 提示词
                </button>
              </div>
            </div>

            <button type="button" class="btn-primary w-full py-2.5 touch-target" data-action="studio-save">${st.editingOutfitId ? '保存修改到搭配库' : '保存至搭配库并建立关联'}</button>
          </div>
        </div>
      </div>

      <!-- Picker Pool -->
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            <span class="text-xs font-semibold text-[var(--foreground)] mr-1 shrink-0">从单品库挑选：</span>
            ${['全部', ...CATEGORIES].map(cat => `
              <button type="button" class="chip-btn ${st.pickerCategory === cat ? 'is-active' : ''}" data-action="picker-cat" data-val="${uiEsc(cat)}">${uiEsc(cat)}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-1">
            ${['四季', ...SEASONS].map(s => `
              <button type="button" class="chip-btn ${st.pickerSeason === s ? 'is-active' : ''}" data-action="picker-season" data-val="${uiEsc(s)}">${uiEsc(s)}</button>
            `).join('')}
          </div>
        </div>

        <div class="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2.5">
          ${pickerPool.map(it => {
            const active = st.itemIds.includes(it.id);
            return `
              <button type="button" draggable="true" data-studio-drag="${uiEsc(it.id)}" data-action="studio-toggle-item" data-id="${uiEsc(it.id)}" class="text-left rounded-xl p-2 border transition-all flex flex-col gap-1.5 ${active ? 'border-[var(--primary)] bg-[var(--content,var(--background))] ring-1 ring-[var(--primary)]' : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)]'}">
                <div class="relative aspect-square studio-frame rounded-lg overflow-hidden flex items-center justify-center p-1">
                  <img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="w-full h-full object-contain" />
                  ${active ? `<span class="absolute top-1 right-1 w-5 h-5 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center">${ICONS.check}</span>` : ''}
                </div>
                <div class="text-xs font-medium text-[var(--foreground)] truncate w-full">${uiEsc(it.name)}</div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderAiView() {
  const sub = appState.ai.subTab;
  const subNav = [
    ['recommend', '每日推荐'],
    ['chat', '造型对话'],
    ['packing', '胶囊旅行打包'],
    ['audit', '衣橱健康体检'],
    ['purchase', '买前测搭顾问'],
  ];

  let bodyHtml = '';

  if (sub === 'recommend') {
    const r = appState.ai.recOpts;
    const aiLookOpts = appState.ai.lookOpts || DEFAULT_LOOK_OPTIONS;
    if (!appState.ai.recResults.length) {
      appState.ai.recResults = generateSmartOutfits(appState.items, r);
    }
    const batchBusy = Boolean(appState.ai.batchLookBusy);
    bodyHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 foldable-split-2">
        <div class="lg:col-span-4 foldable-left-5 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3 h-fit">
          <h3 class="text-sm font-semibold text-[var(--foreground)]">设定今日穿着情境</h3>
          <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
            <span>气温：<strong class="text-[var(--foreground)] tabular-nums">${r.temperature}°C</strong></span>
            <input type="range" min="-5" max="35" value="${r.temperature}" class="w-full accent-[var(--primary)]" data-action="ai-rec-temp" />
          </label>
          <div class="space-y-1">
            <span class="text-xs text-[var(--muted-foreground)]">天气状况</span>
            <div class="flex flex-wrap gap-1.5">
              ${['晴朗', '阴天', '大风', '雨雪'].map(w => `
                <button type="button" class="chip-btn ${r.weather === w ? 'is-active' : ''}" data-action="ai-rec-weather" data-val="${w}">${w}</button>
              `).join('')}
            </div>
          </div>
          <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
            <span>场合</span>
            <select class="field-input text-xs" data-action="ai-rec-occasion">
              ${OCCASIONS.map(o => `<option value="${uiEsc(o)}" ${r.occasion === o ? 'selected' : ''}>${uiEsc(o)}</option>`).join('')}
            </select>
          </label>
          <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
            <span>指定必须包含的单品（围绕它搭）</span>
            <select class="field-input text-xs" data-action="ai-rec-must">
              <option value="">不限，全衣橱自动优选</option>
              ${appState.items.map(it => `<option value="${uiEsc(it.id)}" ${r.mustIncludeItemId === it.id ? 'selected' : ''}>${uiEsc(it.name)} (${uiEsc(it.category)})</option>`).join('')}
            </select>
          </label>
          <label class="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer pt-1">
            <input type="checkbox" ${r.prioritizeUnderworn ? 'checked' : ''} class="accent-[var(--primary)]" data-action="ai-rec-underworn" />
            <span>优先激活低频 / 闲置单品</span>
          </label>

          <!-- AI Look Style Options for 3-Look Generation -->
          <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-2">
            <div class="text-[11px] font-semibold text-[var(--foreground)]">AI Look 效果图风格</div>
            <div class="grid grid-cols-2 gap-1.5">
              <select class="field-input !py-1 text-xs" data-action="ai-look-style">
                ${LOOK_STYLE_PRESETS.map(p => `<option value="${uiEsc(p.id)}" ${aiLookOpts.stylePreset === p.id ? 'selected' : ''}>${uiEsc(p.label)}</option>`).join('')}
              </select>
              <select class="field-input !py-1 text-xs" data-action="ai-look-scene">
                ${LOOK_SCENE_PRESETS.map(p => `<option value="${uiEsc(p.id)}" ${aiLookOpts.scenePreset === p.id ? 'selected' : ''}>${uiEsc(p.label)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="space-y-2 pt-1">
            <button type="button" class="btn-primary w-full py-2.5 touch-target" data-action="ai-generate-three-looks" ${batchBusy ? 'disabled' : ''}>
              ${ICONS.sparkles}
              <span>${batchBusy ? `并行生成 3 套 Look (${appState.ai.batchLookDone}/${appState.ai.batchLookTotal})…` : 'AI 快速生成 3 套 Look'}</span>
            </button>
            <button type="button" class="btn-secondary w-full py-2 touch-target" data-action="ai-run-recommend" ${batchBusy ? 'disabled' : ''}>
              <span>换一批 3 套搭配方案</span>
            </button>
          </div>
        </div>

        <div class="lg:col-span-8 foldable-right-7 space-y-3">
          ${appState.ai.recResults.length === 0 ? `
            <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-8 text-center text-xs text-[var(--muted-foreground)]">当前条件暂未匹配到完整组合，可放宽指定单品或温度范围试试。</div>
          ` : appState.ai.recResults.map((rec, idx) => {
            const isGen = Boolean(appState.ai.generatingRecIdx[idx]);
            const hasLook = Boolean(rec.imageDataUrl);
            return `
            <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] shrink-0">方案 ${idx + 1}</span>
                  <h4 class="text-sm font-semibold text-[var(--foreground)] truncate">${uiEsc(rec.name)}</h4>
                </div>
                <span class="text-xs font-semibold text-[var(--success)] tabular-nums shrink-0">匹配度 ${rec.score.total} 分 · ${uiEsc(rec.score.verdict)}</span>
              </div>

              <div class="${hasLook || isGen ? 'grid grid-cols-1 sm:grid-cols-12 gap-3 items-start' : ''}">
                ${hasLook || isGen ? `
                  <div class="sm:col-span-4">
                    <div class="relative aspect-[3/4] studio-frame rounded-xl overflow-hidden flex items-center justify-center ${hasLook ? 'cursor-zoom-in' : ''}" ${hasLook ? `data-action="open-lightbox" data-rec-idx="${idx}" title="点击查看高清 Look 大图"` : ''}>
                      ${hasLook ? `
                        <img src="${uiEsc(rec.imageDataUrl)}" alt="${uiEsc(rec.name)} AI Look" class="w-full h-full object-contain" />
                        <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-medium pill-surface border border-[var(--border)] text-[var(--primary)]">AI Look</span>
                      ` : `
                        <div class="text-center p-4 space-y-1.5">
                          <div class="text-xs font-semibold text-[var(--primary)] animate-pulse">AI 正在绘制 Look…</div>
                          <div class="text-[11px] text-[var(--muted-foreground)]">基于你的 ${rec.items.length} 件真实单品</div>
                        </div>
                      `}
                    </div>
                  </div>
                ` : ''}

                <div class="${hasLook || isGen ? 'sm:col-span-8' : ''} space-y-2">
                  <div class="grid grid-cols-3 ${hasLook || isGen ? 'sm:grid-cols-3' : 'sm:grid-cols-5'} gap-2">
                    ${rec.items.map(it => `
                      <div class="rounded-xl p-2 bg-[var(--content,var(--background))] border border-[var(--border)] text-center cursor-pointer hover:border-[var(--primary)]" data-action="open-item" data-id="${uiEsc(it.id)}">
                        <div class="h-20 flex items-center justify-center"><img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="max-h-full max-w-full object-contain" /></div>
                        <div class="text-xs font-medium text-[var(--foreground)] truncate mt-1">${uiEsc(it.name)}</div>
                      </div>
                    `).join('')}
                  </div>
                  ${rec.lookError ? `<p class="text-[11px] text-[var(--error)]">Look 生成提示：${uiEsc(rec.lookError)}</p>` : ''}
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                <p class="text-xs text-[var(--muted-foreground)] flex-1 min-w-[180px]">${uiEsc(rec.score.feedback)}</p>
                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <button type="button" class="btn-secondary !py-1.5" data-action="ai-gen-rec-look" data-idx="${idx}" ${isGen ? 'disabled' : ''}>
                    ${ICONS.sparkles}
                    <span>${isGen ? '生成中…' : (hasLook ? '重生成 Look' : '生成这套 Look')}</span>
                  </button>
                  <button type="button" class="btn-secondary !py-1.5" data-action="copy-rec-look-prompt" data-idx="${idx}">复制提示词</button>
                  <button type="button" class="btn-secondary !py-1.5" data-action="ai-to-studio" data-idx="${idx}">工作台微调</button>
                  <button type="button" class="btn-primary !py-1.5" data-action="ai-save-rec" data-idx="${idx}">${hasLook ? '带 Look 存入搭配库' : '存入搭配库'}</button>
                </div>
              </div>
            </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  } else if (sub === 'chat') {
    const quickPrompts = [
      '明天 8 度下雨见客户穿什么？',
      '帮我规划 5 天差旅极简胶囊行李',
      '做一次衣橱体检，我最缺什么？',
      '围绕勃艮第酒红真丝吊带连衣裙怎么搭？',
    ];
    bodyHtml = `
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-4">
        <div class="flex flex-wrap items-center gap-1.5 pb-3 border-b border-[var(--border)]">
          <span class="text-xs text-[var(--muted-foreground)] mr-1">试试提问：</span>
          ${quickPrompts.map(qp => `
            <button type="button" class="chip-btn" data-action="ai-quick-prompt" data-val="${uiEsc(qp)}">${uiEsc(qp)}</button>
          `).join('')}
        </div>

        <div id="ai-chat-scroll" class="space-y-4 max-h-[460px] overflow-y-auto pr-1">
          ${appState.ai.chatHistory.map((msg, mIdx) => `
            <div class="flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}">
              <div class="max-w-[90%] sm:max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2.5 ${msg.role === 'user' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--content,var(--background))] border border-[var(--border)] text-[var(--foreground)]'}">
                <div class="whitespace-pre-wrap">${uiEsc(msg.text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</div>
                ${msg.aiModel ? `<div class="text-[11px] text-[var(--success)] font-medium">✦ 由 ${uiEsc(msg.aiModel)} 生成</div>` : ''}
                ${msg.aiError ? `<div class="text-[11px] text-[var(--warning)]">外部模型暂未响应（${uiEsc(msg.aiError)}），已使用本地引擎回答</div>` : ''}
                ${(msg.outfits || []).length > 0 ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    ${msg.outfits.map((o, oIdx) => `
                      <div class="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] space-y-2">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-semibold truncate">${uiEsc(o.name)}</span>
                          <span class="text-xs font-semibold text-[var(--success)] tabular-nums shrink-0">${o.score.total}分</span>
                        </div>
                        <div class="flex flex-wrap gap-1">
                          ${o.items.map(it => `<span class="px-1.5 py-0.5 rounded bg-[var(--content,var(--background))] border border-[var(--border)] text-xs truncate max-w-[120px] cursor-pointer" data-action="open-item" data-id="${uiEsc(it.id)}">${uiEsc(it.name)}</span>`).join('')}
                        </div>
                        <button type="button" class="btn-primary w-full !py-1 text-xs" data-action="chat-save-outfit" data-msg="${mIdx}" data-oidx="${oIdx}">存入搭配库</button>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>

        <form id="ai-chat-form" class="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
          <input id="ai-chat-input" type="text" value="${uiEsc(appState.ai.chatInput)}" placeholder="输入温度、场合、出差天数或单品名称..." class="field-input flex-1" ${appState.ai.chatBusy ? 'disabled' : ''} />
          <button type="submit" class="btn-primary py-2 px-4" ${appState.ai.chatBusy ? 'disabled' : ''}>${ICONS.send}<span>${appState.ai.chatBusy ? '思考中' : '发送'}</span></button>
        </form>
      </div>
    `;
  } else if (sub === 'packing') {
    const p = appState.ai.packingOpts;
    if (!appState.ai.packingResult) {
      appState.ai.packingResult = planCapsulePacking(appState.items, p);
    }
    const res = appState.ai.packingResult;
    bodyHtml = `
      <div class="space-y-4">
        <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 flex flex-wrap items-end gap-3">
          <label class="text-xs text-[var(--muted-foreground)] space-y-1">
            <span>出行天数 (${p.days}天)</span>
            <input type="number" min="2" max="10" value="${p.days}" class="field-input !w-24" data-action="pack-days" />
          </label>
          <label class="text-xs text-[var(--muted-foreground)] space-y-1">
            <span>最低温 (°C)</span>
            <input type="number" min="-10" max="35" value="${p.tempMin}" class="field-input !w-24" data-action="pack-tmin" />
          </label>
          <label class="text-xs text-[var(--muted-foreground)] space-y-1">
            <span>最高温 (°C)</span>
            <input type="number" min="-5" max="40" value="${p.tempMax}" class="field-input !w-24" data-action="pack-tmax" />
          </label>
          <label class="text-xs text-[var(--muted-foreground)] space-y-1">
            <span>主场景</span>
            <select class="field-input !w-auto" data-action="pack-occasion">
              ${OCCASIONS.map(o => `<option value="${uiEsc(o)}" ${p.occasion === o ? 'selected' : ''}>${uiEsc(o)}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="btn-primary py-2" data-action="ai-run-packing">${ICONS.sparkles}<span>重新计算胶囊方案</span></button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-[var(--foreground)]">极简打包清单 (${res.stats.itemCount} 件)</h3>
              <span class="px-2 py-0.5 rounded-full text-xs font-medium badge-soft-success">精简行李约 ${res.stats.luggageSavedPct}%</span>
            </div>
            <div class="space-y-2">
              ${res.capsuleItems.map(it => {
                const checked = Boolean(appState.ai.packingChecked[it.id]);
                return `
                  <label class="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] cursor-pointer">
                    <input type="checkbox" ${checked ? 'checked' : ''} class="accent-[var(--primary)]" data-action="pack-check" data-id="${uiEsc(it.id)}" />
                    <img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="w-9 h-9 object-contain shrink-0" />
                    <div class="min-w-0 flex-1">
                      <div class="text-xs font-medium text-[var(--foreground)] truncate ${checked ? 'line-through opacity-60' : ''}">${uiEsc(it.name)}</div>
                      <div class="text-xs text-[var(--muted-foreground)]">${uiEsc(it.category)} · ${uiEsc(it.color?.name || '')}</div>
                    </div>
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <div class="lg:col-span-7 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
            <h3 class="text-sm font-semibold text-[var(--foreground)]">${res.days} 天不重样行程穿搭</h3>
            <div class="space-y-2.5">
              ${res.dailyPlan.map((dp, idx) => `
                <div class="p-3 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="px-2 py-0.5 rounded text-xs font-semibold bg-[var(--primary)] text-[var(--primary-foreground)]">Day ${dp.day}</span>
                      <span class="text-xs font-semibold text-[var(--foreground)]">${uiEsc(dp.outfitName)}</span>
                    </div>
                    <button type="button" class="text-xs text-[var(--link)] hover:underline" data-action="pack-save-day" data-idx="${idx}">存入搭配库</button>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    ${dp.items.map(it => `
                      <span class="px-2 py-0.5 rounded-md text-xs bg-[var(--card)] border border-[var(--border)] cursor-pointer" data-action="open-item" data-id="${uiEsc(it.id)}">${uiEsc(it.name)}</span>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (sub === 'audit') {
    const audit = auditWardrobe(appState.items, appState.outfits);
    bodyHtml = `
      <div class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2">
            <div class="text-xs text-[var(--muted-foreground)]">衣橱结构健康度</div>
            <div class="text-3xl font-bold text-[var(--foreground)] tabular-nums">${audit.healthScore}<span class="text-xs font-normal text-[var(--muted-foreground)]"> / 100</span></div>
            <div class="text-xs text-[var(--muted-foreground)]">共 ${audit.totalItems} 件单品 · ${audit.totalOutfits} 套关联搭配</div>
          </div>

          <div class="md:col-span-2 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5">
            <div class="text-xs font-semibold text-[var(--foreground)]">真实衣橱色彩 DNA</div>
            <div class="h-3 w-full rounded-full overflow-hidden flex border border-[var(--border)]">
              ${audit.colorDna.map(c => `<div style="width:${c.pct}%;background:${uiEsc(c.sampleHex)}" title="${uiEsc(c.family)} ${c.pct}%"></div>`).join('')}
            </div>
            <div class="flex flex-wrap gap-3 pt-1">
              ${audit.colorDna.map(c => `
                <span class="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                  <span class="w-2.5 h-2.5 rounded-full border border-[var(--border)]" style="background:${uiEsc(c.sampleHex)}"></span>
                  <span>${uiEsc(c.family)} ${c.pct}% (${c.count})</span>
                </span>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- Idle Rescue -->
          <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-[var(--foreground)]">闲置 / 待关联单品预警</h3>
              <span class="text-xs text-[var(--muted-foreground)]">${audit.underwornItems.length} 件待唤醒</span>
            </div>
            ${audit.underwornItems.length === 0 ? `
              <p class="text-xs text-[var(--success)] py-4">太棒了！您的每件单品都有穿着记录与搭配关联。</p>
            ` : `
              <div class="space-y-2">
                ${audit.underwornItems.map(it => `
                  <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)]">
                    <div class="flex items-center gap-2.5 min-w-0 cursor-pointer" data-action="open-item" data-id="${uiEsc(it.id)}">
                      <img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="w-10 h-10 object-contain shrink-0" />
                      <div class="min-w-0">
                        <div class="text-xs font-semibold text-[var(--foreground)] truncate">${uiEsc(it.name)}</div>
                        <div class="text-xs text-[var(--warning)]">穿着 ${it.wearCount || 0} 次 · 关联 ${it.linkedCount} 套</div>
                      </div>
                    </div>
                    <button type="button" class="btn-primary !py-1.5 shrink-0" data-action="ai-from-item" data-id="${uiEsc(it.id)}">AI 立即救活</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <!-- High-leverage Gaps -->
          <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
            <h3 class="text-sm font-semibold text-[var(--foreground)]">AI 高杠杆补货建议</h3>
            <div class="space-y-2">
              ${audit.gaps.length === 0 ? `
                <p class="text-xs text-[var(--muted-foreground)]">当前四季结构已高度完整，暂无迫切缺口。</p>
              ` : audit.gaps.map((g, idx) => `
                <div class="p-3 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="w-3 h-3 rounded-full border border-[var(--border)] shrink-0" style="background:${uiEsc(g.color.hex)}"></span>
                      <span class="text-xs font-semibold text-[var(--foreground)] truncate">${uiEsc(g.name)}</span>
                    </div>
                    <p class="text-xs text-[var(--muted-foreground)] mt-0.5">${uiEsc(g.reason)}</p>
                  </div>
                  <button type="button" class="btn-secondary !py-1.5 shrink-0" data-action="audit-test-gap" data-idx="${idx}">模拟测搭</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (sub === 'purchase') {
    const pc = appState.ai.purchaseCandidate;
    if (!appState.ai.purchaseResult) {
      appState.ai.purchaseResult = simulatePurchase(appState.items, {
        name: pc.name,
        category: pc.category,
        subCategory: pc.subCategory,
        color: { name: pc.colorName, hex: pc.hex, family: pc.family, tone: 'neutral' },
        warmth: pc.warmth,
        style: pc.style,
        seasons: pc.seasons,
      });
    }
    const pr = appState.ai.purchaseResult;

    bodyHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-5 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-[var(--foreground)]">想买的新衣服信息</h3>
            <label for="purchase-image-input" class="btn-secondary !py-1 !px-2.5 cursor-pointer text-xs">
              ${ICONS.upload}<span>识图自动填入</span>
            </label>
          </div>
          <input id="purchase-name" type="text" value="${uiEsc(pc.name)}" placeholder="商品名（如：米白羊毛西装）" class="field-input" />
          <div class="grid grid-cols-2 gap-2">
            <select id="purchase-cat" class="field-input text-xs">
              ${CATEGORIES.map(c => `<option value="${uiEsc(c)}" ${pc.category === c ? 'selected' : ''}>${uiEsc(c)}</option>`).join('')}
            </select>
            <select id="purchase-family" class="field-input text-xs">
              ${COLOR_FAMILIES.map(cf => `<option value="${uiEsc(cf)}" ${pc.family === cf ? 'selected' : ''}>${uiEsc(cf)}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <label class="text-xs text-[var(--muted-foreground)] flex items-center gap-2">
              <span>颜色</span>
              <input id="purchase-hex" type="color" value="${uiEsc(pc.hex)}" class="w-8 h-8 rounded border border-[var(--border)] bg-transparent cursor-pointer" />
              <input id="purchase-color-name" type="text" value="${uiEsc(pc.colorName)}" class="field-input flex-1 text-xs" />
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>保暖度 (${pc.warmth}/5)</span>
              <input id="purchase-warmth" type="range" min="1" max="5" value="${pc.warmth}" class="w-full accent-[var(--primary)]" />
            </label>
          </div>
          <button type="button" class="btn-primary w-full py-2.5" data-action="run-purchase-sim">${ICONS.sparkles}<span>开始 AI 买前兼容性评估</span></button>
        </div>

        <div class="lg:col-span-7 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
            <h3 class="text-sm font-semibold text-[var(--foreground)]">${uiEsc(pr.verdict)}</h3>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold ${pr.redundancyRisk === '高' ? 'badge-soft-error' : (pr.redundancyRisk === '中' ? 'badge-soft-warning' : 'badge-soft-success')}">
              撞衫重复风险：${uiEsc(pr.redundancyRisk)}
            </span>
          </div>
          <p class="text-xs leading-relaxed text-[var(--muted-foreground)]">${uiEsc(pr.summary)}</p>
          ${pr.similarItem ? `
            <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] flex items-center justify-between text-xs">
              <span>衣橱中最接近现有款：<strong>${uiEsc(pr.similarItem.name)}</strong></span>
              <span class="text-[var(--muted-foreground)] tabular-nums">相似度 ${pr.similarityScore}%</span>
            </div>
          ` : ''}
          <div class="space-y-2">
            <div class="text-xs font-semibold text-[var(--foreground)]">入手后可立即与现有衣橱解锁 ${pr.unlockCount} 套高分造型：</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              ${pr.unlockedOutfits.map(uo => `
                <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-1.5">
                  <div class="flex items-center justify-between text-xs font-semibold">
                    <span class="truncate">${uiEsc(uo.name)}</span>
                    <span class="text-[var(--success)] tabular-nums shrink-0">${uo.score.total}分</span>
                  </div>
                  <div class="flex flex-wrap gap-1">
                    ${uo.items.map(it => `<span class="px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-xs">${uiEsc(it.name)}</span>`).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          ${subNav.map(([key, label]) => `
            <button type="button" class="chip-btn ${sub === key ? 'is-active' : ''}" data-action="ai-subtab" data-val="${key}">${label}</button>
          `).join('')}
        </div>
        ${renderAiStatusBanner(true)}
      </div>
      ${bodyHtml}
    </div>
  `;
}

function renderAiStatusBanner(compact = false) {
  const cfg = appState.apiConfig || {};
  const active = Boolean(cfg.enabled && cfg.apiKey);
  const label = active
    ? `${cfg.provider === 'gemini' ? 'Gemini' : 'AI'} 已启用 · ${cfg.model || 'gemini-3.8-flash'}`
    : '当前为本地引擎 · 点击配置 Gemini Key 解锁高精度识图与对话';
  if (compact) {
    const imgCfg = appState.imageApiConfig || {};
    const imgReady = Boolean((imgCfg.provider === 'hunyuan_v35' || imgCfg.provider === 'openai_image') && imgCfg.apiKey);
    const imgLabel = imgReady
      ? (imgCfg.provider === 'hunyuan_v35' ? `混元生图 · ${(imgCfg.resolution || '2k').toUpperCase()}` : `生图 · ${imgCfg.model || 'API'}`)
      : '配置混元生图';
    return `
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors ${active ? 'border-[var(--success)] text-[var(--success)] bg-[var(--card)]' : 'border-[var(--border)] text-[var(--muted-foreground)] bg-[var(--card)] hover:border-[var(--primary)] hover:text-[var(--foreground)]'}" data-action="open-gemini-settings">
          <span class="w-1.5 h-1.5 rounded-full ${active ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'}"></span>
          <span>${uiEsc(active ? `${cfg.provider === 'gemini' ? 'Gemini' : 'AI'} · ${cfg.model || 'gemini-3.8-flash'}` : '配置 Gemini Key')}</span>
        </button>
        <button type="button" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors ${imgReady ? 'border-[var(--success)] text-[var(--success)] bg-[var(--card)]' : 'border-[var(--border)] text-[var(--muted-foreground)] bg-[var(--card)] hover:border-[var(--primary)] hover:text-[var(--foreground)]'}" data-action="open-image-api-settings">
          <span class="w-1.5 h-1.5 rounded-full ${imgReady ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'}"></span>
          <span>${uiEsc(imgLabel)}</span>
        </button>
      </div>
    `;
  }
  return `
    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${active ? 'border-[var(--success)] bg-[var(--content,var(--background))] text-[var(--foreground)]' : 'border-[var(--border)] bg-[var(--content,var(--background))] text-[var(--muted-foreground)]'}">
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full shrink-0 ${active ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'}"></span>
        <span>${uiEsc(label)}</span>
      </div>
      <button type="button" class="text-[var(--link)] hover:underline font-medium shrink-0" data-action="open-gemini-settings">${active ? '修改 Gemini 配置' : '去配置 Gemini →'}</button>
    </div>
  `;
}

// ---------- Drawers & Modals ----------

function renderItemDrawer() {
  const item = getItemById(appState.selectedItemId);
  if (!item) return '';
  const linkedOutfits = getLinkedOutfitsForItem(item.id);
  const cpw = item.price ? Math.round(item.price / Math.max(1, item.wearCount || 0)) : null;
  const imgSrc = getItemVisualSrc(item);
  const hasCutout = Boolean(item.imageDataUrl && item.cutoutDataUrl && item.cutoutDataUrl !== item.imageDataUrl);

  return `
    <div class="drawer-backdrop">
      <div class="fixed inset-0" data-action="close-drawers" aria-hidden="true"></div>
      <aside class="drawer-scroll relative z-10 w-full max-w-lg h-full bg-[var(--card)] border-l border-[var(--border)] overflow-y-auto p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
          <h2 class="text-base font-semibold text-[var(--foreground)] truncate">单品档案 · ${uiEsc(item.name)}</h2>
          <button type="button" class="p-1.5 rounded-lg hover:bg-[var(--content,var(--background))]" data-action="close-drawers">${ICONS.close}</button>
        </div>

        <div class="relative aspect-[4/3] studio-frame ${item.useCutout ? 'cutout-checker' : ''} rounded-xl flex items-center justify-center p-4 overflow-hidden">
          <img src="${uiEsc(imgSrc)}" alt="${uiEsc(item.name)}" class="max-h-full max-w-full object-contain cursor-zoom-in" data-action="open-lightbox" data-item-id="${uiEsc(item.id)}" title="点击查看高清大图" />
          <button type="button" class="absolute bottom-2.5 left-2.5 px-2 py-1 rounded-lg text-[11px] pill-surface border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] backdrop-blur-sm" data-action="open-lightbox" data-item-id="${uiEsc(item.id)}">高清大图</button>
          ${hasCutout ? `
            <div class="absolute bottom-2.5 right-2.5 inline-flex rounded-lg border border-[var(--border)] pill-surface p-0.5">
              <button type="button" class="px-2 py-1 rounded text-xs ${item.useCutout ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold' : ''}" data-action="toggle-item-cutout" data-id="${uiEsc(item.id)}" data-val="1">智能抠图</button>
              <button type="button" class="px-2 py-1 rounded text-xs ${!item.useCutout ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold' : ''}" data-action="toggle-item-cutout" data-id="${uiEsc(item.id)}" data-val="0">原图</button>
            </div>
          ` : ''}
        </div>

        <!-- Quick Stats + Actions -->
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)]">
            <div class="text-xs text-[var(--muted-foreground)]">累计穿着</div>
            <div class="text-sm font-semibold tabular-nums">${item.wearCount || 0} 次</div>
          </div>
          <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)]">
            <div class="text-xs text-[var(--muted-foreground)]">关联搭配</div>
            <div class="text-sm font-semibold tabular-nums">${linkedOutfits.length} 套</div>
          </div>
          <div class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)]">
            <div class="text-xs text-[var(--muted-foreground)]">单次成本</div>
            <div class="text-sm font-semibold tabular-nums">${cpw ? `¥${cpw}` : '未填价格'}</div>
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-primary flex-1" data-action="wear-item" data-id="${uiEsc(item.id)}">今日穿这件 (+1)</button>
          <button type="button" class="btn-secondary flex-1" data-action="ai-from-item" data-id="${uiEsc(item.id)}">${ICONS.sparkles}<span>AI 搭 3 套</span></button>
          <button type="button" class="btn-secondary" data-action="studio-add-and-go" data-id="${uiEsc(item.id)}">去工作台搭配</button>
        </div>

        <!-- Bidirectional Linked Outfits -->
        <div class="space-y-2 pt-2 border-t border-[var(--border)]">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">关联的搭配方案 (${linkedOutfits.length})</h3>
          </div>
          ${linkedOutfits.length === 0 ? `
            <p class="text-xs text-[var(--muted-foreground)] p-3 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)]">这件单品还没有加入任何搭配，点击上方「AI 搭 3 套」或下方快速关联已有搭配。</p>
          ` : `
            <div class="space-y-2">
              ${linkedOutfits.map(o => `
                <button type="button" class="w-full text-left p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] hover:border-[var(--primary)] flex items-center justify-between gap-2 transition-colors" data-action="open-outfit" data-id="${uiEsc(o.id)}">
                  <div class="min-w-0">
                    <div class="text-xs font-semibold text-[var(--foreground)] truncate">${uiEsc(o.name)}</div>
                    <div class="text-xs text-[var(--muted-foreground)]">${(o.seasons || []).join('·')} · ${uiEsc(o.occasion)} · 含 ${o.itemIds.length} 件单品</div>
                  </div>
                  <span class="text-xs text-[var(--link)] shrink-0">查看搭配 →</span>
                </button>
              `).join('')}
            </div>
          `}
          ${(() => {
            const unlinkedOutfits = appState.outfits.filter(o => !(o.itemIds || []).includes(item.id));
            if (!unlinkedOutfits.length) return '';
            return `
              <select class="field-input !py-1.5 text-xs" data-action="item-link-to-outfit" data-item-id="${uiEsc(item.id)}">
                <option value="">+ 将这件单品快速关联到已有搭配…</option>
                ${unlinkedOutfits.map(o => `<option value="${uiEsc(o.id)}">${uiEsc(o.name)}（当前 ${o.itemIds.length} 件）</option>`).join('')}
              </select>
            `;
          })()}
        </div>

        <!-- Edit Metadata Form -->
        <form id="edit-item-form" class="space-y-3 pt-2 border-t border-[var(--border)]" data-id="${uiEsc(item.id)}">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">编辑属性档案</h3>
          <div class="grid grid-cols-2 gap-2.5">
            <label class="col-span-2 text-xs text-[var(--muted-foreground)] space-y-1">
              <span>单品名称</span>
              <input name="name" type="text" value="${uiEsc(item.name)}" class="field-input" required />
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>主分类</span>
              <select name="category" class="field-input text-xs">
                ${CATEGORIES.map(c => `<option value="${uiEsc(c)}" ${item.category === c ? 'selected' : ''}>${uiEsc(c)}</option>`).join('')}
              </select>
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>细分品类</span>
              <input name="subCategory" type="text" value="${uiEsc(item.subCategory || '')}" class="field-input text-xs" />
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>色系</span>
              <select name="colorFamily" class="field-input text-xs">
                ${COLOR_FAMILIES.map(f => `<option value="${uiEsc(f)}" ${item.color?.family === f ? 'selected' : ''}>${uiEsc(f)}</option>`).join('')}
              </select>
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>颜色名称 & 色值</span>
              <div class="flex items-center gap-1.5">
                <input name="colorHex" type="color" value="${uiEsc(item.color?.hex || '#888888')}" class="w-9 h-9 rounded border border-[var(--border)] bg-transparent cursor-pointer shrink-0" />
                <input name="colorName" type="text" value="${uiEsc(item.color?.name || '')}" class="field-input text-xs" />
              </div>
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>风格</span>
              <select name="style" class="field-input text-xs">
                ${STYLES.map(s => `<option value="${uiEsc(s)}" ${item.style === s ? 'selected' : ''}>${uiEsc(s)}</option>`).join('')}
              </select>
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>保暖度 (1薄~5厚)</span>
              <input name="warmth" type="number" min="1" max="5" value="${item.warmth || 2}" class="field-input text-xs" />
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>品牌</span>
              <input name="brand" type="text" value="${uiEsc(item.brand || '')}" class="field-input text-xs" />
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>购入价格 (¥)</span>
              <input name="price" type="number" min="0" value="${item.price || ''}" class="field-input text-xs" />
            </label>
          </div>
          <div class="space-y-1">
            <span class="text-xs text-[var(--muted-foreground)]">适用季节</span>
            <div class="flex gap-1.5">
              ${SEASONS.map(s => `
                <button type="button" class="flex-1 py-1.5 rounded-lg text-xs border transition-colors ${(item.seasons || []).includes(s) ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold' : 'bg-[var(--content,var(--background))] border-[var(--border)] text-[var(--muted-foreground)]'}" data-action="edit-item-season" data-id="${uiEsc(item.id)}" data-val="${s}">${s}</button>
              `).join('')}
            </div>
          </div>
          <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
            <span>备注心得</span>
            <textarea name="notes" rows="2" class="field-input text-xs">${uiEsc(item.notes || '')}</textarea>
          </label>
          <div class="flex items-center justify-between gap-2 pt-1">
            ${appState.confirmDeleteItemId === item.id ? `
              <div class="flex items-center gap-1.5">
                <button type="button" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--error)] text-white" data-action="confirm-delete-item" data-id="${uiEsc(item.id)}">确认删除${linkedOutfits.length ? `（同步清理 ${linkedOutfits.length} 套关联）` : ''}</button>
                <button type="button" class="btn-secondary !py-1.5" data-action="cancel-delete-item">取消</button>
              </div>
            ` : `
              <button type="button" class="text-xs text-[var(--error)] hover:underline inline-flex items-center gap-1" data-action="ask-delete-item" data-id="${uiEsc(item.id)}">${ICONS.trash}<span>删除单品</span></button>
            `}
            <button type="submit" class="btn-primary">保存修改</button>
          </div>
        </form>
      </aside>
    </div>
  `;
}

function renderOutfitDrawerItemPickerGrid(outfit) {
  const ed = appState.outfitEditor;
  const q = (ed.search || '').trim().toLowerCase();
  const cat = ed.category || '全部';
  const linkedSet = new Set(outfit.itemIds || []);
  const swappingId = ed.swappingItemId || '';

  const filtered = appState.items.filter(it => {
    if (cat !== '全部' && it.category !== cat) return false;
    if (q) {
      const hay = `${it.name} ${it.category} ${it.subCategory || ''} ${it.color?.name || ''} ${it.fabric || ''} ${it.brand || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    return `<div class="py-6 text-center text-xs text-[var(--muted-foreground)]">当前筛选条件下暂无单品</div>`;
  }

  return `
    <div class="grid grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-0.5">
      ${filtered.map(it => {
        const isLinked = linkedSet.has(it.id);
        const isSwapTarget = swappingId === it.id;
        return `
          <button type="button" class="relative p-1.5 rounded-xl border text-left transition-all flex flex-col gap-1 ${isSwapTarget ? 'border-[var(--warning)] bg-[var(--content,var(--background))] opacity-60' : (isLinked ? 'border-[var(--primary)] bg-[var(--card)] ring-1 ring-[var(--primary)]' : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)]')}" data-action="outfit-toggle-item" data-oid="${uiEsc(outfit.id)}" data-item-id="${uiEsc(it.id)}" ${isSwapTarget ? 'disabled' : ''}>
            <div class="relative aspect-square studio-frame rounded-lg overflow-hidden flex items-center justify-center p-1">
              <img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="w-full h-full object-contain" loading="lazy" />
              ${isLinked ? `
                <span class="absolute top-1 right-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] leading-none">
                  ${isSwapTarget ? '当前' : '已关联'}
                </span>
              ` : ''}
            </div>
            <div class="text-[11px] font-medium text-[var(--foreground)] truncate leading-tight">${uiEsc(it.name)}</div>
            <div class="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)] truncate">
              <span class="w-2 h-2 rounded-full shrink-0 border border-[var(--border)]" style="background:${uiEsc(it.color?.hex || '#888')}"></span>
              <span class="truncate">${uiEsc(it.category)} · ${uiEsc(it.color?.name || '')}</span>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function renderOutfitDrawer() {
  const outfit = appState.outfits.find(o => o.id === appState.selectedOutfitId);
  if (!outfit) return '';
  const items = getOutfitItems(outfit);
  const avgTemp = outfit.tempRange ? Math.round((outfit.tempRange[0] + outfit.tempRange[1]) / 2) : 18;
  const evalRes = scoreOutfit(items, {
    temperature: avgTemp,
    occasion: outfit.occasion,
    wardrobe: appState.items,
  });
  const hasLook = Boolean(outfit.imageDataUrl);
  const showLook = hasLook && appState.outfitViewMode[outfit.id] !== 'collage';
  const isGenerating = Boolean(appState.generatingLookIds[outfit.id]);
  const ed = appState.outfitEditor;
  const swapItem = ed.swappingItemId ? getItemById(ed.swappingItemId) : null;
  const tMin = Array.isArray(outfit.tempRange) ? Number(outfit.tempRange[0]) : 14;
  const tMax = Array.isArray(outfit.tempRange) ? Number(outfit.tempRange[1]) : 24;
  const ratingVal = Math.max(1, Math.min(5, Number(outfit.rating) || 5));

  return `
    <div class="drawer-backdrop">
      <div class="fixed inset-0" data-action="close-drawers" aria-hidden="true"></div>
      <aside class="drawer-scroll relative z-10 w-full max-w-lg h-full bg-[var(--card)] border-l border-[var(--border)] overflow-y-auto p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
          <h2 class="text-base font-semibold text-[var(--foreground)] truncate">${uiEsc(outfit.name)}</h2>
          <button type="button" class="p-1.5 rounded-lg hover:bg-[var(--content,var(--background))]" data-action="close-drawers">${ICONS.close}</button>
        </div>

        <div class="space-y-2.5">
          ${hasLook ? `
            <div class="flex items-center justify-between gap-2">
              <div class="inline-flex rounded-lg border border-[var(--border)] bg-[var(--content,var(--background))] p-0.5">
                <button type="button" class="px-2.5 py-1 rounded-md text-xs transition-colors ${showLook ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}" data-action="set-outfit-view" data-id="${uiEsc(outfit.id)}" data-mode="look">
                  ${outfit.aiGeneratedLook ? 'AI Look 效果图' : '穿搭 Look 实拍'}
                </button>
                <button type="button" class="px-2.5 py-1 rounded-md text-xs transition-colors ${!showLook ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}" data-action="set-outfit-view" data-id="${uiEsc(outfit.id)}" data-mode="collage">
                  单品拼图
                </button>
              </div>
              <button type="button" class="text-xs text-[var(--link)] hover:underline" data-action="open-lightbox" data-outfit-id="${uiEsc(outfit.id)}">查看超清大图</button>
            </div>
          ` : ''}

          <div class="relative ${showLook ? 'aspect-[3/4]' : 'aspect-[4/3]'} studio-frame rounded-xl overflow-hidden flex items-center justify-center">
            ${showLook ? `
              <img src="${uiEsc(outfit.imageDataUrl)}" alt="${uiEsc(outfit.name)}" class="w-full h-full object-contain cursor-zoom-in" data-action="open-lightbox" data-outfit-id="${uiEsc(outfit.id)}" title="点击查看超清大图" />
            ` : renderOutfitCollage(items)}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="btn-secondary flex-1 justify-center !py-1.5 text-xs" data-action="trigger-outfit-photo" data-id="${uiEsc(outfit.id)}">
              ${ICONS.camera}
              <span>${hasLook ? '更换 Look 图' : '上传 Look 实拍'}</span>
            </button>
            <button type="button" class="btn-secondary flex-1 justify-center !py-1.5 text-xs" data-action="generate-outfit-look" data-id="${uiEsc(outfit.id)}" ${isGenerating ? 'disabled' : ''}>
              ${ICONS.sparkles}
              <span>${isGenerating ? 'AI 生成中…' : (hasLook ? 'AI 重新生成 Look' : 'AI 生成 Look')}</span>
            </button>
            ${hasLook ? `
              <button type="button" class="btn-secondary !py-1.5 !px-2.5 text-xs text-[var(--error)]" data-action="remove-outfit-photo" data-id="${uiEsc(outfit.id)}" title="移除搭配 Look 图">
                移除
              </button>
            ` : ''}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="btn-primary flex-1 touch-target" data-action="wear-outfit" data-id="${uiEsc(outfit.id)}">今日穿这套 (+1 同步单品)</button>
          <button type="button" class="btn-secondary touch-target" data-action="edit-outfit-studio" data-id="${uiEsc(outfit.id)}">进工作台精调</button>
        </div>

        <div class="p-3.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-[var(--foreground)]">AI 造型诊断</span>
            <span class="text-sm font-bold text-[var(--success)] tabular-nums">${evalRes.total} 分 · ${uiEsc(evalRes.verdict)}</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center text-xs">
            <div><span class="text-[var(--muted-foreground)]">色彩</span> <strong class="tabular-nums">${evalRes.colorScore}</strong></div>
            <div><span class="text-[var(--muted-foreground)]">温控</span> <strong class="tabular-nums">${evalRes.thermalScore}</strong></div>
            <div><span class="text-[var(--muted-foreground)]">风格</span> <strong class="tabular-nums">${evalRes.styleScore}</strong></div>
            <div><span class="text-[var(--muted-foreground)]">比例</span> <strong class="tabular-nums">${evalRes.proportionScore}</strong></div>
          </div>
          <p class="text-xs text-[var(--muted-foreground)] leading-relaxed">${uiEsc(evalRes.feedback)}</p>
          ${evalRes.swapSuggestions.length > 0 ? `
            <div class="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2">
              <span class="text-xs text-[var(--foreground)]">建议换入「${uiEsc(evalRes.swapSuggestions[0].addItemName)}」(+${evalRes.swapSuggestions[0].scoreDelta}分)</span>
              <button type="button" class="btn-primary !py-1 !px-2.5 text-xs" data-action="outfit-apply-swap" data-oid="${uiEsc(outfit.id)}" data-remove="${uiEsc(evalRes.swapSuggestions[0].removeItemId)}" data-add="${uiEsc(evalRes.swapSuggestions[0].addItemId)}">一键优化</button>
            </div>
          ` : ''}
        </div>

        <!-- Bidirectional Linked Items List + Inline Visual Item Picker -->
        <div class="space-y-2.5 pt-2 border-t border-[var(--border)]">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">关联的单品构成 (${items.length})</h3>
            <button type="button" class="${ed.pickerOpen ? 'btn-primary' : 'btn-secondary'} !py-1 !px-2.5 text-xs" data-action="outfit-toggle-item-picker">
              ${ed.pickerOpen ? '收起选品面板' : '+ 关联 / 增减单品'}
            </button>
          </div>

          ${items.length === 0 ? `
            <div class="p-3 rounded-xl bg-[var(--content,var(--background))] border border-dashed border-[var(--border)] text-center text-xs text-[var(--muted-foreground)]">
              当前未关联单品，点击上方「+ 关联 / 增减单品」从衣橱直接勾选。
            </div>
          ` : `
            <div class="space-y-2">
              ${items.map(it => `
                <div class="p-2 rounded-xl bg-[var(--content,var(--background))] border ${ed.swappingItemId === it.id ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]' : 'border-[var(--border)]'} flex items-center justify-between gap-2">
                  <button type="button" class="flex items-center gap-2.5 min-w-0 flex-1 text-left" data-action="open-item" data-id="${uiEsc(it.id)}" title="查看单品详情">
                    <img src="${uiEsc(getItemVisualSrc(it))}" alt="${uiEsc(it.name)}" class="w-11 h-11 object-contain rounded-lg studio-frame p-0.5 shrink-0" />
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-[var(--foreground)] truncate">${uiEsc(it.name)}</div>
                      <div class="text-[11px] text-[var(--muted-foreground)] truncate">${uiEsc(it.category)} · ${uiEsc(it.color?.name || '')} · 累计 ${it.wearCount || 0} 次</div>
                    </div>
                  </button>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--foreground)]" data-action="outfit-swap-slot" data-oid="${uiEsc(outfit.id)}" data-item-id="${uiEsc(it.id)}" data-cat="${uiEsc(it.category)}" title="从衣橱同品类挑选替换">
                      替换
                    </button>
                    <button type="button" class="px-2 py-1 rounded-lg text-[11px] font-medium bg-[var(--card)] border border-[var(--border)] hover:border-[var(--error)] text-[var(--error)]" data-action="outfit-remove-item" data-oid="${uiEsc(outfit.id)}" data-item-id="${uiEsc(it.id)}" title="从此搭配中取消关联">
                      移除
                    </button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}

          ${ed.pickerOpen ? `
            <div class="p-3 rounded-xl bg-[var(--content,var(--background))] border border-[var(--primary)] space-y-2.5">
              ${swapItem ? `
                <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--primary)] text-xs">
                  <span class="font-medium text-[var(--foreground)] truncate">正在替换「${uiEsc(swapItem.name)}」— 点击下方任意单品一键替换</span>
                  <button type="button" class="text-[var(--link)] hover:underline shrink-0" data-action="outfit-cancel-swap">取消</button>
                </div>
              ` : `
                <div class="text-[11px] text-[var(--muted-foreground)]">轻点下方单品即可即时关联或取消关联，AI 诊断评分与拼图同步更新：</div>
              `}

              <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                ${['全部', ...CATEGORIES].map(c => `
                  <button type="button" class="chip-btn !py-1 !px-2.5 !text-[11px] ${(ed.category || '全部') === c ? 'is-active' : ''}" data-action="outfit-picker-cat" data-val="${uiEsc(c)}">${uiEsc(c)}</button>
                `).join('')}
              </div>

              <div class="relative">
                <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] pointer-events-none">${ICONS.search}</span>
                <input id="outfit-drawer-picker-search" type="search" value="${uiEsc(ed.search || '')}" placeholder="搜单品名称 / 颜色 / 面料..." class="field-input !pl-8 !py-1.5 text-xs" />
              </div>

              <div id="outfit-drawer-picker-grid">
                ${renderOutfitDrawerItemPickerGrid(outfit)}
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Inline Outfit Metadata Editor -->
        <form id="edit-outfit-form" class="space-y-2.5 pt-2 border-t border-[var(--border)]" data-id="${uiEsc(outfit.id)}">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">在线编辑搭配档案</h3>
            <div class="flex items-center gap-0.5" title="点击修改喜爱评分">
              ${[1, 2, 3, 4, 5].map(star => `
                <button type="button" class="text-sm leading-none px-0.5 ${star <= ratingVal ? 'text-[var(--warning)]' : 'text-[var(--border)]'}" data-action="outfit-set-rating" data-id="${uiEsc(outfit.id)}" data-val="${star}" aria-label="${star}星">★</button>
              `).join('')}
            </div>
          </div>
          <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
            <span>搭配名称</span>
            <input name="name" type="text" value="${uiEsc(outfit.name)}" class="field-input text-xs" required />
          </label>
          <div class="grid grid-cols-2 gap-2">
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>适用场合</span>
              <select name="occasion" class="field-input text-xs">
                ${OCCASIONS.map(occ => `<option value="${uiEsc(occ)}" ${outfit.occasion === occ ? 'selected' : ''}>${uiEsc(occ)}</option>`).join('')}
              </select>
            </label>
            <label class="text-xs text-[var(--muted-foreground)] space-y-1">
              <span>风格定位</span>
              <select name="style" class="field-input text-xs">
                ${STYLES.map(st => `<option value="${uiEsc(st)}" ${outfit.style === st ? 'selected' : ''}>${uiEsc(st)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs text-[var(--muted-foreground)]">适穿季节</span>
            <div class="flex items-center gap-1.5">
              ${SEASONS.map(s => `
                <button type="button" class="px-2.5 py-1 rounded text-xs border ${(outfit.seasons || []).includes(s) ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold' : 'bg-[var(--content,var(--background))] border-[var(--border)] text-[var(--muted-foreground)]'}" data-action="edit-outfit-season" data-id="${uiEsc(outfit.id)}" data-val="${s}">${s}</button>
              `).join('')}
            </div>
          </div>
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-1.5 text-xs text-[var(--muted-foreground)]">
              <span>适穿气温 (°C)</span>
              <div class="flex items-center gap-1">
                ${[
                  ['清凉', 22, 32],
                  ['春秋', 14, 24],
                  ['保暖', 4, 14],
                ].map(([lbl, mn, mx]) => `
                  <button type="button" class="px-2 py-0.5 rounded-md text-[11px] bg-[var(--content,var(--background))] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--foreground)]" data-action="outfit-temp-preset" data-id="${uiEsc(outfit.id)}" data-min="${mn}" data-max="${mx}">${lbl} ${mn}~${mx}°</button>
                `).join('')}
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <label class="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                <span class="shrink-0">最低</span>
                <input name="tempMin" type="number" min="-20" max="40" value="${tMin}" class="field-input !py-1 text-xs tabular-nums" />
              </label>
              <label class="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                <span class="shrink-0">最高</span>
                <input name="tempMax" type="number" min="-15" max="45" value="${tMax}" class="field-input !py-1 text-xs tabular-nums" />
              </label>
            </div>
          </div>
          <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
            <span>造型心得备注</span>
            <textarea name="notes" rows="2" class="field-input text-xs" placeholder="记录叠穿公式、配饰要点或场合反馈">${uiEsc(outfit.notes || '')}</textarea>
          </label>
          <div class="flex items-center justify-between gap-2 pt-1">
            <button type="button" class="btn-secondary !py-1.5 text-xs" data-action="duplicate-outfit" data-id="${uiEsc(outfit.id)}">复制为新搭配</button>
            <button type="submit" class="btn-primary touch-target">保存搭配修改</button>
          </div>
        </form>

        <div class="flex items-center justify-between pt-2 border-t border-[var(--border)]">
          ${appState.confirmDeleteOutfitId === outfit.id ? `
            <div class="flex items-center gap-2">
              <button type="button" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--error)] text-white" data-action="confirm-delete-outfit" data-id="${uiEsc(outfit.id)}">确认删除搭配</button>
              <button type="button" class="btn-secondary !py-1.5" data-action="cancel-delete-outfit">取消</button>
            </div>
          ` : `
            <button type="button" class="text-xs text-[var(--error)] hover:underline inline-flex items-center gap-1" data-action="ask-delete-outfit" data-id="${uiEsc(outfit.id)}">${ICONS.trash}<span>删除此搭配</span></button>
          `}
          <span class="text-xs text-[var(--muted-foreground)]">累计穿着 ${outfit.wearCount || 0} 次</span>
        </div>
      </aside>
    </div>
  `;
}

function renderUploadModal() {
  if (!appState.uploadModal.open) return '';
  const u = appState.uploadModal;
  const activeSubTab = u.tab || 'photo';
  const mf = u.manualForm;
  const nd = u.notionDraft;

  const modalTabs = [
    ['photo', '拍照 / 识图'],
    ['manual', '手动建档'],
    ['notion', 'Notion 导入'],
  ];

  const colorPresets = [
    { name: '象牙白', hex: '#F3EFE6', family: '米白' },
    { name: '碳黑', hex: '#23201E', family: '黑白灰' },
    { name: '燕麦杏', hex: '#D8CAB8', family: '大地色' },
    { name: '雾霾丹宁', hex: '#4B6485', family: '蓝丹宁' },
    { name: '焦糖驼', hex: '#9A6B46', family: '大地色' },
  ];

  return `
    <div class="modal-backdrop">
      <div class="fixed inset-0" data-action="close-upload" aria-hidden="true"></div>
      <div class="modal-scroll relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
          <div>
            <h2 class="text-base font-semibold text-[var(--foreground)]">添加单品或从 Notion 批量导入</h2>
            <p class="text-xs text-[var(--muted-foreground)]">支持手机直拍、照片拖入 AI 自动识别抠图、手动建档，以及 Notion 表格导出包解析</p>
          </div>
          <button type="button" class="p-1.5 rounded-lg hover:bg-[var(--content,var(--background))]" data-action="close-upload">${ICONS.close}</button>
        </div>

        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          ${modalTabs.map(([k, label]) => `
            <button type="button" id="upload-tab-${k}" class="chip-btn touch-target ${activeSubTab === k ? 'is-active' : ''}" data-action="upload-tab" data-val="${k}">${label}</button>
          `).join('')}
        </div>

        ${activeSubTab === 'photo' ? `
          <div class="space-y-4">
            ${renderAiStatusBanner(false)}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label for="modal-camera-input" class="flex items-center justify-center gap-2 rounded-xl p-3.5 bg-[var(--primary)] text-[var(--primary-foreground)] font-medium text-xs cursor-pointer touch-target">
                ${ICONS.camera}
                <span>手机拍照直入衣橱</span>
              </label>
              <label for="modal-file-input" class="flex items-center justify-center gap-2 rounded-xl p-3.5 bg-[var(--content,var(--background))] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--foreground)] font-medium text-xs cursor-pointer touch-target transition-colors">
                ${ICONS.upload}
                <span>从相册 / 文件多选或拖入</span>
              </label>
            </div>

            <div class="p-3 rounded-xl bg-[var(--content,var(--background))] border border-dashed border-[var(--border)] text-center text-xs text-[var(--muted-foreground)]">
              支持单件平铺照与全身穿搭/对镜自拍照：启用 Gemini 后自动极速拆出全部单品（如 T 恤、牛仔裤、鞋子）并精准单品裁切。
            </div>

            <!-- One-click Pixel Sample Recognition Tests -->
            <div class="space-y-2">
              <div class="text-xs text-[var(--muted-foreground)]">没有现成照片？点击下方内置样本，立即体验自动识别入库：</div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                ${SAMPLE_DROP_PRESETS.map(p => `
                  <button type="button" class="p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] hover:border-[var(--primary)] text-left transition-colors" data-action="recognize-sample" data-key="${uiEsc(p.key)}">
                    <div class="text-xs font-semibold text-[var(--foreground)]">${uiEsc(p.label)}</div>
                    <div class="text-xs text-[var(--muted-foreground)] mt-0.5">${uiEsc(p.hint)}</div>
                  </button>
                `).join('')}
              </div>
            </div>

            ${u.analyzing ? `
              <div class="p-6 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] text-center space-y-2">
                <div class="text-sm font-medium text-[var(--primary)]">正在极速识别全部单品并自动裁切...</div>
              </div>
            ` : ''}

            ${u.drafts.length > 0 ? (() => {
              const groupCounts = {};
              const groupLookThumbs = {};
              const groupItemsMap = {};
              const groupMetaMap = {};
              let reusedDraftCount = 0;
              let newDraftCount = 0;
              for (const dr of u.drafts) {
                const linkedTarget = dr.linkedExistingItemId ? getItemById(dr.linkedExistingItemId) : null;
                if (linkedTarget) reusedDraftCount++;
                else newDraftCount++;
                if (dr.sourceGroupId) {
                  groupCounts[dr.sourceGroupId] = (groupCounts[dr.sourceGroupId] || 0) + 1;
                  if (!groupItemsMap[dr.sourceGroupId]) groupItemsMap[dr.sourceGroupId] = [];
                  groupItemsMap[dr.sourceGroupId].push(linkedTarget || dr);
                  if (!groupMetaMap[dr.sourceGroupId]) {
                    groupMetaMap[dr.sourceGroupId] = {
                      outfitName: dr.sourceOutfitName || '',
                      hintSeasons: Array.isArray(dr.sourceOutfitSeasons) ? dr.sourceOutfitSeasons : [],
                      hintTempRange: Array.isArray(dr.sourceOutfitTempRange) ? dr.sourceOutfitTempRange : null,
                    };
                  }
                  if (dr.sourceImageDataUrl && !groupLookThumbs[dr.sourceGroupId]) {
                    groupLookThumbs[dr.sourceGroupId] = dr.sourceImageDataUrl;
                  }
                }
              }
              const multiGroupIds = Object.entries(groupCounts).filter(([, c]) => c >= 2).map(([gid]) => gid);
              const multiOutfitGroupCount = multiGroupIds.length;
              const previewLookUrl = multiGroupIds.map(gid => groupLookThumbs[gid]).find(Boolean) || '';
              const previewClimateLabels = multiGroupIds.map(gid => {
                const meta = groupMetaMap[gid] || {};
                const cl = inferOutfitClimate(groupItemsMap[gid] || [], {
                  seasonsOrder: SEASONS,
                  outfitName: meta.outfitName,
                  hintSeasons: meta.hintSeasons,
                  hintTempRange: meta.hintTempRange,
                });
                return `${cl.seasons.join('·')} ${cl.tempRange[0]}~${cl.tempRange[1]}°C`;
              });
              const commitBtnText = (() => {
                if (reusedDraftCount > 0 && newDraftCount > 0) {
                  return `确认：新建 ${newDraftCount} 件 · 复用 ${reusedDraftCount} 件${multiOutfitGroupCount > 0 && u.saveAsOutfit ? ' · 关联 Look' : ''}`;
                }
                if (reusedDraftCount > 0 && newDraftCount === 0) {
                  return multiOutfitGroupCount > 0 && u.saveAsOutfit
                    ? `复用 ${reusedDraftCount} 件已有单品并保存 Look`
                    : `确认复用 ${reusedDraftCount} 件已有单品`;
                }
                return `确认全部入库 (${newDraftCount} 件)`;
              })();

              return `
              <div class="space-y-3 pt-2 border-t border-[var(--border)]">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="space-y-0.5">
                    <h3 class="text-sm font-semibold text-[var(--foreground)]">识别结果核对（共 ${u.drafts.length} 件${reusedDraftCount > 0 ? ` · 新建 ${newDraftCount} / 复用已有 ${reusedDraftCount}` : ''}）</h3>
                    ${appState.items.length > 0 ? `<p class="text-[11px] text-[var(--muted-foreground)]">已开启智能去重：若识别到衣橱中已有同款，默认直接复用不重复建档，并自动把新 Look 关联到该单品</p>` : ''}
                  </div>
                  <button type="button" class="text-xs text-[var(--muted-foreground)] hover:underline shrink-0" data-action="clear-drafts">清空列表</button>
                </div>
                ${u.drafts.map((d, idx) => {
                  const linkedItem = d.linkedExistingItemId ? getItemById(d.linkedExistingItemId) : null;
                  const sameCatPool = appState.items.filter(it => it.category === d.category);
                  const cands = (d.duplicateCandidates || [])
                    .map(c => ({ ...c, item: getItemById(c.itemId) }))
                    .filter(c => Boolean(c.item));
                  const linkedCand = linkedItem ? cands.find(c => c.item.id === linkedItem.id) : null;
                  const otherExisting = sameCatPool.filter(it => !cands.some(c => c.item.id === it.id));

                  return `
                  <div class="p-3.5 rounded-2xl bg-[var(--content,var(--background))] border ${linkedItem ? 'border-[var(--success)]' : 'border-[var(--border)]'} grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                    <div class="sm:col-span-4 space-y-2">
                      <div class="relative aspect-[4/5] studio-frame rounded-xl overflow-hidden flex items-center justify-center p-2">
                        <img src="${uiEsc(d.imageDataUrl)}" alt="${uiEsc(d.name)}" class="max-h-full max-w-full object-contain rounded-lg" />
                        <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-xs font-semibold pill-surface border border-[var(--border)] text-[var(--success)] tabular-nums">置信度 ${d.confidence}%</span>
                        ${d.sourceGroupSize > 1 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-medium pill-surface border border-[var(--border)] text-[var(--foreground)]">同图拆出 ${d.sourceIndex}/${d.sourceGroupSize}</span>` : ''}
                      </div>
                      <div class="text-center text-[11px] text-[var(--muted-foreground)] py-1 px-2 rounded-lg bg-[var(--card)] border border-[var(--border)]">
                        ${linkedItem ? '将复用右侧已有单品，不新建副本' : (d.croppedFromOutfit ? '单品裁切（超清原像素）' : '超清原图展示')}
                      </div>
                    </div>

                    <div class="sm:col-span-8 space-y-2.5">
                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 text-xs min-w-0">
                          <span class="w-4 h-4 rounded-full border border-[var(--border)] shrink-0" style="background:${uiEsc(d.color?.hex)}"></span>
                          <span class="font-medium text-[var(--foreground)] truncate">${uiEsc(d.color?.name)} (${uiEsc(d.color?.family)})</span>
                          <span class="text-[var(--muted-foreground)] shrink-0">· ${uiEsc(d.pattern)}</span>
                        </div>
                        <button type="button" class="text-xs text-[var(--error)] hover:underline shrink-0" data-action="remove-draft" data-idx="${idx}">移除</button>
                      </div>

                      ${linkedItem ? `
                        <div class="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--success)] space-y-2">
                          <div class="flex items-center justify-between gap-2">
                            <span class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
                              ${ICONS.link}
                              <span>已复用衣橱已有单品 · 不再重复新建${linkedCand ? `（相似度 ${linkedCand.score}%）` : ''}</span>
                            </span>
                            <button type="button" class="text-[11px] text-[var(--link)] hover:underline shrink-0" data-action="draft-unlink-existing" data-idx="${idx}">改回新建单品</button>
                          </div>
                          <div class="flex items-center gap-2.5">
                            <img src="${uiEsc(getItemVisualSrc(linkedItem))}" alt="${uiEsc(linkedItem.name)}" class="w-12 h-14 rounded-lg object-contain studio-frame p-1 shrink-0" />
                            <div class="min-w-0 flex-1 space-y-0.5">
                              <div class="text-xs font-semibold text-[var(--foreground)] truncate">${uiEsc(linkedItem.name)}</div>
                              <div class="text-[11px] text-[var(--muted-foreground)] truncate">${uiEsc(linkedItem.category)} · ${uiEsc(linkedItem.color?.name || '')} · ${(linkedItem.seasons || []).join('/')} · 已穿 ${linkedItem.wearCount || 0} 次</div>
                              <div class="text-[11px] text-[var(--success)]">新 Look 将直接关联到此单品</div>
                            </div>
                          </div>
                          ${sameCatPool.length > 1 ? `
                            <select class="field-input !py-1 text-xs" data-action="draft-link-existing" data-idx="${idx}">
                              <option value="">切换为：新建独立单品</option>
                              ${cands.length ? `<optgroup label="高相似度推荐">${cands.map(c => `<option value="${uiEsc(c.item.id)}" ${linkedItem.id === c.item.id ? 'selected' : ''}>复用：${uiEsc(c.item.name)}（${c.score}%）</option>`).join('')}</optgroup>` : ''}
                              ${otherExisting.length ? `<optgroup label="衣橱中其他${uiEsc(d.category)}">${otherExisting.map(it => `<option value="${uiEsc(it.id)}" ${linkedItem.id === it.id ? 'selected' : ''}>复用：${uiEsc(it.name)}</option>`).join('')}</optgroup>` : ''}
                            </select>
                          ` : ''}
                        </div>
                      ` : `
                        ${sameCatPool.length > 0 ? `
                          <div class="p-2 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-1.5">
                            <div class="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                              <span>若衣橱已有这件，可直接关联复用（不再重复新建）：</span>
                            </div>
                            ${cands.length > 0 ? `
                              <div class="flex flex-wrap gap-1.5">
                                ${cands.slice(0, 2).map(c => `
                                  <button type="button" class="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] bg-[var(--content,var(--background))] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--foreground)]" data-action="draft-pick-existing" data-idx="${idx}" data-item-id="${uiEsc(c.item.id)}">
                                    ${ICONS.link}
                                    <span class="truncate max-w-[160px]">复用「${uiEsc(c.item.name)}」</span>
                                    <span class="text-[var(--muted-foreground)] tabular-nums">${c.score}%</span>
                                  </button>
                                `).join('')}
                              </div>
                            ` : ''}
                            <select class="field-input !py-1 text-xs" data-action="draft-link-existing" data-idx="${idx}">
                              <option value="" selected>作为新单品入库（或点此选择已有单品复用…）</option>
                              ${cands.length ? `<optgroup label="疑似同款">${cands.map(c => `<option value="${uiEsc(c.item.id)}">复用：${uiEsc(c.item.name)}（相似度 ${c.score}%）</option>`).join('')}</optgroup>` : ''}
                              ${otherExisting.length ? `<optgroup label="衣橱中全部${uiEsc(d.category)}">${otherExisting.map(it => `<option value="${uiEsc(it.id)}">复用：${uiEsc(it.name)}</option>`).join('')}</optgroup>` : ''}
                            </select>
                          </div>
                        ` : ''}

                        <div class="flex flex-wrap gap-1">
                          ${(d.reasons || []).slice(0, 4).map(rs => `<span class="px-2 py-0.5 rounded-md text-xs bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)]">${uiEsc(rs)}</span>`).join('')}
                        </div>

                        <input type="text" value="${uiEsc(d.name)}" class="field-input text-xs font-medium" data-action="draft-name" data-idx="${idx}" placeholder="单品名称" />

                        <div class="space-y-1">
                          <span class="text-xs text-[var(--muted-foreground)]">Top 3 候选分类（一键修正）：</span>
                          <div class="flex flex-wrap gap-1.5">
                            ${(d.topCandidates || []).map(cand => `
                              <button type="button" class="chip-btn ${d.category === cand.category ? 'is-active' : ''}" data-action="draft-cat" data-idx="${idx}" data-val="${uiEsc(cand.category)}">
                                ${uiEsc(cand.category)} ${Math.round(cand.score * 100)}%
                              </button>
                            `).join('')}
                          </div>
                        </div>

                        <div class="grid grid-cols-2 gap-2">
                          <select class="field-input text-xs" data-action="draft-cat-select" data-idx="${idx}">
                            ${CATEGORIES.map(c => `<option value="${uiEsc(c)}" ${d.category === c ? 'selected' : ''}>分类：${uiEsc(c)}</option>`).join('')}
                          </select>
                          <select class="field-input text-xs" data-action="draft-style" data-idx="${idx}">
                            ${STYLES.map(s => `<option value="${uiEsc(s)}" ${d.style === s ? 'selected' : ''}>风格：${uiEsc(s)}</option>`).join('')}
                          </select>
                        </div>

                        <div class="flex items-center justify-between gap-2">
                          <div class="flex items-center gap-1 flex-1">
                            <span class="text-xs text-[var(--muted-foreground)] mr-1">季节</span>
                            ${SEASONS.map(s => `
                              <button type="button" class="px-2 py-1 rounded text-xs border ${(d.seasons || []).includes(s) ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold' : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)]'}" data-action="draft-season" data-idx="${idx}" data-val="${s}">${s}</button>
                            `).join('')}
                          </div>
                          <label class="text-xs text-[var(--muted-foreground)] flex items-center gap-1.5">
                            <span>保暖</span>
                            <input type="number" min="1" max="5" value="${d.warmth}" class="field-input !w-14 !py-1 text-xs" data-action="draft-warmth" data-idx="${idx}" />
                          </label>
                        </div>
                      `}
                    </div>
                  </div>
                  `;
                }).join('')}

                ${multiOutfitGroupCount > 0 ? `
                  <label class="flex items-center gap-3 p-3 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] text-xs text-[var(--foreground)] cursor-pointer">
                    <input type="checkbox" ${u.saveAsOutfit ? 'checked' : ''} class="accent-[var(--primary)] shrink-0" data-action="toggle-upload-save-outfit" />
                    ${previewLookUrl ? `<img src="${uiEsc(previewLookUrl)}" alt="搭配 Look 原图" class="w-10 h-12 rounded-lg object-cover border border-[var(--border)] shrink-0" />` : ''}
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-1.5 font-medium">
                        <span>同时将同图拆出的单品自动关联并保存为 ${multiOutfitGroupCount} 套搭配</span>
                        ${previewClimateLabels.length ? `<span class="px-1.5 py-0.5 rounded-md bg-[var(--card)] border border-[var(--border)] text-[11px] text-[var(--primary)] font-semibold">${uiEsc(previewClimateLabels.join(' / '))}</span>` : ''}
                      </div>
                      <div class="text-[11px] text-[var(--muted-foreground)] mt-0.5">${reusedDraftCount > 0 ? `已复用的 ${reusedDraftCount} 件已有单品也会一并关联进该 Look 搭配，不重复建档` : (previewLookUrl ? '自动关联上传原图作为搭配 Look 效果图（最高 4K 超清）' : '自动关联拆出的单品建档')}</div>
                    </div>
                  </label>
                ` : ''}

                <div class="flex items-center justify-end gap-2 pt-2">
                  <button type="button" class="btn-secondary" data-action="close-upload">稍后再说</button>
                  <button type="button" class="btn-primary px-5 py-2.5" data-action="commit-drafts">${uiEsc(commitBtnText)}</button>
                </div>
              </div>
              `;
            })() : ''}
          </div>
        ` : activeSubTab === 'manual' ? `
          <form id="manual-item-form" class="space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>单品名称 *</span>
                <input name="name" data-manual-field="name" type="text" required value="${uiEsc(mf.name)}" class="field-input text-xs" placeholder="例如：美利奴薄款高领毛衣" />
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>所属分类</span>
                <select name="category" data-manual-field="category" class="field-input text-xs">
                  ${CATEGORIES.map(c => `<option value="${uiEsc(c)}" ${mf.category === c ? 'selected' : ''}>${uiEsc(c)}</option>`).join('')}
                </select>
              </label>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
                <span>色彩与色系</span>
                <div class="flex flex-wrap gap-1">
                  ${colorPresets.map(cp => `
                    <button type="button" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--content,var(--background))] text-xs" data-action="manual-color-preset" data-hex="${cp.hex}" data-name="${cp.name}" data-family="${cp.family}">
                      <span class="w-2.5 h-2.5 rounded-full border border-[var(--border)]" style="background:${cp.hex}"></span>
                      <span>${cp.name}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
              <div class="grid grid-cols-3 gap-2">
                <input name="colorName" data-manual-field="colorName" type="text" value="${uiEsc(mf.colorName)}" class="field-input text-xs" placeholder="颜色名称" />
                <div class="flex items-center gap-2 field-input !py-1">
                  <input name="colorHex" data-manual-field="colorHex" type="color" value="${uiEsc(mf.colorHex)}" class="w-6 h-6 bg-transparent border-0 p-0 cursor-pointer" />
                  <span class="text-xs text-[var(--muted-foreground)] tabular-nums">${uiEsc(mf.colorHex)}</span>
                </div>
                <select name="family" data-manual-field="family" class="field-input text-xs">
                  ${COLOR_FAMILIES.map(cf => `<option value="${uiEsc(cf)}" ${mf.family === cf ? 'selected' : ''}>${uiEsc(cf)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)]">
              <span class="text-xs text-[var(--muted-foreground)]">适穿季节</span>
              <div class="flex items-center gap-1.5">
                ${SEASONS.map(s => `
                  <button type="button" class="px-2.5 py-1 rounded text-xs border ${(mf.seasons || []).includes(s) ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold' : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)]'}" data-action="manual-season" data-val="${s}">${s}</button>
                `).join('')}
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>风格倾向</span>
                <select name="style" data-manual-field="style" class="field-input text-xs">
                  ${STYLES.map(s => `<option value="${uiEsc(s)}" ${mf.style === s ? 'selected' : ''}>${uiEsc(s)}</option>`).join('')}
                </select>
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>保暖指数 (1-5)</span>
                <input name="warmth" data-manual-field="warmth" type="number" min="1" max="5" value="${mf.warmth}" class="field-input text-xs" />
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>品牌</span>
                <input name="brand" data-manual-field="brand" type="text" value="${uiEsc(mf.brand)}" class="field-input text-xs" placeholder="选填" />
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>入手价格 (¥)</span>
                <input name="price" data-manual-field="price" type="number" min="0" value="${uiEsc(mf.price)}" class="field-input text-xs" placeholder="选填" />
              </label>
            </div>

            <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
              <span>材质与备注</span>
              <input name="notes" data-manual-field="notes" type="text" value="${uiEsc(mf.notes)}" class="field-input text-xs" placeholder="如：100% 精纺羊毛，搭西装裤/牛仔裤均合适" />
            </label>

            <div class="flex items-center justify-end gap-2 pt-1">
              <button type="button" class="btn-secondary" data-action="close-upload">取消</button>
              <button type="submit" class="btn-primary touch-target">立即加入衣橱</button>
            </div>
          </form>
        ` : `
          <div class="space-y-3.5">
            <div class="p-3.5 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-1.5 text-xs">
              <div class="font-semibold text-[var(--foreground)]">把你的 Notion 电子衣橱 / 单品表快速导入到素衣阁</div>
              <p class="text-[var(--muted-foreground)] leading-relaxed">
                <strong>方法 1（含照片最全）：</strong>在 Notion 对应数据库右上角点 <code class="px-1 py-0.5 rounded bg-[var(--card)]">••• → Export → Markdown &amp; CSV</code>（开启 Include subpages），上传导出的 <code class="px-1 py-0.5 rounded bg-[var(--card)]">.zip</code> 压缩包或 <code class="px-1 py-0.5 rounded bg-[var(--card)]">.csv</code>，内置解压器会自动匹配压缩包里的单品照片并解析「关联搭配」列。
              </p>
              <p class="text-[var(--muted-foreground)] leading-relaxed">
                <strong>方法 2（最快）：</strong>在 Notion 表格里全选复制（Ctrl/Cmd + C），直接粘贴到下方文本框即可一键识别。
              </p>
            </div>

            <label for="notion-file-input" class="block border-2 border-dashed border-[var(--border)] hover:border-[var(--primary)] rounded-2xl p-4 text-center cursor-pointer bg-[var(--content,var(--background))] transition-colors">
              <div class="flex flex-col items-center gap-1.5">
                <span class="text-xs font-semibold text-[var(--foreground)]">点击选择或拖入 Notion 导出的 .zip / .csv 文件</span>
                <span class="text-xs text-[var(--muted-foreground)]">纯前端本地解析，不会将你的个人资料传给任何第三方服务器</span>
              </div>
            </label>

            <div class="space-y-2">
              <label class="block text-xs text-[var(--muted-foreground)]">或直接粘贴 Notion 表格内容（支持 Tab 分隔 TSV 与逗号 CSV，自动去除 Notion 页面链接）：</label>
              <textarea id="notion-paste-input" rows="4" class="field-input text-xs font-mono" placeholder="名称&#9;分类&#9;颜色&#9;季节&#9;品牌&#9;价格&#9;关联搭配&#10;羊绒针织开衫&#9;上装&#9;燕麦色&#9;春、秋&#9;Theory&#9;1800&#9;通勤日常 Look">${uiEsc(nd.rawText || '')}</textarea>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" class="btn-primary touch-target" data-action="parse-notion-paste">解析表格内容</button>
                <button type="button" class="btn-secondary touch-target" data-action="fill-notion-sample">载入示例数据测试</button>
                ${(nd.items.length || nd.outfits.length) ? `<button type="button" class="text-xs text-[var(--muted-foreground)] hover:underline ml-auto" data-action="clear-notion-draft">清空解析结果</button>` : ''}
              </div>
            </div>

            ${(nd.items.length > 0 || nd.outfits.length > 0) ? `
              <div class="space-y-3 pt-2 border-t border-[var(--border)]">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="text-xs font-semibold text-[var(--foreground)]">
                    预览「${uiEsc(nd.sourceName)}」：识别到 <span class="text-[var(--primary)] tabular-nums">${nd.items.length}</span> 件单品、<span class="text-[var(--primary)] tabular-nums">${nd.outfits.length}</span> 套搭配
                  </div>
                </div>
                <div class="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  ${nd.items.slice(0, 20).map(it => `
                    <div class="p-2 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] flex items-center justify-between gap-2 text-xs">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-3.5 h-3.5 rounded-full border border-[var(--border)] shrink-0" style="background:${uiEsc(it.color?.hex)}"></span>
                        <span class="font-medium text-[var(--foreground)] truncate">${uiEsc(it.name)}</span>
                        ${it.imageDataUrl ? `<span class="px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--success)] shrink-0">含实拍图</span>` : ''}
                      </div>
                      <span class="text-[var(--muted-foreground)] shrink-0">${uiEsc(it.category)} · ${(it.seasons || []).join('/')}</span>
                    </div>
                  `).join('')}
                  ${nd.items.length > 20 ? `<div class="text-xs text-[var(--muted-foreground)] text-center py-1">另有 ${nd.items.length - 20} 件单品将在确认后一并导入…</div>` : ''}
                  ${nd.outfits.slice(0, 10).map(o => `
                    <div class="p-2 rounded-xl bg-[var(--content,var(--background))] border border-[var(--border)] flex items-center justify-between gap-2 text-xs">
                      <span class="font-medium text-[var(--foreground)] truncate">搭配：${uiEsc(o.name)}</span>
                      <span class="text-[var(--muted-foreground)] shrink-0">关联 ${(o.itemIds?.length || o.itemNames?.length || 0)} 件</span>
                    </div>
                  `).join('')}
                </div>
                <div class="flex items-center justify-end gap-2">
                  <button type="button" class="btn-secondary" data-action="close-upload">取消</button>
                  <button type="button" id="btn-commit-notion" class="btn-primary px-5 touch-target" data-action="commit-notion-import">确认导入至我的衣橱</button>
                </div>
              </div>
            ` : ''}
          </div>
        `}
      </div>
    </div>
  `;
}

function formatSettingsStatusBox(st) {
  if (!st) return '';
  const colonIdx = st.indexOf(':');
  const level = colonIdx > 0 ? st.slice(0, colonIdx) : 'info';
  const msg = colonIdx > 0 ? st.slice(colonIdx + 1) : st;
  const cls = level === 'ok'
    ? 'border-[var(--success)] text-[var(--success)] bg-[var(--card)]'
    : (level === 'err'
      ? 'border-[var(--error)] text-[var(--error)] bg-[var(--card)]'
      : 'border-[var(--primary)] text-[var(--foreground)] bg-[var(--card)]');
  return `<div class="p-2.5 rounded-xl border text-xs leading-relaxed ${cls}">${uiEsc(msg)}</div>`;
}

const HUNYUAN_CF_WORKER_SNIPPET = `export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const u = new URL(request.url);
    if (u.pathname === '/proxy-image') {
      const target = u.searchParams.get('url') || '';
      if (!/^https:\\/\\//.test(target)) return new Response('Bad url', { status: 400, headers: cors });
      const r = await fetch(target);
      const h = new Headers(r.headers);
      Object.entries(cors).forEach(([k, v]) => h.set(k, v));
      return new Response(r.body, { status: r.status, headers: h });
    }
    const up = 'https://tokenhub.tencentmaas.com' + u.pathname + u.search;
    const r = await fetch(up, {
      method: request.method,
      headers: {
        'Content-Type': request.headers.get('Content-Type') || 'application/json',
        'Authorization': request.headers.get('Authorization') || '',
      },
      body: request.method === 'POST' ? await request.text() : undefined,
    });
    const h = new Headers(r.headers);
    Object.entries(cors).forEach(([k, v]) => h.set(k, v));
    return new Response(r.body, { status: r.status, headers: h });
  },
};`;

function renderSettingsModal() {
  if (!appState.settingsModal.open) return '';
  const cfg = appState.apiConfig;
  const imgCfg = appState.imageApiConfig || DEFAULT_IMAGE_API_CONFIG;
  const sc = appState.syncConfig;
  const isGemini = (cfg.provider || 'gemini') === 'gemini';
  const imgProv = imgCfg.provider || 'hunyuan_v35';
  const isHunyuanImg = imgProv === 'hunyuan_v35';
  const isOpenAiImg = imgProv === 'openai_image';
  const hasAnyAiKeyForQr = Boolean((cfg.enabled && cfg.apiKey) || imgCfg.apiKey);
  const statusBoxHtml = formatSettingsStatusBox(appState.settingsModal.testStatus || '');
  const aiStatusBoxHtml = formatSettingsStatusBox(appState.settingsModal.aiTestStatus || '');
  const imgStatusBoxHtml = formatSettingsStatusBox(appState.settingsModal.imgTestStatus || '');

  return `
    <div class="modal-backdrop">
      <div class="fixed inset-0" data-action="close-settings" aria-hidden="true"></div>
      <div class="modal-scroll relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-[var(--border)]">
          <h2 class="text-base font-semibold text-[var(--foreground)]">AI 识图 / 混元生图、云端同步与衣橱设置</h2>
          <button type="button" class="p-1.5 rounded-lg hover:bg-[var(--content,var(--background))]" data-action="close-settings">${ICONS.close}</button>
        </div>

        <!-- Highlighted Section 1: Google Gemini Multimodal AI (Vision + Stylist) -->
        <section id="gemini-settings-section" class="p-3.5 rounded-2xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-sm font-semibold text-[var(--foreground)] flex items-center gap-1.5">
                ${ICONS.sparkles}
                <span>Google Gemini 多模态模型（免费拍照识图 + AI 造型顾问）</span>
              </h3>
              <p class="text-xs text-[var(--muted-foreground)] mt-0.5">API Key 仅保存在你的本机浏览器（绝不写入公开仓库），可随下方手机配对码一键带到手机</p>
            </div>
          </div>

          <div class="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs space-y-1 text-[var(--muted-foreground)]">
            <div class="flex items-center justify-between gap-2">
              <strong class="text-[var(--foreground)]">快速配置 Gemini API Key：</strong>
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" class="text-[var(--link)] hover:underline font-medium shrink-0">去 Google AI Studio 获取 Key →</a>
            </div>
            <div>1. 在 Google AI Studio 点击 <strong>Create API Key</strong>，复制以 <code class="px-1 rounded bg-[var(--content,var(--background))]">AQ.</code> 或 <code class="px-1 rounded bg-[var(--content,var(--background))]">AIza</code> 开头的密钥。</div>
            <div>2. 推荐选择免费额度可用的 <code class="px-1 rounded bg-[var(--content,var(--background))]">gemini-3.8-flash</code> 或 <code class="px-1 rounded bg-[var(--content,var(--background))]">gemini-3.5-flash-lite</code>，代理地址<strong>直接留空</strong>，点击 <strong>测试连接</strong> 即可生效。</div>
          </div>

          <form id="api-settings-form" class="space-y-2.5">
            <label class="flex items-center justify-between p-2 rounded-xl bg-[var(--card)] border border-[var(--border)] cursor-pointer">
              <span class="text-xs font-medium text-[var(--foreground)]">启用外部多模态大模型（未启用或失败时自动回退本地引擎）</span>
              <input name="enabled" type="checkbox" ${cfg.enabled ? 'checked' : ''} class="accent-[var(--primary)] w-4 h-4" />
            </label>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>接口类型</span>
                <select name="provider" class="field-input text-xs" data-action="ai-provider-change">
                  <option value="gemini" ${isGemini ? 'selected' : ''}>Google Gemini（推荐）</option>
                  <option value="openai" ${!isGemini ? 'selected' : ''}>OpenAI / 兼容接口</option>
                </select>
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>模型名称</span>
                <input name="model" type="text" value="${uiEsc(cfg.model || (isGemini ? 'gemini-3.8-flash' : 'gpt-4o-mini'))}" class="field-input text-xs" placeholder="${isGemini ? 'gemini-3.8-flash' : 'gpt-4o-mini'}" />
              </label>
            </div>

            ${isGemini ? `
              <div class="space-y-1.5">
                <div class="flex flex-wrap gap-1.5">
                  ${Array.from(new Set([...GEMINI_MODEL_PRESETS.map(p => p.id), ...(appState.settingsModal.discoveredModels || [])])).map(id => `
                    <button type="button" class="chip-btn ${(cfg.model || 'gemini-3.8-flash') === id ? 'is-active' : ''}" data-action="select-gemini-model" data-val="${uiEsc(id)}">${uiEsc(id)}</button>
                  `).join('')}
                </div>
                <div class="text-[11px] text-[var(--muted-foreground)]">提示：免费 Key 推荐 <code>gemini-3.8-flash</code> / <code>gemini-3.5-flash-lite</code>；也可点「拉取可用模型」查看你的 Key 支持的全部模型。</div>
              </div>
            ` : ''}

            <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
              <span>${isGemini ? 'Gemini API Key（仅存本机浏览器）' : 'API Key（仅存本机浏览器）'}</span>
              <input name="apiKey" type="password" autocomplete="off" value="${uiEsc(cfg.apiKey)}" class="field-input text-xs" placeholder="${isGemini ? 'AQ.Ab8... 或 AIzaSy...' : 'sk-...'}" />
            </label>

            <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
              <span>${isGemini ? '自定义反向代理地址（可直连 Google 时请直接留空）' : 'API Base URL（OpenAI 兼容接口地址）'}</span>
              <input name="baseUrl" type="url" value="${uiEsc(cfg.baseUrl)}" class="field-input text-xs" placeholder="${isGemini ? '留空直连 Google 官方 API（无需手填）' : 'https://api.openai.com/v1'}" />
            </label>

            <div class="flex flex-wrap items-center justify-end gap-2">
              ${isGemini ? `<button type="button" id="btn-fetch-models" class="btn-secondary touch-target" data-action="fetch-gemini-models" ${appState.settingsModal.aiTestBusy ? 'disabled' : ''}>拉取可用模型</button>` : ''}
              <button type="button" id="btn-test-ai" class="btn-secondary touch-target" data-action="test-ai-config" ${appState.settingsModal.aiTestBusy ? 'disabled' : ''}>${appState.settingsModal.aiTestBusy ? '测试中…' : '测试连接'}</button>
              <button type="submit" id="btn-save-ai" class="btn-primary touch-target" ${appState.settingsModal.aiTestBusy ? 'disabled' : ''}>保存 AI 设置</button>
            </div>
          </form>

          ${aiStatusBoxHtml}
        </section>

        <!-- Highlighted Section 2: Dedicated AI Lookbook Image Generation API (Tencent Hunyuan Hy-Image-3.5-preview) -->
        <section id="image-api-settings-section" class="p-3.5 rounded-2xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-sm font-semibold text-[var(--foreground)] flex items-center gap-1.5">
                ${ICONS.image}
                <span>AI 搭配生图接口（Look 效果图专用 · 推荐腾讯混元 Hy-Image-3.5-preview）</span>
              </h3>
              <p class="text-xs text-[var(--muted-foreground)] mt-0.5">与上方免费 Gemini 识图独立分工：识图用免费 Gemini，Look 生图走高性价比国内模型，支持多件实拍单品融合</p>
            </div>
          </div>

          <div class="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs space-y-1 text-[var(--muted-foreground)]">
            <div class="flex items-center justify-between gap-2">
              <strong class="text-[var(--foreground)]">腾讯云 TokenHub 混元 3.5 快速接入：</strong>
              <a href="https://console.cloud.tencent.com/tokenhub/api-keys" target="_blank" rel="noopener noreferrer" class="text-[var(--link)] hover:underline font-medium shrink-0">打开 TokenHub 控制台 →</a>
            </div>
            <div>1. 粘贴你在腾讯云 TokenHub → <strong>API Key 管理</strong> 创建的 <code class="px-1 rounded bg-[var(--content,var(--background))]">sk-...</code> 密钥（仅存本机浏览器，不上传仓库）。</div>
            <div>2. 推荐 <code class="px-1 rounded bg-[var(--content,var(--background))]">hy-image-v3.5-preview</code> + <strong>2K 超清</strong>（约 ¥0.15/张，4K 约 ¥0.20/张，单次自动附带最多 6 件单品实拍图）。</div>
            <div>3. 生成的临时图会自动转存为超清本地图并随 GitHub 私有库永久同步。</div>
          </div>

          <form id="image-api-settings-form" class="space-y-2.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>生图服务商</span>
                <select name="provider" class="field-input text-xs" data-action="image-api-provider-change">
                  <option value="hunyuan_v35" ${isHunyuanImg ? 'selected' : ''}>腾讯混元 Hy-Image-3.5（推荐 · 多图融合）</option>
                  <option value="gemini" ${imgProv === 'gemini' ? 'selected' : ''}>Google Gemini（需开通付费层）</option>
                  <option value="openai_image" ${isOpenAiImg ? 'selected' : ''}>OpenAI 兼容生图（Seedream / CogView / 硅基流动）</option>
                </select>
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>生图模型名称</span>
                <input name="model" type="text" value="${uiEsc(imgCfg.model || (isHunyuanImg ? 'hy-image-v3.5-preview' : (isOpenAiImg ? 'doubao-seedream-4-5' : 'gemini-2.5-flash-image')))}" class="field-input text-xs" placeholder="${isHunyuanImg ? 'hy-image-v3.5-preview' : (isOpenAiImg ? 'doubao-seedream-4-5' : 'gemini-2.5-flash-image')}" />
              </label>
            </div>

            ${isHunyuanImg ? `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div class="space-y-1">
                  <div class="text-xs text-[var(--muted-foreground)]">快捷切换混元模型</div>
                  <div class="flex flex-wrap gap-1.5">
                    ${['hy-image-v3.5-preview', 'hy-image-v3'].map(id => `
                      <button type="button" class="chip-btn ${(imgCfg.model || 'hy-image-v3.5-preview') === id ? 'is-active' : ''}" data-action="select-hunyuan-model" data-val="${id}">${id}</button>
                    `).join('')}
                  </div>
                </div>
                <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                  <span>出图清晰度（3:4 竖版 Look）</span>
                  <select name="resolution" class="field-input text-xs">
                    ${IMAGE_RESOLUTION_PRESETS.map(p => `
                      <option value="${p.id}" ${(imgCfg.resolution || '2k') === p.id ? 'selected' : ''}>${uiEsc(p.label)}</option>
                    `).join('')}
                  </select>
                </label>
              </div>
            ` : ''}

            <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
              <span>${isHunyuanImg ? '腾讯云 TokenHub API Key（仅存本机浏览器）' : (isOpenAiImg ? '生图接口 API Key（仅存本机浏览器）' : 'Gemini 生图 Key（留空则复用上方 Gemini Key）')}</span>
              <input name="apiKey" type="password" autocomplete="off" value="${uiEsc(imgCfg.apiKey || '')}" class="field-input text-xs" placeholder="${isHunyuanImg ? 'sk-...（在 TokenHub → API Key 管理复制）' : (isOpenAiImg ? 'sk-...' : '留空复用上方 Gemini Key')}" />
            </label>

            <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
              <span>${isHunyuanImg ? '生图反代地址（可直连时留空；若浏览器报跨域 CORS 拦截则填 Cloudflare Worker 地址）' : (isOpenAiImg ? '生图接口 Base URL（如 https://ark.cn-beijing.volces.com/api/v3）' : '自定义反向代理地址（留空直连官方）')}</span>
              <input name="baseUrl" type="url" value="${uiEsc(imgCfg.baseUrl || '')}" class="field-input text-xs" placeholder="${isHunyuanImg ? '留空直连 tokenhub.tencentmaas.com；跨域时填 https://xxx.workers.dev' : (isOpenAiImg ? 'https://ark.cn-beijing.volces.com/api/v3' : '留空直连 Google 官方 API')}" />
            </label>

            <div class="flex flex-wrap items-center justify-end gap-2">
              <button type="button" id="btn-test-image-api" class="btn-secondary touch-target" data-action="test-image-api-config" ${appState.settingsModal.imgTestBusy ? 'disabled' : ''}>${appState.settingsModal.imgTestBusy ? '生图测试中…' : '测试生图 (1张)'}</button>
              <button type="submit" id="btn-save-image-api" class="btn-primary touch-target" ${appState.settingsModal.imgTestBusy ? 'disabled' : ''}>保存生图配置</button>
            </div>
          </form>

          ${imgStatusBoxHtml}

          ${isHunyuanImg ? `
            <details class="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--muted-foreground)]">
              <summary class="cursor-pointer font-medium text-[var(--foreground)] select-none">遇到浏览器跨域拦截（CORS）？一键部署免费 Cloudflare 转发站</summary>
              <div class="mt-2 space-y-2.5">
                <p class="leading-relaxed">腾讯云画完图返回的是 12 小时临时链接，浏览器安全策略会拦截网页直接把图抓到本地永久保存。部署一个你自己的免费 Cloudflare Worker（每天 10 万次免费，不存 Key 不存图），把生成的 <code class="px-1 rounded bg-[var(--content,var(--background))]">https://xxx.workers.dev</code> 填到上方「生图反代地址」即可永久保存超清图。</p>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <a href="https://deploy.workers.cloudflare.com/?url=https://github.com/eugene725/atelier-wardrobe" target="_blank" rel="noopener noreferrer" class="btn-primary !py-1.5 !px-3 text-xs">⚡ 一键部署到 Cloudflare Workers →</a>
                  <button type="button" class="btn-secondary !py-1 !px-2.5 text-[11px]" data-action="copy-cf-worker-code">或手动复制 Worker 代码</button>
                </div>
                <pre class="p-2.5 rounded-lg bg-[var(--content,var(--background))] border border-[var(--border)] overflow-x-auto text-[11px] leading-relaxed text-[var(--foreground)]"><code>${uiEsc(HUNYUAN_CF_WORKER_SNIPPET)}</code></pre>
              </div>
            </details>
          ` : ''}
        </section>

        <!-- Highlighted Section 3: GitHub Private Repo Sync & QR Pairing -->
        <section class="p-3.5 rounded-2xl bg-[var(--content,var(--background))] border border-[var(--border)] space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-sm font-semibold text-[var(--foreground)] flex items-center gap-1.5">
                ${ICONS.cloud}
                <span>GitHub 私有仓库云端同步（手机 / 电脑多端实时共享）</span>
              </h3>
              <p class="text-xs text-[var(--muted-foreground)] mt-0.5">你的衣橱数据与照片只存入自己的私有仓库，绝不经过第三方服务器</p>
            </div>
          </div>

          <div class="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs space-y-1 text-[var(--muted-foreground)]">
            <div class="flex items-center justify-between">
              <strong class="text-[var(--foreground)]">首次开通 3 步指引（仅需 1 分钟）：</strong>
              <a href="https://github.com/settings/tokens?type=beta" target="_blank" rel="noopener noreferrer" class="text-[var(--link)] hover:underline font-medium">去生成 Token →</a>
            </div>
            <div>1. 在 GitHub Fine-Grained Tokens 页面创建新 Token（建议有效期 1 年）。</div>
            <div>2. <strong>Repository access</strong> 仅勾选私有库 <code class="px-1 rounded bg-[var(--content,var(--background))]">${uiEsc(sc.owner)}/${uiEsc(sc.repo)}</code>。</div>
            <div>3. <strong>Permissions → Repository permissions → Contents</strong> 选择 <code class="px-1 rounded bg-[var(--content,var(--background))]">Read and write</code>，复制粘贴下方即可自动扫码配对手机。</div>
          </div>

          <form id="sync-settings-form" class="space-y-2.5">
            <label class="flex items-center justify-between p-2 rounded-xl bg-[var(--card)] border border-[var(--border)] cursor-pointer">
              <span class="text-xs font-medium text-[var(--foreground)]">开启云端双向自动同步</span>
              <input name="enabled" type="checkbox" ${sc.enabled ? 'checked' : ''} class="accent-[var(--primary)] w-4 h-4" />
            </label>

            <div class="grid grid-cols-3 gap-2">
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>GitHub 用户名</span>
                <input name="owner" type="text" value="${uiEsc(sc.owner)}" class="field-input text-xs" required />
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>私有数据库名</span>
                <input name="repo" type="text" value="${uiEsc(sc.repo)}" class="field-input text-xs" required />
              </label>
              <label class="text-xs text-[var(--muted-foreground)] space-y-1">
                <span>分支</span>
                <input name="branch" type="text" value="${uiEsc(sc.branch || 'main')}" class="field-input text-xs" required />
              </label>
            </div>

            <label class="block text-xs text-[var(--muted-foreground)] space-y-1">
              <span>Fine-Grained Personal Access Token（仅保存于本机浏览器）</span>
              <input name="token" type="password" autocomplete="off" value="${uiEsc(sc.token)}" class="field-input text-xs" placeholder="github_pat_..." />
            </label>

            <div class="flex flex-wrap items-center justify-end gap-2">
              <button type="button" id="btn-test-sync" class="btn-secondary touch-target" data-action="test-github-sync" ${appState.settingsModal.testBusy ? 'disabled' : ''}>测试连接</button>
              <button type="submit" id="btn-save-sync" class="btn-primary touch-target" ${appState.settingsModal.testBusy ? 'disabled' : ''}>保存并立即同步</button>
            </div>
          </form>

          ${statusBoxHtml}

          ${sc.token ? `
            <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-2.5 text-center">
              <div class="text-xs font-semibold text-[var(--foreground)] flex items-center justify-center gap-1.5">
                ${ICONS.qr}
                <span>手机一扫即连 · 免手动输入 Token</span>
              </div>
              ${hasAnyAiKeyForQr ? `
                <label class="inline-flex items-center justify-center gap-1.5 text-xs text-[var(--foreground)] cursor-pointer">
                  <input type="checkbox" ${appState.settingsModal.includeAiInQr ? 'checked' : ''} class="accent-[var(--primary)]" data-action="toggle-qr-ai" />
                  <span>配对二维码同时同步 AI 识图与生图 Key 到手机</span>
                </label>
              ` : ''}
              <canvas id="pairing-qr-canvas" class="mx-auto rounded-xl border border-[var(--border)] bg-white p-2"></canvas>
              <p class="text-xs text-[var(--muted-foreground)] leading-relaxed">
                用手机系统相机 / 浏览器扫描上方二维码，将自动导入同款私有库${hasAnyAiKeyForQr && appState.settingsModal.includeAiInQr ? '与 AI 识图/生图 ' : ''}配置（链接含专属访问令牌，请勿公开转发截图）。
              </p>
              <button type="button" class="btn-secondary w-full justify-center touch-target" data-action="copy-pairing-url">复制手机配对链接</button>
            </div>
          ` : ''}
        </section>

        <div class="space-y-2.5 pt-2 border-t border-[var(--border)]">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">数据备份与恢复（本地离线持久化）</h3>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-secondary" data-action="export-backup">导出 JSON 备份</button>
            <label for="import-backup-input" class="btn-secondary cursor-pointer">
              <span>导入恢复备份</span>
            </label>
            ${appState.settingsModal.confirmReset ? `
              <button type="button" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--error)] text-white" data-action="confirm-clear-wardrobe">确认清空全部单品与搭配</button>
              <button type="button" class="btn-secondary" data-action="cancel-clear-wardrobe">取消</button>
            ` : `
              <button type="button" class="btn-secondary text-[var(--error)]" data-action="ask-clear-wardrobe">清空衣橱数据</button>
            `}
          </div>
        </div>
      </div>
    </div>
  `;
}

function getSyncPillInfo() {
  const s = appState.syncState || { status: 'idle' };
  const cfg = appState.syncConfig || {};
  if (!cfg.enabled || !cfg.token) {
    return { cls: 'sync-pill-idle', dot: 'bg-[var(--muted-foreground)]', text: '仅本地' };
  }
  if (s.status === 'syncing') {
    return { cls: 'sync-pill-syncing', dot: 'bg-[var(--primary)] animate-pulse', text: '同步中…' };
  }
  if (s.status === 'error') {
    return { cls: 'sync-pill-error', dot: 'bg-[var(--error)]', text: '同步异常' };
  }
  let timeStr = '';
  if (cfg.lastSyncedAt) {
    try {
      timeStr = new Date(cfg.lastSyncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } catch {
      timeStr = '';
    }
  }
  return { cls: 'sync-pill-synced', dot: 'bg-[var(--success)]', text: timeStr ? `已同步 ${timeStr}` : '已连接云端' };
}

function renderToastOnly() {
  const host = document.getElementById('toast-slot');
  if (!host) return;
  if (!appState.toast) {
    host.innerHTML = '';
    return;
  }
  const colorCls = appState.toast.type === 'error'
    ? 'border-[var(--error)] text-[var(--error)]'
    : (appState.toast.type === 'warning' ? 'border-[var(--warning)] text-[var(--warning)]' : 'border-[var(--primary)] text-[var(--foreground)]');
  host.innerHTML = `
    <div id="toast-banner" class="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:left-auto sm:right-4 mx-auto sm:mx-0 z-[80] max-w-sm px-4 py-2.5 rounded-xl bg-[var(--card)] border ${colorCls} shadow-lg text-xs font-medium">
      ${uiEsc(appState.toast.message)}
    </div>
  `;
}

function renderLightbox() {
  const lb = appState.lightbox;
  if (!lb || !lb.src) return '';
  const zoom = Number(lb.zoom) || 1;
  return `
    <div class="fixed inset-0 z-[95] bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6" data-pinch-lightbox="1" data-action="close-lightbox">
      <div class="w-full max-w-5xl flex items-center justify-between gap-2 pb-2.5 text-white shrink-0" data-action="noop">
        <div class="text-xs sm:text-sm font-medium truncate">${uiEsc(lb.title || '超清预览')}</div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${[1, 1.5, 2.2].map(z => `
            <button type="button" class="px-2.5 py-1 rounded-lg text-xs font-medium ${Math.abs(zoom - z) < 0.15 ? 'bg-white text-black' : 'bg-white/15 hover:bg-white/25 text-white'}" data-action="lightbox-zoom" data-val="${z}">${z}×</button>
          `).join('')}
          <button type="button" class="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white ml-1" data-action="close-lightbox">关闭</button>
        </div>
      </div>
      <div class="lightbox-stage flex-1 w-full flex items-center justify-center min-h-0" data-action="close-lightbox">
        <img id="lightbox-main-img" src="${uiEsc(lb.src)}" alt="${uiEsc(lb.title || '超清预览')}" class="lightbox-img max-h-[85vh] max-w-[94vw] object-contain rounded-xl shadow-2xl cursor-zoom-in" style="transform:scale(${zoom});" data-action="lightbox-cycle-zoom" title="点击或双指缩放" />
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const prevModalScroll = root.querySelector('.modal-scroll')?.scrollTop || 0;
  const prevDrawerScroll = root.querySelector('.drawer-scroll')?.scrollTop || 0;

  const tabs = [
    ['items', '单品库', ICONS.hanger, appState.items.length],
    ['outfits', '搭配库', ICONS.layers, appState.outfits.length],
    ['studio', '搭配台', ICONS.grid, appState.studio.itemIds.length],
    ['ai', 'AI 造型师', ICONS.sparkles, null],
  ];

  const syncPill = getSyncPillInfo();
  const darkNow = isDarkThemeActive();

  let mainContent = '';
  if (appState.activeTab === 'items') mainContent = renderItemsView();
  else if (appState.activeTab === 'outfits') mainContent = renderOutfitsView();
  else if (appState.activeTab === 'studio') mainContent = renderStudioView();
  else mainContent = renderAiView();

  root.innerHTML = `
    <header class="sticky top-0 z-40 glass-header backdrop-blur-md border-b border-[var(--border)] safe-top">
      <div class="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
        <div class="flex items-center gap-2.5 shrink-0">
          <div class="w-8 h-8 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center font-bold text-sm">素</div>
          <div>
            <h1 class="text-sm font-bold tracking-tight text-[var(--foreground)] leading-none">素衣阁</h1>
            <p class="hidden sm:block text-xs text-[var(--muted-foreground)] mt-0.5">智能电子衣橱</p>
          </div>
        </div>

        <nav id="desktop-top-nav" class="hidden lg:flex items-center gap-1">
          ${tabs.map(([key, label, icon, count]) => `
            <button type="button" id="nav-tab-${key}" class="nav-tab ${appState.activeTab === key ? 'is-active' : ''}" data-action="switch-tab" data-tab="${key}">
              ${icon}
              <span>${label}</span>
              ${count !== null ? `<span class="px-1.5 py-0.5 rounded-full text-xs bg-[var(--content,var(--background))] border border-[var(--border)] text-[var(--muted-foreground)] tabular-nums">${count}</span>` : ''}
            </button>
          `).join('')}
        </nav>

        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="btn-sync-pill" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-medium ${syncPill.cls}" data-action="sync-now" title="点击立即执行云端双向同步">
            <span class="w-1.5 h-1.5 rounded-full ${syncPill.dot}"></span>
            <span class="max-w-[96px] truncate">${uiEsc(syncPill.text)}</span>
          </button>
          <button type="button" id="btn-toggle-theme" class="btn-secondary !px-2" data-action="toggle-theme" title="${darkNow ? '切换至浅色模式' : '切换至深色模式'}">
            ${darkNow ? ICONS.sun : ICONS.moon}
          </button>
          <button type="button" id="btn-open-upload" class="hidden lg:inline-flex btn-primary" data-action="open-upload">
            ${ICONS.upload}
            <span>导入 / 识图</span>
          </button>
          <button type="button" id="btn-open-settings" class="btn-secondary !px-2.5" data-action="open-settings" title="云端同步、扫码配对与数据设置">
            ${ICONS.settings}
          </button>
        </div>
      </div>
    </header>

    <main id="app-main" class="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-6">
      ${mainContent}
    </main>

    <!-- Mobile & Foldable Unfolded Fixed 5-Slot Bottom Navigation -->
    ${appState.selection.mode ? '' : `
      <nav id="mobile-bottom-bar" class="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border)] mobile-bottom-nav" aria-label="移动端与折叠屏主导航">
        <div class="grid grid-cols-5 items-center max-w-2xl mx-auto px-2 sm:px-6 pt-1.5">
          <button type="button" id="mnav-items" class="flex flex-col items-center justify-center gap-0.5 py-1 text-xs touch-target ${appState.activeTab === 'items' ? 'text-[var(--foreground)] font-semibold' : 'text-[var(--muted-foreground)]'}" data-action="switch-tab" data-tab="items">
            ${ICONS.hanger}
            <span>单品库</span>
          </button>
          <button type="button" id="mnav-outfits" class="flex flex-col items-center justify-center gap-0.5 py-1 text-xs touch-target ${appState.activeTab === 'outfits' ? 'text-[var(--foreground)] font-semibold' : 'text-[var(--muted-foreground)]'}" data-action="switch-tab" data-tab="outfits">
            ${ICONS.layers}
            <span>搭配库</span>
          </button>
          <div class="flex items-center justify-center">
            <button type="button" id="btn-mobile-add" class="inline-flex items-center justify-center gap-1 px-3.5 sm:px-5 py-2 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-semibold shadow-sm touch-target" data-action="open-upload">
              ${ICONS.plus}
              <span>识图</span>
            </button>
          </div>
          <button type="button" id="mnav-studio" class="flex flex-col items-center justify-center gap-0.5 py-1 text-xs touch-target ${appState.activeTab === 'studio' ? 'text-[var(--foreground)] font-semibold' : 'text-[var(--muted-foreground)]'}" data-action="switch-tab" data-tab="studio">
            ${ICONS.grid}
            <span>搭配台</span>
          </button>
          <button type="button" id="mnav-ai" class="flex flex-col items-center justify-center gap-0.5 py-1 text-xs touch-target ${appState.activeTab === 'ai' ? 'text-[var(--foreground)] font-semibold' : 'text-[var(--muted-foreground)]'}" data-action="switch-tab" data-tab="ai">
            ${ICONS.sparkles}
            <span>AI 造型</span>
          </button>
        </div>
      </nav>
    `}

    ${appState.globalDragging ? `
      <div class="fixed inset-0 z-[90] glass-overlay backdrop-blur-md flex items-center justify-center p-6 pointer-events-none">
        <div class="max-w-md w-full border-2 border-dashed border-[var(--primary)] rounded-3xl p-8 text-center bg-[var(--card)] space-y-2 shadow-2xl">
          <div class="mx-auto w-12 h-12 rounded-full badge-soft-primary flex items-center justify-center">${ICONS.upload}</div>
          <div class="text-base font-semibold text-[var(--foreground)]">松手即可自动识别单品或导入 Notion 导出包</div>
          <div class="text-xs text-[var(--muted-foreground)]">支持衣物照片（AI 分类/主色/抠图）及 Notion .zip / .csv 文件</div>
        </div>
      </div>
    ` : ''}

    ${renderSelectionBar()}
    ${renderItemDrawer()}
    ${renderOutfitDrawer()}
    ${renderUploadModal()}
    ${renderSettingsModal()}
    ${renderLightbox()}
    <div id="toast-slot"></div>
  `;

  if (prevModalScroll > 0) {
    const ms = root.querySelector('.modal-scroll');
    if (ms) ms.scrollTop = prevModalScroll;
  }
  if (prevDrawerScroll > 0) {
    const ds = root.querySelector('.drawer-scroll');
    if (ds) ds.scrollTop = prevDrawerScroll;
  }

  // Paint live QR canvas when settings modal is open and token exists
  const qrCanvas = document.getElementById('pairing-qr-canvas');
  if (qrCanvas && appState.settingsModal.open) {
    const cfg = getSyncDraftConfigFromDom();
    if (cfg.token) {
      const aiCfg = appState.settingsModal.includeAiInQr ? getAiDraftConfigFromDom() : null;
      const imgCfg = appState.settingsModal.includeAiInQr ? getImageApiDraftConfigFromDom() : null;
      const pairingUrl = buildPairingUrl(cfg, getPairingBaseUrl(), aiCfg, imgCfg);
      appState.settingsModal.pairingUrl = pairingUrl;
      renderQrToCanvas(qrCanvas, pairingUrl, 192);
    }
  }

  renderToastOnly();
}

// ---------- Event Delegation ----------

function bindEvents() {
  const root = document.getElementById('app');
  let suppressNextClickUntil = 0;

  root.addEventListener('click', (e) => {
    if (Date.now() < suppressNextClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'switch-tab') {
      exitSelectionMode();
      appState.activeTab = btn.dataset.tab;
      render();
      return;
    }

    // Multi-select & Batch Operations
    if (action === 'toggle-selection-mode') {
      const kind = btn.dataset.kind === 'outfits' ? 'outfits' : 'items';
      if (isSelectionActive(kind)) {
        exitSelectionMode();
        render();
      } else {
        enterSelectionMode(kind, '');
      }
      return;
    }
    if (action === 'toggle-select-card') {
      e.stopPropagation();
      const kind = btn.dataset.kind === 'outfits' ? 'outfits' : 'items';
      toggleCardSelection(kind, btn.dataset.id);
      return;
    }
    if (action === 'exit-selection') {
      exitSelectionMode();
      render();
      return;
    }
    if (action === 'batch-select-all') {
      const mode = appState.selection.mode;
      if (!mode) return;
      const visibleIds = (mode === 'items' ? getFilteredItems() : getFilteredOutfits()).map(x => x.id);
      const allSelected = visibleIds.length > 0 && visibleIds.every(id => appState.selection.ids.includes(id));
      appState.selection.ids = allSelected ? [] : [...visibleIds];
      appState.selection.confirmDelete = false;
      render();
      return;
    }
    if (action === 'batch-ask-delete') {
      if (!appState.selection.ids.length) return;
      appState.selection.editPanel = null;
      appState.selection.confirmDelete = true;
      render();
      return;
    }
    if (action === 'batch-cancel-delete') {
      appState.selection.confirmDelete = false;
      render();
      return;
    }
    if (action === 'batch-confirm-delete') {
      const mode = appState.selection.mode;
      const ids = [...appState.selection.ids];
      if (!mode || !ids.length) return;
      const now = touchNow();
      if (mode === 'items') {
        const res = batchDeleteItems(
          {
            items: appState.items,
            outfits: appState.outfits,
            deletedIds: appState.deletedIds,
            studioItemIds: appState.studio.itemIds,
          },
          ids,
          now
        );
        appState.items = res.items;
        appState.outfits = res.outfits;
        appState.deletedIds = res.deletedIds;
        appState.studio.itemIds = res.studioItemIds;
        exitSelectionMode();
        persistState();
        const extra = res.removedOrphanOutfits > 0 ? `，并同步清理 ${res.removedOrphanOutfits} 套空搭配` : '';
        showToast(`已批量删除 ${res.removedItems} 件单品${extra}`);
      } else {
        const res = batchDeleteOutfits(
          { outfits: appState.outfits, deletedIds: appState.deletedIds },
          ids,
          now
        );
        appState.outfits = res.outfits;
        appState.deletedIds = res.deletedIds;
        exitSelectionMode();
        persistState();
        showToast(`已批量删除 ${res.removedOutfits} 套搭配`);
      }
      render();
      return;
    }
    if (action === 'batch-to-studio') {
      if (appState.selection.mode !== 'items' || !appState.selection.ids.length) return;
      const pickedIds = appState.selection.ids.filter(id => Boolean(getItemById(id))).slice(0, 8);
      if (!pickedIds.length) return;
      appState.studio.editingOutfitId = null;
      appState.studio.itemIds = pickedIds;
      appState.studio.name = '';
      appState.studio.imageDataUrl = '';
      appState.studio.aiGeneratedLook = false;
      exitSelectionMode();
      appState.activeTab = 'studio';
      showToast(`已将 ${pickedIds.length} 件单品送入搭配台，可直接生成 Look`);
      render();
      return;
    }
    if (action === 'batch-wear-outfits') {
      if (appState.selection.mode !== 'outfits' || !appState.selection.ids.length) return;
      const now = touchNow();
      const ids = [...appState.selection.ids];
      const res = batchUpdateOutfitsMetadata(appState.outfits, ids, { incrementWear: true }, now);
      appState.outfits = res.outfits;
      // Also increment linked items once per selected outfit
      const today = now.slice(0, 10);
      for (const oid of ids) {
        const o = appState.outfits.find(x => x.id === oid);
        if (!o) continue;
        for (const itemId of (o.itemIds || [])) {
          const it = getItemById(itemId);
          if (it) {
            it.wearCount = (Number(it.wearCount) || 0) + 1;
            it.lastWorn = today;
            it.updatedAt = now;
          }
        }
      }
      exitSelectionMode();
      persistState();
      showToast(`已为 ${res.updatedCount} 套搭配及关联单品记录穿着 +1`);
      render();
      return;
    }
    if (action === 'batch-open-season') {
      appState.selection.confirmDelete = false;
      appState.selection.editPanel = appState.selection.editPanel === 'season' ? null : 'season';
      render();
      return;
    }
    if (action === 'batch-open-category') {
      appState.selection.confirmDelete = false;
      appState.selection.editPanel = appState.selection.editPanel === 'category' ? null : 'category';
      render();
      return;
    }
    if (action === 'batch-close-panel') {
      appState.selection.editPanel = null;
      render();
      return;
    }
    if (action === 'batch-draft-season') {
      const s = btn.dataset.val;
      const set = new Set(appState.selection.draftSeasons || []);
      if (set.has(s) && set.size > 1) set.delete(s);
      else set.add(s);
      appState.selection.draftSeasons = SEASONS.filter(x => set.has(x));
      render();
      return;
    }
    if (action === 'batch-apply-season') {
      const mode = appState.selection.mode;
      const ids = [...appState.selection.ids];
      const seasons = appState.selection.draftSeasons || [];
      if (!mode || !ids.length || !seasons.length) return;
      const now = touchNow();
      if (mode === 'items') {
        const res = batchUpdateItemsMetadata(appState.items, ids, { seasons }, now);
        appState.items = res.items;
        showToast(`已更新 ${res.updatedCount} 件单品季节为：${seasons.join(' / ')}`);
      } else {
        const res = batchUpdateOutfitsMetadata(appState.outfits, ids, { seasons }, now);
        appState.outfits = res.outfits;
        showToast(`已更新 ${res.updatedCount} 套搭配季节为：${seasons.join(' / ')}`);
      }
      exitSelectionMode();
      persistState();
      render();
      return;
    }
    if (action === 'batch-apply-category') {
      if (appState.selection.mode !== 'items' || !appState.selection.ids.length) return;
      const cat = btn.dataset.val;
      if (!cat) return;
      const now = touchNow();
      const res = batchUpdateItemsMetadata(appState.items, appState.selection.ids, { category: cat }, now);
      appState.items = res.items;
      exitSelectionMode();
      persistState();
      showToast(`已将 ${res.updatedCount} 件单品分类修改为「${cat}」`);
      render();
      return;
    }

    if (action === 'toggle-mobile-filters') {
      appState.mobileFiltersOpen = !appState.mobileFiltersOpen;
      render();
      return;
    }

    if (action === 'item-cat') {
      appState.itemFilters.category = btn.dataset.val;
      render();
      return;
    }
    if (action === 'item-season') {
      appState.itemFilters.season = btn.dataset.val;
      render();
      return;
    }
    if (action === 'item-group') {
      appState.itemFilters.groupBy = btn.dataset.val;
      render();
      return;
    }
    if (action === 'reset-item-filters') {
      appState.itemFilters = { category: '全部', season: '四季', groupBy: 'none', sortBy: 'recent', search: '' };
      render();
      return;
    }

    if (action === 'outfit-season') {
      appState.outfitFilters.season = btn.dataset.val;
      render();
      return;
    }
    if (action === 'outfit-group') {
      appState.outfitFilters.groupBy = btn.dataset.val;
      render();
      return;
    }

    if (action === 'open-item') {
      e.stopPropagation();
      appState.selectedOutfitId = null;
      appState.confirmDeleteItemId = null;
      appState.selectedItemId = btn.dataset.id;
      render();
      return;
    }
    if (action === 'open-outfit') {
      e.stopPropagation();
      appState.selectedItemId = null;
      appState.confirmDeleteOutfitId = null;
      if (appState.selectedOutfitId !== btn.dataset.id) {
        appState.outfitEditor = { pickerOpen: false, category: '全部', search: '', swappingItemId: '' };
      }
      appState.selectedOutfitId = btn.dataset.id;
      render();
      return;
    }
    if (action === 'close-drawers') {
      if (btn.classList.contains('drawer-backdrop') && e.target !== btn) return;
      appState.selectedItemId = null;
      appState.selectedOutfitId = null;
      appState.confirmDeleteItemId = null;
      appState.confirmDeleteOutfitId = null;
      appState.outfitEditor = { pickerOpen: false, category: '全部', search: '', swappingItemId: '' };
      render();
      return;
    }

    if (action === 'wear-item') {
      e.stopPropagation();
      wearItemOnce(btn.dataset.id);
      return;
    }
    if (action === 'wear-outfit') {
      e.stopPropagation();
      wearOutfitOnce(btn.dataset.id);
      return;
    }

    if (action === 'ai-from-item') {
      e.stopPropagation();
      const item = getItemById(btn.dataset.id);
      appState.selectedItemId = null;
      appState.selectedOutfitId = null;
      appState.activeTab = 'ai';
      appState.ai.subTab = 'recommend';
      appState.ai.recOpts.mustIncludeItemId = btn.dataset.id;
      if (item && item.seasons && item.seasons.includes('冬') && !item.seasons.includes('夏')) {
        appState.ai.recOpts.temperature = 10;
      } else if (item && item.seasons && item.seasons.includes('夏') && !item.seasons.includes('冬')) {
        appState.ai.recOpts.temperature = 26;
      } else {
        appState.ai.recOpts.temperature = 18;
      }
      appState.ai.recResults = generateSmartOutfits(appState.items, appState.ai.recOpts);
      render();
      return;
    }

    if (action === 'studio-add-and-go') {
      const id = btn.dataset.id;
      if (!appState.studio.itemIds.includes(id)) appState.studio.itemIds.push(id);
      appState.selectedItemId = null;
      appState.activeTab = 'studio';
      render();
      return;
    }

    if (action === 'edit-item-season') {
      const item = getItemById(btn.dataset.id);
      if (!item) return;
      const s = btn.dataset.val;
      const set = new Set(item.seasons || []);
      if (set.has(s) && set.size > 1) set.delete(s);
      else set.add(s);
      item.seasons = SEASONS.filter(x => set.has(x));
      item.updatedAt = touchNow();
      persistState();
      render();
      return;
    }

    if (action === 'edit-outfit-season') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.id);
      if (!outfit) return;
      // Preserve unsaved form text inputs before re-render
      const form = document.getElementById('edit-outfit-form');
      if (form) {
        const fd = new FormData(form);
        outfit.name = String(fd.get('name') || outfit.name).trim() || outfit.name;
        outfit.occasion = String(fd.get('occasion') || outfit.occasion);
        outfit.style = String(fd.get('style') || outfit.style);
        outfit.notes = String(fd.get('notes') || '').trim();
      }
      const s = btn.dataset.val;
      const set = new Set(outfit.seasons || []);
      if (set.has(s) && set.size > 1) set.delete(s);
      else set.add(s);
      outfit.seasons = SEASONS.filter(x => set.has(x));
      outfit.updatedAt = touchNow();
      persistState();
      render();
      return;
    }

    if (action === 'toggle-item-cutout') {
      const item = getItemById(btn.dataset.id);
      if (!item) return;
      item.useCutout = btn.dataset.val === '1';
      item.updatedAt = touchNow();
      persistState();
      render();
      return;
    }

    if (action === 'ask-delete-item') {
      appState.confirmDeleteItemId = btn.dataset.id;
      render();
      return;
    }
    if (action === 'cancel-delete-item') {
      appState.confirmDeleteItemId = null;
      render();
      return;
    }
    if (action === 'confirm-delete-item') {
      const id = btn.dataset.id;
      const now = touchNow();
      appState.deletedIds[id] = now;
      appState.items = appState.items.filter(i => i.id !== id);
      // Clean references in outfits
      appState.outfits = appState.outfits
        .map(o => {
          const nextIds = (o.itemIds || []).filter(x => x !== id);
          if (nextIds.length !== (o.itemIds || []).length) {
            return { ...o, itemIds: nextIds, updatedAt: now };
          }
          return o;
        })
        .filter(o => {
          if (o.itemIds.length < 1) {
            appState.deletedIds[o.id] = now;
            return false;
          }
          return true;
        });
      appState.studio.itemIds = appState.studio.itemIds.filter(x => x !== id);
      appState.selectedItemId = null;
      appState.confirmDeleteItemId = null;
      persistState();
      showToast('已删除单品并同步更新相关搭配');
      render();
      return;
    }

    if (action === 'ask-delete-outfit') {
      appState.confirmDeleteOutfitId = btn.dataset.id;
      render();
      return;
    }
    if (action === 'cancel-delete-outfit') {
      appState.confirmDeleteOutfitId = null;
      render();
      return;
    }
    if (action === 'confirm-delete-outfit') {
      const id = btn.dataset.id;
      appState.deletedIds[id] = touchNow();
      appState.outfits = appState.outfits.filter(o => o.id !== id);
      appState.selectedOutfitId = null;
      appState.confirmDeleteOutfitId = null;
      persistState();
      showToast('已从搭配库删除该搭配');
      render();
      return;
    }

    if (action === 'edit-outfit-studio') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.id);
      if (outfit) loadOutfitIntoStudio(outfit, true);
      return;
    }

    if (action === 'outfit-apply-swap') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.oid);
      if (!outfit) return;
      const res = swapOutfitItem(outfit, btn.dataset.remove, btn.dataset.add, touchNow());
      if (res.swapped) {
        Object.assign(outfit, res.outfit);
        persistState();
        showToast('已采纳 AI 替换建议，搭配分数已提升');
        render();
      }
      return;
    }
    if (action === 'outfit-toggle-item-picker') {
      appState.outfitEditor.pickerOpen = !appState.outfitEditor.pickerOpen;
      if (!appState.outfitEditor.pickerOpen) {
        appState.outfitEditor.swappingItemId = '';
      }
      render();
      return;
    }
    if (action === 'outfit-picker-cat') {
      appState.outfitEditor.category = btn.dataset.val || '全部';
      render();
      return;
    }
    if (action === 'outfit-swap-slot') {
      const itemId = btn.dataset.itemId || '';
      const cat = btn.dataset.cat || '全部';
      appState.outfitEditor.pickerOpen = true;
      appState.outfitEditor.swappingItemId = itemId;
      appState.outfitEditor.category = CATEGORIES.includes(cat) ? cat : '全部';
      appState.outfitEditor.search = '';
      render();
      return;
    }
    if (action === 'outfit-cancel-swap') {
      appState.outfitEditor.swappingItemId = '';
      render();
      return;
    }
    if (action === 'outfit-remove-item') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.oid);
      const itemId = btn.dataset.itemId || '';
      if (!outfit || !itemId) return;
      if ((outfit.itemIds || []).length <= 1) {
        showToast('搭配至少保留 1 件单品；如要替换请点「替换」按钮', 'warning');
        return;
      }
      const removedItem = getItemById(itemId);
      const res = toggleOutfitItemLink(outfit, itemId, touchNow());
      Object.assign(outfit, res.outfit);
      if (appState.outfitEditor.swappingItemId === itemId) {
        appState.outfitEditor.swappingItemId = '';
      }
      persistState();
      showToast(`已从搭配中移除「${removedItem?.name || '该单品'}」`);
      render();
      return;
    }
    if (action === 'outfit-toggle-item') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.oid);
      const itemId = btn.dataset.itemId || '';
      if (!outfit || !itemId) return;
      const itemObj = getItemById(itemId);
      const now = touchNow();
      if (appState.outfitEditor.swappingItemId) {
        const res = swapOutfitItem(outfit, appState.outfitEditor.swappingItemId, itemId, now);
        if (res.swapped) {
          Object.assign(outfit, res.outfit);
          appState.outfitEditor.swappingItemId = '';
          persistState();
          showToast(`已替换为「${itemObj?.name || '新单品'}」`);
          render();
        }
        return;
      }
      if ((outfit.itemIds || []).includes(itemId) && (outfit.itemIds || []).length <= 1) {
        showToast('搭配至少保留 1 件单品', 'warning');
        return;
      }
      const res = toggleOutfitItemLink(outfit, itemId, now);
      Object.assign(outfit, res.outfit);
      persistState();
      showToast(res.action === 'added' ? `已关联「${itemObj?.name || '单品'}」到此搭配` : `已取消关联「${itemObj?.name || '单品'}」`);
      render();
      return;
    }
    if (action === 'outfit-temp-preset') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.id);
      if (!outfit) return;
      const mn = Number(btn.dataset.min);
      const mx = Number(btn.dataset.max);
      if (Number.isFinite(mn) && Number.isFinite(mx)) {
        outfit.tempRange = [mn, mx];
        outfit.updatedAt = touchNow();
        persistState();
        render();
      }
      return;
    }
    if (action === 'outfit-set-rating') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.id);
      if (!outfit) return;
      outfit.rating = Math.max(1, Math.min(5, Number(btn.dataset.val) || 5));
      outfit.updatedAt = touchNow();
      persistState();
      render();
      return;
    }
    if (action === 'duplicate-outfit') {
      const outfit = appState.outfits.find(o => o.id === btn.dataset.id);
      if (!outfit) return;
      const copy = duplicateOutfitRecord(outfit, uid('outfit'), touchNow());
      if (copy) {
        appState.outfits.unshift(copy);
        appState.selectedOutfitId = copy.id;
        appState.outfitEditor = { pickerOpen: true, category: '全部', search: '', swappingItemId: '' };
        persistState();
        showToast(`已复制搭配「${copy.name}」，可直接增减或替换单品`);
        render();
      }
      return;
    }

    // Outfit Look photo & HD Lightbox actions
    if (action === 'toggle-outfit-view') {
      e.stopPropagation();
      const id = btn.dataset.id;
      appState.outfitViewMode[id] = appState.outfitViewMode[id] === 'collage' ? 'look' : 'collage';
      render();
      return;
    }
    if (action === 'set-outfit-view') {
      e.stopPropagation();
      const id = btn.dataset.id;
      appState.outfitViewMode[id] = btn.dataset.mode === 'collage' ? 'collage' : 'look';
      render();
      return;
    }
    if (action === 'trigger-outfit-photo') {
      e.stopPropagation();
      appState.pendingLookUploadTarget = { type: 'outfit', id: btn.dataset.id };
      const inp = document.getElementById('outfit-photo-input');
      if (inp) inp.click();
      return;
    }
    if (action === 'trigger-studio-photo') {
      e.stopPropagation();
      appState.pendingLookUploadTarget = { type: 'studio' };
      const inp = document.getElementById('outfit-photo-input');
      if (inp) inp.click();
      return;
    }
    if (action === 'generate-outfit-look') {
      e.stopPropagation();
      handleGenerateOutfitLook(btn.dataset.id);
      return;
    }
    if (action === 'generate-studio-look') {
      e.stopPropagation();
      handleGenerateStudioLook();
      return;
    }
    if (action === 'remove-outfit-photo') {
      e.stopPropagation();
      const outfit = appState.outfits.find(o => o.id === btn.dataset.id);
      if (!outfit) return;
      outfit.imageDataUrl = '';
      outfit.imagePath = '';
      outfit.aiGeneratedLook = false;
      delete outfit.imageDirty;
      outfit.updatedAt = touchNow();
      delete appState.outfitViewMode[outfit.id];
      persistState();
      showToast('已移除该搭配的 Look 效果图');
      render();
      return;
    }
    if (action === 'clear-studio-photo') {
      e.stopPropagation();
      appState.studio.imageDataUrl = '';
      appState.studio.aiGeneratedLook = false;
      render();
      return;
    }
    if (action === 'noop') {
      e.stopPropagation();
      return;
    }
    if (action === 'grid-zoom') {
      e.stopPropagation();
      const target = btn.dataset.target === 'outfits' ? 'outfits' : 'items';
      const cur = getGridColumns(target);
      const next = btn.dataset.dir === 'in' ? cur - 1 : cur + 1;
      if (setGridColumns(target, next, false)) {
        render();
      }
      return;
    }
    if (action === 'open-lightbox') {
      e.stopPropagation();
      let src = '';
      let title = '';
      if (btn.dataset.outfitId) {
        const outfit = appState.outfits.find(o => o.id === btn.dataset.outfitId);
        if (outfit?.imageDataUrl) {
          src = outfit.imageDataUrl;
          title = `${outfit.name}${outfit.aiGeneratedLook ? ' · AI Look' : ' · Look 实拍'}`;
        }
      } else if (btn.dataset.itemId) {
        const item = getItemById(btn.dataset.itemId);
        if (item) {
          src = getItemVisualSrc(item);
          title = item.name;
        }
      } else if (btn.dataset.recIdx !== undefined) {
        const rec = appState.ai.recResults[Number(btn.dataset.recIdx)];
        if (rec?.imageDataUrl) {
          src = rec.imageDataUrl;
          title = `${rec.name} · AI 推荐 Look`;
        }
      } else if (btn.dataset.studioLook && appState.studio.imageDataUrl) {
        src = appState.studio.imageDataUrl;
        title = appState.studio.name || '搭配台 Look 预览';
      }
      if (src) {
        appState.lightbox = { src, title, zoom: 1 };
        render();
      }
      return;
    }
    if (action === 'lightbox-zoom') {
      e.stopPropagation();
      if (appState.lightbox) {
        appState.lightbox.zoom = Math.max(1, Math.min(3, Number(btn.dataset.val) || 1));
        render();
      }
      return;
    }
    if (action === 'lightbox-cycle-zoom') {
      e.stopPropagation();
      if (appState.lightbox) {
        const cur = Number(appState.lightbox.zoom) || 1;
        appState.lightbox.zoom = cur < 1.35 ? 1.5 : (cur < 2.0 ? 2.2 : 1);
        render();
      }
      return;
    }
    if (action === 'close-lightbox') {
      e.stopPropagation();
      appState.lightbox = null;
      render();
      return;
    }

    if (action === 'go-studio' || action === 'new-studio-outfit') {
      if (action === 'new-studio-outfit') {
        appState.studio.editingOutfitId = null;
        appState.studio.name = '';
        appState.studio.imageDataUrl = '';
        appState.studio.aiGeneratedLook = false;
      }
      appState.activeTab = 'studio';
      render();
      return;
    }
    if (action === 'go-ai') {
      appState.activeTab = 'ai';
      render();
      return;
    }

    // Studio actions
    if (action === 'studio-look-style') {
      appState.studio.lookOpts = { ...(appState.studio.lookOpts || DEFAULT_LOOK_OPTIONS), stylePreset: btn.dataset.val };
      render();
      return;
    }
    if (action === 'studio-toggle-item') {
      const id = btn.dataset.id;
      const idx = appState.studio.itemIds.indexOf(id);
      if (idx >= 0) appState.studio.itemIds.splice(idx, 1);
      else appState.studio.itemIds.push(id);
      render();
      return;
    }
    if (action === 'studio-clear') {
      appState.studio.itemIds = [];
      appState.studio.editingOutfitId = null;
      appState.studio.imageDataUrl = '';
      appState.studio.aiGeneratedLook = false;
      render();
      return;
    }
    if (action === 'studio-random') {
      const recs = generateSmartOutfits(appState.items, {
        temperature: appState.studio.temperature,
        occasion: appState.studio.occasion,
        limit: 5,
      });
      if (recs.length) {
        const pick = recs[Math.floor(Math.random() * recs.length)];
        appState.studio.itemIds = [...pick.itemIds];
        if (!appState.studio.editingOutfitId) appState.studio.name = pick.name;
        appState.studio.seasons = [...pick.seasons];
        render();
      }
      return;
    }
    if (action === 'studio-apply-swap') {
      appState.studio.itemIds = appState.studio.itemIds.map(id => (id === btn.dataset.remove ? btn.dataset.add : id));
      showToast('已替换单品');
      render();
      return;
    }
    if (action === 'studio-season') {
      const s = btn.dataset.val;
      const set = new Set(appState.studio.seasons);
      if (set.has(s) && set.size > 1) set.delete(s);
      else set.add(s);
      appState.studio.seasons = SEASONS.filter(x => set.has(x));
      render();
      return;
    }
    if (action === 'studio-detach-edit') {
      appState.studio.editingOutfitId = null;
      appState.studio.name = `${appState.studio.name} (副本)`;
      render();
      return;
    }
    if (action === 'studio-save') {
      if (appState.studio.itemIds.length < 2) {
        showToast('请至少在画布中加入 2 件单品再保存搭配', 'warning');
        return;
      }
      const nameInput = document.getElementById('studio-outfit-name');
      const notesInput = document.getElementById('studio-outfit-notes');
      const nameVal = (nameInput ? nameInput.value : appState.studio.name).trim() || `${appState.studio.occasion}质感搭配`;
      const notesVal = (notesInput ? notesInput.value : appState.studio.notes).trim();
      const tempRange = [Math.max(-5, appState.studio.temperature - 4), Math.min(35, appState.studio.temperature + 5)];
      const now = touchNow();
      const shouldAutoGen = Boolean(appState.studio.autoGenerateOnSave);
      const savedLookOpts = { ...DEFAULT_LOOK_OPTIONS, ...(appState.studio.lookOpts || {}) };

      if (appState.studio.editingOutfitId) {
        const target = appState.outfits.find(o => o.id === appState.studio.editingOutfitId);
        if (target) {
          target.name = nameVal;
          target.itemIds = [...appState.studio.itemIds];
          target.seasons = [...appState.studio.seasons];
          target.occasion = appState.studio.occasion;
          target.style = appState.studio.style;
          target.tempRange = tempRange;
          target.notes = notesVal;
          if (appState.studio.imageDataUrl !== (target.imageDataUrl || '')) {
            target.imageDataUrl = appState.studio.imageDataUrl || '';
            if (!target.imageDataUrl) {
              target.imagePath = '';
              delete target.imageDirty;
            } else {
              target.imageDirty = true;
            }
          }
          target.aiGeneratedLook = Boolean(appState.studio.aiGeneratedLook && target.imageDataUrl);
          target.updatedAt = now;
          persistState();
          showToast(`已更新搭配「${nameVal}」`);
          appState.activeTab = 'outfits';
          render();
          if (shouldAutoGen && !target.imageDataUrl && resolveEffectiveImageConfig(appState.apiConfig, appState.imageApiConfig)) {
            handleGenerateOutfitLook(target.id, savedLookOpts);
          }
          return;
        }
      }

      const newOutfit = {
        id: uid('outfit'),
        name: nameVal,
        itemIds: [...appState.studio.itemIds],
        seasons: [...appState.studio.seasons],
        occasion: appState.studio.occasion,
        style: appState.studio.style,
        tempRange,
        rating: 5,
        wearCount: 0,
        lastWorn: '',
        imageDataUrl: appState.studio.imageDataUrl || '',
        aiGeneratedLook: Boolean(appState.studio.aiGeneratedLook && appState.studio.imageDataUrl),
        notes: notesVal,
        createdAt: now,
        updatedAt: now,
      };
      appState.outfits.unshift(newOutfit);
      appState.studio.editingOutfitId = null;
      appState.studio.name = '';
      appState.studio.notes = '';
      appState.studio.imageDataUrl = '';
      appState.studio.aiGeneratedLook = false;
      persistState();
      showToast(`已保存「${nameVal}」至搭配库`);
      appState.activeTab = 'outfits';
      render();
      if (shouldAutoGen && !newOutfit.imageDataUrl && resolveEffectiveImageConfig(appState.apiConfig, appState.imageApiConfig)) {
        handleGenerateOutfitLook(newOutfit.id, savedLookOpts);
      }
      return;
    }
    if (action === 'picker-cat') {
      appState.studio.pickerCategory = btn.dataset.val;
      render();
      return;
    }
    if (action === 'picker-season') {
      appState.studio.pickerSeason = btn.dataset.val;
      render();
      return;
    }

    // AI Subtabs & Actions
    if (action === 'ai-subtab') {
      appState.ai.subTab = btn.dataset.val;
      render();
      return;
    }
    if (action === 'ai-rec-weather') {
      appState.ai.recOpts.weather = btn.dataset.val;
      render();
      return;
    }
    if (action === 'ai-run-recommend') {
      appState.ai.recResults = generateSmartOutfits(appState.items, appState.ai.recOpts);
      render();
      return;
    }
    if (action === 'ai-generate-three-looks') {
      handleGenerateThreeAiLooks();
      return;
    }
    if (action === 'ai-gen-rec-look') {
      handleGenerateAiRecLook(Number(btn.dataset.idx));
      return;
    }
    if (action === 'copy-studio-look-prompt') {
      const items = appState.studio.itemIds.map(id => getItemById(id)).filter(Boolean);
      if (!items.length) {
        showToast('请先在搭配台画布中添加单品再复制提示词', 'warning');
        return;
      }
      copyLookPromptToClipboard(
        { name: appState.studio.name, style: appState.studio.style, occasion: appState.studio.occasion },
        items,
        appState.studio.lookOpts
      );
      return;
    }
    if (action === 'copy-rec-look-prompt') {
      const rec = appState.ai.recResults[Number(btn.dataset.idx)];
      if (rec) copyLookPromptToClipboard(rec, rec.items, appState.ai.lookOpts);
      return;
    }
    if (action === 'ai-save-rec') {
      const rec = appState.ai.recResults[Number(btn.dataset.idx)];
      if (rec) saveRecommendedOutfitToLibrary(rec);
      return;
    }
    if (action === 'ai-to-studio') {
      const rec = appState.ai.recResults[Number(btn.dataset.idx)];
      if (rec) loadOutfitIntoStudio(rec, false);
      return;
    }

    if (action === 'ai-quick-prompt') {
      submitAiChat(btn.dataset.val);
      return;
    }
    if (action === 'chat-save-outfit') {
      const msg = appState.ai.chatHistory[Number(btn.dataset.msg)];
      const rec = msg?.outfits?.[Number(btn.dataset.oidx)];
      if (rec) saveRecommendedOutfitToLibrary(rec);
      return;
    }

    if (action === 'ai-run-packing') {
      appState.ai.packingResult = planCapsulePacking(appState.items, appState.ai.packingOpts);
      render();
      return;
    }
    if (action === 'pack-save-day') {
      const dp = appState.ai.packingResult?.dailyPlan?.[Number(btn.dataset.idx)];
      if (dp) {
        saveRecommendedOutfitToLibrary({
          name: `差旅Day${dp.day} · ${dp.outfitName}`,
          itemIds: dp.itemIds,
          items: dp.items,
          seasons: ['春', '秋'],
          occasion: appState.ai.packingOpts.occasion,
          tempRange: appState.ai.packingResult.tempRange,
          score: { total: dp.score, feedback: dp.tip },
        });
      }
      return;
    }

    if (action === 'audit-test-gap') {
      const audit = auditWardrobe(appState.items, appState.outfits);
      const g = audit.gaps[Number(btn.dataset.idx)];
      if (g) {
        appState.ai.purchaseCandidate = {
          name: g.name,
          category: g.category,
          subCategory: g.subCategory,
          colorName: g.color.name,
          hex: g.color.hex,
          family: g.color.family,
          warmth: g.warmth,
          style: g.style,
          seasons: g.seasons,
        };
        appState.ai.purchaseResult = simulatePurchase(appState.items, {
          name: g.name,
          category: g.category,
          subCategory: g.subCategory,
          color: g.color,
          warmth: g.warmth,
          style: g.style,
          seasons: g.seasons,
        });
        appState.ai.subTab = 'purchase';
        render();
      }
      return;
    }

    if (action === 'run-purchase-sim') {
      const pc = appState.ai.purchaseCandidate;
      pc.name = (document.getElementById('purchase-name')?.value || pc.name).trim();
      pc.category = document.getElementById('purchase-cat')?.value || pc.category;
      pc.family = document.getElementById('purchase-family')?.value || pc.family;
      pc.hex = document.getElementById('purchase-hex')?.value || pc.hex;
      pc.colorName = (document.getElementById('purchase-color-name')?.value || pc.colorName).trim();
      pc.warmth = Number(document.getElementById('purchase-warmth')?.value || pc.warmth);

      appState.ai.purchaseResult = simulatePurchase(appState.items, {
        name: pc.name,
        category: pc.category,
        subCategory: pc.subCategory,
        color: { name: pc.colorName, hex: pc.hex, family: pc.family, tone: 'neutral' },
        warmth: pc.warmth,
        style: pc.style,
        seasons: pc.seasons,
      });
      render();
      return;
    }

    // Upload modal actions
    if (action === 'open-upload') {
      if (btn.dataset.tab) appState.uploadModal.tab = btn.dataset.tab;
      appState.uploadModal.open = true;
      render();
      return;
    }
    if (action === 'close-upload') {
      if (btn.classList.contains('modal-backdrop') && e.target !== btn) return;
      appState.uploadModal.open = false;
      render();
      return;
    }
    if (action === 'upload-tab') {
      appState.uploadModal.tab = btn.dataset.val;
      render();
      return;
    }
    if (action === 'manual-season') {
      const s = btn.dataset.val;
      const set = new Set(appState.uploadModal.manualForm.seasons || []);
      if (set.has(s) && set.size > 1) set.delete(s);
      else set.add(s);
      appState.uploadModal.manualForm.seasons = SEASONS.filter(x => set.has(x));
      render();
      return;
    }
    if (action === 'manual-color-preset') {
      const mf = appState.uploadModal.manualForm;
      mf.colorHex = btn.dataset.hex;
      mf.colorName = btn.dataset.name;
      mf.family = btn.dataset.family;
      render();
      return;
    }
    if (action === 'parse-notion-paste') {
      const raw = (document.getElementById('notion-paste-input')?.value || appState.uploadModal.notionDraft.rawText || '').trim();
      if (!raw) {
        showToast('请先粘贴 Notion 表格数据或上传 .zip / .csv 文件', 'warning');
        return;
      }
      try {
        const res = parseNotionCsvAndTsv(raw);
        if (!res.items.length && !res.outfits.length) {
          showToast('未识别到有效的 Notion 表格行，请检查是否包含表头与数据行', 'warning');
          return;
        }
        appState.uploadModal.notionDraft = {
          rawText: raw,
          items: res.items,
          outfits: res.outfits,
          tableKind: res.tableKind,
          sourceName: '剪贴板表格粘贴',
        };
        showToast(`解析成功：${res.items.length} 件单品，${res.outfits.length} 套搭配`);
        render();
      } catch (err) {
        showToast(err.message || '表格解析失败', 'error');
      }
      return;
    }
    if (action === 'fill-notion-sample') {
      const sampleCsv = [
        '名称,分类,颜色,季节,品牌,价格,风格,关联搭配,穿着次数,备注',
        '羊绒半高领针织衫,上装,燕麦灰,秋、冬,Theory,1880,老钱静奢,秋日松弛暖阳,6,贴身柔软保暖',
        '高腰垂感阔腿西裤,下装,深炭灰,春、秋、冬,COS,1150,极简通勤,秋日松弛暖阳,9,显腿长垂坠感极佳',
        '麂皮乐福平底鞋,鞋履,焦糖棕,春、秋,Tod\'s,3200,学院复古,秋日松弛暖阳,11,久走不磨脚',
      ].join('\n');
      const res = parseNotionCsvAndTsv(sampleCsv);
      appState.uploadModal.notionDraft = {
        rawText: sampleCsv,
        items: res.items,
        outfits: res.outfits,
        tableKind: res.tableKind,
        sourceName: '内置 Notion 示例表格',
      };
      showToast('已载入 Notion 示例数据，点击下方确认即可入库');
      render();
      return;
    }
    if (action === 'clear-notion-draft') {
      appState.uploadModal.notionDraft = { rawText: '', items: [], outfits: [], tableKind: '', sourceName: '' };
      render();
      return;
    }
    if (action === 'commit-notion-import') {
      commitNotionImport();
      return;
    }
    if (action === 'recognize-sample') {
      handleSamplePresetRecognize(btn.dataset.key);
      return;
    }
    if (action === 'draft-cutout') {
      const d = appState.uploadModal.drafts[Number(btn.dataset.idx)];
      if (d) { d.useCutout = btn.dataset.val === '1'; render(); }
      return;
    }
    if (action === 'draft-cat') {
      const d = appState.uploadModal.drafts[Number(btn.dataset.idx)];
      if (d) {
        d.category = btn.dataset.val;
        d.linkedExistingItemId = '';
        if (d.sourceGroupId) {
          appState.uploadModal.drafts.forEach(dr => {
            if (dr.sourceGroupId === d.sourceGroupId) {
              dr.sourceOutfitSeasons = [];
              dr.sourceOutfitTempRange = null;
            }
          });
        }
        attachDuplicateHintsToDraft(d);
        render();
      }
      return;
    }
    if (action === 'draft-unlink-existing') {
      const d = appState.uploadModal.drafts[Number(btn.dataset.idx)];
      if (d) {
        d.linkedExistingItemId = '';
        d.forceCreateNew = true;
        render();
      }
      return;
    }
    if (action === 'draft-pick-existing') {
      const d = appState.uploadModal.drafts[Number(btn.dataset.idx)];
      const itemId = btn.dataset.itemId || '';
      if (d && itemId) {
        d.linkedExistingItemId = itemId;
        d.forceCreateNew = false;
        render();
      }
      return;
    }
    if (action === 'draft-season') {
      const d = appState.uploadModal.drafts[Number(btn.dataset.idx)];
      if (d) {
        const s = btn.dataset.val;
        const set = new Set(d.seasons || []);
        if (set.has(s) && set.size > 1) set.delete(s);
        else set.add(s);
        d.seasons = SEASONS.filter(x => set.has(x));
        if (d.sourceGroupId) {
          appState.uploadModal.drafts.forEach(dr => {
            if (dr.sourceGroupId === d.sourceGroupId) {
              dr.sourceOutfitSeasons = [];
              dr.sourceOutfitTempRange = null;
            }
          });
        }
        render();
      }
      return;
    }
    if (action === 'remove-draft') {
      appState.uploadModal.drafts.splice(Number(btn.dataset.idx), 1);
      render();
      return;
    }
    if (action === 'clear-drafts') {
      appState.uploadModal.drafts = [];
      render();
      return;
    }
    if (action === 'commit-drafts') {
      commitUploadDrafts();
      return;
    }

    // Header Theme & Sync Actions
    if (action === 'toggle-theme') {
      const next = isDarkThemeActive() ? 'light' : 'dark';
      applyThemeMode(next);
      showToast(next === 'dark' ? '已切换至夜间深色主题' : '已切换至日间浅色主题');
      render();
      return;
    }
    if (action === 'sync-now') {
      if (!appState.syncConfig.enabled || !appState.syncConfig.token) {
        appState.settingsModal.open = true;
        appState.settingsModal.testStatus = 'info:请先粘贴 GitHub Fine-Grained Token 并勾选启用云端同步';
        render();
        return;
      }
      runCloudSync(true);
      return;
    }

    // Settings modal actions
    if (action === 'open-settings' || action === 'open-gemini-settings' || action === 'open-image-api-settings') {
      appState.uploadModal.open = false;
      appState.settingsModal.open = true;
      appState.settingsModal.confirmReset = false;
      appState.settingsModal.testStatus = '';
      appState.settingsModal.aiTestStatus = '';
      appState.settingsModal.imgTestStatus = '';
      render();
      if (action === 'open-gemini-settings') {
        const el = document.getElementById('gemini-settings-section');
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (action === 'open-image-api-settings') {
        const el = document.getElementById('image-api-settings-section');
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (action === 'close-settings') {
      if (btn.classList.contains('modal-backdrop') && e.target !== btn) return;
      appState.settingsModal.open = false;
      render();
      return;
    }
    if (action === 'test-github-sync') {
      handleTestGitHubConnectionFromModal();
      return;
    }
    if (action === 'test-ai-config') {
      handleTestAiConnectionFromModal();
      return;
    }
    if (action === 'fetch-gemini-models') {
      handleFetchGeminiModelsFromModal();
      return;
    }
    if (action === 'select-gemini-model') {
      const draft = getAiDraftConfigFromDom();
      appState.apiConfig = { ...appState.apiConfig, ...draft, provider: 'gemini', model: btn.dataset.val || 'gemini-3.8-flash' };
      render();
      return;
    }
    if (action === 'test-image-api-config') {
      handleTestImageApiFromModal();
      return;
    }
    if (action === 'select-hunyuan-model') {
      const draft = getImageApiDraftConfigFromDom();
      appState.imageApiConfig = { ...appState.imageApiConfig, ...draft, provider: 'hunyuan_v35', model: btn.dataset.val || 'hy-image-v3.5-preview' };
      render();
      return;
    }
    if (action === 'copy-cf-worker-code') {
      navigator.clipboard?.writeText(HUNYUAN_CF_WORKER_SNIPPET).then(() => {
        showToast('已复制 Cloudflare Worker 转发代码，去 Cloudflare Workers 粘贴部署即可');
      }).catch(() => {
        showToast('请手动长按选中上方代码块复制', 'warning');
      });
      return;
    }
    if (action === 'copy-pairing-url') {
      handleCopyPairingUrlFromModal();
      return;
    }
    if (action === 'export-backup') {
      triggerBackupDownload({ items: appState.items, outfits: appState.outfits, deletedIds: appState.deletedIds, updatedAt: appState.updatedAt });
      showToast('已导出 JSON 备份文件');
      return;
    }
    if (action === 'ask-clear-wardrobe') {
      appState.settingsModal.confirmReset = true;
      render();
      return;
    }
    if (action === 'cancel-clear-wardrobe') {
      appState.settingsModal.confirmReset = false;
      render();
      return;
    }
    if (action === 'confirm-clear-wardrobe') {
      const now = touchNow();
      const nextDeleted = { ...(appState.deletedIds || {}), ...buildStarterTombstones(now) };
      for (const it of appState.items) {
        if (it?.id) nextDeleted[it.id] = now;
      }
      for (const o of appState.outfits) {
        if (o?.id) nextDeleted[o.id] = now;
      }
      appState.items = [];
      appState.outfits = [];
      appState.deletedIds = nextDeleted;
      appState.studio.itemIds = [];
      appState.selectedItemId = null;
      appState.selectedOutfitId = null;
      appState.starterPurgedV1 = true;
      appState.settingsModal.confirmReset = false;
      appState.settingsModal.open = false;
      persistState();
      showToast('已清空全部衣橱数据');
      render();
      return;
    }
  });

  // Live input handlers (keep focus intact for search & textareas!)
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'item-search-input') {
      appState.itemFilters.search = t.value;
      const grid = document.getElementById('items-grid-region');
      if (grid) grid.innerHTML = renderItemsGridContent();
      return;
    }
    if (t.id === 'outfit-search-input') {
      appState.outfitFilters.search = t.value;
      const grid = document.getElementById('outfits-grid-region');
      if (grid) grid.innerHTML = renderOutfitsGridContent();
      return;
    }
    if (t.id === 'outfit-drawer-picker-search') {
      appState.outfitEditor.search = t.value;
      const outfit = appState.outfits.find(o => o.id === appState.selectedOutfitId);
      const grid = document.getElementById('outfit-drawer-picker-grid');
      if (outfit && grid) grid.innerHTML = renderOutfitDrawerItemPickerGrid(outfit);
      return;
    }
    if (t.id === 'studio-outfit-name') {
      appState.studio.name = t.value;
      return;
    }
    if (t.id === 'studio-outfit-notes') {
      appState.studio.notes = t.value;
      return;
    }
    if (t.id === 'studio-look-custom') {
      appState.studio.lookOpts = { ...(appState.studio.lookOpts || DEFAULT_LOOK_OPTIONS), customPrompt: t.value };
      return;
    }
    if (t.id === 'ai-chat-input') {
      appState.ai.chatInput = t.value;
      return;
    }
    if (t.id === 'notion-paste-input') {
      appState.uploadModal.notionDraft.rawText = t.value;
      return;
    }
    if (t.dataset.manualField) {
      appState.uploadModal.manualForm[t.dataset.manualField] = t.value;
      return;
    }
    const action = t.dataset.action;
    if (action === 'studio-temp') {
      appState.studio.temperature = Number(t.value);
      render();
      return;
    }
    if (action === 'ai-rec-temp') {
      appState.ai.recOpts.temperature = Number(t.value);
      render();
      return;
    }
    if (action === 'draft-name') {
      const d = appState.uploadModal.drafts[Number(t.dataset.idx)];
      if (d) d.name = t.value;
      return;
    }
  });

  async function handlePersistentFileChange(e) {
    const t = e.target;
    if (!t || t.tagName !== 'INPUT' || t.type !== 'file') return;
    const picked = Array.from(t.files || []).filter(Boolean);
    // Reset value immediately after snapshotting FileList so selecting the same photo again works
    try { t.value = ''; } catch { /* ignore */ }
    if (!picked.length) return;

    if (t.id === 'modal-file-input' || t.id === 'modal-camera-input') {
      await handleIncomingFiles(picked);
      return;
    }
    if (t.id === 'outfit-photo-input') {
      await handleUploadOutfitLookPhoto(picked[0]);
      return;
    }
    if (t.id === 'notion-file-input') {
      await handleNotionFileImport(picked[0]);
      return;
    }
    if (t.id === 'import-backup-input') {
      try {
        const imported = await parseBackupFile(picked[0]);
        appState.items = imported.items;
        appState.outfits = imported.outfits;
        if (imported.deletedIds) appState.deletedIds = imported.deletedIds;
        appState.settingsModal.open = false;
        persistState();
        showToast(`成功恢复 ${imported.items.length} 件单品与 ${imported.outfits.length} 套搭配`);
        render();
      } catch (err) {
        showToast(err.message || '备份导入失败', 'error');
      }
      return;
    }
    if (t.id === 'purchase-image-input') {
      try {
        const rec = await recognizeImageFile(picked[0], picked[0].name, appState.apiConfig);
        appState.ai.purchaseCandidate = {
          name: rec.name,
          category: rec.category,
          subCategory: rec.subCategory,
          colorName: rec.color.name,
          hex: rec.color.hex,
          family: rec.color.family,
          warmth: rec.warmth,
          style: rec.style,
          seasons: rec.seasons,
        };
        appState.ai.purchaseResult = simulatePurchase(appState.items, rec);
        showToast(`已识别商品「${rec.name}」并完成买前测搭`);
        render();
      } catch {
        showToast('图片识别失败，请更换图片', 'error');
      }
    }
  }

  // Mount file inputs on document.body OUTSIDE #app so render() (root.innerHTML = ...) NEVER destroys them mid-gallery pick!
  if (typeof document !== 'undefined' && document.body) {
    let fileHost = document.getElementById('persistent-file-inputs');
    if (!fileHost) {
      fileHost = document.createElement('div');
      fileHost.id = 'persistent-file-inputs';
      fileHost.setAttribute('aria-hidden', 'true');
      fileHost.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;';
      fileHost.innerHTML = `
        <input id="modal-camera-input" type="file" accept="image/*" capture="environment" />
        <input id="modal-file-input" type="file" accept="image/*" multiple />
        <input id="outfit-photo-input" type="file" accept="image/*" />
        <input id="notion-file-input" type="file" accept=".zip,.csv,.tsv,text/csv" />
        <input id="import-backup-input" type="file" accept=".json,application/json" />
        <input id="purchase-image-input" type="file" accept="image/*" />
      `;
      document.body.appendChild(fileHost);
      fileHost.addEventListener('change', handlePersistentFileChange);
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (appState.lightbox) {
          appState.lightbox = null;
          render();
        } else if (appState.selection.mode) {
          exitSelectionMode();
          render();
        }
      }
    });
  }

  root.addEventListener('change', async (e) => {
    const t = e.target;

    const action = t.dataset.action;
    if (action === 'item-sort') {
      appState.itemFilters.sortBy = t.value;
      render();
    } else if (action === 'outfit-occasion') {
      appState.outfitFilters.occasion = t.value;
      render();
    } else if (action === 'outfit-style') {
      appState.outfitFilters.style = t.value;
      render();
    } else if (action === 'studio-occasion') {
      appState.studio.occasion = t.value;
      render();
    } else if (action === 'studio-style') {
      appState.studio.style = t.value;
      render();
    } else if (action === 'studio-look-scene') {
      appState.studio.lookOpts = { ...(appState.studio.lookOpts || DEFAULT_LOOK_OPTIONS), scenePreset: t.value };
    } else if (action === 'studio-look-framing') {
      appState.studio.lookOpts = { ...(appState.studio.lookOpts || DEFAULT_LOOK_OPTIONS), framingPreset: t.value };
    } else if (action === 'studio-auto-look-save') {
      appState.studio.autoGenerateOnSave = Boolean(t.checked);
    } else if (action === 'ai-look-style') {
      appState.ai.lookOpts = { ...(appState.ai.lookOpts || DEFAULT_LOOK_OPTIONS), stylePreset: t.value };
    } else if (action === 'ai-look-scene') {
      appState.ai.lookOpts = { ...(appState.ai.lookOpts || DEFAULT_LOOK_OPTIONS), scenePreset: t.value };
    } else if (action === 'ai-rec-occasion') {
      appState.ai.recOpts.occasion = t.value;
      render();
    } else if (action === 'ai-rec-must') {
      appState.ai.recOpts.mustIncludeItemId = t.value;
      render();
    } else if (action === 'ai-rec-underworn') {
      appState.ai.recOpts.prioritizeUnderworn = t.checked;
      render();
    } else if (action === 'pack-days') {
      appState.ai.packingOpts.days = Math.max(2, Math.min(10, Number(t.value) || 5));
    } else if (action === 'pack-tmin') {
      appState.ai.packingOpts.tempMin = Number(t.value) || 12;
    } else if (action === 'pack-tmax') {
      appState.ai.packingOpts.tempMax = Number(t.value) || 22;
    } else if (action === 'pack-occasion') {
      appState.ai.packingOpts.occasion = t.value;
    } else if (action === 'pack-check') {
      appState.ai.packingChecked[t.dataset.id] = t.checked;
      render();
    } else if (action === 'draft-cat-select') {
      const d = appState.uploadModal.drafts[Number(t.dataset.idx)];
      if (d) {
        d.category = t.value;
        d.linkedExistingItemId = '';
        if (d.sourceGroupId) {
          appState.uploadModal.drafts.forEach(dr => {
            if (dr.sourceGroupId === d.sourceGroupId) {
              dr.sourceOutfitSeasons = [];
              dr.sourceOutfitTempRange = null;
            }
          });
        }
        attachDuplicateHintsToDraft(d);
        render();
      }
    } else if (action === 'draft-link-existing') {
      const d = appState.uploadModal.drafts[Number(t.dataset.idx)];
      if (d) {
        d.linkedExistingItemId = t.value || '';
        d.forceCreateNew = !t.value;
        render();
      }
    } else if (action === 'draft-style') {
      const d = appState.uploadModal.drafts[Number(t.dataset.idx)];
      if (d) { d.style = t.value; }
    } else if (action === 'draft-warmth') {
      const d = appState.uploadModal.drafts[Number(t.dataset.idx)];
      if (d) {
        d.warmth = Math.max(1, Math.min(5, Number(t.value) || 2));
        if (d.sourceGroupId) {
          appState.uploadModal.drafts.forEach(dr => {
            if (dr.sourceGroupId === d.sourceGroupId) {
              dr.sourceOutfitSeasons = [];
              dr.sourceOutfitTempRange = null;
            }
          });
        }
        render();
      }
    } else if (action === 'toggle-upload-save-outfit') {
      appState.uploadModal.saveAsOutfit = Boolean(t.checked);
    } else if (action === 'ai-provider-change') {
      const draft = getAiDraftConfigFromDom();
      const nextProvider = t.value === 'openai' ? 'openai' : 'gemini';
      const isOldDefaultModel = !draft.model || draft.model === 'gpt-4o-mini' || draft.model.startsWith('gemini-');
      appState.apiConfig = {
        ...appState.apiConfig,
        ...draft,
        provider: nextProvider,
        model: isOldDefaultModel ? (nextProvider === 'gemini' ? 'gemini-3.8-flash' : 'gpt-4o-mini') : draft.model,
        baseUrl: nextProvider === 'gemini' && draft.baseUrl === 'https://api.openai.com/v1' ? '' : draft.baseUrl,
      };
      appState.settingsModal.aiTestStatus = '';
      render();
    } else if (action === 'image-api-provider-change') {
      const draft = getImageApiDraftConfigFromDom();
      const nextProvider = t.value === 'gemini' ? 'gemini' : (t.value === 'openai_image' ? 'openai_image' : 'hunyuan_v35');
      const defaultModel = nextProvider === 'hunyuan_v35'
        ? 'hy-image-v3.5-preview'
        : (nextProvider === 'openai_image' ? 'doubao-seedream-4-5' : 'gemini-2.5-flash-image');
      appState.imageApiConfig = {
        ...appState.imageApiConfig,
        ...draft,
        provider: nextProvider,
        model: defaultModel,
      };
      appState.settingsModal.imgTestStatus = '';
      render();
    } else if (action === 'toggle-qr-ai') {
      appState.settingsModal.includeAiInQr = Boolean(t.checked);
      render();
    } else if (action === 'item-link-to-outfit') {
      const outfitId = t.value;
      const itemId = t.dataset.itemId;
      if (!outfitId || !itemId) return;
      const outfit = appState.outfits.find(o => o.id === outfitId);
      const item = getItemById(itemId);
      if (outfit && item && !(outfit.itemIds || []).includes(itemId)) {
        const res = toggleOutfitItemLink(outfit, itemId, touchNow());
        Object.assign(outfit, res.outfit);
        persistState();
        showToast(`已将「${item.name}」关联到搭配「${outfit.name}」`);
        render();
      }
    }
  });

  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.id === 'edit-item-form') {
      const item = getItemById(form.dataset.id);
      if (!item) return;
      const fd = new FormData(form);
      item.name = String(fd.get('name') || item.name).trim();
      item.category = String(fd.get('category') || item.category);
      item.subCategory = String(fd.get('subCategory') || item.subCategory).trim();
      item.color = {
        ...item.color,
        name: String(fd.get('colorName') || item.color?.name || '').trim(),
        hex: String(fd.get('colorHex') || item.color?.hex || '#888888'),
        family: String(fd.get('colorFamily') || item.color?.family || '中性色'),
      };
      item.style = String(fd.get('style') || item.style);
      item.warmth = Math.max(1, Math.min(5, Number(fd.get('warmth')) || 2));
      item.brand = String(fd.get('brand') || '').trim();
      item.price = Number(fd.get('price')) || 0;
      item.notes = String(fd.get('notes') || '').trim();
      item.updatedAt = touchNow();
      persistState();
      showToast(`已保存「${item.name}」的更新`);
      appState.selectedItemId = null;
      render();
      return;
    }

    if (form.id === 'edit-outfit-form') {
      const outfit = appState.outfits.find(o => o.id === form.dataset.id);
      if (!outfit) return;
      const fd = new FormData(form);
      outfit.name = String(fd.get('name') || outfit.name).trim() || outfit.name;
      outfit.occasion = String(fd.get('occasion') || outfit.occasion);
      outfit.style = String(fd.get('style') || outfit.style);
      const rawMin = Number(fd.get('tempMin'));
      const rawMax = Number(fd.get('tempMax'));
      if (Number.isFinite(rawMin) && Number.isFinite(rawMax)) {
        const mn = Math.max(-20, Math.min(40, Math.min(rawMin, rawMax)));
        const mx = Math.max(mn, Math.min(45, Math.max(rawMin, rawMax)));
        outfit.tempRange = [mn, mx];
      }
      outfit.notes = String(fd.get('notes') || '').trim();
      outfit.updatedAt = touchNow();
      persistState();
      showToast(`已保存搭配「${outfit.name}」的修改`);
      render();
      return;
    }

    if (form.id === 'manual-item-form') {
      commitManualItem(new FormData(form));
      return;
    }

    if (form.id === 'ai-chat-form') {
      const q = appState.ai.chatInput.trim();
      if (q) submitAiChat(q);
      return;
    }

    if (form.id === 'sync-settings-form') {
      const fd = new FormData(form);
      const nextCfg = {
        ...appState.syncConfig,
        enabled: fd.get('enabled') === 'on',
        owner: String(fd.get('owner') || DEFAULT_SYNC_CONFIG.owner).trim(),
        repo: String(fd.get('repo') || DEFAULT_SYNC_CONFIG.repo).trim(),
        branch: String(fd.get('branch') || DEFAULT_SYNC_CONFIG.branch).trim() || 'main',
        token: String(fd.get('token') || '').trim(),
      };
      if (!nextCfg.owner || !nextCfg.repo) {
        appState.settingsModal.testStatus = 'err:请填写完整的 GitHub 用户名与私有仓库名';
        render();
        return;
      }
      if (nextCfg.enabled && !nextCfg.token) {
        appState.settingsModal.testStatus = 'err:启用云端同步需填写 Fine-Grained Token（仅限本机存储，绝不上传至公开代码）';
        render();
        return;
      }
      appState.syncConfig = nextCfg;
      persistState(false);
      if (nextCfg.enabled && nextCfg.token) {
        appState.settingsModal.testBusy = true;
        appState.settingsModal.testStatus = 'info:正在连接私有仓库并执行双向同步…';
        render();
        const ok = await runCloudSync(true);
        appState.settingsModal.testBusy = false;
        if (ok) {
          appState.settingsModal.testStatus = 'ok:云端双向同步已完成！下方已生成专属配对二维码，可用手机直接扫码接入。';
        } else {
          appState.settingsModal.testStatus = `err:${appState.syncState.detail || '同步失败，请检查 Token 权限与仓库设置'}`;
        }
      } else {
        appState.syncState = { status: 'idle', message: '仅本地保存', detail: '' };
        appState.settingsModal.testStatus = 'info:已关闭自动同步，数据保留在当前浏览器本地。';
      }
      render();
      return;
    }

    if (form.id === 'api-settings-form') {
      const fd = new FormData(form);
      const provider = String(fd.get('provider') || 'gemini');
      const defaultModel = provider === 'gemini' ? 'gemini-3.8-flash' : 'gpt-4o-mini';
      const apiKey = String(fd.get('apiKey') || '').trim();
      const hadKeyBefore = Boolean(appState.apiConfig?.apiKey);
      const checkedEnabled = fd.get('enabled') === 'on';
      const nextEnabled = checkedEnabled || (!hadKeyBefore && Boolean(apiKey));
      if (nextEnabled && !apiKey) {
        appState.settingsModal.aiTestStatus = 'err:启用外部模型请先填写 API Key（仅保存在当前浏览器本地）';
        render();
        return;
      }
      let baseUrl = String(fd.get('baseUrl') || '').trim();
      if (provider === 'gemini' && /^https?:\/\/generativelanguage\.googleapis\.com(\/.*)?$/i.test(baseUrl)) {
        baseUrl = '';
      }
      appState.apiConfig = {
        enabled: nextEnabled,
        provider,
        model: String(fd.get('model') || defaultModel).trim() || defaultModel,
        baseUrl,
        apiKey,
      };
      persistState(false);
      appState.settingsModal.aiTestStatus = nextEnabled
        ? `ok:已保存并启用 ${provider === 'gemini' ? 'Google Gemini' : 'AI'}（${appState.apiConfig.model}），仅保存在本机浏览器。`
        : 'info:已保存配置（当前已关闭外部模型，将使用本地离线引擎）。';
      showToast(nextEnabled ? `已启用 ${provider === 'gemini' ? 'Gemini' : 'AI'} (${appState.apiConfig.model})` : 'AI 配置已保存在本地浏览器');
      render();
      return;
    }

    if (form.id === 'image-api-settings-form') {
      const draft = getImageApiDraftConfigFromDom();
      if (draft.provider !== 'gemini' && !draft.apiKey) {
        appState.settingsModal.imgTestStatus = 'err:请先粘贴生图 API Key（例如腾讯云 TokenHub 的 sk-...）';
        render();
        return;
      }
      if (draft.provider === 'openai_image' && !draft.baseUrl) {
        appState.settingsModal.imgTestStatus = 'err:OpenAI 兼容生图模式需要填写接口 Base URL（如火山方舟/智谱地址）';
        render();
        return;
      }
      appState.imageApiConfig = { ...DEFAULT_IMAGE_API_CONFIG, ...draft };
      persistState(false);
      const provName = draft.provider === 'hunyuan_v35'
        ? '腾讯混元'
        : (draft.provider === 'openai_image' ? 'OpenAI 兼容生图' : 'Google Gemini');
      const resInfo = draft.provider === 'hunyuan_v35' ? ` · ${(draft.resolution || '2k').toUpperCase()}` : '';
      appState.settingsModal.imgTestStatus = `ok:已保存生图配置：${provName}（${draft.model}${resInfo}），仅保存在本机浏览器。现在可直接点击「测试生图」或去搭配库生成 Look！`;
      showToast(`已保存生图配置：${provName} (${draft.model})`);
      render();
    }
  });

  // Studio internal drag-and-drop
  root.addEventListener('dragstart', (e) => {
    const el = e.target.closest('[data-studio-drag]');
    if (!el) return;
    e.dataTransfer.setData('text/plain', el.dataset.studioDrag);
  });

  root.addEventListener('dragover', (e) => {
    if (e.target.closest('#studio-drop-stage')) {
      e.preventDefault();
    }
  });

  root.addEventListener('drop', (e) => {
    if (e.target.closest('#studio-drop-stage') && (!e.dataTransfer.files || e.dataTransfer.files.length === 0)) {
      e.preventDefault();
      const itemId = e.dataTransfer.getData('text/plain');
      if (itemId && !appState.studio.itemIds.includes(itemId)) {
        appState.studio.itemIds.push(itemId);
        render();
      }
    }
  });

  // Global window file drag & drop (only activates for Files, not internal item dragging!)
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    if (!appState.globalDragging) {
      appState.globalDragging = true;
      render();
    }
  });

  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
  });

  window.addEventListener('dragleave', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 && appState.globalDragging) {
      appState.globalDragging = false;
      render();
    }
  });

  window.addEventListener('drop', async (e) => {
    if (!e.dataTransfer || !e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    dragDepth = 0;
    appState.globalDragging = false;
    await handleIncomingFiles(e.dataTransfer.files);
  });

  // Global clipboard image paste
  window.addEventListener('paste', async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgFiles = items.filter(it => it.type.startsWith('image/')).map(it => it.getAsFile()).filter(Boolean);
    if (imgFiles.length > 0) {
      e.preventDefault();
      await handleIncomingFiles(imgFiles);
    }
  });

  // Live theme sync
  window.addEventListener('themechange', () => {
    render();
  });

  // Foldable screen posture adaptation (folded cover <-> unfolded inner <-> desktop)
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const nextBucket = detectViewportBucket();
      if (nextBucket !== appState.viewportBucket) {
        appState.viewportBucket = nextBucket;
        render();
      }
    }, 150);
  });

  // Long-press (420ms) multi-select recognizer for Items & Outfits cards (touch + desktop mouse)
  let longPressTimer = null;
  let longPressStart = null;
  const LONG_PRESS_MS = 420;
  const LONG_PRESS_MOVE_PX = 10;

  const cancelLongPress = () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    longPressStart = null;
  };

  const startLongPress = (targetEl, clientX, clientY) => {
    cancelLongPress();
    const card = targetEl?.closest?.('[data-longpress-kind]');
    if (!card) return;
    const kind = card.dataset.longpressKind;
    const id = card.dataset.longpressId;
    if (!kind || !id) return;
    // Skip when pressing directly on an inner action button outside selection mode
    if (!isSelectionActive(kind) && targetEl.closest('button')) return;
    longPressStart = { x: clientX, y: clientY, kind, id };
    longPressTimer = setTimeout(() => {
      const st = longPressStart;
      cancelLongPress();
      if (!st) return;
      suppressNextClickUntil = Date.now() + 480;
      if (isSelectionActive(st.kind)) {
        toggleCardSelection(st.kind, st.id);
      } else {
        enterSelectionMode(st.kind, st.id);
      }
    }, LONG_PRESS_MS);
  };

  root.addEventListener('contextmenu', (e) => {
    if (e.target.closest('[data-longpress-kind]')) {
      e.preventDefault();
    }
  });

  root.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    startLongPress(e.target, e.clientX, e.clientY);
  });

  root.addEventListener('mousemove', (e) => {
    if (!longPressStart) return;
    if (Math.hypot(e.clientX - longPressStart.x, e.clientY - longPressStart.y) > LONG_PRESS_MOVE_PX) {
      cancelLongPress();
    }
  });

  root.addEventListener('mouseup', cancelLongPress);
  root.addEventListener('mouseleave', cancelLongPress);

  // Two-finger Pinch-to-Zoom for Items/Outfits gallery grids & HD Lightbox
  let pinchState = null;
  const touchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  root.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
      pinchState = null;
      startLongPress(e.target, e.touches[0].clientX, e.touches[0].clientY);
      return;
    }
    cancelLongPress();
    if (!e.touches || e.touches.length !== 2) {
      pinchState = null;
      return;
    }
    const lbEl = e.target.closest('[data-pinch-lightbox]');
    if (lbEl && appState.lightbox) {
      pinchState = {
        mode: 'lightbox',
        startDist: touchDist(e.touches[0], e.touches[1]),
        startZoom: Number(appState.lightbox.zoom) || 1,
      };
      return;
    }
    const gridEl = e.target.closest('[data-pinch-grid]');
    if (gridEl) {
      pinchState = {
        mode: 'grid',
        target: gridEl.dataset.pinchGrid === 'outfits' ? 'outfits' : 'items',
        startDist: touchDist(e.touches[0], e.touches[1]),
      };
    }
  }, { passive: true });

  root.addEventListener('touchmove', (e) => {
    if (longPressStart && e.touches && e.touches.length === 1) {
      const dx = e.touches[0].clientX - longPressStart.x;
      const dy = e.touches[0].clientY - longPressStart.y;
      if (Math.hypot(dx, dy) > LONG_PRESS_MOVE_PX) {
        cancelLongPress();
      }
    }
    if (!pinchState || !e.touches || e.touches.length !== 2) return;
    cancelLongPress();
    const dist = touchDist(e.touches[0], e.touches[1]);
    if (pinchState.startDist < 20) return;
    const ratio = dist / pinchState.startDist;

    if (pinchState.mode === 'lightbox' && appState.lightbox) {
      e.preventDefault();
      const nextZoom = Math.max(1, Math.min(3, Number((pinchState.startZoom * ratio).toFixed(2))));
      appState.lightbox.zoom = nextZoom;
      const img = document.getElementById('lightbox-main-img');
      if (img) img.style.transform = `scale(${nextZoom})`;
      return;
    }

    if (pinchState.mode === 'grid') {
      if (ratio >= 1.24) {
        e.preventDefault();
        pinchState.startDist = dist;
        const cur = getGridColumns(pinchState.target);
        if (setGridColumns(pinchState.target, cur - 1, false)) {
          render();
        }
      } else if (ratio <= 0.80) {
        e.preventDefault();
        pinchState.startDist = dist;
        const cur = getGridColumns(pinchState.target);
        if (setGridColumns(pinchState.target, cur + 1, false)) {
          render();
        }
      }
    }
  }, { passive: false });

  root.addEventListener('touchend', (e) => {
    cancelLongPress();
    if (!e.touches || e.touches.length < 2) {
      if (pinchState?.mode === 'lightbox' && appState.lightbox) {
        render();
      }
      pinchState = null;
    }
  }, { passive: true });

  root.addEventListener('touchcancel', () => {
    cancelLongPress();
    pinchState = null;
  }, { passive: true });
}

async function submitAiChat(queryText) {
  const q = (queryText || '').trim();
  if (!q || appState.ai.chatBusy) return;
  appState.ai.chatHistory.push({ role: 'user', text: q, outfits: [] });
  appState.ai.chatInput = '';
  appState.ai.chatBusy = true;
  render();

  const res = await askStylist(q, appState.items, appState.outfits, appState.apiConfig);
  appState.ai.chatBusy = false;
  appState.ai.chatHistory.push({
    role: 'assistant',
    text: res.replyText,
    outfits: res.recommendedOutfits || [],
    aiModel: res.aiPowered ? res.aiModel : '',
    aiError: res.aiError || '',
  });
  render();
  const box = document.getElementById('ai-chat-scroll');
  if (box) box.scrollTop = box.scrollHeight;
}

let lastVisibilitySyncAt = 0;

async function initApp() {
  try {
    const savedTheme = localStorage.getItem('atelier_theme_mode');
    if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'auto') {
      appState.themeMode = savedTheme;
    }
  } catch {
    // ignore
  }
  applyThemeMode(appState.themeMode);

  const saved = await loadWardrobeState();
  if (saved && Array.isArray(saved.items)) {
    const nowIso = new Date().toISOString();
    appState.items = saved.items;
    appState.outfits = Array.isArray(saved.outfits) ? saved.outfits : [];
    if (Array.isArray(saved.deletedIds)) {
      const baseTs = saved.updatedAt || nowIso;
      appState.deletedIds = Object.fromEntries(saved.deletedIds.filter(Boolean).map(id => [String(id), baseTs]));
    } else if (saved.deletedIds && typeof saved.deletedIds === 'object') {
      appState.deletedIds = { ...saved.deletedIds };
    } else {
      appState.deletedIds = {};
    }
    if (saved.updatedAt) appState.updatedAt = saved.updatedAt;
    if (saved.apiConfig) {
      const sAi = saved.apiConfig;
      if (!sAi.apiKey && !sAi.enabled && sAi.provider === 'openai') {
        appState.apiConfig = { ...DEFAULT_AI_CONFIG };
      } else {
        const mergedAi = { ...DEFAULT_AI_CONFIG, ...sAi };
        if (mergedAi.provider === 'gemini') {
          if (LEGACY_GEMINI_MODELS.has(String(mergedAi.model || '').trim())) {
            mergedAi.model = 'gemini-3.8-flash';
          }
          if (/^https?:\/\/generativelanguage\.googleapis\.com(\/.*)?$/i.test(String(mergedAi.baseUrl || '').trim())) {
            mergedAi.baseUrl = '';
          }
        }
        appState.apiConfig = mergedAi;
      }
    }
    if (saved.imageApiConfig) {
      const mergedImg = { ...DEFAULT_IMAGE_API_CONFIG, ...saved.imageApiConfig };
      if ((mergedImg.provider || 'hunyuan_v35') === 'hunyuan_v35' && !String(mergedImg.baseUrl || '').trim()) {
        mergedImg.baseUrl = DEFAULT_IMAGE_API_CONFIG.baseUrl;
      }
      appState.imageApiConfig = mergedImg;
    }
    if (saved.syncConfig) appState.syncConfig = { ...DEFAULT_SYNC_CONFIG, ...saved.syncConfig };
    appState.starterPurgedV1 = Boolean(saved.starterPurgedV1);

    if (!appState.starterPurgedV1) {
      appState.items = appState.items.filter(it => it && !STARTER_ITEM_ID_SET.has(it.id));
      const keptItemIds = new Set(appState.items.map(it => it.id));
      appState.outfits = appState.outfits
        .filter(o => o && !STARTER_OUTFIT_ID_SET.has(o.id))
        .map(o => ({
          ...o,
          itemIds: (o.itemIds || []).filter(id => keptItemIds.has(id) && !STARTER_ITEM_ID_SET.has(id)),
        }))
        .filter(o => o.itemIds.length > 0);
      appState.studio.itemIds = (appState.studio.itemIds || []).filter(id => keptItemIds.has(id) && !STARTER_ITEM_ID_SET.has(id));
      const starterTombs = buildStarterTombstones(nowIso);
      for (const [id, ts] of Object.entries(starterTombs)) {
        const existingTs = appState.deletedIds[id];
        if (!existingTs || Date.parse(ts) > Date.parse(existingTs)) {
          appState.deletedIds[id] = ts;
        }
      }
      appState.updatedAt = nowIso;
      appState.starterPurgedV1 = true;
      persistState(false);
    }
  } else {
    const nowIso = new Date().toISOString();
    appState.items = [];
    appState.outfits = [];
    appState.deletedIds = buildStarterTombstones(nowIso);
    appState.updatedAt = nowIso;
    appState.starterPurgedV1 = true;
    appState.syncConfig = { ...DEFAULT_SYNC_CONFIG };
    persistState(false);
  }

  const paired = consumePairingHash();
  if (paired) {
    const { apiConfig: pairedAi, imageApiConfig: pairedImg, ...pairedSync } = paired;
    appState.syncConfig = { ...appState.syncConfig, ...pairedSync };
    if (pairedAi && pairedAi.apiKey) {
      appState.apiConfig = { ...DEFAULT_AI_CONFIG, ...pairedAi };
    }
    if (pairedImg && pairedImg.apiKey) {
      const mergedPairedImg = { ...DEFAULT_IMAGE_API_CONFIG, ...pairedImg };
      if ((mergedPairedImg.provider || 'hunyuan_v35') === 'hunyuan_v35' && !String(mergedPairedImg.baseUrl || '').trim()) {
        mergedPairedImg.baseUrl = DEFAULT_IMAGE_API_CONFIG.baseUrl;
      }
      appState.imageApiConfig = mergedPairedImg;
    }
    appState.syncState = { status: 'syncing', message: '配对成功 · 同步中', detail: '' };
    persistState(false);
    const hasPairedAi = Boolean(pairedAi?.apiKey || pairedImg?.apiKey);
    showToast(hasPairedAi
      ? '已通过扫码完成云端与 AI 识图/生图配对，正在拉取你的衣橱…'
      : '已通过扫码完成云端配对，正在拉取你的衣橱…');
  } else if (appState.syncConfig.enabled && appState.syncConfig.token) {
    appState.syncState = {
      status: 'idle',
      message: appState.syncConfig.lastSyncedAt ? '准备同步' : '已开启同步',
      detail: '',
    };
  }

  bindEvents();
  render();

  hydrateMissingCloudImages();
  if (appState.syncConfig.enabled && appState.syncConfig.token) {
    runCloudSync(Boolean(paired));
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (
        document.visibilityState === 'visible' &&
        !appState.uploadModal.open &&
        !appState.settingsModal.open &&
        appState.syncConfig.enabled &&
        appState.syncConfig.token &&
        Date.now() - lastVisibilitySyncAt > 45000
      ) {
        lastVisibilitySyncAt = Date.now();
        runCloudSync(false);
      }
    });
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}
