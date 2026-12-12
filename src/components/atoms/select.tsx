import { CaretUpDownIcon, CheckIcon } from "@phosphor-icons/react";
import { Fragment, useRef, type ReactNode, type RefObject } from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { cn } from "../../lib/class-names";
import { ScrollArea } from "./scroll-area";
import { inputVariants, popupClass } from "./styles";

export type SelectOption = {
  label: string;
  value: string;
  /** Optional label tone, shared between the trigger and its option. */
  labelClassName?: string;
  /** Keep option identity registered while excluding it from visible choices. */
  hidden?: boolean;
  icon?: ReactNode;
  /** Optional right-aligned content, shown in both the trigger and open row. */
  trailing?: ReactNode;
  /** One line under the label in the open list, e.g. what a status means. Not shown in the trigger. */
  description?: string;
  /** The empty choice standing in for a value ("Choose a format…"): muted in the trigger, like a placeholder. */
  placeholder?: boolean;
  /** Heading for a run of options (e.g. the collection an item belongs to). Consecutive options sharing it form one group. */
  group?: string;
};

type SelectProps = {
  /** Accessible name when no surrounding `FormField` label names the trigger. */
  ariaLabel?: string;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  autoFocus?: boolean;
  /**
   * Borderless trigger for use inside `inputFrameClass` beside adornments
   * (the link control): the frame draws the border, fill and focus ring.
   */
  bare?: boolean;
  className?: string;
  /** Keep long menus below the trigger, matching its width and scrolling within a short panel. */
  compactPopup?: boolean;
  disabled?: boolean;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  /** Optional contextual header inside the popup, above the options. */
  popupHeader?: ReactNode;
  /** What the trigger shows for the chosen option, when it differs from the list (e.g. "Show Item 2 of 40"). */
  renderValue?: (option: SelectOption) => ReactNode;
  /** `md` (32px), the frames' select height in forms; `sm` (28px) sits beside buttons (a pager). */
  size?: "sm" | "md";
  value: string;
};

/** Escape, or Enter/Space on an option (a click with `detail === 0`, i.e. not from a pointer). */
function isKeyboardClose(event: Event | undefined) {
  return event instanceof KeyboardEvent || (event instanceof MouseEvent && event.detail === 0);
}

/** Consecutive options that share a `group` heading, in their original order. */
function groupRuns(options: SelectOption[]) {
  const runs: Array<{ group?: string; items: Array<{ option: SelectOption; index: number }> }> = [];
  options.forEach((option, index) => {
    const last = runs.at(-1);
    if (last && last.group === option.group) last.items.push({ option, index });
    else runs.push({ group: option.group, items: [{ option, index }] });
  });
  return runs;
}

