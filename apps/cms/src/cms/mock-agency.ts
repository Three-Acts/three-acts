import type { AuthUser, Session } from "@three-acts/auth";
import {
  acceptInvitation,
  agencySettingsView,
  applyCommand,
  canSignIn,
  changeMemberRole,
  changeTeamRole,
  createSite,
  createWorkspace,
  deleteWorkspace,
  directoryView,
  findPersonByEmail,
  invitationPreviewView,
  inviteMember,
  inviteTeammate,
  isAgencyError,
  markNotificationsRead,
  meView,
  membersView,
  notificationsView,
  readInvitation,
  removeMember,
  removeSite,
  removeTeammate,
  resendInvitation,
  revokeInvitation,
  setWorkspaceAccess,
  teamView,
  transferOwnership,
  updateSettings,
  updateWorkspace,
  workspaceDetailView,
  type AgencyDocument,
  type Command,
  type Invitation,
  type InvitationSent
} from "@three-acts/agency";
import { sampleAgency } from "@three-acts/agency/sample";
import { ApiRequestError } from "@three-acts/utils";
import type { AgencyClient } from "./agency-client";

/** Long enough to see loading states, short enough not to slow anyone down. */
const LATENCY_MS = 250;
const FAR_FUTURE = "2999-01-01T00:00:00.000Z";

const STORAGE_KEY = "three-acts:mock-agency";

/**
 * The dashboard and the editor are separate page loads, so the mock keeps
 * its agency in this tab's session storage. A new tab starts from the
 * sample again.
 */
function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

function loadStored(): AgencyDocument {
  try {
    const stored = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? "null") as AgencyDocument | null;
    if (stored?.schema === 1 && Array.isArray(stored.people) && Array.isArray(stored.workspaces)) return stored;
  } catch {
    // Unreadable: start again from the sample.
  }
  return sampleAgency();
}

let doc: AgencyDocument = loadStored();

function commit(next: AgencyDocument): void {
  doc = next;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the change still lasts until the next reload.
  }
}

/** The sample agency as it stands in this tab, for the mock sign-in. */
export function mockAgencyDocument(): AgencyDocument {
  return doc;
}

/** Restores the sample agency (tests, or to start over). */
export function resetMockAgency(next: AgencyDocument = sampleAgency()): void {
  commit(next);
}

function toRequestError(error: unknown): unknown {
  if (!isAgencyError(error)) return error;
  return new ApiRequestError("api", error.code, error.message, error.status, error.field ? { field: error.field } : undefined);
}

async function settle<T>(work: () => T, latency = LATENCY_MS): Promise<T> {
  if (latency) await new Promise((resolve) => setTimeout(resolve, latency));
  try {
    return work();
  } catch (error) {
    throw toRequestError(error);
  }
}

function randomId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

/** A mock session for a sample person. The mock auth client and invitation acceptance share it. */
export function mockSession(personId: string): Session {
  const person = doc.people.find(({ id }) => id === personId);
  if (!person) throw new ApiRequestError("api", "unauthorized", "Sign in again to continue.", 401);
  const user: AuthUser = { id: person.id, email: person.email, name: person.name, scope: "cms" };
  return { token: `mock-cms-session:${person.id}`, user, expiresAt: FAR_FUTURE };
}

/**
 * Signs in as a sample person by email, with any password. Mirrors the
 * agency sign-in: the person must exist and still have access somewhere.
 */
export function mockSignIn(email: string): Session {
  const person = findPersonByEmail(doc, email);
  if (!person || !canSignIn(doc, person.id)) {
    throw new ApiRequestError("api", "unauthorized", "No account for this email. Sign in as a sample person, like cameron@studio.example.", 401);
  }
  return mockSession(person.id);
}

function mockLink(invitation: Pick<Invitation, "id" | "nonce">): string {
  return `${window.location.origin}/invitations#${invitation.id}.${invitation.nonce}`;
}

function invitationFromToken(token: string): Invitation {
  const separator = token.lastIndexOf(".");
  const invitation = doc.invitations.find(({ id }) => id === token.slice(0, separator));
  if (!invitation || invitation.nonce !== token.slice(separator + 1)) {
    throw new ApiRequestError("api", "invitation_not_found", "This invitation was revoked, replaced by a newer email, or already used.", 404);
  }
  if (Date.parse(invitation.expiresAt) <= Date.now()) {
    throw new ApiRequestError("api", "invitation_expired", "This invitation has expired. Ask for a new one.", 410);
  }
  return invitation;
}

/**
 * The agency client for `VITE_CMS_BACKEND=mock`: runs the shared commands
 * against the sample agency in memory as the signed-in sample person.
 * Invitations are never emailed; every one returns a link to copy.
 */
