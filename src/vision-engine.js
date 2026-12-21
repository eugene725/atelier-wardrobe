// Real client-side Computer Vision garment analysis & background cutout engine
// Works both in browser (<canvas>) and in Node.js unit tests (raw RGBA buffer).

const COLOR_DICTIONARY = [
  { name: '纯白', hex: '#F7F7F5', rgb: [247, 247, 245], family: '中性色', tone: 'neutral' },
  { name: '象牙白', hex: '#F2ECE1', rgb: [242, 236, 225], family: '中性色', tone: 'neutral' },
  { name: '燕麦米', hex: '#DDD2BF', rgb: [221, 210, 191], family: '大地色', tone: 'warm' },
  { name: '浅卡其', hex: '#C7B49B', rgb: [199, 180, 155], family: '大地色', tone: 'warm' },
  { name: '暖沙色', hex: '#B99B7B', rgb: [185, 155, 123], family: '大地色', tone: 'warm' },
  { name: '焦糖驼', hex: '#A3663B', rgb: [163, 102, 59], family: '大地色', tone: 'warm' },
  { name: '栗子棕', hex: '#77482E', rgb: [119, 72, 46], family: '大地色', tone: 'warm' },
  { name: '深咖', hex: '#4B3930', rgb: [75, 57, 48], family: '大地色', tone: 'warm' },
  { name: '浅灰', hex: '#C8CACD', rgb: [200, 202, 205], family: '中性色', tone: 'neutral' },
  { name: '高级灰', hex: '#76797E', rgb: [118, 121, 126], family: '中性色', tone: 'neutral' },
  { name: '炭黑', hex: '#28292D', rgb: [40, 41, 45], family: '中性色', tone: 'neutral' },
  { name: '天空蓝', hex: '#9FC0DC', rgb: [159, 192, 220], family: '莫兰迪', tone: 'cool' },
  { name: '雾霾蓝', hex: '#7A96AE', rgb: [122, 150, 174], family: '莫兰迪', tone: 'cool' },
  { name: '丹宁蓝', hex: '#4C6B91', rgb: [76, 107, 145], family: '蓝丹宁', tone: 'cool' },
  { name: '藏青', hex: '#263652', rgb: [38, 54, 82], family: '蓝丹宁', tone: 'cool' },
  { name: '冰川蓝', hex: '#C6D9EA', rgb: [198, 217, 234], family: '莫兰迪', tone: 'cool' },
  { name: '鼠尾草绿', hex: '#889C87', rgb: [136, 156, 135], family: '莫兰迪', tone: 'cool' },
  { name: '橄榄绿', hex: '#5D6644', rgb: [93, 102, 68], family: '大地色', tone: 'warm' },
  { name: '森林绿', hex: '#2B4C3B', rgb: [43, 76, 59], family: '莫兰迪', tone: 'cool' },
  { name: '樱花粉', hex: '#E4B7BE', rgb: [228, 183, 190], family: '莫兰迪', tone: 'warm' },
  { name: '干枯玫瑰', hex: '#B97A82', rgb: [185, 122, 130], family: '莫兰迪', tone: 'warm' },
  { name: '砖红', hex: '#9E4238', rgb: [158, 66, 56], family: '亮色点缀', tone: 'warm' },
  { name: '勃艮第酒红', hex: '#742632', rgb: [116, 38, 50], family: '亮色点缀', tone: 'warm' },
  { name: '正红', hex: '#C43138', rgb: [196, 49, 56], family: '亮色点缀', tone: 'warm' },
  { name: '奶油黄', hex: '#EFE0A9', rgb: [239, 224, 169], family: '亮色点缀', tone: 'warm' },
  { name: '姜黄', hex: '#C79238', rgb: [199, 146, 56], family: '亮色点缀', tone: 'warm' },
  { name: '薰衣草紫', hex: '#A594B8', rgb: [165, 148, 184], family: '莫兰迪', tone: 'cool' },
  { name: '梅子紫', hex: '#5E3B56', rgb: [94, 59, 86], family: '亮色点缀', tone: 'cool' },
];

const KEYWORD_RULES = [
  { re: /(风衣|trench)/i, category: '外套', subCategory: '风衣', warmth: 3, seasons: ['春', '秋'], style: '法式松弛' },
  { re: /(大衣|coat|overcoat|wool.*coat)/i, category: '外套', subCategory: '羊毛大衣', warmth: 5, seasons: ['秋', '冬'], style: '极简通勤' },
  { re: /(西装|blazer|suit)/i, category: '外套', subCategory: '西装外套', warmth: 3, seasons: ['春', '秋', '冬'], style: '极简通勤' },
  { re: /(羽绒|棉服|puffer|down|parka)/i, category: '外套', subCategory: '羽绒服', warmth: 5, seasons: ['冬'], style: '日常休闲' },
  { re: /(夹克|皮衣|jacket|bomber|denim.?jacket)/i, category: '外套', subCategory: '夹克', warmth: 3, seasons: ['春', '秋'], style: '日常休闲' },
  { re: /(衬衫|衬衣|shirt|blouse)/i, category: '上装', subCategory: '衬衫', warmth: 2, seasons: ['春', '夏', '秋'], style: '极简通勤' },
  { re: /(针织|毛衣|羊绒|开衫|knit|sweater|cardigan|pullover)/i, category: '上装', subCategory: '针织衫', warmth: 4, seasons: ['秋', '冬', '春'], style: '法式松弛' },
  { re: /(t恤|tee|t-shirt|tshirt|短袖|polo)/i, category: '上装', subCategory: 'T恤', warmth: 1, seasons: ['春', '夏', '秋'], style: '日常休闲' },
  { re: /(卫衣|hoodie|sweatshirt)/i, category: '上装', subCategory: '卫衣', warmth: 3, seasons: ['春', '秋', '冬'], style: '日常休闲' },
  { re: /(牛仔|jeans|denim)/i, category: '下装', subCategory: '牛仔裤', warmth: 3, seasons: ['春', '夏', '秋', '冬'], style: '日常休闲' },
  { re: /(西裤|阔腿|长裤|休闲裤|trousers|pants|slacks|chinos)/i, category: '下装', subCategory: '西裤', warmth: 3, seasons: ['春', '秋', '冬'], style: '极简通勤' },
  { re: /(短裤|shorts)/i, category: '下装', subCategory: '短裤', warmth: 1, seasons: ['夏'], style: '日常休闲' },
  { re: /(半身裙|半裙|百褶|a字裙|skirt)/i, category: '下装', subCategory: '半身裙', warmth: 2, seasons: ['春', '夏', '秋'], style: '法式松弛' },
  { re: /(连衣裙|长裙|吊带裙|dress|gown)/i, category: '连衣裙', subCategory: '连衣裙', warmth: 2, seasons: ['春', '夏', '秋'], style: '轻礼场合' },
  { re: /(乐福|皮鞋|单鞋|高跟|玛丽珍|loafer|heel|oxford|flat)/i, category: '鞋履', subCategory: '乐福鞋', warmth: 2, seasons: ['春', '秋', '冬'], style: '智性学院' },
  { re: /(运动鞋|球鞋|德训|板鞋|小白鞋|sneaker|trainer|shoe)/i, category: '鞋履', subCategory: '运动鞋', warmth: 2, seasons: ['春', '夏', '秋', '冬'], style: '日常休闲' },
  { re: /(靴|boot|chelsea)/i, category: '鞋履', subCategory: '短靴', warmth: 4, seasons: ['秋', '冬'], style: '极简通勤' },
  { re: /(托特|手提包|斜挎|单肩|包|tote|bag|handbag|purse|clutch)/i, category: '包袋', subCategory: '托特包', warmth: 1, seasons: ['春', '夏', '秋', '冬'], style: '极简通勤' },
  { re: /(围巾|丝巾|帽|腰带|眼镜|配饰|scarf|hat|cap|belt|sunglass)/i, category: '配饰', subCategory: '围巾', warmth: 3, seasons: ['秋', '冬'], style: '法式松弛' },
];

const FABRIC_RULES = [
  { re: /(羊绒|cashmere)/i, fabric: '羊绒', warmthBoost: 1, seasons: ['秋', '冬'] },
  { re: /(羊毛|毛呢|wool|tweed)/i, fabric: '羊毛呢', warmthBoost: 1, seasons: ['秋', '冬'] },
  { re: /(亚麻|麻|linen)/i, fabric: '亚麻', warmthBoost: -1, seasons: ['春', '夏'] },
  { re: /(真丝|桑蚕丝|丝|silk|satin)/i, fabric: '真丝', warmthBoost: -1, seasons: ['春', '夏', '秋'] },
  { re: /(丹宁|牛仔|denim)/i, fabric: '水洗丹宁', warmthBoost: 0, seasons: ['春', '夏', '秋', '冬'] },
  { re: /(纯棉|棉|cotton|poplin)/i, fabric: '精梳纯棉', warmthBoost: 0, seasons: ['春', '夏', '秋'] },
  { re: /(皮|牛皮|羊皮|leather)/i, fabric: '头层牛皮', warmthBoost: 0, seasons: ['春', '秋', '冬'] },
];

function redmeanDist(r1, g1, b1, r2, g2, b2) {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db
  );
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn: h = (gn - bn) / d + (gn < bn ? 6 : 0); break;
      case gn: h = (bn - rn) / d + 2; break;
      default: h = (rn - gn) / d + 4; break;
    }
    h *= 60;
  }
  return { h, s, l };
}

export function matchNamedColor(r, g, b) {
  let best = COLOR_DICTIONARY[0];
  let bestDist = Infinity;
  for (const entry of COLOR_DICTIONARY) {
    const d = redmeanDist(r, g, b, entry.rgb[0], entry.rgb[1], entry.rgb[2]);
    if (d < bestDist) {
      bestDist = d;
      best = entry;
    }
  }
  const hsl = rgbToHsl(r, g, b);
  return {
    name: best.name,
    hex: rgbToHex(r, g, b),
    paletteHex: best.hex,
    family: best.family,
    tone: best.tone,
    h: Math.round(hsl.h),
    s: Number(hsl.s.toFixed(2)),
    l: Number(hsl.l.toFixed(2)),
  };
}

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function rgbToOklab(r, g, b) {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);
  const l = 0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl;
  const m = 0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl;
  const s = 0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl;
  const l_ = l > 0 ? Math.cbrt(l) : 0;
  const m_ = m > 0 ? Math.cbrt(m) : 0;
  const s_ = s > 0 ? Math.cbrt(s) : 0;
  return [
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
  ];
}

function oklabDist(a, b) {
  const dL = a[0] - b[0];
  const da = (a[1] - b[1]) * 1.4;
  const db = (a[2] - b[2]) * 1.4;
  return Math.sqrt(dL * dL + da * da + db * db);
}

function oklabDistSq(a, b) {
  const dL = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return dL * dL + 1.96 * (da * da + db * db);
}

