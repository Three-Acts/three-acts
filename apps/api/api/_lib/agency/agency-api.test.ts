import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Session } from "@three-acts/auth";
import { hashPassword, signSessionToken } from "@three-acts/auth/server";
import { SAMPLE_PEOPLE, sampleAgency } from "@three-acts/agency/sample";
import type { AgencyDocument, AgencySettingsView, MeView, MembersView, TeamView, WorkspaceView } from "@three-acts/agency";
import agency from "../../cms/agency/[...path]";
import collections from "../../cms/collections";
import workspaces from "../../cms/workspaces";
import invitation from "../../auth/invitation";
import session from "../../auth/session";
import signIn from "../../auth/sign-in";
import type { ApiHandler, ApiResponse } from "../http";
import { importAgencyFromEnvironment } from "./import";
import { FileLogoStore, LOGO_BUCKET, SupabaseLogoStore, logoStore, setLogoStoreForTests } from "./logo-store";
import { invitationMessage } from "./mailer";
import { loadAgency, setAgencyStoreForTests } from "./service";
import { MemoryAgencyStore } from "./store";

const SECRET = "fixture-auth-secret";
const PASSWORD = "fixture-password";
const P = SAMPLE_PEOPLE;

type Input = { method?: string; path?: string; token?: string; workspace?: string; body?: unknown };
type Result<T> = { status: number | undefined; body?: ApiResponse<T> };

async function call<T>(handler: ApiHandler, input: Input = {}): Promise<Result<T>> {
  let status: number | undefined;
  let body: ApiResponse<T> | undefined;
  const response = {
    setHeader() {
      return this;
    },
    status(code: number) {
      status = code;
      return this;
    },
    json(value: ApiResponse<T>) {
      body = structuredClone(value);
      return this;
    },
    end() {
      return this;
    }
  };
  await handler({
    method: input.method ?? "GET",
    headers: {
      authorization: input.token ? `Bearer ${input.token}` : undefined,
      "x-workspace": input.workspace
    },
    query: input.path === undefined ? {} : { path: input.path.split("/").filter(Boolean) },
    body: input.body
  } as unknown as VercelRequest, response as unknown as VercelResponse);
  return { status, body };
}

const api = <T>(method: string, path: string, token: string, body?: unknown) => call<T>(agency, { method, path, token, body });

function data<T>(result: Result<T>): T {
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.ok(result.body?.ok, JSON.stringify(result.body));
  return result.body.data;
}

function refused(result: Result<unknown>, status: number, code?: string) {
  assert.equal(result.status, status, JSON.stringify(result.body));
  assert.ok(result.body && !result.body.ok);
  if (code) assert.equal(result.body.error.code, code);
}

