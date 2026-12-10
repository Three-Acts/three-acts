# Client workspaces and website delivery

Create each website with **Use this template** on the standalone [Three Acts Web template](https://github.com/Three-Acts/three-acts-web). A client workspace groups that client's websites, such as a main site and a campaign landing page. Each site has its own content, data, and deployment. Workspace membership gives an editor access to the sites in that workspace.

## Configure the API and CMS

1. Create a Supabase project for each site in the target environment. Apply the SQL files in `apps/api/schema/migrations` in filename order. Keep the service-role credentials in the API deployment's environment. See the [schema setup](../../apps/api/schema/README.md).
2. Set `CMS_WORKSPACES` on the API to a JSON array. Use lowercase slugs of up to 48 characters with letters, digits, and single hyphens. Each configured workspace lists its editor emails and a `sites` array. Use slug `main` for a main website. An empty sites array lets you prepare a workspace before adding a site. The optional `siteUrl` is the site's public HTTPS origin. Set `previewImageUrl` to a public HTTPS screenshot URL for the card. Both URLs accept loopback HTTP in local development.

   ```dotenv
   CMS_WORKSPACES='[{"slug":"example-client","name":"Example Client","members":["editor@example.com"],"sites":[{"slug":"main","name":"Main Website","siteUrl":"https://www.example.com"},{"slug":"launch","name":"Launch Landing Page","siteUrl":"https://launch.example.com","previewImageUrl":"https://media.example.com/example-client/sites/launch/site-preview.jpg"}]}]'
   WORKSPACE_EXAMPLE_CLIENT_SUPABASE_URL=https://main-project-ref.supabase.co
   WORKSPACE_EXAMPLE_CLIENT_SUPABASE_SERVICE_ROLE_KEY=
   WORKSPACE_EXAMPLE_CLIENT_VERCEL_DEPLOY_HOOK_URL=
   WORKSPACE_EXAMPLE_CLIENT_VERCEL_PROJECT_ID=
   WORKSPACE_EXAMPLE_CLIENT_VERCEL_TOKEN=
   WORKSPACE_EXAMPLE_CLIENT__SITE_LAUNCH_SUPABASE_URL=https://launch-project-ref.supabase.co
   WORKSPACE_EXAMPLE_CLIENT__SITE_LAUNCH_SUPABASE_SERVICE_ROLE_KEY=
   WORKSPACE_EXAMPLE_CLIENT__SITE_LAUNCH_VERCEL_DEPLOY_HOOK_URL=
   WORKSPACE_EXAMPLE_CLIENT__SITE_LAUNCH_VERCEL_PROJECT_ID=
   WORKSPACE_EXAMPLE_CLIENT__SITE_LAUNCH_VERCEL_TOKEN=
   ```

   For a deployment dashboard, paste the JSON without its shell quotes. The main site uses `WORKSPACE_<WORKSPACE>_` or the original unprefixed variables for the reserved `default` workspace. Additional sites use `WORKSPACE_<WORKSPACE>__SITE_<SITE>_` with two underscores before `SITE`. Uppercase both slugs and replace hyphens with underscores. The deploy hook and project ID must identify the selected site. Optional `VERCEL_TEAM_ID` and `VERCEL_API_BASE` follow the same prefixes.
3. Set `AUTH_SECRET` and `CMS_EDITORS` in the API environment. `CMS_EDITORS` holds comma-separated `email:password` credentials. List each email only in the client workspaces that person should access. The same membership check protects the directory, CMS editing, uploads, and publishing. Access is provisioned in server configuration today.
4. Set `VITE_CMS_BACKEND=rest` and `API_ORIGIN` on the CMS. Open a client workspace from the dashboard, then select a site. Direct links such as `/workspaces/example-client/launch` require membership in that workspace.

For local editing, the API can store records as files without Supabase. The main site keeps its original workspace data directory. An additional site starts empty under that workspace's `sites/<site-slug>` subdirectory. The main site in the reserved `default` workspace retains the local seed. Workspace-mode uploads need R2 credentials.

## Configure Cloudflare media delivery

1. Create an R2 bucket for website assets and attach a dedicated HTTPS media hostname that receives no app session cookies. Every uploaded object on that hostname is publicly readable by URL, including assets attached to drafts. Use this bucket for files intended for public delivery. See [Cloudflare's public bucket setup](https://developers.cloudflare.com/r2/buckets/public-buckets/).
2. Create an R2 **Object Read & Write** API token scoped to that bucket. Configure `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_PUBLIC_ORIGIN` on the API. Set `R2_PUBLIC_ORIGIN` to the media hostname, for example `https://media.example.com`. See [R2 authentication](https://developers.cloudflare.com/r2/api/tokens/).
3. Add an R2 CORS policy that allows the CMS browser origin to `PUT` with the signed request headers. Include the actual CMS origin used by editors and add a local origin to the development bucket for browser testing. See [R2 CORS for presigned URLs](https://developers.cloudflare.com/r2/buckets/cors/#use-cors-with-a-presigned-url).

   ```json
   [
     {
       "AllowedOrigins": ["https://cms.example.com"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["Cache-Control", "Content-Disposition", "Content-Type", "If-None-Match"]
     }
   ]
   ```

The API checks workspace membership and signs a PUT URL for the selected site. The URL expires after 10 minutes. The CMS sends the file directly to R2, up to 100 MiB per upload. Main site assets use `<workspace-slug>/`. Additional sites use `<workspace-slug>/sites/<site-slug>/`. The website renders URLs for its own site. The API keeps the bucket credentials.

## Connect the website

For the main site created from the template, set these variables alongside its public site origin. See the template's `.env.example` for the complete configuration.

```dotenv
CONTENT_SOURCE=api
API_ORIGIN=https://api.example.com
PUBLIC_WORKSPACE=example-client
PUBLIC_MEDIA_ORIGIN=https://media.example.com
```

The CMS sends both `X-Workspace` and `X-Site`. API requests with `X-Workspace` alone select the main site, preserving existing website integrations. An integration for an additional site should send its slug in `X-Site` on build-time content and redirect requests and on browser requests for forms, the shop, and shopper accounts. Shopper accounts and sessions belong to one site.

On a deployed site, shoppers with previous guest orders need to verify ownership before their history can be linked to an account. Public sign-up cannot claim an existing customer record by email alone.

Save and queue edits in the chosen site. **Publish** updates that site’s live snapshots and triggers its deploy hook. The static website reads the live snapshots at build time. Existing live snapshots stay visible while editors work on new drafts.

## Move an existing site

1. Keep the existing site's configuration and database under `main` in its current workspace. A workspace with the older flat site configuration is treated as having one main site. Apply pending migrations and keep a mapping of existing media URLs for rollback.
2. Upload public assets from the old site's Git checkout, local uploads, or Supabase Storage to R2. Update CMS image, gallery, video, file, and link fields, plus media embedded in rich text and site metadata. Use the new CDN URLs in branding and site settings. Queue and publish the updated records so the new URLs reach the live snapshots.
3. Build a preview of the standalone repo against the target workspace. Check a published page with media, a draft change, a form submission, and the deployment status. Confirm media requests go to the configured Cloudflare hostname. Switch the existing site to the new repo once the preview passes.

An API deployment with `CMS_WORKSPACES` unset uses the original single-site mode. Prepare client builds to send `X-Workspace` before enabling workspace mode on an API shared with existing sites. Old requests that omit the workspace header will fail on scoped routes after activation.
