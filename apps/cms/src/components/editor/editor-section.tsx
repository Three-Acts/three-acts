import type { ReactNode } from "react";
import { cn } from "@three-acts/utils";
import { eyebrowClass } from "../atoms";

/**
 * A titled group of fields. The heading level follows the page outline:
 * settings screens put sections straight under their h1 (the default h2);
 * the record editor nests them under the record title (h2) with `level={3}`.
 */
export function EditorSection({ children, className, level = 2, title }: { children: ReactNode; className?: string; level?: 2 | 3; title: string }) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section className={cn("border-b border-cms-line px-4 py-4 last:border-b-0", className)}>
      <Heading className={`mb-4 ${eyebrowClass}`}>{title}</Heading>
      {children}
    </section>
  );
}