function setEnv(t: TestContext, overrides: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(overrides)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

const tokenFor = (person: { id: string; email: string; name: string }) =>
  signSessionToken({ sub: person.id, email: person.email, name: person.name, scope: "cms", ttlSeconds: 3600 }, SECRET).token;

/** The sample agency with passwords for the people the tests sign in as. */
async function fixtureAgency(): Promise<AgencyDocument> {
  const doc = sampleAgency();
  const hash = await hashPassword(PASSWORD);
  for (const person of doc.people) person.passwordHash = hash;
  return doc;
}

async function useAgency(t: TestContext, doc?: AgencyDocument): Promise<void> {
  const dataDir = await mkdtemp(join(tmpdir(), "three-acts-agency-"));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  setEnv(t, {
    AGENCY_STORE: "memory",
    AGENCY_SUPABASE_URL: undefined,
    AGENCY_SUPABASE_SERVICE_ROLE_KEY: undefined,
    CMS_WORKSPACES: undefined,
    CMS_DATA_BACKEND: "file",
    CMS_DATA_DIR: dataDir,
    AUTH_SECRET: SECRET,
    CMS_AUTH_MODE: "env",
    CMS_ORIGIN: "https://cms.studio.example",
    EMAIL_PROVIDER: undefined,
    PUBLISH_TOKEN: undefined,
    SUPABASE_URL: undefined,
    SUPABASE_SERVICE_ROLE_KEY: undefined,
    VERCEL: undefined,
    VERCEL_ENV: undefined,
    NODE_ENV: "test"
  });
  setAgencyStoreForTests(new MemoryAgencyStore(doc ?? (await fixtureAgency())));
  t.after(() => setAgencyStoreForTests(undefined));
}

const cameron = tokenFor(P.cameron);
const ama = tokenFor(P.ama);
const sofia = tokenFor(P.sofia);
const tom = tokenFor(P.tom);
const hannah = tokenFor(P.hannah);
const daniel = tokenFor(P.daniel);
const lena = tokenFor(P.lena);

test("agency routes enforce the role matrix on the server", async (t) => {
  await useAgency(t);

  await t.test("team: everyone on the team can read it, only owners and admins see invitations or change it", async () => {
    assert.ok(data<TeamView>(await api("GET", "team", cameron)).invitations?.length);
    assert.equal(data<TeamView>(await api("GET", "team", sofia)).invitations, undefined);
    refused(await api("GET", "team", hannah), 404, "not_found");
    refused(await api("POST", "team/invitations", sofia, { email: "new@studio.example", role: "editor", workspaceKeys: [] }), 403, "forbidden");
    refused(await api("PATCH", `team/people/${P.tom.id}`, sofia, { role: "admin" }), 403, "forbidden");
    refused(await api("POST", "team/invitations", ama, { email: "outsider@elsewhere.example", role: "editor", workspaceKeys: [] }), 422, "domain_not_allowed");
  });

  await t.test("settings: editors read, owners and admins write, only the owner transfers", async () => {
    assert.equal(data<AgencySettingsView>(await api("GET", "settings", sofia)).name, "Three Acts Studio");
    refused(await api("PATCH", "settings", sofia, { name: "Renamed" }), 403, "forbidden");
    assert.equal(data<AgencySettingsView>(await api("PATCH", "settings", ama, { name: "Three Acts" })).name, "Three Acts");
    refused(await api("POST", "settings/transfer", ama, { personId: P.ama.id }), 403, "forbidden");
    refused(await api("GET", "settings", hannah), 404, "not_found");
  });

  await t.test("workspaces: clients see their own, only agency admins create or delete", async () => {
    assert.deepEqual(data<WorkspaceView[]>(await api("GET", "workspaces", hannah)).map(({ key }) => key), ["cedar-house"]);
    assert.equal(data<WorkspaceView[]>(await api("GET", "workspaces", cameron)).length, 6);
    refused(await api("GET", "workspaces/northline-goods", hannah), 404, "not_found");
    refused(await api("POST", "workspaces", hannah, { name: "Mine", slug: "mine" }), 403, "forbidden");
    refused(await api("DELETE", "workspaces/cedar-house", hannah), 403, "forbidden");
    refused(await api("PATCH", "workspaces/cedar-house", daniel, { name: "Daniel's" }), 403, "forbidden");
    assert.equal(data<WorkspaceView>(await api("PATCH", "workspaces/cedar-house", hannah, { name: "Cedar House Ltd" })).name, "Cedar House Ltd");
    refused(await api("POST", "workspaces/cedar-house/sites", daniel, { name: "Blog", slug: "blog" }), 403, "forbidden");
    assert.ok(data<WorkspaceView>(await api("POST", "workspaces/cedar-house/sites", hannah, { name: "Blog", slug: "blog" })).sites.some(({ slug }) => slug === "blog"));
  });

  await t.test("members: editors read without invitations, admins invite", async () => {
    assert.equal(data<MembersView>(await api("GET", "workspaces/cedar-house/members", daniel)).invitations, undefined);
    assert.ok(data<MembersView>(await api("GET", "workspaces/cedar-house/members", hannah)).invitations);
    refused(await api("POST", "workspaces/cedar-house/invitations", daniel, { email: "new@cedarhouse.example", role: "editor" }), 403, "forbidden");
    refused(await api("DELETE", `workspaces/cedar-house/members/${P.hannah.id}`, hannah), 409, "last_admin");
  });

  await t.test("the role in a token is never trusted and old email-based tokens sign out", async () => {
    const forged = signSessionToken({ sub: P.daniel.id, email: P.daniel.email, name: "Daniel", scope: "cms", role: "admin", ttlSeconds: 60 }, SECRET).token;
    refused(await api("POST", "workspaces", forged, { name: "Forged", slug: "forged" }), 403, "forbidden");
    const legacy = signSessionToken({ sub: `cms:${P.cameron.email}`, email: P.cameron.email, name: "Cameron", scope: "cms", ttlSeconds: 60 }, SECRET).token;
    refused(await api("GET", "me", legacy), 401, "unauthorized");
    refused(await call(collections, { token: legacy, workspace: "cedar-house" }), 401, "unauthorized");
    refused(await api("GET", "me", ""), 401, "unauthorized");
    refused(await api("GET", "nowhere", cameron), 404, "not_found");
  });
});

test("site routes follow membership as it changes", async (t) => {
  await useAgency(t);
  assert.equal(data<unknown[]>(await call(collections, { token: daniel, workspace: "cedar-house" })).length > 0, true);
  refused(await call(collections, { token: daniel, workspace: "northline-goods" }), 403, "forbidden");

  // Removing Daniel from his only workspace signs him out everywhere.
  data(await api("DELETE", `workspaces/cedar-house/members/${P.daniel.id}`, hannah));
  refused(await call(collections, { token: daniel, workspace: "cedar-house" }), 401, "unauthorized");
  refused(await api("GET", "me", daniel), 401, "unauthorized");
  assert.equal(data<{ user: unknown }>(await call(session, { token: daniel })).user, null);

  // Unticking a workspace for a team editor closes it without signing them out.
  data(await api("PATCH", `team/people/${P.tom.id}`, cameron, { workspaceKeys: ["northline-goods"] }));
  refused(await call(collections, { token: tom, workspace: "cedar-house" }), 403, "forbidden");
  data(await call(collections, { token: tom, workspace: "northline-goods" }));
  assert.deepEqual(data<WorkspaceView[]>(await call(workspaces, { token: tom })).map(({ key }) => key), ["northline-goods"]);
});

test("changing a workspace's address keeps its key, storage and sessions", async (t) => {
  await useAgency(t);
  const renamed = data<WorkspaceView>(await api("PATCH", "workspaces/cedar-house", hannah, { slug: "cedar" }));
  assert.deepEqual([renamed.key, renamed.slug], ["cedar-house", "cedar"]);
  data(await call(collections, { token: lena, workspace: "cedar-house" }));
  refused(await call(collections, { token: lena, workspace: "cedar" }), 404, "workspace_not_found");
  refused(await api("POST", "workspaces", cameron, { name: "Another Cedar", slug: "cedar-house" }), 409, "address_taken");
  refused(await api("POST", "workspaces", cameron, { name: "Another Cedar", slug: "cedar" }), 409, "address_taken");

  data(await api("DELETE", "workspaces/rivet-works", ama));
  refused(await api("POST", "workspaces", cameron, { name: "Rivet Works", slug: "rivet-works" }), 409, "address_taken");
  refused(await call(collections, { token: cameron, workspace: "rivet-works" }), 404, "workspace_not_found");
});

test("concurrent changes both land", async (t) => {
  await useAgency(t);
  await Promise.all([
    api("PATCH", "workspaces/cedar-house", cameron, { name: "Cedar One" }),
    api("PATCH", "workspaces/rivet-works", ama, { name: "Rivet Two" })
  ]).then((results) => results.forEach((result) => data(result)));
  const { doc } = await loadAgency({ fresh: true });
  assert.deepEqual(
    doc.workspaces.filter(({ key }) => key === "cedar-house" || key === "rivet-works").map(({ name }) => name),
    ["Cedar One", "Rivet Two"]
  );
});

test("sign-in uses the agency's people and passwords", async (t) => {
  await useAgency(t);
  const signedIn = data<Session>(await call(signIn, { method: "POST", body: { email: P.hannah.email, password: PASSWORD, scope: "cms" } }));
  assert.equal(signedIn.user.id, P.hannah.id);
  data<MeView>(await api("GET", "me", signedIn.token));
  refused(await call(signIn, { method: "POST", body: { email: P.hannah.email, password: "wrong-password", scope: "cms" } }), 401, "unauthorized");
  refused(await call(signIn, { method: "POST", body: { email: "nobody@studio.example", password: PASSWORD, scope: "cms" } }), 401, "unauthorized");
  const restored = data<{ user: { id: string } | null }>(await call(session, { token: signedIn.token }));
  assert.equal(restored.user?.id, P.hannah.id);
});

function tokenFromLink(link: string | undefined): string {
  assert.ok(link?.startsWith("https://cms.studio.example/invitations#"), link);
  return link?.slice(link.indexOf("#") + 1) ?? "";
}

test("invitations: links, accepting, resending and revoking", async (t) => {
  await useAgency(t);

  await t.test("a new person accepts once with a name and password and is signed in", async () => {
    const sent = data<{ delivery: string; link?: string }>(await api("POST", "workspaces/cedar-house/invitations", hannah, { email: "marta@cedarhouse.example", role: "editor" }));
    assert.equal(sent.delivery, "link");
    const token = tokenFromLink(sent.link);
    const preview = data<{ account: string; joining: string; email: string }>(await call(invitation, { method: "POST", body: { token, action: "preview" } }));
    assert.deepEqual([preview.account, preview.joining, preview.email], ["new", "Cedar House", "marta@cedarhouse.example"]);
    refused(await call(invitation, { method: "POST", body: { token, action: "accept", name: "Marta", password: "short" } }), 422);
    const accepted = data<Session>(await call(invitation, { method: "POST", body: { token, action: "accept", name: "Marta Ruiz", password: "marta-password" } }));
    assert.equal(accepted.user.email, "marta@cedarhouse.example");
    assert.deepEqual(data<WorkspaceView[]>(await api("GET", "workspaces", accepted.token)).map(({ key }) => key), ["cedar-house"]);
    refused(await call(invitation, { method: "POST", body: { token, action: "accept", name: "Again", password: "marta-password" } }), 404, "invitation_not_found");
  });

  await t.test("an existing account must enter its own password; the inviter can't take it over", async () => {
    const sent = data<{ link?: string }>(await api("POST", "workspaces/northline-goods/invitations", cameron, { email: P.lena.email, role: "editor" }));
    const token = tokenFromLink(sent.link);
    assert.equal(data<{ account: string }>(await call(invitation, { method: "POST", body: { token, action: "preview" } })).account, "existing");
    refused(await call(invitation, { method: "POST", body: { token, action: "accept", name: "Taken", password: "attacker-password" } }), 401, "invalid_password");
    const accepted = data<Session>(await call(invitation, { method: "POST", body: { token, action: "accept", password: PASSWORD } }));
    assert.equal(accepted.user.id, P.lena.id);
    assert.ok(data<WorkspaceView[]>(await api("GET", "workspaces", lena)).some(({ key }) => key === "northline-goods"));
  });

  await t.test("resending replaces the link, revoking ends it, and links are checked for tampering", async () => {
    const sent = data<{ invitationId: string; link?: string }>(await api("POST", "team/invitations", ama, { email: "jo@studio.example", role: "editor", workspaceKeys: ["rivet-works"] }));
    const first = tokenFromLink(sent.link);
    refused(await api("POST", `invitations/${sent.invitationId}/resend`, sofia), 404, "not_found");
    const second = tokenFromLink(data<{ link?: string }>(await api("POST", `invitations/${sent.invitationId}/resend`, cameron)).link);
    assert.notEqual(first, second);
    refused(await call(invitation, { method: "POST", body: { token: first, action: "preview" } }), 404, "invitation_not_found");
    refused(await call(invitation, { method: "POST", body: { token: `${second.slice(0, -2)}xx`, action: "preview" } }), 404, "invitation_not_found");
    assert.equal(tokenFromLink(data<{ link: string }>(await api("GET", `invitations/${sent.invitationId}/link`, cameron)).link), second);
    data(await api("DELETE", `invitations/${sent.invitationId}`, ama));
    refused(await call(invitation, { method: "POST", body: { token: second, action: "preview" } }), 404, "invitation_not_found");
  });
});

test("invitation emails go through Resend, and a failed send withdraws the invitation", async (t) => {
  await useAgency(t);
  setEnv(t, { EMAIL_PROVIDER: "resend", RESEND_API_KEY: "fixture-resend-key", EMAIL_FROM: "CMS <cms@studio.example>" });
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  let fail = false;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init?.body)) });
    return new Response(fail ? "{}" : JSON.stringify({ id: "email-1" }), { status: fail ? 500 : 200 });
  }) as typeof fetch;

  const delivered = data<{ invitationId: string; delivery: string; link?: string }>(await api("POST", "workspaces/cedar-house/invitations", hannah, { email: "ines@cedarhouse.example", role: "editor" }));
  assert.deepEqual(delivered, { invitationId: delivered.invitationId, delivery: "email" });
  assert.equal(sent[0].url, "https://api.resend.com/emails");
  assert.deepEqual(sent[0].body.to, ["ines@cedarhouse.example"]);
  assert.equal(sent[0].body.reply_to, "hello@studio.example");
  assert.match(String(sent[0].body.text), /https:\/\/cms\.studio\.example\/invitations#/);

  fail = true;
  refused(await api("POST", "workspaces/cedar-house/invitations", hannah, { email: "oskar@cedarhouse.example", role: "editor" }), 502, "email_failed");
  const { doc } = await loadAgency({ fresh: true });
  assert.equal(doc.invitations.some(({ email }) => email === "oskar@cedarhouse.example"), false);
});

