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

  // Estimate background RGB using trimmed mean (exclude outlier edges)
  let sumR = 0, sumG = 0, sumB = 0, validCount = 0;
  for (const idx of borderSamples) {
    const a = rgba[idx * 4 + 3];
    if (a < 20) continue;
    sumR += rgba[idx * 4];
    sumG += rgba[idx * 4 + 1];
    sumB += rgba[idx * 4 + 2];
    validCount++;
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
      fgCount,
      fgRatio: fgCount / total,
      cutoutReliable: fgCount / total > 0.03,
      alreadyTransparent: true,
    };
  }

  const bgR = sumR / Math.max(1, validCount);
  const bgG = sumG / Math.max(1, validCount);
  const bgB = sumB / Math.max(1, validCount);

  let varSum = 0;
  for (const idx of borderSamples) {
    const d = redmeanDist(rgba[idx * 4], rgba[idx * 4 + 1], rgba[idx * 4 + 2], bgR, bgG, bgB);
    varSum += d;
  }
  const bgSpread = varSum / Math.max(1, validCount);
  const bgThresh = Math.max(28, Math.min(72, 34 + bgSpread * 1.45));

  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const tryPush = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    const p = idx * 4;
    if (rgba[p + 3] < 25) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
      return;
    }
    const d = redmeanDist(rgba[p], rgba[p + 1], rgba[p + 2], bgR, bgG, bgB);
    if (d <= bgThresh) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (const idx of borderSamples) tryPush(idx);

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const x = curr % width;
    const y = (curr - x) / width;
    if (x > 0) tryPush(curr - 1);
    if (x < width - 1) tryPush(curr + 1);
    if (y > 0) tryPush(curr - width);
    if (y < height - 1) tryPush(curr + width);
  }

  const mask = new Uint8Array(total);
  let fgCount = 0;
  for (let i = 0; i < total; i++) {
    if (!isBg[i] && rgba[i * 4 + 3] > 25) {
      mask[i] = 1;
      fgCount++;
    }
  }

  let fgRatio = fgCount / total;
  let cutoutReliable = fgRatio >= 0.03 && fgRatio <= 0.90;

  // Fallback to center ellipse mask if background is complex real-world scenery
  if (!cutoutReliable) {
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

  return { mask, fgCount, fgRatio, cutoutReliable, alreadyTransparent: false };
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

// Browser helpers: load File/DataURL -> resize -> extract pixels -> build cutout PNG
export function loadImageFileToPixels(fileOrDataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxAnalyze = 200;
      const scale = Math.min(1, maxAnalyze / Math.max(img.width, img.height));
      const aw = Math.max(32, Math.round(img.width * scale));
      const ah = Math.max(32, Math.round(img.height * scale));
      const aCanvas = document.createElement('canvas');
      aCanvas.width = aw;
      aCanvas.height = ah;
      const aCtx = aCanvas.getContext('2d');
      aCtx.drawImage(img, 0, 0, aw, ah);
      const imageData = aCtx.getImageData(0, 0, aw, ah);

      // Display-resolution compressed image (max 520px) for storage efficiency
      const maxDisplay = 520;
      const dScale = Math.min(1, maxDisplay / Math.max(img.width, img.height));
      const dw = Math.max(48, Math.round(img.width * dScale));
      const dh = Math.max(48, Math.round(img.height * dScale));
      const dCanvas = document.createElement('canvas');
      dCanvas.width = dw;
      dCanvas.height = dh;
      const dCtx = dCanvas.getContext('2d');
      dCtx.drawImage(img, 0, 0, dw, dh);
      const imageDataUrl = dCanvas.toDataURL('image/png');

      resolve({
        imageData,
        width: aw,
        height: ah,
        imageDataUrl,
        displayCanvas: dCanvas,
        displayWidth: dw,
        displayHeight: dh,
      });
    };
    let objectUrl = '';
    const cleanup = () => {
      if (objectUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        try { URL.revokeObjectURL(objectUrl); } catch { /* ignore */ }
        objectUrl = '';
      }
    };
    const origOnload = img.onload;
    img.onload = () => {
      cleanup();
      origOnload();
    };
    img.onerror = () => {
      cleanup();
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

export function buildCutoutDataUrl(displayCanvas, mask, maskW, maskH) {
  const dw = displayCanvas.width;
  const dh = displayCanvas.height;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = dw;
  outCanvas.height = dh;
  const ctx = outCanvas.getContext('2d');
  ctx.drawImage(displayCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, dw, dh);
  const d = imgData.data;

  for (let y = 0; y < dh; y++) {
    const my = Math.min(maskH - 1, Math.floor((y / dh) * maskH));
    for (let x = 0; x < dw; x++) {
      const mx = Math.min(maskW - 1, Math.floor((x / dw) * maskW));
      const mIdx = my * maskW + mx;
      const p = (y * dw + x) * 4;
      if (!mask[mIdx]) {
        d[p + 3] = 0;
      } else {
        // Soft 1-pixel edge feathering
        const left = mx > 0 ? mask[mIdx - 1] : 0;
        const right = mx < maskW - 1 ? mask[mIdx + 1] : 0;
        const up = my > 0 ? mask[mIdx - maskW] : 0;
        const down = my < maskH - 1 ? mask[mIdx + maskW] : 0;
        const neighbors = left + right + up + down;
        if (neighbors < 4) {
          d[p + 3] = Math.round(d[p + 3] * (0.45 + neighbors * 0.14));
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return outCanvas.toDataURL('image/png');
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

function parseLooseJsonObject(rawText) {
  const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('模型返回内容不是合法 JSON');
  }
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

// Optional BYOK Vision LLM enhancement (defaults to Google Gemini; gracefully returns error detail if unavailable)
export async function analyzeWithVisionLLM(imageDataUrl, fileName, apiConfig) {
  if (!apiConfig || !apiConfig.apiKey || !apiConfig.enabled) return null;
  const prompt = `你是一位专业服装买手与造型师。请仔细观察图片中的主体服饰单品，严格只返回 JSON 对象（不要输出 markdown 代码块或额外解释），字段如下：
{
  "name": "简短优雅的中文单品名（如：燕麦米羊绒开衫、深蓝高腰直筒牛仔裤）",
  "category": "必须是以下之一: 外套, 上装, 下装, 连衣裙, 鞋履, 包袋, 配饰",
  "subCategory": "具体子品类（如：风衣、西装外套、衬衫、针织衫、T恤、阔腿裤、牛仔裤、半身裙、连衣裙、乐福鞋、运动鞋、托特包、围巾）",
  "seasons": ["春", "夏", "秋", "冬" 中的一个或多个],
  "colorName": "准确中文颜色名（如：象牙白、燕麦米、炭黑、藏青、焦糖驼）",
  "colorHex": "主体颜色6位十六进制色值，如 #C7B49B",
  "pattern": "必须是以下之一: 纯色, 条纹, 格纹, 印花",
  "fabric": "推测面料（如：精纺羊毛、纯棉、牛仔丹宁、真丝、羊绒、头层牛皮）",
  "warmth": 1到5整数(1最薄夏季,5最厚严冬),
  "silhouette": "必须是以下之一: slim, regular, oversized",
  "style": "必须是以下之一: 极简通勤, 法式松弛, 智性学院, 日常休闲, 轻礼场合",
  "occasions": ["日常通勤", "商务会议", "周末漫步", "约会聚餐", "差旅出行" 中最适配的1至3个]
}
文件名线索: ${fileName || '未知'}`;

  const provider = apiConfig.provider || 'gemini';
  const model = (apiConfig.model || (provider === 'gemini' ? 'gemini-3.8-flash' : 'gpt-4o-mini')).trim().replace(/^models\//i, '');
  const mimeMatch = String(imageDataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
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
      const data = parseLooseJsonObject(text);
      return { ok: true, provider, model, data };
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
    const data = parseLooseJsonObject(text);
    return { ok: true, provider, model, data };
  } catch (err) {
    return {
      ok: false,
      provider,
      model,
      error: err?.message ? `网络或解析异常：${err.message}` : '网络无法连接模型服务，请检查网络或代理设置',
    };
  }
}

export async function recognizeImageFile(fileOrDataUrl, fileName = '', apiConfig = null) {
  const loaded = await loadImageFileToPixels(fileOrDataUrl);
  const cvResult = analyzeImagePixels(
    loaded.imageData.data,
    loaded.width,
    loaded.height,
    fileName || (fileOrDataUrl && fileOrDataUrl.name) || ''
  );

  let cutoutDataUrl = loaded.imageDataUrl;
  if (cvResult.cutoutReliable && !cvResult.segmentation.alreadyTransparent) {
    cutoutDataUrl = buildCutoutDataUrl(
      loaded.displayCanvas,
      cvResult.segmentation.mask,
      loaded.width,
      loaded.height
    );
  }

  let engineLabel = '内置像素视觉引擎';
  const llmRes = await analyzeWithVisionLLM(loaded.imageDataUrl, fileName, apiConfig);
  const llm = llmRes && llmRes.ok ? llmRes.data : null;
  if (llm && llm.category) {
    const providerLabel = llmRes.provider === 'gemini' ? `Gemini (${llmRes.model})` : `AI (${llmRes.model})`;
    engineLabel = `${providerLabel} + 像素抠图`;
    cvResult.name = llm.name || cvResult.name;
    if (['外套', '上装', '下装', '连衣裙', '鞋履', '包袋', '配饰'].includes(llm.category)) {
      cvResult.category = llm.category;
    }
    if (llm.subCategory) cvResult.subCategory = llm.subCategory;
    if (Array.isArray(llm.seasons)) {
      const validSeasons = llm.seasons.filter(s => ['春', '夏', '秋', '冬'].includes(s));
      if (validSeasons.length > 0) cvResult.seasons = validSeasons;
    }
    if (typeof llm.colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(llm.colorHex.trim())) {
      const hex = llm.colorHex.trim().toUpperCase();
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      const matched = matchNamedColor(r, g, b);
      cvResult.color = {
        ...cvResult.color,
        hex,
        family: matched.family,
        tone: matched.tone,
        name: llm.colorName || matched.name,
      };
    } else if (llm.colorName) {
      cvResult.color.name = llm.colorName;
    }
    if (['纯色', '条纹', '格纹', '印花'].includes(llm.pattern)) cvResult.pattern = llm.pattern;
    if (llm.fabric) cvResult.fabric = llm.fabric;
    if (llm.warmth >= 1 && llm.warmth <= 5) cvResult.warmth = Math.round(llm.warmth);
    if (['slim', 'regular', 'oversized'].includes(llm.silhouette)) cvResult.silhouette = llm.silhouette;
    if (['极简通勤', '法式松弛', '智性学院', '日常休闲', '轻礼场合'].includes(llm.style)) cvResult.style = llm.style;
    if (Array.isArray(llm.occasions)) {
      const validOcc = llm.occasions.filter(o => ['日常通勤', '商务会议', '周末漫步', '约会聚餐', '差旅出行'].includes(o));
      if (validOcc.length > 0) cvResult.occasions = validOcc;
    }
    cvResult.confidence = 96;
    cvResult.reasons.unshift(`已由 ${providerLabel} 完成高精度多模态语义识别`);
  } else if (llmRes && !llmRes.ok) {
    cvResult.reasons.unshift(`外部模型暂未生效（${llmRes.error}），已自动回退本地像素引擎`);
  }

  return {
    ...cvResult,
    imageDataUrl: loaded.imageDataUrl,
    cutoutDataUrl,
    useCutout: cvResult.cutoutReliable,
    engineLabel,
    llmError: llmRes && !llmRes.ok ? llmRes.error : '',
  };
}
