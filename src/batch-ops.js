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
