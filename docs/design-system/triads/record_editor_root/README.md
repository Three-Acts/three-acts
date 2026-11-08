# RecordEditor.Root verifier evidence

`ref-composition-check.mjs` is a self-contained temporary browser check for the
bounded ref-composition fix. From the repository root, run:

```sh
node docs/design-system/triads/record_editor_root/ref-composition-check.mjs
```

It requires the repository's installed `playwright-core`, Vite and local Chrome.
The runner copies the preserved `root-ref-harness.html` and
`root-ref-harness.tsx` into temporary CMS paths, starts Vite on an available
loopback port, checks object and callback refs plus internal focus intent, then
stops Vite and removes only those temporary files. It refuses to overwrite any
existing temporary fixture. The JSON result is written here as
`ref-verifier-test.json`.

The harness mounts the real `RecordEditor.Provider` and `RecordEditor.Root` with
a selected record and a `heading` focus intent. It checks that each consumer
ref receives the rendered `<section>`, that the internal ref still finds and
focuses `[data-record-heading]`, that native section props survive, and that
refs detach on unmount. The callback-ref check expects `section` then `null`.

The CMS package typecheck, lint and production build outcomes are recorded in
`integration-checks.json` against the source hashes for the same revision.
