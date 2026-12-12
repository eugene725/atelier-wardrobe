// GitHub Private Repo Cloud Sync Engine (wardrobe.json + images/<id>.png)
// Pure mergeWardrobeStates() works in both browser and Node.js unit tests.

export const DEFAULT_SYNC_CONFIG = {
  enabled: false,
  owner: 'eugene725',
  repo: 'atelier-wardrobe-data',
  branch: 'main',
  token: '',
  lastSyncedAt: '',
  lastSha: '',
};

export const PUBLIC_APP_URL = 'https://eugene725.github.io/atelier-wardrobe/';

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const clean = (b64 || '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function dataUrlToBase64Body(dataUrl) {
  const idx = (dataUrl || '').indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : '';
}

function stampMs(obj) {
  const t = Date.parse(obj?.updatedAt || obj?.createdAt || 0);
  return Number.isFinite(t) ? t : 0;
}

function extractTombstoneEntries(raw, fallbackIso) {
  const out = [];
  if (!raw) return out;
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (id) out.push([id, fallbackIso || '9999-12-31T23:59:59.999Z']);
    }
  } else if (typeof raw === 'object') {
    for (const [id, ts] of Object.entries(raw)) {
      if (id) out.push([id, typeof ts === 'string' && ts ? ts : (fallbackIso || '9999-12-31T23:59:59.999Z')]);
    }
  }
  return out;
}

