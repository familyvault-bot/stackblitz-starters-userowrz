import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const recovery = path.resolve(here, "..");
const sourcePath = path.join(recovery, "deployed-source", "FamilyVault_worker_0097f665.js");
const derivativePath = path.join(recovery, "local-preview", "worker.js");
const generatorPath = path.join(recovery, "local-preview", "prepare-worker.mjs");
const preservedHash = "375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6";
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

test("local derivative changes only the authorized submissions and export regions", () => {
  const preservedBytes = fs.readFileSync(sourcePath);
  assert.equal(sha256(preservedBytes), preservedHash);

  const preserved = preservedBytes.toString("utf8").replace(/\r\n/g, "\n");
  assert.match(preserved, /location\.href='\/api\/export'/);
  assert.match(preserved, /if\(u\.pathname==='\/api\/admin\/export'/);

  const derivative = fs.readFileSync(derivativePath, "utf8");
  assert.match(derivative, /location\.href='\/api\/admin\/export'/);
  assert.doesNotMatch(derivative, /location\.href='\/api\/export'/);
  assert.match(derivative, /INSERT INTO submissions VALUES\(\?,\?,\?,\?,\?,\?,\?,\?,\?,\?,\?\)/);
  assert.match(derivative, /'pending',now\(\),null,null,null\)\.run\(\);/);

  const expected = preserved
    .replace("INSERT INTO submissions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", "INSERT INTO submissions VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .replace("'pending',now(),null,null,null,null).run();", "'pending',now(),null,null,null).run();")
    .replace("location.href='/api/export'", "location.href='/api/admin/export'");
  assert.equal(derivative, expected);
});

test("local derivative generation is deterministic", () => {
  execFileSync(process.execPath, [generatorPath], { cwd: recovery, stdio: "pipe" });
  const firstGeneration = fs.readFileSync(derivativePath);
  execFileSync(process.execPath, [generatorPath], { cwd: recovery, stdio: "pipe" });
  const secondGeneration = fs.readFileSync(derivativePath);
  assert.deepEqual(secondGeneration, firstGeneration);
});
