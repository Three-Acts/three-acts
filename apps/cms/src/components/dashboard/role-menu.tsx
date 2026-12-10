import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check } from "lucide-react";
import { cn } from "@three-acts/utils";
import { popupClass } from "../atoms";

export type RoleOption<T extends string> = {
  value: T;
  label: string;
  /** What the role can do, under its name. */
  description: string;
  icon: ReactNode;
  disabled?: boolean;
};

/** Something the picker opens against: a row's role cell, measured when the menu positions. */
export type RoleMenuAnchor = { getBoundingClientRect: () => DOMRect; contextElement?: Element };

type RoleMenuProps<T extends string> = {
  anchor: RoleMenuAnchor | null;
  label: string;
  onClose: () => void;
  onSelect: (role: T) => void;
  open: boolean;
  options: RoleOption<T>[];
  value: T | undefined;
};

/**
 * The role picker that Change role opens under a row, with the current role
 * ticked and what each role can do. Picking a role applies it straight away.
 */
export function RoleMenu<T extends string>({ anchor, label, onClose, onSelect, open, options, value }: RoleMenuProps<T>) {
  return (
    <Menu.Root onOpenChange={(next) => !next && onClose()} open={open}>
      <Menu.Portal>
        <Menu.Positioner align="start" anchor={anchor} className="z-60 outline-none" sideOffset={4}>
          <Menu.Popup aria-label={label} className={cn(popupClass, "w-77.5 p-1")}>
            <Menu.RadioGroup
              onValueChange={(next: T) => {
                if (next !== value) onSelect(next);
              }}
              value={value}
            >
              {options.map((option) => (
                <Menu.RadioItem
                  className="flex cursor-default items-start gap-2 rounded-cms-sm p-2 outline-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-cms-raised"
                  closeOnClick
                  disabled={option.disabled}
                  key={option.value}
                  value={option.value}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-1.5 text-field text-cms-text">
                      <span aria-hidden="true" className="grid size-3.5 place-items-center text-cms-muted">{option.icon}</span>
                      {option.label}
                    </span>
                    <span className="text-ui text-cms-subtle">{option.description}</span>
                  </span>
                  <Menu.RadioItemIndicator className="mt-0.5 text-cms-accent">
                    <Check aria-hidden="true" size={13} />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
