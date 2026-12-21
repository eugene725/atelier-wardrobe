import assert from 'node:assert/strict';
import {
  analyzeImagePixels,
  analyzeWithVisionLLM,
  segmentForeground,
  segmentGarmentInBox,
  normalizeBox2d,
  normalizeVisionLLMOutput,
  MAX_HD_IMAGE_DIM,
} from '../src/vision-engine.js';
import { STARTER_ITEMS, STARTER_OUTFITS } from '../src/starter-data.js';
import {
  scoreOutfit,
  generateSmartOutfits,
  planCapsulePacking,
  auditWardrobe,
  simulatePurchase,
  askStylist,
  DEFAULT_AI_CONFIG,
  testAiConnection,
  generateOutfitLookImage,
  LOOK_STYLE_PRESETS,
  LOOK_SCENE_PRESETS,
  LOOK_FRAMING_PRESETS,
  buildLookGenerationPrompt,
  normalizeHunyuanImageUrl,
  resolveEffectiveImageConfig,
} from '../src/ai-engine.js';
import { encodeQrMatrix } from '../src/qrcode.js';
import { parseNotionCsvAndTsv } from '../src/notion-importer.js';
import { mergeWardrobeStates, buildPairingUrl, consumePairingHash, syncWithGitHub } from '../src/github-sync.js';
import {
  batchDeleteItems,
  batchDeleteOutfits,
  batchUpdateItemsMetadata,
  batchUpdateOutfitsMetadata,
  scoreGarmentDuplicate,
  findBestDuplicateItem,
  inferOutfitClimate,
  resolveUploadDraftsCommit,
  toggleOutfitItemLink,
  swapOutfitItem,
  duplicateOutfitRecord,
} from '../src/batch-ops.js';

function createCanvasBuffer(w, h, bgRgb) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = bgRgb[0];
    data[i * 4 + 1] = bgRgb[1];
    data[i * 4 + 2] = bgRgb[2];
    data[i * 4 + 3] = 255;
  }
  return data;
}

function paintRect(data, w, h, x0, y0, x1, y1, rgb) {
  for (let y = Math.max(0, Math.round(y0)); y <= Math.min(h - 1, Math.round(y1)); y++) {
    for (let x = Math.max(0, Math.round(x0)); x <= Math.min(w - 1, Math.round(x1)); x++) {
      const p = (y * w + x) * 4;
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    }
  }
}

function paintTrapezoid(data, w, h, y0, y1, topW, botW, rgb) {
  const cx = w * 0.5;
  for (let y = Math.round(y0); y <= Math.round(y1); y++) {
    const t = (y - y0) / Math.max(1, y1 - y0);
    const hw = (topW + (botW - topW) * t) * 0.5;
    paintRect(data, w, h, cx - hw, y, cx + hw, y, rgb);
  }
}

console.log('--- Running Vision CV Engine Tests ---');

// 1. Jeans with clear leg split
{
  const w = 160, h = 200;
  const buf = createCanvasBuffer(w, h, [245, 243, 238]);
  // Waist & hips
  paintRect(buf, w, h, 46, 24, 114, 88, [76, 107, 145]);
  // Left & right legs separated by center background gap
  paintRect(buf, w, h, 44, 88, 72, 180, [76, 107, 145]);
  paintRect(buf, w, h, 88, 88, 116, 180, [76, 107, 145]);

  const res = analyzeImagePixels(buf, w, h, 'item_01.png');
  assert.equal(res.category, '下装', `Expected 下装 for trouser silhouette, got ${res.category}`);
  assert.equal(res.color.family, '蓝丹宁', `Expected 蓝丹宁, got ${res.color.family}`);
  assert.equal(res.cutoutReliable, true);
  console.log('PASS: Jeans leg-split silhouette + denim color extraction');
}

// 2. Wide sneaker silhouette
{
  const w = 160, h = 160;
  const buf = createCanvasBuffer(w, h, [215, 212, 206]);
  paintRect(buf, w, h, 24, 52, 136, 108, [242, 236, 225]);

  const res = analyzeImagePixels(buf, w, h, 'white_trainer.png');
  assert.equal(res.category, '鞋履', `Expected 鞋履 for wide shoe box, got ${res.category}`);
  assert.equal(res.color.family, '中性色');
  console.log('PASS: Wide sneaker silhouette + neutral ivory detection');
}

// 3. A-line pleated skirt without leg split
{
  const w = 160, h = 200;
  const buf = createCanvasBuffer(w, h, [246, 244, 240]);
  paintTrapezoid(buf, w, h, 35, 172, 50, 114, [136, 156, 135]);

  const res = analyzeImagePixels(buf, w, h, 'sage_skirt.png');
  assert.equal(res.category, '下装', `Expected 下装 for skirt, got ${res.category}`);
  assert.equal(res.subCategory, '半身裙');
  assert.equal(res.color.name, '鼠尾草绿');
  console.log('PASS: A-line skirt trapezoid + sage green detection');
}

// 4. Striped sky-blue shirt with sleeves
{
  const w = 160, h = 200;
  const buf = createCanvasBuffer(w, h, [246, 244, 240]);
  // Sleeves + torso
  paintRect(buf, w, h, 20, 44, 140, 116, [159, 192, 220]);
  paintRect(buf, w, h, 46, 36, 114, 162, [159, 192, 220]);
  // Vertical white stripes inside torso/sleeves
  for (let x = 28; x <= 132; x += 12) {
    const yEnd = (x >= 48 && x <= 112) ? 160 : 114;
    paintRect(buf, w, h, x, 46, x + 2, yEnd, [248, 250, 252]);
  }

  const res = analyzeImagePixels(buf, w, h, 'sky_striped_shirt.png');
  assert.equal(res.category, '上装');
  assert.equal(res.pattern, '条纹', `Expected 条纹, got ${res.pattern}`);
  assert.ok(res.seasons.includes('春') && res.seasons.includes('夏'));
  console.log('PASS: Striped sky-blue shirt pattern + season inference');
}

// 5. Burgundy wool coat
{
  const w = 160, h = 200;
  const buf = createCanvasBuffer(w, h, [246, 244, 240]);
  paintRect(buf, w, h, 18, 30, 142, 120, [116, 38, 50]);
  paintRect(buf, w, h, 42, 24, 118, 180, [116, 38, 50]);

  const res = analyzeImagePixels(buf, w, h, 'burgundy_wool_coat.png');
  assert.equal(res.category, '外套');
  assert.ok(res.seasons.includes('冬'));
  assert.ok(res.warmth >= 4);
  console.log('PASS: Burgundy wool coat outerwear + winter inference');
}

console.log('\n--- Running AI Styling Engine Tests ---');

// 6. Scoring discrimination (neutral/earthy coherent vs clashing/thermal mismatch)
{
  const winterItems = [
    STARTER_ITEMS.find(i => i.id === 'item_puffer_03'),
    STARTER_ITEMS.find(i => i.id === 'item_knit_05'),
    STARTER_ITEMS.find(i => i.id === 'item_trousers_08'),
    STARTER_ITEMS.find(i => i.id === 'item_sneaker_13'),
  ];
  const summerItems = [
    STARTER_ITEMS.find(i => i.id === 'item_tee_06'),
    STARTER_ITEMS.find(i => i.id === 'item_skirt_10'),
    STARTER_ITEMS.find(i => i.id === 'item_sneaker_13'),
  ];
  const winterAt5C = scoreOutfit(winterItems, { temperature: 5, occasion: '日常通勤', wardrobe: STARTER_ITEMS });
  const summerAt5C = scoreOutfit(summerItems, { temperature: 5, occasion: '日常通勤', wardrobe: STARTER_ITEMS });
  assert.ok(winterAt5C.total > summerAt5C.total + 15, `Winter outfit (${winterAt5C.total}) should decisively beat summer outfit (${summerAt5C.total}) at 5C`);
  console.log(`PASS: Thermal scoring (${winterAt5C.total} vs ${summerAt5C.total} at 5C)`);
}

// 7. Smart outfit recommendation constraints
{
  const coldRecs = generateSmartOutfits(STARTER_ITEMS, { temperature: 3, occasion: '日常通勤', limit: 3 });
  assert.equal(coldRecs.length, 3);
  assert.ok(coldRecs[0].items.some(i => i.category === '外套'), '3C recommendation must include outerwear');

  const hotRecs = generateSmartOutfits(STARTER_ITEMS, { temperature: 31, occasion: '周末漫步', limit: 3 });
  assert.ok(hotRecs.length >= 1);
  assert.ok(!hotRecs[0].items.some(i => i.warmth >= 4), '31C recommendation must not include heavy winter gear');

  const dressRecs = generateSmartOutfits(STARTER_ITEMS, { temperature: 18, mustIncludeItemId: 'item_dress_11', limit: 2 });
  assert.ok(dressRecs.length >= 1);
  assert.ok(dressRecs.every(r => r.itemIds.includes('item_dress_11')), 'Must-include filter respected');
  console.log('PASS: Smart recommendation temperature & must-include constraints');
}

