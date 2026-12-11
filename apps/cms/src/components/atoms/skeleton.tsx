import { cn } from "@three-acts/sdk/ui";

/** A placeholder bar while content loads. Size it with classes; it pulses only when motion is welcome. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block rounded-cms-sm bg-cms-raised motion-safe:animate-pulse", className)} />;
}
