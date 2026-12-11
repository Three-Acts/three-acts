# Platform migration and rollback

Roll out the extraction through isolated previews, then move consumers while the previous known-good deployments are still available. Use this runbook for an authorised rollout. Local and CI acceptance establish code compatibility. Hosted acceptance requires evidence from the specific projects, data stores, credentials and build artifacts in the release.

## 1. Record the baseline and release

- Record the current monorepo commit, deployed API and CMS revisions and origins, and the retained enquiry application's commit, runtime, hostname and hosting root. Record affected website deployments and their known-good static build IDs.
- Pin and record the candidate API, Source, SDK and Web Git revisions. Check the filtered platform-contracts, private SDK, and internal authoring archives against their producer revisions and record all three versions and digests. Source and Web pin the SDK and authoring archives. The public API repository pins only the filtered contract archive. Install consumers from committed lockfiles with `npm ci`. An approved dependency update includes the released artifact and its lockfile change. Give revised release artifacts new versions.
- Export the agency document and confirm the recovery procedure for each selected site's database. Record the current schema revision, R2 bucket and object prefixes, deployment hook target, API base URLs, allowed browser origins and issued session lifetimes. Use provider-side secret references for auth keys, service roles, deploy hooks and provider credentials.
- Keep the original monorepo and its deployment references available during rollout. Compare the candidate's Git provenance against the recorded original tree. In `three-acts-api`, compare the committed root enquiry handlers and libraries against the authoritative enquiry revision and run their existing tests.
- Decide who can approve promotion and who can roll back. Keep the release record with the revision, environment, check result and known-good rollback target for each affected consumer.

## 2. Deploy the shared API to an isolated preview

The two HTTP applications in the API repository have distinct deployment roots and origins.

| Application | Deployment root | Health contract |
| --- | --- | --- |
| Existing enquiry app | Repository root, with its existing Node 22 runtime | `GET /api/health` returns `{"ok":true}` with `Cache-Control: no-store` |
| Shared platform API | `platform/apps/api`, with Node 24 and access to the parent `platform` npm workspace | `GET /api/health` returns `ok` and a `data` object with `service`, `status` and `timestamp` |

Use a dedicated hosting project for the platform API. Verify that its build sees the parent lockfile, internal packages and filtered platform-contracts archive, and that the deployed functions resolve their dependencies. Each health check goes to its own origin. Check the existing enquiry contract from the existing deployment through a read-only health or preflight request. Exercise enquiry submissions in the isolated repository test suite with stubbed providers.