// 8. Capsule Travel Packing
{
  const pack = planCapsulePacking(STARTER_ITEMS, { days: 5, tempMin: 10, tempMax: 20, occasion: '差旅出行' });
  assert.ok(pack.capsuleItems.length >= 4 && pack.capsuleItems.length <= 9, `Compact capsule expected, got ${pack.capsuleItems.length}`);
  assert.equal(pack.dailyPlan.length, 5);
  const capsuleIdSet = new Set(pack.capsuleItems.map(i => i.id));
  for (const day of pack.dailyPlan) {
    assert.ok(day.itemIds.every(id => capsuleIdSet.has(id)), 'Every daily item must belong to capsule');
  }
  console.log(`PASS: 5-day capsule packing (${pack.capsuleItems.length} items, ${pack.stats.luggageSavedPct}% saved)`);
}

// 9. Wardrobe Audit & Pre-Purchase Simulator
{
  const audit = auditWardrobe(STARTER_ITEMS, STARTER_OUTFITS);
  assert.ok(audit.underwornItems.some(i => i.id === 'item_dress_11'));
  assert.ok(audit.underwornItems.some(i => i.id === 'item_knit_07'));
  assert.ok(audit.gaps.length >= 1);

  const dupCheck = simulatePurchase(STARTER_ITEMS, {
    name: '黑色羊毛西装外套',
    category: '外套',
    subCategory: '西装外套',
    color: { name: '炭黑', hex: '#28292D', family: '中性色', tone: 'neutral' },
    warmth: 3,
    style: '极简通勤',
  });
  assert.equal(dupCheck.redundancyRisk, '高', 'Duplicate black blazer should flag high redundancy');
  console.log(`PASS: Audit (${audit.underwornItems.length} underworn, ${audit.gaps.length} gaps) & Purchase redundancy detection`);
}

// 10. Natural language stylist router
{
  const chatRes = await askStylist('明天 8 度下雨见客户穿什么？', STARTER_ITEMS, STARTER_OUTFITS);
  assert.ok(chatRes.recommendedOutfits.length >= 1);
  const packChat = await askStylist('帮我规划 4 天差旅打包清单', STARTER_ITEMS, STARTER_OUTFITS);
  assert.ok(packChat.packingResult && packChat.packingResult.dailyPlan.length === 4);
  console.log('PASS: Natural language stylist multi-intent routing');
}

console.log('\n--- Running QR, Notion & Cloud Merge Engine Tests ---');

// 11. ISO/IEC 18004 QR Code Matrix Encoding
{
  const shortUrl = 'https://eugene725.github.io/atelier-wardrobe/#sync=eyJvIjoiZXVnZW5lNzI1In0';
  const matShort = encodeQrMatrix(shortUrl);
  assert.ok(Array.isArray(matShort) && matShort.length >= 21, 'QR matrix should be >= 21x21');
  assert.equal(matShort.length, matShort[0].length, 'QR matrix must be square');
  assert.equal((matShort.length - 17) % 4, 0, 'QR dimension must satisfy 4*version+17');
  // Top-left finder pattern center (3,3) and outer ring (0,0..6) must be dark (1)
  assert.equal(matShort[0][0], 1);
  assert.equal(matShort[3][3], 1);
  assert.equal(matShort[0][6], 1);
  assert.equal(matShort[1][1], 0);
  // Top-right & bottom-left finder centers
  const N = matShort.length;
  assert.equal(matShort[3][N - 4], 1);
  assert.equal(matShort[N - 4][3], 1);

  const longPairingUrl = buildPairingUrl({
    owner: 'eugene725',
    repo: 'atelier-wardrobe-data',
    branch: 'main',
    token: 'demo_pat_for_qr_matrix_unit_test_only_1234567890_abcdefghijklmnopqrstuv',
  });
  const matLong = encodeQrMatrix(longPairingUrl);
  assert.ok(matLong.length >= 37 && (matLong.length - 17) % 4 === 0, `Long pairing URL should encode into higher QR version cleanly, got ${matLong.length}`);
  console.log(`PASS: QR encoder (${N}x${N} short, ${matLong.length}x${matLong.length} token pairing URL)`);
}

// 12. Notion CSV / TSV & Link Stripping + Relations Importer
{
  const sampleCsv = [
    'Name,Category,Color,Season,Brand,Price,Related Outfits,Wear Count',
    '"羊绒高领打底衫 (https://www.notion.so/abcdef123456)",Tops,Oatmeal,"秋, 冬",Theory,¥1680,"通勤极简 Look (https://www.notion.so/look99)",5',
    '"直筒深蓝牛仔裤",Bottoms,Navy,"春, 秋, 冬",COS,890,"通勤极简 Look, 周末出游",8',
  ].join('\n');
  const csvRes = parseNotionCsvAndTsv(sampleCsv);
  assert.equal(csvRes.tableKind, 'items');
  assert.equal(csvRes.items.length, 2);
  assert.equal(csvRes.items[0].name, '羊绒高领打底衫', 'Notion URL suffix must be stripped cleanly');
  assert.equal(csvRes.items[0].category, '上装');
  assert.equal(csvRes.items[1].category, '下装');
  assert.equal(csvRes.outfits.length, 2, 'Should construct 2 linked outfits from relation column');
  assert.equal(csvRes.outfits[0].name, '通勤极简 Look');
  assert.equal(csvRes.outfits[0].itemIds.length, 2);

  const sampleTsv = [
    '搭配名称\t适用场合\t适穿季节\t包含单品',
    '周五晚宴造型\t约会聚会\t春、秋\t羊绒高领打底衫 (https://notion.so/123), 直筒深蓝牛仔裤',
  ].join('\n');
  const tsvRes = parseNotionCsvAndTsv(sampleTsv);
  assert.equal(tsvRes.tableKind, 'outfits');
  assert.equal(tsvRes.outfits.length, 1);
  assert.deepEqual(tsvRes.outfits[0].itemNames, ['羊绒高领打底衫', '直筒深蓝牛仔裤']);
  console.log('PASS: Notion CSV/TSV parser, link stripper & outfit relation linker');
}

// 13. Cloud Bidirectional Merge & Tombstone Conflict Resolution
{
  const localState = {
    updatedAt: '2026-12-12T08:00:00.000Z',
    items: [
      { id: 'item_shared', name: '本地新版风衣', updatedAt: '2026-12-12T08:05:00.000Z' },
      { id: 'item_stale_del', name: '远端已删衬衫', updatedAt: '2026-12-11T10:00:00.000Z' },
      { id: 'item_phone_only', name: '电脑新增大衣', updatedAt: '2026-12-12T07:50:00.000Z' },
    ],
    outfits: [
      { id: 'o_1', name: '通勤Look', itemIds: ['item_shared', 'item_phone_only'], updatedAt: '2026-12-12T08:00:00.000Z' },
    ],
    deletedIds: { item_local_deleted: '2026-12-12T08:01:00.000Z' },
  };
  const remoteState = {
    updatedAt: '2026-12-12T08:03:00.000Z',
    items: [
      { id: 'item_shared', name: '手机旧版风衣', updatedAt: '2026-12-12T07:00:00.000Z' },
      { id: 'item_local_deleted', name: '手机还未删的旧裙子', updatedAt: '2026-12-12T06:00:00.000Z' },
      { id: 'item_mobile_new', name: '手机逛街新买针织', updatedAt: '2026-12-12T08:02:00.000Z' },
    ],
    outfits: [],
    deletedIds: { item_stale_del: '2026-12-12T08:00:00.000Z' },
  };
  const merged = mergeWardrobeStates(localState, remoteState);
  const ids = merged.items.map(i => i.id);
  assert.equal(merged.items.find(i => i.id === 'item_shared').name, '本地新版风衣', 'Newer timestamp wins field merge');
  assert.ok(ids.includes('item_phone_only'), 'Local-only addition survives');
  assert.ok(ids.includes('item_mobile_new'), 'Remote-only addition merges');
  assert.ok(!ids.includes('item_stale_del'), 'Newer remote tombstone deletes older local item');
  assert.ok(!ids.includes('item_local_deleted'), 'Newer local tombstone deletes older remote item');
  console.log('PASS: Bidirectional merge & timestamped tombstone conflict resolution');
}

// 14. Starter Tombstone Purge During Cloud Merge Preserves User/Notion Items
{
  const staleStarterLocal = {
    updatedAt: '2026-12-12T08:00:00.000Z',
    items: [
      ...STARTER_ITEMS.map(it => ({ ...it })),
      { id: 'item_user_notion_1', name: 'Notion 导入亚麻西装', updatedAt: '2026-12-12T08:10:00.000Z' },
    ],
    outfits: [
      ...STARTER_OUTFITS.map(o => ({ ...o })),
    ],
    deletedIds: {},
  };
  const purgeTs = '2026-12-12T09:56:00.000Z';
  const purgedRemote = {
    updatedAt: purgeTs,
    items: [],
    outfits: [],
    deletedIds: Object.fromEntries([
      ...STARTER_ITEMS.map(i => [i.id, purgeTs]),
      ...STARTER_OUTFIT_ID_OR_STARTER(),
    ]),
  };
  function STARTER_OUTFIT_ID_OR_STARTER() {
    return STARTER_OUTFITS.map(o => [o.id, purgeTs]);
  }
  const merged = mergeWardrobeStates(staleStarterLocal, purgedRemote);
  assert.equal(merged.items.length, 1, 'Only user/Notion item remains after starter tombstone merge');
  assert.equal(merged.items[0].id, 'item_user_notion_1');
  assert.equal(merged.outfits.length, 0, 'All starter outfits are purged');
  console.log('PASS: Starter tombstone purge preserves user/Notion items');
}

