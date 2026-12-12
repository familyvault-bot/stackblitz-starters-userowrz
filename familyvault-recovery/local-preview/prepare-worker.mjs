import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const recovery = path.resolve(here, "..");
const sourcePath = path.join(
  recovery,
  "deployed-source",
  "FamilyVault_worker_0097f665.js",
);
const outputPath = path.join(here, "worker.js");
const sourceHash = "375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6";
const canonicalHash = "98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623";
const oldInsert = "INSERT INTO submissions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)";
const correctedInsert = "INSERT INTO submissions VALUES(?,?,?,?,?,?,?,?,?,?,?)";
const oldBind = "'pending',now(),null,null,null,null).run();";
const correctedBind = "'pending',now(),null,null,null).run();";
const oldExportNavigation = "location.href='/api/export'";
const correctedExportNavigation = "location.href='/api/admin/export'";

const source = fs.readFileSync(sourcePath);
const sourceDigest = crypto.createHash("sha256").update(source).digest("hex");
if (sourceDigest !== sourceHash) {
  throw new Error("Preserved recovery Worker checksum mismatch");
}

let worker = source.toString("utf8").replace(/\r\n/g, "\n");
const canonicalDigest = crypto.createHash("sha256").update(worker).digest("hex");
if (canonicalDigest !== canonicalHash) {
  throw new Error("Canonical LF Worker checksum mismatch");
}

const occurrences = worker.split(oldBind).length - 1;
if (occurrences !== 1) {
  throw new Error(`Expected exactly one original submissions bind, found ${occurrences}`);
}
const insertOccurrences = worker.split(oldInsert).length - 1;
if (insertOccurrences !== 1) {
  throw new Error(`Expected exactly one original submissions insert, found ${insertOccurrences}`);
}
const exportOccurrences = worker.split(oldExportNavigation).length - 1;
if (exportOccurrences !== 1) {
  throw new Error(`Expected exactly one historical export navigation, found ${exportOccurrences}`);
}

worker = worker
  .replace(oldInsert, correctedInsert)
  .replace(oldBind, correctedBind)
  .replace(oldExportNavigation, correctedExportNavigation);
fs.writeFileSync(outputPath, worker, { encoding: "utf8", flag: "w" });
console.log("Prepared local preview Worker with submissions and export routes corrected.");
