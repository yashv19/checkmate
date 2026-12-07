"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

export function useOptimisticOrder<T>(read: () => Promise<T[]>, enabled = true) {
  const [revision, setRevision] = useState(0);
  const [optimistic, setOptimistic] = useState<{ items: T[]; revision: number }>();
  const saved = useLiveQuery(async () => {
    if (!enabled) return;
    try {
      return { items: await read(), revision };
    } catch (error) {
      console.error(error);
      return { failed: true, revision };
    }
  }, [read, enabled, revision]);

  const pending = optimistic && (!saved || saved.revision < optimistic.revision);

  async function apply(items: T[], persist: () => Promise<void>) {
    if (pending) return;
    const next = revision + 1;
    setOptimistic({ items, revision: next });
    try {
      await persist();
      // The live query may still hold a pre-write snapshot when the transaction commits.
      setRevision(next);
    } catch (error) {
      setOptimistic(undefined);
      throw error;
    }
  }

  return { items: pending ? optimistic.items : saved?.items, failed: !pending && saved?.failed, pending: !!pending, apply };
}