export function mergeWardrobeStates(localState, remoteState) {
  const l = localState || { items: [], outfits: [], deletedIds: {} };
  const r = remoteState || { items: [], outfits: [], deletedIds: {} };

  const deletedMap = new Map();
  for (const [id, ts] of [
    ...extractTombstoneEntries(r.deletedIds, r.updatedAt),
    ...extractTombstoneEntries(l.deletedIds, l.updatedAt),
  ]) {
    const prev = deletedMap.get(id);
    if (!prev || Date.parse(ts) > Date.parse(prev)) {
      deletedMap.set(id, ts);
    }
  }

  const isDeletedAtTime = (row) => {
    const delTs = deletedMap.get(row.id);
    if (!delTs) return false;
    const delMs = Date.parse(delTs);
    const rowMs = stampMs(row);
    return !Number.isFinite(delMs) || delMs >= rowMs;
  };

  const mergeCollection = (localArr, remoteArr) => {
    const map = new Map();
    for (const row of (remoteArr || [])) {
      if (!row || !row.id || isDeletedAtTime(row)) continue;
      map.set(row.id, { ...row });
    }
    for (const row of (localArr || [])) {
      if (!row || !row.id || isDeletedAtTime(row)) continue;
      const existing = map.get(row.id);
      if (!existing) {
        map.set(row.id, { ...row });
      } else {
        const lTime = stampMs(row);
        const rTime = stampMs(existing);
        if (lTime > rTime) {
          map.set(row.id, {
            ...existing,
            ...row,
            wearCount: Math.max(row.wearCount || 0, existing.wearCount || 0),
          });
        } else if (rTime > lTime) {
          map.set(row.id, {
            ...row,
            ...existing,
            wearCount: Math.max(row.wearCount || 0, existing.wearCount || 0),
          });
        } else {
          map.set(row.id, {
            ...existing,
            ...row,
            wearCount: Math.max(row.wearCount || 0, existing.wearCount || 0),
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  };

  const items = mergeCollection(l.items, r.items);
  const validItemIds = new Set(items.map(i => i.id));
  const outfits = mergeCollection(l.outfits, r.outfits)
    .map(o => ({
      ...o,
      itemIds: (o.itemIds || []).filter(id => validItemIds.has(id)),
    }))
    .filter(o => o.itemIds.length > 0);

  const boundedDeleted = Object.fromEntries(
    Array.from(deletedMap.entries())
      .sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]))
      .slice(-400)
  );

  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    items,
    outfits,
    deletedIds: boundedDeleted,
  };
}

export function buildPairingUrl(syncConfig, baseHref = PUBLIC_APP_URL, apiConfig = null, imageApiConfig = null) {
  const payloadObj = {
    o: (syncConfig.owner || '').trim(),
    r: (syncConfig.repo || '').trim(),
    b: (syncConfig.branch || 'main').trim(),
    t: (syncConfig.token || '').trim(),
  };
  if (apiConfig && apiConfig.enabled && (apiConfig.apiKey || '').trim()) {
    payloadObj.a = {
      p: (apiConfig.provider || 'gemini').trim(),
      m: (apiConfig.model || 'gemini-3.8-flash').trim(),
      u: (apiConfig.baseUrl || '').trim(),
      k: (apiConfig.apiKey || '').trim(),
    };
  }
  if (imageApiConfig && (imageApiConfig.apiKey || '').trim()) {
    payloadObj.i = {
      p: (imageApiConfig.provider || 'hunyuan_v35').trim(),
      m: (imageApiConfig.model || 'hy-image-v3.5-preview').trim(),
      u: (imageApiConfig.baseUrl || '').trim(),
      k: (imageApiConfig.apiKey || '').trim(),
      r: (imageApiConfig.resolution || '2k').trim(),
    };
  }
  const payload = JSON.stringify(payloadObj);
  const b64 = utf8ToBase64(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const cleanBase = baseHref.split('#')[0];
  return `${cleanBase}#sync=${b64}`;
}

export function consumePairingHash() {
  if (typeof window === 'undefined' || !window.location) return null;
  const hash = window.location.hash || '';
  if (!hash.startsWith('#sync=')) return null;
  try {
    let b64 = hash.slice(6).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const parsed = JSON.parse(base64ToUtf8(b64));
    if (parsed && parsed.o && parsed.r && parsed.t) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } else {
        window.location.hash = '';
      }
      const res = {
        enabled: true,
        owner: parsed.o,
        repo: parsed.r,
        branch: parsed.b || 'main',
        token: parsed.t,
      };
      if (parsed.a && parsed.a.k) {
        res.apiConfig = {
          enabled: true,
          provider: parsed.a.p || 'gemini',
          model: parsed.a.m || 'gemini-3.8-flash',
          baseUrl: parsed.a.u || '',
          apiKey: parsed.a.k,
        };
      }
      if (parsed.i && parsed.i.k) {
        res.imageApiConfig = {
          provider: parsed.i.p || 'hunyuan_v35',
          model: parsed.i.m || 'hy-image-v3.5-preview',
          baseUrl: parsed.i.u || '',
          apiKey: parsed.i.k,
          resolution: parsed.i.r || '2k',
        };
      }
      return res;
    }
  } catch {
    // Malformed hash ignored safely
  }
  return null;
}

async function ghApiFetch(syncConfig, path, options = {}) {
  const owner = (syncConfig.owner || '').trim();
  const repo = (syncConfig.repo || '').trim();
  const token = (syncConfig.token || '').trim();
  if (!owner || !repo || !token) {
    throw new Error('请先填写完整的 GitHub 用户名、私有仓库名与 Token');
  }
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${path}`;
  const res = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  return res;
}

function sleepSyncMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function testGitHubConnection(syncConfig) {
  const res = await ghApiFetch(syncConfig, '');
  if (!res.ok) {
    if (res.status === 401) throw new Error('Token 无效或已过期 (401)');
    if (res.status === 404) throw new Error('仓库不存在或该 Token 无权访问此私有仓库 (404)');
    throw new Error(`GitHub 连接失败 (${res.status})`);
  }
  const info = await res.json();
  return {
    fullName: info.full_name,
    isPrivate: Boolean(info.private),
    defaultBranch: info.default_branch || 'main',
  };
}

async function getRemoteFile(syncConfig, filePath, bypassCache = true) {
  const branch = (syncConfig.branch || 'main').trim();
  const bust = bypassCache ? `&_t=${Date.now()}_${Math.random().toString(36).slice(2, 6)}` : '';
  const res = await ghApiFetch(syncConfig, `contents/${filePath}?ref=${encodeURIComponent(branch)}${bust}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`读取远端 ${filePath} 失败 (${res.status})`);
  return await res.json();
}