// Base UI Select associates itself with a surrounding Field label automatically.
export function Select({ ariaLabel, autoFocus, bare, className, compactPopup, disabled, onValueChange, options, popupHeader, renderValue, size = "md", triggerRef: externalRef, value }: SelectProps) {
  const internalRef = useRef<HTMLButtonElement>(null);
  const triggerRef = externalRef ?? internalRef;
  const actionsRef = useRef<BaseSelect.Root.Actions>(null);
  const described = options.some((option) => option.description);
  const optionRows = groupRuns(options).map((run) => {
    const items = run.items.map(({ option, index }) => (
      <BaseSelect.Item
        className={cn(
          "flex cursor-default justify-between gap-2 rounded-cms-sm px-2 outline-none data-highlighted:bg-cms-raised",
          compactPopup && "data-selected:bg-cms-raised focus-visible:outline-solid focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-cms-pending",
          option.description ? "items-start py-2" : "items-center py-1.5",
          compactPopup && !option.description && "h-control-sm py-0"
        )}
        // Index-qualified: callers can't always guarantee unique, non-empty
        // values (an ignore sentinel, a blank header), so `value` alone
        // can't be trusted as a React key.
        key={`${index}-${option.value}`}
        disabled={option.hidden}
        hidden={option.hidden}
        style={option.hidden ? { display: "none" } : undefined}
        label={option.label}
        value={option.value}
      >
        <span className="flex min-w-0 flex-1 items-start justify-between gap-2">
          <span className="grid min-w-0 gap-0.5">
            <BaseSelect.ItemText className="inline-flex min-w-0 items-center gap-1.5">{option.icon}<span title={compactPopup ? option.label : undefined} className={cn("truncate", option.labelClassName)}>{option.label}</span></BaseSelect.ItemText>
            {option.description ? <span className="text-ui text-cms-subtle">{option.description}</span> : null}
          </span>
          {option.trailing}
        </span>
        {!compactPopup ? <BaseSelect.ItemIndicator className={cn("shrink-0 text-cms-accent", option.description && "mt-0.5")}>
          <CheckIcon aria-hidden="true" size={13} />
        </BaseSelect.ItemIndicator> : null}
      </BaseSelect.Item>
    ));
    return run.group === undefined ? <Fragment key={`run-${run.items[0]?.index}`}>{items}</Fragment> : (
      <BaseSelect.Group className="not-first:mt-1 not-first:border-t not-first:border-cms-line not-first:pt-1" key={`group-${run.items[0]?.index}`}>
        <BaseSelect.GroupLabel
          className={cn("px-2 pb-1 pt-1.5 text-micro font-medium uppercase tracking-label text-cms-subtle",
            compactPopup && "sticky top-0 z-1 truncate bg-cms-surface")}
          title={compactPopup ? run.group : undefined}
        >
          {run.group}
        </BaseSelect.GroupLabel>
        {items}
      </BaseSelect.Group>
    );
  });

  return (
    <BaseSelect.Root
      disabled={disabled}
      items={options}
      actionsRef={actionsRef}
      onOpenChange={(open, details) => {
        // Base UI returns focus to the trigger only once the 150ms exit
        // transition ends, and its focus trap holds focus in the fading popup
        // until then. Someone who chooses with Enter (or presses Escape) and
        // Tabs straight on would Tab from the popup and land on <body>. So a
        // keyboard close skips the exit transition: the popup unmounts in the
        // same commit and focus is back on the trigger before the next key.
        // Pointer closes keep their motion.
        if (!open && isKeyboardClose(details.event)) {
          actionsRef.current?.unmount();
          queueMicrotask(() => triggerRef.current?.focus({ preventScroll: true }));
        }
      }}
      onValueChange={(next) => {
        // Reordering related fields can unmount the old selected option.
        // Base UI reports null while reconciling that option list; it is not
        // an editor clearing the field. Our explicit empty option uses "".
        if (typeof next === "string") onValueChange(next);
      }}
      value={value}
    >
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        className={cn(
          inputVariants(),
          "flex items-center justify-between gap-2 text-left",
          size === "sm" ? "h-control-sm min-h-control-sm py-0" : "h-control",
          bare && "h-auto min-h-6.5 w-auto min-w-0 flex-1 self-stretch rounded-none border-0 bg-transparent shadow-none focus-visible:outline-none data-invalid:outline-none aria-invalid:outline-none",
          className
        )}
        data-frame-focus={bare ? "" : undefined}
        ref={triggerRef}
      >
        <BaseSelect.Value className="min-w-0 flex-1">
          {(selected: string) => {
            const match = options.find((option) => option.value === selected);

            if (match && renderValue) return <span className="block min-w-0 truncate">{renderValue(match)}</span>;
            if (match) {
              return <span className="flex min-w-0 items-center gap-1.5">{match.icon}<span title={compactPopup ? match.label : undefined} className={cn("min-w-0 flex-1 truncate", match.placeholder && "text-cms-subtle", match.labelClassName)}>{match.label}</span>{match.trailing}</span>;
            }

            // A value the option list doesn't know about (e.g. imported data)
            // still needs to be visible, rather than rendering an empty trigger.
            return selected ? <span className="text-cms-subtle">{selected}</span> : "";
          }}
        </BaseSelect.Value>
        <BaseSelect.Icon className="shrink-0 text-cms-subtle">
          <CaretUpDownIcon aria-hidden="true" size={13} />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner alignItemWithTrigger={!compactPopup} className="z-60 outline-none" sideOffset={4}>
          <BaseSelect.Popup
            className={cn(
              popupClass,
              "min-w-(--anchor-width) p-1 text-field",
              compactPopup ? "max-h-[min(18rem,var(--available-height))] w-(--anchor-width) overflow-hidden overscroll-contain px-1 py-0.75" : "max-h-(--available-height) overflow-auto",
              // Described options need room for their second line.
              described && "w-max max-w-[min(22rem,calc(100vw-2rem))]",
            )}
          >
            {popupHeader ? <div className="sticky top-0 z-1 border-b border-cms-line bg-cms-surface px-2 py-1.5">{popupHeader}</div> : null}
            {compactPopup ? (
              <ScrollArea
                className="w-full max-h-[calc(min(18rem,var(--available-height))-0.5rem)]"
                viewportClassName={cn(
                  "max-h-[calc(min(18rem,var(--available-height))-0.5rem)] overscroll-contain scroll-py-0.75 pr-2",
                  // Leave the sticky heading and a small gutter clear when
                  // keyboard navigation scrolls the focused option into view.
                  options.some(option => option.group) && "scroll-pt-7"
                )}
              >
                {optionRows}
              </ScrollArea>
            ) : optionRows}
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