Configure the preview with a separate agency store, isolated site databases, separate media and deployment hooks, and fixture or sandbox provider accounts. Keep signing keys and credentials in the API environment. Start from the [API's deployment and workspace setup](https://github.com/Three-Acts/three-acts-api/tree/main/platform).

Advance when the exact preview revision serves its health response, authorised sites resolve through the expected headers, and cross-tenant restricted requests fail. Verify that a published read returns the expected snapshot and that a draft remains private. Check allowed browser origins and cache behaviour on two different sites. Exercise form submission and an authenticated session through the SDK. Use a synthetic checkout to verify quote, order and inventory behaviour in the preview. Real payment acceptance requires a separate provider verification.

## 3. Verify Source and a representative website

- Deploy Source as its own app from `apps/cms` in `three-acts-source`, giving the build access to the repository's npm workspace and pinned artifacts. Set `VITE_CMS_BACKEND=rest` and `API_ORIGIN` to the preview platform API. Configure `CMS_ORIGIN` for invitation links and permit browser origins where the configured proxy or signed R2 upload requires it.
- Sign in as a staff administrator and an editor for one client organisation. Verify the resulting organisation, project and site visibility, then try a different tenant's restricted route with the editor's session. Check that the preview Source shows the controls for the selected site's enabled capabilities and the user's role.
- Build the `marketing` and `authenticated` presets through their configured SDK. Confirm published editorial content is present in completed HTML and remains readable when the preview API is unavailable. Check that enabled forms or account features can recover from API failure at runtime and that site builds use their configured content origin and identity.
- Publish a fixture edit in Source. Confirm the resulting snapshot, site deploy hook target, rebuild and final live HTML all belong to the selected website. Confirm siblings keep their previous content and deployment. Test a failing preview deploy or hook, then prove that the operator can retry deployment and track the result.

## 4. Promote with existing identifiers and data

Carry forward the current agency configuration and each site's backend, media, auth and deployment bindings. The positions of apps in Git change independently of site data. Keep three values distinct.

| Identity | How to carry it forward |
| --- | --- |
| Workspace key | Reuse the immutable API key in `X-Workspace`, `PUBLIC_WORKSPACE` and environment prefixes. The editable Source address can differ from that key. |
| Site slug | Reuse the immutable slug in `X-Site` and `PUBLIC_SITE`. The existing main-site path accepts `X-Workspace` alone. Send both headers for an additional website. |
| Project | Each existing site maps to a compatibility project with the site's slug as its key and its current display name. An explicit project can group newly provisioned sites. The management flow creates and renames projects and adds new sites. Changing the project of an existing site and deleting a project are deferred. Grouping preserves the existing site scopes. |

A named workspace's main site uses `WORKSPACE_<KEY>_`. An additional site uses `WORKSPACE_<KEY>__SITE_<SITE>_`. The reserved default workspace retains its unprefixed main-site configuration. Reuse site database references and service roles with their original scopes. Preserve media objects and prefixes `<workspace>/` and `<workspace>/sites/<site>/`, and preserve the selected site's deploy-hook and host project pair. The API signing configuration stays stable during a compatible cutover. A change in frontend origin can still require users to sign in again because browser storage is origin-scoped. Enabling the agency store for the first time requires its separate import and session verification.

1. Reconcile the production site's applied schema with the candidate before switching traffic. Apply only migrations required for the candidate, using their own reviewed forward and recovery steps. Verify a recovery restore against an isolated environment. Compare tenant counts, meaningful row totals, key identifiers and published snapshots.
2. Fence writes while switching a shared agency or site store between revisions if they differ in data-format support. Promote the compatible API first and test legacy consumers against it. Retain the original shared API and CMS deployment references. Use a single authoritative writer for a store throughout the cutover.
3. Switch Source to the promoted platform API and verify sign-in, permissions, editing and publishing on an approved canary website. Route that website's published build reads and runtime SDK calls to the promoted origin. Check both `API_ORIGIN` and any `CONTENT_API_ORIGIN` or explicit browser API override. Verify the live host is serving the expected build before repeating this step for another website.
4. Compare the promoted canary with the release record. Confirm the other approved consumers remain healthy and that the independent enquiry health contract still responds. Keep the previous shared deployments available through the recorded rollback window. Retire them only after each required consumer is verified and retirement is approved.

## Rollback and recovery

- Pause rollout on an authorisation gap, tenant misrouting, content mismatch, build failure or unhealthy integration. Record the affected website and last known-good revision, then pause new publish or provider operations for the affected scope while ownership is reconciled.
- Restore the previous Source and API origin settings and compatible deployment revisions. Re-promote the site's previous static build where necessary. Keep provider callbacks and deploy hooks routed to the writer that owns the outstanding events.
- If newer code wrote data that the older code cannot interpret, keep writes paused while the operator reconciles those writes and chooses a tested forward repair or a backup restore with an explicit recovery point. Account for all intervening orders, submissions, inventory events and provider callbacks before reopening writes.
- Rerun authorisation, published content, enquiry health and deployment checks on the recovered live surfaces. Record the recovered revision and any follow-up reconciliation.

## Enable project-wide published editorial content when needed

Register the source site and consuming sites in one explicit project. Set the project's allowlist in the API environment, then opt in from the consuming site's build through the SDK. Verify that a published edit reaches the consuming site's preview and that drafts and unlisted collections stay unavailable. Verify a site outside that project is denied. A consuming site rebuild is required when its static HTML should reflect the new content. To roll back, remove the configuration and revert the consumer build or re-promote its previous static release. [Project editorial configuration](security.md#opt-in-project-editorial-reads)

## Future project-level operational data sharing

Start from the existing isolated site stores. For a future migration that shares orders, identities, entitlements or other operational data, document the project owner, member sites, domain records to share, affected roles and new scope of sessions and credentials. Rehearse on copies to validate schema, identifier collisions, entitlements, tenant boundaries, idempotency and rollback. Move one explicitly approved domain at a time with preserved record IDs or a reconciled mapping. Activate shared reads and writes only after both member sites pass representative end-to-end checks and a different project fails each restricted access check.
