import type { ComponentPropsWithRef, ReactElement } from "react";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "@three-acts/utils";
import { panelHeaderClass } from "./styles";

type PanelHeaderProps = ComponentPropsWithRef<"header"> & {
  /** Compose the header with a Base UI part, e.g. `<Toolbar.Root />`. */
  render?: ReactElement<Record<string, unknown>>;
};

// Single source of truth for chrome header height (40px) and padding,
// shared by the records toolbar, record list pane, editor, and sidebar.
// Ordinary DOM props and the ref reach the rendered element.
export function PanelHeader({ className, render, ...props }: PanelHeaderProps) {
  return useRender({
    defaultTagName: "header",
    render,
    props: { ...props, className: cn(panelHeaderClass, className) }
  });
}
