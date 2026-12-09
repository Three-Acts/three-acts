import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { createElement, createRef, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// The root test run has no tsconfig, so TSX compiles to classic `React.createElement` calls.
(globalThis as { React?: typeof React }).React = React;
const Toolbar = await import("../src/components/workspace/toolbar");
const { Bar } = await import("../src/components/atoms/bar");
const RecordEditor = await import("../src/components/editor/record-editor");
const { createStore } = await import("../src/workspace/store");

// F7 residue: custom parts take ordinary DOM props and compose them.

test("Toolbar.Root and Search pass DOM props through (F7)", () => {
  const html = renderToStaticMarkup(
    createElement(
      Toolbar.Root,
      { title: "Articles", className: "extra-root", "data-testid": "toolbar", id: "records-toolbar" } as never,
      createElement(Toolbar.Search, { value: "", onChange: () => {}, className: "extra-search", "data-testid": "search" } as never)
    )
  );
  assert.match(html, /<header[^>]*class="[^"]*extra-root/);
  assert.match(html, /<header[^>]*data-testid="toolbar"/);
  assert.match(html, /<header[^>]*id="records-toolbar"/);
  assert.match(html, /data-testid="search"/);
  assert.match(html, /class="[^"]*extra-search/);
});

test("Toolbar.Root of kind assets is a container for its compact labels", () => {
  const html = renderToStaticMarkup(createElement(Toolbar.Root, { kind: "assets", title: "Assets" } as never, createElement(Toolbar.Title)));
  assert.match(html, /<header[^>]*class="[^"]*@container\/toolbar/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(Toolbar.Root, { title: "Articles" } as never, null)), /@container/);
});

test("Bar lays out leading, start and end with its edge, and composes a tag", () => {
  const html = renderToStaticMarkup(
    createElement(Bar, {
      className: "border-cms-line-strong",
      edge: "top",
      end: createElement("button", null, "Save"),
      leading: createElement("span", null, "Logo"),
      render: createElement("footer"),
      start: createElement("h2", null, "Title"),
      "data-testid": "bar"
    } as never)
  );
  const root = html.match(/^<footer[^>]*class="([^"]*)"/)?.[1].split(" ") ?? [];
  assert.match(html, /^<footer[^>]*data-testid="bar"/);
  for (const name of ["flex", "h-bar", "items-center", "gap-2", "pr-3", "border-t", "pl-0"]) assert.ok(root.includes(name), `root has ${name}`);
  assert.ok(root.includes("border-cms-line-strong") && !root.includes("border-cms-line"), "a caller's border colour replaces the default");
  const slot = (content: string) => html.match(new RegExp(`<div class="([^"]*)">${content}`))?.[1].split(" ") ?? [];
  assert.ok(["flex-1", "min-w-0"].every((name) => slot("<h2>").includes(name)), "start fills and can shrink");
  assert.ok(["ml-auto", "shrink-0"].every((name) => slot("<button>").includes(name)), "end hugs the far edge");
  assert.ok(html.indexOf("Logo") < html.indexOf("Title") && html.indexOf("Title") < html.indexOf("Save"));

  const plain = renderToStaticMarkup(createElement(Bar, { start: "x" } as never)).match(/^<div[^>]*class="([^"]*)"/)?.[1].split(" ") ?? [];
  assert.ok(plain.includes("border-b") && plain.includes("pl-3"), "a bottom edge and 12px sides by default");
  assert.doesNotMatch(renderToStaticMarkup(createElement(Bar, { edge: "none", start: "x" } as never)), /border-/);
});

function Harness({ children }: { children: ReactNode }) {
  const record = { id: "r1", publishStatus: "draft", createdAt: "c", modifiedAt: "m", values: { title: "Hello" }, liveValues: null };
  const collection = { id: "articles", label: "Articles", titleField: "title", fields: [{ key: "title", label: "Title", type: "text" }], listColumns: [], count: 1, queuedCount: 0 };
  const store = createStore({});
  const view = () => ({ collection, record, selectedId: "r1", isDirty: false, isSaving: false, hasConflict: false, saveIssue: null, saveIssueKind: null, fieldErrors: [], statusIssue: null, loadError: null, autosaves: false, uploadingField: null, autosave: { phase: "idle" }, differsFromLive: false });
  const source = { store, view, actions: {} } as never;
  return createElement(RecordEditor.Provider, { source }, createElement(RecordEditor.Scope, null, children));
}

test("RecordEditor.Title and StatusLine pass DOM props and refs through (F7)", () => {
  const ref = createRef<HTMLDivElement>();
  const html = renderToStaticMarkup(
    createElement(
      Harness,
      null,
      createElement(RecordEditor.Title, { className: "extra-title", "data-testid": "title" } as never),
      createElement(RecordEditor.StatusLine, { className: "extra-line", "data-testid": "line", ref } as never, "Saved")
    )
  );
  assert.match(html, /data-testid="title"[^>]*>|class="[^"]*extra-title[^"]*"[^>]*data-testid="title"/);
  assert.match(html, /class="[^"]*extra-title/);
  assert.match(html, /data-record-heading/);
  assert.match(html, /data-testid="line"/);
  assert.match(html, /class="[^"]*extra-line/);
});
