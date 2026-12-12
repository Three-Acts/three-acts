import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDeployment, deploymentChecks, expiredCheck, type DeploymentCheck } from "../src/cms/deployment-checks.ts";
import { publishTargets } from "../src/cms/publish-targets.ts";
import { createRestCmsBackend } from "../src/cms/rest-backend.ts";

const destinations = { staging: "https://preview.vercel.app", production: "https://shop.example" };
const revision = "b".repeat(64);
const triggeredAt = "2026-12-12T03:20:00.000Z";
const scope = "rest:cedar/shop";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); }
  };
}

for (const lost of [true, false]) test(lost ? "losing the trigger response resumes by server timestamp" : "three interrupted polls resume by ID", async () => {
  const storage = memoryStorage();
  const checks = deploymentChecks(scope, storage);
  const lookups: URLSearchParams[] = [];
  let hooks = 0;
  let offline = true;
  const backend = createRestCmsBackend({
    async apiFetch<T>(path: string): Promise<T> {
      if (path === "/cms/publishing") return { destinations, prepareDeployment: true } as T;
      if (path === "/deploy?target=production") return { revision, triggeredAt } as T;
      if (path === "/deploy") {
        hooks++;
        if (lost) throw new Error("Connection reset");
        return { triggered: true, revision, triggeredAt, baselineDeploymentId: "dpl_old" } as T;
      }
      const url = new URL(path, "https://api.example");
      assert.equal(url.pathname, "/deploy-status");
      lookups.push(url.searchParams);
      if (!offline) return { id: "dpl_release", state: "READY" } as T;
      if (lookups.length > 1) throw new Error("Disconnected");
      return { id: "dpl_release", state: "BUILDING" } as T;
    }
  });
  const outcome = await publishTargets({ backend, checks, targets: ["production"], destinations, wait: async () => {}, onProgress() {} });
  assert(!outcome.ok);
  assert.equal(outcome.retry, null);
  assert.equal(lookups.length, lost ? 0 : 4);
  offline = false;
  const restored = deploymentChecks(scope, storage);
  const check = restored.read("production", destinations.production);
  assert(check);
  assert.equal(deploymentChecks("rest:cedar/main", storage).read("production", destinations.production), undefined);
  assert.equal(restored.read("staging", destinations.production), undefined);
  assert.equal(restored.read("production", "https://different.example"), undefined);
  assert.equal(await checkDeployment(backend.publishing!, check, restored), "ready");
  assert.deepEqual(Object.fromEntries(lookups.at(-1)!), { target: "production", revision, ...(lost ? { since: triggeredAt } : { id: "dpl_release" }) });
  assert.equal(hooks, 1);
  assert.equal(restored.read("production", destinations.production), undefined);
});

test("overlap and delayed status cannot clear a newer check, even across tabs", async () => {
  const storage = memoryStorage();
  const first = deploymentChecks(scope, storage);
  const second = deploymentChecks(scope, storage);
  const check: DeploymentCheck = { token: "first", target: "production", destination: destinations.production, revision, triggeredAt, savedAt: Date.now() };
  first.save(check);
  let overlap = true;
  const backend = createRestCmsBackend({
    async apiFetch<T>(): Promise<T> {
      if (overlap) return { state: "unknown" } as T;
      second.save({ ...check, token: "second" });
      return { state: "READY", id: "dpl_first" } as T;
    }
  });
  assert.equal(await checkDeployment(backend.publishing!, check, first), "unconfirmed");
  assert.deepEqual(first.read("production", destinations.production), check);
  overlap = false;
  assert.equal(await checkDeployment(backend.publishing!, check, first), "superseded");
  assert.equal(second.read("production", destinations.production)?.token, "second");
});

test("storage corruption, expiry and blocked storage leave explicit options", () => {
  const storage = memoryStorage();
  const check: DeploymentCheck = { token: "first", target: "production", destination: destinations.production, revision, triggeredAt, savedAt: Date.now() - 86_400_001 };
  assert(expiredCheck(check));
  for (const value of ["{", JSON.stringify({ ...check, triggeredAt: null }), JSON.stringify({ ...check, id: 5 })]) {
    assert.equal(deploymentChecks(scope, { ...storage, getItem: () => value }).read("production", destinations.production), undefined);
  }
  const blocked = deploymentChecks(scope, { ...storage, setItem: () => { throw Error("Storage full"); } });
  blocked.save(check);
  assert.deepEqual(blocked.read("production", destinations.production), check);
  assert(blocked.update(check, true));
  assert.equal(blocked.read("production", destinations.production), undefined);
});
