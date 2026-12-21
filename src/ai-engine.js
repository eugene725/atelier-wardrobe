// Built-in Wardrobe AI Engine:
// 1. Multi-dimensional Outfit Scoring (Color, Thermal, Style/Occasion, Silhouette + Swap Suggestions)
// 2. Smart Context Outfit Generator (Temperature, Weather, Occasion, Must-Include Item, Underworn Rescue)
// 3. Minimalist Capsule Travel Packing Planner
// 4. Wardrobe Health Audit & High-Leverage Gap Predictor
// 5. Pre-Purchase Compatibility Simulator
// 6. Chinese Natural-Language AI Stylist Router (+ optional BYOK LLM grounding)

function clampScore(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function hexToHslSafe(hex) {
  const clean = (hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function hueDiff(h1, h2) {
  const d = Math.abs(h1 - h2) % 360;
  return d > 180 ? 360 - d : d;
}

function isNeutralItem(item) {
  const fam = item?.color?.family || '';
  if (fam === '中性色') return true;
  const hsl = hexToHslSafe(item?.color?.hex);
  return hsl.s < 0.14;
}

function isEarthyOrDenim(item) {
  const fam = item?.color?.family || '';
  return fam === '大地色' || fam === '蓝丹宁';
}

function idealWarmthForTemp(temp) {
  if (temp <= 4) return { min: 10, max: 16, needOuter: true, forbidOuter: false, label: '严寒防风' };
  if (temp <= 12) return { min: 7.5, max: 13, needOuter: true, forbidOuter: false, label: '秋冬叠穿' };
  if (temp <= 19) return { min: 5, max: 9.5, needOuter: false, forbidOuter: false, label: '春秋微凉' };
  if (temp <= 25) return { min: 3, max: 6, needOuter: false, forbidOuter: false, label: '温和舒适' };
  return { min: 1.5, max: 4.5, needOuter: false, forbidOuter: true, label: '盛夏轻薄' };
}

const OCCASION_STYLE_MATRIX = {
  '日常通勤': { '极简通勤': 100, '智性学院': 92, '法式松弛': 90, '日常休闲': 78, '轻礼场合': 76 },
  '商务会议': { '极简通勤': 100, '智性学院': 88, '法式松弛': 78, '轻礼场合': 80, '日常休闲': 55 },
  '周末漫步': { '法式松弛': 98, '日常休闲': 98, '智性学院': 90, '极简通勤': 84, '轻礼场合': 75 },
  '约会聚餐': { '轻礼场合': 98, '法式松弛': 96, '智性学院': 86, '极简通勤': 84, '日常休闲': 74 },
  '差旅出行': { '日常休闲': 96, '极简通勤': 94, '法式松弛': 90, '智性学院': 86, '轻礼场合': 66 },
};

export function scoreOutfit(items, context = {}) {
  const list = (items || []).filter(Boolean);
  if (list.length === 0) {
    return {
      total: 0,
      colorScore: 0,
      thermalScore: 0,
      styleScore: 0,
      proportionScore: 0,
      rulesHit: [],
      warnings: ['请至少选择 2 件关联单品进行搭配评估'],
      verdict: '待搭配',
      feedback: '从右侧单品池挑选上装与下装（或连衣裙），AI 将实时为您计算色彩、温控与廓形评分。',
      swapSuggestions: [],
    };
  }

  const temperature = context.temperature !== undefined ? Number(context.temperature) : 18;
  const occasion = context.occasion || '日常通勤';
  const weather = context.weather || '晴朗';
  const wardrobe = context.wardrobe || [];

  const outers = list.filter(i => i.category === '外套');
  const tops = list.filter(i => i.category === '上装');
  const bottoms = list.filter(i => i.category === '下装');
  const dresses = list.filter(i => i.category === '连衣裙');
  const shoes = list.filter(i => i.category === '鞋履');
  const bags = list.filter(i => i.category === '包袋');

  const rulesHit = [];
  const warnings = [];

  // 1. Color Harmony Scoring
  let colorScore = 78;
  const hsls = list.map(i => ({ item: i, ...hexToHslSafe(i.color?.hex) }));
  const chromaticItems = hsls.filter(x => !isNeutralItem(x.item));
  const brightAccents = hsls.filter(x => x.item.color?.family === '亮色点缀' || x.s > 0.42);
  const families = new Set(list.map(i => i.color?.family).filter(Boolean));

  // Cluster hues separated by > 35 deg
  const distinctChromaClusters = [];
  for (const c of chromaticItems) {
    if (!distinctChromaClusters.some(h => hueDiff(h, c.h) < 36)) {
      distinctChromaClusters.push(c.h);
    }
  }

  if (list.length >= 2) {
    if (chromaticItems.length === 0) {
      colorScore += 14;
      rulesHit.push('高阶黑白灰无彩色顺色');
    } else if (brightAccents.length === 1 && list.length >= 3) {
      colorScore += 16;
      rulesHit.push(`中性基底 + 单点缀色 (${brightAccents[0].item.color?.name})`);
    } else if (distinctChromaClusters.length === 1) {
      const lums = hsls.map(x => x.l);
      const contrast = Math.max(...lums) - Math.min(...lums);
      colorScore += contrast >= 0.18 ? 16 : 10;
      rulesHit.push('同色系深浅层次感');
    } else if (distinctChromaClusters.length === 2) {
      const d = hueDiff(distinctChromaClusters[0], distinctChromaClusters[1]);
      const allSoft = chromaticItems.every(c => c.s <= 0.44 || isEarthyOrDenim(c.item));
      if (d <= 55) {
        colorScore += 12;
        rulesHit.push('邻近色温柔过渡');
      } else if (allSoft) {
        colorScore += 11;
        rulesHit.push('低饱和冷暖对冲高级感');
      } else {
        colorScore += 2;
      }
    } else if (distinctChromaClusters.length >= 3) {
      const loudCount = brightAccents.length;
      if (loudCount >= 2) {
        colorScore -= 24;
        warnings.push('高饱和色系超过 2 种，视觉重心容易分散');
      } else {
        colorScore -= 10;
        warnings.push('整套色彩色相偏杂，建议保留 1-2 个主色调');
      }
    }

    // Sandwich rule check (top/outer echoes shoe/bag)
    const upperPool = [...outers, ...tops, ...dresses];
    const lowerAccPool = [...shoes, ...bags];
    if (upperPool.length && lowerAccPool.length) {
      const echoed = upperPool.some(u => lowerAccPool.some(l => {
        if (u.color?.family === l.color?.family) return true;
        const uh = hexToHslSafe(u.color?.hex);
        const lh = hexToHslSafe(l.color?.hex);
        return hueDiff(uh.h, lh.h) < 30 || (isNeutralItem(u) && isNeutralItem(l) && Math.abs(uh.l - lh.l) < 0.25);
      }));
      if (echoed) {
        colorScore += 6;
        rulesHit.push('首尾色系三明治呼应');
      }
    }
  }
  colorScore = clampScore(colorScore, 35, 100);

  // 2. Thermal Comfort & Layering Scoring
  const ideal = idealWarmthForTemp(temperature);
  let totalWarmth = 0;
  for (const item of list) {
    if (item.category === '鞋履') totalWarmth += (item.warmth || 2) * 0.45;
    else if (item.category === '包袋') totalWarmth += 0;
    else totalWarmth += (item.warmth || 2);
  }
  let thermalScore = 92;
  if (totalWarmth < ideal.min) {
    const gap = ideal.min - totalWarmth;
    thermalScore -= gap * 11;
    warnings.push(`${temperature}°C 偏冷，当前保暖指数 ${totalWarmth.toFixed(1)} 不足，建议叠加厚外套或羊绒层`);
  } else if (totalWarmth > ideal.max) {
    const excess = totalWarmth - ideal.max;
    thermalScore -= excess * 12;
    warnings.push(`${temperature}°C 偏暖，当前叠穿偏厚（指数 ${totalWarmth.toFixed(1)}），建议换轻薄单品`);
  } else {
    rulesHit.push(`${temperature}°C 体感温控精准 (${ideal.label})`);
  }

  if (ideal.needOuter && outers.length === 0) {
    thermalScore -= 16;
    if (!warnings.some(w => w.includes('外套'))) warnings.push(`${temperature}°C 建议增加防风/保暖外套`);
  }
  if (ideal.forbidOuter && outers.some(o => (o.warmth || 3) >= 3)) {
    thermalScore -= 22;
    warnings.push(`${temperature}°C 夏季高温不适合中厚外套`);
  }
  if (weather === '雨雪' && shoes.some(s => /白|浅|麂皮|亚麻/.test(s.name + s.fabric))) {
    thermalScore -= 6;
    warnings.push('雨雪天气浅色/麂皮鞋履易脏，可改穿深色皮鞋或短靴');
  }
  thermalScore = clampScore(thermalScore, 28, 100);

  // 3. Style & Occasion Cohesion
  const matrix = OCCASION_STYLE_MATRIX[occasion] || OCCASION_STYLE_MATRIX['日常通勤'];
  const styleScores = list.map(i => matrix[i.style] || 80);
  let styleScore = styleScores.reduce((a, b) => a + b, 0) / styleScores.length;
  const uniqueStyles = new Set(list.map(i => i.style).filter(Boolean));
  if (uniqueStyles.size <= 2) {
    styleScore += 5;
    rulesHit.push('风格语言高度统一');
  } else if (uniqueStyles.size >= 4) {
    styleScore -= 8;
    warnings.push('跨风格单品混搭过多，整体调性略显跳跃');
  }
  if (occasion === '商务会议' && outers.length === 0 && tops.some(t => t.subCategory === 'T恤')) {
    styleScore -= 14;
    warnings.push('商务会议场景单穿 T 恤略显随意，外搭西装或改换衬衫更得体');
  }
  styleScore = clampScore(styleScore, 40, 100);

  // 4. Silhouette & Proportion Balance
  let proportionScore = 84;
  const hasCompleteCore = (tops.length > 0 && bottoms.length > 0) || dresses.length > 0;
  if (!hasCompleteCore && list.length >= 2) {
    proportionScore -= 20;
    warnings.push('缺少核心上下装组合（需上装+下装，或连衣裙）');
  }
  if (tops.length > 0 && bottoms.length > 0) {
    const tSil = tops[0].silhouette || 'regular';
    const bSil = bottoms[0].silhouette || 'regular';
    if ((tSil === 'slim' && bSil === 'oversized') || (tSil === 'regular' && bSil === 'oversized') || (tSil === 'oversized' && bSil === 'slim')) {
      proportionScore += 11;
      rulesHit.push('松紧有致的显高廓形比例');
    } else if (tSil === 'oversized' && bSil === 'oversized' && outers.length === 0) {
      proportionScore -= 8;
    }
  } else if (dresses.length > 0 && outers.length > 0) {
    proportionScore += 10;
    rulesHit.push('裙装外搭利落轮廓层次');
  }
  if (shoes.length > 0) proportionScore += 3;
  proportionScore = clampScore(proportionScore, 40, 100);

  // Weighted total
  let total = colorScore * 0.34 + thermalScore * 0.28 + styleScore * 0.22 + proportionScore * 0.16;
  if (!hasCompleteCore) total = Math.min(total, 68);
  if (list.length === 1) total = Math.min(total, 54);
  total = clampScore(total, 0, 100);

  const verdict = total >= 90 ? '惊艳绝配' : (total >= 80 ? '和谐耐看' : (total >= 68 ? '尚可微调' : '建议重构'));

  const feedbackParts = [];
  if (rulesHit.length > 0) feedbackParts.push(`亮点：${rulesHit.slice(0, 2).join('，')}。`);
  if (warnings.length > 0) feedbackParts.push(`优化点：${warnings[0]}。`);
  if (feedbackParts.length === 0) feedbackParts.push('色彩与单品廓形平衡自然，可直接日常穿着。');

  // 5. Actionable Swap Suggestions (only if not already computing recursively)
  const swapSuggestions = [];
  if (!context._skipSwaps && wardrobe.length > 0 && list.length >= 2) {
    const usedIds = new Set(list.map(i => i.id));
    let bestSwap = null;
    for (let idx = 0; idx < list.length; idx++) {
      const target = list[idx];
      const replacements = wardrobe.filter(w => !usedIds.has(w.id) && w.category === target.category);
      for (const rep of replacements) {
        const trial = list.map((x, j) => (j === idx ? rep : x));
        const trialRes = scoreOutfit(trial, { ...context, _skipSwaps: true });
        const delta = trialRes.total - total;
        if (delta >= 4 && (!bestSwap || delta > bestSwap.scoreDelta)) {
          bestSwap = {
            removeItemId: target.id,
            removeItemName: target.name,
            addItemId: rep.id,
            addItemName: rep.name,
            scoreDelta: delta,
            newScore: trialRes.total,
            reason: trialRes.rulesHit[0] || '提升整体温度与风格协调度',
          };
        }
      }
    }
    if (bestSwap) swapSuggestions.push(bestSwap);
  }

  return {
    total,
    colorScore,
    thermalScore,
    styleScore,
    proportionScore,
    rulesHit,
    warnings,
    verdict,
    feedback: feedbackParts.join(' '),
    swapSuggestions,
    totalWarmth: Number(totalWarmth.toFixed(1)),
  };
}

function deriveSeasonsFromItems(items, temperature) {
  const seasonsOrder = ['春', '夏', '秋', '冬'];
  const list = (items || []).filter(Boolean);
  if (list.length === 0) {
    if (temperature <= 10) return ['冬'];
    if (temperature >= 25) return ['夏'];
    return ['春', '秋'];
  }

  const pureWinterRe = /(羽绒服|羽绒|棉服|棉袄|派克|羊羔毛|羊剪绒|皮草|貂|军大衣|加厚大衣)/i;
  const lightDownRe = /(羽绒马甲|轻薄羽绒|羽绒内胆|薄羽绒)/i;
  const summerOuterRe = /(防晒衣|防晒|冰丝开衫|薄纱|雪纺开衫)/i;
  const isPureWinter = (it) => {
    if (it.category !== '外套') return false;
    const txt = `${it.subCategory || ''} ${it.name || ''} ${it.fabric || ''}`;
    const w = Number(it.warmth) || 2;
    const s = Array.isArray(it.seasons) ? it.seasons : [];
    if (lightDownRe.test(txt) && w <= 3) return false;
    return pureWinterRe.test(txt) || w >= 5 || (s.length === 1 && s[0] === '冬');
  };
  const isSheerSummerOuter = (it) => {
    if (it.category !== '外套') return false;
    const txt = `${it.subCategory || ''} ${it.name || ''}`;
    const w = Number(it.warmth) || 2;
    const s = Array.isArray(it.seasons) ? it.seasons : [];
    return (summerOuterRe.test(txt) || w <= 1) && s.includes('夏') && !s.includes('冬');
  };

  const outerwears = list.filter(i => i.category === '外套');
  const nonSummerOuters = outerwears.filter(i => !isSheerSummerOuter(i));
  const hasOuter = nonSummerOuters.length > 0;
  if (outerwears.some(isPureWinter)) {
    return ['冬'];
  }

  const scores = { '春': 0, '夏': 0, '秋': 0, '冬': 0 };
  for (const item of list) {
    const sList = Array.isArray(item.seasons) ? item.seasons.filter(s => seasonsOrder.includes(s)) : [];
    if (!sList.length) continue;
    let weight = 0.4;
    if (item.category === '外套') {
      weight = isSheerSummerOuter(item) ? 2.5 : ((Number(item.warmth) || 2) >= 4 ? 5.0 : 4.2);
    } else if (item.category === '连衣裙') {
      weight = 3.8;
    } else if (item.category === '上装') {
      weight = hasOuter ? 1.1 : 3.8;
    } else if (item.category === '下装') {
      weight = sList.length >= 3 ? 0.4 : 0.9;
    } else if (item.category === '鞋履') {
      weight = sList.length >= 3 ? 0.25 : 0.45;
    }
    for (const s of sList) {
      scores[s] += weight;
    }
  }

  if (Number.isFinite(temperature)) {
    if (temperature <= 9) scores['冬'] += 1.5;
    else if (temperature >= 26) scores['夏'] += 1.5;
  }

  const maxScore = Math.max(...seasonsOrder.map(s => scores[s]));
  let matched = maxScore > 0
    ? seasonsOrder.filter(s => scores[s] >= maxScore * 0.7)
    : [];

  if (hasOuter && !nonSummerOuters.some(o => (o.seasons || []).includes('夏'))) {
    matched = matched.filter(s => s !== '夏');
  }
  if (!hasOuter && temperature >= 25) {
    matched = matched.filter(s => s !== '冬');
  }

  if (matched.length === 0) {
    if (temperature <= 10) matched = ['冬'];
    else if (temperature >= 25) matched = ['夏'];
    else matched = ['春', '秋'];
  }
  return matched;
}

function buildOutfitTitle(items, occasion, temperature) {
  const outer = items.find(i => i.category === '外套');
  const dress = items.find(i => i.category === '连衣裙');
  const top = items.find(i => i.category === '上装');
  const bottom = items.find(i => i.category === '下装');
  const seasonPrefix = temperature <= 10 ? '暖冬' : (temperature >= 25 ? '清夏' : '轻暖');
  if (outer && dress) return `${seasonPrefix}${outer.subCategory}叠穿${dress.color?.name || ''}裙装`;
  if (outer && top) return `${seasonPrefix}${outer.color?.name || ''}${outer.subCategory} × ${top.subCategory}${occasion.slice(0, 2)}`;
  if (dress) return `${dress.color?.name || ''}${dress.subCategory}${occasion.slice(0, 2)}Look`;
  if (top && bottom) return `${top.color?.name || ''}${top.subCategory}配${bottom.subCategory}`;
  return `${seasonPrefix}${occasion}灵感搭`;
}

export function generateSmartOutfits(wardrobe, options = {}) {
  const temperature = options.temperature !== undefined ? Number(options.temperature) : 18;
  const weather = options.weather || '晴朗';
  const occasion = options.occasion || '日常通勤';
  const targetStyle = options.style || '';
  const mustIncludeItemId = options.mustIncludeItemId || '';
  const prioritizeUnderworn = Boolean(options.prioritizeUnderworn);
  const limit = options.limit || 3;

  const ideal = idealWarmthForTemp(temperature);
  const mustItem = mustIncludeItemId ? wardrobe.find(i => i.id === mustIncludeItemId) : null;

  const outers = wardrobe.filter(i => i.category === '外套');
  const tops = wardrobe.filter(i => i.category === '上装');
  const bottoms = wardrobe.filter(i => i.category === '下装');
  const dresses = wardrobe.filter(i => i.category === '连衣裙');
  const shoes = wardrobe.filter(i => i.category === '鞋履');
  const bags = wardrobe.filter(i => i.category === '包袋');

  const candidates = [];

  const pickBestAccessory = (baseItems, pool) => {
    if (!pool.length) return null;
    let best = null;
    let bestS = -1;
    for (const acc of pool) {
      if (mustItem && acc.category === mustItem.category && acc.id !== mustItem.id) continue;
      const sc = scoreOutfit([...baseItems, acc], { temperature, occasion, weather, _skipSwaps: true }).total;
      if (sc > bestS) {
        bestS = sc;
        best = acc;
      }
    }
    return best;
  };

  const outerOptions = ideal.forbidOuter && (!mustItem || mustItem.category !== '外套')
    ? [null]
    : (ideal.needOuter || weather === '大风'
        ? (outers.length ? [...outers, null] : [null])
        : [null, ...outers]);

  // Structure A: Top + Bottom (+ optional Outer)
  for (const top of tops) {
    if (mustItem && mustItem.category === '上装' && top.id !== mustItem.id) continue;
    for (const bottom of bottoms) {
      if (mustItem && mustItem.category === '下装' && bottom.id !== mustItem.id) continue;
      for (const outer of outerOptions) {
        if (mustItem && mustItem.category === '外套' && (!outer || outer.id !== mustItem.id)) continue;
        if (mustItem && mustItem.category === '连衣裙') continue;

        const base = [outer, top, bottom].filter(Boolean);
        const shoe = (mustItem && mustItem.category === '鞋履')
          ? mustItem
          : pickBestAccessory(base, shoes);
        if (shoe) base.push(shoe);
        const bag = (mustItem && mustItem.category === '包袋')
          ? mustItem
          : (occasion === '日常通勤' || occasion === '商务会议' || occasion === '差旅出行'
              ? pickBestAccessory(base, bags)
              : null);
        if (bag) base.push(bag);

        if (mustItem && !base.some(b => b.id === mustItem.id)) continue;
        candidates.push(base);
      }
    }
  }

  // Structure B: Dress (+ optional Outer)
  for (const dress of dresses) {
    if (mustItem && mustItem.category === '连衣裙' && dress.id !== mustItem.id) continue;
    if (mustItem && (mustItem.category === '上装' || mustItem.category === '下装')) continue;
    for (const outer of outerOptions) {
      if (mustItem && mustItem.category === '外套' && (!outer || outer.id !== mustItem.id)) continue;
      const base = [outer, dress].filter(Boolean);
      const shoe = (mustItem && mustItem.category === '鞋履')
        ? mustItem
        : pickBestAccessory(base, shoes);
      if (shoe) base.push(shoe);
      const bag = (mustItem && mustItem.category === '包袋')
        ? mustItem
        : pickBestAccessory(base, bags);
      if (bag) base.push(bag);

      if (mustItem && !base.some(b => b.id === mustItem.id)) continue;
      candidates.push(base);
    }
  }

  const scored = candidates.map(combo => {
    const evalRes = scoreOutfit(combo, { temperature, occasion, weather, _skipSwaps: true });
    let rankScore = evalRes.total;

    if (targetStyle) {
      const styleMatches = combo.filter(i => i.style === targetStyle).length;
      rankScore += styleMatches * 3.5;
    }
    if (prioritizeUnderworn) {
      const underwornCount = combo.filter(i => (i.wearCount || 0) <= 2).length;
      rankScore += underwornCount * 9;
    }
    if (ideal.needOuter && combo.some(i => i.category === '外套')) {
      rankScore += 6;
    }

    const tempSpan = temperature <= 8
      ? [Math.max(-5, temperature - 4), temperature + 5]
      : [Math.max(0, temperature - 4), Math.min(35, temperature + 5)];

    return {
      items: combo,
      itemIds: combo.map(i => i.id),
      score: evalRes,
      rankScore,
      name: buildOutfitTitle(combo, occasion, temperature),
      seasons: deriveSeasonsFromItems(combo, temperature),
      occasion,
      style: targetStyle || combo[0]?.style || '极简通勤',
      tempRange: tempSpan,
    };
  });

  scored.sort((a, b) => b.rankScore - a.rankScore);

  // Deduplicate by core silhouette signature so Top 3 feel meaningfully distinct
  const picked = [];
  const usedSignatures = new Set();
  for (const cand of scored) {
    const coreSig = cand.items
      .filter(i => ['外套', '上装', '下装', '连衣裙'].includes(i.category))
      .map(i => i.id)
      .sort()
      .join('|');
    if (usedSignatures.has(coreSig)) continue;
    // Also ensure variety in top/dress when not locked to a single top/dress
    const topOrDress = cand.items.find(i => i.category === '上装' || i.category === '连衣裙')?.id || '';
    if (picked.length < 2 || !mustItem || mustItem.id !== topOrDress) {
      const sameTopCount = picked.filter(p => p.items.some(x => x.id === topOrDress)).length;
      if (sameTopCount >= 2 && scored.length > 6 && (!mustItem || mustItem.id !== topOrDress)) continue;
    }
    usedSignatures.add(coreSig);
    picked.push(cand);
    if (picked.length >= limit) break;
  }

  return picked;
}

export function planCapsulePacking(wardrobe, options = {}) {
  const days = Math.max(2, Math.min(10, Number(options.days) || 5));
  const tempMin = options.tempMin !== undefined ? Number(options.tempMin) : 12;
  const tempMax = options.tempMax !== undefined ? Number(options.tempMax) : 22;
  const occasion = options.occasion || '差旅出行';
  const avgTemp = Math.round((tempMin + tempMax) / 2);

  // Score versatility of each item
  const versatility = (item) => {
    let s = isNeutralItem(item) ? 28 : (isEarthyOrDenim(item) ? 22 : 12);
    const ideal = idealWarmthForTemp(avgTemp);
    if (item.category === '外套') {
      s += tempMin <= 18 ? 16 : -20;
      if (tempMin <= 8 && (item.warmth || 3) >= 4) s += 15;
    }
    if (item.category === '上装' || item.category === '下装') {
      const targetW = avgTemp <= 12 ? 3.5 : (avgTemp >= 25 ? 1.5 : 2.5);
      s -= Math.abs((item.warmth || 2) - targetW) * 4;
    }
    if ((item.occasions || []).includes(occasion)) s += 8;
    if (ideal.forbidOuter && item.category === '外套') s -= 30;
    return s;
  };

  const pickByCat = (cat, n) => wardrobe
    .filter(i => i.category === cat)
    .sort((a, b) => versatility(b) - versatility(a))
    .slice(0, n);

  const capsule = [
    ...pickByCat('外套', tempMin <= 19 ? (days >= 7 ? 2 : 1) : 0),
    ...pickByCat('上装', Math.min(3, Math.max(2, Math.ceil(days * 0.5)))),
    ...pickByCat('下装', Math.min(2, Math.max(2, Math.ceil(days * 0.35)))),
    ...pickByCat('连衣裙', occasion === '约会聚餐' || tempMax >= 24 ? 1 : 0),
    ...pickByCat('鞋履', days >= 7 ? 2 : 1),
    ...pickByCat('包袋', 1),
  ];

  // Fallback if wardrobe is tiny
  const finalCapsule = capsule.length >= 3 ? capsule : wardrobe.slice(0, Math.min(8, wardrobe.length));

  // Generate day-by-day unique outfits strictly inside finalCapsule
  const dailyPlan = [];
  const usedCores = new Set();
  const dailyPool = generateSmartOutfits(finalCapsule, {
    temperature: avgTemp,
    occasion,
    limit: 20,
  });

  // Also mix warmer & cooler days around tempMin/tempMax
  const coolPool = generateSmartOutfits(finalCapsule, {
    temperature: tempMin,
    occasion,
    limit: 12,
  });

  const combinedPool = [];
  for (let i = 0; i < Math.max(dailyPool.length, coolPool.length); i++) {
    if (dailyPool[i]) combinedPool.push({ ...dailyPool[i], dayTemp: avgTemp });
    if (coolPool[i]) combinedPool.push({ ...coolPool[i], dayTemp: tempMin });
  }

  for (let d = 1; d <= days; d++) {
    let chosen = null;
    for (const cand of combinedPool) {
      const sig = cand.itemIds.slice().sort().join('|');
      if (!usedCores.has(sig)) {
        // Avoid repeating exact same top two days in a row when possible
        const prevTop = dailyPlan[dailyPlan.length - 1]?.items?.find(x => x.category === '上装')?.id;
        const currTop = cand.items.find(x => x.category === '上装')?.id;
        if (prevTop && currTop && prevTop === currTop && combinedPool.length > days) continue;
        usedCores.add(sig);
        chosen = cand;
        break;
      }
    }
    if (!chosen && combinedPool.length > 0) {
      chosen = combinedPool[(d - 1) % combinedPool.length];
    }
    if (chosen) {
      dailyPlan.push({
        day: d,
        outfitName: chosen.name,
        items: chosen.items,
        itemIds: chosen.itemIds,
        score: chosen.score.total,
        tip: chosen.score.rulesHit[0] || chosen.score.feedback,
      });
    }
  }

  const luggageSavedPct = wardrobe.length > 0
    ? Math.max(15, Math.round((1 - finalCapsule.length / Math.max(finalCapsule.length + 1, days * 3)) * 100))
    : 50;

  return {
    days,
    tempRange: [tempMin, tempMax],
    occasion,
    capsuleItems: finalCapsule,
    dailyPlan,
    stats: {
      itemCount: finalCapsule.length,
      combinationsPossible: combinedPool.length,
      luggageSavedPct,
    },
  };
}

export function auditWardrobe(wardrobe, outfits) {
  const counts = {};
  const seasonCounts = { '春': 0, '夏': 0, '秋': 0, '冬': 0 };
  const familyCounts = {};
  const linkedCounts = {};
  for (const item of wardrobe) {
    counts[item.category] = (counts[item.category] || 0) + 1;
    for (const s of (item.seasons || [])) {
      if (seasonCounts[s] !== undefined) seasonCounts[s]++;
    }
    const fam = item.color?.family || '中性色';
    familyCounts[fam] = (familyCounts[fam] || 0) + 1;
    linkedCounts[item.id] = 0;
  }

  for (const o of (outfits || [])) {
    for (const id of (o.itemIds || [])) {
      if (linkedCounts[id] !== undefined) linkedCounts[id]++;
    }
  }

  const mvpItems = [...wardrobe]
    .map(i => ({ ...i, linkedCount: linkedCounts[i.id] || 0, impact: (i.wearCount || 0) + (linkedCounts[i.id] || 0) * 3 }))
    .sort((a, b) => b.impact - a.impact)
    .slice(0, 3);

  const underwornItems = wardrobe
    .filter(i => (i.wearCount || 0) === 0 || (linkedCounts[i.id] || 0) === 0)
    .map(i => ({ ...i, linkedCount: linkedCounts[i.id] || 0 }));

  // Color DNA percentages
  const totalItems = Math.max(1, wardrobe.length);
  const colorDna = Object.entries(familyCounts)
    .map(([family, count]) => ({
      family,
      count,
      pct: Math.round((count / totalItems) * 100),
      sampleHex: wardrobe.find(w => (w.color?.family || '中性色') === family)?.color?.hex || '#888888',
    }))
    .sort((a, b) => b.count - a.count);

  // High-leverage Wardrobe Gap Prediction
  const candidateGaps = [
    { name: '米白精纺修身衬衫', category: '上装', subCategory: '衬衫', seasons: ['春', '夏', '秋'], color: { name: '象牙白', hex: '#F3EFE7', family: '中性色', tone: 'neutral' }, warmth: 2, silhouette: 'regular', style: '极简通勤', temp: 20 },
    { name: '深藏青双排扣羊毛大衣', category: '外套', subCategory: '羊毛大衣', seasons: ['秋', '冬'], color: { name: '藏青', hex: '#263652', family: '蓝丹宁', tone: 'cool' }, warmth: 5, silhouette: 'oversized', style: '极简通勤', temp: 6 },
    { name: '炭黑高腰直筒西裤', category: '下装', subCategory: '西裤', seasons: ['春', '秋', '冬'], color: { name: '炭黑', hex: '#28292D', family: '中性色', tone: 'neutral' }, warmth: 3, silhouette: 'regular', style: '极简通勤', temp: 16 },
    { name: '卡其斜纹直筒休闲裤', category: '下装', subCategory: '西裤', seasons: ['春', '秋'], color: { name: '浅卡其', hex: '#C7B49B', family: '大地色', tone: 'warm' }, warmth: 2, silhouette: 'regular', style: '法式松弛', temp: 20 },
    { name: '浅杏真丝半高领打底', category: '上装', subCategory: '针织衫', seasons: ['春', '秋', '冬'], color: { name: '燕麦米', hex: '#DDD2BF', family: '大地色', tone: 'warm' }, warmth: 3, silhouette: 'slim', style: '法式松弛', temp: 14 },
    { name: '黑色切尔西短靴', category: '鞋履', subCategory: '短靴', seasons: ['秋', '冬'], color: { name: '炭黑', hex: '#28292D', family: '中性色', tone: 'neutral' }, warmth: 4, silhouette: 'regular', style: '极简通勤', temp: 8 },
    { name: '焦糖小牛皮腰带与丝巾组', category: '配饰', subCategory: '围巾', seasons: ['秋', '冬'], color: { name: '焦糖驼', hex: '#A3663B', family: '大地色', tone: 'warm' }, warmth: 3, silhouette: 'regular', style: '法式松弛', temp: 10 },
  ];

  const gaps = [];
  for (const cand of candidateGaps) {
    const alreadySimilar = wardrobe.some(w =>
      w.category === cand.category &&
      (w.subCategory === cand.subCategory || w.color?.family === cand.color.family) &&
      Math.abs(hexToHslSafe(w.color?.hex).l - hexToHslSafe(cand.color.hex).l) < 0.22
    );
    if (alreadySimilar) continue;

    const fakeItem = { ...cand, id: '__gap_probe__', occasions: ['日常通勤', '商务会议'] };
    const unlocked = generateSmartOutfits([...wardrobe, fakeItem], {
      temperature: cand.temp,
      mustIncludeItemId: fakeItem.id,
      limit: 6,
    }).filter(o => o.score.total >= 78);

    if (unlocked.length >= 1) {
      gaps.push({
        ...cand,
        unlockCount: unlocked.length,
        reason: `补入此${cand.color.family}单品可立即与现有衣橱解锁 +${unlocked.length} 套高分搭配`,
      });
    }
  }
  gaps.sort((a, b) => b.unlockCount - a.unlockCount);

  // Health Score calculation
  const coveredCats = ['外套', '上装', '下装', '鞋履'].filter(c => (counts[c] || 0) >= 1).length;
  const coveredSeasons = Object.values(seasonCounts).filter(c => c >= 3).length;
  const neutralRatio = ((familyCounts['中性色'] || 0) + (familyCounts['大地色'] || 0)) / totalItems;
  const linkedRatio = wardrobe.filter(w => (linkedCounts[w.id] || 0) > 0).length / totalItems;
  const healthScore = clampScore(
    coveredCats * 11 +
    coveredSeasons * 6 +
    (neutralRatio >= 0.45 && neutralRatio <= 0.85 ? 20 : 12) +
    linkedRatio * 20 -
    Math.min(12, underwornItems.length * 4),
    45,
    98
  );

  return {
    healthScore,
    totalItems: wardrobe.length,
    totalOutfits: (outfits || []).length,
    categoryCounts: counts,
    seasonCounts,
    colorDna,
    mvpItems,
    underwornItems,
    gaps: gaps.slice(0, 3),
  };
}

export function simulatePurchase(wardrobe, candidate) {
  const probe = {
    id: '__purchase_probe__',
    name: candidate.name || `${candidate.color?.name || ''}${candidate.subCategory || candidate.category}`,
    category: candidate.category || '上装',
    subCategory: candidate.subCategory || candidate.category || '单品',
    seasons: candidate.seasons?.length ? candidate.seasons : ['春', '秋'],
    color: candidate.color || { name: '浅卡其', hex: '#C7B49B', family: '大地色', tone: 'warm' },
    warmth: Number(candidate.warmth) || 3,
    silhouette: candidate.silhouette || 'regular',
    style: candidate.style || '极简通勤',
    occasions: ['日常通勤', '周末漫步'],
    wearCount: 0,
  };

  // Detect closest existing item in wardrobe (redundancy check)
  let closest = null;
  let maxSim = 0;
  const pHsl = hexToHslSafe(probe.color.hex);
  for (const w of wardrobe) {
    if (w.category !== probe.category) continue;
    let sim = 40;
    if (w.subCategory === probe.subCategory) sim += 25;
    if (w.color?.family === probe.color.family) sim += 18;
    const wHsl = hexToHslSafe(w.color?.hex);
    if (hueDiff(pHsl.h, wHsl.h) < 30 && Math.abs(pHsl.l - wHsl.l) < 0.20) sim += 15;
    if (sim > maxSim) {
      maxSim = sim;
      closest = w;
    }
  }

  const redundancyRisk = maxSim >= 82 ? '高' : (maxSim >= 65 ? '中' : '低');

  const testTemp = probe.warmth >= 4 ? 8 : (probe.warmth <= 1 ? 26 : 18);
  const unlocked = generateSmartOutfits([...wardrobe, probe], {
    temperature: testTemp,
    mustIncludeItemId: probe.id,
    limit: 4,
  }).filter(o => o.score.total >= 74);

  let verdict = '建议入手 · 高适配度';
  if (redundancyRisk === '高' && unlocked.length <= 2) {
    verdict = '谨慎考虑 · 易与现有单品重复';
  } else if (redundancyRisk === '高') {
    verdict = '可平替升级 · 存在相似款';
  } else if (unlocked.length >= 3) {
    verdict = '强烈建议入手 · 衣橱杠杆单品';
  } else if (unlocked.length === 0) {
    verdict = '谨慎考虑 · 现有衣橱较难搭';
  }

  const summary = redundancyRisk === '高'
    ? `与现有「${closest.name}」相似度较高（${maxSim}%），${unlocked.length ? `虽然可搭配出 ${unlocked.length} 套造型，但功能有重叠。` : '建议优先复用现有单品。'}`
    : `衣橱内暂无同类替代款，可立即与现有单品组出 ${unlocked.length} 套高分造型，性价比与复用率突出。`;

  return {
    probe,
    verdict,
    redundancyRisk,
    similarityScore: maxSim,
    similarItem: closest,
    unlockedOutfits: unlocked,
    unlockCount: unlocked.length,
    summary,
  };
}

export const DEFAULT_AI_CONFIG = {
  enabled: false,
  provider: 'gemini',
  model: 'gemini-3.8-flash',
  baseUrl: '',
  apiKey: '',
};

export const GEMINI_MODEL_PRESETS = [
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash（推荐 · 免费可用 · 高精度识图）' },
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite（轻量极速 · 免费可用）' },
  { id: 'gemini-4-neon', label: 'gemini-4-neon（Gemini 4 快速旗舰 · 付费层）' },
  { id: 'gemini-4-carbon', label: 'gemini-4-carbon（Gemini 4 深度推理 · 付费层）' },
];

export const LEGACY_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
]);

function normalizeGeminiRoot(baseUrl = '') {
  let cleanBase = (baseUrl || '').trim();
  if (!cleanBase) return 'https://generativelanguage.googleapis.com/v1beta';
  cleanBase = cleanBase
    .replace(/\/+$/, '')
    .replace(/\/(v1beta|v1)\/models(\/.*)?$/i, '/$1')
    .replace(/\/models(\/.*)?$/i, '')
    .replace(/\/+$/, '');
  return /\/v1(beta)?$/i.test(cleanBase) ? cleanBase : `${cleanBase}/v1beta`;
}

function buildStylistGeminiUrl(model, baseUrl = '') {
  const root = normalizeGeminiRoot(baseUrl);
  const cleanModel = String(model || 'gemini-3.8-flash').trim().replace(/^models\//i, '');
  return `${root}/models/${encodeURIComponent(cleanModel)}:generateContent`;
}

function extractStylistGeminiText(json) {
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const answer = parts.filter(p => !p?.thought && typeof p?.text === 'string').map(p => p.text).join('\n').trim();
  return answer || parts.map(p => p?.text || '').join('\n').trim();
}

function parseAiHttpError(status, bodyText, provider) {
  let rawMsg = '';
  try {
    const parsed = JSON.parse(bodyText);
    rawMsg = parsed?.error?.message || parsed?.message || '';
  } catch {
    // ignore non-json
  }
  const detail = rawMsg ? `（${rawMsg.slice(0, 160)}）` : '';
  if (status === 400 && /API key|API_KEY/i.test(rawMsg)) return `Gemini API Key 无效，请确认完整复制${detail} (400)`;
  if (status === 401) return `API Key 无效或未授权${detail} (401)`;
  if (status === 403) return `API Key 无权访问或所在地区/项目未启用 Gemini API${detail} (403)`;
  if (status === 404) return `模型或接口路径不存在，建议切换为 gemini-3.8-flash 并留空反代地址${detail} (404)`;
  if (status === 429) return `API 配额或速率已达上限，请稍后再试${detail} (429)`;
  if (rawMsg) return `${rawMsg.slice(0, 160)} (${status})`;
  return `${provider === 'gemini' ? 'Gemini' : 'AI'} 接口返回错误 (${status})`;
}

export async function listGeminiModels(apiConfig) {
  const apiKey = (apiConfig?.apiKey || '').trim();
  if (!apiKey) return [];
  const root = normalizeGeminiRoot(apiConfig?.baseUrl);
  try {
    const res = await fetch(`${root}/models?pageSize=50`, {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const rows = Array.isArray(json?.models) ? json.models : [];
    return rows
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//i, ''))
      .filter(id => id && /^gemini-/i.test(id) && !/(embedding|tts|live|image|audio|robotics|transcribe)/i.test(id));
  } catch {
    return [];
  }
}

export async function testAiConnection(apiConfig) {
  const provider = apiConfig?.provider || 'gemini';
  const apiKey = (apiConfig?.apiKey || '').trim();
  const model = (apiConfig?.model || (provider === 'gemini' ? 'gemini-3.8-flash' : 'gpt-4o-mini')).trim().replace(/^models\//i, '');
  if (!apiKey) {
    throw new Error('请先填写 API Key');
  }
  const startedAt = Date.now();
  if (provider === 'gemini') {
    const url = buildStylistGeminiUrl(model, apiConfig?.baseUrl);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: '请只回复 OK' }] }],
        generationConfig: { maxOutputTokens: 128 },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let msg = parseAiHttpError(res.status, errText, 'gemini');
      if (res.status === 404) {
        const available = await listGeminiModels(apiConfig);
        if (available.length > 0) {
          msg += `。检测到你的 Key 可用模型：${available.slice(0, 5).join('、')}`;
        }
      }
      throw new Error(msg);
    }
    const json = await res.json();
    const reply = extractStylistGeminiText(json);
    return {
      ok: true,
      provider: 'gemini',
      model,
      latencyMs: Date.now() - startedAt,
      reply: reply || 'OK',
    };
  }

  const baseUrl = (apiConfig?.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: 32,
      temperature: 0,
      messages: [{ role: 'user', content: '请只回复 OK' }],
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(parseAiHttpError(res.status, errText, 'openai'));
  }
  const json = await res.json();
  const reply = json?.choices?.[0]?.message?.content?.trim() || 'OK';
  return {
    ok: true,
    provider: 'openai',
    model,
    latencyMs: Date.now() - startedAt,
    reply,
  };
}

