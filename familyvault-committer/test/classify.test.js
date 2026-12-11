import test from "node:test";
import assert from "node:assert/strict";

import {
  GIT_FAILURES,
  CONTROL_FAILURES,
  classifyGitError,
  classifyControlPlaneError,
  decideRepoState,
} from "../src/classify.js";

// --- control plane --------------------------------------------------------

test("control-plane authentication failure classifies as AUTH_FAILED", () => {
  assert.equal(
    classifyControlPlaneError({ status: 401 }),
    CONTROL_FAILURES.AUTH,
  );
  assert.equal(
    classifyControlPlaneError({ code: "UNAUTHORIZED" }),
    CONTROL_FAILURES.AUTH,
  );
});

test("control-plane authorisation failure classifies as FORBIDDEN", () => {
  assert.equal(
    classifyControlPlaneError({ status: 403 }),
    CONTROL_FAILURES.FORBIDDEN,
  );
  assert.equal(
    classifyControlPlaneError({ code: "FORBIDDEN" }),
    CONTROL_FAILURES.FORBIDDEN,
  );
});

test("control-plane timeout classifies as TIMEOUT", () => {
  assert.equal(
    classifyControlPlaneError({ name: "TimeoutError" }),
    CONTROL_FAILURES.TIMEOUT,
  );
  assert.equal(
    classifyControlPlaneError({ code: "ETIMEDOUT" }),
    CONTROL_FAILURES.TIMEOUT,
  );
});

test("control-plane transport failure classifies as TRANSPORT_FAILED", () => {
  assert.equal(
    classifyControlPlaneError({ code: "ECONNRESET" }),
    CONTROL_FAILURES.TRANSPORT,
  );
  assert.equal(
    classifyControlPlaneError({ code: "EAI_AGAIN" }),
    CONTROL_FAILURES.TRANSPORT,
  );
});

test("control-plane server error classifies as SERVER_ERROR", () => {
  assert.equal(
    classifyControlPlaneError({ status: 503 }),
    CONTROL_FAILURES.SERVER,
  );
});

test("unclassified control-plane error classifies as STATE_UNKNOWN", () => {
  assert.equal(
    classifyControlPlaneError({}),
    CONTROL_FAILURES.UNKNOWN,
  );
  assert.equal(
    classifyControlPlaneError(null),
    CONTROL_FAILURES.UNKNOWN,
  );
  assert.equal(
    classifyControlPlaneError(new Error("something odd")),
    CONTROL_FAILURES.UNKNOWN,
  );
  assert.equal(
    classifyControlPlaneError({ status: 404 }),
    CONTROL_FAILURES.UNKNOWN,
  );
  assert.equal(
    classifyControlPlaneError({ code: "NOT_FOUND" }),
    CONTROL_FAILURES.UNKNOWN,
  );
  assert.equal(
    classifyControlPlaneError({ code: "REPO_NOT_FOUND" }),
    CONTROL_FAILURES.UNKNOWN,
  );
  assert.equal(CONTROL_FAILURES.NOT_FOUND, undefined);
});

// --- git ------------------------------------------------------------------

test("a generic HTTP 404 classifies as CLONE_FAILED", () => {
  assert.equal(
    classifyGitError({
      code: "HttpError",
      data: { statusCode: 404 },
    }),
    GIT_FAILURES.CLONE,
  );
});

test("an explicit missing-ref error classifies as BRANCH_NOT_FOUND", () => {
  assert.equal(
    classifyGitError({ code: "NotFoundError" }),
    GIT_FAILURES.BRANCH,
  );
  assert.equal(
    classifyGitError({ code: "MissingRefError" }),
    GIT_FAILURES.BRANCH,
  );
  assert.equal(
    classifyGitError({ code: "ResolveRefError" }),
    GIT_FAILURES.BRANCH,
  );
});

test("git authentication failures classify as AUTH_FAILED", () => {
  assert.equal(
    classifyGitError({
      code: "HttpError",
      data: { statusCode: 401 },
    }),
    GIT_FAILURES.AUTH,
  );
  assert.equal(
    classifyGitError({
      code: "HttpError",
      data: { statusCode: 403 },
    }),
    GIT_FAILURES.AUTH,
  );
});

test("an unclassified git error classifies as CLONE_FAILED", () => {
  assert.equal(classifyGitError({}), GIT_FAILURES.CLONE);
  assert.equal(classifyGitError(null), GIT_FAILURES.CLONE);
});

// --- repo state -----------------------------------------------------------

test("repo state is empty only when main is absent AND lastPushAt is null", () => {
  assert.equal(
    decideRepoState({
      probeOutcome: GIT_FAILURES.BRANCH,
      lastPushAt: null,
    }),
    "empty",
  );
});

test("missing main with a non-null lastPushAt is unavailable", () => {
  assert.equal(
    decideRepoState({
      probeOutcome: GIT_FAILURES.BRANCH,
      lastPushAt: "2026-12-10T18:23:22Z",
    }),
    "unavailable",
  );
});

test("missing main with an unavailable lastPushAt is unavailable", () => {
  assert.equal(
    decideRepoState({
      probeOutcome: GIT_FAILURES.BRANCH,
      lastPushAt: undefined,
    }),
    "unavailable",
  );
});

test("a successful clone is available regardless of lastPushAt", () => {
  assert.equal(
    decideRepoState({
      probeOutcome: "CLONED",
      lastPushAt: null,
    }),
    "available",
  );
});

test("a clone failure is unavailable even when lastPushAt is null", () => {
  assert.equal(
    decideRepoState({
      probeOutcome: GIT_FAILURES.CLONE,
      lastPushAt: null,
    }),
    "unavailable",
  );
  assert.equal(
    decideRepoState({
      probeOutcome: GIT_FAILURES.AUTH,
      lastPushAt: null,
    }),
    "unavailable",
  );
});