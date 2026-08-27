import { useCallback, useEffect, useState } from 'react';
import { listCollection, createItem, updateItem, deleteItem } from '../lib/backend';

/**
 * Reads and mutates one Supabase table through the shared backend.
 *
 * `add`, `update` and `remove` resolve to `{ data, online, error }`. Local
 * state only advances when the server confirmed the write, so the UI can never
 * show a change that was not actually saved. `saveError` holds the reason a
 * write failed; connection-level problems are also shown by <SyncStatus />.
 */
export function useDatabase(collectionName) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState(null);

  const refresh = useCallback(async () => {
    const result = await listCollection(collectionName);
    setData(result.data);
    setLoading(false);
    return result;
  }, [collectionName]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await listCollection(collectionName);
      if (cancelled) return;
      setData(result.data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [collectionName]);

  const add = useCallback(
    async (item) => {
      const result = await createItem(collectionName, item);
      if (result.data) setData((prev) => [...prev, result.data]);
      setSaveError(result.error);
      return result;
    },
    [collectionName]
  );

  const update = useCallback(
    async (id, updates) => {
      const result = await updateItem(collectionName, id, updates);
      if (result.data) {
        setData((prev) => prev.map((item) => (item.id === id ? result.data : item)));
      }
      setSaveError(result.error);
      return result;
    },
    [collectionName]
  );

  const remove = useCallback(
    async (id) => {
      const result = await deleteItem(collectionName, id);
      if (result.ok) setData((prev) => prev.filter((item) => item.id !== id));
      setSaveError(result.error);
      return result;
    },
    [collectionName]
  );

  return { data, add, update, remove, loading, saveError, refresh };
}
