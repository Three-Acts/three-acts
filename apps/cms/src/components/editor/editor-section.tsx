import type { ReactNode } from "react";
import { eyebrowClass } from "../atoms";

/**
 * A titled group of fields. The heading level follows the page outline:
 * settings screens put sections straight under their h1 (the default h2);
 * the record editor nests them under the record title (h2) with `level={3}`.
 */
export function EditorSection({ children, level = 2, title }: { children: ReactNode; level?: 2 | 3; title: string }) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section className="border-b border-cms-line px-4 py-4 last:border-b-0">
      <Heading className={`mb-4 ${eyebrowClass}`}>{title}</Heading>
      {children}
    </section>
  );
}
