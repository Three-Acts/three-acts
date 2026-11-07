import React from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
/** Raw HTML is skipped; react-markdown's default URL policy rejects unsafe schemes. */
export function MarkdownPreview({ source }: { source: string }) {
  return <div className="grid min-w-0 max-w-none gap-3 whitespace-normal text-ui leading-5 [&_h1]:m-0 [&_h1]:font-semibold [&_h2]:m-0 [&_h2]:font-semibold [&_h3]:m-0 [&_h3]:font-semibold [&_p]:m-0 [&_ul]:my-0 [&_ol]:my-0 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6 [&_blockquote]:my-0 [&_blockquote]:border-l-2 [&_blockquote]:border-cms-line-strong [&_blockquote]:pl-3 [&_pre]:m-0 [&_pre]:overflow-auto [&_pre]:rounded-cms-sm [&_pre]:bg-cms-surface [&_pre]:p-2 [&_table]:w-full [&_table]:border-collapse [&_th]:text-left [&_th]:font-medium [&_td]:align-top [&_a]:text-cms-accent [&_a]:underline" data-markdown-preview=""> <Markdown remarkPlugins={[remarkGfm]} skipHtml>{source}</Markdown></div>;
}