function kmeansOklab(samples, k, iterations = 7) {
  if (!samples || samples.length === 0) return [[0.5, 0, 0]];
  const kk = Math.min(k, samples.length);
  const ordered = samples.slice().sort((a, b) => (a[0] * 2 + a[1] + a[2]) - (b[0] * 2 + b[1] + b[2]));
  const centroids = [];
  for (let i = 0; i < kk; i++) {
    const pick = ordered[Math.min(ordered.length - 1, Math.floor(((i + 0.5) * ordered.length) / kk))];
    centroids.push([pick[0], pick[1], pick[2]]);
  }
  const counts = new Int32Array(kk);
  for (let it = 0; it < iterations; it++) {
    const sums = Array.from({ length: kk }, () => [0, 0, 0]);
    counts.fill(0);
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < kk; c++) {
        const d = oklabDistSq(s, centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      sums[bestC][0] += s[0];
      sums[bestC][1] += s[1];
      sums[bestC][2] += s[2];
      counts[bestC]++;
    }
    for (let c = 0; c < kk; c++) {
      if (counts[c] > 0) {
        centroids[c] = [sums[c][0] / counts[c], sums[c][1] / counts[c], sums[c][2] / counts[c]];
      }
    }
  }
  const active = centroids.filter((_, i) => counts[i] > 0);
  return active.length > 0 ? active : [centroids[0]];
}

function morphErode4(mask, width, height, minNeighbors = 4) {
  const out = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      if (mask[i] && (mask[i - 1] + mask[i + 1] + mask[i - width] + mask[i + width]) >= minNeighbors) {
        out[i] = 1;
      }
    }
  }
  return out;
}

function morphDilate4(mask, width, height, guideProb = null, guideThresh = 0.44) {
  const out = new Uint8Array(mask);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      if (!mask[i]) {
        if (mask[i - 1] || mask[i + 1] || mask[i - width] || mask[i + width]) {
          if (!guideProb || guideProb[i] >= guideThresh) {
            out[i] = 1;
          }
        }
      }
    }
  }
  return out;
}

function fillSmallInteriorHoles(mask, width, height, maxHoleFraction = 0.09) {
  const total = width * height;
  const bgVis = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const pushBg = (idx) => {
    if (!mask[idx] && !bgVis[idx]) {
      bgVis[idx] = 1;
      queue[qTail++] = idx;
    }
  };
  for (let x = 0; x < width; x++) {
    pushBg(x);
    pushBg((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    pushBg(y * width);
    pushBg(y * width + width - 1);
  }
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const x = cur % width;
    const y = (cur - x) / width;
    if (x > 0) pushBg(cur - 1);
    if (x < width - 1) pushBg(cur + 1);
    if (y > 0) pushBg(cur - width);
    if (y < height - 1) pushBg(cur + width);
  }

  let fgTotal = 0;
  for (let i = 0; i < total; i++) if (mask[i]) fgTotal++;
  const maxHolePx = Math.max(8, Math.floor(fgTotal * maxHoleFraction));

  const holeVis = new Uint8Array(total);
  const hq = new Int32Array(total);
  for (let i = 0; i < total; i++) {
    if (!mask[i] && !bgVis[i] && !holeVis[i]) {
      let hh = 0;
      let ht = 0;
      holeVis[i] = 1;
      hq[ht++] = i;
      while (hh < ht) {
        const cur = hq[hh++];
        const x = cur % width;
        const y = (cur - x) / width;
        const tryHole = (ni) => {
          if (!mask[ni] && !bgVis[ni] && !holeVis[ni]) {
            holeVis[ni] = 1;
            hq[ht++] = ni;
          }
        };
        if (x > 0) tryHole(cur - 1);
        if (x < width - 1) tryHole(cur + 1);
        if (y > 0) tryHole(cur - width);
        if (y < height - 1) tryHole(cur + width);
      }
      if (ht <= maxHolePx) {
        for (let k = 0; k < ht; k++) mask[hq[k]] = 1;
      }
    }
  }
}

function buildSoftAlphaFromMask(mask, width, height, prob = null) {
  const total = width * height;
  const alpha = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (mask[i]) {
      alpha[i] = prob ? Math.min(255, Math.max(195, Math.round(prob[i] * 255))) : 255;
    } else {
      alpha[i] = 0;
    }
  }
  const feathered = new Uint8Array(alpha);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      const nSum = mask[i - 1] + mask[i + 1] + mask[i - width] + mask[i + width];
      if (mask[i] && nSum < 4) {
        feathered[i] = Math.round(alpha[i] * (0.48 + 0.13 * nSum));
      } else if (!mask[i] && nSum >= 3) {
        feathered[i] = prob ? Math.min(105, Math.round(prob[i] * 175)) : 48;
      }
    }
  }
  return feathered;
}

export function normalizeBox2d(rawBox) {
  if (!Array.isArray(rawBox) || rawBox.length !== 4) return null;
  let vals = rawBox.map(Number);
  if (!vals.every(Number.isFinite)) return null;
  // Auto-convert 0..1 float boxes into 0..1000 Gemini scale
  if (Math.max(...vals) <= 1.05 && Math.min(...vals) >= 0) {
    vals = vals.map(v => v * 1000);
  }
  const ymin = Math.max(0, Math.min(999, Math.round(vals[0])));
  const xmin = Math.max(0, Math.min(999, Math.round(vals[1])));
  const ymax = Math.max(0, Math.min(1000, Math.round(vals[2])));
  const xmax = Math.max(0, Math.min(1000, Math.round(vals[3])));
  if (ymax - ymin < 25 || xmax - xmin < 25) return null;
  return [ymin, xmin, ymax, xmax];
}

export function segmentForeground(rgba, width, height) {
  const total = width * height;
  const borderSamples = [];
  for (let x = 0; x < width; x++) {
    borderSamples.push(x);
    borderSamples.push((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    borderSamples.push(y * width);
    borderSamples.push(y * width + (width - 1));
  }

  let validCount = 0;
  const borderLabs = [];
  const borderStep = Math.max(1, Math.floor(borderSamples.length / 400));
  for (let bi = 0; bi < borderSamples.length; bi++) {
    const idx = borderSamples[bi];
    const p = idx * 4;
    if (rgba[p + 3] < 20) continue;
    validCount++;
    if (bi % borderStep === 0) {
      borderLabs.push(rgbToOklab(rgba[p], rgba[p + 1], rgba[p + 2]));
    }
  }

  // If image already has transparent borders
  const transparentBorderRatio = 1 - validCount / borderSamples.length;
  if (transparentBorderRatio > 0.65) {
    const mask = new Uint8Array(total);
    let fgCount = 0;
    for (let i = 0; i < total; i++) {
      if (rgba[i * 4 + 3] > 35) {
        mask[i] = 1;
        fgCount++;
      }
    }
    return {
      mask,
      alphaMask: buildSoftAlphaFromMask(mask, width, height),
      fgCount,
      fgRatio: fgCount / total,
      borderTouchRatio: 0,
      cutoutReliable: fgCount / total > 0.03,
      alreadyTransparent: true,
    };
  }

  // Multi-cluster border background model in OKLab (handles studio gradients & subtle shadows)
  const bgClusters = kmeansOklab(borderLabs, 3, 6);
  let spreadSum = 0;
  for (let i = 0; i < borderLabs.length; i++) {
    let best = Infinity;
    for (let c = 0; c < bgClusters.length; c++) {
      const d = oklabDist(borderLabs[i], bgClusters[c]);
      if (d < best) best = d;
    }
    spreadSum += best;
  }
  const avgBorderSpread = spreadSum / Math.max(1, borderLabs.length);
  const bgThresh = Math.max(0.085, Math.min(0.185, 0.095 + avgBorderSpread * 1.45));
  const localStepThresh = Math.max(0.045, Math.min(0.09, 0.055 + avgBorderSpread * 0.7));

  // Measure whether border has a single dominant coherent backdrop (studio/flat-lay) vs multi-zone real-world scenery
  let maxClusterHits = 0;
  for (let c = 0; c < bgClusters.length; c++) {
    let hits = 0;
    for (let i = 0; i < borderLabs.length; i++) {
      if (oklabDist(borderLabs[i], bgClusters[c]) <= 0.14) hits++;
    }
    if (hits > maxClusterHits) maxClusterHits = hits;
  }
  const dominantBorderShare = maxClusterHits / Math.max(1, borderLabs.length);
  let borderSpreadGlobal = 0;
  const meanBorder = kmeansOklab(borderLabs, 1, 3)[0];
  for (let i = 0; i < borderLabs.length; i++) {
    borderSpreadGlobal += oklabDist(borderLabs[i], meanBorder);
  }
  borderSpreadGlobal /= Math.max(1, borderLabs.length);

  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const pixelLabs = new Array(total);
  const getLab = (idx) => {
    let lab = pixelLabs[idx];
    if (!lab) {
      const p = idx * 4;
      lab = rgbToOklab(rgba[p], rgba[p + 1], rgba[p + 2]);
      pixelLabs[idx] = lab;
    }
    return lab;
  };

  const minDistToBg = (lab) => {
    let best = Infinity;
    for (let c = 0; c < bgClusters.length; c++) {
      const d = oklabDist(lab, bgClusters[c]);
      if (d < best) best = d;
    }
    return best;
  };

  const tryPush = (idx, parentLab = null) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    const p = idx * 4;
    if (rgba[p + 3] < 25) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
      return;
    }
    const lab = getLab(idx);
    const dBg = minDistToBg(lab);
    const smoothCont = parentLab && oklabDist(lab, parentLab) <= localStepThresh && dBg <= bgThresh * 1.35;
    if (dBg <= bgThresh || smoothCont) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (const idx of borderSamples) tryPush(idx, null);

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const x = curr % width;
    const y = (curr - x) / width;
    const pLab = pixelLabs[curr] || null;
    if (x > 0) tryPush(curr - 1, pLab);
    if (x < width - 1) tryPush(curr + 1, pLab);
    if (y > 0) tryPush(curr - width, pLab);
    if (y < height - 1) tryPush(curr + width, pLab);
  }

  const mask = new Uint8Array(total);
  let fgCount = 0;
  for (let i = 0; i < total; i++) {
    if (!isBg[i] && rgba[i * 4 + 3] > 25) {
      mask[i] = 1;
      fgCount++;
    }
  }

  // Keep dominant connected component(s) and discard tiny background noise specks
  if (fgCount > 20) {
    const labels = new Int32Array(total).fill(-1);
    const comps = [];
    const cq = new Int32Array(total);
    for (let i = 0; i < total; i++) {
      if (!mask[i] || labels[i] >= 0) continue;
      const cid = comps.length;
      let ch = 0;
      let ct = 0;
      labels[i] = cid;
      cq[ct++] = i;
      while (ch < ct) {
        const cur = cq[ch++];
        const x = cur % width;
        const y = (cur - x) / width;
        const pushC = (ni) => {
          if (mask[ni] && labels[ni] < 0) {
            labels[ni] = cid;
            cq[ct++] = ni;
          }
        };
        if (x > 0) pushC(cur - 1);
        if (x < width - 1) pushC(cur + 1);
        if (y > 0) pushC(cur - width);
        if (y < height - 1) pushC(cur + width);
      }
      comps.push({ cid, area: ct });
    }
    if (comps.length > 1) {
      comps.sort((a, b) => b.area - a.area);
      const mainArea = comps[0].area;
      const keep = new Set([comps[0].cid]);
      for (let k = 1; k < comps.length; k++) {
        if (comps[k].area >= mainArea * 0.12 && comps[k].area >= total * 0.008) {
          keep.add(comps[k].cid);
        }
      }
      fgCount = 0;
      for (let i = 0; i < total; i++) {
        if (mask[i] && !keep.has(labels[i])) {
          mask[i] = 0;
        } else if (mask[i]) {
          fgCount++;
        }
      }
    }
  }

  // Compute how much of the outer border is still marked foreground (key signal for complex real-world scenes!)
  let borderFgCount = 0;
  for (const idx of borderSamples) {
    if (mask[idx]) borderFgCount++;
  }
  const borderTouchRatio = borderFgCount / Math.max(1, borderSamples.length);

  let fgRatio = fgCount / total;
  // Complex scene check: require coherent dominant backdrop (>=55% perimeter share) and bounded border touch
  let cutoutReliable =
    fgRatio >= 0.03 &&
    fgRatio <= 0.88 &&
    borderTouchRatio <= 0.56 &&
    dominantBorderShare >= 0.55 &&
    !(borderSpreadGlobal > 0.16 && borderTouchRatio > 0.35);

  if (cutoutReliable) {
    fillSmallInteriorHoles(mask, width, height, 0.06);
    fgCount = 0;
    for (let i = 0; i < total; i++) if (mask[i]) fgCount++;
    fgRatio = fgCount / total;
  } else {
    // Fallback to center ellipse mask strictly for local CV color/shape analysis (NOT applied as user cutout!)
    fgCount = 0;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const rx = width * 0.34;
    const ry = height * 0.38;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const norm = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        const i = y * width + x;
        if (norm <= 1 && rgba[i * 4 + 3] > 25) {
          mask[i] = 1;
          fgCount++;
        } else {
          mask[i] = 0;
        }
      }
    }
    fgRatio = fgCount / total;
  }

  return {
    mask,
    alphaMask: cutoutReliable ? buildSoftAlphaFromMask(mask, width, height) : null,
    fgCount,
    fgRatio,
    borderTouchRatio: Number(borderTouchRatio.toFixed(3)),
    cutoutReliable,
    alreadyTransparent: false,
  };
}

