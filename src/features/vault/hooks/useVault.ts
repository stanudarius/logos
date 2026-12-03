import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { supabase } from "@/src/lib/supabase";
import type { SavedVaultCard } from "@/src/features/vault/types";
import type { FeedCard } from "@/src/features/feed/types";

type Change = (current: SavedVaultCard | undefined) => SavedVaultCard | undefined;

export function useVault(userId: string, trackCardInteraction: (index: number, weight: number) => void) {
  const [savedVaultCards, setCards] = useState<SavedVaultCard[]>([]);
  const [vaultStatus, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [vaultWriteError, setWriteError] = useState(false);
  const [attempt, retry] = useState(0);
  const retryVault = useCallback(() => retry(n => n + 1), []);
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
        const { data, error } = await supabase.from("vault_cards").select("card_data").eq("user_id", userId);
        if (error) throw error;
        if (!active) return false;
        publish((data ?? []).map(row => row.card_data as SavedVaultCard));
        setStatus("ready");
        return true;
      } catch {
        if (active) setStatus("error");
        return false;
      }
    })();
    return () => { active = false; mounted.current = false; };
  }, [userId, attempt, publish]);

  // A folder move and an annotation edit replace the same JSON column. Serialize
  // writes for one logical card, allowing independent cards to update in parallel.
  const mutate = useCallback((id: string, change: Change) => {
    const keyOf = (card: SavedVaultCard) => card.base_id || card.id;
    const existing = cards.current.find(c => c.id === id || keyOf(c) === id);
    const key = existing ? keyOf(existing) : id;
    const task = (queues.current.get(key) ?? Promise.resolve()).then(async () => {
      if (!await loaded.current || !mounted.current) return;
      const index = cards.current.findIndex(c => keyOf(c) === key || c.id === id);
      const previous = cards.current[index];
      const next = change(previous);
      if (next === previous) return;
      function replace(value: SavedVaultCard | undefined) {
        const others = cards.current.filter(c => keyOf(c) !== key && c.id !== id);
        if (value) others.splice(index < 0 ? others.length : index, 0, value);
        publish(others);
      }
      replace(next);
      setWriteError(false);
      try {
        const table = supabase.from("vault_cards");
        const response = !previous && next
          ? await table.insert({user_id: userId, card_id: next.id, card_data: next})
          : next
            ? await table.update({card_data: next}).eq("user_id", userId).eq("card_id", previous.id)
            : await table.delete().eq("user_id", userId).eq("card_id", previous.id);
        if (response.error) throw response.error;
      } catch {
        if (mounted.current) { replace(previous); setWriteError(true); }
      }
    });
    queues.current.set(key, task);
    return task.finally(() => { if (queues.current.get(key) === task) queues.current.delete(key); });
  }, [publish, userId]);

  const toggleSaveToVault = useCallback((card: FeedCard, index?: number) =>
    mutate(card.base_id || card.id, current => {
      if (current) return undefined;
      if (index !== undefined) trackCardInteraction(index, 3);
      return {...card, stack_id: card.stack_id || "", date_added: new Date().toISOString()};
    }), [mutate, trackCardInteraction]);
  const deleteFromVault = useCallback((id: string) => mutate(id, () => undefined), [mutate]);
  const updateVaultCardAnnotation = useCallback((id:string, annotation:string) =>
    mutate(id, current => current && {...current, annotation}), [mutate]);
  const assignToFolder = useCallback((id:string, user_folder:string | undefined) =>
    mutate(id, current => current && {...current, user_folder}), [mutate]);
  const savedVaultCardIds = useMemo(() => new Set(savedVaultCards.map(c => c.base_id || c.id)), [savedVaultCards]);
  return { savedVaultCards, savedVaultCardIds, toggleSaveToVault, deleteFromVault,
    updateVaultCardAnnotation, assignToFolder, vaultStatus, vaultWriteError, retryVault };
}
