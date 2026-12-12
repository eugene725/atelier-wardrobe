// Zero-dependency browser Notion importer (ZIP with STORE/DEFLATE + CSV/TSV + bilingual column mapping + relation linking)

const NOTION_COLOR_HINTS = [
  { re: /纯白|白色|white/i, name: '纯白', hex: '#F7F7F5', family: '中性色', tone: 'neutral' },
  { re: /象牙|米白|奶白|cream|ivory|off.?white/i, name: '象牙白', hex: '#F2ECE1', family: '中性色', tone: 'neutral' },
  { re: /燕麦|米色|浅杏|oat|beige/i, name: '燕麦米', hex: '#DDD2BF', family: '大地色', tone: 'warm' },
  { re: /卡其|沙色|khaki|sand/i, name: '浅卡其', hex: '#C7B49B', family: '大地色', tone: 'warm' },
  { re: /焦糖|驼色|棕色|咖啡|深咖|棕|camel|brown|caramel|coffee|tan/i, name: '焦糖驼', hex: '#A3663B', family: '大地色', tone: 'warm' },
  { re: /浅灰|银灰|light.?gr[ae]y/i, name: '浅灰', hex: '#C8CACD', family: '中性色', tone: 'neutral' },
  { re: /灰|gr[ae]y/i, name: '高级灰', hex: '#76797E', family: '中性色', tone: 'neutral' },
  { re: /黑|炭黑|black|charcoal/i, name: '炭黑', hex: '#28292D', family: '中性色', tone: 'neutral' },
  { re: /藏青|深蓝|海军蓝|navy/i, name: '藏青', hex: '#263652', family: '蓝丹宁', tone: 'cool' },
  { re: /丹宁|牛仔蓝|denim/i, name: '丹宁蓝', hex: '#4C6B91', family: '蓝丹宁', tone: 'cool' },
  { re: /雾霾蓝|天蓝|浅蓝|蓝|blue|sky/i, name: '雾霾蓝', hex: '#7A96AE', family: '莫兰迪', tone: 'cool' },
  { re: /鼠尾草|豆绿|浅绿|薄荷|sage|mint/i, name: '鼠尾草绿', hex: '#889C87', family: '莫兰迪', tone: 'cool' },
  { re: /橄榄|军绿|olive/i, name: '橄榄绿', hex: '#5D6644', family: '大地色', tone: 'warm' },
  { re: /绿|green|forest/i, name: '森林绿', hex: '#2B4C3B', family: '莫兰迪', tone: 'cool' },
  { re: /粉|玫瑰|pink|rose/i, name: '樱花粉', hex: '#E4B7BE', family: '莫兰迪', tone: 'warm' },
  { re: /酒红|勃艮第|burgundy|wine/i, name: '勃艮第酒红', hex: '#742632', family: '亮色点缀', tone: 'warm' },
  { re: /砖红|红|red|brick/i, name: '砖红', hex: '#9E4238', family: '亮色点缀', tone: 'warm' },
  { re: /黄|姜黄|奶油黄|yellow|mustard/i, name: '奶油黄', hex: '#EFE0A9', family: '亮色点缀', tone: 'warm' },
  { re: /紫|薰衣草|purple|lavender/i, name: '薰衣草紫', hex: '#A594B8', family: '莫兰迪', tone: 'cool' },
];

function stripNotionLinks(val) {
  return String(val || '')
    .replace(/\s*\(https?:\/\/(?:www\.)?notion\.so\/[^)]+\)/gi, '')
    .trim();
}

