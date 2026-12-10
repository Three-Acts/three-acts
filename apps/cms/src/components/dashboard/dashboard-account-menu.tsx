import { Menu } from "@base-ui/react/menu";
import { cn } from "@three-acts/utils";
import { LogOut } from "lucide-react";
import { Avatar, focusRing, popupClass } from "../atoms";

type DashboardAccountMenuProps = {
  email?: string;
  name: string;
  onSignOut: () => Promise<void>;
};

/** The signed-in person's avatar, opening their name, email and Sign out. */
export function DashboardAccountMenu({ email, name, onSignOut }: DashboardAccountMenuProps) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={`Account: ${name}`} className={cn("rounded-full", focusRing)}>
        <Avatar name={name} />
      </Menu.Trigger>
      <Menu.Portal>
        {/* Hangs 4px below the 40px header rather than the 28px avatar. */}
        <Menu.Positioner align="end" className="z-60 outline-none" sideOffset={10}>
          <Menu.Popup className={cn(popupClass, "w-52 p-1 text-ui")}>
            <div className="px-2 pb-1.5 pt-1">
              <p className="m-0 truncate font-semibold text-cms-text">{name}</p>
              {email ? <p className="m-0 truncate text-cms-subtle">{email}</p> : null}
            </div>
            <Menu.Separator className="mx-1 my-1 h-px bg-cms-line" />
            <Menu.Item className="flex cursor-default items-center gap-2 rounded-cms-sm px-2 py-1.5 outline-none data-highlighted:bg-cms-raised" onClick={() => void onSignOut()}>
              <LogOut aria-hidden="true" size={13} />
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
