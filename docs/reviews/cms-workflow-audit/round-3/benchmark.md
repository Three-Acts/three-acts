# Webflow comparison after the score-improvement pass

This extends the [capability matrix and documented daily workflow](../round-2/benchmark.md), using the [official Webflow references](../benchmark.md) already gathered for this audit. Webflow functionality and task steps are compared directly from its documentation. This is not a live timed Webflow usability study; no comparative task-time or user-satisfaction measurement is claimed.

The scoped daily article flow now has structured fields, WYSIWYG text formatting, named relationships, tag tokens, draft autosave, content preview, field-level queue validation and a reviewed publication queue. These cover the editorial outcomes in the Webflow comparison. The additional site-publication review remains intentional because Three Acts generates a static site. Preview uses the shared content renderer, not the exact live page layout.

## Gaps addressed in this pass

| Workflow concern | Result and evidence |
| --- | --- |
| Safe authoring in multiple tabs | An untouched New item owned by one tab survives another tab opening or reloading. Tab-scoped ownership and Web Locks prevent opportunistic cleanup from deleting active work. [Functional review](functional-review.md) covers browser reproduction. |
| Recovery after an item disappears | Missing-record failure pauses autosave and offers Save as new item where creation is supported. It no longer promises a futile Retry. Concurrent typing is preserved through recovery. |
| Clear draft/live transitions | Revert-to-live from a queued record or settings item returns the UI to Published. Later edits become drafts; the live snapshot remains intact. |
| Operational-data validation | Explicit saves and completed imports enforce required fields. Redirect creation and import use the registry's 301 default. Duplicate may start as an incomplete editable placeholder; later Save remains validated. |
| Find and act on a validation issue | Refused bulk items open with field errors; compact editors expose a complete Next issue control. Referenced slugs are visibly locked with usage guidance. |
| Dense, readable editing | UI controls use the requested 11.5px scale while article content stays larger. Titles wrap and reveal full text on hover when clamped. Compact layouts retain status and reachable actions. [Interface review](interface-review.md) records measurements and screenshots. |
| Keyboard and assistive interaction | Media actions restore appropriate focus; rich-text selection stays visible while a link is edited; preview scrolling has a keyboard target; forced-colour selected states remain distinguishable. |
| Composability | Base UI semantic composition, compound editor/toolbar parts, forwarded DOM props/refs, focused workspace state/actions and shared content/validation contracts. [Independent code review](code-review.md). |

## Deliberate remaining differences

The existing scope exclusions remain: scheduled publishing, localization, roles/comments, relational multi-reference, schema editing in the UI, CSV update-by-ID, inline body images, date-range filtering and custom/pinned columns. No score treats these as implemented. Cover/gallery media, create-only CSV import and a developer-owned schema serve the agreed current workflow. The separate final rubric scores assess this scoped workflow rather than universal feature parity with Webflow.

The visual direction remains the existing compact, neutral dark CMS with contextual actions. It is assessed on hierarchy, consistency, density, responsive task completion, focus and motion—not on resemblance to Webflow's branding.
