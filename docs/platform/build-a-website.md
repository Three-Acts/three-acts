# Build a client website

Start from Three Acts Web. Use Source for management, the shared API for platform operations, and the SDK for website access. The client repository owns its presentation, brand, routes, and bespoke user experience. Reuse Three Acts Supply assets where they fit the design. [Three Acts Web](https://github.com/Three-Acts/three-acts-web)

## 1. Choose a preset and start the template

Create a client repository with **Use this template**. Use Node.js 24 and install from the lockfile. The starter can render sample content without a service connection. Copy `.env.example` for local configuration. The template's README owns the exact variables and scripts. [Three Acts Web setup](https://github.com/Three-Acts/three-acts-web#readme)

```sh
npm ci
cp .env.example .env
npm run dev
```

| Website need | Template preset | API site features |
| --- | --- | --- |
| Public content and enquiries | `marketing` | `forms` |
| Public content, forms, and accounts | `authenticated` | `forms,auth` |
| Storefront, forms, and accounts | `full` | `forms,auth,commerce` |

Set `SITE_PRESET` explicitly in the target environment. The template defaults to `full` for existing sites. The preset selects which routes and interactive features the template builds. The API independently enforces the site's feature configuration. Publish and inspect a preview after changing either. [Platform capabilities](capabilities.md)

## 2. Register the site and connect the template

1. Open the client workspace in Source. Ask a Three Acts staff admin to create the workspace if needed. A workspace admin can create or select a project and add the site. Use a stable site slug and the correct public origin. Give editors access through workspace membership and verify the permissions using their assigned roles.
2. Send the immutable workspace key, site slug, chosen features, and target origins to the platform operator. The operator provisions the site's data store, sets the API's site-scoped `PLATFORM_FEATURES`, and connects the website deployment and public media origin. Existing sites retain their store and identity. Sites in the same project still maintain separate data stores and shopper identities. [Security and isolation](security.md)
3. Set the Web environment and build a preview. Set `CONTENT_SOURCE=api`, `PUBLIC_WORKSPACE` to the immutable key, and `PUBLIC_SITE` to the registered slug. These identify the site via the SDK's `X-Workspace` and `X-Site` headers. An omitted `PUBLIC_SITE` selects `main` for legacy integrations. Set the canonical public origin with `VITE_SITE_URL` and set `PUBLIC_MEDIA_ORIGIN` to the separate HTTPS media origin. The UI's editable workspace address can change independently of these values.
4. Use `API_ORIGIN` for the shared API origin and the same-origin runtime proxy or rewrite. Set `CONTENT_API_ORIGIN` only when the build uses a separate origin. For direct browser calls, set `PUBLIC_API_URL` to the base URL ending in `/api` and have the operator allow the actual website origin in the API's CORS configuration. [Three Acts Web environment example](https://github.com/Three-Acts/three-acts-web/blob/main/.env.example)

```dotenv
SITE_PRESET=marketing
CONTENT_SOURCE=api
PUBLIC_WORKSPACE=example-client
PUBLIC_SITE=main
VITE_SITE_URL=https://www.example.com
API_ORIGIN=https://api.example.com
PUBLIC_MEDIA_ORIGIN=https://media.example.com
```

Source uses a separate app configuration. Run it with `VITE_CMS_BACKEND=rest` and `API_ORIGIN` for integration checks with an isolated shared API. The default mock mode is useful for UI work. Run `npm run dev` at each repository root, using the `platform/` workspace for the shared API. [Three Acts Source setup](../../README.md) · [Three Acts API workspace](https://github.com/Three-Acts/three-acts-api/tree/main/platform)

## 3. Define content and build the experience

- Start with the existing collections and site/page settings. Define reusable editorial records and relationships for content an editor should draft, preview, and publish. Keep reads in Astro's build-time loaders so the static HTML contains the published content. For a project-wide collection, ask the operator to opt in to published reads from the designated source site, then use the SDK published-content client's `listProjectRecords(collectionId)` method. Verify that consumers outside the project are denied. [Project editorial configuration](security.md#opt-in-project-editorial-reads)
- When an existing collection cannot represent a requirement, give the API operator a collection proposal with its purpose, stable ID, fields, relationships, and publication behavior. Use the site's `CMS_EDITORIAL_COLLECTIONS` configuration for additive editorial collections. Coordinate changes to shared collections or advanced schema requirements through the API registry and migration tooling. Source reads the selected site's schema through the API. [API schema tooling](https://github.com/Three-Acts/three-acts-api/blob/main/platform/apps/api/schema/README.md)
- Keep order, payment, inventory, account, entitlement, and progress state behind authorised operations. Model an editorial course or product description using CMS fields, and use business operations for paid access or fulfilment. Keep genuinely bespoke operations in the client application with explicit API boundaries.
- Use the SDK's `@three-acts/sdk/content` entry point for public snapshots during builds. Use the template's scoped SDK client for forms, sign-in, account details, and commerce. Initialise any server-side client per request with the current user's credentials. Use the runtime API for current or private data and keep it out of generated HTML and browser configuration. Product pricing and checkout totals come from the API. [SDK entry points and usage](https://github.com/Three-Acts/three-acts-sdk#readme)
- Store integration credentials, deploy hooks, signing keys, and provider settings in the authorised API environment. Upload only assets suitable for public delivery through Source's public media path. Reuse the API provider configuration when a site needs a different service. [Platform capabilities](capabilities.md)

### Add an editorial collection to one site

Use a JSON array of collection definitions. Give each ID a stable `custom-` prefix. The API supplies title and slug. Extension fields can be `text`, `textarea`, `number`, `boolean`, or `datetime`. Use `required: true` where a value is mandatory and `format: "rich-text"` only on `textarea`.

```json
[
  {
    "id": "custom-courses",
    "label": "Courses",
    "fields": [
      { "key": "summary", "label": "Summary", "type": "textarea", "format": "rich-text", "required": true }
    ]
  }
]
```

From the API's `platform/` directory, generate the initial provisioning SQL with the site's config file. Review it, test it against an isolated database, and apply it to the selected site's database before enabling the same JSON in that site's environment. The generator creates initial tables. For later changes to the live descriptor's fields, audit and apply an explicit schema migration and regenerate the publication function.

```sh
npm run schema:extensions -w @three-acts/api -- /absolute/path/to/extensions.json
```

Create a record in Source, publish it, then read `custom-courses` through the SDK's published content client at build time. Verify that another website without the extension cannot access the collection. Extension configuration supports scalar editorial fields. Ask the API owner for a reviewed registry change when the schema needs references, restricted data, or operational records.

## 4. Configure discovery and consent

Set the public origin, titles, descriptions, canonical URLs, social images, indexability, sitemap, redirects, and structured data. Verify them in the generated files and on the preview origin. Turn on tracking only after agreeing the provider, consent behavior, retention, and event schema for this site. For enquiry, registration, or purchase conversions, send an approved event after the corresponding operation succeeds. Keep form text, contact details, credentials, and session identifiers out of analytics.

## 5. Verify a preview, publish, and hand over

Run the template checks and serve the generated output. Exercise dynamic behavior against a scoped development or staging API with test credentials. Use the target host's API rewrites or the template's development proxy for those calls.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

| Check | Evidence to keep |
| --- | --- |
| Static availability | A published page is present in `dist/` and renders when the shared API is stopped. A staging draft is absent from the generated HTML. |
| Capability match | The correct routes and navigation are present for the preset. An API website with a feature turned off refuses that feature's calls. |
| Forms and accounts | A test submission reaches the correct site in Source. If accounts are enabled, a test user signs in, can see only their own data, and can sign out. A different workspace or site cannot use that session to read private data. |
| Commerce, where enabled | Use the API's test payment configuration. Verify an API quote, checkout, the resulting order, and the denied cross-site order lookup. Record the actual provider tested. |
| Presentation and discovery | Check mobile and desktop navigation and form states, keyboard focus, assets, canonical URLs, sitemap, indexing settings, and permitted tracking. |
| Publish and deployment | In Source, save a test edit, queue it, and publish. Confirm the selected site's rebuild starts, the new deployment reaches Ready, and its HTML contains the edit. Verify another site's content is unaffected. |

Use **Publishing** in Source to confirm the registered domain and deployment status. If publication succeeds and the build fails, inspect the deployment log before rebuilding. The previous static deployment can still serve visitors while a rebuild is pending or fails. Keep the exact revisions, preset, workspace and site keys, browser or HTTP evidence, and any hosted checks still pending in the handoff. [Platform migration and rollback](migration.md)
