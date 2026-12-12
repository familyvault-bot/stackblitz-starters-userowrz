import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import worker from "../deployed-source/FamilyVault_worker_0097f665.js";

const appOrigin = "https://familyvault-preview.invalid";
const syntheticPassword = "Synthetic-Password-12345";
const source = fs.readFileSync(new URL("../deployed-source/FamilyVault_worker_0097f665.js", import.meta.url), "utf8");
const registrationStart = source.indexOf("if(u.pathname==='/api/register'");
const loginStart = source.indexOf("if(u.pathname==='/api/login'", registrationStart);
const registrationRoute = source.slice(registrationStart, loginStart);

function mockEnvironment() {
  const users = [];
  const rateLimits = new Map();
  const sessions = new Map([
    ["synthetic-admin-session", {
      id: "synthetic-admin",
      email: "admin@example.invalid",
      displayName: "Synthetic administrator",
      role: "admin",
      status: "approved",
      csrfToken: "synthetic-admin-csrf",
      sessionId: "synthetic-admin-session",
    }],
  ]);
  const auditRows = [];

  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            first: async () => {
              if (sql === "SELECT * FROM rate_limits WHERE key=?") {
                return rateLimits.get(values[0]) || null;
              }
              if (sql === "SELECT * FROM users WHERE email=?") {
                return users.find((user) => user.email === values[0]) || null;
              }
              if (sql.startsWith("SELECT u.id,u.email,u.display_name displayName")) {
                return sessions.get(values[0]) || null;
              }
              throw new Error(`Unexpected synthetic query: ${sql}`);
            },
            run: async () => {
              if (sql === "INSERT OR REPLACE INTO rate_limits VALUES(?,?,1)") {
                rateLimits.set(values[0], { key: values[0], window_start: values[1], count: 1 });
                return { success: true };
              }
              if (sql === "UPDATE rate_limits SET count=count+1 WHERE key=?") {
                const row = rateLimits.get(values[0]);
                rateLimits.set(values[0], { ...row, count: row.count + 1 });
                return { success: true };
              }
              if (sql === "INSERT INTO users VALUES(?,?,?,?,?,?,?,?,?,?)") {
                const [id, email, displayName, salt, hash, iterations, role, status, createdAt] = values;
                users.push({
                  id,
                  email,
                  display_name: displayName,
                  password_salt: salt,
                  password_hash: hash,
                  password_iterations: iterations,
                  role,
                  status,
                  created_at: createdAt,
                });
                return { success: true };
              }
              if (sql === "UPDATE users SET status=? WHERE id=?") {
                const user = users.find((item) => item.id === values[1]);
                if (user) user.status = values[0];
                return { success: true };
              }
              if (sql.startsWith("DELETE FROM sessions WHERE user_id=?")) {
                return { success: true };
              }
              if (sql === "INSERT INTO sessions VALUES(?,?,?,?,?,?)") {
                const [id, userId, csrfToken, createdAt, lastSeenAt, expiresAt] = values;
                const user = users.find((item) => item.id === userId);
                sessions.set(id, {
                  id: userId,
                  email: user.email,
                  displayName: user.display_name,
                  role: user.role,
                  status: user.status,
                  csrfToken,
                  sessionId: id,
                  createdAt,
                  lastSeenAt,
                  expiresAt,
                });
                return { success: true };
              }
              if (sql === "INSERT INTO audit_log VALUES(?,?,?,?,?,?,?,?)") {
                auditRows.push(values);
                return { success: true };
              }
              throw new Error(`Unexpected synthetic write: ${sql}`);
            },
          };
        },
      };
    },
  };
  return { APP_ORIGIN: appOrigin, DB, users, rateLimits, sessions, auditRows };
}

function post(path, body, { origin = appOrigin, ip = "198.51.100.42", headers = {} } = {}) {
  const requestHeaders = {
    "content-type": "application/json",
    "cf-connecting-ip": ip,
    ...headers,
  };
  if (origin) requestHeaders.origin = origin;
  return new Request(`https://familyvault.invalid${path}`, {
    method: "POST",
    headers: requestHeaders,
    body: JSON.stringify(body),
  });
}

test("PAGE has no registration UI while the backend exposes POST /api/register", async () => {
  const response = await worker.fetch(new Request("https://familyvault.invalid/"));
  const page = await response.text();
  assert.doesNotMatch(page, /register|sign up|create account|request access|pending approval/i);
  assert.doesNotMatch(page, /OWNER_ADMIN_EMAIL/);
});

