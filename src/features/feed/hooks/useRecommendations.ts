import { useState, useCallback, useRef, useEffect } from "react";
import { supabase } from "@/src/lib/supabase";
import type { FeedCard } from "../types";
import type { feedStorage } from "./feedStorage";

export function useRecommendations(
  userId: string,
  enabled: boolean,
  storage: ReturnType<typeof feedStorage>,
) {
  const [isQuizSeeded, setIsQuizSeeded] = useState(false);
  const sessionInterests = useRef<Record<string, number>>({});
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const seedFromQuiz = async () => {
      try {
        sessionInterests.current = storage.interests();
        if (storage.seeded()) return;
        const { data } = await supabase
          .from("profiles")
          .select("quiz_preferences")
          .eq("id", userId)
          .single();

        if (active && data?.quiz_preferences) {
          const prefs = data.quiz_preferences as Record<string, string>;
          const initialConcepts: string[] = [];

          if (prefs.failure === "fear" || prefs.intent === "hard_time") {
            initialConcepts.push(
              "Stoicism",
              "Resilience",
              "Overcoming Adversity",
            );
          }
          if (prefs.craving === "silence") {
            initialConcepts.push(
              "Mindfulness",
              "Inner Peace",
              "Epictetus",
              "Buddhism",
            );
          }
          if (prefs.craving === "ideas" || prefs.intent === "perspective") {
            initialConcepts.push(
              "Metaphysics",
              "Existentialism",
              "Plato",
              "Nietzsche",
            );
          }
          if (prefs.knowledge === "change_world") {
            initialConcepts.push(
              "Ethics",
              "Action",
              "Sartre",
              "Simone de Beauvoir",
            );
          }
          if (prefs.uncertainty === "embrace") {
            initialConcepts.push("Absurdism", "Albert Camus", "Existentialism");
          }

          initialConcepts.forEach((concept) => {
            sessionInterests.current[concept] =
              (sessionInterests.current[concept] || 0) + 10;
          });

          storage.write("sessionInterests", sessionInterests.current);
          storage.write("quizSeeded", true);
        }
      } catch (err) {
        console.error("Failed to seed recommendations from quiz:", err);
      } finally {
        if (active) setIsQuizSeeded(true);
      }
    };

    void seedFromQuiz();
    return () => {
      active = false;
    };
  }, [enabled, userId, storage]);

  const flush = useCallback(() => {
    saveTimeoutRef.current = null;
    const interestKeys = Object.keys(sessionInterests.current);
    if (interestKeys.length > 100) {
      const sortedInterests = Object.entries(sessionInterests.current).sort(
        (a, b) => (b[1] as number) - (a[1] as number),
      );
      sessionInterests.current = Object.fromEntries(
        sortedInterests.slice(0, 100),
      );
    }
    storage.write("sessionInterests", sessionInterests.current);
  }, [storage]);

  useEffect(
    () => () => {
      if (saveTimeoutRef.current !== null) {
        clearTimeout(saveTimeoutRef.current);
        flush();
      }
    },
    [flush],
  );

  const recordInterest = useCallback(
    (card: FeedCard, weight: number) => {
      if (card.layoutVariant === "interstitial") return;
      sessionInterests.current[card.philosopher] =
        (sessionInterests.current[card.philosopher] || 0) + weight;
      sessionInterests.current[card.topic] =
        (sessionInterests.current[card.topic] || 0) + weight;

      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(flush, 1000);
    },
    [flush],
  );

  const topTopics = useCallback(
    () =>
      Object.entries(sessionInterests.current)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([topic]) => topic),
    [],
  );
  return { isQuizSeeded, recordInterest, topTopics };
}