// Garment-aware OKLab GrabCut-style segmentation inside a padded crop around box_2d
// Works on raw RGBA buffers in both Browser and Node.js unit tests.
export function segmentGarmentInBox(rgba, width, height, innerBoxPx, options = {}) {
  const total = width * height;
  const category = options.category || '上装';
  const targetRgb = Array.isArray(options.targetRgb) && options.targetRgb.length === 3 ? options.targetRgb : null;
  const targetLab = targetRgb ? rgbToOklab(targetRgb[0], targetRgb[1], targetRgb[2]) : null;

  const ix0 = Math.max(1, Math.min(width - 2, Math.round(innerBoxPx.x0)));
  const iy0 = Math.max(1, Math.min(height - 2, Math.round(innerBoxPx.y0)));
  const ix1 = Math.max(ix0 + 2, Math.min(width - 1, Math.round(innerBoxPx.x1)));
  const iy1 = Math.max(iy0 + 2, Math.min(height - 1, Math.round(innerBoxPx.y1)));
  const ibw = Math.max(4, ix1 - ix0);
  const ibh = Math.max(4, iy1 - iy0);

  const labs = new Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    labs[i] = rgbToOklab(rgba[p], rgba[p + 1], rgba[p + 2]);
  }

  const bgSamples = [];
  const coreSamples = [];
  const marginX = ibw * (category === '鞋履' || category === '外套' ? 0.08 : 0.16);
  const marginY = ibh * (category === '鞋履' ? 0.10 : 0.14);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const inBox = x >= ix0 && x < ix1 && y >= iy0 && y < iy1;
      const onBorder = x < 2 || x >= width - 2 || y < 2 || y >= height - 2;
      if (!inBox || onBorder) {
        bgSamples.push(labs[idx]);
      } else if (
        x >= ix0 + marginX && x <= ix1 - marginX &&
        y >= iy0 + marginY && y <= iy1 - marginY
      ) {
        coreSamples.push(labs[idx]);
      }
    }
  }

  const sampleSub = (arr, limit) => {
    if (arr.length <= limit) return arr;
    const step = Math.max(1, Math.floor(arr.length / limit));
    const out = [];
    for (let i = 0; i < arr.length; i += step) out.push(arr[i]);
    return out;
  };

  let bgClusters = kmeansOklab(sampleSub(bgSamples, 900), 6, 7);
  const rawFgClusters = kmeansOklab(sampleSub(coreSamples, 900), 4, 7);

  let fgClusters = [];
  for (const fc of rawFgClusters) {
    let dBg = Infinity;
    for (const bc of bgClusters) {
      const d = oklabDist(fc, bc);
      if (d < dBg) dBg = d;
    }
    if (targetLab) {
      const dT = oklabDist(fc, targetLab);
      if (dT < 0.22 || dBg > 0.12) fgClusters.push(fc);
    } else if (dBg > 0.08) {
      fgClusters.push(fc);
    }
  }
  if (fgClusters.length === 0) {
    fgClusters = targetLab ? [targetLab] : rawFgClusters.slice(0, 2);
  }
  if (targetLab) {
    let minDT = Infinity;
    for (const fc of fgClusters) {
      const d = oklabDist(fc, targetLab);
      if (d < minDT) minDT = d;
    }
    if (minDT > 0.14) fgClusters.push(targetLab);
  }

  // Spatial prior: inside innerBox gently favors FG; outside innerBox strongly favors BG
  const prior = new Float32Array(total);
  const cxBox = (ix0 + ix1) * 0.5;
  const cyBox = (iy0 + iy1) * 0.5;
  const rx = Math.max(2, ibw * 0.54);
  const ry = Math.max(2, ibh * 0.54);
  const tolX = Math.max(1, Math.round(ibw * 0.03));
  const tolY = Math.max(1, Math.round(ibh * 0.03));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const inBox = x >= ix0 - tolX && x <= ix1 + tolX && y >= iy0 - tolY && y <= iy1 + tolY;
      if (!inBox) {
        const dx = Math.max(0, ix0 - x, x - ix1) / Math.max(1, ibw * 0.16);
        const dy = Math.max(0, iy0 - y, y - iy1) / Math.max(1, ibh * 0.16);
        prior[idx] = -0.55 - 0.70 * Math.min(1.5, Math.hypot(dx, dy));
      } else {
        const nx = (x - cxBox) / rx;
        const ny = (y - cyBox) / ry;
        const r2 = nx * nx + ny * ny;
        if (category === '鞋履') {
          prior[idx] = r2 <= 1.2 ? 0.12 : -0.10;
        } else if (category === '外套') {
          prior[idx] = r2 <= 1.15 ? 0.14 : -0.06;
        } else {
          prior[idx] = Math.max(-0.10, 0.18 - 0.18 * r2);
        }
      }
    }
  }

  let prob = new Float32Array(total);
  prob.fill(0.5);
  const nextProb = new Float32Array(total);
  const sigma2 = 2 * 0.072 * 0.072;
  const offsets = [-1, 1, -width, width, -width - 1, -width + 1, width - 1, width + 1];
  const offWeights = [1, 1, 1, 1, 0.7, 0.7, 0.7, 0.7];

  for (let iter = 0; iter < 4; iter++) {
    for (let i = 0; i < total; i++) {
      const c = labs[i];
      let dFg = Infinity;
      for (let k = 0; k < fgClusters.length; k++) {
        const d = oklabDist(c, fgClusters[k]);
        if (d < dFg) dFg = d;
      }
      if (targetLab) {
        const dT = oklabDist(c, targetLab) * 1.05;
        if (dT < dFg) dFg = dT;
      }
      let dBg = Infinity;
      for (let k = 0; k < bgClusters.length; k++) {
        const d = oklabDist(c, bgClusters[k]);
        if (d < dBg) dBg = d;
      }
      const score = (dBg - dFg) / (dBg + dFg + 0.05) + prior[i];
      prob[i] = 1 / (1 + Math.exp(-5.8 * score));
    }

    // Edge-aware bilateral smoothing (preserves sharp garment silhouettes while denoising interiors)
    for (let pass = 0; pass < 3; pass++) {
      nextProb.set(prob);
      for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
          const idx = row + x;
          const c0 = labs[idx];
          let wSum = 1;
          let vSum = prob[idx];
          for (let oi = 0; oi < 8; oi++) {
            const nIdx = idx + offsets[oi];
            const d2 = oklabDistSq(c0, labs[nIdx]);
            const w = Math.exp(-d2 / sigma2) * offWeights[oi];
            wSum += w;
            vSum += w * prob[nIdx];
          }
          nextProb[idx] = vSum / wSum;
        }
      }
      prob.set(nextProb);
    }

    // Clamp outer 1px border to background
    for (let x = 0; x < width; x++) {
      prob[x] = 0;
      prob[(height - 1) * width + x] = 0;
    }
    for (let y = 0; y < height; y++) {
      prob[y * width] = 0;
      prob[y * width + width - 1] = 0;
    }

    const newFg = [];
    const newBg = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const inBox = x >= ix0 && x < ix1 && y >= iy0 && y < iy1;
        if (prob[idx] > 0.62 && inBox) newFg.push(labs[idx]);
        else if (prob[idx] < 0.35) newBg.push(labs[idx]);
      }
    }
    if (newFg.length >= 20) {
      fgClusters = kmeansOklab(sampleSub(newFg, 800), 4, 5);
      if (targetLab) {
        let minDT = Infinity;
        for (const fc of fgClusters) {
          const d = oklabDist(fc, targetLab);
          if (d < minDT) minDT = d;
        }
        if (minDT > 0.22) fgClusters.push(targetLab);
      }
    }
    if (newBg.length >= 20) {
      bgClusters = kmeansOklab(sampleSub(newBg, 800), 6, 5);
    }
  }

  // Binarize + gentle morphological opening to detach thin background tendrils
  const rawMask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (prob[i] >= 0.50 && rgba[i * 4 + 3] > 25) rawMask[i] = 1;
  }
  const useMorph = Math.min(ibw, ibh) >= 22;
  const eroded = useMorph ? morphErode4(rawMask, width, height, 4) : rawMask;

  // Connected-component filtering (preserves pair of shoes or open jacket panels)
  const labels = new Int32Array(total).fill(-1);
  const comps = [];
  const cq = new Int32Array(total);
  for (let i = 0; i < total; i++) {
    if (!eroded[i] || labels[i] >= 0) continue;
    const cid = comps.length;
    let ch = 0;
    let ct = 0;
    let inBoxCnt = 0;
    labels[i] = cid;
    cq[ct++] = i;
    while (ch < ct) {
      const cur = cq[ch++];
      const x = cur % width;
      const y = (cur - x) / width;
      if (x >= ix0 && x < ix1 && y >= iy0 && y < iy1) inBoxCnt++;
      const pushC = (ni) => {
        if (eroded[ni] && labels[ni] < 0) {
          labels[ni] = cid;
          cq[ct++] = ni;
        }
      };
      if (x > 0) pushC(cur - 1);
      if (x < width - 1) pushC(cur + 1);
      if (y > 0) pushC(cur - width);
      if (y < height - 1) pushC(cur + width);
    }
    comps.push({ cid, area: ct, inBoxCnt });
  }

  comps.sort((a, b) => b.inBoxCnt - a.inBoxCnt);
  const keepIds = new Set();
  if (comps.length > 0 && comps[0].inBoxCnt > 0) {
    keepIds.add(comps[0].cid);
    const maxKeep = (category === '鞋履' || category === '外套' || category === '上装') ? 2 : 1;
    const ratioThresh = category === '鞋履' ? 0.20 : (category === '外套' ? 0.22 : 0.30);
    for (let k = 1; k < comps.length && keepIds.size < maxKeep; k++) {
      const c = comps[k];
      if (c.inBoxCnt >= comps[0].inBoxCnt * ratioThresh && c.inBoxCnt >= c.area * 0.65) {
        keepIds.add(c.cid);
      }
    }
  }

  const keptEroded = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (keepIds.has(labels[i])) keptEroded[i] = 1;
  }
  const mask = useMorph ? morphDilate4(keptEroded, width, height, prob, 0.44) : keptEroded;

  fillSmallInteriorHoles(mask, width, height, 0.10);

  let fgCount = 0;
  let inBoxFg = 0;
  let outerTouch = 0;
  const outerTotal = (width + height) * 2 - 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      fgCount++;
      if (x >= ix0 && x < ix1 && y >= iy0 && y < iy1) inBoxFg++;
      if (x <= 1 || x >= width - 2 || y <= 1 || y >= height - 2) outerTouch++;
    }
  }
  const inBoxArea = Math.max(1, ibw * ibh);
  const inBoxFgRatio = inBoxFg / inBoxArea;
  const outerBorderTouch = outerTouch / Math.max(1, outerTotal);
  const cutoutReliable = fgCount >= 24 && inBoxFgRatio >= 0.14 && inBoxFgRatio <= 0.96 && outerBorderTouch <= 0.36;

  return {
    mask,
    alphaMask: buildSoftAlphaFromMask(mask, width, height, prob),
    fgCount,
    fgRatio: fgCount / total,
    inBoxFgRatio: Number(inBoxFgRatio.toFixed(3)),
    outerBorderTouch: Number(outerBorderTouch.toFixed(3)),
    cutoutReliable,
  };
}

