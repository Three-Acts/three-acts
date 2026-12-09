# Client workspaces and website delivery

Create each client website with **Use this template** on the standalone [Three Acts Web template](https://github.com/Three-Acts/three-acts-web). Run one CMS and API for editors across clients. Each workspace connects to its own Supabase project and website deployment. The website builds from that workspace's published content and delivers media from Cloudflare R2.

## Configure the API and CMS

1. Create a Supabase project for each client in the target environment. Review and apply the SQL files in `apps/api/schema/migrations` in filename order, including the shopper identities and CMS access migrations. The API uses the service-role credential for records and, where the site uses the shop, shopper identities. Keep this credential in the API deployment's environment. See the [schema setup](../../apps/api/schema/README.md).
2. Set `CMS_WORKSPACES` in the API environment to a JSON array. Use unique lowercase slugs of up to 48 characters with letters, digits, and single hyphens as separators. Set `siteUrl` to the website's HTTPS origin to link to the site from the CMS. Set `previewImageUrl` to a public HTTPS screenshot URL, such as an image on your Cloudflare media hostname, to show it on the workspace card. Both are optional and accept loopback HTTP URLs during local development. List each editor's email in every workspace they can access.

   ```dotenv
   CMS_WORKSPACES='[{"slug":"example-client","name":"Example Client","members":["editor@example.com"],"siteUrl":"https://www.example.com","previewImageUrl":"https://media.example.com/example-client/site-preview.jpg"}]'
   WORKSPACE_EXAMPLE_CLIENT_SUPABASE_URL=https://project-ref.supabase.co
   WORKSPACE_EXAMPLE_CLIENT_SUPABASE_SERVICE_ROLE_KEY=
   WORKSPACE_EXAMPLE_CLIENT_VERCEL_DEPLOY_HOOK_URL=
   WORKSPACE_EXAMPLE_CLIENT_VERCEL_PROJECT_ID=
   WORKSPACE_EXAMPLE_CLIENT_VERCEL_TOKEN=
   WORKSPACE_EXAMPLE_CLIENT_VERCEL_TEAM_ID=
   ```

   For a deployment dashboard, paste the JSON value without the surrounding shell quotes. Prefix server variables with `WORKSPACE_` followed by the slug in uppercase with hyphens replaced by underscores. Each workspace's deploy hook points to its own website project. Set the project ID and token to show deploy progress. The team ID and `VERCEL_API_BASE` override are optional and use the same prefix. Use the reserved `default` slug to bring an existing site into the CMS with its original unprefixed API configuration and local data path.
3. Set `AUTH_SECRET` and `CMS_EDITORS` in the API environment. `CMS_EDITORS` holds comma-separated `email:password` entries. `CMS_WORKSPACES` controls which clients an authenticated editor can open. With workspace mode enabled, deployed environments require credentials and a distinct Supabase project for each configured workspace.
4. Configure `VITE_CMS_BACKEND=rest` and `API_ORIGIN` for the CMS. After signing in, editors open their assigned workspaces from the Client Workspaces dashboard. Select **Workspaces** in the editor to return. Direct editor links such as `/workspaces/example-client` require membership in that workspace.

For local record editing, `npm run dev:api` and `npm run dev:cms` can use the example `.env` files without a Supabase project. Set `CMS_WORKSPACES` and list your test email in two workspaces, then sign in using that email and a nonempty password with the default local auth mode. Named workspaces start empty and persist under `CMS_DATA_DIR/client-workspaces/<slug>`. The `default` workspace uses the original data directory and its development seed. Media uploads in workspace mode need R2 configuration even when records are stored locally.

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

The API checks editor membership and signs a PUT URL for one object key in that workspace. The URL expires after 10 minutes. The CMS sends the file directly to R2, up to 100 MiB per upload. The saved field contains the public media URL, with an object key under `<workspace-slug>/`. The website has the public URL and needs only the media origin. The API keeps the bucket credentials.

## Connect the website

Set these variables in the site generated from the template, alongside its public site origin. See the template's `.env.example` for the complete configuration.

```dotenv
CONTENT_SOURCE=api
API_ORIGIN=https://api.example.com
PUBLIC_WORKSPACE=example-client
PUBLIC_MEDIA_ORIGIN=https://media.example.com
```

Use the same workspace slug for the build and the browser bundle. Both send `X-Workspace`, including on public content and redirects, forms, and shop and shopper-auth requests. The workspace slug identifies published content. Editor membership is checked separately on every CMS record and publishing request. A shopper session is scoped to its own workspace.

In a deployed workspace, shoppers with previous guest orders need to verify ownership before their history can be linked to an account. Public sign-up cannot claim an existing customer record by email alone.

Save and queue edits in the chosen CMS workspace. **Publish** updates its live snapshots and triggers that client's deploy hook. The static website reads the live snapshots at build time. Existing live snapshots stay visible while editors work on new drafts.

## Move an existing site

1. Keep the existing site's database under `default` and apply pending migrations. Keep a copy of its source media and a mapping of old URLs to new R2 URLs for rollback.
2. Upload public assets from the old site's Git checkout, local uploads, or Supabase Storage to R2. Update CMS image, gallery, video, file, and link fields, plus media embedded in rich text and site metadata. Use the new CDN URLs in branding and site settings. Queue and publish the updated records so the new URLs reach the live snapshots.
3. Build a preview of the standalone repo against the target workspace. Check a published page with media, a draft change, a form submission, and the deployment status. Confirm media requests go to the configured Cloudflare hostname. Switch the existing site to the new repo once the preview passes.

An API deployment with `CMS_WORKSPACES` unset uses the original single-site mode. Prepare client builds to send `X-Workspace` before enabling workspace mode on an API shared with existing sites. Old requests that omit the workspace header will fail on scoped routes after activation.
