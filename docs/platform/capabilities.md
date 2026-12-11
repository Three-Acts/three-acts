# Platform capabilities and presets

Use this catalogue to choose which domains a site needs. The API owns the behaviour and access rules. The SDK exposes typed contracts and transport through one package with domain entry points. Source gives authorised staff and editors access to the enabled management surfaces. Web owns page design, rendering, and how visitors interact with those capabilities.

## Functional modules

| Module | Responsibility and current implementation | Planned additions |
| --- | --- | --- |
| Core | Site identity, request scope, response envelopes and errors, feature names, and compatibility conventions. | Contract lifecycle, broader platform telemetry, and repeated cross-domain workflows as they emerge. |
| CMS | Editorial collections and relationships, validation, drafts, published snapshots, preview and publish transitions. The API owns the registry and migrations. An explicit project can opt in to allowlisted published collections from one registered site. | Richer per-site field types, relationships in extensions, and safe schema administration in Source. |
| Auth | Staff and client editor access, website customer signup and sessions, account profile, and role checks. The website Auth flag applies to customer functionality. Source access has its own staff and client permissions. | Entitlements, membership, protected editorial content, and additional sign-in methods where required. |
| Commerce | Catalogue, product categories and reviews, discounts, cart state, pricing quotes, checkout, inventory changes, orders, and customer order history. The website maintains cart state. The API calculates totals, validates stock and discounts, and decides whether an order can be created. | Durable inventory reservations, order reconciliation, richer variants, fulfilment, shipping adapters, and digital delivery. |
| Finance | The demo checkout has an API payment-provider seam and a mock implementation. Commerce owns cart amounts and checkout policy. A production Finance implementation should own payment state, verification, refunds and transaction records behind that seam. | Live payment providers, signed and deduplicated webhooks, refunds, subscriptions, invoices, receipts, and a tax policy. |
| Forms | Contact, newsletter and enquiry kinds share an API endpoint, validation, a honeypot, a process-local throttle, and a Source submissions view. | Site-specific form definitions, uploads, global rate limits, and optional delivery or CRM integrations. |
| Media | The media library and public asset delivery use API-authorised uploads with signed URLs and site-scoped R2 paths in hosted workspace mode. | Private asset delivery, processing pipelines, and advanced video providers. |
| SEO | Site and page metadata, indexing controls, canonical URLs, structured data, sitemap generation, and redirect configuration. Source edits the content and settings. Web renders crawlable output. | Additional requirements should extend the existing settings and website output. |
| Analytics | Site settings capture a provider, its site ID, and a consent preference. The registry offers Plausible, Google Analytics 4, and Fathom identifiers. Tracking execution depends on the consuming website and its verified consent flow. | Standard event instrumentation and attribution, verified provider delivery, and reporting. |
| Site | Site identity and settings, feature selection, deployment hooks and status, and Vercel domain management when configured. CMS owns editing and publishing page settings. Site owns the configuration and deployment target those settings affect. | Hosted health dashboards, integration status, and richer operational audit coverage. |

These domains are boundaries inside the platform. Keep deployment, credentials, storage, queues, webhooks, and communications with the API infrastructure so each website can use the approved API contract. Assess scheduling as a shared operational capability once two use cases need the same reservation rules. Search can extend published or protected content through an appropriate index. Realtime and communications are infrastructure for those features. Community combines Auth, content, and moderation. Approval belongs with the affected workflow. Reporting and AI can start as narrowly scoped services behind the relevant domain.

## Approved template presets

`SITE_PRESET` selects the Astro template's optional routes and client features. Set the site's API `PLATFORM_FEATURES` to match the preset. The API resolves the site before applying its feature configuration. The website build and API have separate configuration surfaces, so update both and verify the resulting site behaviour.

| Use case | `SITE_PRESET` | API `PLATFORM_FEATURES` | Content and Source | Runtime and integration |
| --- | --- | --- | --- | --- |
| Static marketing, portfolio, or publishing | `marketing` | `forms` | Site/page settings, FAQs, testimonials, optional articles and authors, service or portfolio extensions where needed. Editors manage published content, assets, settings, and submissions. | Published snapshots build into HTML. Forms use the scoped API at runtime. Public assets need the configured delivery origin when used. |
| Account-enabled website | `authenticated` | `auth,forms` | Marketing content plus account-related public help or onboarding content. Staff manage customer records through the People surface as permissions allow. | Signup, sign-in, account updates, and forms use the scoped API. Site identity, session signing, and a durable identity store are required for hosted auth. |
| Transactional demonstration and legacy template | `full` | `auth,commerce,forms` | Products, categories, and reviews alongside public editorial content. Staff manage catalogue, discount codes, and order information through authorised Source surfaces. | Cart quotes, stock, checkout, and orders use the scoped API. Checkout exercises the mock payment adapter. Live charging needs a verified Finance implementation before launch. |