function extractPalette(rgba, mask, width, height) {
  const samples = [];
  const total = width * height;
  const step = Math.max(1, Math.floor(total / 1600));

  for (let i = 0; i < total; i += step) {
    if (!mask[i]) continue;
    const p = i * 4;
    if (rgba[p + 3] < 80) continue;
    samples.push([rgba[p], rgba[p + 1], rgba[p + 2]]);
  }

  if (samples.length < 6) {
    return {
      primary: matchNamedColor(180, 175, 168),
      secondaryHex: '',
      clusters: [],
    };
  }

  // Deterministic K-means (k=3) initialization via spread percentiles
  const k = Math.min(3, samples.length);
  const sortedByLum = samples
    .map(s => ({ s, lum: 0.299 * s[0] + 0.587 * s[1] + 0.114 * s[2] }))
    .sort((a, b) => a.lum - b.lum);

  let centroids = [
    sortedByLum[Math.floor(sortedByLum.length * 0.2)].s.slice(),
    sortedByLum[Math.floor(sortedByLum.length * 0.5)].s.slice(),
    sortedByLum[Math.floor(sortedByLum.length * 0.8)].s.slice(),
  ].slice(0, k);

  const counts = new Int32Array(k);
  for (let iter = 0; iter < 8; iter++) {
    const sums = Array.from({ length: k }, () => [0, 0, 0]);
    counts.fill(0);
    for (const s of samples) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = (s[0] - centroids[c][0]) ** 2 + (s[1] - centroids[c][1]) ** 2 + (s[2] - centroids[c][2]) ** 2;
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      sums[bestC][0] += s[0];
      sums[bestC][1] += s[1];
      sums[bestC][2] += s[2];
      counts[bestC]++;
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = [
          sums[c][0] / counts[c],
          sums[c][1] / counts[c],
          sums[c][2] / counts[c],
        ];
      }
    }
  }

  const ranked = centroids
    .map((rgb, i) => ({
      rgb: rgb.map(v => Math.round(v)),
      weight: counts[i] / samples.length,
    }))
    .filter(c => c.weight > 0.04)
    .sort((a, b) => b.weight - a.weight);

  const mainCluster = ranked[0] || { rgb: [160, 155, 148], weight: 1 };
  const primary = matchNamedColor(mainCluster.rgb[0], mainCluster.rgb[1], mainCluster.rgb[2]);
  const secCluster = ranked.find(
    (c, idx) => idx > 0 && c.weight > 0.14 && redmeanDist(c.rgb[0], c.rgb[1], c.rgb[2], ...mainCluster.rgb) > 45
  );

  return {
    primary,
    secondaryHex: secCluster ? rgbToHex(...secCluster.rgb) : '',
    clusters: ranked.map(c => ({
      hex: rgbToHex(...c.rgb),
      weight: Number(c.weight.toFixed(2)),
    })),
  };
}

function detectPattern(rgba, mask, width, height) {
  let interiorPixels = 0;
  let strongHorizEdges = 0;
  let strongVertEdges = 0;
  let highVarPixels = 0;

  const lumAt = (x, y) => {
    const p = (y * width + x) * 4;
    return 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  };

  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const idx = y * width + x;
      if (!mask[idx] || !mask[idx - 1] || !mask[idx + 1] || !mask[idx - width] || !mask[idx + width]) continue;
      interiorPixels++;
      const gx = Math.abs(lumAt(x + 1, y) - lumAt(x - 1, y));
      const gy = Math.abs(lumAt(x, y + 1) - lumAt(x, y - 1));
      if (gx > 12) strongVertEdges++;
      if (gy > 12) strongHorizEdges++;
      if (gx > 14 || gy > 14) highVarPixels++;
    }
  }

  if (interiorPixels < 40) return { pattern: '纯色', textureDensity: 0 };

  const edgeDensity = highVarPixels / interiorPixels;
  const vRatio = strongVertEdges / interiorPixels;
  const hRatio = strongHorizEdges / interiorPixels;

  let pattern = '纯色';
  if (edgeDensity > 0.13) {
    if (vRatio > 0.10 && hRatio > 0.10 && Math.abs(vRatio - hRatio) < 0.09) {
      pattern = '格纹';
    } else if ((vRatio > hRatio * 1.45 && vRatio > 0.10) || (hRatio > vRatio * 1.45 && hRatio > 0.10)) {
      pattern = '条纹';
    } else if (edgeDensity > 0.22) {
      pattern = '印花';
    } else {
      pattern = '条纹';
    }
  }

  return {
    pattern,
    textureDensity: Number(edgeDensity.toFixed(3)),
  };
}

function analyzeSilhouette(mask, width, height) {
  let minX = width, maxX = 0, minY = height, maxY = 0;
  let fgCount = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (fgCount < 20 || maxX <= minX || maxY <= minY) {
    return {
      aspectRatio: 0.78,
      solidity: 0.5,
      hasLegSplit: false,
      hasHandleLoop: false,
      hasSleeves: true,
      bottomFlareRatio: 1,
      bboxHeightRatio: 0.7,
    };
  }

  const bboxW = maxX - minX + 1;
  const bboxH = maxY - minY + 1;
  const aspectRatio = bboxW / bboxH;
  const solidity = fgCount / (bboxW * bboxH);

  // Measure horizontal foreground span at 5 vertical bands
  const bands = [0.15, 0.34, 0.52, 0.72, 0.88];
  const sliceWidths = bands.map(frac => {
    const y = Math.min(maxY, Math.max(minY, Math.round(minY + bboxH * frac)));
    let rowFg = 0;
    for (let x = minX; x <= maxX; x++) {
      if (mask[y * width + x]) rowFg++;
    }
    return rowFg / bboxW;
  });

  // Detect leg split in lower 35% of bounding box (trousers / jeans)
  let splitRows = 0;
  let checkedLowerRows = 0;
  const midX = (minX + maxX) * 0.5;
  const gapWindow = Math.max(2, Math.round(bboxW * 0.18));
  for (let y = Math.round(minY + bboxH * 0.62); y <= Math.round(minY + bboxH * 0.92); y++) {
    checkedLowerRows++;
    let hasLeftFg = false;
    let hasRightFg = false;
    let centerGap = 0;
    for (let x = minX; x < Math.floor(midX - gapWindow * 0.4); x++) {
      if (mask[y * width + x]) { hasLeftFg = true; break; }
    }
    for (let x = Math.ceil(midX + gapWindow * 0.4); x <= maxX; x++) {
      if (mask[y * width + x]) { hasRightFg = true; break; }
    }
    for (let x = Math.max(minX, Math.round(midX - gapWindow * 0.5)); x <= Math.min(maxX, Math.round(midX + gapWindow * 0.5)); x++) {
      if (!mask[y * width + x]) centerGap++;
    }
    if (hasLeftFg && hasRightFg && centerGap >= Math.max(2, Math.round(gapWindow * 0.45))) {
      splitRows++;
    }
  }
  const legSplitRatio = checkedLowerRows > 0 ? splitRows / checkedLowerRows : 0;

  // Detect hollow top handle loop (totes / handbags)
  let loopRows = 0;
  let checkedTopRows = 0;
  for (let y = Math.round(minY + bboxH * 0.05); y <= Math.round(minY + bboxH * 0.27); y++) {
    checkedTopRows++;
    let hasLeft = false;
    let hasRight = false;
    let centerEmpty = 0;
    let centerSpan = 0;
    for (let x = minX; x < Math.floor(midX - bboxW * 0.08); x++) {
      if (mask[y * width + x]) { hasLeft = true; break; }
    }
    for (let x = Math.ceil(midX + bboxW * 0.08); x <= maxX; x++) {
      if (mask[y * width + x]) { hasRight = true; break; }
    }
    for (let x = Math.round(midX - bboxW * 0.14); x <= Math.round(midX + bboxW * 0.14); x++) {
      centerSpan++;
      if (!mask[y * width + x]) centerEmpty++;
    }
    if (hasLeft && hasRight && centerSpan > 0 && centerEmpty / centerSpan > 0.6) {
      loopRows++;
    }
  }
  const handleLoopRatio = checkedTopRows > 0 ? loopRows / checkedTopRows : 0;

  const hasLegSplit = legSplitRatio >= 0.45;
  const hasHandleLoop = handleLoopRatio >= 0.35 && !hasLegSplit && sliceWidths[3] > 0.65;
  const hasSleeves = sliceWidths[1] > 0.62 && sliceWidths[1] > sliceWidths[3] * 1.12;
  const bottomFlareRatio = sliceWidths[0] > 0.05 ? sliceWidths[4] / sliceWidths[0] : 1;

  return {
    aspectRatio: Number(aspectRatio.toFixed(2)),
    solidity: Number(solidity.toFixed(2)),
    sliceWidths,
    hasLegSplit,
    hasHandleLoop,
    hasSleeves,
    bottomFlareRatio: Number(bottomFlareRatio.toFixed(2)),
    bboxHeightRatio: Number((bboxH / height).toFixed(2)),
  };
}

