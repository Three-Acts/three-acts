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
  const ref = createRef<HTMLElement>();
  const html = renderToStaticMarkup(
    createElement(Bar, {
      edge: "top",
      end: createElement("button", null, "Save"),
      leading: createElement("span", null, "Logo"),
      ref,
      render: createElement("footer"),
      start: createElement("h2", null, "Title"),
      "data-testid": "bar"
    } as never)
  );
  assert.match(html, /^<footer[^>]*data-testid="bar"/);
  assert.match(html, /^<footer[^>]*class="[^"]*h-bar[^"]*"/);
  assert.match(html, /^<footer[^>]*class="[^"]*border-t[^"]*"/);
  assert.match(html, /^<footer[^>]*class="[^"]*pl-0[^"]*"/, "a leading cell sits flush with the edge");
  assert.ok(html.indexOf("Logo") < html.indexOf("Title") && html.indexOf("Title") < html.indexOf("Save"));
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
