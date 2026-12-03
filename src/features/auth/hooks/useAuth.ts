import { useState, useEffect, useRef } from "react";
import { supabase } from "@/src/lib/supabase";
import type { Session } from "@supabase/supabase-js";

type Profile = { userId: string; complete?: boolean; failed?: boolean };

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [isRecoveringPassword, setIsRecoveringPassword] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [attempt, setAttempt] = useState(0);
  const owner = useRef<string | undefined>(undefined);
  const userId = session?.user.id;

  useEffect(() => {
    // INITIAL_SESSION supplies the initial snapshot through the same stream as sign-in.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (next?.user.id !== owner.current || !next) {
        setProfile(null);
        setIsRecoveringPassword(false);
      }
      owner.current = next?.user.id;
      if (event === "PASSWORD_RECOVERY" && next) setIsRecoveringPassword(true);
      setSession(next);
      setInitialized(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    async function load(id: string) {
      try {
        const { data, error } = await supabase.from("profiles")
          .select("has_completed_quiz").eq("id", id).maybeSingle();
        if (error) throw error;
        if (active && owner.current === id) setProfile({ userId: id, complete: !!data?.has_completed_quiz });
      } catch {
        if (active && owner.current === id) setProfile({ userId: id, failed: true });
      }
    }
    void load(userId);
    return () => { active = false; };
  }, [userId, attempt]);

  async function completeQuiz(preferences: Record<string, string>) {
    if (!userId) throw new Error("Please sign in again.");
    const { error } = await supabase.from("profiles").upsert({
      id: userId, has_completed_quiz: true, quiz_preferences: preferences,
    }, { onConflict: "id" });
    if (error) throw error;
    if (owner.current === userId) setProfile({ userId, complete: true });
  }
  return {
    session, isRecoveringPassword, setIsRecoveringPassword, completeQuiz,
    isLoading: !initialized || (!!userId && !isRecoveringPassword && profile?.userId !== userId),
    hasCompletedQuiz: profile?.userId === userId && !!profile?.complete,
    profileFailed: profile?.userId === userId && !!profile?.failed,
    retryProfile: () => { setProfile(null); setAttempt(n => n + 1); },
  };
}
