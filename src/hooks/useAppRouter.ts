import { useEffect } from "react";
import { useAuth } from "@/src/features/auth/hooks/useAuth";

export const useAppRouter = () => {
  const auth = useAuth();
  const {session, isLoading, profileFailed, isRecoveringPassword, hasCompletedQuiz} = auth;
  let currentRoute = "";
  if (!isLoading) {
    if (isRecoveringPassword) {
      currentRoute = "/reset-password";
    } else if (!session) {
      currentRoute = "/auth";
    } else if (!profileFailed && !hasCompletedQuiz) {
      currentRoute = "/quiz";

    }
  }

  useEffect(() => {
    if (!isLoading && currentRoute !== "") {
      if (window.location.pathname !== currentRoute) {
        window.history.replaceState(null, "", currentRoute);
      }
    }
  }, [currentRoute, isLoading]);

  return auth;
};
