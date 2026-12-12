import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const recovery = path.resolve(here, "..");
const preservedPath = path.join(
  recovery,
  "deployed-source",
  "FamilyVault_worker_0097f665.js",
);
const previewPath = path.join(recovery, "local-preview", "worker.js");
const schemaEvidencePath = path.join(
  recovery,
  "schema",
  "submissions-columns.transfer-evidence.json",
);

const preserved = fs.readFileSync(preservedPath, "utf8");
const preview = fs.readFileSync(previewPath, "utf8");
const schema = JSON.parse(fs.readFileSync(schemaEvidencePath, "utf8"));

const insertSql = (source) =>
  source.match(/INSERT INTO submissions VALUES\(([^']+)\)'/)[1];

test("transfer schema evidence records the eleven submissions columns", () => {
  assert.equal(schema.table, "submissions");
  assert.equal(schema.columns.length, 11);
  assert.equal(schema.columnCount, 11);
  assert.match(schema.provenance, /not present in this workspace/);
});

test("preserved production source reproduces the reported twelve-value defect", () => {
  const placeholders = insertSql(preserved);
  assert.equal((placeholders.match(/\?/g) || []).length, 12);
  assert.ok(preserved.includes(
    ".bind(sid,me.id,String(b.type).slice(0,40),JSON.stringify(b.proposedPayload||{}),String(b.rationale||'').slice(0,4000),String(b.evidenceStatus||'family-provided').slice(0,40),'pending',now(),null,null,null,null).run();",
  ));
  assert.match(
    preserved,
    /'pending',now\(\),null,null,null,null\)\.run\(\);/,
  );
  assert.notEqual((placeholders.match(/\?/g) || []).length, schema.columnCount);
});

test("preview-only correction has eleven placeholders and eleven bound values", () => {
  const placeholders = insertSql(preview);
  assert.equal((placeholders.match(/\?/g) || []).length, schema.columns.length);
  assert.match(preview, /INSERT INTO submissions VALUES\(\?,\?,\?,\?,\?,\?,\?,\?,\?,\?,\?\)/);
  assert.doesNotMatch(preview, /INSERT INTO submissions VALUES\(\?,\?,\?,\?,\?,\?,\?,\?,\?,\?,\?,\?\)/);
  assert.match(
    preview,
    /'pending',now\(\),null,null,null\)\.run\(\);/,
  );
  assert.doesNotMatch(
    preview,
    /'pending',now\(\),null,null,null,null\)\.run\(\);/,
  );
});

test("local preview correction preserves submission-column order", () => {
  const source = preview.slice(
    preview.indexOf("if(u.pathname==='/api/submissions'"),
    preview.indexOf("if(u.pathname==='/api/admin/members'"),
  );
  const expectedBindOrder = [
    "sid",
    "me.id",
    "String(b.type).slice(0,40)",
    "JSON.stringify(b.proposedPayload||{})",
    "String(b.rationale||'').slice(0,4000)",
    "String(b.evidenceStatus||'family-provided').slice(0,40)",
    "'pending'",
    "now()",
    "null",
    "null",
    "null",
  ];
  assert.ok(source.includes(`.bind(${expectedBindOrder.join(",")})`));
});

test("preview Worker differs from canonical source only by authorized local corrections", () => {
  const expected = preserved
    .replace(/\r\n/g, "\n")
    .replace(
      "INSERT INTO submissions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      "INSERT INTO submissions VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    )
    .replace(
      "'pending',now(),null,null,null,null).run();",
      "'pending',now(),null,null,null).run();",
    )
    .replace(
      "location.href='/api/export'",
      "location.href='/api/admin/export'",
    );
  assert.equal(preview, expected);
});
