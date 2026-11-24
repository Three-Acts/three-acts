# Preflight-led library rebuild

User feedback on 7 November rejects the first library organization and icon craft.
Keep verified variable foundations, native screen assemblies, SVG assets and source
research. Rebuild component documentation and library organization before acceptance.

Authority: Preflight Components — Layout PropertyList 317:1136, composed 317:1156;
Row 316:991; Core Button 308:329; Doc / Code sync 440:26714; Icons 304:2.

- Every public component/family gets its own named board. Related variants share
  one family, with clear Tone columns / State rows and Size groups where relevant.
- One consumer Button family exposes Size, Variant and State. The comparison
  columns can say Tone; Variant maps to the actual React `variant` prop. Preserve
  existing main component IDs and instances.
- Title row contains reusable Doc / Code sync, with Synced / Design ahead /
  Code ahead / Not in code. Source paths are editable. Status is a reviewed claim,
  not a claim of automatic Figma/GitHub synchronization.
- Below the description, show exact JSX assembly and matching named nested parts.
  Public compound APIs use native Figma slots for children. Do not invent exported
  compound parts for simple wrappers (Button, ScrollArea, SortableList).
- Each component has its own board, including IconButton, Checkbox and Switch.
- Three Luna xhigh agents own each component, composable and composition: source
  inspection, design, then independent verification. The parent coordinates and
  packages evidence. Designers must wait for their source handoff; verifiers must
  wait for the design handoff before live inspection.
- Arrange examples in grid-like patterns with nested horizontal and vertical
  Auto Layout, never actual GRID layout. Native variant sets may use manual
  canvas positioning; their children must remain COMPONENT nodes.
- Icons use a deliberate 16px library grid and 1px stroke matching Preflight.
  Source-specific 12/13/14px instances retain explicit code geometry until updated;
  strokes must scale optically instead of remaining 2px after resize. New master
  geometry is Design ahead until corresponding code usage is reconciled.
- Screen/product UI stays 11.5px and dense. Documentation uses a clear reference
  hierarchy, title20/28, body12/16, without changing product UI typography.
- Preserve fill-width controls/rows and hug-height cards/content. Use source-backed
  minimum heights instead of freezing content heights. Bounded viewports can fill;
  intrinsic SVG/control outlines retain their necessary geometry.

Proof: read back family/variant/property/slot structure; validate source snippets
against current exports; render representative full documentation boards at readable
scale; inspect icon vector stroke weights; verify sync status/source text editable;
independent review against the actual Preflight references and latest user feedback.

After two distinct failures in a structural operation, stop local patching and
reassess its model before rebuilding further. Do not count object counts as craft
acceptance. Native Code Connect is unavailable on the current Figma plan, so keep
this explicit rather than conflating the manual code-sync doc with Code Connect.

## Final library scoring

The final catalog triad must define its concrete checks before reflow, then
independently score these eight areas out of10. Each must reach9.0; the overall
score is their unweighted mean and must also reach9.0 before acceptance. Do not
round a subthreshold result into a pass. Recorded component PASS counts are
progress evidence, not scores.

| Area | Required evidence |
| --- | --- |
| Visual craft | Readable native renders; deliberate color, icon geometry, spacing and alignment |
| UX and readability | Clear hierarchy, meaningful states, understandable controls and compositions |
| Density and typography |11.5px product UI, source line heights, consistent documentation hierarchy, no clipping |
| Sizing and responsiveness | HUG content, fill-width controls, source-backed minima, explicit viewport/intrinsic exceptions, no GRID |
| Composition and API fidelity | Real public APIs and slots, truthful internal anatomy, individual parts plus actual compositions |
| Tokens and theming | Exactly four collections, appropriate aliases/scopes/bindings, truthful source syntax, Dark/Light distinction |
| Documentation and sync truth | Editable source/status metadata, exact JSX, explicit design-ahead differences, no automatic-sync claim |
| Catalog usability | Distinct named sections, grid-like H/V arrangement, no overlaps, intact component/instance links |

The final review must recheck native ancestry, mapped IDs, link integrity, sizing,
alias integrity and full-page renders after reflow. Resolve concrete failures and
re-review affected results. Keep this library score separate from the existing
CMS workflow scorecard; static Figma evidence does not establish live CMS behavior.
