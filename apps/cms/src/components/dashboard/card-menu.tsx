import type { ReactNode } from "react";
import { Fragment } from "react";
import { Menu } from "@base-ui/react/menu";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@three-acts/utils";
import { iconButtonVariants, popupClass } from "../atoms";

export type CardMenuItem = {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  /** Destructive: danger text, after a separator. */
  danger?: boolean;
};

/** The ⋯ menu on a directory card. Danger items come last, after a separator. */
export function CardMenu({ items, label }: { items: CardMenuItem[]; label: string }) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} className={cn(iconButtonVariants({ tone: "bare", size: "sm" }), "data-popup-open:bg-cms-raised data-popup-open:text-cms-text")}>
        <MoreHorizontal aria-hidden="true" size={14} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" className="z-60 outline-none" sideOffset={4}>
          <Menu.Popup className={cn(popupClass, "w-52 p-1 text-ui")}>
            {items.map((item, index) => (
              <Fragment key={item.label}>
                {item.danger && index > 0 && !items[index - 1].danger ? <Menu.Separator className="mx-1 my-1 h-px bg-cms-line" /> : null}
                <Menu.Item
                  className={cn(
                    "flex cursor-default items-center gap-2 rounded-cms-sm px-2 py-1.5 outline-none data-disabled:pointer-events-none data-disabled:opacity-50",
                    item.danger ? "text-cms-danger data-highlighted:bg-cms-danger-surface" : "data-highlighted:bg-cms-raised"
                  )}
                  disabled={item.disabled}
                  onClick={item.onSelect}
                >
                  <span aria-hidden="true" className={cn("grid size-3.5 place-items-center", item.danger ? "" : "text-cms-muted")}>{item.icon}</span>
                  {item.label}
                </Menu.Item>
              </Fragment>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
