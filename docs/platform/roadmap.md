# Platform roadmap

The foundation separates Source, the shared API, the SDK and the Astro template. Its first configurations cover published editorial sites, sites with accounts, and a demonstration storefront. Each configuration uses the same API deployment and the site data, keys and credentials assigned to it.

Local fixtures can demonstrate application behavior. Live provider behavior and deployment continuity require hosted evidence. Use the capability catalogue to confirm feature coverage and the migration runbook to assess a release in its intended environment. [Capability catalogue](capabilities.md) · [Migration runbook](migration.md)

## 1. Validate a hosted candidate and migrate one low-risk site

- Provision Source and the shared API on their intended hosting projects with isolated preview databases, credentials and deployment targets. Exercise the existing enquiry health contract separately.
- Build a static marketing release against the shared API. Verify anonymous published content, R2 delivery, permitted Source roles, denied cross-workspace access, publish and deploy status, and the previous static release during an API interruption.
- Test restore and rollback on preview data before migrating a production site. Confirm the previous API and static deployment can resume service and reconcile any writes accepted during the rollout.

This stage is open. Local work does not establish hosting configuration, production route continuity, credential validity or backup recovery.

## 2. Extend schemas and project data with explicit migrations

- Verify additive editorial collections against the target hosted database and Source workflow. Initial provisioning SQL is generated today. Review and audit later descriptor field changes as database migrations. Consider managed schema registration, change review and migration status when operators need these workflows within Source.
- Keep compatible collection identities, field contracts, live snapshots and references during migrations. Use an explicit expand-and-contract migration where a change breaks an existing build or API consumer.
- Existing sites receive compatibility projects. Staff can create and rename explicit projects and add new sites. Plan safe reassignment of existing sites and project deletion, including the impact on configured shared reads.
- Pilot an operational sharing requirement such as a storefront and its account portal. The current opt-in route shares published editorial reads only. Decide which operational domains the project should share, plan identity and record reconciliation, and verify access and rollback before moving data. Accounts, sessions, orders and private data remain site-scoped today.
- Add project-specific roles or cross-site entitlements when a client needs permissions narrower than its existing workspace roles. Verify denials within one organisation and across organisations before releasing them.

## 3. Make Commerce and Finance production-ready

- Introduce a durable order and payment state machine, atomic inventory and discount reservations, and idempotent initiation. Confirm recovery when a provider accepts a charge and a local write fails.
- Choose a provider for a committed first use case. Add verified callbacks, replay handling, reconciliation, settlement and refund support, and provider sandbox tests. The current mock provider and quote flow support local demonstration.
- Define ownership of pricing, tax, order adjustments and refunds across Commerce and Finance. Support subscriptions or donations through Finance when a site requires them. Expose operational actions in Source after the API rules and permissions are in place.

## 4. Add operations and integrations based on project demand

- Extend deployment status and agency activity with provider health, per-site traces, actionable alerts and a durable audit history. Include safe retry and recovery controls for background work and webhook delivery.
- Add repeatable backup and restore drills, durable rate limits, and isolation of high-volume or failure-prone tasks once the first hosted workload establishes operating needs.
- Extend media and forms for a real use case that needs restricted delivery, attachments or provider-managed spam controls. Add a common consent and event contract before rolling out integrations that rely on conversion data.
- Compose new configurations from the existing catalogue. Establish a distinct module when multiple sites need the same business rules and a reusable boundary is evident. Keep one-off processes in the owning site or an isolated extension.