function splitMultiValues(raw) {
  const cleaned = stripNotionLinks(raw);
  if (!cleaned) return [];
  return cleaned
    .split(/[,，、;；/|]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

function mapCategoryAndSub(rawCat, itemName) {
  const txt = `${rawCat || ''} ${itemName || ''}`.toLowerCase();
  if (/(外套|风衣|大衣|西装|羽绒|夹克|棉服|马甲|coat|jacket|blazer|trench|puffer|outer)/.test(txt)) {
    let sub = '外套';
    if (/风衣|trench/.test(txt)) sub = '风衣';
    else if (/大衣|overcoat|wool/.test(txt)) sub = '羊毛大衣';
    else if (/西装|blazer|suit/.test(txt)) sub = '西装外套';
    else if (/羽绒|棉服|puffer|down/.test(txt)) sub = '羽绒服';
    else if (/夹克|皮衣|jacket/.test(txt)) sub = '夹克';
    return { category: '外套', subCategory: sub, shape: sub === '西装外套' ? 'blazer' : (sub === '羽绒服' ? 'puffer' : 'trench'), defaultWarmth: 4 };
  }
  if (/(连衣裙|吊带裙|长裙|dress|gown)/.test(txt)) {
    return { category: '连衣裙', subCategory: '连衣裙', shape: 'dress', defaultWarmth: 2 };
  }
  if (/(裤|牛仔|阔腿|西裤|短裤|半身裙|半裙|百褶|a字裙|下装|pants|trousers|jeans|skirt|shorts|bottom)/.test(txt)) {
    if (/半身裙|半裙|百褶|a字裙|skirt/.test(txt)) {
      return { category: '下装', subCategory: '半身裙', shape: 'skirt', defaultWarmth: 2 };
    }
    if (/牛仔|jeans|denim/.test(txt)) {
      return { category: '下装', subCategory: '牛仔裤', shape: 'jeans', defaultWarmth: 3 };
    }
    return { category: '下装', subCategory: '西裤', shape: 'trousers', defaultWarmth: 3 };
  }
  if (/(鞋|乐福|运动鞋|德训|小白鞋|靴|高跟|凉鞋|shoe|sneaker|loafer|boot|heel)/.test(txt)) {
    const isSneaker = /运动|德训|小白|跑|sneaker|trainer/.test(txt);
    return { category: '鞋履', subCategory: isSneaker ? '运动鞋' : '乐福鞋', shape: isSneaker ? 'sneaker' : 'loafer', defaultWarmth: 2 };
  }
  if (/(包|托特|手提|斜挎|单肩|双肩|bag|tote|purse|clutch)/.test(txt)) {
    return { category: '包袋', subCategory: '托特包', shape: 'tote', defaultWarmth: 1 };
  }
  if (/(围巾|丝巾|帽|腰带|配饰|首饰|墨镜|scarf|hat|belt|accessory)/.test(txt)) {
    return { category: '配饰', subCategory: '围巾', shape: 'scarf', defaultWarmth: 3 };
  }
  // Default to 上装
  let sub = '衬衫';
  let shape = 'shirt';
  let w = 2;
  if (/针织|毛衣|羊绒|开衫|knit|sweater|cardigan/.test(txt)) { sub = '针织衫'; shape = 'knit'; w = 4; }
  else if (/t恤|短袖|tee|t-shirt|polo/.test(txt)) { sub = 'T恤'; shape = 'tee'; w = 1; }
  return { category: '上装', subCategory: sub, shape, defaultWarmth: w };
}

function mapSeasons(rawSeason, category, warmth) {
  const txt = String(rawSeason || '').trim();
  if (!txt) {
    if (warmth >= 4) return ['秋', '冬'];
    if (category === '连衣裙') return ['春', '夏', '秋'];
    if (category === '包袋') return ['春', '夏', '秋', '冬'];
    return ['春', '秋'];
  }
  if (/四季|全年|all/i.test(txt)) return ['春', '夏', '秋', '冬'];
  const found = [];
  if (/春|spring/i.test(txt)) found.push('春');
  if (/夏|summer/i.test(txt)) found.push('夏');
  if (/秋|autumn|fall/i.test(txt)) found.push('秋');
  if (/冬|winter/i.test(txt)) found.push('冬');
  return found.length ? found : ['春', '秋'];
}

function mapColor(rawColor, itemName) {
  const text = `${rawColor || ''} ${itemName || ''}`;
  for (const h of NOTION_COLOR_HINTS) {
    if (h.re.test(text)) {
      return { name: h.name, hex: h.hex, family: h.family, tone: h.tone };
    }
  }
  return { name: rawColor || '浅卡其', hex: '#C7B49B', family: '大地色', tone: 'warm' };
}

export function parseDelimitedTable(rawText) {
  const text = (rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return [];
  const firstLine = text.split('\n')[0] || '';
  const delimiter = (firstLine.split('\t').length > firstLine.split(',').length) ? '\t' : ',';

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some(cell => cell !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  row.push(field.trim());
  if (row.some(cell => cell !== '')) rows.push(row);
  return rows;
}

function findColIndex(headers, patterns) {
  for (const pat of patterns) {
    const idx = headers.findIndex(h => pat.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function parseNotionCsvAndTsv(rawText, mediaMap = null) {
  const rows = parseDelimitedTable(rawText);
  if (rows.length < 2) {
    return { items: [], outfits: [], tableKind: 'empty' };
  }

  const headers = rows[0].map(h => h.trim());
  const dataRows = rows.slice(1);

  const nameIdx = findColIndex(headers, [/^(名称|单品|单品名称|标题|产品|name|title|item)$/i, /(名称|标题|name|title|item)/i]);
  const catIdx = findColIndex(headers, [/^(分类|品类|类别|类型|category|type)$/i, /(分类|品类|category)/i]);
  const seasonIdx = findColIndex(headers, [/^(季节|适穿季节|season|seasons)$/i, /(季节|season)/i]);
  const colorIdx = findColIndex(headers, [/^(颜色|主色|色系|color|colour)$/i, /(颜色|color)/i]);
  const brandIdx = findColIndex(headers, [/(品牌|brand)/i]);
  const priceIdx = findColIndex(headers, [/(价格|单价|金额|price|cost)/i]);
  const styleIdx = findColIndex(headers, [/(风格|style)/i]);
  const occasionIdx = findColIndex(headers, [/(场合|场景|occasion)/i]);
  const fabricIdx = findColIndex(headers, [/(材质|面料|fabric|material)/i]);
  const wearIdx = findColIndex(headers, [/(穿着|次数|wear)/i]);
  const notesIdx = findColIndex(headers, [/(备注|心得|笔记|notes|remark|desc)/i]);
  const imageIdx = findColIndex(headers, [/(图片|照片|封面|image|photo|cover|files|media)/i]);
  const outfitRelIdx = findColIndex(headers, [/(关联搭配|所属搭配|搭配|outfits?|looks?)/i]);
  const itemRelIdx = findColIndex(headers, [/(包含单品|关联单品|单品列表|items?)/i]);

  // Detect if this table is primarily an Outfits table (has item relation column and no category column)
  const isOutfitTable = itemRelIdx >= 0 && catIdx < 0;
  const nowIso = new Date().toISOString();

  if (isOutfitTable) {
    const outfits = dataRows.map((r, idx) => {
      const name = stripNotionLinks(r[nameIdx >= 0 ? nameIdx : 0]) || `Notion 搭配 ${idx + 1}`;
      const linkedNames = splitMultiValues(r[itemRelIdx]);
      const seasons = mapSeasons(seasonIdx >= 0 ? r[seasonIdx] : '', '', 2);
      const occasion = (occasionIdx >= 0 && r[occasionIdx]) ? stripNotionLinks(r[occasionIdx]) : '日常通勤';
      const style = (styleIdx >= 0 && r[styleIdx]) ? stripNotionLinks(r[styleIdx]) : '极简通勤';
      const notes = notesIdx >= 0 ? stripNotionLinks(r[notesIdx]) : '';
      return {
        id: `notion_outfit_${Date.now().toString(36)}_${idx}`,
        name,
        itemNames: linkedNames,
        itemIds: [],
        seasons,
        occasion,
        style,
        tempRange: seasons.includes('冬') ? [2, 12] : (seasons.includes('夏') ? [22, 31] : [13, 22]),
        rating: 5,
        wearCount: wearIdx >= 0 ? (parseInt(String(r[wearIdx]).replace(/\D/g, ''), 10) || 0) : 0,
        lastWorn: '',
        notes,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });
    return { items: [], outfits, tableKind: 'outfits' };
  }

  const items = [];
  const outfitMap = new Map(); // outfitName -> Set(itemId)

  dataRows.forEach((r, idx) => {
    const rawName = stripNotionLinks(r[nameIdx >= 0 ? nameIdx : 0]);
    if (!rawName) return;

    const rawCat = catIdx >= 0 ? stripNotionLinks(r[catIdx]) : '';
    const mapped = mapCategoryAndSub(rawCat, rawName);
    const color = mapColor(colorIdx >= 0 ? stripNotionLinks(r[colorIdx]) : '', rawName);
    const seasons = mapSeasons(seasonIdx >= 0 ? r[seasonIdx] : '', mapped.category, mapped.defaultWarmth);
    const priceRaw = priceIdx >= 0 ? String(r[priceIdx]).replace(/[^\d.]/g, '') : '';
    const wearRaw = wearIdx >= 0 ? String(r[wearIdx]).replace(/\D/g, '') : '';
    const brand = brandIdx >= 0 ? stripNotionLinks(r[brandIdx]) : '';
    const style = (styleIdx >= 0 && r[styleIdx]) ? stripNotionLinks(r[styleIdx]) : '极简通勤';
    const occasions = occasionIdx >= 0 ? splitMultiValues(r[occasionIdx]) : ['日常通勤', '周末漫步'];
    const fabric = fabricIdx >= 0 ? stripNotionLinks(r[fabricIdx]) : '';
    const notes = notesIdx >= 0 ? stripNotionLinks(r[notesIdx]) : '';

    // Match image in ZIP mediaMap if present
    let imageDataUrl = '';
    if (imageIdx >= 0 && r[imageIdx] && mediaMap) {
      const imgTokens = splitMultiValues(r[imageIdx]);
      for (const tok of imgTokens) {
        const cleanFile = decodeURIComponent(tok.split('/').pop().split('?')[0] || '').toLowerCase();
        if (cleanFile && mediaMap.has(cleanFile)) {
          imageDataUrl = mediaMap.get(cleanFile);
          break;
        }
      }
    }

    const itemId = `notion_item_${Date.now().toString(36)}_${idx}`;
    const itemObj = {
      id: itemId,
      name: rawName,
      category: mapped.category,
      subCategory: mapped.subCategory,
      seasons,
      color,
      secondaryHex: '',
      pattern: /条纹/.test(rawName) ? '条纹' : (/格纹/.test(rawName) ? '格纹' : '纯色'),
      fabric: fabric || '精选面料',
      warmth: mapped.defaultWarmth,
      silhouette: mapped.category === '外套' ? 'oversized' : 'regular',
      style,
      occasions: occasions.length ? occasions : ['日常通勤'],
      brand,
      price: priceRaw ? Math.round(Number(priceRaw)) : 0,
      wearCount: wearRaw ? Number(wearRaw) : 0,
      lastWorn: '',
      artSpec: { shape: mapped.shape, color: color.hex, pattern: /条纹/.test(rawName) ? '条纹' : '纯色' },
      imageDataUrl,
      cutoutDataUrl: '',
      useCutout: false,
      notes: notes || '从 Notion 电子衣橱导入',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    items.push(itemObj);

    if (outfitRelIdx >= 0 && r[outfitRelIdx]) {
      const linkedOutfits = splitMultiValues(r[outfitRelIdx]);
      for (const oName of linkedOutfits) {
        if (!outfitMap.has(oName)) outfitMap.set(oName, new Set());
        outfitMap.get(oName).add(itemId);
      }
    }
  });

  const outfits = [];
  let oIdx = 0;
  for (const [oName, idSet] of outfitMap.entries()) {
    const ids = Array.from(idSet);
    const linked = items.filter(it => ids.includes(it.id));
    const seasonSet = new Set();
    for (const it of linked) for (const s of (it.seasons || [])) seasonSet.add(s);
    const seasons = seasonSet.size ? Array.from(seasonSet) : ['春', '秋'];
    outfits.push({
      id: `notion_outfit_${Date.now().toString(36)}_${oIdx++}`,
      name: oName,
      itemIds: ids,
      seasons,
      occasion: '日常通勤',
      style: linked[0]?.style || '极简通勤',
      tempRange: seasons.includes('冬') ? [2, 12] : (seasons.includes('夏') ? [22, 31] : [13, 22]),
      rating: 5,
      wearCount: 0,
      lastWorn: '',
      notes: '从 Notion 关联列自动构建',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return { items, outfits, tableKind: 'items' };
}

// Pure-JS ZIP extractor supporting STORE (0) and DEFLATE (8 via native DecompressionStream)
async function inflateRawBytes(compressed) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持内置 ZIP 解压，请先解压出 CSV 文件再拖入');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compressed);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

function uint8ToDataUrl(bytes, fileName) {
  const lower = fileName.toLowerCase();
  const mime = lower.endsWith('.png')
    ? 'image/png'
    : (lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}

export async function parseNotionZipFile(file) {
  const buf = await file.arrayBuffer();
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('无法识别的 ZIP 格式');
  }

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const decoder = new TextDecoder('utf-8');

  const csvTexts = [];
  const mediaMap = new Map();
  let ptr = cdOffset;

  for (let e = 0; e < totalEntries; e++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (fileName.endsWith('/')) continue;
    const lower = fileName.toLowerCase();
    const isCsv = lower.endsWith('.csv');
    const isImg = /\.(png|jpe?g|webp)$/i.test(lower);
    if (!isCsv && !isImg) continue;

    // Read from local file header
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;
    const lfNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
    const compSlice = bytes.subarray(dataStart, dataStart + compSize);

    let rawData;
    if (method === 0) rawData = compSlice;
    else if (method === 8) rawData = await inflateRawBytes(compSlice);
    else continue;

    if (isCsv) {
      csvTexts.push(decoder.decode(rawData));
    } else if (isImg) {
      const baseName = fileName.split('/').pop().toLowerCase();
      mediaMap.set(baseName, uint8ToDataUrl(rawData, baseName));
    }
  }

  if (csvTexts.length === 0) {
    throw new Error('ZIP 包内未找到 CSV 表格（请在 Notion 导出时选择 Markdown & CSV）');
  }

  const allItems = [];
  const allOutfits = [];
  const outfitTables = [];

  for (const csv of csvTexts) {
    const parsed = parseNotionCsvAndTsv(csv, mediaMap);
    if (parsed.tableKind === 'outfits') {
      outfitTables.push(...parsed.outfits);
    } else {
      allItems.push(...parsed.items);
      allOutfits.push(...parsed.outfits);
    }
  }

  // Link any standalone outfit tables by item name
  const nameToId = new Map(allItems.map(i => [i.name.toLowerCase(), i.id]));
  for (const ot of outfitTables) {
    const resolvedIds = (ot.itemNames || [])
      .map(n => nameToId.get(n.toLowerCase()))
      .filter(Boolean);
    if (resolvedIds.length > 0) {
      allOutfits.push({
        ...ot,
        itemIds: resolvedIds,
      });
    }
  }

  return { items: allItems, outfits: allOutfits };
}
