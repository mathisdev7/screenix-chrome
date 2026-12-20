import { useEffect, useState, useSyncExternalStore } from "react";
import { onAccessChanged, readAccess, type Access } from "@/shared/access";
import { reportFunnelStep } from "@/shared/funnel";
import { LICENSE_DASHBOARD_URL, LICENSE_PRICING_URL, licenseDisconnectUrl, onLicenseChanged, readLicense, refreshLicense, TERMS_URL, type License } from "@/shared/license";
import { reportTrialUsage } from "@/shared/trial";

export interface LicenseState {
  license: License | null;
  loading: boolean;
}

export function useLicense(): LicenseState {
  const [state, setState] = useState<LicenseState>({ license: null, loading: true });

  useEffect(() => {
    let active = true;
    const load = () => {
      void readLicense().then((license) => {
        if (active) setState({ license, loading: false });
      });
    };
    load();
    const unsubscribe = onLicenseChanged(load);
    void refreshLicense();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return state;
}

export function useAccess(): Access | null {
  const [access, setAccess] = useState<Access | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      void readAccess().then((next) => {
        if (active) setAccess(next);
      });
    };
    load();
    const unsubscribe = onAccessChanged(load);
    void refreshLicense();
    void reportTrialUsage();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return access;
}

export function openLicensePricing() {
  void reportFunnelStep("extension_upgrade_clicked");
  void chrome.tabs.create({ url: LICENSE_PRICING_URL });
}

export function openLicenseDashboard() {
  void chrome.tabs.create({ url: LICENSE_DASHBOARD_URL });
}

export function openLicenseDisconnect(licenseId: string | null) {
  void chrome.tabs.create({ url: licenseDisconnectUrl(licenseId) });
}

export function openTerms() {
  void chrome.tabs.create({ url: TERMS_URL });
}

let licenseDialogOpen = false;
const dialogListeners = new Set<() => void>();

function setLicenseDialogOpen(open: boolean) {
  licenseDialogOpen = open;
  for (const listener of dialogListeners) listener();
}

export function openLicenseDialog() {
  void reportFunnelStep("extension_license_dialog_opened");
  setLicenseDialogOpen(true);
}

export const closeLicenseDialog = () => setLicenseDialogOpen(false);

function subscribeToLicenseDialog(listener: () => void) {
  dialogListeners.add(listener);
  return () => dialogListeners.delete(listener);
}

export function useLicenseDialogOpen(): boolean {
  return useSyncExternalStore(subscribeToLicenseDialog, () => licenseDialogOpen);
}
