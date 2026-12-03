import type { PhoneTab } from "@/src/providers/NavigationProvider";
import { useRecommendations } from "./useRecommendations";
import { feedStorage } from "./feedStorage";
import { useState, useCallback, useRef, useMemo, useEffect } from "react";
import type { FeedCard } from "@/src/features/feed/types";
import { getRandomInterstitial } from "@/src/data/interstitials";
import { READING_TRAILS } from "@/src/data/trailsData";

import { supabase } from "@/src/lib/supabase";

export function useFeed(phoneTab: PhoneTab, userId: string, enabled: boolean) {
  const storage = useMemo(() => feedStorage(userId), [userId]);
  const [feedError, setFeedError] = useState(false);
  const [feedCards, setFeedCards] = useState<FeedCard[]>([]);
  const [activeTrailCards, setActiveTrailCards] = useState<FeedCard[]>([]);
  const [isFetchingInfinite, setIsFetchingInfinite] = useState(false);
  const [isFeedExhausted, setIsFeedExhausted] = useState(false);

  const feedCardsRef = useRef<FeedCard[]>(feedCards);
  feedCardsRef.current = feedCards;

  const feedExhaustedRef = useRef(false);
  const { isQuizSeeded, recordInterest, topTopics } = useRecommendations(
    userId,
    enabled,
    storage,
  );
  const feedRequest = useRef<AbortController | null>(null);
  const trailRequest = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      feedRequest.current?.abort();
      trailRequest.current?.abort();
    },
    [],
  );

  const trackCardInteraction = useCallback(
    (index: number, weight: number) => {
      const card = (phoneTab === "trail-view" ? activeTrailCards : feedCards)[
        index
      ];
      if (card) recordInterest(card, weight);
    },
    [phoneTab, activeTrailCards, feedCards, recordInterest],
  );

  const fetchInfiniteFeed = useCallback(async () => {
    if (
      !isQuizSeeded ||
      feedRequest.current ||
      phoneTab !== "explore" ||
      feedExhaustedRef.current
    )
      return;
    const request = new AbortController();
    feedRequest.current = request;
    setFeedError(false);
    setIsFetchingInfinite(true);

    try {
      const sortedInterests = topTopics();
      const localSeenIds = storage.seen();
      const currentSeenIds = feedCardsRef.current
        .filter((c) => c.layoutVariant !== "interstitial")
        .map((c) => c.base_id || c.id);

      const seenIds = Array.from(new Set([...localSeenIds, ...currentSeenIds]));

      const { data: newFeedItems, error: invokeError } =
        await supabase.functions.invoke("generate", {
          signal: request.signal,
          body: {
            rabbitHoleContext:
              sortedInterests.length > 0 ? sortedInterests : undefined,
            seenIds,
          },
        });

      if (request.signal.aborted) return;
      if (invokeError) throw invokeError;
      if (!Array.isArray(newFeedItems))
        throw new Error("Invalid feed response");
      if (newFeedItems.length === 0) {
        feedExhaustedRef.current = true;
        setIsFeedExhausted(true);
        return;
      }
      const newFeed = [...feedCardsRef.current];
      let currentCount = feedCardsRef.current.filter(
        (c) => c.layoutVariant !== "interstitial",
      ).length;

      newFeedItems.forEach((card) => {
        newFeed.push(card);
        currentCount++;
        if (currentCount % 4 === 0) {
          const interstitial = getRandomInterstitial();
          newFeed.push({
            ...interstitial,
            id: `interstitial-${Date.now()}-${currentCount}`,
          });
        }
      });
      feedCardsRef.current = newFeed;

      storage.write(
        "seenCards",
        Array.from(
          new Set([
            ...storage.seen(),
            ...newFeedItems.map((c) => c.base_id || c.id),
          ]),
        ).slice(-500),
      );
      setFeedCards(newFeed);
    } catch (err: unknown) {
      if (request.signal.aborted) return;
      setFeedError(true);
      console.error(err);
    } finally {
      feedRequest.current = null;
      if (!request.signal.aborted) setIsFetchingInfinite(false);
    }
  }, [phoneTab, isQuizSeeded, storage, topTopics]);

  useEffect(() => {
    if (
      isQuizSeeded &&
      feedCardsRef.current.length === 0 &&
      phoneTab === "explore"
    ) {
      fetchInfiniteFeed();
    }
  }, [isQuizSeeded, fetchInfiniteFeed, phoneTab]);

  const handleStartTrail = useCallback(async (trailId: string) => {
    const trail = READING_TRAILS.find((t) => t.id === trailId);
    if (!trail) return false;
    trailRequest.current?.abort();
    const request = new AbortController();
    trailRequest.current = request;

    try {
      const { data: trailCards, error } = await supabase
        .from("feed_cards")
        .select("*")
        .eq("stack_id", trailId)
        .order("id", { ascending: true })
        .abortSignal(request.signal);
      if (request.signal.aborted) return false;

      if (error) throw error;
      if (!trailCards || trailCards.length === 0) return false;

      const mappedCards = trailCards.map((c) => ({
        ...c,
        layoutVariant: c.layout_variant,
      }));
      setActiveTrailCards(mappedCards);
      return true;
    } catch (err) {
      if (!request.signal.aborted) console.error("Failed to load trail:", err);
      return false;
    }
  }, []);

  return useMemo(
    () => ({
      feedCards,
      activeTrailCards,
      isFetchingInfinite,
      isFeedExhausted,
      feedError,
      trackCardInteraction,
      fetchInfiniteFeed,
      handleStartTrail,
    }),
    [
      feedCards,
      activeTrailCards,
      isFetchingInfinite,
      isFeedExhausted,
      feedError,
      trackCardInteraction,
      fetchInfiniteFeed,
      handleStartTrail,
    ],
  );
}