// 15. Gemini Default Config & Vision LLM JSON Parsing + x-goog-api-key + Thought Filter + URL Normalization
{
  assert.equal(DEFAULT_AI_CONFIG.provider, 'gemini');
  assert.equal(DEFAULT_AI_CONFIG.model, 'gemini-3.8-flash');

  const origFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedHeaders = null;
  let capturedBody = null;
  globalThis.fetch = async (url, opts) => {
    capturedUrl = String(url);
    capturedHeaders = opts.headers;
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [{
            content: {
              parts: [
                { thought: true, text: '先观察图片轮廓和面料细节...' },
                {
                  text: JSON.stringify({
                    name: '燕麦米双面羊毛大衣',
                    category: '外套',
                    subCategory: '羊毛大衣',
                    seasons: ['秋', '冬'],
                    colorName: '燕麦米',
                    colorHex: '#DDD2BF',
                    pattern: '纯色',
                    fabric: '双面羊毛',
                    warmth: 5,
                    silhouette: 'oversized',
                    style: '极简通勤',
                    occasions: ['日常通勤', '商务会议'],
                  }),
                },
              ],
            },
          }],
        };
      },
    };
  };
  try {
    const res = await analyzeWithVisionLLM(
      'data:image/jpeg;base64,AAAA',
      'coat.jpg',
      {
        enabled: true,
        provider: 'gemini',
        model: 'gemini-3.8-flash',
        baseUrl: 'https://proxy.example.com/v1beta/models/gemini-2.5-pro:generateContent',
        apiKey: 'AQ.Ab8_test_key_123',
      }
    );
    assert.equal(res.ok, true);
    assert.equal(res.provider, 'gemini');
    assert.equal(res.data.name, '燕麦米双面羊毛大衣');
    assert.equal(capturedUrl, 'https://proxy.example.com/v1beta/models/gemini-3.8-flash:generateContent');
    assert.equal(capturedHeaders['x-goog-api-key'], 'AQ.Ab8_test_key_123');
    assert.equal(capturedBody.contents[0].parts[1].inline_data.mime_type, 'image/jpeg');
    assert.equal(capturedBody.generationConfig.responseMimeType, 'application/json');
  } finally {
    globalThis.fetch = origFetch;
  }
  console.log('PASS: Gemini Vision LLM AQ. header, thought filter & URL normalization');
}

// 16. Gemini Connection Tester & Grounded Stylist Chat
{
  const origFetch = globalThis.fetch;
  let lastReqBody = null;
  let lastHeaders = null;
  globalThis.fetch = async (_url, opts) => {
    lastHeaders = opts.headers;
    lastReqBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [{
            content: {
              parts: [
                { thought: true, text: 'Checking user items...' },
                { text: '建议内搭针织配直筒西裤，冷暖层次利落。' },
              ],
            },
          }],
        };
      },
    };
  };
  try {
    const conn = await testAiConnection({ provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'AQ.Ab8_test_key_123' });
    assert.equal(conn.ok, true);
    assert.equal(conn.provider, 'gemini');
    assert.equal(lastHeaders['x-goog-api-key'], 'AQ.Ab8_test_key_123');

    const stylistRes = await askStylist(
      '明天 10 度通勤穿什么？',
      STARTER_ITEMS,
      STARTER_OUTFITS,
      { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'AQ.Ab8_test_key_123' }
    );
    assert.equal(stylistRes.aiPowered, true);
    assert.equal(stylistRes.aiModel, 'gemini-3.8-flash');
    assert.equal(stylistRes.replyText, '建议内搭针织配直筒西裤，冷暖层次利落。');
    assert.ok(lastReqBody.system_instruction?.parts?.[0]?.text.includes('素衣顾问'));
  } finally {
    globalThis.fetch = origFetch;
  }
  console.log('PASS: Gemini connection test & grounded stylist with AQ. header');
}

// 17. QR Pairing URL Carries Optional Gemini Config Roundtrip
{
  const pairingUrl = buildPairingUrl(
    { owner: 'eugene725', repo: 'atelier-wardrobe-data', branch: 'main', token: 'demo_gh_token_12345' },
    'https://eugene725.github.io/atelier-wardrobe/',
    { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', baseUrl: '', apiKey: 'AQ.demo_gemini_key_67890' }
  );
  const hash = pairingUrl.slice(pairingUrl.indexOf('#'));
  const origWindow = globalThis.window;
  globalThis.window = {
    location: { hash, pathname: '/atelier-wardrobe/', search: '' },
    history: { replaceState() {} },
  };
  try {
    const parsed = consumePairingHash();
    assert.equal(parsed.owner, 'eugene725');
    assert.equal(parsed.token, 'demo_gh_token_12345');
    assert.equal(parsed.apiConfig.provider, 'gemini');
    assert.equal(parsed.apiConfig.model, 'gemini-3.8-flash');
    assert.equal(parsed.apiConfig.apiKey, 'AQ.demo_gemini_key_67890');
  } finally {
    globalThis.window = origWindow;
  }
  console.log('PASS: QR pairing URL embeds & decodes Gemini config cleanly');
}

// 18. GitHub Sync Cache-Busting, 409 Conflict Recovery & No-Op Commit Skip
{
  const origFetch = globalThis.fetch;
  let getCount = 0;
  let putCount = 0;
  const remoteShas = ['sha_v1', 'sha_v2', 'sha_v3'];
  const remoteBase = {
    schemaVersion: 2,
    updatedAt: '2026-12-12T10:00:00.000Z',
    items: [{ id: 'item_remote_1', name: '米白风衣', createdAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T10:00:00.000Z' }],
    outfits: [],
    deletedIds: {},
  };
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    assert.equal(opts.cache, 'no-store', 'GitHub API fetch must disable browser cache');
    if (!opts.method || opts.method === 'GET') {
      assert.ok(u.includes('&_t='), 'GET wardrobe.json must carry cache-busting timestamp');
      const sha = remoteShas[Math.min(getCount, remoteShas.length - 1)];
      getCount++;
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            sha,
            content: Buffer.from(JSON.stringify(remoteBase)).toString('base64'),
          };
        },
      };
    }
    putCount++;
    // Simulate two 409 conflicts before succeeding on the 3rd attempt
    if (putCount <= 2) {
      return {
        ok: false,
        status: 409,
        async json() { return { message: 'wardrobe.json does not match sha' }; },
      };
    }
    return {
      ok: true,
      status: 200,
      async json() { return { content: { sha: 'sha_v4' } }; },
    };
  };
  try {
    const syncCfg = { enabled: true, owner: 'eugene725', repo: 'atelier-wardrobe-data', branch: 'main', token: 'demo_pat' };
    // Case A: local has a new item -> should retry past two 409s and succeed on 3rd PUT
    const res = await syncWithGitHub(
      {
        items: [{ id: 'item_local_2', name: '焦糖羊绒衫', createdAt: '2026-12-12T11:00:00.000Z', updatedAt: '2026-12-12T11:00:00.000Z' }],
        outfits: [],
        deletedIds: {},
      },
      syncCfg
    );
    assert.equal(res.status, 'synced');
    assert.equal(res.sha, 'sha_v4');
    assert.equal(putCount, 3);
    assert.equal(getCount, 3);
    assert.equal(res.merged.items.length, 2);

    // Case B: local matches remote exactly -> should skip redundant PUT completely
    const prevPuts = putCount;
    const noopRes = await syncWithGitHub(
      { items: remoteBase.items, outfits: [], deletedIds: {} },
      syncCfg
    );
    assert.equal(noopRes.status, 'synced');
    assert.equal(putCount, prevPuts, 'Unchanged state should not issue a redundant PUT commit');
  } finally {
    globalThis.fetch = origFetch;
  }
  console.log('PASS: GitHub sync cache-busting, multi-409 recovery & no-op commit skip');
}

