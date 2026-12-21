// Pure batch operations for multi-select deletion and metadata editing
// Preserves timestamped deletedIds tombstones for conflict-free GitHub cloud sync.

export function batchDeleteItems(state, idsToDelete, nowIso = new Date().toISOString()) {
  const idSet = new Set((idsToDelete || []).filter(Boolean));
  if (idSet.size === 0) {
    return {
      items: state.items || [],
      outfits: state.outfits || [],
      deletedIds: { ...(state.deletedIds || {}) },
      studioItemIds: state.studioItemIds || [],
      removedItems: 0,
      removedOrphanOutfits: 0,
      updatedOutfits: 0,
    };
  }

  const nextDeleted = { ...(state.deletedIds || {}) };
  let removedItems = 0;
  const nextItems = (state.items || []).filter((it) => {
    if (it && idSet.has(it.id)) {
      nextDeleted[it.id] = nowIso;
      removedItems++;
      return false;
    }
    return true;
  });

  let removedOrphanOutfits = 0;
  let updatedOutfits = 0;
  const nextOutfits = (state.outfits || [])
    .map((o) => {
      const prevIds = Array.isArray(o.itemIds) ? o.itemIds : [];
      const filteredIds = prevIds.filter((x) => !idSet.has(x));
      if (filteredIds.length !== prevIds.length) {
        if (filteredIds.length > 0) updatedOutfits++;
        return { ...o, itemIds: filteredIds, updatedAt: nowIso };
      }
      return o;
    })
    .filter((o) => {
      if (!o.itemIds || o.itemIds.length < 1) {
        if (o?.id) nextDeleted[o.id] = nowIso;
        removedOrphanOutfits++;
        return false;
      }
      return true;
    });

  const nextStudioIds = (state.studioItemIds || []).filter((x) => !idSet.has(x));

  return {
    items: nextItems,
    outfits: nextOutfits,
    deletedIds: nextDeleted,
    studioItemIds: nextStudioIds,
    removedItems,
    removedOrphanOutfits,
    updatedOutfits,
  };
}

export function batchDeleteOutfits(state, idsToDelete, nowIso = new Date().toISOString()) {
  const idSet = new Set((idsToDelete || []).filter(Boolean));
  if (idSet.size === 0) {
    return {
      outfits: state.outfits || [],
      deletedIds: { ...(state.deletedIds || {}) },
      removedOutfits: 0,
    };
  }

  const nextDeleted = { ...(state.deletedIds || {}) };
  let removedOutfits = 0;
  const nextOutfits = (state.outfits || []).filter((o) => {
    if (o && idSet.has(o.id)) {
      nextDeleted[o.id] = nowIso;
      removedOutfits++;
      return false;
    }
    return true;
  });

  return {
    outfits: nextOutfits,
    deletedIds: nextDeleted,
    removedOutfits,
  };
}

export function batchUpdateItemsMetadata(items, idsToUpdate, patch = {}, nowIso = new Date().toISOString()) {
  const idSet = new Set((idsToUpdate || []).filter(Boolean));
  let updatedCount = 0;
  const nextItems = (items || []).map((it) => {
    if (!it || !idSet.has(it.id)) return it;
    updatedCount++;
    const next = { ...it, updatedAt: nowIso };
    if (Array.isArray(patch.seasons) && patch.seasons.length > 0) {
      next.seasons = [...patch.seasons];
    }
    if (typeof patch.category === 'string' && patch.category.trim()) {
      next.category = patch.category.trim();
    }
    if (typeof patch.style === 'string' && patch.style.trim()) {
      next.style = patch.style.trim();
    }
    return next;
  });
  return { items: nextItems, updatedCount };
}

export function batchUpdateOutfitsMetadata(outfits, idsToUpdate, patch = {}, nowIso = new Date().toISOString()) {
  const idSet = new Set((idsToUpdate || []).filter(Boolean));
  let updatedCount = 0;
  const nextOutfits = (outfits || []).map((o) => {
    if (!o || !idSet.has(o.id)) return o;
    updatedCount++;
    const next = { ...o, updatedAt: nowIso };
    if (Array.isArray(patch.seasons) && patch.seasons.length > 0) {
      next.seasons = [...patch.seasons];
    }
    if (patch.incrementWear) {
      next.wearCount = (Number(o.wearCount) || 0) + 1;
      next.lastWorn = nowIso.slice(0, 10);
    }
    return next;
  });
  return { outfits: nextOutfits, updatedCount };
}

// ---------- Smart Garment Deduplication & Existing-Item Linking ----------

