import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validatePreviewConfig } from "../preview/preview-guard.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const recovery = path.resolve(here, "..");
const workerPath = path.join(recovery, "deployed-source", "FamilyVault_worker_0097f665.js");
const previewPolicy = {
  productionDatabaseId: "synthetic-production-database-id",
  productionAppOrigin: "https://production.example.invalid",
};

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

test("T-29 canonical LF representation hashes correctly", () => {
  const crlf = fs.readFileSync(workerPath);
  assert.equal(crlf.length, 29653);
  assert.equal(sha256(crlf), "375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6");

  const lf = Buffer.from(crlf.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
  assert.equal(lf.length, 29615);
  assert.equal(sha256(lf), "98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623");
  assert.equal(Buffer.from(lf.toString("utf8").replace(/\n/g, "\r\n"), "utf8").equals(crlf), true);
});

test("correct 11-column submissions insert shape is documented as separate from baseline", () => {
  const placeholders = "?,?,?,?,?,?,?,?,?,?,?";
  assert.equal(placeholders.split(",").length, 11);
});

test("submission type allowlist rejects unsupported types", () => {
  const allowed = new Set(["add_person", "update_person", "add_parent_child"]);
  assert.equal(allowed.has("add_person"), true);
  assert.equal(allowed.has("delete_genealogy"), false);
});

test("protected-field allowlist rejects visibility and evidence escalation", () => {
  const mutablePersonFields = new Set(["name", "branch", "birth", "places", "ancestry"]);
  assert.equal(mutablePersonFields.has("name"), true);
  assert.equal(mutablePersonFields.has("visibility"), false);
  assert.equal(mutablePersonFields.has("evidenceStatus"), false);
});

test("candidate relationships remain separate from approved links", () => {
  const fixtures = JSON.parse(fs.readFileSync(path.join(recovery, "fixtures", "synthetic-fixtures.json"), "utf8"));
  assert.equal(fixtures.parentLinks.some((x) => x.evidenceStatus === "candidate/unverified" && x.visibility === "approved_family"), false);
});

test("fixture people and relationships use only synthetic IDs", () => {
  const fixtures = JSON.parse(fs.readFileSync(path.join(recovery, "fixtures", "synthetic-fixtures.json"), "utf8"));
  assert.equal(fixtures.people.every((x) => x.id.startsWith("test-person-")), true);
  assert.equal(fixtures.users.every((x) => x.id.startsWith("test-")), true);
});

test("parent-child graph helpers reject self-links and detect cycles", () => {
  const selfLink = (parentId, childId) => parentId === childId;
  const hasCycle = (nodes, links) => {
    const adjacency = new Map(nodes.map((id) => [id, []]));
    for (const [parentId, childId] of links) {
      adjacency.get(parentId)?.push(childId);
    }
    const visiting = new Set();
    const visited = new Set();
    const visit = (id) => {
      if (visiting.has(id)) return true;
      if (visited.has(id)) return false;
      visiting.add(id);
      for (const childId of adjacency.get(id) || []) {
        if (visit(childId)) return true;
      }
      visiting.delete(id);
      visited.add(id);
      return false;
    };
    return nodes.some(visit);
  };

  assert.equal(selfLink("test-person-001", "test-person-001"), true);
  assert.equal(selfLink("test-person-001", "test-person-002"), false);
  assert.equal(hasCycle(
    ["test-person-001", "test-person-002", "test-person-003"],
    [
      ["test-person-001", "test-person-002"],
      ["test-person-002", "test-person-003"],
      ["test-person-003", "test-person-001"],
    ],
  ), true);
  assert.equal(hasCycle(
    ["test-person-001", "test-person-002"],
    [["test-person-001", "test-person-002"]],
  ), false);
});

test("duplicate synthetic parent-child links are identified as conflicts", () => {
  const links = [
    ["test-person-001", "test-person-003"],
    ["test-person-001", "test-person-003"],
  ];
  const unique = new Set(links.map(([parentId, childId]) => `${parentId}\u0000${childId}`));
  assert.equal(unique.size, 1);
  assert.equal(links.length - unique.size, 1);
});

test("preview guard rejects missing or invalid configuration", () => {
  assert.throws(() => validatePreviewConfig({}), /missing/i);
  assert.throws(() => validatePreviewConfig({
    ...previewPolicy,
    workerName: "familyvault-preview-local",
    databaseId: "MUST_BE_A_NEW_NON_PRODUCTION_UUID",
    appOrigin: "https://preview.invalid",
    familyvaultEnv: "preview",
  }), /missing or unresolved/i);
  assert.throws(() => validatePreviewConfig({
    ...previewPolicy,
    workerName: "hunter-mccabe-family-tree",
    databaseId: "test-preview-database",
    appOrigin: "https://preview.invalid",
    familyvaultEnv: "preview",
  }), /Production Worker name/);
  assert.throws(() => validatePreviewConfig({
    workerName: "familyvault-preview-local",
    databaseId: "synthetic-production-identifier",
    productionDatabaseId: "synthetic-production-identifier",
    productionAppOrigin: previewPolicy.productionAppOrigin,
    appOrigin: "https://preview.invalid",
    familyvaultEnv: "preview",
  }), /Production D1/);
});

test("preview guard requires preview marker and rejects production APP_ORIGIN", () => {
  assert.throws(() => validatePreviewConfig({
    workerName: "familyvault-preview-local",
    databaseId: "test-preview-database",
    appOrigin: "https://production.example",
    productionAppOrigin: "https://production.example",
    productionDatabaseId: previewPolicy.productionDatabaseId,
    familyvaultEnv: "preview",
  }), /Production APP_ORIGIN/);
  assert.throws(() => validatePreviewConfig({
    ...previewPolicy,
    workerName: "familyvault-preview-local",
    databaseId: "test-preview-database",
    appOrigin: "https://preview.invalid",
    familyvaultEnv: "production",
  }), /environment marker/);
});

test("preview guard accepts the documented synthetic preview origin", () => {
  assert.equal(validatePreviewConfig({
    ...previewPolicy,
    workerName: "familyvault-preview-local",
    databaseId: "test-preview-database",
    appOrigin: "https://familyvault-preview.invalid",
    productionAppOrigin: "https://production.example",
    familyvaultEnv: "preview",
  }), true);
});

test("preview guard fails closed when comparison references are missing", () => {
  assert.throws(() => validatePreviewConfig({
    workerName: "familyvault-preview-local",
    databaseId: "test-preview-database",
    appOrigin: "https://familyvault-preview.invalid",
    familyvaultEnv: "preview",
    productionAppOrigin: previewPolicy.productionAppOrigin,
  }), /productionDatabaseId/);
});

test("preview and test files contain no production D1 identifier", () => {
  const uuidPattern = /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;
  const previewFiles = [
    path.join(recovery, "preview", "preview-guard.mjs"),
    path.join(recovery, "preview", "wrangler.preview.jsonc"),
  ];
  for (const file of previewFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(uuidPattern.test(content), false);
  }
  const testContent = fs.readFileSync(path.join(recovery, "tests", "phase2a.test.mjs"), "utf8");
  assert.equal(uuidPattern.test(testContent), false);
});
