import { create } from 'zustand';
import type { DemoQuotaFeature } from '../api/gateway';

/** What the self-serve demo's wall needs to say which wall it is. */
export interface DemoQuotaState {
  feature: DemoQuotaFeature;
  used: number;
  limit: number;
}

interface UiState {
  isUpgradeModalOpen: boolean;
  upgradeModalMessage: string | null;
  openUpgradeModal: (message?: string) => void;
  closeUpgradeModal: () => void;
  // Separate from the upgrade modal above, which serves paying pilot tenants and
  // offers "maybe later". This allowance never resets, so the only way on is to
  // talk to someone — and the modal carries the form to do it.
  demoQuota: DemoQuotaState | null;
  openDemoQuotaModal: (state: DemoQuotaState) => void;
  closeDemoQuotaModal: () => void;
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
  demoQuota: null,
  openDemoQuotaModal: (state) => set({ demoQuota: state }),
  closeDemoQuotaModal: () => set({ demoQuota: null }),
  tenantInactive: false,
  setTenantInactive: (value) => set({ tenantInactive: value }),
  tenantUnassigned: false,
  setTenantUnassigned: (value) => set({ tenantUnassigned: value }),
}));