const GARMENT_TYPE_GROUPS = [
  ['t恤', '短袖', '打底衫', 'tee', 'polo'],
  ['衬衫', '衬衣', 'shirt'],
  ['卫衣', '帽衫', 'hoodie', '套头衫'],
  ['针织', '毛衣', '开衫', '羊绒衫', 'knit'],
  ['西装', '西服', 'blazer'],
  ['风衣', '大衣', '呢大衣', 'coat', 'trench'],
  ['夹克', '外套', '皮衣', '棒球服', '冲锋衣', '棉服', '羽绒服', 'jacket'],
  ['马甲', '背心', 'vest'],
  ['牛仔裤', '丹宁裤', 'jeans'],
  ['西裤', '休闲裤', '直筒裤', '阔腿裤', '工装裤', '卫裤', '长裤', 'trousers', 'pants'],
  ['短裤', '五分裤', 'shorts'],
  ['半身裙', '百褶裙', '长裙', '短裙', 'skirt'],
  ['连衣裙', '吊带裙', '衬衫裙', 'dress'],
  ['运动鞋', '板鞋', '跑鞋', '帆布鞋', '小白鞋', '德训鞋', '老爹鞋', '球鞋', 'sneaker'],
  ['皮鞋', '乐福鞋', '牛津鞋', '德比鞋', '豆豆鞋', 'loafer', 'oxford'],
  ['靴', '切尔西', '马丁靴', '短靴', '长靴', 'boot'],
  ['凉鞋', '拖鞋', '勃肯', 'sandal'],
  ['托特包', '手提包', '单肩包', '腋下包', '斜挎包', '双肩包', '背包', '邮差包', 'tote', 'bag'],
  ['帽子', '鸭舌帽', '棒球帽', '渔夫帽', '毛线帽', 'cap', 'hat'],
  ['围巾', '丝巾', '披肩', 'scarf'],
  ['腰带', '皮带', 'belt'],
];

const COLOR_SYNONYM_GROUPS = [
  ['黑', '炭黑', '纯黑', '乌黑', 'black'],
  ['白', '纯白', '米白', '象牙白', '乳白', '奶白', 'white', 'ivory'],
  ['灰', '深灰', '炭灰', '浅灰', '银灰', '烟灰', '麻灰', '燕麦灰', 'grey', 'gray'],
  ['藏青', '藏蓝', '深蓝', '海军蓝', '墨蓝', '午夜蓝', 'navy'],
  ['浅蓝', '天蓝', '水洗蓝', '丹宁蓝', '雾霾蓝', '牛仔蓝', '宝蓝', '蓝', 'blue', 'denim'],
  ['卡其', '米色', '燕麦', '杏色', '沙色', '米杏', '驼色', '奶茶', 'beige', 'khaki', 'oat'],
  ['棕', '咖啡', '焦糖', '深棕', '栗色', '美拉德', '茶色', 'brown', 'camel'],
  ['绿', '军绿', '橄榄绿', '墨绿', '鼠尾草', '森绿', 'green', 'olive'],
  ['红', '酒红', '勃艮第', '砖红', '枣红', '粉', 'red', 'burgundy'],
  ['黄', '姜黄', '鹅黄', '橘', '橙', 'yellow', 'orange'],
  ['紫', '香芋紫', '薰衣草', 'purple'],
];

const FABRIC_KEYWORDS = [
  '纯棉', '精梳棉', '全棉', '棉', '丹宁', '牛仔', '羊绒', '羊毛', '美利奴',
  '亚麻', '真丝', '桑蚕丝', '雪纺', '丝绒', '灯芯绒', '麂皮', '翻毛皮',
  '头层牛皮', '牛皮', '羊皮', '真皮', '皮革', '尼龙', '冲锋', '摇粒绒', '混纺',
];

function normGarmentText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s·\-_/()（）【】[\]「」.,，。!！?？]+/g, '');
}