// 19. Multi-Item Outfit Vision LLM Parsing, box_2d Normalization, Sorting & Duplicate IoU Suppression
{
  assert.deepEqual(normalizeBox2d([0.22, 0.37, 0.48, 0.62]), [220, 370, 480, 620], '0..1 float boxes auto-scale to 0..1000');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                sceneType: 'outfit',
                outfitName: '藏蓝T恤浅蓝牛仔清爽日常Look',
                items: [
                  {
                    name: '白色极简低帮板鞋',
                    category: '鞋履',
                    subCategory: '运动鞋',
                    seasons: ['春', '夏', '秋', '冬'],
                    colorName: '纯白',
                    colorHex: '#F2F2EE',
                    pattern: '纯色',
                    fabric: '头层牛皮',
                    warmth: 2,
                    silhouette: 'regular',
                    style: '日常休闲',
                    occasions: ['周末漫步', '日常通勤'],
                    box_2d: [740, 440, 830, 635],
                    reason: '洁白圆头低帮休闲板鞋',
                  },
                  {
                    name: '浅蓝水洗直筒牛仔裤',
                    category: '下装',
                    subCategory: '牛仔裤',
                    seasons: ['春', '夏', '秋', '冬'],
                    colorName: '浅丹宁蓝',
                    colorHex: '#9BA9B8',
                    pattern: '纯色',
                    fabric: '水洗丹宁',
                    warmth: 3,
                    silhouette: 'regular',
                    style: '日常休闲',
                    occasions: ['日常通勤', '周末漫步'],
                    box_2d: [465, 410, 765, 620],
                    reason: '浅色做旧直筒牛仔长裤',
                  },
                  {
                    name: '藏蓝圆领纯棉短袖T恤',
                    category: '上装',
                    subCategory: 'T恤',
                    seasons: ['夏', '春'],
                    colorName: '藏青',
                    colorHex: '#212B40',
                    pattern: '纯色',
                    fabric: '精梳纯棉',
                    warmth: 1,
                    silhouette: 'regular',
                    style: '日常休闲',
                    occasions: ['日常通勤', '周末漫步'],
                    box_2d: [220, 375, 485, 625],
                    reason: '合身纯色藏青短袖棉T',
                  },
                  // Intentional near-duplicate detection of same T-shirt (should be deduplicated by IoU > 0.72)
                  {
                    name: '藏青短袖T恤（重复框）',
                    category: '上装',
                    subCategory: 'T恤',
                    seasons: ['夏'],
                    colorName: '藏青',
                    colorHex: '#212B40',
                    box_2d: [225, 380, 480, 620],
                  },
                ],
              }),
            }],
          },
        }],
      };
    },
  });
  try {
    const res = await analyzeWithVisionLLM(
      'data:image/jpeg;base64,AAAA',
      'elevator_selfie.jpg',
      { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'AQ.test_key' }
    );
    assert.equal(res.ok, true);
    assert.equal(res.sceneType, 'outfit');
    assert.equal(res.outfitName, '藏蓝T恤浅蓝牛仔清爽日常Look');
    assert.equal(res.items.length, 3, 'Should keep 3 distinct items (T-shirt, jeans, sneakers) and deduplicate overlap');
    assert.deepEqual(res.items.map(i => i.category), ['上装', '下装', '鞋履'], 'Items must be ordered top-to-bottom');
    assert.deepEqual(res.items[0].box_2d, [220, 375, 485, 625]);
    assert.equal(res.data.name, '藏蓝圆领纯棉短袖T恤', 'Primary .data stays backward compatible');
  } finally {
    globalThis.fetch = origFetch;
  }
  const legacySingle = normalizeVisionLLMOutput({ name: '米白衬衫', category: '上装' });
  assert.equal(legacySingle.items.length, 1);
  console.log('PASS: Multi-item outfit Vision LLM extraction, sorting & duplicate IoU suppression');
}

// 20. Garment-Aware Box Cutout (Single Garment + 2-Shoe Pair on Multi-Color Background)
{
  // A. Navy T-shirt on complex multi-tone elevator background (wood left/right, dark frame, light floor)
  const w = 140, h = 160;
  const buf = createCanvasBuffer(w, h, [168, 146, 128]); // Wood wall
  paintRect(buf, w, h, 0, 0, 26, h - 1, [62, 64, 68]); // Left metal frame
  paintRect(buf, w, h, 114, 0, w - 1, h - 1, [62, 64, 68]); // Right metal frame
  paintRect(buf, w, h, 26, 128, 114, h - 1, [225, 210, 185]); // Light floor / pants below
  // Navy T-shirt strictly inside inner box (30..110, 26..126)
  paintRect(buf, w, h, 34, 34, 106, 72, [28, 40, 66]); // Sleeves
  paintRect(buf, w, h, 46, 30, 94, 122, [28, 40, 66]); // Torso

  const resTop = segmentGarmentInBox(buf, w, h, { x0: 30, y0: 26, x1: 110, y1: 126 }, { targetRgb: [28, 40, 66], category: '上装' });
  assert.equal(resTop.cutoutReliable, true, 'T-shirt in box should produce reliable cutout');
  assert.equal(resTop.outerBorderTouch, 0, 'Cutout must not leak to outer frame border');
  assert.equal(resTop.mask[75 * w + 70], 1, 'Center of T-shirt must be foreground');
  assert.equal(resTop.mask[10 * w + 10], 0, 'Outer metal frame must be transparent');
  assert.equal(resTop.mask[145 * w + 70], 0, 'Bottom background below hem must be transparent');

  // B. Pair of white sneakers on dark + beige checkered elevator floor (must preserve BOTH shoes!)
  const sw = 140, sh = 90;
  const sbuf = createCanvasBuffer(sw, sh, [34, 34, 36]); // Dark baseboard
  paintRect(sbuf, sw, sh, 0, 52, sw - 1, sh - 1, [196, 174, 146]); // Beige floor tile
  paintRect(sbuf, sw, sh, 56, 48, 84, sh - 1, [30, 30, 34]); // Center dark tile stripe
  paintRect(sbuf, sw, sh, 28, 22, 56, 66, [242, 242, 238]); // Left white sneaker
  paintRect(sbuf, sw, sh, 84, 22, 112, 66, [242, 242, 238]); // Right white sneaker

  const resShoes = segmentGarmentInBox(sbuf, sw, sh, { x0: 22, y0: 16, x1: 118, y1: 72 }, { targetRgb: [242, 242, 238], category: '鞋履' });
  assert.equal(resShoes.cutoutReliable, true, 'Sneaker pair in box should produce reliable cutout');
  assert.equal(resShoes.mask[44 * sw + 42], 1, 'Left sneaker center must be kept');
  assert.equal(resShoes.mask[44 * sw + 98], 1, 'Right sneaker center must be kept');
  assert.equal(resShoes.mask[44 * sw + 70], 0, 'Dark floor gap between shoes must be removed');
  console.log('PASS: Garment-aware OKLab box cutout isolates T-shirt & dual-component sneaker pair cleanly');
}

// 21. Complex Multi-Zone Background Rejection Without Box (Prevents Mangled Elevator Cutouts)
{
  const w = 160, h = 200;
  const buf = createCanvasBuffer(w, h, [160, 140, 122]); // Wood
  paintRect(buf, w, h, 0, 0, 36, h - 1, [50, 52, 56]); // Dark left elevator frame
  paintRect(buf, w, h, 124, 0, w - 1, h - 1, [90, 94, 98]); // Metallic right door
  paintRect(buf, w, h, 36, 0, 124, 42, [238, 240, 242]); // Bright ceiling
  paintRect(buf, w, h, 36, 152, 124, h - 1, [26, 26, 28]); // Dark floor border
  paintRect(buf, w, h, 62, 56, 98, 145, [30, 42, 68]); // Person in center

  const seg = segmentForeground(buf, w, h);
  assert.equal(seg.cutoutReliable, false, 'Chaotic real-world scenery without box_2d must reject unreliable flood-fill cutout');
  console.log('PASS: Chaotic real-world background safely rejects unreliable full-frame cutout');
}

