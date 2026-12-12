import { effectiveInventory, isInventoryCount } from "@three-acts/sdk/commerce";
import type { CmsRecord } from "../cms/types";

/** Base the current count on the last successful save, even while autosave is pending. */
export function inventoryGuidance(draft: CmsRecord, saved: CmsRecord | null): string {
  const live = saved?.liveValues;
  const proposed = draft.values.inventory ?? 0;
  const tracked = draft.values.availability === "in_stock" || draft.values.availability === "low_stock";
  const advice = tracked && proposed === 0 ? " Enter units or choose Out of stock or Pre-order." : "";
  if (live?.availability === "preorder") return "Pre-orders do not use inventory." + advice;
  if (!live || (live.availability !== "in_stock" && live.availability !== "low_stock")) {
    return "Enter whole units. Sales can start after publication." + advice;
  }
  if (!isInventoryCount(live.inventory)) return "Sales paused. Publish a whole number of available units.";
  const current = effectiveInventory(live.inventory, saved?.values.inventory);
  const label = `${current} available now.`;
  if (advice) return label + (draft.publishStatus === "draft" && current > 0 ? " Saving 0 stops sales immediately." : "") + advice;
  if (isInventoryCount(proposed)) {
    const next = effectiveInventory(live.inventory, proposed);
    const extra = proposed > live.inventory ? ` Publish to sell all ${proposed}.` : "";
    if (current !== next) return `${label} Saving changes the limit to ${next} immediately.${extra}`;
    if (extra) return label + extra;
  }
  if (current < live.inventory) return `${label} This draft holds back ${live.inventory - current} of ${live.inventory} published ${live.inventory === 1 ? "unit" : "units"}.`;
  return label + " Reductions apply on save. Publish to increase stock.";
}
