import { Menu } from "@base-ui/react/menu";
import { IconChevronDown, IconKey } from "@tabler/icons-react";
import clsx from "clsx";
import { openLicensePricing } from "@/editor/hooks/useLicense";
import { trialDaysLeft, type Access } from "@/shared/access";

const LICENSE_PAGE = "/editor.html?license=1";

function label(access: Access): string {
  switch (access.kind) {
    case "licensed":
      return "Licensed";
    case "trial":
      return `Trial · ${trialDaysLeft(access.trial)}d left`;
    case "free":
      return "Free";
    case "trialEnded":
      return "Trial ended";
    case "needsTrial":
      return "Free trial";
  }
}

function trialEndDate(endsAt: number): string {
  return new Date(endsAt).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export function LicenseMenu({ access }: { access: Access }) {
  const clean = access.kind === "licensed" || access.kind === "trial";

  return (
    <Menu.Root>
      <Menu.Trigger className="popup-ghost">
        <span className={clsx("size-1.5 rounded-full", clean ? "bg-[#70b38f]" : "bg-muted-foreground/60")} />
        {label(access)}
        <IconChevronDown size={12} stroke={2} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} collisionPadding={8} className="z-50">
          <Menu.Popup className="popup-menu w-[210px]">
            {access.kind === "licensed" ? (
              <>
                <div className="popup-menu-label truncate">{access.license.email}</div>
                <Menu.LinkItem href={LICENSE_PAGE} target="_blank" className="popup-menu-item">
                  <IconKey size={13} stroke={1.8} />
                  Manage license
                </Menu.LinkItem>
              </>
            ) : (
              <>
                {access.kind === "trial" && <div className="popup-menu-label truncate">Trial ends {trialEndDate(access.trial.endsAt)}</div>}
                <Menu.Item onClick={openLicensePricing} className="popup-menu-item popup-menu-gold">
                  {access.kind === "free" ? "Remove watermark" : "Get a license"}
                </Menu.Item>
                <Menu.LinkItem href={LICENSE_PAGE} target="_blank" className="popup-menu-item text-muted-foreground!">
                  <IconKey size={13} stroke={1.8} />
                  Have a license key?
                </Menu.LinkItem>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
