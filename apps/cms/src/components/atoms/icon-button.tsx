import type { ButtonHTMLAttributes, ReactElement } from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import { cn } from "@three-acts/utils";
import { iconButtonVariants } from "./styles";

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Compose the button with a Base UI part, e.g. `<Toolbar.Button />`. */
  render?: ReactElement<Record<string, unknown>>;
  /** `md` (28px) matches a text field; `sm` (24px) sits beside small buttons and selects. */
  size?: "sm" | "md";
};

/** Icon-only action that sits raised off the panel, at input height by default. */
export function IconButton({ className, size = "md", type = "button", ...props }: IconButtonProps) {
  return <BaseButton className={cn(iconButtonVariants({ tone: "raised", size }), className)} type={type} {...props} />;
}