export function analyzeImagePixels(rgba, width, height, fileName = '') {
  const seg = segmentForeground(rgba, width, height);
  const palette = extractPalette(rgba, seg.mask, width, height);
  const tex = detectPattern(rgba, seg.mask, width, height);
  const sil = analyzeSilhouette(seg.mask, width, height);

  // Score each category from visual geometry
  const catScores = {
    '外套': 0.15,
    '上装': 0.20,
    '下装': 0.10,
    '连衣裙': 0.08,
    '鞋履': 0.08,
    '包袋': 0.08,
    '配饰': 0.06,
  };

  const reasons = [];
  reasons.push(`提取主色「${palette.primary.name}」(${palette.primary.family})`);
  if (tex.pattern !== '纯色') reasons.push(`识别到「${tex.pattern}」肌理`);

  if (sil.hasLegSplit) {
    catScores['下装'] += 0.72;
    reasons.push('底部存在双腿分叉轮廓，符合裤装特征');
  } else if (sil.hasHandleLoop) {
    catScores['包袋'] += 0.76;
    reasons.push('顶部存在中空提手环与规整包身');
  } else if (sil.aspectRatio >= 0.96 && !sil.hasSleeves) {
    catScores['鞋履'] += 0.64;
    catScores['配饰'] += 0.28;
    reasons.push(`横向宽长比 ${sil.aspectRatio}，符合鞋履/包配特征`);
  } else if (sil.hasSleeves) {
    if (sil.bboxHeightRatio >= 0.70 && sil.solidity >= 0.56) {
      catScores['外套'] += 0.58;
      catScores['上装'] += 0.36;
      reasons.push('廓形包含袖展且衣身偏长厚实，倾向外套');
    } else {
      catScores['上装'] += 0.58;
      catScores['外套'] += 0.32;
      reasons.push('检测到对称双袖轮廓，倾向修身/常规上装');
    }
  } else if (sil.bottomFlareRatio >= 1.32 && !sil.hasLegSplit) {
    if (sil.sliceWidths[0] < 0.36 && sil.bboxHeightRatio >= 0.68) {
      catScores['连衣裙'] += 0.62;
      catScores['下装'] += 0.25;
      reasons.push('修长 A 字收腰裙摆轮廓，倾向连衣裙');
    } else {
      catScores['下装'] += 0.60;
      catScores['连衣裙'] += 0.25;
      reasons.push('上窄下宽梯形无分叉轮廓，倾向半身裙');
    }
  } else if (sil.aspectRatio >= 0.72 && sil.aspectRatio <= 1.05 && sil.solidity >= 0.65) {
    catScores['包袋'] += 0.34;
    catScores['上装'] += 0.28;
  }

  // Fuse filename & semantic hints
  let matchedRule = null;
  for (const rule of KEYWORD_RULES) {
    if (rule.re.test(fileName)) {
      matchedRule = rule;
      catScores[rule.category] += 0.65;
      reasons.push(`语义线索匹配「${rule.subCategory}」`);
      break;
    }
  }

  let matchedFabric = null;
  for (const fr of FABRIC_RULES) {
    if (fr.re.test(fileName)) {
      matchedFabric = fr;
      reasons.push(`面料线索「${fr.fabric}」`);
      break;
    }
  }

  const rankedCategories = Object.entries(catScores)
    .sort((a, b) => b[1] - a[1])
    .map(([category, rawScore]) => ({
      category,
      score: Math.min(0.99, Number((rawScore / 1.45).toFixed(2))),
    }));

  const bestCat = rankedCategories[0].category;
  const topCandidates = rankedCategories.slice(0, 3);

  // Infer subCategory, warmth, seasons, style, shape
  let subCategory = matchedRule && matchedRule.category === bestCat ? matchedRule.subCategory : '';
  let warmth = 2;
  let seasons = ['春', '秋'];
  let style = matchedRule ? matchedRule.style : '极简通勤';
  let shape = 'shirt';

  if (bestCat === '外套') {
    subCategory = subCategory || (sil.bboxHeightRatio > 0.73 ? '风衣 / 大衣' : '西装外套');
    shape = /风衣|trench/i.test(fileName) || sil.bboxHeightRatio > 0.73 ? 'trench' : (/羽绒|puffer/i.test(fileName) ? 'puffer' : 'blazer');
    warmth = matchedRule ? matchedRule.warmth : (palette.primary.l < 0.35 ? 4 : 3);
    seasons = matchedRule ? [...matchedRule.seasons] : (warmth >= 4 ? ['秋', '冬'] : ['春', '秋']);
  } else if (bestCat === '上装') {
    subCategory = subCategory || (tex.pattern === '条纹' ? '衬衫' : (palette.primary.l < 0.5 ? '针织衫' : '衬衫 / T恤'));
    shape = /针织|毛衣|knit/i.test(fileName) ? 'knit' : (/t恤|tee/i.test(fileName) ? 'tee' : 'shirt');
    warmth = matchedRule ? matchedRule.warmth : (shape === 'knit' ? 4 : 2);
    seasons = matchedRule ? [...matchedRule.seasons] : (warmth >= 4 ? ['秋', '冬', '春'] : ['春', '夏', '秋']);
  } else if (bestCat === '下装') {
    if (sil.hasLegSplit) {
      const isDenim = palette.primary.family === '蓝丹宁' || /牛仔|jeans|denim/i.test(fileName);
      subCategory = subCategory || (isDenim ? '牛仔裤' : '西裤');
      shape = isDenim ? 'jeans' : 'trousers';
      warmth = 3;
      seasons = isDenim ? ['春', '夏', '秋', '冬'] : ['春', '秋', '冬'];
    } else {
      subCategory = subCategory || '半身裙';
      shape = 'skirt';
      warmth = 2;
      seasons = ['春', '夏', '秋'];
    }
  } else if (bestCat === '连衣裙') {
    subCategory = subCategory || '连衣裙';
    shape = 'dress';
    warmth = 1;
    seasons = ['春', '夏', '秋'];
  } else if (bestCat === '鞋履') {
    const isSneaker = /运动|德训|小白|sneaker/i.test(fileName) || palette.primary.l > 0.72;
    subCategory = subCategory || (isSneaker ? '运动鞋' : '乐福鞋');
    shape = isSneaker ? 'sneaker' : 'loafer';
    warmth = 2;
    seasons = isSneaker ? ['春', '夏', '秋', '冬'] : ['春', '秋', '冬'];
  } else if (bestCat === '包袋') {
    subCategory = subCategory || '托特包';
    shape = 'tote';
    warmth = 1;
    seasons = ['春', '夏', '秋', '冬'];
  } else {
    subCategory = subCategory || '围巾 / 配饰';
    shape = 'scarf';
    warmth = 3;
    seasons = ['秋', '冬'];
  }

  if (matchedFabric) {
    warmth = Math.max(1, Math.min(5, warmth + matchedFabric.warmthBoost));
    seasons = [...matchedFabric.seasons];
  } else if (palette.primary.l > 0.78 && bestCat === '上装' && warmth <= 2) {
    seasons = ['春', '夏', '秋'];
  } else if (palette.primary.l < 0.25 && bestCat === '外套') {
    warmth = Math.max(warmth, 4);
    seasons = ['秋', '冬'];
  }

  const patternPrefix = tex.pattern !== '纯色' ? tex.pattern : '';
  const fabricPrefix = matchedFabric ? matchedFabric.fabric : '';
  const cleanSub = subCategory.split(' / ')[0];
  const suggestedName = `${palette.primary.name}${patternPrefix}${fabricPrefix}${cleanSub}`;

  const topScore = rankedCategories[0].score;
  const secondScore = rankedCategories[1] ? rankedCategories[1].score : 0.2;
  const margin = Math.max(0.05, topScore - secondScore);
  const confidence = Math.round(Math.min(97, Math.max(66, 68 + margin * 42 + (matchedRule ? 12 : 0))));

  const occasions = bestCat === '外套' || bestCat === '下装' || bestCat === '包袋'
    ? ['日常通勤', '周末漫步']
    : bestCat === '连衣裙'
      ? ['约会聚餐', '周末漫步']
      : ['日常通勤', '周末漫步'];

  return {
    name: suggestedName,
    category: bestCat,
    subCategory: cleanSub,
    topCandidates,
    seasons,
    color: palette.primary,
    secondaryHex: palette.secondaryHex,
    pattern: tex.pattern,
    fabric: matchedFabric ? matchedFabric.fabric : (bestCat === '包袋' || bestCat === '鞋履' ? '精选牛皮' : '混纺面料'),
    warmth,
    silhouette: bestCat === '外套' ? 'oversized' : (bestCat === '连衣裙' ? 'slim' : 'regular'),
    style,
    occasions,
    artSpec: {
      shape,
      color: palette.primary.hex,
      secondary: palette.secondaryHex,
      pattern: tex.pattern,
    },
    confidence,
    reasons,
    cutoutReliable: seg.cutoutReliable,
    segmentation: seg,
    silhouetteMetrics: sil,
  };
}

export const MAX_HD_IMAGE_DIM = 3840; // 4K ceiling: preserves full original resolution up to 3840px without upscaling
export const HD_JPEG_QUALITY = 0.94;

// Browser helpers: load File/DataURL -> keep native source for 4K cropping + compact 768px JPEG for fast Vision LLM
export function loadImageFileToPixels(fileOrDataUrl, options = {}) {
  const eagerAnalyze = options.eagerAnalyze !== false;
  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl = '';
    const release = () => {
      if (objectUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        try { URL.revokeObjectURL(objectUrl); } catch { /* ignore */ }
        objectUrl = '';
      }
    };

    img.onload = () => {
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;

      // Compact 768px JPEG (q=0.78, ~35-55KB) ONLY for Vision LLM API speed
      const maxLlm = 768;
      const lScale = Math.min(1, maxLlm / Math.max(natW, natH));
      const lw = Math.max(64, Math.round(natW * lScale));
      const lh = Math.max(64, Math.round(natH * lScale));
      const lCanvas = document.createElement('canvas');
      lCanvas.width = lw;
      lCanvas.height = lh;
      const lCtx = lCanvas.getContext('2d');
      lCtx.fillStyle = '#FFFFFF';
      lCtx.fillRect(0, 0, lw, lh);
      lCtx.drawImage(img, 0, 0, lw, lh);
      const llmImageDataUrl = lCanvas.toDataURL('image/jpeg', 0.78);

      // Lazily materialize up-to-4K HD JPEG (never upscales smaller originals)
      let cachedDisplayCanvas = null;
      let cachedDisplayDataUrl = '';
      const getDisplayCanvas = (maxDim = MAX_HD_IMAGE_DIM) => {
        if (cachedDisplayCanvas && maxDim === MAX_HD_IMAGE_DIM) return cachedDisplayCanvas;
        const dScale = Math.min(1, maxDim / Math.max(natW, natH));
        const dw = Math.max(48, Math.round(natW * dScale));
        const dh = Math.max(48, Math.round(natH * dScale));
        const dCanvas = document.createElement('canvas');
        dCanvas.width = dw;
        dCanvas.height = dh;
        const dCtx = dCanvas.getContext('2d');
        dCtx.fillStyle = '#FFFFFF';
        dCtx.fillRect(0, 0, dw, dh);
        dCtx.drawImage(img, 0, 0, dw, dh);
        if (maxDim === MAX_HD_IMAGE_DIM) cachedDisplayCanvas = dCanvas;
        return dCanvas;
      };
      const getDisplayDataUrl = (maxDim = MAX_HD_IMAGE_DIM) => {
        if (maxDim === MAX_HD_IMAGE_DIM && cachedDisplayDataUrl) return cachedDisplayDataUrl;
        const url = getDisplayCanvas(maxDim).toDataURL('image/jpeg', HD_JPEG_QUALITY);
        if (maxDim === MAX_HD_IMAGE_DIM) cachedDisplayDataUrl = url;
        return url;
      };

      let cachedAnalyze = null;
      const getAnalyzePixels = () => {
        if (cachedAnalyze) return cachedAnalyze;
        const maxAnalyze = 200;
        const aScale = Math.min(1, maxAnalyze / Math.max(natW, natH));
        const aw = Math.max(32, Math.round(natW * aScale));
        const ah = Math.max(32, Math.round(natH * aScale));
        const aCanvas = document.createElement('canvas');
        aCanvas.width = aw;
        aCanvas.height = ah;
        const aCtx = aCanvas.getContext('2d');
        aCtx.drawImage(img, 0, 0, aw, ah);
        cachedAnalyze = {
          imageData: aCtx.getImageData(0, 0, aw, ah),
          width: aw,
          height: ah,
        };
        return cachedAnalyze;
      };

      const initialAnalyze = eagerAnalyze ? getAnalyzePixels() : null;
      const initialDisplayUrl = eagerAnalyze ? getDisplayDataUrl() : '';

      resolve({
        imageData: initialAnalyze ? initialAnalyze.imageData : null,
        width: initialAnalyze ? initialAnalyze.width : 0,
        height: initialAnalyze ? initialAnalyze.height : 0,
        imageDataUrl: initialDisplayUrl,
        llmImageDataUrl,
        sourceImage: img,
        sourceWidth: natW,
        sourceHeight: natH,
        workCanvas: img,
        workWidth: natW,
        workHeight: natH,
        getDisplayCanvas,
        getDisplayDataUrl,
        getAnalyzePixels,
        release,
      });
    };
    img.onerror = () => {
      release();
      reject(new Error('无法读取该图片文件'));
    };

    if (typeof fileOrDataUrl === 'string') {
      img.src = fileOrDataUrl;
    } else if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        objectUrl = URL.createObjectURL(fileOrDataUrl);
        img.src = objectUrl;
      } catch {
        const reader = new FileReader();
        reader.onload = () => { img.src = reader.result; };
        reader.onerror = () => reject(new Error('文件读取失败'));
        reader.readAsDataURL(fileOrDataUrl);
      }
    } else {
      const reader = new FileReader();
      reader.onload = () => { img.src = reader.result; };
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.readAsDataURL(fileOrDataUrl);
    }
  });
}

