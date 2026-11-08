import React from "react";
import { createRoot } from "react-dom/client";
import * as RecordEditor from "./components/editor/record-editor";
import { createStore } from "./workspace/store";

const probe = window as any;
const collection = { id: "ref-check", label: "Ref check", titleField: "title", fields: [], mode: "editorial" };
const record = { id: "record-1", publishStatus: "draft", createdAt: "", modifiedAt: "", values: { title: "Ref check" }, liveValues: null };
const view = { collection, record, selectedId: "record-1", isDirty: false, isSaving: false, hasConflict: false, saveIssue: null, saveIssueKind: null, fieldErrors: [], statusIssue: null, loadError: null, autosaves: false, uploadingField: null, autosave: { phase: "idle" }, differsFromLive: false, referenceUses: null };
const source = { store: createStore<unknown>({}), view: () => view, actions: { peekFocusIntent: () => "heading", consumeFocusIntent: () => { probe.focusIntentConsumed = (probe.focusIntentConsumed ?? 0) + 1; }, save() {}, flush() {} } } as never;
let unmount = () => {};

probe.mountObjectRef = () => {
  const ref = React.createRef<HTMLElement>();
  probe.objectRef = ref;
  const root = createRoot(document.getElementById("app")!);
  root.render(React.createElement(RecordEditor.Provider, { source }, React.createElement(RecordEditor.Root, { ref, "aria-label": "Object editor", "data-test-ref": "object" }, React.createElement("button", { id: "object-focus-target", "data-record-heading": "", tabIndex: -1 }, "Heading"))));
  unmount = () => root.unmount();
};

probe.mountCallbackRef = () => {
  const calls: Array<string | null> = [];
  const nodes: Array<HTMLElement | null> = [];
  probe.callbackCalls = calls;
  probe.callbackNodes = nodes;
  const callback: React.Ref<HTMLElement> = node => { calls.push(node?.tagName.toLowerCase() ?? null); nodes.push(node); };
  const root = createRoot(document.getElementById("app")!);
  root.render(React.createElement(RecordEditor.Provider, { source }, React.createElement(RecordEditor.Root, { ref: callback, "aria-label": "Callback editor", "data-test-ref": "callback" }, React.createElement("button", { id: "callback-focus-target", "data-record-heading": "", tabIndex: -1 }, "Heading"))));
  unmount = () => root.unmount();
};

probe.unmountRootCheck = () => unmount();
probe.rootCheckReady = true;
