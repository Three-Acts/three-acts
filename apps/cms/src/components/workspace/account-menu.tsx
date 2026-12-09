import { Menu } from "@base-ui/react/menu";
import type { AuthUser } from "@three-acts/auth";
import { cn } from "@three-acts/utils";
import { ChevronDown, LogOut, UserCircle } from "lucide-react";
import { buttonVariants, popupClass } from "../atoms";

export function AccountMenu({ onSignOut, user }: { onSignOut: () => Promise<void>; user: AuthUser }) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={`Account: ${user.name}`} className={cn(buttonVariants({ variant: "ghost" }), "max-w-50 gap-1.5")}>
        <UserCircle aria-hidden="true" size={15} />
        <span className="hidden truncate sm:inline">{user.name}</span>
        <ChevronDown aria-hidden="true" size={12} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" className="z-60 outline-none" sideOffset={4}>
          <Menu.Popup className={cn(popupClass, "min-w-52 p-1 text-ui")}>
            <div className="px-2 pb-1.5 pt-1">
              <p className="m-0 text-ui text-cms-subtle">Signed in as</p>
              <p className="m-0 truncate text-ui font-medium text-cms-text">{user.email ?? user.name}</p>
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