export async function prepareHdPhotoDataUrl(fileOrDataUrl, maxDim = MAX_HD_IMAGE_DIM) {
  const loaded = await loadImageFileToPixels(fileOrDataUrl, { eagerAnalyze: false });
  try {
    return loaded.getDisplayDataUrl(maxDim);
  } finally {
    if (loaded.release) loaded.release();
  }
}

function resizeCanvasToMax(srcCanvas, maxDim = 520) {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  if (scale >= 0.99) return srcCanvas;
  const tw = Math.max(32, Math.round(sw * scale));
  const th = Math.max(32, Math.round(sh * scale));
  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  out.getContext('2d').drawImage(srcCanvas, 0, 0, tw, th);
  return out;
}

export function buildCutoutDataUrl(displayCanvas, maskOrAlpha, maskW, maskH, options = {}) {
  const dw = displayCanvas.width;
  const dh = displayCanvas.height;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = dw;
  outCanvas.height = dh;
  const ctx = outCanvas.getContext('2d');
  ctx.drawImage(displayCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, dw, dh);
  const d = imgData.data;

  // Detect whether caller supplied a binary 0/1 mask or a 0..255 soft alphaMask
  let maxVal = 0;
  for (let i = 0; i < maskOrAlpha.length; i += Math.max(1, Math.floor(maskOrAlpha.length / 256))) {
    if (maskOrAlpha[i] > maxVal) maxVal = maskOrAlpha[i];
  }
  const alphaSrc = maxVal <= 1 ? buildSoftAlphaFromMask(maskOrAlpha, maskW, maskH) : maskOrAlpha;

  let minX = dw;
  let minY = dh;
  let maxX = -1;
  let maxY = -1;

  // Smooth bilinear upsampling of alpha matte eliminates jagged blocky edges
  for (let y = 0; y < dh; y++) {
    const fy = ((y + 0.5) / dh) * maskH - 0.5;
    const y0 = Math.max(0, Math.min(maskH - 1, Math.floor(fy)));
    const y1 = Math.max(0, Math.min(maskH - 1, y0 + 1));
    const ty = Math.max(0, Math.min(1, fy - y0));
    const row0 = y0 * maskW;
    const row1 = y1 * maskW;

    for (let x = 0; x < dw; x++) {
      const fx = ((x + 0.5) / dw) * maskW - 0.5;
      const x0 = Math.max(0, Math.min(maskW - 1, Math.floor(fx)));
      const x1 = Math.max(0, Math.min(maskW - 1, x0 + 1));
      const tx = Math.max(0, Math.min(1, fx - x0));

      const a00 = alphaSrc[row0 + x0];
      const a10 = alphaSrc[row0 + x1];
      const a01 = alphaSrc[row1 + x0];
      const a11 = alphaSrc[row1 + x1];
      const top = a00 + (a10 - a00) * tx;
      const bot = a01 + (a11 - a01) * tx;
      const rawA = top + (bot - top) * ty;

      // Gentle contrast curve keeps interiors solid and removes low-alpha halo dust
      let normA = rawA / 255;
      if (normA < 0.08) normA = 0;
      else if (normA > 0.88) normA = 1;
      else {
        const u = (normA - 0.08) / 0.80;
        normA = u * u * (3 - 2 * u);
      }

      const p = (y * dw + x) * 4;
      const finalA = Math.round((d[p + 3] / 255) * normA * 255);
      d[p + 3] = finalA;
      if (finalA > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  if (options.trim && maxX > minX && maxY > minY) {
    const tw = maxX - minX + 1;
    const th = maxY - minY + 1;
    const pad = Math.max(8, Math.round(Math.max(tw, th) * 0.10));
    const trimmed = document.createElement('canvas');
    trimmed.width = tw + pad * 2;
    trimmed.height = th + pad * 2;
    trimmed.getContext('2d').drawImage(outCanvas, minX, minY, tw, th, pad, pad, tw, th);
    return resizeCanvasToMax(trimmed, options.maxDim || 520).toDataURL('image/png');
  }

  return resizeCanvasToMax(outCanvas, options.maxDim || 520).toDataURL('image/png');
}

function hexToRgbTuple(hex) {
  if (typeof hex !== 'string') return null;
  const clean = hex.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

export function buildGarmentCropDataUrl(sourceImgOrCanvas, box2d, maxDim = MAX_HD_IMAGE_DIM) {
  const W = sourceImgOrCanvas.naturalWidth || sourceImgOrCanvas.width;
  const H = sourceImgOrCanvas.naturalHeight || sourceImgOrCanvas.height;
  const [ymin, xmin, ymax, xmax] = box2d;

  const bx0 = Math.max(0, Math.floor((xmin / 1000) * W));
  const by0 = Math.max(0, Math.floor((ymin / 1000) * H));
  const bx1 = Math.min(W, Math.ceil((xmax / 1000) * W));
  const by1 = Math.min(H, Math.ceil((ymax / 1000) * H));
  const bw = Math.max(16, bx1 - bx0);
  const bh = Math.max(16, by1 - by0);

  // Clean tight rectangular garment crop with 7% balanced margin directly from native pixels
  const rPadX = Math.max(5, Math.round(bw * 0.07));
  const rPadY = Math.max(5, Math.round(bh * 0.07));
  const rx0 = Math.max(0, bx0 - rPadX);
  const ry0 = Math.max(0, by0 - rPadY);
  const rx1 = Math.min(W, bx1 + rPadX);
  const ry1 = Math.min(H, by1 + rPadY);
  const sw = Math.max(16, rx1 - rx0);
  const sh = Math.max(16, ry1 - ry0);

  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const tw = Math.max(32, Math.round(sw * scale));
  const th = Math.max(32, Math.round(sh * scale));
  const rectCanvas = document.createElement('canvas');
  rectCanvas.width = tw;
  rectCanvas.height = th;
  const ctx = rectCanvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(sourceImgOrCanvas, rx0, ry0, sw, sh, 0, 0, tw, th);
  return rectCanvas.toDataURL('image/jpeg', HD_JPEG_QUALITY);
}

function buildGarmentCropAndCutout(workCanvas, box2d, targetHex, category) {
  const W = workCanvas.width;
  const H = workCanvas.height;
  const [ymin, xmin, ymax, xmax] = box2d;

  const bx0 = Math.max(0, Math.floor((xmin / 1000) * W));
  const by0 = Math.max(0, Math.floor((ymin / 1000) * H));
  const bx1 = Math.min(W, Math.ceil((xmax / 1000) * W));
  const by1 = Math.min(H, Math.ceil((ymax / 1000) * H));
  const bw = Math.max(16, bx1 - bx0);
  const bh = Math.max(16, by1 - by0);

  const cropDataUrl = buildGarmentCropDataUrl(workCanvas, box2d, 480);

  // 2. Wider padded crop (22% X / 18% Y) so GrabCut captures surrounding background colors cleanly
  const padX = Math.max(10, Math.round(bw * 0.22));
  const padY = Math.max(10, Math.round(bh * 0.18));
  const cx0 = Math.max(0, bx0 - padX);
  const cy0 = Math.max(0, by0 - padY);
  const cx1 = Math.min(W, bx1 + padX);
  const cy1 = Math.min(H, by1 + padY);
  const cw = Math.max(24, cx1 - cx0);
  const ch = Math.max(24, cy1 - cy0);

  const paddedCanvas = document.createElement('canvas');
  paddedCanvas.width = cw;
  paddedCanvas.height = ch;
  paddedCanvas.getContext('2d').drawImage(workCanvas, cx0, cy0, cw, ch, 0, 0, cw, ch);

  const maxSeg = 200;
  const segScale = Math.min(1, maxSeg / Math.max(cw, ch));
  const sw = Math.max(32, Math.round(cw * segScale));
  const sh = Math.max(32, Math.round(ch * segScale));
  const segCanvas = document.createElement('canvas');
  segCanvas.width = sw;
  segCanvas.height = sh;
  const segCtx = segCanvas.getContext('2d');
  segCtx.drawImage(paddedCanvas, 0, 0, sw, sh);
  const segRgba = segCtx.getImageData(0, 0, sw, sh).data;

  const innerBoxPx = {
    x0: (bx0 - cx0) * segScale,
    y0: (by0 - cy0) * segScale,
    x1: (bx1 - cx0) * segScale,
    y1: (by1 - cy0) * segScale,
  };

  const segRes = segmentGarmentInBox(segRgba, sw, sh, innerBoxPx, {
    targetRgb: hexToRgbTuple(targetHex),
    category,
  });

  const cutoutDataUrl = segRes.cutoutReliable
    ? buildCutoutDataUrl(paddedCanvas, segRes.alphaMask, sw, sh, { trim: true, maxDim: 520 })
    : cropDataUrl;

  return {
    cropDataUrl,
    cutoutDataUrl,
    cutoutReliable: segRes.cutoutReliable,
    inBoxFgRatio: segRes.inBoxFgRatio,
    outerBorderTouch: segRes.outerBorderTouch,
  };
}

function buildVisionGeminiRoot(baseUrl = '') {
  let cleanBase = (baseUrl || '').trim();
  if (!cleanBase) return 'https://generativelanguage.googleapis.com/v1beta';
  cleanBase = cleanBase
    .replace(/\/+$/, '')
    .replace(/\/(v1beta|v1)\/models(\/.*)?$/i, '/$1')
    .replace(/\/models(\/.*)?$/i, '')
    .replace(/\/+$/, '');
  return /\/v1(beta)?$/i.test(cleanBase) ? cleanBase : `${cleanBase}/v1beta`;
}

function buildVisionGeminiUrl(model, baseUrl = '') {
  const root = buildVisionGeminiRoot(baseUrl);
  const cleanModel = String(model || 'gemini-3.8-flash').trim().replace(/^models\//i, '');
  return `${root}/models/${encodeURIComponent(cleanModel)}:generateContent`;
}

function extractVisionGeminiText(json) {
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const answer = parts.filter(p => !p?.thought && typeof p?.text === 'string').map(p => p.text).join('\n').trim();
  return answer || parts.map(p => p?.text || '').join('\n').trim();
}

function parseLooseJsonPayload(rawText) {
  const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    const objStart = cleaned.indexOf('{');
    const arrStart = cleaned.indexOf('[');
    if (arrStart >= 0 && (objStart < 0 || arrStart < objStart)) {
      const arrEnd = cleaned.lastIndexOf(']');
      if (arrEnd > arrStart) return JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
    }
    const objEnd = cleaned.lastIndexOf('}');
    if (objStart >= 0 && objEnd > objStart) {
      return JSON.parse(cleaned.slice(objStart, objEnd + 1));
    }
    throw new Error('模型返回内容不是合法 JSON');
  }
}

const VALID_CATEGORIES = ['外套', '上装', '下装', '连衣裙', '鞋履', '包袋', '配饰'];
const VALID_SEASONS = ['春', '夏', '秋', '冬'];
const VALID_PATTERNS = ['纯色', '条纹', '格纹', '印花'];
const VALID_SILHOUETTES = ['slim', 'regular', 'oversized'];
const VALID_STYLES = ['极简通勤', '法式松弛', '智性学院', '日常休闲', '轻礼场合'];
const VALID_OCCASIONS = ['日常通勤', '商务会议', '周末漫步', '约会聚餐', '差旅出行'];
const CATEGORY_SORT_ORDER = { '外套': 1, '连衣裙': 2, '上装': 3, '下装': 4, '鞋履': 5, '包袋': 6, '配饰': 7 };

function boxIoU(a, b) {
  if (!a || !b) return 0;
  const y0 = Math.max(a[0], b[0]);
  const x0 = Math.max(a[1], b[1]);
  const y1 = Math.min(a[2], b[2]);
  const x1 = Math.min(a[3], b[3]);
  const inter = Math.max(0, y1 - y0) * Math.max(0, x1 - x0);
  if (inter <= 0) return 0;
  const areaA = Math.max(1, (a[2] - a[0]) * (a[3] - a[1]));
  const areaB = Math.max(1, (b[2] - b[0]) * (b[3] - b[1]));
  return inter / (areaA + areaB - inter);
}

function normalizeVisionItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const category = VALID_CATEGORIES.includes(raw.category) ? raw.category : '';
  if (!category) return null;
  let seasons = Array.isArray(raw.seasons)
    ? VALID_SEASONS.filter(s => raw.seasons.includes(s))
    : [];
  const occasions = Array.isArray(raw.occasions)
    ? raw.occasions.filter(o => VALID_OCCASIONS.includes(o))
    : [];
  const colorHex = typeof raw.colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.colorHex.trim())
    ? raw.colorHex.trim().toUpperCase()
    : '';
  const box2d = normalizeBox2d(raw.box_2d || raw.box2d || raw.bbox);
  const warmthNum = Number(raw.warmth);
  const name = String(raw.name || '').trim();
  const subCategory = String(raw.subCategory || '').trim() || category;
  const fabric = String(raw.fabric || '').trim();
  let warmth = Number.isFinite(warmthNum) && warmthNum >= 1 && warmthNum <= 5 ? Math.round(warmthNum) : 2;

  // Guard heavy winter outerwear against accidental low warmth or missing '冬'
  const itemDesc = `${subCategory} ${name} ${fabric}`;
  if (category === '外套' && /(羽绒服|羽绒|棉服|棉袄|派克|羊羔毛|羊剪绒|皮草|貂|军大衣)/i.test(itemDesc) && !/(羽绒马甲|轻薄羽绒|羽绒内胆|薄羽绒)/i.test(itemDesc)) {
    warmth = Math.max(warmth, 4);
    seasons = ['冬'];
  }

  return {
    name,
    category,
    subCategory,
    seasons: seasons.length > 0 ? seasons : ['春', '秋'],
    colorName: String(raw.colorName || '').trim(),
    colorHex,
    pattern: VALID_PATTERNS.includes(raw.pattern) ? raw.pattern : '纯色',
    fabric,
    warmth,
    silhouette: VALID_SILHOUETTES.includes(raw.silhouette) ? raw.silhouette : 'regular',
    style: VALID_STYLES.includes(raw.style) ? raw.style : '日常休闲',
    occasions: occasions.length > 0 ? occasions : ['日常通勤', '周末漫步'],
    box_2d: box2d,
    reason: String(raw.reason || '').trim(),
  };
}

function normalizeVisionTempRange(rawRange) {
  if (!Array.isArray(rawRange) || rawRange.length !== 2) return null;
  const mn = Math.round(Number(rawRange[0]));
  const mx = Math.round(Number(rawRange[1]));
  if (!Number.isFinite(mn) || !Number.isFinite(mx)) return null;
  if (mn < -25 || mx > 45 || mn >= mx || mx - mn > 22) return null;
  return [mn, mx];
}

export function normalizeVisionLLMOutput(parsed) {
  if (!parsed) return { sceneType: 'flatlay', outfitName: '', outfitSeasons: [], outfitTempRange: null, items: [] };
  let rawItems = [];
  let sceneType = 'flatlay';
  let outfitName = '';
  let outfitSeasons = [];
  let outfitTempRange = null;

  if (Array.isArray(parsed)) {
    rawItems = parsed;
    sceneType = parsed.length > 1 ? 'outfit' : 'flatlay';
  } else if (typeof parsed === 'object') {
    if (Array.isArray(parsed.items)) {
      rawItems = parsed.items;
      sceneType = ['outfit', 'flatlay', 'complex'].includes(parsed.sceneType)
        ? parsed.sceneType
        : (rawItems.length > 1 ? 'outfit' : 'flatlay');
      outfitName = String(parsed.outfitName || '').trim();
      if (Array.isArray(parsed.outfitSeasons)) {
        outfitSeasons = VALID_SEASONS.filter(s => parsed.outfitSeasons.includes(s));
      }
      outfitTempRange = normalizeVisionTempRange(parsed.outfitTempRange);
    } else if (parsed.category) {
      // Legacy single-item JSON format compatibility
      rawItems = [parsed];
      sceneType = ['outfit', 'flatlay', 'complex'].includes(parsed.sceneType) ? parsed.sceneType : 'flatlay';
    }
  }

  const normalized = [];
  for (const raw of rawItems) {
    const item = normalizeVisionItem(raw);
    if (!item) continue;
    // Deduplicate overlapping detections of the same category (e.g. mirror reflections or double boxes)
    const isDup = normalized.some(existing =>
      existing.category === item.category &&
      ((existing.box_2d && item.box_2d && boxIoU(existing.box_2d, item.box_2d) > 0.72) ||
        (!existing.box_2d && !item.box_2d && existing.name && existing.name === item.name))
    );
    if (!isDup) normalized.push(item);
  }

  normalized.sort((a, b) => {
    const oa = CATEGORY_SORT_ORDER[a.category] || 9;
    const ob = CATEGORY_SORT_ORDER[b.category] || 9;
    if (oa !== ob) return oa - ob;
    return (a.box_2d?.[0] ?? 500) - (b.box_2d?.[0] ?? 500);
  });

  if (normalized.length > 1 && sceneType === 'flatlay') {
    sceneType = 'outfit';
  }

  return {
    sceneType,
    outfitName,
    outfitSeasons,
    outfitTempRange,
    items: normalized.slice(0, 8),
  };
}

function extractVisionApiError(status, bodyText) {
  let rawMsg = '';
  try {
    const parsed = JSON.parse(bodyText);
    rawMsg = parsed?.error?.message || parsed?.message || '';
  } catch {
    // ignore non-json
  }
  const detail = rawMsg ? `（${rawMsg.slice(0, 140)}）` : '';
  if (status === 400 && /API key|API_KEY/i.test(rawMsg)) return `Gemini API Key 无效，请检查是否完整复制${detail} (400)`;
  if (status === 401) return `API Key 无效或未授权${detail} (401)`;
  if (status === 403) return `API Key 无权限或当前地区/项目未启用 Gemini API${detail} (403)`;
  if (status === 404) return `模型或接口路径不存在，建议切换为 gemini-3.8-flash 并留空代理地址${detail} (404)`;
  if (status === 429) return `API 调用频率或免费额度已达上限，请稍后再试${detail} (429)`;
  if (rawMsg) return `${rawMsg.slice(0, 140)} (${status})`;
  return `请求失败 (HTTP ${status})`;
}

// Optional BYOK Vision LLM enhancement (defaults to Google Gemini; detects single OR multiple garments + tight box_2d)
export async function analyzeWithVisionLLM(imageDataUrl, fileName, apiConfig) {
  if (!apiConfig || !apiConfig.apiKey || !apiConfig.enabled) return null;
  const prompt = `识别图中前景主体穿着或展示的**全部**服饰单品，仅输出合法JSON：
{
  "sceneType": "outfit|flatlay|complex",
  "outfitName": "穿搭简名(单件平铺留空)",
  "outfitSeasons": ["春","夏","秋","冬"中整套穿搭核心适穿季节，1-2个，单件平铺留空数组],
  "outfitTempRange": [最低适穿温度整数, 最高适穿温度整数],
  "items": [{
    "name": "简短中文单品名(如藏蓝圆领短袖T恤)",
    "category": "外套|上装|下装|连衣裙|鞋履|包袋|配饰",
    "subCategory": "具体子品类(如T恤/牛仔裤/运动鞋/夹克)",
    "seasons": ["春","夏","秋","冬"中适配季节],
    "colorName": "中文颜色名",
    "colorHex": "#RRGGBB",
    "pattern": "纯色|条纹|格纹|印花",
    "fabric": "面料",
    "warmth": 1到5整数,
    "silhouette": "slim|regular|oversized",
    "style": "极简通勤|法式松弛|智性学院|日常休闲|轻礼场合",
    "occasions": ["日常通勤","商务会议","周末漫步","约会聚餐","差旅出行"中1-2个],
    "box_2d": [ymin,xmin,ymax,xmax],
    "reason": "12字内版型材质特征"
  }]
}
规则：
1. 全身/半身穿搭必须拆出每件可见单品(如T恤+牛仔裤+鞋子=3项)，绝不漏掉裤子或鞋子。
2. 左右两只鞋合为1项鞋履，box_2d框住整双鞋。
3. 忽略手机/水杯/一次性纸袋/塑料袋/背景杂物/镜中远景反射影。
4. box_2d为0-1000整数[ymin,xmin,ymax,xmax]，紧贴该单品外沿。
5. 整套穿搭的 outfitSeasons 与 outfitTempRange 由最厚的核心外套/上装决定（如羽绒服/棉服/厚大衣必须为["冬"]且低温如[-2,10]，无外套单穿短袖T恤必须为["夏"]如[23,32]），不要被四季通用的牛仔裤/鞋子拉偏。
文件名:${fileName || ''}`;

  const provider = apiConfig.provider || 'gemini';
  const model = (apiConfig.model || (provider === 'gemini' ? 'gemini-3.8-flash' : 'gpt-4o-mini')).trim().replace(/^models\//i, '');
  const mimeMatch = String(imageDataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const base64 = String(imageDataUrl || '').split(',')[1] || '';

  try {
    if (provider === 'gemini') {
      const url = buildVisionGeminiUrl(model, apiConfig.baseUrl);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiConfig.apiKey.trim(),
        },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64 } },
            ],
          }],
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return { ok: false, provider, model, error: extractVisionApiError(res.status, errText) };
      }
      const json = await res.json();
      const text = extractVisionGeminiText(json);
      const parsed = parseLooseJsonPayload(text);
      const normalized = normalizeVisionLLMOutput(parsed);
      return {
        ok: true,
        provider,
        model,
        sceneType: normalized.sceneType,
        outfitName: normalized.outfitName,
        outfitSeasons: normalized.outfitSeasons,
        outfitTempRange: normalized.outfitTempRange,
        items: normalized.items,
        data: normalized.items[0] || parsed,
      };
    }

    const baseUrl = (apiConfig.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiConfig.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        }],
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, provider, model, error: extractVisionApiError(res.status, errText) };
    }
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content || '';
    const parsed = parseLooseJsonPayload(text);
    const normalized = normalizeVisionLLMOutput(parsed);
    return {
      ok: true,
      provider,
      model,
      sceneType: normalized.sceneType,
      outfitName: normalized.outfitName,
      outfitSeasons: normalized.outfitSeasons,
      outfitTempRange: normalized.outfitTempRange,
      items: normalized.items,
      data: normalized.items[0] || parsed,
    };
  } catch (err) {
    return {
      ok: false,
      provider,
      model,
      error: err?.message ? `网络或解析异常：${err.message}` : '网络无法连接模型服务，请检查网络或代理设置',
    };
  }
}

