# Current delegated rebuild status

Current scope:192 entries and576 planned code/design/verify role assignments.
The three extra entries are source-used Undo2, Redo2 and EllipsisVertical glyphs;
existing Undo, Redo and horizontal Ellipsis assets are preserved. Actual per-role
handoffs are indexed by `triad-progress.json`; reserved role names are not an
active-agent census or proof of completion. The shared50-subagent limit requires
staged waves, using the same three Luna xhigh owners per entry.

Canonical runtime: `output/figma/.triad-runtime` in this workspace. `/tmp` is only
a compatibility symlink. `triad-manifest.json` is now snapshotted from the runtime
by `sync-evidence.mjs`, including current ownership/dependencies and persistent
artifact paths. All native role calls use the approved shared Desktop broker;
callers never acquire manual leases or start role-local Console servers.

Root/Header/Footer slot forwarding is under a bounded copy-only prototype.
Original masters, slot controls and caller overrides remain protected; live slot
rewires await independent evidence and a concrete migration decision. The final
DefaultLayout still needs a real linked composition, not generic caller content.
No final library score or completion is claimed. See `rebuild-contract.md` for
the eight acceptance areas and the separate original CMS workflow scorecard.

The verified editor-ref source fix is committed locally as `bef0c41`. A fresh
Git fetch on8 November found no new remote-main commits; the remote composable
fields branch is already an ancestor of HEAD. Other source/library work is in
progress. The sections below are a chronological history, not current status.

# Historical checkpoint log

# Delegated rebuild checkpoint

The user stopped parent-led design on7 November2026 and explicitly required
three Luna xhigh agents per component/composable/composition: code inspection →
design → independent verification. Parent now orchestrates and merges evidence;
component agents perform the work.

Current runtime files:

- `/tmp/three-acts-figma-triads/coordination.md`: required Figma lock and constraints.
- `/tmp/three-acts-figma-triads/roles.md`: role-specific acceptance and handoff.
- `/tmp/three-acts-figma-triads/manifest.json`:189 entries,567 role assignments.
- `/tmp/three-acts-figma-triads/agents.json`: canonical agent registrations.
- `/tmp/three-acts-figma-triads/<id>/{code,design,verify}.json`: per-entry evidence.
- `scripts/figma/triads/lock.mjs`: serializes every Figma call, including reads.

There is a global50-subagent concurrency limit. Triads run in waves. Button is
under `/root/button_*`; the scheduler is `/root/component_triads` and dispatches
all remaining triads under that path. Every spawned role uses gpt-6-luna/xhigh.

The latest user supersedes earlier grid/fixed-height construction choices:
arrange grid-like patterns using H/V Auto Layout, not actual GRID. Layout/content
containers must HUG height with source-backed minima; bounded viewports can FILL;
SVG/control outlines retain necessary intrinsic geometry. Each component has its
own documented section and individual parts plus a composed example.

`figma-state.json` was refreshed before dispatch. Older README/figma-plan read-only
status is obsolete. Native designs exist in Three Acts file
KYhh7BX4OwVVbUPkaRwN7Z using session e025212e-331e-42eb-b799-b1bce12fb252.

Known baseline proof: Button variant/label/icon edits passed; sidebar fills320px
at28px high; object Fields slot grows its card; narrow ImageCard is242px HUG;
code-sync Status/Source edits passed. The Input triad repaired long-value wrapping:
the direct and composed controls remain320×28 with clipped single-line text.
Its independent review still has default-state and focus-ring corrections open.
ImageCard default134/no-alt80/narrow242 HUG, real AssetTile slots.
All152 mapped component IDs resolved at the last check. One missing icon-page
sync instance was reconnected. Canonical icons16px/1px are explicitly Design ahead
of13px Lucide call sites; code/source differences must be honestly reconciled.

Do not rerun old construction scripts wholesale. They are historical logs and
some create duplicate assets or contain superseded strategies. Current IDs and
per-triad scoped scripts are authoritative. Never unparent a variant to arrange
it; never add non-COMPONENT children to a component set. Native Code Connect is
unavailable on this Figma plan; manual Doc Code sync is a distinct mechanism.

Parent must merge state patches without overwriting unrelated IDs, collect
independent verification, and preserve pending failures. No complete Figma
acceptance or new overall CMS score has been claimed for this rebuild.

At the latest checkpoint24/189 triads were registered (72 role assignments), with
approximately48 active roles. RecordEditor.Provider has an independent PASS;
other first-wave reviews are underway. Shared foundations now report226 variables.
Button's11.5px source line-height, Input's default/focus behavior and Code Sync's
manual metadata/no-GRID repair are under independent re-review. Runtime files are
the current status authority; these figures describe this checkpoint only.

