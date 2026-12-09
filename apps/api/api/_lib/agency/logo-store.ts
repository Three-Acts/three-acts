import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { LogoType } from "@three-acts/agency";
import { FileBlobStore } from "../cms/file-store";
import { agencyStoreKind } from "./service";

/** The public bucket `schema/agency/agency-documents.sql` creates in the agency's Supabase project. */
export const LOGO_BUCKET = "workspace-logos";

/** Where workspace logos go: beside the agency document, never in a client site's storage. */
export interface LogoStore {
  /** Stores a checked logo at `path` inside the logo bucket and returns the URL to show it at. */
  put(path: string, contentType: LogoType, data: Buffer): Promise<string>;
}

/** The agency Supabase project's public `workspace-logos` bucket. Only the service role can write to it. */
export class SupabaseLogoStore implements LogoStore {
  private readonly client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string, options?: { fetch?: typeof fetch }) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(options?.fetch ? { global: { fetch: options.fetch } } : {})
    });
  }

  async put(path: string, contentType: LogoType, data: Buffer): Promise<string> {
    const bucket = this.client.storage.from(LOGO_BUCKET);
    // Each upload gets a new name, so the file never changes under its URL and can be cached for good.
    const { error } = await bucket.upload(path, data, { contentType, cacheControl: "31536000", upsert: false });
    if (error) throw new Error(`Logo upload failed: ${error.message}`);
    return bucket.getPublicUrl(path).data.publicUrl;
  }
}

/** Local development: `CMS_DATA_DIR/uploads/workspace-logos/<path>`, served by `GET /api/uploads/...`. */
export class FileLogoStore implements LogoStore {
  private readonly files: FileBlobStore;

  constructor(options?: { dir?: string }) {
    this.files = new FileBlobStore(options);
  }

  async put(path: string, contentType: LogoType, data: Buffer): Promise<string> {
    return (await this.files.upload({ bucket: LOGO_BUCKET, path, contentType, data })).url;
  }
}

let store: LogoStore | undefined;
let testStore: LogoStore | undefined;

/** Follows the agency store: Supabase when the agency lives there, local files otherwise. */
export function logoStore(): LogoStore {
  if (testStore) return testStore;
  if (store) return store;
  store = agencyStoreKind() === "supabase"
    ? new SupabaseLogoStore(process.env.AGENCY_SUPABASE_URL!, process.env.AGENCY_SUPABASE_SERVICE_ROLE_KEY!)
    : new FileLogoStore();
  return store;
}

/** Test seam: replaces the logo store. Pass `undefined` to restore normal resolution. */
export function setLogoStoreForTests(next: LogoStore | undefined): void {
  testStore = next;
  store = undefined;
}
