# Three Acts platform architecture

Three Acts operates one Source application and one logical platform API for client organisations. A new website uses the Astro template, chooses its capabilities and schema, and calls the platform through the official SDK. Client repositories own their presentation and any bespoke functionality.

## Repository ownership

| Repository | Owns | First place to look |
| --- | --- | --- |
| [three-acts-source](https://github.com/Three-Acts/three-acts-source) | Source management UI and platform architecture. Staff and client users open their authorised workspaces and manage sites through API endpoints. | This guide, the [website build playbook](build-a-website.md), and [Source setup](../../README.md). |
| [three-acts-api](https://github.com/Three-Acts/three-acts-api) | Shared HTTP service under `platform/apps/api`. Enforces tenancy, permissions and validation, persists editorial and operational data, and owns the schema registry and provider integrations. The existing enquiry app has its own repository-root deployment. | [Platform API](https://github.com/Three-Acts/three-acts-api/tree/main/platform), [HTTP contract](https://github.com/Three-Acts/three-acts-api/blob/main/platform/docs/http-contract.md), [API environment](https://github.com/Three-Acts/three-acts-api/blob/main/platform/apps/api/.env.example), and [schema migrations](https://github.com/Three-Acts/three-acts-api/tree/main/platform/apps/api/schema). |
| [three-acts-sdk](https://github.com/Three-Acts/three-acts-sdk) | The `@three-acts/sdk` package. Owns typed client entry points, transport, request shapes and session behaviour. | [SDK setup, exports and usage](https://github.com/Three-Acts/three-acts-sdk#readme). |
| [three-acts-web](https://github.com/Three-Acts/three-acts-web) | Astro starter, static build and presentation defaults, and optional local demo content. Client repositories can customise routes, branding, layouts and interactions. | [Template setup and environment variables](https://github.com/Three-Acts/three-acts-web#readme). |

Three Acts Supply is a complementary design resource. Site teams can select components and interactions from it for the site they are building.

## How requests flow

```mermaid
flowchart LR
  Staff[Staff and client users] --> Source[Three Acts Source]
  Source -->|Authorised management requests| API[Shared Three Acts API]
  Astro[Astro build] -->|SDK: published content| API
  Astro -->|Rendered HTML and assets| Host[Static hosting]
  Visitors[Website visitors] --> Host
  Visitors -->|SDK: enabled dynamic actions| API
  API -->|Selected site and operation| Data[Site databases and media]
  API -->|Publish and deployment status| Host
```

- **Management.** Source sends the editor session and selected workspace and site. The API checks the editor's access and applies the action. Staff can create and rename projects and add a new site to an explicit project where their role grants site management. Local mock mode supports UI development. Shared authoring helpers and fixtures come from the API-owned `@three-acts/authoring` artifact.
- **Published pages.** The Astro build reads public snapshots, SEO settings and redirects for the selected site. An explicit project can also opt in to read a published collection from a designated site through the shared content contract. The host serves the generated pages independently of the API. A failed API call during a rebuild can delay the new version. The previously deployed static release stays available when the host keeps it active.
- **Dynamic actions.** User sessions, account data, current stock, quotes, orders and form submission run through the API when needed. The API resolves live prices and validates the cart again when it receives checkout. Source publication publishes a site's eligible snapshots and can trigger that site's rebuild through the configured deployment integration.
- **Shared service.** Sites share API code and operational ownership. Data stores, private workflows, storage namespaces and deployment targets retain their site boundaries. Workloads can move independently when an observed availability or scale requirement justifies it.

## Contracts and distribution

Public API behavior is owned by the API repository. Shared TypeScript request and response types are owned by the SDK repository where exported. The API validates incoming requests and its tests bind the SDK contracts to real routes. Source-only contracts, the CMS registry, and compatible authoring helpers have their source in the API repository. Keep policy decisions, privileged credentials and provider calls in the API.

The public API repository pins the filtered, SDK-generated `@three-acts/platform-contracts` archive. The private SDK runtime stays with Source and Web. Those repositories pin the full `@three-acts/sdk` and the API-produced `@three-acts/authoring` archives. Record all three archive versions and digests alongside producer revisions in the release or pull request. Pin the archives through consumer lockfiles, bump a version when its contents change, and run clean installs and integration checks on the updated consumers. Edit the producers to change the published artifacts.

Make compatible changes additively, keep existing route behavior during transition, and record new fields and response codes in the owning repository. A breaking HTTP change needs a parallel contract or coordinated upgrade with an explicit compatibility window and rollback route. A compatible server-only improvement can ship once to the shared API. SDK adoption, template or presentation changes, and changed static content may each require a site rebuild or deployment.

## Discovery and migration basis

- The original monorepo supplied the CMS, API, editorial registry, workspace and agency access model, commerce and forms handlers, and publication workflow. Its scoped persistence and routes are the basis of the split. [Monorepo baseline](https://github.com/Three-Acts/three-acts/tree/3226919b75068021f929a4e17322ce1f4539e704)
- The template already used Astro static output and carried copies of contracts, clients, and schema helpers. The official SDK replaces those copies with a versioned package. [Web baseline](https://github.com/Three-Acts/three-acts-web/tree/b77aa43f531f1f63e29e169a64b0ecf494ad31ae)
- The existing API repository retains its root enquiry app and HTTP contract. The shared platform has a dedicated deployment root. [API baseline](https://github.com/Three-Acts/three-acts-api/tree/6bcfb7b30285837898852ddf18ba41642ce1f199) · [Migration runbook](migration.md)

## Documentation map

| Topic | Authority |
| --- | --- |
| Architecture and ownership | This guide |
| Feature catalogue, presets and provider conventions | [Capabilities](capabilities.md) |
| Organisation, project and site boundaries | [Tenancy and security](security.md) |
| API setup, HTTP contracts, handlers, schema registry, migrations | [API setup](https://github.com/Three-Acts/three-acts-api/tree/main/platform) and [HTTP contract](https://github.com/Three-Acts/three-acts-api/blob/main/platform/docs/http-contract.md) |
| SDK signatures, examples, package builds | [SDK README](https://github.com/Three-Acts/three-acts-sdk#readme) |
| Template setup, Astro presets and environment variables | [Web README](https://github.com/Three-Acts/three-acts-web#readme) |
| Agent workflow for a new client site | [Build a website](build-a-website.md) |
| Local integration evidence | [Verification](verification.md) |
| Cutover, external verification and rollback | [Migration](migration.md) |
| Implementation gaps and prioritised next work | [Roadmap](roadmap.md) |