Verification-method reset: Input accumulated three rounds of distinct source
style findings. The scheduler was instructed to obtain a complete all-state
source assertion matrix from the same code role when needed, then compare one
fresh native snapshot across typography, paints, borders/effects, opacity,
geometry, sizing, defaults/properties and documentation. Return all discrepancies
together before the next repair, instead of discovering one style per cycle.
The three-role ownership and original acceptance criteria remain unchanged.

Button is now independently PASS. All48 retained IDs,11.5px raw/aliased
line-height, source API mapping, HUG/minimum geometry, no-GRID layout, editable
property definitions and final rendered documentation passed. Durable copies of
the three role artifacts are under `triads/button/`, with the final native
capture at `output/figma/triads/button.png` from the repository root. Provider and
Scope PASS artifacts have also been copied into `triads/`. The overall rebuild
remains incomplete.

Coordination strategy reset: official `figma-use` Rule9/§2 and its gotchas
explicitly support parallel calls across pages, resetting page context per call.
The all-file mutex was unnecessarily restrictive. The scheduler independently
approved page-scoped FIFO access with a central atomic acquisition gate and a
global fallback for shared/unknown operations. `scoped-lock.mjs` is prepared and
isolated-tested (same-page exclusion, cross-page/owner fanout, global barriers,
legacy compatibility). The independent code review found two blockers: the
legacy mkdir-to-owner-file window and unvalidated scope names. Both were fixed
and regression-tested: an ownerless legacy directory is a global barrier, and
page scopes must match registered canonical fileKey/pageId pairs. Gate diagnostics
include PID/action/timestamp without automatic lease breaking. The stable
`lock.mjs` now imports the reviewed implementation; page scopes enabled at
19:12:56.742UTC after a30-second old-wait drain. Existing leases were preserved.
Known-page-only work can run across pages; shared-master mutations and file-wide
operations retain global access. Release/cancel must use the acquired scope.

`node scripts/figma/triads/sync-evidence.mjs` performs administrative packaging:
it merges scoped ID aliases/raw handoffs, preserves recorded verifier verdicts,
copies PASS reports to `triads/`, and indexes all entries in
`triad-progress.json`. It never calls Figma or establishes fresh acceptance.
Latest indexed snapshot:32 triads/96 roles,21 design artifacts,7 recorded PASSes.

## Native transport recovery

Official MCP read quota exhausted on7 November around20:50UTC. Current Figma
docs list200 read calls/day for Professional Full seats. Existing recorded PASS
reports remain evidence; blocked design/reviews were marked INCONCLUSIVE.
Source/code preparation continued. Registrations reached90/189 entries (270
roles) while native work was limited.

Parent restored the previously installed Figma Desktop Bridge development plugin
from the configured npm package after the UI reported its old files missing.
Figma now visibly reports Connected. A private local client for the configured
figma-console-mcp1.46.0 is running in unified exec session39537 (Python launcher,
Node SDK client/server). Its local source files live at
`/tmp/three-acts-figma-triads/console-bridge/`; no credentials are printed or
stored in those scripts. The launcher reads the existing configured environment
in-process. Do not stop that owned service or create competing clients.

`console-bridge/README.md` is the current transport authority. Prepare a request
JSON for standard Plugin API `figma_execute`, then invoke `call.mjs`; responses
are serialized, saved verbatim, and PNG bytes extracted to files. Use GLOBAL `*`
leases for this actual Desktop runtime (its page context is shared), not the
official engine's per-page concurrency. Existing ownership, HUG/no-GRID,
code/design/verifier roles and source checks are unchanged. Standard Plugin API
does not guarantee standalone helpers like createAutoLayout/query/set.

Admin health proof confirmed the exact target file, Button set41:677,228
variables, and a live export of41:365. Root made no design changes. The existing
glyph_check_verify role completed the read-only pilot. Parent inspected its raw
native response and PNGs: route accepted, same quota-inconclusive roles resume in
waves. Native dynamic-page access requires getMainComponentAsync (sync getter
failed safely during the pilot). A separate visual review found the Check
"composed" section was text-only; its same designer/verifier must add/check the
actual linked Checkbox visual. This local issue does not block the transport.
All final
acceptance still needs real native evidence. Local bridge renders must be cited
as Plugin API exports, not official MCP screenshots.

