# Three Acts CMS design system

Target: https://www.figma.com/design/KYhh7BX4OwVVbUPkaRwN7Z/Three-Acts
Structural reference: https://www.figma.com/design/uEYtQCTsOKLDEA5j4QF6Mu/Preflight?node-id=300-4764

## Status

The repeated result objects are implemented as bordered, surface-filled cards in the running CMS. Each has a visible Item header, drag grip and X action; accessible group names retain the field context.

Writable target access is working through the official Figma tools. The file
contains the native foundations, component masters, documentation and screen
assemblies. Initial read-only and Desktop Bridge errors are historical and are
not current blockers. Preflight remains a read-only structural reference.

The user required three Luna xhigh roles for every component, composable and
composition: source inspection → design → independent verification. These run
in waves within the51-agent concurrency limit. The manifest has189 entries;
current registrations and per-entry evidence live under
`/tmp/three-acts-figma-triads/`. See [triad-checkpoint.md](triad-checkpoint.md) for
the runtime contract and [figma-state.json](figma-state.json) for current IDs.
The rebuild remains under verification; no final Figma acceptance is claimed.

Session: e025212e-331e-42eb-b799-b1bce12fb252. No permission to mutate the Preflight reference is inferred or requested.

## Locked architecture

1. **Base**, Value mode: primitive colors; font families, font sizes, line heights and numeric weights; numeric scale. Use 4px increments, then 8/16px increments at larger sizes. Keep 1px borders, 2px optical spacing and 3px radii as documented code exceptions.
2. **Theme**, Dark and Light modes: semantic colors alias Base primitives. Dark matches current theme.css. Light is a new design proposal; it is not implemented by the current running CMS.
3. **Layout**, Value mode: role-specific dimensions alias Base numbers. Includes 24px small buttons, 28px fields, 40px shared chrome/touch targets, 28px sidebar rows, 248px sidebar, 288px record list, 384px publication popup, radii/borders and card padding.
4. **Spacing**, Value mode: generic none/2xs/xs/sm/md/lg/xl… aliases to Base numbers. Components consume role-specific Layout or generic Spacing as appropriate.

Source manifest: cms-tokens.json. Native collections, aliases, text styles and
effects now exist. The foundations triad reports226 variables across the four
collections, pending its final independent review. Historical scripts record
construction steps; do not rerun them wholesale or assume they are idempotent.

## File organization and construction

Start here; Foundations; Components — Core; Components — Fields; Components —
Layout; Components — Overlays; Screens; Icons; Documentation; Masters. This follows
Preflight's separation while mapping names and dimensions to Three Acts code.

Create foundations first, then icon/label primitives, controls, field shells, composed fields, workspace parts, overlays and screen instances. Use the supplied SVG icon/wordmark and the actual Lucide icon geometry. Keep all UI editable; screenshots serve only as comparison evidence.

For each family, document source module/export, properties, supported states,
sizing and usage. Use real component instances for dependencies; expose text,
boolean and instance-swap properties, and bounded variant axes. Bind properties
to variables and shared styles. Native Code Connect is unavailable on the current
plan. Doc / Code sync is editable, manually reviewed metadata with four states;
it does not automatically scan or synchronize code and design.

Sizing rules:

- A screen outline has an explicit viewport width/height. Within it, workspace regions follow the actual responsive layout.
- Sidebar items fill their parent width and hug content with a28px source-backed minimum (40px coarse target). The sidebar region has a code-defined248px width.
- Buttons hug text/icons with source-backed minimum heights. Intrinsic icon/control outlines retain necessary geometry.
- Fields fill available width. Textarea/card/group height hugs content, with minimum heights only where code defines them.
- Repeated object cards fill the field width and hug their own variable content. Never make them uniformly fixed height.
- Editor forms have no max width. A presentation/example frame may define a viewport width without imposing it on nested components.
- Main components may hug content in the library; their instances fill a parent when used in a screen. Validate resizing with longer labels/content and both modes.
- Comparison patterns use nested horizontal/vertical Auto Layout, never actual GRID. Variant sets may position COMPONENT children manually without unparenting them.

## Acceptance

Requested component families and real CMS workflows are recreated as editable instances, with variables/aliases/scopes/code syntax verified. Representative Dark and Light screens and desktop/mobile layouts are visually checked. Inspect bound properties, styles, auto-layout sizing and overflow; do not count token JSON or unexecuted scripts as a completed Figma library.
