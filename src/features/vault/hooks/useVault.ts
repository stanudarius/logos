import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { supabase } from "@/src/lib/supabase";
import type { SavedVaultCard } from "@/src/features/vault/types";
import type { FeedCard } from "@/src/features/feed/types";

type Change = (
  current: SavedVaultCard | undefined,
) => SavedVaultCard | undefined;

const keyOf = (card: Pick<FeedCard, "id" | "base_id">) => card.base_id || card.id;

async function persistCard(
  userId: string,
  previous: SavedVaultCard | undefined,
  next: SavedVaultCard | undefined,
) {
  const table = supabase.from("vault_cards");
  if (!previous) {
    if (!next) return;
    const { error } = await table.insert({
      user_id: userId,
      card_id: next.id,
      card_data: next,
    });
    if (error) throw error;
    return;
  }
  const query = next ? table.update({ card_data: next }) : table.delete();
  const { error } = await query
    .eq("user_id", userId)
    .eq("card_id", previous.id);
  if (error) throw error;
}

export function useVault(
  userId: string,
  trackCardInteraction: (index: number, weight: number) => void,
) {
  const [savedVaultCards, setCards] = useState<SavedVaultCard[]>([]);
  const [vaultStatus, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [vaultWriteError, setWriteError] = useState(false);
  const [attempt, retry] = useState(0);
  const retryVault = useCallback(() => retry((n) => n + 1), []);
  const cards = useRef<SavedVaultCard[]>([]);
  const loaded = useRef<Promise<boolean> | null>(null);
  const queues = useRef(new Map<string, Promise<void>>());
  const mounted = useRef(false);
  const publish = useCallback((next: SavedVaultCard[]) => {
    cards.current = next;
    setCards(next);
  }, []);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setStatus("loading");
    loaded.current = (async () => {
      try {
        const { data, error } = await supabase
          .from("vault_cards")
          .select("card_data")
          .eq("user_id", userId);
        if (error) throw error;
        if (!active) return false;
        publish((data ?? []).map((row) => row.card_data as SavedVaultCard));
        setStatus("ready");
        return true;
      } catch {
        if (active) setStatus("error");
        return false;
      }
    })();
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [userId, attempt, publish]);

  // A folder move and an annotation edit replace the same JSON column. Serialize
  // writes for one logical card, allowing independent cards to update in parallel.
  const mutate = useCallback(
    async (id: string, change: Change) => {
      // Resolve instance IDs against the loaded snapshot before choosing a queue.
      if (!(await loaded.current) || !mounted.current) return;
      const existing = cards.current.find(
        (c) => c.id === id || keyOf(c) === id,
      );
      const key = existing ? keyOf(existing) : id;
      const task = (queues.current.get(key) ?? Promise.resolve()).then(
        async () => {
          if (!mounted.current) return;
          const index = cards.current.findIndex(
            (c) => keyOf(c) === key || c.id === id,
          );
          const previous = cards.current[index];
          const next = change(previous);
          if (next === previous) return;
          function replace(value: SavedVaultCard | undefined) {
            const others = cards.current.filter(
              (c) => keyOf(c) !== key && c.id !== id,
            );
            if (value)
              others.splice(index < 0 ? others.length : index, 0, value);
            publish(others);
          }
          replace(next);
          setWriteError(false);
          try {
            await persistCard(userId, previous, next);
          } catch {
            if (mounted.current) {
              replace(previous);
              setWriteError(true);
            }
          }
        },
      );
      queues.current.set(key, task);
      return task.finally(() => {
        if (queues.current.get(key) === task) queues.current.delete(key);
      });
    },
    [publish, userId],
  );

  const toggleSaveToVault = useCallback(
    (card: FeedCard, index?: number) =>
      mutate(keyOf(card), (current) => {
        if (current) return undefined;
        if (index !== undefined) trackCardInteraction(index, 3);
        return {
          ...card,
          stack_id: card.stack_id || "",
          date_added: new Date().toISOString(),
        };
      }),
    [mutate, trackCardInteraction],
  );
  const deleteFromVault = useCallback(
    (id: string) => mutate(id, () => undefined),
    [mutate],
  );
  const updateVaultCardAnnotation = useCallback(
    (id: string, annotation: string) =>
      mutate(id, (current) => current && { ...current, annotation }),
    [mutate],
  );
  const assignToFolder = useCallback(
    (id: string, user_folder: string | undefined) =>
      mutate(id, (current) => current && { ...current, user_folder }),
    [mutate],
  );
  const savedVaultCardIds = useMemo(
    () => new Set(savedVaultCards.map(keyOf)),
    [savedVaultCards],
  );
  return {
    savedVaultCards,
    savedVaultCardIds,
    toggleSaveToVault,
    deleteFromVault,
    updateVaultCardAnnotation,
    assignToFolder,
    vaultStatus,
    vaultWriteError,
    retryVault,
  };
}