function resolveColorFamilyFromName(colorName, fallbackFamily) {
  const name = String(colorName || '');
  if (!name) return fallbackFamily;
  if (/(藏青|藏蓝|海军蓝|丹宁|牛仔|宝蓝|深蓝|靛蓝)/.test(name)) return '蓝丹宁';
  if (/(卡其|驼|棕|咖|沙|焦糖|栗|燕麦|大地|橄榄|军绿|杏|米棕)/.test(name)) return '大地色';
  if (/(纯白|象牙白|米白|奶白|黑|灰|银|炭黑)/.test(name)) return '中性色';
  if (/(雾霾蓝|天蓝|冰川蓝|浅蓝|鼠尾草|森绿|樱花|干枯玫瑰|粉|薰衣草|莫兰迪)/.test(name)) return '莫兰迪';
  if (/(红|酒红|勃艮第|砖红|黄|姜黄|橙|紫)/.test(name)) return '亮色点缀';
  return fallbackFamily;
}

function resolveLlmColor(colorHex, colorName, fallbackColor) {
  const rgb = hexToRgbTuple(colorHex);
  if (rgb) {
    const matched = matchNamedColor(rgb[0], rgb[1], rgb[2]);
    const finalName = colorName || matched.name;
    return {
      ...matched,
      hex: colorHex.toUpperCase(),
      name: finalName,
      family: resolveColorFamilyFromName(finalName, matched.family),
    };
  }
  if (colorName) {
    const dictHit = COLOR_DICTIONARY.find(c => c.name === colorName || colorName.includes(c.name) || c.name.includes(colorName));
    if (dictHit) {
      const matched = matchNamedColor(dictHit.rgb[0], dictHit.rgb[1], dictHit.rgb[2]);
      return { ...matched, name: colorName, family: resolveColorFamilyFromName(colorName, matched.family) };
    }
    return {
      ...fallbackColor,
      name: colorName,
      family: resolveColorFamilyFromName(colorName, fallbackColor?.family || '中性色'),
    };
  }
  return fallbackColor;
}