// 22. 4K Ultra-HD Constant & GitHub Sync Outfit Look Upload / Replacement / Hydration
{
  assert.equal(MAX_HD_IMAGE_DIM, 3840, 'Default max HD image dimension must be 4K (3840px)');

  const origFetch = globalThis.fetch;
  const uploadedPaths = [];
  let savedWardrobeDoc = null;
  const imgCache = new Map();

  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (!opts?.method || opts.method === 'GET') {
      if (u.includes('contents/wardrobe.json')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              sha: 'sha_outfits_1',
              content: Buffer.from(JSON.stringify({
                schemaVersion: 2,
                updatedAt: '2026-12-12T10:00:00.000Z',
                items: [{ id: 'it_1', name: '藏青T恤', createdAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T10:00:00.000Z' }],
                outfits: [],
                deletedIds: {},
              })).toString('base64'),
            };
          },
        };
      }
      return { ok: false, status: 404, async json() { return {}; } };
    }
    const body = JSON.parse(opts.body);
    if (u.includes('contents/images/outfits/')) {
      const p = u.split('contents/')[1].split('?')[0];
      uploadedPaths.push(p);
      return { ok: true, status: 201, async json() { return { content: { sha: 'sha_img' } }; } };
    }
    if (u.includes('contents/wardrobe.json')) {
      savedWardrobeDoc = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
      return { ok: true, status: 200, async json() { return { content: { sha: 'sha_outfits_2' } }; } };
    }
    return { ok: true, status: 200, async json() { return {}; } };
  };

  try {
    const syncCfg = { enabled: true, owner: 'eugene725', repo: 'atelier-wardrobe-data', branch: 'main', token: 'demo_pat' };
    const lookDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const res1 = await syncWithGitHub(
      {
        items: [{ id: 'it_1', name: '藏青T恤', createdAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T10:00:00.000Z' }],
        outfits: [{
          id: 'out_look_1',
          name: '极简都市Look',
          itemIds: ['it_1'],
          imageDataUrl: lookDataUrl,
          aiGeneratedLook: true,
          createdAt: '2026-12-12T11:00:00.000Z',
          updatedAt: '2026-12-12T11:00:00.000Z',
        }],
        deletedIds: {},
      },
      syncCfg,
      { get: async (k) => imgCache.get(k), set: async (k, v) => imgCache.set(k, v) }
    );
    assert.equal(uploadedPaths[0], 'images/outfits/out_look_1.jpg');
    assert.equal(savedWardrobeDoc.outfits[0].imagePath, 'images/outfits/out_look_1.jpg');
    assert.equal(savedWardrobeDoc.outfits[0].imageDataUrl, undefined, 'Base64 must be stripped from cloud wardrobe.json');
    assert.equal(res1.merged.outfits[0].imageDataUrl, lookDataUrl, 'Local merged outfit must stay hydrated');

    // Replacement with imageDirty must upload to a fresh versioned path to bust cross-device cache
    const lookDataUrl2 = 'data:image/png;base64,iVBORw0KGgo=';
    await syncWithGitHub(
      {
        items: [{ id: 'it_1', name: '藏青T恤', createdAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T10:00:00.000Z' }],
        outfits: [{
          id: 'out_look_1',
          name: '极简都市Look',
          itemIds: ['it_1'],
          imagePath: 'images/outfits/out_look_1.jpg',
          imageDataUrl: lookDataUrl2,
          imageDirty: true,
          createdAt: '2026-12-12T11:00:00.000Z',
          updatedAt: '2026-12-12T12:00:00.000Z',
        }],
        deletedIds: {},
      },
      syncCfg,
      { get: async (k) => imgCache.get(k), set: async (k, v) => imgCache.set(k, v) }
    );
    assert.ok(uploadedPaths[1].startsWith('images/outfits/out_look_1_') && uploadedPaths[1].endsWith('.png'), 'Dirty replacement must write versioned path');
    assert.equal(savedWardrobeDoc.outfits[0].imageDirty, undefined, 'imageDirty flag must be stripped from cloud wardrobe.json');
  } finally {
    globalThis.fetch = origFetch;
  }
  console.log('PASS: 4K constant & GitHub outfit Look sync, versioned replacement & hydration');
}

// 23. Gemini AI Lookbook Generator Request Shape & Automatic Model Fallback
{
  const origFetch = globalThis.fetch;
  const calledUrls = [];
  let lastReqBody = null;

  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    calledUrls.push(u);
    if (u.includes('/models?')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            models: [
              { name: 'models/gemini-2.5-flash-image', supportedGenerationMethods: ['generateContent'] },
              { name: 'models/gemini-2.5-flash-image-preview', supportedGenerationMethods: ['generateContent'] },
            ],
          };
        },
      };
    }
    lastReqBody = JSON.parse(opts.body);
    // Simulate first model returning 404 so generator falls back to the second image model
    if (u.includes('gemini-2.5-flash-image:generateContent')) {
      return { ok: false, status: 404, async json() { return { error: { message: 'Model not found' } }; } };
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [{
            content: {
              parts: [
                { text: 'Minimalist menswear lookbook generated' },
                { inlineData: { mimeType: 'image/jpeg', data: '/9j/4AAQSkZJRgABAQ==' } },
              ],
            },
          }],
        };
      },
    };
  };

  try {
    const out = await generateOutfitLookImage(
      { name: '藏青T恤浅蓝牛仔清爽日常Look', style: '极简通勤', occasion: '周末漫步' },
      [
        { name: '藏青短袖T恤', category: '上装', subCategory: 'T恤', color: { name: '藏青' }, fabric: '纯棉', imageDataUrl: 'data:image/jpeg;base64,AAAA' },
        { name: '浅蓝直筒牛仔裤', category: '下装', subCategory: '牛仔裤', color: { name: '浅蓝' }, fabric: '丹宁', imageDataUrl: 'data:image/png;base64,BBBB' },
      ],
      { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'AQ.demo_key' }
    );
    assert.equal(out.ok, true);
    assert.equal(out.model, 'gemini-2.5-flash-image-preview', 'Should fall back to next available image model');
    assert.ok(out.dataUrl.startsWith('data:image/jpeg;base64,'), 'Should return valid image data URL');
    assert.deepEqual(lastReqBody.generationConfig.responseModalities, ['IMAGE', 'TEXT']);
    const inlineParts = lastReqBody.contents[0].parts.filter(p => p.inline_data);
    assert.equal(inlineParts.length, 2, 'Should attach garment reference images');
  } finally {
    globalThis.fetch = origFetch;
  }
  console.log('PASS: Gemini AI Lookbook generator attaches garment references & handles model fallback');
}

// 24. Look Generation Style / Scene / Framing Options & Custom Prompt Builder
{
  assert.ok(LOOK_STYLE_PRESETS.length >= 5, 'Should offer at least 5 Look style presets');
  assert.ok(LOOK_SCENE_PRESETS.length >= 4, 'Should offer at least 4 Look scene presets');
  assert.ok(LOOK_FRAMING_PRESETS.length >= 3, 'Should offer at least 3 Look framing presets');

  const prompt = buildLookGenerationPrompt(
    { name: '秋日静奢通勤', style: '老钱静奢', occasion: '商务会议' },
    [
      { name: '燕麦羊绒针织衫', category: '上装', color: { name: '燕麦色' }, fabric: '羊绒', silhouette: 'regular' },
      { name: '炭灰羊毛西裤', category: '下装', color: { name: '深炭灰' }, fabric: '精纺羊毛', silhouette: 'slim' },
    ],
    {
      stylePreset: 'old_money',
      scenePreset: 'urban_street',
      framingPreset: 'three_quarter',
      customPrompt: '背黑色极简托特包',
    }
  );
  assert.ok(prompt.includes('Quiet luxury old-money'), 'Should inject selected style preset');
  assert.ok(prompt.includes('urban street'), 'Should inject selected scene preset');
  assert.ok(prompt.includes('Three-quarter length'), 'Should inject selected framing preset');
  assert.ok(prompt.includes('背黑色极简托特包'), 'Should inject custom styling direction');
  console.log('PASS: Look generation style/scene/framing options & custom prompt builder');
}