function hexToRgbTuple(hex) {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function detectKeywordGroup(text, groups) {
  const norm = normGarmentText(text);
  if (!norm) return -1;
  for (let gi = 0; gi < groups.length; gi++) {
    for (const kw of groups[gi]) {
      if (norm.includes(kw)) return gi;
    }
  }
  return -1;
}

function diceBigrams(a, b) {
  const na = normGarmentText(a);
  const nb = normGarmentText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length < 2 || nb.length < 2) return na === nb ? 1 : 0;
  const mapA = new Map();
  for (let i = 0; i < na.length - 1; i++) {
    const bg = na.slice(i, i + 2);
    mapA.set(bg, (mapA.get(bg) || 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < nb.length - 1; i++) {
    const bg = nb.slice(i, i + 2);
    const cnt = mapA.get(bg) || 0;
    if (cnt > 0) {
      overlap++;
      mapA.set(bg, cnt - 1);
    }
  }
  return (2 * overlap) / (na.length - 1 + nb.length - 1);
}

export function scoreGarmentDuplicate(draft, existingItem) {
  if (!draft || !existingItem) return { score: 0, reasons: [] };
  if (draft.category && existingItem.category && draft.category !== existingItem.category) {
    return { score: 0, reasons: [] };
  }

  const dName = normGarmentText(draft.name);
  const eName = normGarmentText(existingItem.name);
  if (dName && eName && dName === eName) {
    return { score: 98, reasons: ['名称完全一致'] };
  }

  let score = 0;
  const reasons = [];

  // 1. Garment sub-type match / mismatch guard (up to +36, or -35 mismatch)
  const dTypeText = `${draft.subCategory || ''} ${draft.name || ''}`;
  const eTypeText = `${existingItem.subCategory || ''} ${existingItem.name || ''}`;
  const dTypeGrp = detectKeywordGroup(dTypeText, GARMENT_TYPE_GROUPS);
  const eTypeGrp = detectKeywordGroup(eTypeText, GARMENT_TYPE_GROUPS);
  const dSub = normGarmentText(draft.subCategory);
  const eSub = normGarmentText(existingItem.subCategory);

  if (dSub && eSub && dSub === eSub) {
    score += 36;
    reasons.push(`同品类(${existingItem.subCategory})`);
  } else if (dTypeGrp >= 0 && eTypeGrp >= 0) {
    if (dTypeGrp === eTypeGrp) {
      score += 34;
      reasons.push('同款型');
    } else {
      score -= 35;
    }
  } else if (draft.category && draft.category === existingItem.category) {
    score += 14;
  }

  // 2. Color similarity (name synonym group + RGB distance + color family, up to +36, or -30 clash)
  const dColorText = `${draft.color?.name || ''} ${draft.name || ''}`;
  const eColorText = `${existingItem.color?.name || ''} ${existingItem.name || ''}`;
  const dColGrp = detectKeywordGroup(dColorText, COLOR_SYNONYM_GROUPS);
  const eColGrp = detectKeywordGroup(eColorText, COLOR_SYNONYM_GROUPS);
  const dRgb = hexToRgbTuple(draft.color?.hex);
  const eRgb = hexToRgbTuple(existingItem.color?.hex);
  const rgbDist = dRgb && eRgb
    ? Math.hypot(dRgb[0] - eRgb[0], dRgb[1] - eRgb[1], dRgb[2] - eRgb[2])
    : null;
  const sameFamily = Boolean(draft.color?.family && draft.color.family === existingItem.color?.family);

  let colorMatched = false;
  if (dColGrp >= 0 && dColGrp === eColGrp) {
    score += 36;
    reasons.push(`同色(${existingItem.color?.name || draft.color?.name || '近色'})`);
    colorMatched = true;
  } else if (rgbDist !== null && rgbDist <= 42) {
    score += 34;
    reasons.push('色值高度相近');
    colorMatched = true;
  } else if (rgbDist !== null && rgbDist <= 78 && sameFamily) {
    score += 28;
    reasons.push(`同色系(${existingItem.color?.family})`);
    colorMatched = true;
  } else if (sameFamily && (dColGrp < 0 || eColGrp < 0)) {
    score += 22;
    reasons.push(`同色系(${existingItem.color?.family})`);
    colorMatched = true;
  } else if (rgbDist !== null && rgbDist <= 70) {
    score += 22;
    reasons.push('色值接近');
    colorMatched = true;
  } else if ((dColGrp >= 0 && eColGrp >= 0 && dColGrp !== eColGrp) || (rgbDist !== null && rgbDist > 145 && !sameFamily)) {
    score -= 30;
  }

  // 3. Name bigram overlap (up to +22)
  const nameSim = diceBigrams(draft.name, existingItem.name);
  if (nameSim >= 0.72) {
    score += 22;
    reasons.push('名称高度相似');
  } else if (nameSim >= 0.45) {
    score += Math.round(nameSim * 24);
  } else if (nameSim >= 0.25) {
    score += Math.round(nameSim * 16);
  }

  // 4. Fabric & pattern bonus (up to +10)
  const dFabText = `${draft.fabric || ''} ${draft.name || ''}`;
  const eFabText = `${existingItem.fabric || ''} ${existingItem.name || ''}`;
  const sharedFab = FABRIC_KEYWORDS.find(kw => dFabText.includes(kw) && eFabText.includes(kw));
  if (sharedFab) {
    score += 6;
    reasons.push(`同面料(${sharedFab})`);
  }
  if (draft.pattern && existingItem.pattern && draft.pattern === existingItem.pattern) {
    score += 4;
  }

  // If color didn't match at all and name isn't very similar, cap below auto-match threshold
  if (!colorMatched && nameSim < 0.75) {
    score = Math.min(score, 58);
  }

  return {
    score: Math.max(0, Math.min(99, Math.round(score))),
    reasons,
  };
}

export function findDuplicateItemCandidates(draft, existingItems, { minScore = 48, limit = 4 } = {}) {
  const list = Array.isArray(existingItems) ? existingItems : [];
  const scored = [];
  for (const item of list) {
    if (!item || !item.id) continue;
    const { score, reasons } = scoreGarmentDuplicate(draft, item);
    if (score >= minScore) {
      scored.push({ item, score, reasons });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function findBestDuplicateItem(draft, existingItems, autoThreshold = 72) {
  const cands = findDuplicateItemCandidates(draft, existingItems, { minScore: autoThreshold, limit: 1 });
  return cands.length > 0 ? cands[0] : null;
}

const CLIMATE_PURE_WINTER_OUTER_RE = /(羽绒服|羽绒|棉服|棉袄|派克|羊羔毛|羊剪绒|皮草|貂|军大衣|加厚大衣|冲锋衣加绒|puffer|down|parka)/i;
const CLIMATE_LIGHT_DOWN_RE = /(羽绒马甲|轻薄羽绒|羽绒内胆|薄羽绒)/i;
const CLIMATE_HEAVY_COAT_RE = /(羊毛大衣|羊绒大衣|毛呢大衣|呢大衣|双面呢|大衣|厚夹克|翻毛皮|加绒外套|wool\s*coat|overcoat)/i;
const CLIMATE_SUMMER_OUTER_RE = /(防晒衣|防晒|冰丝开衫|薄纱|雪纺开衫|亚麻薄)/i;
const CLIMATE_SUMMER_TOP_RE = /(短袖|t恤|t-shirt|tee|polo|背心|吊带|无袖|吊带裙|短袖连衣裙|真丝吊带|汗衫)/i;
const CLIMATE_WARM_TOP_RE = /(长袖|卫衣|毛衣|针织|高领|加绒|羊绒|羊毛|抓绒|摇粒绒|hoodie|sweater|knit)/i;
const CLIMATE_SUMMER_BOTTOM_RE = /(短裤|五分裤|热裤|超短裙|迷你裙|shorts)/i;
const CLIMATE_WINTER_BOTTOM_RE = /(加绒|加厚|羽绒裤|棉裤|毛呢裤|羊绒裤)/i;
const CLIMATE_SUMMER_SHOE_RE = /(凉鞋|拖鞋|人字拖|勃肯|洞洞鞋|sandal)/i;
const CLIMATE_WINTER_SHOE_RE = /(雪地靴|加绒靴|棉鞋|冬靴|ugg)/i;
const CLIMATE_WINTER_ACC_RE = /(围巾|羊绒围巾|毛线帽|针织帽|冷帽|手套|耳罩|scarf|beanie|gloves)/i;

function itemClimateText(it) {
  return `${it?.subCategory || ''} ${it?.name || ''} ${it?.fabric || ''}`;
}

function isPureWinterOuter(it) {
  if (!it || it.category !== '外套') return false;
  const text = itemClimateText(it);
  const w = Number(it.warmth) || 2;
  const s = Array.isArray(it.seasons) ? it.seasons : [];
  if (CLIMATE_LIGHT_DOWN_RE.test(text) && w <= 3) return false;
  if (CLIMATE_PURE_WINTER_OUTER_RE.test(text)) return true;
  if (w >= 5) return true;
  if (s.length === 1 && s[0] === '冬') return true;
  return false;
}

function isAutumnWinterCoat(it) {
  if (!it || it.category !== '外套' || isPureWinterOuter(it)) return false;
  const text = itemClimateText(it);
  const w = Number(it.warmth) || 2;
  const s = Array.isArray(it.seasons) ? it.seasons : [];
  if (CLIMATE_LIGHT_DOWN_RE.test(text)) return true;
  if (CLIMATE_HEAVY_COAT_RE.test(text) && (w >= 4 || s.includes('冬'))) return true;
  if (w >= 4 && s.includes('冬') && !s.includes('夏')) return true;
  return false;
}

function isSummerSheerOuter(it) {
  if (!it || it.category !== '外套') return false;
  const text = itemClimateText(it);
  const w = Number(it.warmth) || 2;
  const s = Array.isArray(it.seasons) ? it.seasons : [];
  return (CLIMATE_SUMMER_OUTER_RE.test(text) || w <= 1) && s.includes('夏') && !s.includes('冬');
}

function isSummerSoloUpper(it) {
  if (!it || (it.category !== '上装' && it.category !== '连衣裙')) return false;
  const text = itemClimateText(it);
  const w = Number(it.warmth) || 2;
  const s = Array.isArray(it.seasons) ? it.seasons : [];
  if (w >= 3 || CLIMATE_WARM_TOP_RE.test(text)) return false;
  if (w <= 1 && s.includes('夏') && !s.includes('冬')) return true;
  if (CLIMATE_SUMMER_TOP_RE.test(text) && s.includes('夏') && !s.includes('冬')) return true;
  return false;
}

function sanitizeOutfitTempRange(range) {
  if (!Array.isArray(range) || range.length !== 2) return null;
  const mn = Math.round(Number(range[0]));
  const mx = Math.round(Number(range[1]));
  if (!Number.isFinite(mn) || !Number.isFinite(mx)) return null;
  if (mn < -25 || mx > 45 || mn >= mx || mx - mn > 22) return null;
  return [mn, mx];
}

export function inferOutfitClimate(items, options = {}) {
  const seasonsOrder = Array.isArray(options.seasonsOrder) && options.seasonsOrder.length
    ? options.seasonsOrder
    : ['春', '夏', '秋', '冬'];
  const list = (items || []).filter(Boolean);
  if (list.length === 0) {
    return { seasons: ['春', '秋'], tempRange: [14, 24] };
  }

  const outfitName = String(options.outfitName || '');
  const outerwears = list.filter(it => it.category === '外套');
  const nonSummerOuters = outerwears.filter(it => !isSummerSheerOuter(it));
  const hasOuter = nonSummerOuters.length > 0;
  const uppers = list.filter(it => it.category === '上装' || it.category === '连衣裙');
  const bottoms = list.filter(it => it.category === '下装');
  const shoes = list.filter(it => it.category === '鞋履');
  const accs = list.filter(it => it.category === '配饰');

  const pureWinterOuters = outerwears.filter(isPureWinterOuter);
  const autumnWinterCoats = outerwears.filter(isAutumnWinterCoat);
  const hasWinterAcc = accs.some(it => CLIMATE_WINTER_ACC_RE.test(itemClimateText(it)))
    || shoes.some(it => CLIMATE_WINTER_SHOE_RE.test(itemClimateText(it)));
  const hasWinterBottom = bottoms.some(it =>
    CLIMATE_WINTER_BOTTOM_RE.test(itemClimateText(it))
    || ((Number(it.warmth) || 2) >= 4 && (it.seasons || []).includes('冬') && !(it.seasons || []).includes('夏'))
  );
  const hasSummerBottom = bottoms.some(it => CLIMATE_SUMMER_BOTTOM_RE.test(itemClimateText(it)));
  const hasSummerShoe = shoes.some(it => CLIMATE_SUMMER_SHOE_RE.test(itemClimateText(it)));
  const isSoloSummer = !hasOuter
    && uppers.length > 0
    && uppers.every(isSummerSoloUpper)
    && !hasWinterAcc
    && !hasWinterBottom;

  // 1. Layering-aware thermal level (upper-body anchor, never diluted by shoes/jeans)
  const maxOuterW = nonSummerOuters.length
    ? Math.max(...nonSummerOuters.map(it => Number(it.warmth) || 3))
    : 0;
  const maxUpperW = uppers.length
    ? Math.max(...uppers.map(it => Number(it.warmth) || 2))
    : 0;

  let thermalLevel = 2;
  if (hasOuter) {
    const layerBonus = maxUpperW >= 4 ? 0.8 : (maxUpperW >= 3 ? 0.45 : (maxUpperW >= 2 ? 0.2 : 0));
    thermalLevel = maxOuterW + layerBonus;
    if (pureWinterOuters.length > 0) {
      const maxPureW = Math.max(...pureWinterOuters.map(it => Number(it.warmth) || 4));
      thermalLevel = Math.max(thermalLevel, maxPureW + 0.4, 4.4);
    } else if (autumnWinterCoats.length > 0) {
      thermalLevel = Math.max(thermalLevel, 3.8);
    }
    if (hasWinterAcc) thermalLevel += 0.3;
    if (hasWinterBottom) thermalLevel += 0.25;
  } else if (uppers.length > 0) {
    thermalLevel = maxUpperW;
    if (hasSummerBottom || hasSummerShoe) thermalLevel -= 0.3;
    if (hasWinterBottom) thermalLevel += 0.35;
    if (hasWinterAcc) thermalLevel += 0.3;
  } else {
    thermalLevel = list.reduce((acc, it) => acc + (Number(it.warmth) || 2), 0) / list.length;
  }

  let computedTempRange;
  if (thermalLevel >= 5.0) computedTempRange = [-6, 6];
  else if (thermalLevel >= 4.3) computedTempRange = [-2, 10];
  else if (thermalLevel >= 3.6) computedTempRange = [3, 13];
  else if (thermalLevel >= 2.8) computedTempRange = [11, 20];
  else if (thermalLevel >= 2.0) computedTempRange = [15, 24];
  else if (thermalLevel >= 1.4) computedTempRange = [20, 29];
  else computedTempRange = [23, 33];

  // 2. Category-weighted season scoring (outerwear & tops dominate; year-round pants/shoes don't outvote)
  const scores = { '春': 0, '夏': 0, '秋': 0, '冬': 0 };
  for (const it of list) {
    const sList = Array.isArray(it.seasons) ? it.seasons.filter(s => seasonsOrder.includes(s)) : [];
    if (sList.length === 0) continue;
    const text = itemClimateText(it);
    let weight = 0.5;
    if (it.category === '外套') {
      if (isPureWinterOuter(it)) weight = 6.0;
      else if (isAutumnWinterCoat(it)) weight = 5.0;
      else if (isSummerSheerOuter(it)) weight = 2.5;
      else weight = 4.2;
    } else if (it.category === '连衣裙') {
      weight = 3.8;
    } else if (it.category === '上装') {
      weight = hasOuter ? 1.1 : 3.8;
    } else if (it.category === '下装') {
      if (CLIMATE_SUMMER_BOTTOM_RE.test(text) || CLIMATE_WINTER_BOTTOM_RE.test(text)) weight = 2.0;
      else weight = sList.length >= 3 ? 0.4 : 0.9;
    } else if (it.category === '鞋履') {
      if (CLIMATE_SUMMER_SHOE_RE.test(text) || CLIMATE_WINTER_SHOE_RE.test(text)) weight = 1.5;
      else weight = sList.length >= 3 ? 0.25 : 0.45;
    } else if (it.category === '配饰') {
      weight = CLIMATE_WINTER_ACC_RE.test(text) ? 1.5 : 0.25;
    } else if (it.category === '包袋') {
      weight = 0.2;
    }
    for (const s of sList) {
      scores[s] = (scores[s] || 0) + weight;
    }
  }

  if (outfitName) {
    if (/(冬日|冬季|寒冬|暖冬|深冬|初冬)/.test(outfitName)) scores['冬'] += 1.5;
    if (/(夏日|夏季|盛夏|清夏|初夏)/.test(outfitName)) scores['夏'] += 1.5;
    if (/(秋日|秋季|早秋|深秋|金秋)/.test(outfitName)) scores['秋'] += 0.9;
    if (/(春日|春季|早春)/.test(outfitName)) scores['春'] += 0.9;
    if (/秋冬/.test(outfitName)) { scores['秋'] += 0.9; scores['冬'] += 0.9; }
    if (/春夏/.test(outfitName)) { scores['春'] += 0.9; scores['夏'] += 0.9; }
    if (/春秋/.test(outfitName)) { scores['春'] += 0.9; scores['秋'] += 0.9; }
  }

  const maxScore = Math.max(...seasonsOrder.map(s => scores[s] || 0));
  let computedSeasons = maxScore > 0
    ? seasonsOrder.filter(s => (scores[s] || 0) >= maxScore * 0.7)
    : ['春', '秋'];

  // 3. Hard physical climate guards
  if (pureWinterOuters.length > 0) {
    computedSeasons = ['冬'];
  } else if (autumnWinterCoats.length > 0) {
    const allowSpring = thermalLevel < 4.0 && autumnWinterCoats.some(c => (c.seasons || []).includes('春'));
    computedSeasons = computedSeasons.filter(s => s === '冬' || s === '秋' || (allowSpring && s === '春'));
    if (!computedSeasons.includes('冬') && (thermalLevel >= 4.0 || autumnWinterCoats.some(c => (c.seasons || []).includes('冬')))) {
      computedSeasons.push('冬');
    }
    computedSeasons = seasonsOrder.filter(s => computedSeasons.includes(s));
    if (computedSeasons.length === 0) computedSeasons = ['秋', '冬'];
  } else if (isSoloSummer) {
    const allPureSummerUpper = uppers.every(it => Array.isArray(it.seasons) && it.seasons.length === 1 && it.seasons[0] === '夏');
    if (allPureSummerUpper) {
      computedSeasons = ['夏'];
    } else {
      computedSeasons = computedSeasons.filter(s => s !== '冬');
      if (!computedSeasons.includes('夏')) computedSeasons.push('夏');
      computedSeasons = seasonsOrder.filter(s => computedSeasons.includes(s));
    }
  } else if (hasOuter && !nonSummerOuters.some(o => (o.seasons || []).includes('夏'))) {
    computedSeasons = computedSeasons.filter(s => s !== '夏');
    if (computedSeasons.length === 0) computedSeasons = ['春', '秋'];
  }

  // 4. Fuse optional Vision LLM outfit-level hints when physically consistent
  const validHintSeasons = Array.isArray(options.hintSeasons)
    ? seasonsOrder.filter(s => options.hintSeasons.includes(s))
    : [];
  let finalSeasons = computedSeasons;
  if (validHintSeasons.length > 0 && validHintSeasons.length <= 3) {
    const pureWinterOnly = pureWinterOuters.length > 0
      && pureWinterOuters.every(it => (it.seasons || []).length === 1 && it.seasons[0] === '冬');
    const violatesWinter = pureWinterOuters.length > 0 && (
      !validHintSeasons.includes('冬')
      || validHintSeasons.includes('春')
      || validHintSeasons.includes('夏')
      || (pureWinterOnly && validHintSeasons.length > 1)
    );
    const violatesSummer = isSoloSummer && (!validHintSeasons.includes('夏') || validHintSeasons.includes('冬'));
    const violatesOuterNoSummer = hasOuter
      && !nonSummerOuters.some(o => (o.seasons || []).includes('夏'))
      && validHintSeasons.includes('夏');
    if (!violatesWinter && !violatesSummer && !violatesOuterNoSummer) {
      finalSeasons = validHintSeasons;
    }
  }

  const validHintTemp = sanitizeOutfitTempRange(options.hintTempRange);
  let finalTempRange = computedTempRange;
  if (validHintTemp) {
    const compMid = (computedTempRange[0] + computedTempRange[1]) / 2;
    const hintMid = (validHintTemp[0] + validHintTemp[1]) / 2;
    const violatesWinterTemp = pureWinterOuters.length > 0 && validHintTemp[1] > 14;
    const violatesSummerTemp = isSoloSummer && validHintTemp[0] < 18;
    if (!violatesWinterTemp && !violatesSummerTemp && Math.abs(hintMid - compMid) <= 7) {
      finalTempRange = validHintTemp;
    }
  }

  return {
    seasons: finalSeasons.length ? finalSeasons : ['春', '秋'],
    tempRange: finalTempRange,
  };
}

export function resolveUploadDraftsCommit(drafts, existingItems, options = {}) {
  const {
    saveAsOutfit = true,
    nowIso = new Date().toISOString(),
    makeItemId = (idx) => `item_${idx}`,
    makeOutfitId = (idx) => `outfit_${idx}`,
    seasonsOrder = ['春', '夏', '秋', '冬'],
    autoDedupeWithinBatch = true,
  } = options;

  const itemById = new Map((existingItems || []).filter(Boolean).map(it => [it.id, it]));
  const workingPool = [...(existingItems || []).filter(Boolean)];
  const createdItems = [];
  const reusedItems = [];
  const groupCommitted = new Map();
  let nextIdx = 1;

  for (const d of (drafts || [])) {
    let targetItem = null;
    const explicitId = String(d.linkedExistingItemId || '').trim();
    if (explicitId && itemById.has(explicitId)) {
      targetItem = itemById.get(explicitId);
    } else if (!d.forceCreateNew && autoDedupeWithinBatch) {
      // Check against items already created earlier in the same upload batch (e.g., 2 Look photos sharing the same jeans)
      const batchMatch = findBestDuplicateItem(d, createdItems, 78);
      if (batchMatch) {
        targetItem = batchMatch.item;
      }
    }

    if (targetItem) {
      // Reuse existing garment without creating a duplicate; backfill missing photo only if empty
      if (!targetItem.imageDataUrl && d.imageDataUrl) {
        targetItem.imageDataUrl = d.imageDataUrl;
        targetItem.updatedAt = nowIso;
      }
      reusedItems.push(targetItem);
    } else {
      const newItem = {
        id: makeItemId(nextIdx++),
        name: (d.name || '未命名单品').trim(),
        category: d.category,
        subCategory: d.subCategory || d.category,
        seasons: d.seasons?.length ? [...d.seasons] : ['春', '秋'],
        color: { ...(d.color || {}) },
        secondaryHex: d.secondaryHex || '',
        pattern: d.pattern || '纯色',
        fabric: d.fabric || '混纺面料',
        warmth: Number(d.warmth) || 2,
        silhouette: d.silhouette || 'regular',
        style: d.style || '极简通勤',
        occasions: d.occasions || ['日常通勤', '周末漫步'],
        brand: (d.brand || '').trim(),
        price: d.price ? Number(d.price) : 0,
        wearCount: 0,
        lastWorn: '',
        artSpec: d.artSpec || null,
        imageDataUrl: d.imageDataUrl || '',
        cutoutDataUrl: d.cutoutDataUrl || '',
        useCutout: Boolean(d.useCutout),
        notes: `自动识别入库（${d.engineLabel || 'AI 识图'}，置信度 ${d.confidence || 90}%）`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      createdItems.push(newItem);
      workingPool.unshift(newItem);
      itemById.set(newItem.id, newItem);
      targetItem = newItem;
    }

    if (d.sourceGroupId) {
      if (!groupCommitted.has(d.sourceGroupId)) {
        groupCommitted.set(d.sourceGroupId, {
          outfitName: d.sourceOutfitName || '',
          outfitSeasons: Array.isArray(d.sourceOutfitSeasons) ? [...d.sourceOutfitSeasons] : [],
          outfitTempRange: Array.isArray(d.sourceOutfitTempRange) ? [...d.sourceOutfitTempRange] : null,
          sourceImageDataUrl: d.sourceImageDataUrl || '',
          items: [],
          itemIdSet: new Set(),
        });
      }
      const grpEntry = groupCommitted.get(d.sourceGroupId);
      if (!grpEntry.sourceImageDataUrl && d.sourceImageDataUrl) {
        grpEntry.sourceImageDataUrl = d.sourceImageDataUrl;
      }
      if (!grpEntry.outfitSeasons.length && Array.isArray(d.sourceOutfitSeasons) && d.sourceOutfitSeasons.length) {
        grpEntry.outfitSeasons = [...d.sourceOutfitSeasons];
      }
      if (!grpEntry.outfitTempRange && Array.isArray(d.sourceOutfitTempRange) && d.sourceOutfitTempRange.length === 2) {
        grpEntry.outfitTempRange = [...d.sourceOutfitTempRange];
      }
      if (!grpEntry.itemIdSet.has(targetItem.id)) {
        grpEntry.itemIdSet.add(targetItem.id);
        grpEntry.items.push(targetItem);
      }
    }
  }

  const createdOutfits = [];
  let outfitIdx = 1;
  if (saveAsOutfit) {
    for (const grp of groupCommitted.values()) {
      if (grp.items.length < 2) continue;
      const climate = inferOutfitClimate(grp.items, {
        seasonsOrder,
        outfitName: grp.outfitName,
        hintSeasons: grp.outfitSeasons,
        hintTempRange: grp.outfitTempRange,
      });
      const primaryStyle = grp.items[0]?.style || '日常休闲';
      const primaryOcc = grp.items[0]?.occasions?.[0] || '日常通勤';
      const fallbackName = grp.items.slice(0, 2).map(it => it.subCategory || it.name).join(' × ') + '穿搭';
      createdOutfits.push({
        id: makeOutfitId(outfitIdx++),
        name: grp.outfitName || fallbackName,
        itemIds: grp.items.map(it => it.id),
        seasons: climate.seasons,
        occasion: primaryOcc,
        style: primaryStyle,
        tempRange: climate.tempRange,
        rating: 5,
        wearCount: 0,
        lastWorn: '',
        imageDataUrl: grp.sourceImageDataUrl || '',
        aiGeneratedLook: false,
        notes: grp.sourceImageDataUrl ? '由全身穿搭照自动拆出单品并关联超清 Look 原图' : '由全身穿搭照自动拆出并关联建档',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return {
    createdItems,
    reusedItems,
    createdOutfits,
  };
}

// ---------- Outfit Inline Item Linking, Swapping & Duplication ----------

export function toggleOutfitItemLink(outfit, itemId, nowIso = new Date().toISOString()) {
  if (!outfit || !itemId) return { outfit, action: 'noop' };
  const prev = Array.isArray(outfit.itemIds) ? outfit.itemIds : [];
  const exists = prev.includes(itemId);
  const nextIds = exists ? prev.filter(id => id !== itemId) : [...prev, itemId];
  return {
    outfit: { ...outfit, itemIds: nextIds, updatedAt: nowIso },
    action: exists ? 'removed' : 'added',
  };
}

export function swapOutfitItem(outfit, removeItemId, addItemId, nowIso = new Date().toISOString()) {
  if (!outfit || !removeItemId || !addItemId || removeItemId === addItemId) {
    return { outfit, swapped: false };
  }
  const prev = Array.isArray(outfit.itemIds) ? outfit.itemIds : [];
  const nextSet = new Set();
  const nextIds = [];
  let replaced = false;
  for (const id of prev) {
    const candidate = id === removeItemId ? (replaced = true, addItemId) : id;
    if (!nextSet.has(candidate)) {
      nextSet.add(candidate);
      nextIds.push(candidate);
    }
  }
  if (!replaced && !nextSet.has(addItemId)) {
    nextIds.push(addItemId);
    replaced = true;
  }
  return {
    outfit: { ...outfit, itemIds: nextIds, updatedAt: nowIso },
    swapped: replaced,
  };
}

export function duplicateOutfitRecord(outfit, newId, nowIso = new Date().toISOString()) {
  if (!outfit || !newId) return null;
  return {
    ...outfit,
    id: newId,
    name: `${outfit.name || '未命名搭配'} (副本)`,
    itemIds: [...(outfit.itemIds || [])],
    seasons: [...(outfit.seasons || ['春', '秋'])],
    tempRange: Array.isArray(outfit.tempRange) ? [...outfit.tempRange] : [14, 24],
    wearCount: 0,
    lastWorn: '',
    imagePath: '',
    imageDirty: Boolean(outfit.imageDataUrl),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}