async function putRemoteFile(syncConfig, filePath, base64Content, message, knownSha = '') {
  const branch = (syncConfig.branch || 'main').trim();
  let sha = knownSha;
  if (!sha) {
    const existing = await getRemoteFile(syncConfig, filePath, true);
    if (existing && existing.sha) sha = existing.sha;
  }
  const body = {
    message,
    content: base64Content,
    branch,
    ...(sha ? { sha } : {}),
  };
  const res = await ghApiFetch(syncConfig, `contents/${filePath}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return res;
}

async function putRemoteFileWithRetry(syncConfig, filePath, base64Content, message, maxAttempts = 3) {
  let lastRes = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await putRemoteFile(syncConfig, filePath, base64Content, message, '');
    if (res.ok) return res;
    lastRes = res;
    if ((res.status === 409 || res.status === 422) && attempt < maxAttempts - 1) {
      await sleepSyncMs(220 * (attempt + 1) + Math.floor(Math.random() * 140));
      continue;
    }
    break;
  }
  return lastRes;
}

function guessMimeFromPath(imagePath) {
  const lower = String(imagePath || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function guessExtFromDataUrl(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/([a-zA-Z0-9.+-]+);base64,/);
  const sub = (m ? m[1] : 'jpeg').toLowerCase();
  if (sub === 'png') return 'png';
  if (sub === 'webp') return 'webp';
  return 'jpg';
}

export async function fetchPrivateImageAsDataUrl(syncConfig, imagePath) {
  if (!imagePath || !syncConfig?.token) return '';
  try {
    const file = await getRemoteFile(syncConfig, imagePath, false);
    if (!file) return '';
    const mime = guessMimeFromPath(imagePath);
    if (file.content && file.content.trim()) {
      const clean = file.content.replace(/\s+/g, '');
      return `data:${mime};base64,${clean}`;
    }
    if (file.git_url) {
      const res = await fetch(file.git_url, {
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${syncConfig.token}`,
        },
      });
      if (res.ok) {
        const blobJson = await res.json();
        if (blobJson.content) {
          const clean = blobJson.content.replace(/\s+/g, '');
          return `data:${mime};base64,${clean}`;
        }
      }
    }
  } catch {
    return '';
  }
  return '';
}

function canonicalizeObj(val) {
  if (Array.isArray(val)) return val.map(canonicalizeObj);
  if (val && typeof val === 'object') {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      if (val[k] !== undefined) out[k] = canonicalizeObj(val[k]);
    }
    return out;
  }
  return val;
}

function stableCloudFingerprint(state) {
  if (!state) return '';
  const normItems = (state.items || []).map(it => canonicalizeObj({ ...it, wearCount: it?.wearCount || 0 }));
  const normOutfits = (state.outfits || []).map(o => canonicalizeObj({ ...o, wearCount: o?.wearCount || 0 }));
  const normDeleted = canonicalizeObj(state.deletedIds || {});
  return JSON.stringify({ items: normItems, outfits: normOutfits, deletedIds: normDeleted });
}