// 25. Tencent Hunyuan Hy-Image-3.5-preview TokenHub Integration & QR Pairing Roundtrip
{
  assert.equal(
    normalizeHunyuanImageUrl('', 'hy-image-v3.5-preview'),
    'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image/v35-generation'
  );
  assert.equal(
    normalizeHunyuanImageUrl('https://my-proxy.workers.dev/', 'hy-image-v3.5-preview'),
    'https://my-proxy.workers.dev/v1/wand/hunyuan-image/v35-generation'
  );
  assert.equal(
    normalizeHunyuanImageUrl('', 'hy-image-v3'),
    'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image/v3-generation'
  );

  // resolveEffectiveImageConfig prefers dedicated Hunyuan key over Gemini vision key
  const effHunyuan = resolveEffectiveImageConfig(
    { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'AQ.demo_gemini' },
    { provider: 'hunyuan_v35', model: 'hy-image-v3.5-preview', apiKey: 'sk-demo_hunyuan_key', resolution: '2k' }
  );
  assert.equal(effHunyuan.provider, 'hunyuan_v35');
  assert.equal(effHunyuan.apiKey, 'sk-demo_hunyuan_key');

  const effFallback = resolveEffectiveImageConfig(
    { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'AQ.demo_gemini' },
    { provider: 'hunyuan_v35', model: 'hy-image-v3.5-preview', apiKey: '', resolution: '2k' }
  );
  assert.equal(effFallback.provider, 'gemini');

  const origFetch = globalThis.fetch;
  let capturedPostUrl = '';
  let capturedAuth = '';
  let capturedBody = null;
  let capturedGetUrl = '';
  const fakeCosUrl = 'https://aigc-output-image-file-123.cos.ap-guangzhou.myqcloud.com/look_test.jpg?sign=abc';
  const fakeJpegBytes = new Uint8Array(128);
  fakeJpegBytes[0] = 0xff;
  fakeJpegBytes[1] = 0xd8;

  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (opts?.method === 'POST') {
      capturedPostUrl = u;
      capturedAuth = opts.headers?.Authorization || '';
      capturedBody = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            choices: [{ finish_reason: 'stop', delta: { image: { url: fakeCosUrl } } }],
            tokenhub_usage: { total_tokens: 1500 },
          };
        },
      };
    }
    capturedGetUrl = u;
    return {
      ok: true,
      status: 200,
      async blob() {
        return new Blob([fakeJpegBytes], { type: 'image/jpeg' });
      },
    };
  };

  try {
    const out = await generateOutfitLookImage(
      { name: '极简都市通勤Look', style: '极简通勤', occasion: '日常通勤' },
      [
        { name: '藏青短袖T恤', category: '上装', color: { name: '藏青' }, fabric: '纯棉', imageDataUrl: 'data:image/jpeg;base64,AAAA' },
        { name: '浅蓝直筒牛仔裤', category: '下装', color: { name: '浅蓝' }, fabric: '丹宁', imageDataUrl: 'data:image/jpeg;base64,BBBB' },
      ],
      { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'AQ.demo_gemini' },
      { stylePreset: 'minimal_editorial', scenePreset: 'studio_soft', framingPreset: 'full_body' },
      { provider: 'hunyuan_v35', model: 'hy-image-v3.5-preview', apiKey: 'sk-demo_hunyuan_key', baseUrl: '', resolution: '2k' }
    );
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'hunyuan_v35');
    assert.equal(out.model, 'hy-image-v3.5-preview');
    assert.equal(out.tokensUsed, 1500);
    assert.ok(out.dataUrl.startsWith('data:image/jpeg;base64,'));
    assert.equal(capturedPostUrl, 'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image/v35-generation');
    assert.equal(capturedAuth, 'Bearer sk-demo_hunyuan_key');
    assert.equal(capturedBody.model, 'hy-image-v3.5-preview');
    assert.equal(capturedBody.size, '1536x2048');
    const contentParts = capturedBody.messages[0].content;
    assert.equal(contentParts[0].type, 'text');
    assert.equal(contentParts.filter(p => p.type === 'image_url').length, 2, 'Should pass garment reference photos as image_url parts');
    assert.ok(
      capturedGetUrl.includes('/proxy-image?url=') && capturedGetUrl.includes(encodeURIComponent(fakeCosUrl)),
      'Should download temporary COS image URL via Worker /proxy-image to bypass browser CORS'
    );
  } finally {
    globalThis.fetch = origFetch;
  }

  // QR pairing roundtrip with both Gemini vision config & Hunyuan image config
  const pairingUrl = buildPairingUrl(
    { owner: 'eugene725', repo: 'atelier-wardrobe-data', branch: 'main', token: 'demo_gh_token' },
    'https://eugene725.github.io/atelier-wardrobe/',
    { enabled: true, provider: 'gemini', model: 'gemini-3.8-flash', baseUrl: '', apiKey: 'AQ.demo_gemini' },
    { provider: 'hunyuan_v35', model: 'hy-image-v3.5-preview', baseUrl: 'https://demo.workers.dev', apiKey: 'sk-demo_hunyuan_key', resolution: '2k' }
  );
  const hash = pairingUrl.slice(pairingUrl.indexOf('#'));
  const origWindow = globalThis.window;
  globalThis.window = {
    location: { hash, pathname: '/atelier-wardrobe/', search: '' },
    history: { replaceState() {} },
  };
  try {
    const parsed = consumePairingHash();
    assert.equal(parsed.apiConfig.apiKey, 'AQ.demo_gemini');
    assert.equal(parsed.imageApiConfig.provider, 'hunyuan_v35');
    assert.equal(parsed.imageApiConfig.model, 'hy-image-v3.5-preview');
    assert.equal(parsed.imageApiConfig.apiKey, 'sk-demo_hunyuan_key');
    assert.equal(parsed.imageApiConfig.baseUrl, 'https://demo.workers.dev');
    assert.equal(parsed.imageApiConfig.resolution, '2k');
  } finally {
    globalThis.window = origWindow;
  }
  console.log('PASS: Tencent Hunyuan Hy-Image-3.5-preview TokenHub integration & QR pairing roundtrip');
}