export async function askStylist(query, wardrobe, outfits, apiConfig = null) {
  const q = (query || '').trim();
  const tempMatch = q.match(/(-?\d+)\s*[度°℃]/);
  const daysMatch = q.match(/(\d+)\s*天/);

  let occasion = '日常通勤';
  if (/会议|面试|见客户|商务|正式/.test(q)) occasion = '商务会议';
  else if (/约会|聚餐|晚餐|逛街|派对|婚礼/.test(q)) occasion = '约会聚餐';
  else if (/周末|散步|咖啡|看展|郊游|公园/.test(q)) occasion = '周末漫步';
  else if (/旅行|出差|旅游|出行|度假/.test(q)) occasion = '差旅出行';

  let weather = '晴朗';
  if (/雨|雪|湿冷/.test(q)) weather = '雨雪';
  else if (/风|大风|降温/.test(q)) weather = '大风';

  // Find mentioned item in wardrobe by name or subCategory/color
  const mentionedItem = wardrobe.find(item =>
    q.includes(item.name) ||
    (item.subCategory && q.includes(item.subCategory) && (!item.color?.name || q.includes(item.color.name.slice(0, 1)))) ||
    (item.color?.name && q.includes(item.color.name) && q.includes(item.category))
  ) || wardrobe.find(item => item.subCategory && q.includes(item.subCategory));

  let replyText = '';
  let recommendedOutfits = [];
  let packingResult = null;
  let auditResult = null;
  let aiPowered = false;
  let aiModel = '';
  let aiError = '';

  if (/(旅行|出差|打包|行李|胶囊|\d+天)/.test(q)) {
    const days = daysMatch ? Number(daysMatch[1]) : 5;
    const tMin = tempMatch ? Number(tempMatch[1]) - 3 : 12;
    const tMax = tempMatch ? Number(tempMatch[1]) + 5 : 22;
    packingResult = planCapsulePacking(wardrobe, { days, tempMin: tMin, tempMax: tMax, occasion: '差旅出行' });
    replyText = `已为您规划 **${days} 天${occasion}** 极简胶囊行李方案（温区 ${tMin}°C ~ ${tMax}°C）：精选 **${packingResult.stats.itemCount} 件核心单品** 即可拆解 ${days} 天不重样穿搭，为您精简约 ${packingResult.stats.luggageSavedPct}% 行李空间。`;
  } else if (/(体检|缺什么|买什么|补货|闲置|压箱底)/.test(q)) {
    auditResult = auditWardrobe(wardrobe, outfits);
    const gapText = auditResult.gaps.map(g => `「${g.name}」(+${g.unlockCount}套)`).join('、');
    const idleText = auditResult.underwornItems.map(i => `「${i.name}」`).join('、');
    replyText = `当前衣橱健康度 **${auditResult.healthScore} 分**。` +
      (idleText ? `发现 ${auditResult.underwornItems.length} 件待唤醒单品：${idleText}；` : '目前单品全员利用率优秀；') +
      (gapText ? `最值得优先补货的高杠杆缺口是：${gapText}。` : '四季品类结构非常均衡。');
    if (auditResult.underwornItems.length > 0) {
      recommendedOutfits = generateSmartOutfits(wardrobe, {
        mustIncludeItemId: auditResult.underwornItems[0].id,
        temperature: 18,
        limit: 2,
      });
    }
  } else {
    const temp = tempMatch ? Number(tempMatch[1]) : (/冬|冷|寒/.test(q) ? 6 : (/夏|热|暑/.test(q) ? 28 : 16));
    const rescueMode = /(拯救|闲置|没穿|压箱底)/.test(q);
    recommendedOutfits = generateSmartOutfits(wardrobe, {
      temperature: temp,
      weather,
      occasion,
      mustIncludeItemId: mentionedItem ? mentionedItem.id : '',
      prioritizeUnderworn: rescueMode,
      limit: 3,
    });
    if (recommendedOutfits.length > 0) {
      replyText = `结合 **${temp}°C · ${weather} · ${occasion}**${mentionedItem ? `（锁定「${mentionedItem.name}」）` : ''}，从您的衣橱中精选出 ${recommendedOutfits.length} 套高分方案，均已校验色彩协调与温控舒适度：`;
    } else {
      replyText = '当前条件下暂无完整组合，您可以试试在单品库补充基础上下装，或在工作台自由混搭。';
    }
  }

  // Optional external LLM enrichment grounded on real wardrobe items (defaults to Google Gemini)
  if (apiConfig && apiConfig.enabled && apiConfig.apiKey) {
    const provider = apiConfig.provider || 'gemini';
    const model = (apiConfig.model || (provider === 'gemini' ? 'gemini-3.8-flash' : 'gpt-4o-mini')).trim().replace(/^models\//i, '');
    try {
      const wardrobeSummary = wardrobe.length > 0
        ? wardrobe.slice(0, 60).map(w => `${w.name}(${w.category}/${w.subCategory || ''}/${w.color?.name || ''}/保暖${w.warmth}/风格${w.style || ''})`).join('；')
        : '（衣橱当前为空，请鼓励用户先上传衣物，同时先给出通用穿搭原则建议）';
      const recSummary = recommendedOutfits.length > 0
        ? `\n本地引擎候选方案：${recommendedOutfits.map((o, i) => `方案${i + 1}「${o.name}」(${o.score.total}分)：${o.items.map(x => x.name).join(' + ')}`).join('；')}`
        : '';
      const sysPrompt = `你是极简品味出色的私人衣橱造型师“素衣顾问”。请严格基于用户真实衣橱给出简洁、有穿搭依据（色彩呼应/温控层次/廓形比例）的中文建议，控制在 180 字以内，不要虚构衣橱里没有的单品（除非明确标注为“建议添置”）。`;
      const userContext = `用户衣橱：${wardrobeSummary}${recSummary}\n本地引擎参考结论：${replyText}\n用户提问：${q}`;

      if (provider === 'gemini') {
        const url = buildStylistGeminiUrl(model, apiConfig.baseUrl);
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiConfig.apiKey.trim(),
          },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: sysPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userContext }] }],
            generationConfig: { maxOutputTokens: 1024 },
          }),
        });
        if (res.ok) {
          const j = await res.json();
          const txt = extractStylistGeminiText(j);
          if (txt) {
            replyText = txt;
            aiPowered = true;
            aiModel = model;
          }
        } else {
          const errText = await res.text().catch(() => '');
          aiError = parseAiHttpError(res.status, errText, 'gemini');
        }
      } else {
        const baseUrl = (apiConfig.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiConfig.apiKey.trim()}` },
          body: JSON.stringify({
            model,
            temperature: 0.6,
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userContext }],
          }),
        });
        if (res.ok) {
          const j = await res.json();
          const txt = j?.choices?.[0]?.message?.content?.trim();
          if (txt) {
            replyText = txt;
            aiPowered = true;
            aiModel = model;
          }
        } else {
          const errText = await res.text().catch(() => '');
          aiError = parseAiHttpError(res.status, errText, 'openai');
        }
      }
    } catch (err) {
      aiError = err?.message ? `网络异常：${err.message}` : '无法连接模型接口，已使用本地引擎回答';
    }
  }

  return {
    replyText,
    recommendedOutfits,
    packingResult,
    auditResult,
    aiPowered,
    aiModel,
    aiError,
  };
}

const GEMINI_IMAGE_MODEL_FALLBACKS = [
  'gemini-2.5-flash-image',
  'gemini-2.5-flash-image-preview',
  'gemini-2.0-flash-exp-image-generation',
  'gemini-3-pro-image-preview',
];

let cachedImageModelsKey = '';
let cachedImageModelsList = [];

export async function listGeminiImageModels(apiConfig) {
  const apiKey = (apiConfig?.apiKey || '').trim();
  if (!apiKey) return [];
  const cacheKey = `${apiKey.slice(0, 12)}|${apiConfig?.baseUrl || ''}`;
  if (cachedImageModelsKey === cacheKey && cachedImageModelsList.length > 0) {
    return cachedImageModelsList;
  }
  const root = normalizeGeminiRoot(apiConfig?.baseUrl);
  try {
    const res = await fetch(`${root}/models?pageSize=100`, {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const rows = Array.isArray(json?.models) ? json.models : [];
    const found = rows
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//i, ''))
      .filter(id => /image/i.test(id) && !/imagen/i.test(id));
    cachedImageModelsKey = cacheKey;
    cachedImageModelsList = found;
    return found;
  } catch {
    return [];
  }
}

function downscaleDataUrlForPrompt(dataUrl, maxDim = 640) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      if (scale >= 0.98) {
        resolve(dataUrl);
        return;
      }
      const c = document.createElement('canvas');
      c.width = Math.max(48, Math.round(w * scale));
      c.height = Math.max(48, Math.round(h * scale));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function extractGeminiGeneratedImage(json) {
  const candidates = Array.isArray(json?.candidates) ? json.candidates : [];
  for (const cand of candidates) {
    const parts = cand?.content?.parts || [];
    for (const p of parts) {
      const inline = p?.inlineData || p?.inline_data;
      if (inline && inline.data) {
        const mime = inline.mimeType || inline.mime_type || 'image/png';
        return `data:${mime};base64,${inline.data}`;
      }
    }
  }
  return '';
}

export const LOOK_STYLE_PRESETS = [
  {
    id: 'minimal_urban',
    label: '极简都市男装',
    prompt: 'Minimalist contemporary urban menswear editorial lookbook aesthetic, understated COS / Theory / Margaret Howell styling, crisp fabric texture and refined silhouette.',
  },
  {
    id: 'korean_relaxed',
    label: '韩系松弛街拍',
    prompt: 'Modern Seoul clean-fit relaxed menswear street-style aesthetic, effortless layering, natural drape, soft editorial daylight.',
  },
  {
    id: 'old_money',
    label: '老钱静奢画报',
    prompt: 'Quiet luxury old-money menswear lookbook aesthetic, Loro Piana / Brunello Cucinelli refined tailoring and rich natural textile texture.',
  },
  {
    id: 'cityboy',
    label: '日系 Cityboy',
    prompt: 'Tokyo Popeye / Beams inspired Cityboy menswear lookbook aesthetic, relaxed balanced proportions, casual refined urban vibe.',
  },
  {
    id: 'smart_business',
    label: '都市商务质感',
    prompt: 'Sharp modern executive smart-casual menswear editorial, crisp structured silhouette, confident understated metropolitan polish.',
  },
];

export const LOOK_SCENE_PRESETS = [
  {
    id: 'studio_grey',
    label: '极简浅灰棚拍',
    prompt: 'Clean minimalist soft light-grey architectural studio wall and subtle matte concrete floor, soft diffused natural daylight.',
  },
  {
    id: 'urban_street',
    label: '城市建筑街拍',
    prompt: 'Minimalist modern urban street background with clean architectural concrete and stone facade, soft overcast daylight, shallow depth of field.',
  },
  {
    id: 'warm_interior',
    label: '自然光室内',
    prompt: 'Minimalist warm sunlit contemporary interior with off-white plaster wall, pale oak floor, and soft natural window light.',
  },
  {
    id: 'mirror_ootd',
    label: '极简试衣镜',
    prompt: 'Clean full-length minimalist boutique dressing mirror OOTD composition, uncluttered neutral interior, crisp natural lighting.',
  },
];

export const LOOK_FRAMING_PRESETS = [
  {
    id: 'full_no_face',
    label: '全身无脸',
    prompt: 'Full-body standing portrait cropped cleanly below the chin/neck so focus stays entirely on garment drape, proportions, and footwear, full outfit from collar to shoes visible.',
  },
  {
    id: 'full_editorial',
    label: '全身杂志画报',
    prompt: 'Full-body standing fashion editorial portrait of a modern Asian male model in a relaxed natural pose, full outfit from head/shoulders to shoes cleanly visible.',
  },
  {
    id: 'three_quarter',
    label: '七分身质感',
    prompt: 'Three-quarter length menswear lookbook framing from collar to mid-calf, highlighting layering, fabric grain, drape, and waist proportions.',
  },
];

export const DEFAULT_LOOK_OPTIONS = {
  stylePreset: 'minimal_urban',
  scenePreset: 'studio_grey',
  framingPreset: 'full_no_face',
  customPrompt: '',
};

export function buildLookGenerationPrompt(outfit, items, lookOptions = {}) {
  const opts = { ...DEFAULT_LOOK_OPTIONS, ...(lookOptions || {}) };
  const styleObj = LOOK_STYLE_PRESETS.find(p => p.id === opts.stylePreset) || LOOK_STYLE_PRESETS[0];
  const sceneObj = LOOK_SCENE_PRESETS.find(p => p.id === opts.scenePreset) || LOOK_SCENE_PRESETS[0];
  const framingObj = LOOK_FRAMING_PRESETS.find(p => p.id === opts.framingPreset) || LOOK_FRAMING_PRESETS[0];
  const extra = String(opts.customPrompt || '').trim();

  const list = (items || []).filter(Boolean);
  const itemDescriptions = list.map((it, idx) => {
    const color = it.color?.name ? `${it.color.name}` : '';
    const fabric = it.fabric ? `，${it.fabric}` : '';
    const sil = it.silhouette === 'oversized' ? '宽松版型' : (it.silhouette === 'slim' ? '修身版型' : '合身直筒版型');
    return `${idx + 1}. [${it.category}] ${it.name}（${color}${fabric}，${sil}）`;
  }).join('\n');

  return [
    `High-resolution commercial menswear editorial lookbook photograph (vertical 3:4 framing).`,
    `Framing: ${framingObj.prompt}`,
    `A slender modern Asian male model wearing this exact complete outfit together (faithfully matching the colors, fabrics, cuts, and details of all attached garment reference images):`,
    itemDescriptions,
    `Style & mood: ${styleObj.prompt} Outfit context: ${outfit?.style || '极简通勤'}, ${outfit?.occasion || '日常通勤'}.`,
    `Setting & lighting: ${sceneObj.prompt}`,
    extra ? `Additional styling direction: ${extra}` : '',
    `Strict quality rules: realistic fabric folds and stitching, natural lighting, no text, no watermarks, no overlaid logos.`,
  ].filter(Boolean).join('\n');
}

export function buildCopyableLookPrompt(outfit, items, lookOptions = {}) {
  const opts = { ...DEFAULT_LOOK_OPTIONS, ...(lookOptions || {}) };
  const styleLabel = LOOK_STYLE_PRESETS.find(p => p.id === opts.stylePreset)?.label || '极简都市男装';
  const sceneLabel = LOOK_SCENE_PRESETS.find(p => p.id === opts.scenePreset)?.label || '极简浅灰棚拍';
  const framingLabel = LOOK_FRAMING_PRESETS.find(p => p.id === opts.framingPreset)?.label || '全身无脸';
  const list = (items || []).filter(Boolean);
  const itemsText = list.map((it, i) => `${i + 1}. ${it.name}（${it.category}，${it.color?.name || ''}${it.fabric ? `，${it.fabric}` : ''}）`).join('\n');
  const extra = String(opts.customPrompt || '').trim();
  return [
    `请根据以下单品生成一张高清竖版（3:4）穿搭 Lookbook 效果图：`,
    `风格：${styleLabel}｜场景：${sceneLabel}｜构图：${framingLabel}`,
    `搭配单品：`,
    itemsText,
    extra ? `额外要求：${extra}` : '',
    `要求：真实还原每件衣服的颜色、版型与面料质感，自然柔和光线，画面干净无文字无水印。`,
  ].filter(Boolean).join('\n');
}

export const DEFAULT_IMAGE_API_CONFIG = {
  provider: 'hunyuan_v35', // 'hunyuan_v35' | 'gemini' | 'openai_image'
  apiKey: '',
  model: 'hy-image-v3.5-preview',
  baseUrl: 'https://atelier-look-proxy.vctchen.workers.dev',
  resolution: '2k', // '1.5k' | '2k' | '4k'
};

export const IMAGE_RESOLUTION_PRESETS = [
  { id: '1k', label: '1K 极速（896×1152 · 最快 · 约 ¥0.15/张）', size: '896x1152' },
  { id: '1.5k', label: '1.5K 均衡（1200×1600 · 较快 · 约 ¥0.15/张）', size: '1200x1600' },
  { id: '2k', label: '2K 高清（1536×2048 · 推荐 · 约 ¥0.15/张）', size: '1536x2048' },
  { id: '4k', label: '4K 超清（3072×4096 · 约 ¥0.20/张）', size: '3072x4096' },
];

export const HUNYUAN_V35_ENDPOINT = 'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image/v35-generation';
export const HUNYUAN_V3_ENDPOINT = 'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image/v3-generation';

export function normalizeHunyuanImageUrl(baseUrl = '', model = 'hy-image-v3.5-preview') {
  const isV3 = /^hy-image-v3$/i.test(String(model || '').trim());
  const suffix = isV3 ? '/v1/wand/hunyuan-image/v3-generation' : '/v1/wand/hunyuan-image/v35-generation';
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return isV3 ? HUNYUAN_V3_ENDPOINT : HUNYUAN_V35_ENDPOINT;
  if (/\/v35?-generation$/i.test(clean)) return clean;
  if (/\/v1$/i.test(clean)) return `${clean}${suffix.slice(3)}`;
  return `${clean}${suffix}`;
}

export function buildHunyuanLookPrompt(outfit, items, lookOptions = {}) {
  const opts = { ...DEFAULT_LOOK_OPTIONS, ...(lookOptions || {}) };
  const styleObj = LOOK_STYLE_PRESETS.find(p => p.id === opts.stylePreset) || LOOK_STYLE_PRESETS[0];
  const sceneObj = LOOK_SCENE_PRESETS.find(p => p.id === opts.scenePreset) || LOOK_SCENE_PRESETS[0];
  const framingObj = LOOK_FRAMING_PRESETS.find(p => p.id === opts.framingPreset) || LOOK_FRAMING_PRESETS[0];
  const extra = String(opts.customPrompt || '').trim();

  const list = (items || []).filter(Boolean);
  const itemsDesc = list.map((it, i) => {
    const color = it.color?.name ? `${it.color.name}` : '';
    const fabric = it.fabric ? `、${it.fabric}` : '';
    const sil = it.silhouette === 'oversized' ? '宽松版型' : (it.silhouette === 'slim' ? '修身版型' : '合身直筒');
    return `图${i + 1} [${it.category}] ${it.name}（${color}${fabric}，${sil}）`;
  }).join('；');

  return [
    `请将附带的多张真实单品参考图精准穿戴在一位身材匀称的现代亚洲男性模特身上，生成一张商业级男装穿搭 Lookbook 高清竖版（3:4）实拍图。`,
    `必须严格还原每一件参考图中的颜色、面料纹理、领口/版型与鞋型细节：${itemsDesc}。`,
    `风格定位：${styleObj.label}（${styleObj.prompt}），搭配场景语境：${outfit?.style || '极简通勤'} / ${outfit?.occasion || '日常通勤'}。`,
    `构图景别：${framingObj.label}（${framingObj.prompt}）。`,
    `背景与光线：${sceneObj.label}（${sceneObj.prompt}）。`,
    extra ? `额外细节要求：${extra}。` : '',
    `画质要求：自然真实的织物褶皱与光影，高质感摄影，画面干净，无文字、无水印、无额外Logo。`,
  ].filter(Boolean).join('\n');
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('图片转码失败'));
      reader.readAsDataURL(blob);
      return;
    }
    blob.arrayBuffer().then((buf) => {
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const mime = blob.type || 'image/jpeg';
      resolve(`data:${mime};base64,${btoa(bin)}`);
    }).catch(reject);
  });
}

function reencodeDataUrlToHdJpeg(dataUrl, maxDim = 3840, quality = 0.94) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * scale));
      c.height = Math.max(1, Math.round(h * scale));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function downloadGeneratedImageToDataUrl(imageUrl, proxyBaseUrl = '') {
  if (!imageUrl) return '';
  if (imageUrl.startsWith('data:image/')) {
    return await reencodeDataUrlToHdJpeg(imageUrl);
  }
  const cleanProxy = String(proxyBaseUrl || '').trim().replace(/\/+$/, '');
  const tryUrls = [];
  if (cleanProxy) {
    try {
      const origin = new URL(cleanProxy).origin;
      tryUrls.push(`${origin}/proxy-image?url=${encodeURIComponent(imageUrl)}`);
    } catch {
      // ignore invalid proxy URL
    }
  }
  tryUrls.push(imageUrl);

  let lastErr = null;
  for (const targetUrl of tryUrls) {
    try {
      const res = await fetch(targetUrl, { method: 'GET', cache: 'no-store' });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob || blob.size < 64) continue;
      const rawDataUrl = await blobToDataUrl(blob);
      if (rawDataUrl.startsWith('data:image/')) {
        return await reencodeDataUrlToHdJpeg(rawDataUrl);
      }
    } catch (err) {
      lastErr = err;
    }
  }

  // Browser canvas crossOrigin fallback
  if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth || img.width;
            c.height = img.naturalHeight || img.height;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0);
            resolve(c.toDataURL('image/jpeg', 0.94));
          } catch (e) {
            reject(e);
          }
        };
        img.onerror = () => reject(new Error('图片加载失败'));
        img.src = imageUrl;
      });
      if (dataUrl) return dataUrl;
    } catch (err) {
      lastErr = err;
    }
  }

  const e = new Error(
    `图片已生成，但临时地址下载被浏览器跨域（CORS）拦截（链接 12 小时后过期）。请在设置页填入 Cloudflare Worker 转发地址即可永久保存超清图。`
  );
  e.cause = lastErr;
  e.temporaryImageUrl = imageUrl;
  throw e;
}

function isLikelyCorsNetworkError(err) {
  const msg = String(err?.message || '');
  return err?.name === 'TypeError' && /failed to fetch|networkerror|load failed|cors/i.test(msg);
}

async function generateWithHunyuanTokenHub(outfit, items, imgCfg, lookOptions = {}) {
  const apiKey = String(imgCfg?.apiKey || '').trim();
  if (!apiKey) {
    throw new Error('请先在设置页「AI 生图接口」中填入腾讯云 TokenHub API Key');
  }
  const model = String(imgCfg?.model || 'hy-image-v3.5-preview').trim() || 'hy-image-v3.5-preview';
  const isV3 = /^hy-image-v3$/i.test(model);
  const directUrl = normalizeHunyuanImageUrl('', model);
  const proxyUrl = imgCfg?.baseUrl ? normalizeHunyuanImageUrl(imgCfg.baseUrl, model) : '';
  const resPreset = IMAGE_RESOLUTION_PRESETS.find(p => p.id === (imgCfg?.resolution || '2k')) || IMAGE_RESOLUTION_PRESETS[2];
  const prompt = buildHunyuanLookPrompt(outfit, items, lookOptions);

  // Attach up to 6 real garment reference images in parallel (640px cuts upload size ~65% while keeping color/cut faithful)
  const maxRefs = isV3 ? 3 : 6;
  const rawRefs = (items || [])
    .slice(0, maxRefs)
    .map(it => it?.imageDataUrl || '')
    .filter(u => u.startsWith('data:image/'));
  const refUrls = (await Promise.all(rawRefs.map(u => downscaleDataUrlForPrompt(u, 640))))
    .filter(u => u && u.startsWith('data:image/'));

  let body;
  if (isV3) {
    body = {
      model,
      prompt,
      size: '768x1024',
      revise: true,
      ...(refUrls.length ? { images: refUrls } : {}),
    };
  } else {
    const content = [{ type: 'text', text: prompt }];
    for (const ref of refUrls) {
      content.push({ type: 'image_url', image_url: { url: ref } });
    }
    body = {
      model,
      size: resPreset.size,
      resize_max_pixels: 524288,
      messages: [{ role: 'user', content }],
    };
  }

  const reqPayload = JSON.stringify(body);
  const reqHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };

  // Fast lane: POST directly to Tencent TokenHub first (avoids overseas Cloudflare upload detour for multi-photo JSON);
  // automatically fall back to Cloudflare Worker proxy if browser blocks direct POST via CORS/network error.
  let res;
  try {
    res = await fetch(directUrl, { method: 'POST', headers: reqHeaders, body: reqPayload });
  } catch (directErr) {
    if (proxyUrl && proxyUrl !== directUrl) {
      try {
        res = await fetch(proxyUrl, { method: 'POST', headers: reqHeaders, body: reqPayload });
      } catch (proxyErr) {
        if (isLikelyCorsNetworkError(proxyErr)) {
          throw new Error('浏览器跨域拦截（CORS）：直连与反代均受阻，请检查 Cloudflare Worker 地址是否可访问。');
        }
        throw new Error(`连接腾讯云 TokenHub 失败：${proxyErr?.message || '网络异常'}`);
      }
    } else {
      if (isLikelyCorsNetworkError(directErr)) {
        throw new Error(
          '浏览器跨域拦截（CORS）：无法直连腾讯云 TokenHub 接口。请在设置页「生图反代地址」填入轻量 Cloudflare Worker 转发地址。'
        );
      }
      throw new Error(`连接腾讯云 TokenHub 失败：${directErr?.message || '网络异常'}`);
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let errMsg = '';
    try {
      const parsed = JSON.parse(errText);
      errMsg = parsed?.error?.message || parsed?.message || '';
    } catch {
      // ignore
    }
    if (res.status === 401) throw new Error(`腾讯云 TokenHub API Key 无效或未授权${errMsg ? `（${errMsg}）` : ''} (401)`);
    if (res.status === 422) throw new Error(`生图内容未通过安全审核，请微调描述后重试${errMsg ? `（${errMsg}）` : ''} (422)`);
    if (res.status === 429) {
      const e = new Error(`腾讯云 TokenHub 并发超限，请稍后重试${errMsg ? `（${errMsg}）` : ''} (429)`);
      e.isRateLimit = true;
      throw e;
    }
    throw new Error(`混元生图失败 (${res.status})${errMsg ? `：${errMsg.slice(0, 160)}` : ''}`);
  }

  const json = await res.json();
  if (json?.error?.message) {
    throw new Error(`混元生图返回错误：${json.error.message}`);
  }
  const choice = json?.choices?.[0];
  if (choice?.finish_reason === 'error') {
    throw new Error('混元生图触发内容审核或内部错误，请调整提示词后重试');
  }

  const rawImageUrl =
    choice?.delta?.image?.url ||
    json?.data?.[0]?.url ||
    (json?.data?.[0]?.b64_json ? `data:image/png;base64,${json.data[0].b64_json}` : '') ||
    '';

  if (!rawImageUrl) {
    throw new Error('混元生图响应中未包含图片链接，请检查模型参数');
  }

  const dataUrl = await downloadGeneratedImageToDataUrl(rawImageUrl, imgCfg?.baseUrl || DEFAULT_IMAGE_API_CONFIG.baseUrl);
  return {
    ok: true,
    dataUrl,
    model,
    provider: 'hunyuan_v35',
    tokensUsed: json?.tokenhub_usage?.total_tokens || json?.usage?.total_tokens || 0,
  };
}

async function generateWithOpenAiCompatibleImage(outfit, items, imgCfg, lookOptions = {}) {
  const apiKey = String(imgCfg?.apiKey || '').trim();
  const baseUrl = String(imgCfg?.baseUrl || '').trim().replace(/\/+$/, '');
  const model = String(imgCfg?.model || '').trim();
  if (!apiKey || !baseUrl || !model) {
    throw new Error('请先在设置页「AI 生图接口」填写完整的接口地址、模型名称与 API Key');
  }
  const url = /\/images\/generations$/i.test(baseUrl) ? baseUrl : `${baseUrl}/images/generations`;
  const prompt = buildHunyuanLookPrompt(outfit, items, lookOptions);
  const refUrls = [];
  for (const it of (items || []).slice(0, 4)) {
    const rawUrl = it?.imageDataUrl || '';
    if (!rawUrl.startsWith('data:image/')) continue;
    refUrls.push(await downscaleDataUrlForPrompt(rawUrl, 1024));
  }
  const body = {
    model,
    prompt,
    size: '1024x1360',
    response_format: 'b64_json',
    ...(/seedream/i.test(model) && refUrls.length ? { image: refUrls, watermark: false } : {}),
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    if (isLikelyCorsNetworkError(err)) {
      throw new Error('浏览器跨域拦截（CORS）：该生图接口不允许网页直连，请配置轻量反向代理地址。');
    }
    throw new Error(`生图请求失败：${err?.message || '网络异常'}`);
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(parseAiHttpError(res.status, errText, 'openai'));
  }
  const json = await res.json();
  const b64 = json?.data?.[0]?.b64_json;
  const imgUrl = json?.data?.[0]?.url;
  if (b64) {
    const dataUrl = await reencodeDataUrlToHdJpeg(`data:image/png;base64,${b64}`);
    return { ok: true, dataUrl, model, provider: 'openai_image' };
  }
  if (imgUrl) {
    const dataUrl = await downloadGeneratedImageToDataUrl(imgUrl, imgCfg?.baseUrl);
    return { ok: true, dataUrl, model, provider: 'openai_image' };
  }
  throw new Error('生图接口未返回有效图片数据');
}

export function resolveEffectiveImageConfig(apiConfig, imageApiConfig) {
  const img = imageApiConfig || {};
  const provider = img.provider || 'gemini';
  if ((provider === 'hunyuan_v35' || provider === 'openai_image') && String(img.apiKey || '').trim()) {
    return { ...DEFAULT_IMAGE_API_CONFIG, ...img, provider };
  }
  if (provider === 'gemini' && String(img.apiKey || '').trim()) {
    return { ...img, provider: 'gemini', enabled: true };
  }
  if (apiConfig && apiConfig.enabled && String(apiConfig.apiKey || '').trim()) {
    return { ...apiConfig, provider: apiConfig.provider || 'gemini' };
  }
  return null;
}

export async function generateOutfitLookImage(outfit, items, apiConfig, lookOptions = {}, imageApiConfig = null) {
  const list = (items || []).filter(Boolean);
  if (list.length === 0) {
    throw new Error('该搭配暂无关联单品，请先添加至少 1 件单品');
  }

  const effective = resolveEffectiveImageConfig(apiConfig, imageApiConfig);
  if (!effective) {
    throw new Error('请先在设置中配置「AI 生图接口（推荐腾讯混元 Hy-Image-3.5-preview）」或启用 Google Gemini 付费 Key');
  }

  if (effective.provider === 'hunyuan_v35') {
    return await generateWithHunyuanTokenHub(outfit, list, effective, lookOptions);
  }
  if (effective.provider === 'openai_image') {
    return await generateWithOpenAiCompatibleImage(outfit, list, effective, lookOptions);
  }

  // Default: Google Gemini native image generation
  if (!effective.apiKey) {
    throw new Error('请先在设置中配置并启用 Google Gemini API Key，即可一键 AI 生成搭配 Look 效果图');
  }
  const prompt = buildLookGenerationPrompt(outfit, list, lookOptions);
  const apiKey = effective.apiKey.trim();

  // Attach up to 4 real garment photos as visual references
  const parts = [{ text: prompt }];
  for (const it of list.slice(0, 4)) {
    const rawUrl = it.imageDataUrl || '';
    if (!rawUrl.startsWith('data:image/')) continue;
    const compact = await downscaleDataUrlForPrompt(rawUrl, 640);
    const mimeMatch = compact.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    const b64 = compact.split(',')[1] || '';
    if (b64) {
      parts.push({
        inline_data: {
          mime_type: mimeMatch ? mimeMatch[1] : 'image/jpeg',
          data: b64,
        },
      });
    }
  }

  const discovered = await listGeminiImageModels(effective);
  const candidateModels = Array.from(new Set([
    ...(effective.imageModel ? [effective.imageModel.trim().replace(/^models\//i, '')] : []),
    ...discovered,
    ...GEMINI_IMAGE_MODEL_FALLBACKS,
  ])).filter(Boolean);

  let lastErr = '';
  let sawZeroQuota = false;
  let sawRateLimit = false;
  let triedCount = 0;

  for (const model of candidateModels) {
    triedCount++;
    try {
      const url = buildStylistGeminiUrl(model, effective.baseUrl);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['IMAGE', 'TEXT'],
          },
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        if (res.status === 429) {
          if (/limit:\s*0|free_tier/i.test(errText)) {
            sawZeroQuota = true;
          } else {
            sawRateLimit = true;
          }
          lastErr = parseAiHttpError(res.status, errText, 'gemini');
          continue;
        }
        lastErr = parseAiHttpError(res.status, errText, 'gemini');
        if (res.status === 404 || res.status === 400 || res.status === 403) continue;
        throw new Error(lastErr);
      }
      const json = await res.json();
      const dataUrl = extractGeminiGeneratedImage(json);
      if (dataUrl) {
        return { ok: true, dataUrl, model, provider: 'gemini' };
      }
      lastErr = `模型 ${model} 未返回图片数据`;
    } catch (err) {
      lastErr = err?.message || '图像生成请求失败';
    }
  }

  if (sawZeroQuota && !sawRateLimit) {
    const e = new Error(
      `已尝试 ${triedCount} 个 Gemini 图像模型，免费版配额均为 0。建议在设置页「AI 生图接口」切换为「腾讯混元 Hy-Image-3.5-preview」，或点「复制提示词」去外部免费生图。`
    );
    e.isZeroQuota = true;
    throw e;
  }
  if (sawRateLimit) {
    const e = new Error(lastErr || '图像生成请求频率超限（429），请等待 30 秒后重试');
    e.isRateLimit = true;
    throw e;
  }

  throw new Error(lastErr || '当前 API Key 暂未开通图像生成模型，你仍可直接手动上传实拍 Look 图');
}

