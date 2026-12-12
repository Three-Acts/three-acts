import { Menu } from "@base-ui/react/menu";
import type { Ref } from "react";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/class-names";
import { iconButtonVariants, MenuItems, MenuPopup, type MenuItemOption } from "../atoms";

export type CardMenuItem = MenuItemOption;

/** The ⋯ menu on a directory card. Danger items come last, after a separator. */
export function CardMenu({ items, label, triggerRef }: { items: CardMenuItem[]; label: string; triggerRef?: Ref<HTMLButtonElement> }) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} ref={triggerRef} className={cn(iconButtonVariants({ tone: "bare", size: "sm" }), "data-popup-open:bg-cms-raised data-popup-open:text-cms-text")}>
        <DotsThreeIcon aria-hidden="true" size={14} />
      </Menu.Trigger>
      <MenuPopup className="w-52">
        <MenuItems items={items} />
      </MenuPopup>
    </Menu.Root>
  );
}
