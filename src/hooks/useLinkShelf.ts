import { useCallback, useEffect, useState } from 'react';
import {
  clearAllShelfData,
  createCollection,
  createDefaultData,
  deleteCollection,
  deleteLink,
  deleteLinksMany,
  getShelfData,
  importShelfPayload,
  restoreLink,
  saveLink,
  subscribeShelfChanges,
  updateCollection,
  updateLink,
  updateLinksHealthBatch,
  updateSettings,
} from '@/lib/storage';
import type {
  Collection,
  LinkHealth,
  LinkShelfData,
  LinkShelfSettings,
  SavedLink,
  SaveLinkInput,
} from '@/types/linkshelf';

export function useLinkShelf() {
  const [data, setData] = useState<LinkShelfData>(() => createDefaultData());
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const fresh = await getShelfData();
    setData(fresh);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
    const unsubscribe = subscribeShelfChanges((next) => {
      setData(next);
      setLoading(false);
    });
    return unsubscribe;
  }, [reload]);

  const handleSaveLink = useCallback(
    async (
      input: SaveLinkInput,
      options?: { updateIfDuplicate?: boolean; allowDuplicate?: boolean }
    ) => {
      const result = await saveLink(input, options);
      await reload();
      return result;
    },
    [reload]
  );

  const handleUpdateLink = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<SavedLink, 'url' | 'title' | 'note' | 'collectionId' | 'tags' | 'isFavourite' | 'health'>
      >
    ) => {
      const updated = await updateLink(id, patch);
      await reload();
      return updated;
    },
    [reload]
  );

  const handleDeleteLink = useCallback(
    async (id: string) => {
      const deleted = await deleteLink(id);
      await reload();
      return deleted;
    },
    [reload]
  );

  const handleDeleteMany = useCallback(
    async (ids: string[]) => {
      const count = await deleteLinksMany(ids);
      await reload();
      return count;
    },
    [reload]
  );

  const handleRestoreLink = useCallback(
    async (link: SavedLink) => {
      await restoreLink(link);
      await reload();
    },
    [reload]
  );

  const handleCreateCollection = useCallback(
    async (input: { name: string; description?: string; color?: string }) => {
      const created = await createCollection(input);
      await reload();
      return created;
    },
    [reload]
  );

  const handleUpdateCollection = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Collection, 'name' | 'description' | 'color'>>
    ) => {
      const updated = await updateCollection(id, patch);
      await reload();
      return updated;
    },
    [reload]
  );

  const handleDeleteCollection = useCallback(
    async (id: string, mode: 'move_to_unsorted' | 'delete_links' = 'move_to_unsorted') => {
      await deleteCollection(id, mode);
      await reload();
    },
    [reload]
  );

  const handleUpdateSettings = useCallback(
    async (patch: Partial<LinkShelfSettings>) => {
      const next = await updateSettings(patch);
      await reload();
      return next;
    },
    [reload]
  );

  const handleUpdateHealthBatch = useCallback(
    async (updates: Array<{ id: string; health: LinkHealth }>) => {
      await updateLinksHealthBatch(updates);
      await reload();
    },
    [reload]
  );

  const handleImportPayload = useCallback(
    async (
      payload: {
        collections: Collection[];
        links: SavedLink[];
        settings?: Partial<LinkShelfSettings>;
      },
      options?: { skipDuplicates?: boolean; replaceAll?: boolean }
    ) => {
      const summary = await importShelfPayload(payload, options);
      await reload();
      return summary;
    },
    [reload]
  );

  const handleClearAll = useCallback(async () => {
    await clearAllShelfData();
    await reload();
  }, [reload]);

  return {
    data,
    loading,
    reload,
    saveLink: handleSaveLink,
    updateLink: handleUpdateLink,
    deleteLink: handleDeleteLink,
    deleteLinksMany: handleDeleteMany,
    restoreLink: handleRestoreLink,
    createCollection: handleCreateCollection,
    updateCollection: handleUpdateCollection,
    deleteCollection: handleDeleteCollection,
    updateSettings: handleUpdateSettings,
    updateHealthBatch: handleUpdateHealthBatch,
    importPayload: handleImportPayload,
    clearAll: handleClearAll,
  };
}