The template defaults to `full` for compatibility. The API enables `auth`, `commerce`, and `forms` when `PLATFORM_FEATURES` is omitted. An explicitly empty value disables all optional features. Unknown values fail configuration with HTTP 503. `GET /api/site/features` returns the site's enabled feature names. Feature names and site identifiers are public configuration. Privileged actions still require an authorised session. See the [Three Acts Web setup guide](https://github.com/Three-Acts/three-acts-web) for build settings and the [Three Acts API repository](https://github.com/Three-Acts/three-acts-api) for per-site environment prefixes.

All three presets include forms. For a site with no runtime functionality, remove the form routes and islands from the client repository and disable Forms in the site's API configuration if it uses the platform for build-time content. Serve the generated pages directly from static hosting.

The API enforces feature access on public writes and reads as well as direct management requests. When a domain is disabled, Source collection lists omit its collections. Commerce controls catalogue, reviews, discounts, quotes and checkout. Commerce alone permits guest checkout. Customer accounts and the People surface require Auth. Order history requires both Commerce and an active customer session. Customer records are available for authorised management when either Auth or Commerce is enabled. Forms controls the submission endpoint and its management collection.

For tracking, choose only events that serve the project's measurement plan. Marketing sites can record `enquiry_submitted` after an accepted submission. Account sites can record `registration_completed` after successful registration. A live commerce site can record `purchase_completed` after confirmed settlement, with deduplication across browser and server events. Apply the configured consent rules and omit form contents, email addresses, credentials, and other personal information from tracking payloads. These are event conventions for integration work.

## Configure a category using existing modules

| Website category | Editorial structure | Operational requirements to assess |
| --- | --- | --- |
| Campaigns, landing pages, brand sites, showcases, and documentation | Landing pages, articles, FAQs, resources, and campaigns. | Forms and analytics as needed. |
| Directories, property, listings, jobs, hospitality, and tourism | Listings, locations, venues, services, and guides. | Search, enquiry routing, availability, or reservations where required. |
| Learning, training, and subscription content | Courses, modules, lessons, and media. | Separate access entitlements, enrolments, progress, recurring billing, and protected media. |
| Membership, community, customer portals, and application dashboards | Public help content, policy pages, and editorial announcements. | Auth plus application-specific permissions and writes. Model entitlements, activity and private reports as operational data. |
| Physical and digital commerce, wholesale, and marketplaces | Public catalogue copy and media. | Inventory, fulfilment, orders, payments, tax, downloads, B2B approvals, or marketplace settlement as applicable. |
| Events, tickets, reservations, and appointment services | Events, venues, sessions, services, and resource descriptions. | Availability, holds, bookings, tickets, payment verification, and refunds as applicable. |
| Nonprofits, fundraising, and donations | Programmes, impact stories, and campaigns. | Donation records, recurring payments, receipts, and consent as applicable. |

Treat these rows as composition recipes. Start with an approved template preset and add only the domains the project needs. Use a controlled extension or a project-owned service for genuinely bespoke workflow requirements.

## Keep editorial and operational data distinct

Editorial records have draft and published states. Website builds consume public snapshots, so an editor can revise a draft without changing the published site. Use the built-in registry where possible. The scoped extension path uses an operator-reviewed descriptor and initial provisioning SQL for additive site collections. Later field changes require an audited database migration. See [API schema tooling](https://github.com/Three-Acts/three-acts-api/tree/main/platform/apps/api/schema) for the current descriptor, migration commands, and field constraints.

Orders, payments, inventory reservations, course progress, bookings, access entitlements, and customer activity follow the API operations responsible for them. An authorised Source screen can support those operations or present records for review. Generic CMS record edits should preserve system-managed fields and avoid access to operational records through published content.

## Integrate a provider

Select and configure provider adapters in the API. Use site-scoped settings where the adapter supports them, and keep credentials in the API environment. Preserve the SDK contract across provider changes. Model differences such as deferred settlement, recurring billing, or refund support as explicit capabilities and states in that contract. Use credential-free fixtures locally and verify the actual adapter on an isolated hosted environment before production use.

Keep pricing, stock, validation, and state transitions in the domain that owns them. Secure inbound webhook processing with signature verification, idempotent event handling, and safe retries before using external payments. Match stored payment references to provider events and reconcile partial failures. When switching providers, plan separately for existing payment tokens, subscriptions, and transaction history. Expose scoped status to Source so staff can triage failures for the affected site.

See [tenant isolation and security](security.md), [building a website](build-a-website.md), and the [prioritised roadmap](roadmap.md).
