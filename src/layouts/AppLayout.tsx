import type { FeedCard } from "@/src/features/feed/types";
import React, { useCallback, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ParallaxBackground } from "@/src/components/ui/ParallaxBackground";
import SocraticChat from "@/src/features/chat/components/SocraticChat";

import {
  useNavigation,
} from "@/src/providers/NavigationProvider";
import { useFeedContext } from "@/src/features/feed/hooks/FeedProvider";
import { useVaultContext } from "@/src/features/vault/hooks/VaultProvider";

import { DesktopSidebar } from "./components/DesktopSidebar";
import { MobileHeader } from "./components/MobileHeader";
import { MobileTabBar } from "./components/MobileTabBar";
import { FeedTab } from "./components/FeedTab";
import { VaultTab } from "./components/VaultTab";
import { TrailsTab } from "./components/TrailsTab";

export const AppLayout: React.FC = () => {
  const {
    phoneTab,
    setPhoneTab,
    activeExploreIndex,
    activeTrailIndex,
    setActiveExploreIndex,
    setActiveTrailIndex,
    setIsConstellationOpen,
    setIsZenModeOpen,
    setIsDeepDiveOpen,
  } = useNavigation();

  const [chatCard, setChatCard] = useState<FeedCard | null>(null);

  const {
    feedCards,
    activeTrailCards,
    isFetchingInfinite,
    isFeedExhausted, feedError,
    fetchInfiniteFeed,
    trackCardInteraction,
    handleStartTrail,
  } = useFeedContext();

  const activeCard = phoneTab === "trail-view"
    ? activeTrailCards[activeTrailIndex] : feedCards[activeExploreIndex];
  const canChat = Boolean(activeCard?.philosopher && activeCard?.topic && activeCard.layoutVariant !== "interstitial");
  const openChat = () => { if (canChat) setChatCard(activeCard); };

  const {
    savedVaultCards,
    savedVaultCardIds,
    toggleSaveToVault,
    deleteFromVault, vaultStatus, retryVault, vaultWriteError,
    updateVaultCardAnnotation,
    assignToFolder,
  } = useVaultContext();

  const activeTabId =
    phoneTab === "trails" || phoneTab === "trail-view"
      ? "trails"
      : phoneTab === "vault"
        ? "vault"
        : "explore";

  const handleActiveCardChange = useCallback(
    (index: number) => {
      if (phoneTab === "trail-view") {
        setActiveTrailIndex(index);
      } else {
        setActiveExploreIndex(index);
      }
      trackCardInteraction(index, 1);
    },
    [
      phoneTab,
      trackCardInteraction,
      setActiveTrailIndex,
      setActiveExploreIndex,
    ],
  );

  const handleToggleSaveToVaultWrapper = useCallback(
    (index: number) => {
      const currentDeck =
        phoneTab === "trail-view"
          ? activeTrailCards
          : feedCards;
      const card = currentDeck[index];
      if (card) toggleSaveToVault(card, index);
    },
    [phoneTab, toggleSaveToVault, activeTrailCards, feedCards],
  );

  const handleOpenDeepDive = useCallback(
    (index: number) => {
      trackCardInteraction(index, 2);
    },
    [trackCardInteraction],
  );

  const handleStartTrailWrapper = useCallback(
    async (trailId: string) => {
      const success = await handleStartTrail(trailId);
      if (success) {
        setActiveTrailIndex(0);
        setPhoneTab("trail-view");
        setIsDeepDiveOpen(false);
      }
    },
    [handleStartTrail, setActiveTrailIndex, setPhoneTab, setIsDeepDiveOpen],
  );

  return (
    <div className="w-full h-[100dvh] bg-[#FAF8F3] flex flex-col sm:flex-row overflow-hidden transition-all duration-700 ease-out font-sans text-[#1C1C1E]">
      <DesktopSidebar
        activeTabId={activeTabId}
        setPhoneTab={(tab) => {
          setPhoneTab(tab);
          setChatCard(null);
        }}
        savedVaultCardsCount={savedVaultCards.length}
        setIsConstellationOpen={setIsConstellationOpen}
        onOpenChat={openChat} canChat={canChat}
        setIsZenModeOpen={setIsZenModeOpen}
      />

      <div className="relative z-10 flex-1 flex flex-col overflow-hidden w-full max-w-full">
        <MobileHeader
          phoneTab={phoneTab}
          setIsZenModeOpen={setIsZenModeOpen}
          onOpenChat={openChat} canChat={canChat}
          setIsConstellationOpen={setIsConstellationOpen}
        />

        {/* Single parallax instance for the entire stream */}
        {(phoneTab === "explore" || phoneTab === "trail-view") && (
          <ParallaxBackground />
        )}

        <div className="flex-1 relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
          <FeedTab
            id="thought-stream-explore"
            isActive={phoneTab === "explore"}
            cards={feedCards}
            isLoading={isFetchingInfinite}
            feedError={feedError}
            isFeedExhausted={isFeedExhausted}
            isTrailMode={false}
            onActiveCardChange={handleActiveCardChange}
            onFetchMore={fetchInfiniteFeed}
            savedVaultCardIds={savedVaultCardIds}
            onToggleSave={handleToggleSaveToVaultWrapper}
            onOpenDeepDive={handleOpenDeepDive}
          />

          <FeedTab
            id="thought-stream-trail-view"
            isActive={phoneTab === "trail-view"}
            cards={activeTrailCards}
            isLoading={isFetchingInfinite}
            isFeedExhausted={false}
            isTrailMode={true}
            onActiveCardChange={handleActiveCardChange}
            onFetchMore={fetchInfiniteFeed}
            savedVaultCardIds={savedVaultCardIds}
            onToggleSave={handleToggleSaveToVaultWrapper}
            onOpenDeepDive={handleOpenDeepDive}
          />

          <VaultTab vaultStatus={vaultStatus} retryVault={retryVault} vaultWriteError={vaultWriteError}
            isActive={phoneTab === "vault"}
            savedVaultCards={savedVaultCards}
            setPhoneTab={setPhoneTab}
            updateVaultCardAnnotation={updateVaultCardAnnotation}
            assignToFolder={assignToFolder}
            deleteFromVault={deleteFromVault}
          />

          <TrailsTab
            isActive={phoneTab === "trails"}
            onStartTrail={handleStartTrailWrapper}
          />

          <AnimatePresence>
            {chatCard && (
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[100] w-full h-full sm:h-[85vh] sm:max-h-[850px] sm:min-h-[600px] sm:max-w-[420px] sm:rounded-[32px] sm:shadow-[0_20px_60px_rgba(0,0,0,0.15),0_8px_20px_rgba(0,0,0,0.1)] bg-white overflow-hidden flex flex-col"
              >
                <SocraticChat
                  philosopher={chatCard.philosopher}
                  topic={chatCard.topic}
                  essayContext={chatCard.presentation?.reading_parts?.map(part => part.text).join(" ") ?? ""}
                  onClose={() => setChatCard(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <MobileTabBar
        activeTabId={activeTabId}
        setPhoneTab={(tab) => {
          setPhoneTab(tab);
          setChatCard(null);
        }}
        savedVaultCardsCount={savedVaultCards.length}
      />
    </div>
  );
};
