# Tenancy and security

## Scope model

| Level | Purpose | How the platform identifies it |
| --- | --- | --- |
| Three Acts | Agency staff and platform oversight | The agency store's staff identities and permissions. |
| Client organisation | Client ownership and staff access | A workspace with an immutable key. A workspace's editable address appears in Source URLs. |
| Project | Groups sites that belong to a business project | A project key belongs to one workspace. An existing site with no explicit project appears in a compatibility project for that site. Source supports creating and renaming explicit projects and assigning new sites. Reassigning existing sites and deleting projects are roadmap items. |
| Website or application | API consumer and current data and deployment boundary | An immutable site slug within the workspace. A legacy request with a workspace key and no site header selects `main`. |

Send `X-Workspace` with the immutable workspace key and `X-Site` with the site slug. In the Astro template these are `PUBLIC_WORKSPACE` and `PUBLIC_SITE`. The API resolves the site within the workspace before a scoped operation. Headers and publishable identifiers are routing inputs. Private reads and writes require separate API authorisation.

A hosted site has its own configured database. Normal content reads, shopper identities and sessions, form submissions, commerce data and deploy credentials follow the site boundary. Existing site keys, storage namespaces and deployment targets survive workspace address or project display-name changes. Sharing operational data requires a future opt-in domain migration with a tested data and permission model.

## Opt-in project editorial reads

The operator can allow a site in an explicit project to read selected public snapshots from another registered site in that project. Configure one source site slug and an allowlist of editorial collection IDs. Use `WORKSPACE_<WORKSPACE_KEY>__PROJECT_<PROJECT_KEY>_SHARED_CONTENT` with the immutable keys uppercased and hyphens replaced by underscores.

```dotenv
WORKSPACE_ACME__PROJECT_SHOP_SHARED_CONTENT='{"sourceSite":"store","collections":["articles"]}'
```

The SDK resolves the reader's workspace and site as usual. The API selects the project and the source site from its own registry for `GET /api/content/project/collections/:collectionId/records`. The route reads public published snapshots. Drafts, customer data, changes and private media remain in their existing site workflows. Ordinary published reads still use the requesting site's content. Verify the allowlisted collection through a sibling site and its denial from a different project or organisation. [Project content HTTP contract](https://github.com/Three-Acts/three-acts-api/blob/main/platform/docs/http-contract.md)

## Authorisation

The API distinguishes Three Acts staff, client workspace members and shopper identities.

- Agency owners and admins exercise agency-wide administration through agency roles. An agency editor needs access to the workspace they are opening. Workspace members carry the roles the workspace grants them. The agency-backed API checks the current stored role for management actions. The legacy environment-backed mode checks the configured editor membership.
- An authenticated editor's access is validated for the selected workspace and site. A shopper session belongs to one site. Account and order routes apply ownership checks as well as site context. Role and identity checks belong in API handlers, even when the interface hides an action.
- Site features control eligible operations and corresponding management surfaces. Keep the API feature configuration and Web preset aligned. Feature availability describes a site's configuration. User access is evaluated separately.
- Public editorial responses use published snapshots. The static build can include public pages, redirects and media references. Keep drafts, customer data, entitlements, order information and session material outside generated files and public caches.
- An API-backed editor upload can obtain a short-lived R2 PUT URL after authorisation, scoped to the selected site's object key. Main-site assets preserve `/<workspace>/`. Other sites use `/<workspace>/sites/<site>/`. The public asset origin serves public media and belongs on a separate host from Source and the website. Delivery of private files requires a dedicated access-controlled flow.

Provider credentials, database service keys, deployment hooks, session-signing secrets and private webhooks belong in the API deployment's secret manager. Keep them outside every browser configuration or package. A server-side SDK instance handling user requests should live for one request and carry only that request's authorised session. Tokens and personal information stay out of analytics and diagnostic messages.

## Boundaries to verify

- A workspace editor can open the assigned workspace and is denied an unrelated workspace. A legitimate role change is enforced on a subsequent request.
- A shopper can see their own account and order history on their site. The same session is refused in a different site even when both sites belong to the same client.
- An unpublished change stays absent from public results and prebuilt HTML until publication and rebuild. Drafts and operational records stay inaccessible through public content routes.
- A disabled feature is refused by the API as well as absent from the relevant website experience. Source renders the management capabilities the API authorises.
- Scoped responses, signing and deploy status use the intended site. Use isolated integration fixtures and include discarded sessions, disabled identities and failed provider operations in representative tests.

Implementation authorities are the API's [workspace resolver](https://github.com/Three-Acts/three-acts-api/blob/main/platform/apps/api/api/_lib/workspaces.ts), [session boundary](https://github.com/Three-Acts/three-acts-api/blob/main/platform/apps/api/api/_lib/auth/sessions.ts), [agency rules](https://github.com/Three-Acts/three-acts-api/tree/main/platform/apps/api/api/_lib/agency), and [R2 adapter](https://github.com/Three-Acts/three-acts-api/blob/main/platform/apps/api/api/_lib/cms/r2-blob-store.ts).
