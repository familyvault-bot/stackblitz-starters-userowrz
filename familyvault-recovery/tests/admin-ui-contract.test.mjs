import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import worker from "../deployed-source/FamilyVault_worker_0097f665.js";

const source = fs.readFileSync(new URL("../deployed-source/FamilyVault_worker_0097f665.js", import.meta.url), "utf8");
const derivative = fs.readFileSync(new URL("../local-preview/worker.js", import.meta.url), "utf8");
const lines = source.split(/\r?\n/);

function routeLine(marker) {
  const line = lines.find((candidate) => candidate.includes(marker));
  assert.ok(line, `Expected preserved route marker: ${marker}`);
  return line;
}

test("Admin PAGE exposes only the genealogy export control", async () => {
  const response = await worker.fetch(new Request("https://familyvault.invalid/"));
  const page = await response.text();
  const start = page.indexOf('<section id="admin"');
  const end = page.indexOf("</section></section></main>", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const adminView = page.slice(start, end);

  assert.match(adminView, /Administration/);
  assert.match(adminView, /Member approvals, submissions and audit history remain protected Admin functions/);
  assert.match(adminView, /Living-person records stay inside authenticated Admin access/);
  assert.match(adminView, /Medical working notes are not displayed in this interface/);
  assert.match(page, /data-view="admin"/);
  assert.equal((adminView.match(/<button\b/g) || []).length, 1);
  assert.match(adminView, /<button[^>]+id="export"[^>]*>Download genealogy export<\/button>/);
  assert.doesNotMatch(adminView, /<input\b|<select\b|<form\b|\/api\/admin\/members|\/api\/admin\/submissions|\/api\/health\//);

  assert.ok(source.includes("$('#export').onclick=()=>location.href='/api/export'"));
  assert.ok(derivative.includes("$('#export').onclick=()=>location.href='/api/admin/export'"));
});

test("all admin-only route families and their access/CSRF gates are source-confirmed", () => {
  const adminGateLines = lines.filter((line) => line.includes("me.role!=='admin'"));
  assert.equal(adminGateLines.length, 8);

  for (const route of [
    "/api/tree",
    "/api/health/summary",
    "/api/health/private",
    "/api/admin/members",
    "/api/admin/submissions",
    "/api/admin/export",
  ]) {
    assert.ok(source.includes(`u.pathname==='${route}'`), `Missing route ${route}`);
  }
  const memberActions = routeLine("approve|reject|suspend");
  const submissionActions = routeLine("submissions\\/[^/]+\\/(approve|reject)");
  assert.match(memberActions, /req\.method==='POST'.*me\.role!=='admin'\|\|!await mutateOK\(req,me,env\)/);
  assert.match(submissionActions, /req\.method==='POST'.*me\.role!=='admin'\|\|!await mutateOK\(req,me,env\)/);
  assert.match(source, /function mutateOK\(req,me,env\)\{return originOK\(req,env\)&&me&&req\.headers\.get\('x-csrf-token'\)===me\.csrfToken\}/);
  assert.match(source, /function originOK\(req,env\)\{const o=req\.headers\.get\('origin'\);return !o\|\|o===env\.APP_ORIGIN\}/);

  for (const line of adminGateLines.filter((candidate) => candidate.includes("req.method==='GET'"))) {
    assert.doesNotMatch(line, /mutateOK/);
  }
});

test("admin route data sensitivity, mutations, audit coverage, and disabled owner setup are captured", () => {
  const tree = routeLine("u.pathname==='/api/tree'");
  const summary = routeLine("u.pathname==='/api/health/summary'");
  const privateHealth = routeLine("u.pathname==='/api/health/private'");
  const members = routeLine("u.pathname==='/api/admin/members'");
  const memberActions = routeLine("approve|reject|suspend");
  const submissions = routeLine("u.pathname==='/api/admin/submissions'");
  const submissionActions = routeLine("await applySubmission(env,s,me)");
  const exportRoute = routeLine("u.pathname==='/api/admin/export'");
  const ownerSetup = routeLine("u.pathname==='/api/owner/setup'");

  assert.match(tree, /return json\(await tree\(env,me\.role\)/);
  assert.match(source, /delete x\.health;delete x\.medical/);
  assert.match(summary, /GROUP BY branch,generation,condition_category,evidence_status/);
  assert.match(privateHealth, /await audit\(env,me\.id,'read_sensitive','health_history','all'\).*SELECT \* FROM health_history/);
  assert.match(members, /SELECT id,email,display_name displayName,role,status,created_at createdAt FROM users/);
  assert.match(memberActions, /UPDATE users SET status=\? WHERE id=\?/);
  assert.match(memberActions, /await audit\(env,me\.id,action,'user',id\)/);
  assert.match(submissions, /SELECT \* FROM submissions ORDER BY created_at DESC/);
  assert.match(submissionActions, /await applySubmission\(env,s,me\)/);
  assert.match(submissionActions, /if\(action==='reject'\)await audit\(env,me\.id,'reject','submission',id\)/);
  assert.match(source, /await audit\(env,me\.id,'approve','submission',s\.id,before,after\)/);
  assert.match(exportRoute, /await audit\(env,me\.id,'export','database','full'\).*SELECT \* FROM people/);
  assert.match(exportRoute, /SELECT \* FROM parent_links.*SELECT \* FROM submissions.*SELECT \* FROM audit_log/);

  for (const line of [tree, summary, members, submissions]) {
    assert.doesNotMatch(line, /await audit/);
  }
  assert.ok(privateHealth.indexOf("await audit") < privateHealth.indexOf("SELECT * FROM health_history"));
  assert.ok(exportRoute.indexOf("await audit") < exportRoute.indexOf("Promise.all"));
  assert.match(ownerSetup, /return json\(\{error:'Not found'\},404\)/);
  assert.doesNotMatch(ownerSetup, /me\.role|mutateOK|env\.DB/);
});
