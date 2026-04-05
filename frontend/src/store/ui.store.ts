import { create } from 'zustand';

interface UiState {
  isUpgradeModalOpen: boolean;
  upgradeModalMessage: string | null;
  openUpgradeModal: (message?: string) => void;
  closeUpgradeModal: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  isUpgradeModalOpen: false,
  upgradeModalMessage: null,
  openUpgradeModal: (message) =>
    set({ isUpgradeModalOpen: true, upgradeModalMessage: message ?? null }),
  closeUpgradeModal: () => set({ isUpgradeModalOpen: false, upgradeModalMessage: null }),
}));
