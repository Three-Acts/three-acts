# CMS design refinement — 7 November 2026

The user's screenshots and latest feedback reopen visual acceptance from round 3. They supersede the previous larger editor body and constrained form column choices. Preserve the neutral dark direction, 11.5px UI scale and all verified editorial/data-safety behavior.

## Intended result

- Shorter desktop controls: 24px small buttons, 28px fields, 40px shared chrome bands. Coarse-pointer icon/action targets remain at least 40×40px. Collections and collection headings align; top navigation stays compact.
- Full available width for record, site/page settings, redirects and content details; retain safe viewport bounds for floating UI and semantic previews where needed.
- Rich-text body uses the same 11.5px body scale as normal fields. Slug editing uses the normal sans face; URL preview remains monospace.
- Publish is one compact label-plus-chevron button. Clicking anywhere opens an anchored options/review panel. Counts and queued collection/item details live inside. Show only the actual current destination; make the destination contract extensible without pretending staging/production choices exist.
- Reference fields explicitly identify their target collection, use a restrained purple connection treatment, and show item publication status plus live state in choices/current selection. Preserve slug storage, missing references, keyboard behavior and loading/retry.
- Replace the variable-width LIVE badge with a stable, compact indication that does not shift status glyphs. Preserve textual accessible descriptions and status-versus-live distinction.
- Destructive buttons use white foreground on a solid red palette, sharing primary button behavior and depth.
- Image previews preserve intrinsic proportions with contain/fit behavior, align with the detail column height and avoid the screenshot's unintentional empty strip. Check with/without alt text, square/landscape/portrait images and narrow widths.

## Proof and ownership

Parent owns shared density/type tokens, full-width forms, slug typography and integration. Separate Luna slices own publication UI, references/status, and image layout. Independent reviewer challenges this contract and later examines the running result. Preserve all existing work; source checkpoint `/tmp/three-acts-cms-design-refinement-start.tgz`.

Verify rendered desktop 1440 and 1920, compact 390 and 720: measured heights/alignment/widths, selected-reference status, status column alignment, image fit, publish open/close/focus/details/retry and no accidental publication on trigger. Escape and outside dismissal restore trigger focus. Recheck affected authoring, media, reference and publish workflows on isolated local data, plus relevant lint/typecheck/tests/build. Actual deployment remains out of scope. No hosted changes, commits or pushes.

Acceptance: independent interface PASS against this user direction, no introduced workflow or accessibility-blocking defect. Prior 10/10 visual scores are historical, not proof of current user acceptance. Do not automatically carry them forward.