test("invitations stop working when their sender can no longer invite", async (t) => {
  await useAgency(t);

  await t.test("a client admin's link dies when clients can no longer invite", async () => {
    const sent = data<{ invitationId: string; link?: string }>(await api("POST", "workspaces/cedar-house/invitations", hannah, { email: "kept@cedarhouse.example", role: "admin" }));
    const token = tokenFromLink(sent.link);
    data(await api("PATCH", "settings", cameron, { clientsCanInvite: false }));
    refused(await call(invitation, { method: "POST", body: { token, action: "preview" } }), 410, "invitation_withdrawn");
    refused(await call(invitation, { method: "POST", body: { token, action: "accept", name: "Kept", password: "kept-password" } }), 410, "invitation_withdrawn");
    // Someone who may still invite can stand behind it again by resending.
    const resent = tokenFromLink(data<{ link?: string }>(await api("POST", `invitations/${sent.invitationId}/resend`, cameron)).link);
    data(await call(invitation, { method: "POST", body: { token: resent, action: "preview" } }));
    data(await api("PATCH", "settings", cameron, { clientsCanInvite: true }));
  });

  await t.test("an admin's team invitation dies when they stop being an admin", async () => {
    const sent = data<{ link?: string }>(await api("POST", "team/invitations", ama, { email: "spare@studio.example", role: "admin" }));
    data(await api("PATCH", `team/people/${P.ama.id}`, cameron, { role: "editor" }));
    refused(await call(invitation, { method: "POST", body: { token: tokenFromLink(sent.link), action: "accept", name: "Spare", password: "spare-password" } }), 410, "invitation_withdrawn");
  });

  await t.test("clients can't invite agency addresses into their workspace", async () => {
    refused(await api("POST", "workspaces/cedar-house/invitations", hannah, { email: "boss@studio.example", role: "admin" }), 422, "domain_reserved");
    data(await api("POST", "workspaces/cedar-house/invitations", cameron, { email: "boss@studio.example", role: "editor" }));
  });
});

