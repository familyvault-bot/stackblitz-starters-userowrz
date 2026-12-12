import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import worker from "../deployed-source/FamilyVault_worker_0097f665.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const recovery = path.resolve(here, "..");
const sourcePath = path.join(recovery, "deployed-source", "FamilyVault_worker_0097f665.js");
const sourceBytes = fs.readFileSync(sourcePath);
const source = sourceBytes.toString("utf8");
const preservedHash = "375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6";
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

const syntheticPeople = [
  {
    id: "test-person-deceased",
    name: "Synthetic deceased",
    living: false,
    visibility: "approved_family",
    evidenceStatus: "family-provided",
    birth: "synthetic-only",
    health: "synthetic-placeholder",
    medical: "synthetic-placeholder",
  },
  {
    id: "test-person-living",
    name: "Synthetic living",
    living: true,
    visibility: "approved_family",
    evidenceStatus: "family-provided",
    birth: "synthetic-only",
    dob: "synthetic-only",
    places: "synthetic-only",
    life: "synthetic-only",
    health: "synthetic-placeholder",
    medical: "synthetic-placeholder",
  },
  {
    id: "test-person-restricted",
    name: "Synthetic restricted",
    living: true,
    privacy: "restricted",
    visibility: "private",
    evidenceStatus: "unresolved",
  },
  {
    id: "test-person-candidate",
    name: "Synthetic candidate",
    living: false,
    visibility: "private",
    evidenceStatus: "candidate/unverified",
  },
];

function mockEnvironment(role) {
  const user = {
    id: "test-user",
    email: "synthetic@example.invalid",
    displayName: "Synthetic account",
    role,
    status: "approved",
    csrfToken: "synthetic-csrf",
    sessionId: "synthetic-session",
  };
  const queries = [];
  return {
    queries,
    DB: {
      prepare(sql) {
        queries.push(sql);
        return {
          bind() {
            return { first: async () => user };
          },
          all: async () => {
            if (sql === "SELECT data FROM people") {
              return { results: syntheticPeople.map((person) => ({ data: JSON.stringify(person) })) };
            }
            if (sql === "SELECT parent_id,child_id FROM parent_links") {
              return { results: [] };
            }
            throw new Error(`Unexpected synthetic query: ${sql}`);
          },
          first: async () => {
            if (sql === "SELECT value FROM metadata WHERE key='tree_version'") return { value: "1" };
            throw new Error(`Unexpected synthetic query: ${sql}`);
          },
        };
      },
    },
  };
}

function extractSafePerson() {
  const start = source.indexOf("function safePerson(");
  assert.notEqual(start, -1);
  const end = source.indexOf("\r\n", start);
  assert.notEqual(end, -1);
  return vm.runInNewContext(`${source.slice(start, end)}; safePerson`);
}

test("preserved source hash and authenticated admin-only /api/tree contract remain intact", async () => {
  assert.equal(sha256(sourceBytes), preservedHash);
  assert.match(source, /const me=await session\(req,env\);if\(!me\)return json\(\{error:'Sign-in required'\},401\)/);
  assert.match(source, /u\.pathname==='\/api\/tree'&&req\.method==='GET'\)\{if\(me\.role!=='admin'\)return json\(\{error:'Admin required'\},403/);
  assert.match(source, /WHERE s\.id=\? AND s\.expires_at>\? AND u\.status='approved'/);

  const anonymousEnv = mockEnvironment("member");
  const anonymous = await worker.fetch(new Request("https://familyvault.invalid/api/tree"));
  assert.equal(anonymous.status, 401);
  assert.deepEqual(anonymousEnv.queries, []);

  for (const role of ["member", "contributor"]) {
    const env = mockEnvironment(role);
    const response = await worker.fetch(new Request("https://familyvault.invalid/api/tree", {
      headers: { cookie: "family_session=synthetic-session" },
    }), env);
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: "Admin required" });
    assert.equal(env.queries.filter((sql) => sql === "SELECT data FROM people").length, 0);
  }

  const adminEnv = mockEnvironment("admin");
  const adminResponse = await worker.fetch(new Request("https://familyvault.invalid/api/tree", {
    headers: { cookie: "family_session=synthetic-session" },
  }), adminEnv);
  assert.equal(adminResponse.status, 200);
  const tree = await adminResponse.json();
  assert.deepEqual(tree.people.map((person) => person.id), syntheticPeople.map((person) => person.id));
});

test("front end requests the tree after authentication without role-specific section gates", async () => {
  const response = await worker.fetch(new Request("https://familyvault.invalid/"));
  const page = await response.text();

  for (const [view, label] of [
    ["home", "Home"],
    ["tree", "Family tree"],
    ["people", "People"],
    ["research", "Research"],
  ]) {
    assert.match(page, new RegExp(`<button[^>]*data-view="${view}"[^>]*>${label}</button>`));
  }
  assert.match(page, /function showApp\(\)\{[^}]*#app'\)\.hidden=false/);
  assert.match(page, /async function load\(\)\{data=await api\('\/api\/tree',undefined,'GET'\);render\(\)\}/);
  assert.equal((page.match(/me=d\.user;csrf=d\.csrfToken;showApp\(\);await load\(\)/g) || []).length, 2);
  assert.match(page, /if\(!r\.ok\)throw Error\(d\.error\|\|'Request failed'\)/);
  assert.doesNotMatch(page, /me\.role\s*(?:===|!==)\s*['"]admin/);
});

test("safePerson redacts sensitive fields but does not filter restricted or candidate records", () => {
  const safePerson = extractSafePerson();
  const projected = syntheticPeople.map((person) => safePerson(person, "member"));

  for (const person of projected) {
    assert.equal("health" in person, false);
    assert.equal("medical" in person, false);
  }
  assert.equal(projected[0].birth, "synthetic-only");
  for (const field of ["birth", "dob", "places", "life"]) {
    assert.equal(field in projected[1], false);
  }
  assert.equal(projected[2].privacy, "restricted");
  assert.equal(projected[2].visibility, "private");
  assert.equal(projected[2].evidenceStatus, "unresolved");
  assert.equal(projected[3].visibility, "private");
  assert.equal(projected[3].evidenceStatus, "candidate/unverified");
  assert.match(source, /people:ps\.results\.map\(x=>safePerson\(JSON\.parse\(x\.data\),role\)\),parentLinks:ls\.results\.map\(x=>\[x\.parent_id,x\.child_id\]\)/);
});