Additional scoped decisions: AssetControl manifest no longer owns FileDropZone
10:409; it references that verified dependency and AssetTile.Root. AssetTile.Root
designer was explicitly allowed to repair shared family header62:3306 (truthful
Design ahead/full source/Source module name). The AssetTile family assembly has
since passed with linked media at1.6 ratio. IconButton passed a complete current
audit with zero legacy refs; historic custom-swap count remains unverified.
ImageGalleryControl's misleading legacy-URL comment was corrected by its same
code role; existing parser tests intentionally reject plain gallery URLs, and
parser behavior was preserved.

Latest delegation snapshot:105/189 triads registered (315 roles). The packer
records68 PASSes; it normalizes status/verdict/overall schemas. Native broker
remains healthy after the host timeout/date rollover. Keep ready roles active
up to51 total; prioritize native completion rather than only source-prep waves.

Outstanding scoped decisions:

- Same RecordEditor.Root code role may fix consumer ref overriding RootContent's
  internal focus ref (`ref={rootRef}` before `{...props}`), using a bounded ref
  composition fix and meaningful checks; same verifier reviews the source diff.
- ImageCard needs correct RefreshCw/Trash2 actions and truthful Design ahead for
  16/13px delta. Private Stacked helper74:744 can model real responsive CSS if
  explicitly internal and JSX uses real AssetTile.Root; don't delete/unparent it
  merely because it isn't a React export. Preserve links/slots and source behavior.
- FileDropZone source Browse Button has mt-1 in addition to gap-1. Its own
  designer/verifier must ensure shared10:409 models that4px margin rather than
  only repairing the GlyphImage sample.
- GlyphCheck rev4 now has the actual linked checked Checkbox visual and passed
  independent native review; the earlier text-only composition defect is closed.


## 8 November persistent runtime and shared broker

The host restarted and cleared the old `/tmp` runtime. Repository and native
Figma changes survived; pending contracts and images that existed only in `/tmp`
are being recovered by their same role owners. Current runtime is
`output/figma/.triad-runtime`; `/tmp/three-acts-figma-triads` is compatibility
symlink only. The evidence packer preserves every available report state.

Separate role-local Console MCP servers caused connection failures and consumed
the Desktop Bridge port pool. All component native work now uses the single
persistent SDK broker via `scripts/figma/triads/desktop-call.mjs`. This broker owns
GLOBAL acquire → native call → full response/image save → release. Callers must
not acquire a manual lease first or start their own native server. Offline role
work remains parallel; shared plugin operations are serialized. Native pilot
verified the exact file, Button41:677,228 variables, a saved/viewed PNG41:365 and
an empty lease queue after release. Root performed connection administration and
read-only pilot only. Independent broker review precedes wider adoption.

RecordEditor.Root's bounded ref fix passed independent real-browser checks for
object and callback refs, internal focus intent, unmount cleanup, native props
and zero page errors; CMS typecheck also passed. Native component review remains
separate from those source checks. Counts in earlier sections are historical
snapshots, not the current state or final acceptance.


The shared broker core passed independent scheduler review and native role work
resumed. A delegated Luna xhigh admin role added strict caller validation,
PID/boot checks, explicit native outcomes, durable in-flight claims and UNKNOWN
quarantine without replay, plus bounded primary-file startup health validation.
Seven focused offline checks pass; the updated service has not been restarted.
PID15654 remains the manually pilot-verified original service. No automatic
restart is authorized; a new service needs the documented read-only native pilot.
The nonblocking simultaneous-launch PID race remains operationally excluded by
one parent-controlled launcher. Do not start competing servers.

The independent RecordEditor.Root ref fix, repeatable browser fixtures/results,
lint and build evidence were committed as `bef0c41`. Source hashes remain the
same as its reviewed handoff. Other source/library work remains uncommitted.
Shared-component ownership is being made explicit in the manifest: part triads
own masters, family/composition triads reference those instances and own their
documentation/examples. ImageCard's verifier caught hidden Narrow action icons;
its same designer is repairing only those overrides plus the full source path.


Connection-state correction: `connection.json.transport` had retained a stale
"pending reconnect" value. It now says `shared-native-desktop`, status
`approved_active`, with an explicit `/root` approval for every registered design
and verify role. No extra per-role broker permission is needed. The configured
per-role Console servers remain prohibited; the shared CLI owns all leases.

Root part review is separate from family composition acceptance. A generic
caller-content slot can document the individual Root anatomy, but it does not
prove the full EditorPane composition shown in JSX. The final
`record_editor_default_layout` triad must derive real child dependencies and
build the actual linked Header/Fields/Details/Footer and other source parts.
The family catalog cannot pass using only generic placeholders or code text.