test("an invitation that couldn't be sent for any reason is withdrawn", async (t) => {
  await useAgency(t);
  setEnv(t, { EMAIL_PROVIDER: "resend", RESEND_API_KEY: undefined, EMAIL_FROM: undefined });
  refused(await api("POST", "workspaces/cedar-house/invitations", hannah, { email: "ines@cedarhouse.example", role: "editor" }), 503, "email_unconfigured");
  const { doc } = await loadAgency({ fresh: true });
  assert.equal(doc.invitations.some(({ email }) => email === "ines@cedarhouse.example"), false);
  setEnv(t, { EMAIL_PROVIDER: undefined });
  assert.equal(data<{ delivery: string }>(await api("POST", "workspaces/cedar-house/invitations", hannah, { email: "ines@cedarhouse.example", role: "editor" })).delivery, "link");
});

test("agency writes are all-or-nothing, bounded, and reads don't write", async (t) => {
  const doc = await fixtureAgency();
  for (let index = 0; index < 100; index += 1) {
    doc.invitations.push({ ...doc.invitations[0], id: `inv-bulk-${index}`, email: `bulk-${index}@studio.example`, nonce: `bulk-${index}` });
  }
  await useAgency(t, doc);

  // A refused part of a change leaves the rest unapplied.
  refused(await api("PATCH", `team/people/${P.sofia.id}`, cameron, { role: "admin", workspaceKeys: ["cedar-house"] }), 422);
  assert.equal(data<TeamView>(await api("GET", "team", cameron)).people.find(({ id }) => id === P.sofia.id)?.role, "editor");

  refused(await api("POST", "team/invitations", cameron, { email: "one-more@studio.example", role: "editor" }), 422, "too_many_invitations");

  refused(await api("PATCH", "workspaces/cedar-house", hannah, { logoUrl: "javascript:alert(1)" }), 422);
  refused(await api("PATCH", "workspaces/cedar-house", hannah, { logoUrl: `https://cdn.example/${"a".repeat(2100)}.png` }), 422);
  assert.equal(data<WorkspaceView>(await api("PATCH", "workspaces/cedar-house", hannah, { logoUrl: "https://cdn.example/cedar.png" })).logoUrl, "https://cdn.example/cedar.png");

  const before = (await loadAgency({ fresh: true })).version;
  data(await api("GET", "invitations/inv-priya/link", cameron));
  assert.equal((await loadAgency({ fresh: true })).version, before);
});