test("registration enforces its current origin, rate-limit, and input contract", async () => {
  assert.match(registrationRoute, /!originOK\(req,env\)\|\|!await limit\(env,'register:'\+ip,5,3600\)/);
  assert.match(source, /function originOK\(req,env\)\{const o=req\.headers\.get\('origin'\);return !o\|\|o===env\.APP_ORIGIN\}/);
  assert.match(registrationRoute, /iterations=100000/);
  assert.match(source, /hash:'SHA-256'/);
  assert.doesNotMatch(registrationRoute, /console\./);

  const wrongOriginEnv = mockEnvironment();
  const wrongOrigin = await worker.fetch(post("/api/register", {
    email: "synthetic@example.invalid",
    displayName: "Synthetic account",
    password: syntheticPassword,
  }, { origin: "https://untrusted.invalid" }), wrongOriginEnv);
  assert.equal(wrongOrigin.status, 429);
  assert.deepEqual(await wrongOrigin.json(), { error: "Request blocked" });
  assert.equal(wrongOriginEnv.rateLimits.size, 0);

  for (const body of [
    { email: "", displayName: "Synthetic account", password: syntheticPassword },
    { email: "synthetic@example.invalid", displayName: "", password: syntheticPassword },
    { email: "synthetic@example.invalid", displayName: "Synthetic account", password: "short" },
  ]) {
    const env = mockEnvironment();
    const response = await worker.fetch(post("/api/register", body), env);
    assert.equal(response.status, 400);
    assert.equal(env.users.length, 0);
    assert.equal(env.rateLimits.get("register:198.51.100.42").count, 1);
  }

  const nonAddressEnv = mockEnvironment();
  const nonAddress = await worker.fetch(post("/api/register", {
    email: "not-an-email",
    displayName: "Synthetic account",
    password: syntheticPassword,
  }), nonAddressEnv);
  assert.equal(nonAddress.status, 201);
  assert.equal(nonAddressEnv.users[0].email, "not-an-email");

  const limitedEnv = mockEnvironment();
  limitedEnv.rateLimits.set("register:198.51.100.42", {
    key: "register:198.51.100.42",
    window_start: Math.floor(Date.now() / 1000),
    count: 4,
  });
  const fifth = await worker.fetch(post("/api/register", {
    email: "synthetic@example.invalid",
    displayName: "Synthetic account",
    password: syntheticPassword,
  }), limitedEnv);
  assert.equal(fifth.status, 201);
  assert.equal(limitedEnv.rateLimits.get("register:198.51.100.42").count, 5);

  const sixth = await worker.fetch(post("/api/register", {
    email: "second@example.invalid",
    displayName: "Second synthetic account",
    password: syntheticPassword,
  }), limitedEnv);
  assert.equal(sixth.status, 429);
  assert.equal(limitedEnv.users.length, 1);

  const noOriginEnv = mockEnvironment();
  const noOrigin = await worker.fetch(post("/api/register", {
    email: "no-origin@example.invalid",
    displayName: "Synthetic account",
    password: syntheticPassword,
  }, { origin: null }), noOriginEnv);
  assert.equal(noOrigin.status, 201);
});

test("new registration remains pending until admin approval and never auto-authenticates", async () => {
  const env = mockEnvironment();
  const registration = await worker.fetch(post("/api/register", {
    email: "  Synthetic.User@Example.Invalid ",
    displayName: "S".repeat(110),
    password: syntheticPassword,
  }), env);

  assert.equal(registration.status, 201);
  assert.deepEqual(await registration.json(), { status: "pending" });
  assert.equal(registration.headers.get("set-cookie"), null);
  assert.equal(env.users.length, 1);
  const user = env.users[0];
  assert.equal(user.email, "synthetic.user@example.invalid");
  assert.equal(user.display_name.length, 100);
  assert.equal(user.role, "member");
  assert.equal(user.status, "pending");
  assert.equal(user.password_iterations, 100000);
  assert.notEqual(user.password_hash, syntheticPassword);
  assert.ok(user.password_salt);
  assert.equal("password" in user, false);
  assert.equal(env.sessions.size, 1);

  const pendingLogin = await worker.fetch(post("/api/login", {
    email: user.email,
    password: syntheticPassword,
  }), env);
  assert.equal(pendingLogin.status, 401);
  assert.deepEqual(await pendingLogin.json(), { error: "Invalid sign-in" });
  assert.equal(pendingLogin.headers.get("set-cookie"), null);

  const approval = await worker.fetch(post(`/api/admin/members/${user.id}/approve`, {}, {
    headers: {
      cookie: "family_session=synthetic-admin-session",
      "x-csrf-token": "synthetic-admin-csrf",
    },
  }), env);
  assert.equal(approval.status, 200);
  assert.equal(user.status, "approved");

  const approvedLogin = await worker.fetch(post("/api/login", {
    email: user.email,
    password: syntheticPassword,
  }), env);
  assert.equal(approvedLogin.status, 200);
  assert.equal(approvedLogin.headers.has("set-cookie"), true);
  assert.equal((await approvedLogin.json()).user.role, "member");
});
