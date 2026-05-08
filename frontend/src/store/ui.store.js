import { create } from 'zustand';
export const useUiStore = create((set) => ({
    isUpgradeModalOpen: false,
    upgradeModalMessage: null,
    openUpgradeModal: (message) => set({ isUpgradeModalOpen: true, upgradeModalMessage: message ?? null }),
    closeUpgradeModal: () => set({ isUpgradeModalOpen: false, upgradeModalMessage: null }),
}));