export async function syncWithGitHub(localState, syncConfig, imageCacheOps) {
  if (!syncConfig || !syncConfig.enabled || !syncConfig.token) {
    return { status: 'disabled', merged: localState };
  }

  // 1a. Upload any un-synced or updated local item images into images/<id>.<ext>
  const itemsPrepared = [];
  for (const item of (localState.items || [])) {
    const copy = { ...item };
    if (copy.imageDataUrl && (!copy.imagePath || copy.imageDirty)) {
      const ext = guessExtFromDataUrl(copy.imageDataUrl);
      const path = copy.imageDirty && copy.imagePath
        ? `images/${copy.id}_${Date.now().toString(36)}.${ext}`
        : `images/${copy.id}.${ext}`;
      const b64 = dataUrlToBase64Body(copy.imageDataUrl);
      if (b64) {
        const upRes = await putRemoteFileWithRetry(syncConfig, path, b64, `sync: upload image ${copy.id}`);
        if (upRes && upRes.ok) {
          copy.imagePath = path;
          delete copy.imageDirty;
          if (imageCacheOps?.set) await imageCacheOps.set(path, copy.imageDataUrl);
        }
      }
    }
    if (copy.cutoutDataUrl && copy.cutoutDataUrl !== copy.imageDataUrl && !copy.cutoutPath) {
      const cPath = `images/${copy.id}_cutout.png`;
      const b64 = dataUrlToBase64Body(copy.cutoutDataUrl);
      if (b64) {
        const upRes = await putRemoteFileWithRetry(syncConfig, cPath, b64, `sync: upload cutout ${copy.id}`);
        if (upRes && upRes.ok) {
          copy.cutoutPath = cPath;
          if (imageCacheOps?.set) await imageCacheOps.set(cPath, copy.cutoutDataUrl);
        }
      }
    }
    itemsPrepared.push(copy);
  }

  // 1b. Upload any un-synced or updated outfit Look photos into images/outfits/<id>.<ext>
  const outfitsPrepared = [];
  for (const outfit of (localState.outfits || [])) {
    const copy = { ...outfit };
    if (copy.imageDataUrl && (!copy.imagePath || copy.imageDirty)) {
      const ext = guessExtFromDataUrl(copy.imageDataUrl);
      const path = copy.imageDirty && copy.imagePath
        ? `images/outfits/${copy.id}_${Date.now().toString(36)}.${ext}`
        : `images/outfits/${copy.id}.${ext}`;
      const b64 = dataUrlToBase64Body(copy.imageDataUrl);
      if (b64) {
        const upRes = await putRemoteFileWithRetry(syncConfig, path, b64, `sync: upload outfit look ${copy.id}`);
        if (upRes && upRes.ok) {
          copy.imagePath = path;
          delete copy.imageDirty;
          if (imageCacheOps?.set) await imageCacheOps.set(path, copy.imageDataUrl);
        }
      }
    }
    outfitsPrepared.push(copy);
  }

  const stripBase64ForCloud = (rows) => rows.map(row => {
    const clean = { ...row };
    if (clean.imagePath && clean.imageDataUrl) delete clean.imageDataUrl;
    if (clean.cutoutPath && clean.cutoutDataUrl) delete clean.cutoutDataUrl;
    delete clean.imageDirty;
    return clean;
  });

  const hydrateMergedItems = async (items) => Promise.all(items.map(async (it) => {
    const localMatch = itemsPrepared.find(x => x.id === it.id);
    const out = { ...it };
    if (!out.imageDataUrl && localMatch?.imageDataUrl && (!out.imagePath || out.imagePath === localMatch.imagePath)) {
      out.imageDataUrl = localMatch.imageDataUrl;
    }
    if (!out.cutoutDataUrl && localMatch?.cutoutDataUrl && (!out.cutoutPath || out.cutoutPath === localMatch.cutoutPath)) {
      out.cutoutDataUrl = localMatch.cutoutDataUrl;
    }
    if (!out.imageDataUrl && out.imagePath && imageCacheOps?.get) {
      const cached = await imageCacheOps.get(out.imagePath);
      if (cached) out.imageDataUrl = cached;
    }
    if (!out.cutoutDataUrl && out.cutoutPath && imageCacheOps?.get) {
      const cachedC = await imageCacheOps.get(out.cutoutPath);
      if (cachedC) out.cutoutDataUrl = cachedC;
    }
    return out;
  }));

  const hydrateMergedOutfits = async (outfits) => Promise.all(outfits.map(async (o) => {
    const localMatch = outfitsPrepared.find(x => x.id === o.id);
    const out = { ...o };
    if (!out.imageDataUrl && localMatch?.imageDataUrl && (!out.imagePath || out.imagePath === localMatch.imagePath)) {
      out.imageDataUrl = localMatch.imageDataUrl;
    }
    if (!out.imageDataUrl && out.imagePath && imageCacheOps?.get) {
      const cached = await imageCacheOps.get(out.imagePath);
      if (cached) out.imageDataUrl = cached;
    }
    return out;
  }));

  // 2. Pull fresh remote wardrobe.json -> merge -> skip if unchanged, else push with 4x 409/422 retry
  const maxAttempts = 4;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remoteFile = await getRemoteFile(syncConfig, 'wardrobe.json', true);
    let remoteState = null;
    let remoteSha = '';
    if (remoteFile && remoteFile.content) {
      remoteSha = remoteFile.sha || '';
      try {
        remoteState = JSON.parse(base64ToUtf8(remoteFile.content));
      } catch {
        remoteState = null;
      }
    }

    const merged = mergeWardrobeStates(
      { ...localState, items: itemsPrepared, outfits: outfitsPrepared },
      remoteState
    );

    const cloudItems = stripBase64ForCloud(merged.items);
    const cloudOutfits = stripBase64ForCloud(merged.outfits);
    const cloudDoc = {
      schemaVersion: 2,
      updatedAt: merged.updatedAt,
      items: cloudItems,
      outfits: cloudOutfits,
      deletedIds: merged.deletedIds,
    };

    // If cloud already matches merged state exactly, skip redundant commit to avoid unnecessary 409s
    if (remoteState && stableCloudFingerprint(remoteState) === stableCloudFingerprint(cloudDoc)) {
      const [hydratedItems, hydratedOutfits] = await Promise.all([
        hydrateMergedItems(merged.items),
        hydrateMergedOutfits(merged.outfits),
      ]);
      return {
        status: 'synced',
        sha: remoteSha,
        syncedAt: new Date().toISOString(),
        merged: {
          ...merged,
          updatedAt: remoteState.updatedAt || merged.updatedAt,
          items: hydratedItems,
          outfits: hydratedOutfits,
        },
      };
    }

    const cloudPayload = JSON.stringify(cloudDoc, null, 2);

    const putRes = await putRemoteFile(
      syncConfig,
      'wardrobe.json',
      utf8ToBase64(cloudPayload),
      `sync: update wardrobe (${merged.items.length} items, ${merged.outfits.length} outfits)`,
      remoteSha
    );

    if ((putRes.status === 409 || putRes.status === 422) && attempt < maxAttempts - 1) {
      await sleepSyncMs(250 * (attempt + 1) + Math.floor(Math.random() * 160));
      continue; // Re-pull fresh remote SHA & re-merge
    }
    if (!putRes.ok) {
      let detail = '';
      try {
        const errJson = await putRes.json();
        if (errJson?.message) detail = `：${errJson.message.slice(0, 80)}`;
      } catch {
        // ignore
      }
      throw new Error(`同步到 GitHub 失败 (${putRes.status})${detail}`);
    }
    const putJson = await putRes.json();
    const [hydratedItems, hydratedOutfits] = await Promise.all([
      hydrateMergedItems(merged.items),
      hydrateMergedOutfits(merged.outfits),
    ]);

    return {
      status: 'synced',
      sha: putJson?.content?.sha || remoteSha,
      syncedAt: new Date().toISOString(),
      merged: {
        ...merged,
        items: hydratedItems,
        outfits: hydratedOutfits,
      },
    };
  }

  throw new Error('云端并发冲突，请稍后重试同步');
}
