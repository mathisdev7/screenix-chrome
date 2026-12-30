import clsx from "clsx";
import { buyLabel, exportsWatermarked, trialDaysLeft, type Access } from "@/shared/access";
import { openLicenseDialog, openLicensePricing, useAccess } from "../hooks/useLicense";

function statusText(access: Access): string {
  switch (access.kind) {
    case "licensed":
      return "Licensed · no watermark";
    case "trial": {
      const days = trialDaysLeft(access.trial);
      return `Free trial · ${days} ${days === 1 ? "day" : "days"} left · ${exportsWatermarked(access) ? "exports have a watermark" : "no watermark"}`;
    }
    case "free":
      return "Free · exports have a watermark";
    case "trialEnded":
      return "Trial ended · exports have a watermark";
    case "needsTrial":
      return "Start your free trial from the toolbar";
  }
}

export function LicenseStatus() {
  const access = useAccess();
  if (!access) return null;
  const licensed = access.kind === "licensed";

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        title={licensed ? "Manage your license" : "Activate a license key"}
        onClick={openLicenseDialog}
        className="flex h-7 max-w-[320px] items-center gap-2 rounded-lg border px-3 text-xs transition-colors hover:bg-accent/70"
      >
        <span className={clsx("size-1.5 shrink-0 rounded-full", exportsWatermarked(access) ? "bg-[#d9a45a]" : "bg-[#70b38f]")} />
        <span className="truncate">{statusText(access)}</span>
      </button>
      {!licensed && (
        <button type="button" onClick={openLicensePricing} className="gold-button flex h-7 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-xs">
          {buyLabel(access)}
        </button>
      )}
    </div>
  );
}