export function createMockAgencyClient(currentPersonId: () => string | null): AgencyClient {
  const actor = () => {
    const id = currentPersonId();
    if (!id) throw new ApiRequestError("api", "unauthorized", "Sign in required.", 401);
    return id;
  };
  const run = <TInput, TResult>(command: Command<TInput, TResult>, input: TInput, actorId = actor()) => {
    const applied = applyCommand(doc, command, {
      actorId,
      now: new Date().toISOString(),
      newId: randomId,
      newNonce: () => crypto.randomUUID().replaceAll("-", ""),
      allowLocalHttp: true
    }, input);
    commit(applied.doc);
    return applied.result;
  };
  const sent = (invitation: Invitation): InvitationSent => ({ invitationId: invitation.id, delivery: "link", link: mockLink(invitation) });
  const now = () => new Date().toISOString();

  return {
    me: () => settle(() => meView(doc, actor())),
    settings: () => settle(() => agencySettingsView(doc, actor())),
    updateSettings: (patch) => settle(() => {
      run(updateSettings, patch);
      return agencySettingsView(doc, actor());
    }),
    transferOwnership: (personId) => settle(() => {
      run(transferOwnership, { personId });
      return agencySettingsView(doc, actor());
    }),
    team: () => settle(() => teamView(doc, actor(), now())),
    inviteTeammate: (input) => settle(() => sent(run(inviteTeammate, input))),
    updateTeammate: (personId, patch) => settle(() => {
      if (patch.role !== undefined) run(changeTeamRole, { personId, role: patch.role });
      if (patch.workspaceKeys !== undefined) run(setWorkspaceAccess, { personId, workspaceKeys: patch.workspaceKeys });
      return teamView(doc, actor(), now());
    }),
    removeTeammate: (personId) => settle(() => {
      run(removeTeammate, { personId });
      return teamView(doc, actor(), now());
    }),
    resendInvitation: (invitationId) => settle(() => sent(run(resendInvitation, { invitationId }))),
    invitationLink: (invitationId) => settle(() => mockLink(run(readInvitation, { invitationId }))),
    revokeInvitation: (invitationId) => settle(() => {
      run(revokeInvitation, { invitationId });
    }),
    workspaces: () => settle(() => directoryView(doc, actor())),
    workspace: (key) => settle(() => workspaceDetailView(doc, actor(), key)),
    createWorkspace: (input) => settle(() => workspaceDetailView(doc, actor(), run(createWorkspace, input).key)),
    updateWorkspace: (key, patch) => settle(() => {
      run(updateWorkspace, { key, ...patch });
      return workspaceDetailView(doc, actor(), key);
    }),
    deleteWorkspace: (key) => settle(() => {
      run(deleteWorkspace, { key });
    }),
    createSite: (key, input) => settle(() => {
      run(createSite, { key, ...input });
      return workspaceDetailView(doc, actor(), key);
    }),
    removeSite: (key, siteSlug) => settle(() => {
      run(removeSite, { key, siteSlug });
      return workspaceDetailView(doc, actor(), key);
    }),
    members: (key) => settle(() => membersView(doc, actor(), key, now())),
    inviteMember: (key, input) => settle(() => sent(run(inviteMember, { key, ...input }))),
    changeMemberRole: (key, personId, role) => settle(() => {
      run(changeMemberRole, { key, personId, role });
      return visibleMembers(key);
    }),
    removeMember: (key, personId) => settle(() => {
      run(removeMember, { key, personId });
      return visibleMembers(key);
    }),
    notifications: () => settle(() => notificationsView(doc, actor())),
    markNotificationsRead: () => settle(() => {
      run(markNotificationsRead, undefined);
    }),
    previewInvitation: (token) => settle(() => invitationPreviewView(doc, invitationFromToken(token))),
    acceptInvitation: (token, input) => settle(() => {
      const invitation = invitationFromToken(token);
      if (input.password.length < 8) {
        throw new ApiRequestError("api", "invalid", "Use at least 8 characters.", 422, { field: "password" });
      }
      // The mock keeps no real passwords: an existing sample person's password is whatever they type.
      const existing = findPersonByEmail(doc, invitation.email);
      const person = run(acceptInvitation, existing?.passwordHash
        ? { invitationId: invitation.id, passwordVerified: true }
        : { invitationId: invitation.id, name: input.name, passwordHash: "mock-password" }, "invitation");
      return mockSession(person.id);
    })
  };

  /** After leaving a workspace yourself there's nothing left to show. */
  function visibleMembers(key: string) {
    try {
      return membersView(doc, actor(), key, now());
    } catch (error) {
      if (isAgencyError(error) && error.status === 404) return null;
      throw error;
    }
  }
}
