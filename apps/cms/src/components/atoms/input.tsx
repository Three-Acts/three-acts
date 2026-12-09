import type { ComponentPropsWithoutRef, ComponentPropsWithRef, ReactNode } from "react";
import { Search } from "lucide-react";
import { Input as BaseInput } from "@base-ui/react/input";
import { cn } from "@three-acts/utils";
import { FormField, type FormFieldProps } from "./form-field";
import { frameInputClass, inputFrameClass, inputVariants } from "./styles";

type InputProps = Omit<ComponentPropsWithoutRef<typeof BaseInput>, "className"> & {
  className?: string;
  /** Identifiers and slugs are scanned character by character, so set them in mono. */
  mono?: boolean;
  /**
   * Content inside the field's border before the text: an icon, or a control
   * such as a menu trigger. `type="search"` gets a search glyph.
   */
  leading?: ReactNode;
  /** Content inside the field's border after the text, e.g. a toggle. */
  trailing?: ReactNode;
  /** Classes for the shared border when `leading`/`trailing` are present (sizing, padding). */
  frameClassName?: string;
  /** Marks the field invalid when the error comes from outside a Base UI Field. */
  invalid?: boolean;
  /**
   * A label turns the input into a whole form field: the label (with the
   * required mark) above, then `description`, the input, and the error. The
   * same `FormField` shell wraps every other control (select, toggle, upload).
   */
  label?: FormFieldProps["label"];
  description?: FormFieldProps["description"];
  /** An error from outside the input (e.g. the API refused the value); needs `label`. */
  error?: FormFieldProps["error"];
  /** App wording for native validation failures; needs `label`. */
  messages?: FormFieldProps["messages"];
  /** Classes for the field shell when `label` is set (spacing in a form). */
  fieldClassName?: string;
};

/**
 * The one text field. A search box is this input with `type="search"`: the
 * same frame, focus ring and invalid border, plus a leading search glyph.
 * Adornments sit inside the border, so the field still reads as one control.
 * Given a `label`, it is also the whole form field (label, description, error).
 */
export function Input({ description, error, fieldClassName, label, messages, ...props }: InputProps) {
  if (label === undefined) return <InputControl {...props} />;
  return (
    <FormField className={fieldClassName} description={description} error={error} label={label} messages={messages} required={props.required}>
      <InputControl {...props} />
    </FormField>
  );
}

function InputControl({ className, frameClassName, invalid, leading, mono, trailing, ...props }: Omit<InputProps, "description" | "error" | "fieldClassName" | "label" | "messages">) {
  const start = leading ?? (props.type === "search" ? <Search aria-hidden="true" className="shrink-0 text-cms-subtle" size={13} /> : null);

  if (!start && !trailing) {
    return <BaseInput aria-invalid={invalid || undefined} className={cn(inputVariants(), "h-control-sm", mono && "font-mono tabular-nums", className)} {...props} />;
  }

  return (
    <InputFrame className={frameClassName} invalid={invalid}>
      {start}
      <FrameInput aria-invalid={invalid || undefined} className={cn(mono && "font-mono tabular-nums", className)} {...props} />
      {trailing}
    </InputFrame>
  );
}

/**
 * The input's border, fill and focus ring as a container, for composites that
 * put more than text inside one field (the link control's type menu, picker
 * and new-tab toggle). Pair with `FrameInput` for the text itself.
 */
export function InputFrame({ className, invalid, ...props }: ComponentPropsWithRef<"div"> & { invalid?: boolean }) {
  return <div className={cn(inputFrameClass, className)} data-invalid={invalid ? "" : undefined} {...props} />;
}

/** The bare text input inside an `InputFrame`: the frame draws its border and ring. */
export function FrameInput({ className, ...props }: Omit<ComponentPropsWithoutRef<typeof BaseInput>, "className"> & { className?: string }) {
  return <BaseInput className={cn(frameInputClass, className)} {...props} />;
}