function inferShapeFromCategory(category, subCategory = '', name = '') {
  const hay = `${subCategory} ${name}`;
  if (category === '外套') {
    if (/(风衣|大衣|trench|coat)/i.test(hay)) return 'trench';
    if (/(羽绒|棉服|puffer|down)/i.test(hay)) return 'puffer';
    return 'blazer';
  }
  if (category === '上装') {
    if (/(针织|毛衣|羊绒|开衫|knit|sweater)/i.test(hay)) return 'knit';
    if (/(t恤|短袖|tee|polo)/i.test(hay)) return 'tee';
    return 'shirt';
  }
  if (category === '下装') {
    if (/(裙|skirt)/i.test(hay)) return 'skirt';
    if (/(牛仔|丹宁|jeans|denim)/i.test(hay)) return 'jeans';
    return 'trousers';
  }
  if (category === '连衣裙') return 'dress';
  if (category === '鞋履') {
    if (/(运动|板鞋|小白鞋|球鞋|德训|sneaker|trainer)/i.test(hay)) return 'sneaker';
    return 'loafer';
  }
  if (category === '包袋') return 'tote';
  return 'scarf';
}

function buildLlmTopCandidates(category) {
  const alts = {
    '外套': ['上装', '连衣裙'],
    '上装': ['外套', '连衣裙'],
    '下装': ['连衣裙', '外套'],
    '连衣裙': ['上装', '下装'],
    '鞋履': ['配饰', '包袋'],
    '包袋': ['配饰', '鞋履'],
    '配饰': ['包袋', '上装'],
  };
  const [alt1, alt2] = alts[category] || ['上装', '外套'];
  return [
    { category, score: 0.96 },
    { category: alt1, score: 0.14 },
    { category: alt2, score: 0.06 },
  ];
}

export async function recognizeImageItems(fileOrDataUrl, fileName = '', apiConfig = null) {
  const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  const hasVisionLlm = Boolean(apiConfig && apiConfig.apiKey && apiConfig.enabled);
  const loaded = await loadImageFileToPixels(fileOrDataUrl, { eagerAnalyze: !hasVisionLlm });
  const effectiveName = fileName || (fileOrDataUrl && fileOrDataUrl.name) || '';

  try {
    const llmRes = hasVisionLlm
      ? await analyzeWithVisionLLM(loaded.llmImageDataUrl || loaded.getDisplayDataUrl(), effectiveName, apiConfig)
      : null;

    // Path A: Vision LLM succeeded -> instant 4K-native box_2d crop-only (zero local CV & zero cutout CPU overhead!)
    if (llmRes && llmRes.ok && Array.isArray(llmRes.items) && llmRes.items.length > 0) {
      const providerLabel = llmRes.provider === 'gemini' ? `Gemini (${llmRes.model})` : `AI (${llmRes.model})`;
      const totalDetected = llmRes.items.length;
      const isMulti = totalDetected > 1;
      const fallbackColor = matchNamedColor(150, 150, 150);
      const cropSource = loaded.sourceImage || loaded.workCanvas;

      const results = llmRes.items.map((llmItem, idx) => {
        const color = resolveLlmColor(llmItem.colorHex, llmItem.colorName, fallbackColor);
        const shape = inferShapeFromCategory(llmItem.category, llmItem.subCategory, llmItem.name);

        let itemImageDataUrl = '';
        let croppedFromOutfit = false;

        if (llmItem.box_2d && cropSource) {
          itemImageDataUrl = buildGarmentCropDataUrl(cropSource, llmItem.box_2d, MAX_HD_IMAGE_DIM);
          croppedFromOutfit = true;
        } else {
          itemImageDataUrl = loaded.getDisplayDataUrl(MAX_HD_IMAGE_DIM);
        }

        const reasons = [];
        if (isMulti) {
          reasons.push(`${providerLabel} 同图拆出 ${idx + 1}/${totalDetected}`);
        } else {
          reasons.push(`已由 ${providerLabel} 识别`);
        }
        if (llmItem.reason) reasons.push(llmItem.reason);
        reasons.push(`主色「${color.name}」(${color.family}) · ${llmItem.pattern}${llmItem.fabric ? ` · ${llmItem.fabric}` : ''}`);
        if (croppedFromOutfit) reasons.push('超清单品原图裁切');

        return {
          name: llmItem.name || `${color.name}${llmItem.subCategory}`,
          category: llmItem.category,
          subCategory: llmItem.subCategory || llmItem.category,
          topCandidates: buildLlmTopCandidates(llmItem.category),
          seasons: llmItem.seasons,
          color,
          secondaryHex: '',
          pattern: llmItem.pattern,
          fabric: llmItem.fabric || (llmItem.category === '鞋履' || llmItem.category === '包袋' ? '精选牛皮/织物' : '精选面料'),
          warmth: llmItem.warmth,
          silhouette: llmItem.silhouette,
          style: llmItem.style,
          occasions: llmItem.occasions,
          artSpec: {
            shape,
            color: color.hex,
            secondary: '',
            pattern: llmItem.pattern,
          },
          confidence: 96,
          reasons,
          box_2d: llmItem.box_2d || null,
          croppedFromOutfit,
          cutoutReliable: false,
          imageDataUrl: itemImageDataUrl,
          cutoutDataUrl: '',
          useCutout: false,
          engineLabel: `${providerLabel} · 超清单品裁切`,
          llmError: '',
        };
      });

      // Preserve the full HD Look photo (up to 4K) so uploading a Look automatically binds it to the linked Outfit!
      const sourceImageDataUrl = (isMulti || llmRes.sceneType === 'outfit')
        ? loaded.getDisplayDataUrl(MAX_HD_IMAGE_DIM)
        : (loaded.imageDataUrl || '');

      const elapsedMs = Math.round((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0);
      return {
        items: results,
        sceneType: llmRes.sceneType || (isMulti ? 'outfit' : 'flatlay'),
        outfitName: llmRes.outfitName || '',
        outfitSeasons: Array.isArray(llmRes.outfitSeasons) ? llmRes.outfitSeasons : [],
        outfitTempRange: Array.isArray(llmRes.outfitTempRange) ? llmRes.outfitTempRange : null,
        sourceImageDataUrl,
        engineLabel: `${providerLabel} · 超清单品裁切`,
        llmError: '',
        elapsedMs,
      };
    }

    // Path B: Local pixel CV fallback (no API key or API call failed) -> lazily extract pixels only now
    const px = loaded.imageData
      ? { imageData: loaded.imageData, width: loaded.width, height: loaded.height }
      : loaded.getAnalyzePixels();
    const cvResult = analyzeImagePixels(px.imageData.data, px.width, px.height, effectiveName);
    const displayUrl = loaded.imageDataUrl || loaded.getDisplayDataUrl(MAX_HD_IMAGE_DIM);

    if (llmRes && !llmRes.ok) {
      cvResult.reasons.unshift(`外部模型暂未生效（${llmRes.error}），已自动回退本地像素引擎`);
    }

    const singleItem = {
      ...cvResult,
      croppedFromOutfit: false,
      cutoutReliable: false,
      imageDataUrl: displayUrl,
      cutoutDataUrl: '',
      useCutout: false,
      engineLabel: '内置像素视觉引擎',
      llmError: llmRes && !llmRes.ok ? llmRes.error : '',
    };

    const elapsedMs = Math.round((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0);
    return {
      items: [singleItem],
      sceneType: cvResult.cutoutReliable ? 'flatlay' : 'complex',
      outfitName: '',
      outfitSeasons: [],
      outfitTempRange: null,
      sourceImageDataUrl: displayUrl,
      engineLabel: '内置像素视觉引擎',
      llmError: llmRes && !llmRes.ok ? llmRes.error : '',
      elapsedMs,
    };
  } finally {
    if (loaded.release) loaded.release();
  }
}

export async function recognizeImageFile(fileOrDataUrl, fileName = '', apiConfig = null) {
  const res = await recognizeImageItems(fileOrDataUrl, fileName, apiConfig);
  const primary = res.items[0];
  return {
    ...primary,
    items: res.items,
    sceneType: res.sceneType,
    outfitName: res.outfitName,
    outfitSeasons: res.outfitSeasons,
    outfitTempRange: res.outfitTempRange,
    sourceImageDataUrl: res.sourceImageDataUrl,
    elapsedMs: res.elapsedMs,
  };
}