// 26. Cloudflare Worker CORS Proxy (Health, Allowlisted COS Download, TokenHub Forward & Host Blocking)
{
  const workerMod = await import('../cf-worker/src/index.js');
  const worker = workerMod.default;
  const origFetch = globalThis.fetch;
  let lastUpstreamUrl = '';
  let lastUpstreamAuth = '';

  globalThis.fetch = async (url, opts) => {
    lastUpstreamUrl = String(url);
    lastUpstreamAuth = opts?.headers?.Authorization || '';
    if (lastUpstreamUrl.includes('myqcloud.com')) {
      return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    }
    return new Response(JSON.stringify({ choices: [{ delta: { image: { url: 'https://demo.cos.ap-guangzhou.myqcloud.com/a.jpg' } } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    // Preflight OPTIONS
    const optRes = await worker.fetch(new Request('https://proxy.workers.dev/v1/wand/hunyuan-image/v35-generation', { method: 'OPTIONS' }));
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('Access-Control-Allow-Origin'), '*');

    // Health check
    const healthRes = await worker.fetch(new Request('https://proxy.workers.dev/', { method: 'GET' }));
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    // Allowlisted COS image download
    const cosUrl = 'https://aigc-output-123.cos.ap-guangzhou.myqcloud.com/look.jpg?sign=1';
    const imgRes = await worker.fetch(new Request(`https://proxy.workers.dev/proxy-image?url=${encodeURIComponent(cosUrl)}`, { method: 'GET' }));
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(lastUpstreamUrl, cosUrl);

    // Non-allowlisted host must be rejected (prevents SSRF / open proxy abuse)
    const blockedRes = await worker.fetch(new Request('https://proxy.workers.dev/proxy-image?url=https://evil.example.com/x.jpg', { method: 'GET' }));
    assert.equal(blockedRes.status, 400);

    // TokenHub API forward
    const apiRes = await worker.fetch(new Request('https://proxy.workers.dev/v1/wand/hunyuan-image/v35-generation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer sk-demo_worker_key' },
      body: JSON.stringify({ model: 'hy-image-v3.5-preview' }),
    }));
    assert.equal(apiRes.status, 200);
    assert.equal(apiRes.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(lastUpstreamUrl, 'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image/v35-generation');
    assert.equal(lastUpstreamAuth, 'Bearer sk-demo_worker_key');
  } finally {
    globalThis.fetch = origFetch;
  }
  console.log('PASS: Cloudflare Worker CORS proxy health, COS allowlist, SSRF guard & TokenHub forward');
}

// 27. Batch Multi-Select Delete (Tombstones + Orphan Outfit Cleanup) & Metadata Updates
{
  const ts = '2026-12-12T16:15:00.000Z';
  const mockState = {
    items: [
      { id: 'i1', name: '藏青T恤', category: '上装', seasons: ['夏'], updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'i2', name: '牛仔裤', category: '下装', seasons: ['春', '秋'], updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'i3', name: '小白鞋', category: '鞋履', seasons: ['春', '夏', '秋'], updatedAt: '2026-12-01T00:00:00.000Z' },
    ],
    outfits: [
      { id: 'o1', name: '单品全删变空套', itemIds: ['i1', 'i2'], seasons: ['春'], wearCount: 2, updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'o2', name: '保留一件的搭配', itemIds: ['i2', 'i3'], seasons: ['秋'], wearCount: 1, updatedAt: '2026-12-01T00:00:00.000Z' },
    ],
    deletedIds: {},
    studioItemIds: ['i1', 'i3'],
  };

  // Batch update metadata
  const updItems = batchUpdateItemsMetadata(mockState.items, ['i1', 'i2'], { seasons: ['春', '夏'], category: '外套' }, ts);
  assert.equal(updItems.updatedCount, 2);
  assert.deepEqual(updItems.items[0].seasons, ['春', '夏']);
  assert.equal(updItems.items[0].category, '外套');
  assert.equal(updItems.items[2].category, '鞋履', 'Unselected item must remain untouched');

  const updOutfits = batchUpdateOutfitsMetadata(mockState.outfits, ['o2'], { seasons: ['春', '秋'], incrementWear: true }, ts);
  assert.equal(updOutfits.updatedCount, 1);
  assert.equal(updOutfits.outfits[1].wearCount, 2);
  assert.deepEqual(updOutfits.outfits[1].seasons, ['春', '秋']);
  assert.equal(updOutfits.outfits[0].wearCount, 2, 'Unselected outfit must remain untouched');

  // Batch delete items -> cleans orphan outfit o1, updates o2, records tombstones for i1, i2, and o1
  const delItems = batchDeleteItems(mockState, ['i1', 'i2'], ts);
  assert.equal(delItems.removedItems, 2);
  assert.equal(delItems.removedOrphanOutfits, 1);
  assert.equal(delItems.updatedOutfits, 1);
  assert.deepEqual(delItems.items.map(i => i.id), ['i3']);
  assert.deepEqual(delItems.outfits.map(o => o.id), ['o2']);
  assert.deepEqual(delItems.outfits[0].itemIds, ['i3']);
  assert.deepEqual(delItems.studioItemIds, ['i3']);
  assert.equal(delItems.deletedIds.i1, ts);
  assert.equal(delItems.deletedIds.i2, ts);
  assert.equal(delItems.deletedIds.o1, ts, 'Orphaned outfit must also get a tombstone for cloud sync');

  // Batch delete outfits
  const delOutfits = batchDeleteOutfits({ outfits: mockState.outfits, deletedIds: {} }, ['o1', 'o2'], ts);
  assert.equal(delOutfits.removedOutfits, 2);
  assert.equal(delOutfits.outfits.length, 0);
  assert.equal(delOutfits.deletedIds.o1, ts);
  assert.equal(delOutfits.deletedIds.o2, ts);
  console.log('PASS: Batch multi-select delete, orphan cleanup, tombstones & metadata updates');
}

// 28. Smart Duplicate Item Detection & Look Auto-Linking to Existing Wardrobe Items
{
  const existingItems = [
    {
      id: 'exist_jeans',
      name: '浅蓝直筒牛仔裤',
      category: '下装',
      subCategory: '牛仔裤',
      seasons: ['春', '秋', '冬'],
      color: { name: '浅蓝', hex: '#90A6BE', family: '蓝丹宁' },
      fabric: '水洗丹宁',
      pattern: '纯色',
      warmth: 3,
      imageDataUrl: 'data:image/jpeg;base64,OLDJEANS',
    },
    {
      id: 'exist_sneaker',
      name: '白色极简低帮板鞋',
      category: '鞋履',
      subCategory: '板鞋',
      seasons: ['春', '夏', '秋'],
      color: { name: '纯白', hex: '#F3F3EF', family: '黑白灰' },
      fabric: '头层牛皮',
      pattern: '纯色',
      warmth: 2,
      imageDataUrl: 'data:image/jpeg;base64,OLDSHOE',
    },
    {
      id: 'exist_shirt',
      name: '白色牛津纺长袖衬衫',
      category: '上装',
      subCategory: '衬衫',
      seasons: ['春', '秋'],
      color: { name: '白色', hex: '#F5F5F2', family: '黑白灰' },
      fabric: '纯棉',
      pattern: '纯色',
      warmth: 2,
    },
  ];

  // Should match existing jeans with high confidence
  const draftJeans = {
    name: '浅蓝水洗直筒牛仔长裤',
    category: '下装',
    subCategory: '牛仔裤',
    color: { name: '浅丹宁蓝', hex: '#98ACC2', family: '蓝丹宁' },
    fabric: '丹宁',
    pattern: '纯色',
  };
  const jeansMatch = findBestDuplicateItem(draftJeans, existingItems);
  assert.ok(jeansMatch && jeansMatch.item.id === 'exist_jeans' && jeansMatch.score >= 72, 'Should auto-match similar light-blue jeans');

  // Must NOT falsely match a white T-shirt to a white Oxford shirt (distinct garment sub-type)
  const draftWhiteTee = {
    name: '白色圆领短袖T恤',
    category: '上装',
    subCategory: 'T恤',
    color: { name: '纯白', hex: '#F4F4F0', family: '黑白灰' },
    fabric: '纯棉',
    pattern: '纯色',
  };
  const falseShirtMatch = findBestDuplicateItem(draftWhiteTee, existingItems);
  assert.equal(falseShirtMatch, null, 'White T-shirt must NOT falsely auto-match white Oxford shirt');

  // Must NOT falsely match black jeans to light-blue jeans (color clash)
  const draftBlackJeans = {
    name: '黑色直筒牛仔裤',
    category: '下装',
    subCategory: '牛仔裤',
    color: { name: '纯黑', hex: '#1E1E20', family: '黑白灰' },
    fabric: '丹宁',
    pattern: '纯色',
  };
  assert.ok(scoreGarmentDuplicate(draftBlackJeans, existingItems[0]).score < 60, 'Black jeans must not match light-blue jeans');

  // Commit a 3-piece Look where 2 items reuse existing wardrobe items and 1 item is new
  const drafts = [
    {
      ...draftWhiteTee,
      seasons: ['夏'],
      warmth: 1,
      sourceGroupId: 'grp_look_1',
      sourceOutfitName: '白T浅蓝牛仔清爽Look',
      sourceImageDataUrl: 'data:image/jpeg;base64,NEWLOOKPHOTO',
      imageDataUrl: 'data:image/jpeg;base64,NEWTEE',
      linkedExistingItemId: '',
    },
    {
      ...draftJeans,
      seasons: ['春', '秋'],
      warmth: 3,
      sourceGroupId: 'grp_look_1',
      sourceOutfitName: '白T浅蓝牛仔清爽Look',
      sourceImageDataUrl: 'data:image/jpeg;base64,NEWLOOKPHOTO',
      imageDataUrl: 'data:image/jpeg;base64,CROPJEANS',
      linkedExistingItemId: 'exist_jeans',
    },
    {
      name: '白色低帮运动板鞋',
      category: '鞋履',
      subCategory: '板鞋',
      seasons: ['春', '夏', '秋'],
      warmth: 2,
      sourceGroupId: 'grp_look_1',
      sourceOutfitName: '白T浅蓝牛仔清爽Look',
      sourceImageDataUrl: 'data:image/jpeg;base64,NEWLOOKPHOTO',
      imageDataUrl: 'data:image/jpeg;base64,CROPSHOE',
      linkedExistingItemId: 'exist_sneaker',
    },
  ];

  const committed = resolveUploadDraftsCommit(drafts, existingItems, {
    saveAsOutfit: true,
    nowIso: '2026-12-12T16:55:00.000Z',
    makeItemId: (i) => `new_item_${i}`,
    makeOutfitId: (i) => `new_outfit_${i}`,
  });

  assert.equal(committed.createdItems.length, 1, 'Only the genuinely new T-shirt should be created');
  assert.equal(committed.reusedItems.length, 2, 'Jeans and sneakers should reuse existing items without duplication');
  assert.equal(committed.createdOutfits.length, 1, 'New Look outfit should still be created');
  assert.deepEqual(
    committed.createdOutfits[0].itemIds,
    ['new_item_1', 'exist_jeans', 'exist_sneaker'],
    'New Look must link both the newly created item and the previously existing items'
  );
  assert.equal(committed.createdOutfits[0].imageDataUrl, 'data:image/jpeg;base64,NEWLOOKPHOTO');
  assert.equal(existingItems[0].imageDataUrl, 'data:image/jpeg;base64,OLDJEANS', 'Existing item HD photo must not be overwritten');
  console.log('PASS: Smart duplicate garment detection & Look auto-linking to existing items');
}

// 29. Inline Outfit Item Link Toggle, Slot Swap & Outfit Duplication
{
  const ts = '2026-12-12T17:04:00.000Z';
  const baseOutfit = {
    id: 'out_1',
    name: '极简都市通勤',
    itemIds: ['it_top', 'it_bottom'],
    seasons: ['春', '秋'],
    tempRange: [14, 24],
    wearCount: 5,
    imageDataUrl: 'data:image/jpeg;base64,LOOKDATA',
    imagePath: 'images/outfits/out_1.jpg',
  };

  const added = toggleOutfitItemLink(baseOutfit, 'it_shoes', ts);
  assert.equal(added.action, 'added');
  assert.deepEqual(added.outfit.itemIds, ['it_top', 'it_bottom', 'it_shoes']);

  const removed = toggleOutfitItemLink(added.outfit, 'it_bottom', ts);
  assert.equal(removed.action, 'removed');
  assert.deepEqual(removed.outfit.itemIds, ['it_top', 'it_shoes']);

  const swapped = swapOutfitItem(added.outfit, 'it_shoes', 'it_boots', ts);
  assert.equal(swapped.swapped, true);
  assert.deepEqual(swapped.outfit.itemIds, ['it_top', 'it_bottom', 'it_boots']);

  // Swapping with an item already in outfit must not create duplicate itemIds
  const swappedDedup = swapOutfitItem(added.outfit, 'it_shoes', 'it_top', ts);
  assert.deepEqual(swappedDedup.outfit.itemIds, ['it_top', 'it_bottom']);

  const dup = duplicateOutfitRecord(added.outfit, 'out_copy_1', ts);
  assert.equal(dup.id, 'out_copy_1');
  assert.equal(dup.name, '极简都市通勤 (副本)');
  assert.equal(dup.wearCount, 0);
  assert.equal(dup.imagePath, '', 'Cloned outfit must upload to its own image path on sync');
  assert.equal(dup.imageDirty, true);
  assert.deepEqual(dup.itemIds, ['it_top', 'it_bottom', 'it_shoes']);
  console.log('PASS: Inline outfit item link toggle, slot swap & outfit duplication');
}

// 30. Smart Outfit Season & Temperature Inference (Puffer/Summer/Cardigan Anchors + Vision LLM Hints)
{
  const existing = [
    {
      id: 'ex_jeans',
      name: '深灰色宽松直筒牛仔裤',
      category: '下装',
      subCategory: '牛仔裤',
      seasons: ['春', '秋'],
      warmth: 3,
      style: '日常休闲',
    },
    {
      id: 'ex_shoes',
      name: '黑色皮鞋（针织夹克搭配）',
      category: '鞋履',
      subCategory: '皮鞋',
      seasons: ['秋'],
      warmth: 2,
      style: '极简通勤',
    },
  ];

  // Exact real-world regression: Down jacket + reused autumn jeans + reused autumn leather shoes
  const pufferDrafts = [
    {
      name: '米白色拼接立领羽绒服',
      category: '外套',
      subCategory: '羽绒服',
      seasons: ['冬'],
      warmth: 4,
      fabric: '聚酯纤维',
      style: '日常休闲',
      sourceGroupId: 'grp_puffer',
      sourceOutfitName: '冬日浅色羽绒服牛仔裤休闲穿搭',
      sourceImageDataUrl: 'data:image/jpeg;base64,PUFFERLOOK',
      linkedExistingItemId: '',
    },
    {
      name: '深灰色宽松直筒牛仔裤',
      category: '下装',
      subCategory: '牛仔裤',
      seasons: ['春', '秋'],
      warmth: 3,
      sourceGroupId: 'grp_puffer',
      sourceOutfitName: '冬日浅色羽绒服牛仔裤休闲穿搭',
      sourceImageDataUrl: 'data:image/jpeg;base64,PUFFERLOOK',
      linkedExistingItemId: 'ex_jeans',
    },
    {
      name: '黑色皮鞋',
      category: '鞋履',
      subCategory: '皮鞋',
      seasons: ['秋'],
      warmth: 2,
      sourceGroupId: 'grp_puffer',
      sourceOutfitName: '冬日浅色羽绒服牛仔裤休闲穿搭',
      sourceImageDataUrl: 'data:image/jpeg;base64,PUFFERLOOK',
      linkedExistingItemId: 'ex_shoes',
    },
  ];

  const committedPuffer = resolveUploadDraftsCommit(pufferDrafts, existing, {
    saveAsOutfit: true,
    makeItemId: (i) => `p_item_${i}`,
    makeOutfitId: (i) => `p_outfit_${i}`,
  });
  assert.equal(committedPuffer.createdOutfits.length, 1);
  assert.deepEqual(committedPuffer.createdOutfits[0].seasons, ['冬'], 'Down jacket outfit must be classified as winter even when jeans & shoes are tagged autumn');
  assert.deepEqual(committedPuffer.createdOutfits[0].tempRange, [-2, 10], 'Down jacket outfit tempRange must reflect winter cold, not 14~24C');

  // Physical guard must reject erroneous autumn hint on a down jacket outfit
  const guardedPuffer = inferOutfitClimate(
    [pufferDrafts[0], existing[0], existing[1]],
    { hintSeasons: ['秋'], hintTempRange: [15, 24] }
  );
  assert.deepEqual(guardedPuffer.seasons, ['冬']);
  assert.ok(guardedPuffer.tempRange[1] <= 12, 'Guard must reject warm hintTempRange on down jacket');

  // Heavy down jacket + thick sweater layering -> colder winter tempRange
  const layeredWinter = inferOutfitClimate([
    { name: '黑色长款羽绒服', category: '外套', subCategory: '羽绒服', seasons: ['冬'], warmth: 5 },
    { name: '羊绒高领毛衣', category: '上装', subCategory: '毛衣', seasons: ['秋', '冬'], warmth: 4 },
    { name: '深灰牛仔裤', category: '下装', subCategory: '牛仔裤', seasons: ['春', '秋'], warmth: 3 },
  ]);
  assert.deepEqual(layeredWinter.seasons, ['冬']);
  assert.deepEqual(layeredWinter.tempRange, [-6, 6]);

  // Solo short-sleeve T-shirt + 4-season jeans + 4-season sneakers -> summer only (never winter/autumn)
  const summerLook = inferOutfitClimate([
    { name: '藏青短袖T恤', category: '上装', subCategory: 'T恤', seasons: ['夏'], warmth: 1 },
    { name: '浅蓝直筒牛仔裤', category: '下装', subCategory: '牛仔裤', seasons: ['春', '夏', '秋', '冬'], warmth: 2 },
    { name: '白色板鞋', category: '鞋履', subCategory: '板鞋', seasons: ['春', '夏', '秋', '冬'], warmth: 2 },
  ]);
  assert.deepEqual(summerLook.seasons, ['夏']);
  assert.deepEqual(summerLook.tempRange, [23, 33]);

  // Spring/autumn knit cardigan + tee + 3-season jeans + 4-season sneakers -> ['春', '秋'] only
  const cardiganLook = inferOutfitClimate([
    { name: '米白针织开衫', category: '外套', subCategory: '针织开衫', seasons: ['春', '秋'], warmth: 3 },
    { name: '白色圆领T恤', category: '上装', subCategory: 'T恤', seasons: ['春', '夏', '秋'], warmth: 1 },
    { name: '直筒牛仔裤', category: '下装', subCategory: '牛仔裤', seasons: ['春', '秋', '冬'], warmth: 3 },
    { name: '白色运动鞋', category: '鞋履', subCategory: '运动鞋', seasons: ['春', '夏', '秋', '冬'], warmth: 2 },
  ]);
  assert.deepEqual(cardiganLook.seasons, ['春', '秋']);
  assert.deepEqual(cardiganLook.tempRange, [11, 20]);

  // Light down vest + hoodie -> ['秋', '冬'] and cool tempRange
  const lightVestLook = inferOutfitClimate([
    { name: '黑色轻薄羽绒马甲', category: '外套', subCategory: '羽绒马甲', seasons: ['秋', '冬'], warmth: 3 },
    { name: '连帽卫衣', category: '上装', subCategory: '卫衣', seasons: ['春', '秋'], warmth: 3 },
    { name: '休闲裤', category: '下装', subCategory: '休闲裤', seasons: ['春', '秋'], warmth: 2 },
  ]);
  assert.deepEqual(lightVestLook.seasons, ['秋', '冬']);
  assert.deepEqual(lightVestLook.tempRange, [3, 13]);

  // Vision LLM outfitSeasons & outfitTempRange normalization + heavy winter garment guard
  const llmNorm = normalizeVisionLLMOutput({
    sceneType: 'outfit',
    outfitName: '冬日羽绒服日常穿搭',
    outfitSeasons: ['冬'],
    outfitTempRange: [-4, 8],
    items: [
      {
        name: '米白立领羽绒服',
        category: '外套',
        subCategory: '羽绒服',
        seasons: ['秋', '冬'],
        warmth: 3,
        box_2d: [120, 220, 560, 780],
      },
      {
        name: '深灰牛仔裤',
        category: '下装',
        subCategory: '牛仔裤',
        seasons: ['春', '秋'],
        warmth: 3,
        box_2d: [540, 260, 920, 720],
      },
    ],
  });
  assert.deepEqual(llmNorm.outfitSeasons, ['冬']);
  assert.deepEqual(llmNorm.outfitTempRange, [-4, 8]);
  assert.equal(llmNorm.items[0].warmth, 4, 'Heavy down jacket warmth should be guarded to at least 4');
  assert.deepEqual(llmNorm.items[0].seasons, ['冬'], 'Heavy down jacket item season should be guarded to winter');

  // AI smart outfit recommendation with down jacket + autumn jeans/shoes at 5C must derive ['冬']
  const miniWardrobe = [
    { id: 'w_puffer', name: '米白羽绒服', category: '外套', subCategory: '羽绒服', seasons: ['冬'], warmth: 4, color: { name: '米白', hex: '#E5DEC9', family: '中性色', tone: 'warm' }, style: '日常休闲', occasions: ['日常通勤'], silhouette: 'regular' },
    { id: 'w_tee', name: '白色打底衫', category: '上装', subCategory: 'T恤', seasons: ['春', '秋'], warmth: 2, color: { name: '象牙白', hex: '#F3EFE7', family: '中性色', tone: 'neutral' }, style: '日常休闲', occasions: ['日常通勤'], silhouette: 'regular' },
    { id: 'w_jeans', name: '深灰牛仔裤', category: '下装', subCategory: '牛仔裤', seasons: ['春', '秋'], warmth: 3, color: { name: '深灰', hex: '#4A4D52', family: '中性色', tone: 'neutral' }, style: '日常休闲', occasions: ['日常通勤'], silhouette: 'regular' },
    { id: 'w_shoes', name: '黑色皮鞋', category: '鞋履', subCategory: '皮鞋', seasons: ['秋'], warmth: 2, color: { name: '炭黑', hex: '#26272B', family: '中性色', tone: 'neutral' }, style: '日常休闲', occasions: ['日常通勤'], silhouette: 'regular' },
  ];
  const smartWinter = generateSmartOutfits(miniWardrobe, { temperature: 5, occasion: '日常通勤', mustIncludeItemId: 'w_puffer' });
  assert.ok(smartWinter.length > 0);
  assert.deepEqual(smartWinter[0].seasons, ['冬'], 'Smart winter recommendation with down jacket must derive winter season');

  console.log('PASS: Smart outfit season & temperature inference (puffer/summer/cardigan anchors & Vision LLM hints)');
}

console.log('\nALL 30 TESTS PASSED!');