test("workspace logos: admins upload a checked file to the logo store", async (t) => {
  await useAgency(t);
  const stored: { path: string; contentType: string; size: number }[] = [];
  setLogoStoreForTests({
    async put(path, contentType, data) {
      stored.push({ path, contentType, size: data.length });
      return `https://agency.supabase.example/storage/v1/object/public/${LOGO_BUCKET}/${path}`;
    }
  });
  t.after(() => setLogoStoreForTests(undefined));

  refused(await api("POST", "workspaces/cedar-house/logo", daniel, { contentType: "image/png", data: png(256) }), 403, "forbidden");
  refused(await api("POST", "workspaces/cedar-house/logo", hannah, { contentType: "image/png", data: png(64) }), 422, "logo_rejected");
  refused(await api("POST", "workspaces/cedar-house/logo", hannah, { contentType: "image/png" }), 400);
  assert.equal(stored.length, 0, "nothing is stored before the checks pass");

  const view = data<WorkspaceView>(await api("POST", "workspaces/cedar-house/logo", hannah, { contentType: "image/png", data: png(256) }));
  assert.equal(stored.length, 1);
  assert.match(stored[0].path, /^cedar-house-[a-f0-9]{12}\.png$/);
  assert.equal(stored[0].contentType, "image/png");
  assert.equal(view.logoUrl, `https://agency.supabase.example/storage/v1/object/public/workspace-logos/${stored[0].path}`);
  assert.equal(data<WorkspaceView>(await api("PATCH", "workspaces/cedar-house", hannah, { logoUrl: null })).logoUrl, undefined);
});

