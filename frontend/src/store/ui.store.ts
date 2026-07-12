import { create } from 'zustand';

interface UiState {
  isUpgradeModalOpen: boolean;
  upgradeModalMessage: string | null;
  openUpgradeModal: (message?: string) => void;
  closeUpgradeModal: () => void;
  tenantInactive: boolean;
  setTenantInactive: (value: boolean) => void;
  tenantUnassigned: boolean;
  setTenantUnassigned: (value: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  isUpgradeModalOpen: false,
  upgradeModalMessage: null,
  openUpgradeModal: (message) =>
    set({ isUpgradeModalOpen: true, upgradeModalMessage: message ?? null }),
  closeUpgradeModal: () => set({ isUpgradeModalOpen: false, upgradeModalMessage: null }),
  tenantInactive: false,
  setTenantInactive: (value) => set({ tenantInactive: value }),
  tenantUnassigned: false,
  setTenantUnassigned: (value) => set({ tenantUnassigned: value }),
}));