test("workspace logos: the agency's public bucket, or local uploads in development", async (t) => {
  // Without Supabase, the agency and its logos stay on this machine.
  await useAgency(t);
  assert.ok(logoStore() instanceof FileLogoStore);

  const dir = await mkdtemp(join(tmpdir(), "three-acts-logos-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bytes = Buffer.from(png(256), "base64");
  assert.equal(await new FileLogoStore({ dir }).put("cedar-house-abc.png", "image/png", bytes), "/api/uploads/workspace-logos/cedar-house-abc.png");
  assert.deepEqual(await readFile(join(dir, "uploads", "workspace-logos", "cedar-house-abc.png")), bytes);

  const requests: { method: string; url: string; contentType: string | null }[] = [];
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    requests.push({ method: init?.method ?? "GET", url: String(input), contentType: headers.get("content-type") });
    return new Response(JSON.stringify({ Key: "workspace-logos/cedar-house-abc.png" }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const url = await new SupabaseLogoStore("https://agency.supabase.example", "service-role-key", { fetch: fakeFetch }).put("cedar-house-abc.png", "image/png", bytes);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].url, "https://agency.supabase.example/storage/v1/object/workspace-logos/cedar-house-abc.png");
  assert.equal(url, "https://agency.supabase.example/storage/v1/object/public/workspace-logos/cedar-house-abc.png");
});

/** A PNG header for a square image of `size` px, as base64. */
function png(size: number): string {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(bytes);
  bytes.writeUInt32BE(size, 16);
  bytes.writeUInt32BE(size, 20);
  return bytes.toString("base64");
}

test("invitation emails escape what the inviter typed", () => {
  const message = invitationMessage({
    to: "a@b.example",
    agencyName: "Studio <b>",
    inviterName: "Cameron <script>",
    joining: "Cedar & Co",
    url: "https://cms.studio.example/invitations#x.y",
    expiresAt: "2026-12-23T00:00:00.000Z"
  });
  assert.doesNotMatch(message.html, /<script>|<b>/);
  assert.match(message.html, /Cedar &amp; Co/);
});

test("agency routes are off without the agency store", async (t) => {
  setEnv(t, { AGENCY_STORE: undefined, AGENCY_SUPABASE_URL: undefined, AGENCY_SUPABASE_SERVICE_ROLE_KEY: undefined, AUTH_SECRET: SECRET });
  refused(await api("GET", "me", cameron), 404, "agency_unavailable");
});

test("the first start imports CMS_WORKSPACES and CMS_EDITORS once", async (t) => {
  setEnv(t, {
    CMS_WORKSPACES: JSON.stringify([
      { slug: "alpha", name: "Alpha", members: ["Ana.Lee@alpha.example", "cameron@studio.example"] },
      { slug: "beta", name: "Beta", members: ["ana.lee@alpha.example"], sites: [{ slug: "main", name: "Beta site" }, { slug: "shop", name: "Shop" }] }
    ]),
    CMS_EDITORS: "cameron@studio.example:owner-password,ana.lee@alpha.example:ana-password",
    CMS_OWNER_EMAIL: "cameron@studio.example",
    CMS_AGENCY_NAME: "Studio",
    VERCEL: undefined,
    VERCEL_ENV: undefined,
    NODE_ENV: "test"
  });
  const doc = await importAgencyFromEnvironment(new Date().toISOString());
  assert.equal(doc.settings.name, "Studio");
  const owner = doc.people.find(({ email }) => email === "cameron@studio.example");
  const ana = doc.people.find(({ email }) => email === "ana.lee@alpha.example");
  assert.ok(owner && ana);
  assert.equal(ana.name, "Ana Lee");
  assert.deepEqual(doc.team, [{ personId: owner.id, role: "owner", joinedAt: doc.team[0].joinedAt }]);
  assert.deepEqual(doc.workspaces.map(({ key, slug }) => [key, slug]), [["alpha", "alpha"], ["beta", "beta"]]);
  assert.deepEqual(doc.workspaces[0].members.map(({ personId, role }) => [personId, role]), [[ana.id, "editor"]]);
  assert.deepEqual(doc.workspaces[1].sites.map(({ slug }) => slug), ["main", "shop"]);
  assert.ok(ana.passwordHash && !ana.passwordHash.includes("ana-password"));

  // Through the store: the import happens once, then the stored document wins.
  setEnv(t, { AGENCY_STORE: "memory", AUTH_SECRET: SECRET, CMS_AUTH_MODE: "env" });
  const store = new MemoryAgencyStore();
  setAgencyStoreForTests(store);
  t.after(() => setAgencyStoreForTests(undefined));
  const signedIn = data<Session>(await call(signIn, { method: "POST", body: { email: "ana.lee@alpha.example", password: "ana-password", scope: "cms" } }));
  process.env.CMS_WORKSPACES = JSON.stringify([{ slug: "gamma", name: "Gamma", members: ["ana.lee@alpha.example"] }]);
  const { doc: stored } = await loadAgency({ fresh: true });
  assert.deepEqual(stored.workspaces.map(({ key }) => key), ["alpha", "beta"]);
  assert.deepEqual(data<WorkspaceView[]>(await api("GET", "workspaces", signedIn.token)).map(({ key }) => key), ["alpha", "beta"]);
});

test("without CMS_WORKSPACES the single site becomes the default workspace", async (t) => {
  setEnv(t, {
    CMS_WORKSPACES: undefined,
    CMS_EDITORS: "cameron@studio.example:owner-password,editor@studio.example:editor-password",
    CMS_OWNER_EMAIL: undefined,
    CMS_AGENCY_NAME: undefined,
    VERCEL: undefined,
    VERCEL_ENV: undefined,
    NODE_ENV: "test"
  });
  const doc = await importAgencyFromEnvironment(new Date().toISOString());
  assert.deepEqual(doc.workspaces.map(({ key, slug }) => [key, slug]), [["default", "default"]]);
  const owner = doc.people.find(({ id }) => id === doc.team[0].personId);
  assert.equal(owner?.email, "cameron@studio.example");
  assert.equal(doc.workspaces[0].members.length, 1);
});

test("a hosted import needs the owner's email and password", async (t) => {
  setEnv(t, { VERCEL: "1", CMS_OWNER_EMAIL: undefined, CMS_EDITORS: "editor@studio.example:pw", CMS_WORKSPACES: undefined, AUTH_SECRET: SECRET });
  await assert.rejects(importAgencyFromEnvironment(new Date().toISOString()), { code: "agency_unconfigured" });
  process.env.CMS_OWNER_EMAIL = "owner@studio.example";
  await assert.rejects(importAgencyFromEnvironment(new Date().toISOString()), { code: "agency_unconfigured" });
});

test("a shared Supabase store never guesses the owner", async (t) => {
  setEnv(t, { VERCEL: undefined, VERCEL_ENV: undefined, NODE_ENV: "test", CMS_OWNER_EMAIL: undefined, CMS_EDITORS: "client@client.example:pw", CMS_WORKSPACES: undefined });
  await assert.rejects(importAgencyFromEnvironment(new Date().toISOString(), { requireOwnerEmail: true }), { code: "agency_unconfigured" });
});
