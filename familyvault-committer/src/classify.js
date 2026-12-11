// Pure error classification. No imports, no bindings, no I/O.
//
// Two independent error domains are classified here:
//   - Git protocol errors from isomorphic-git (classifyGitError)
//   - Artifacts control-plane errors from the binding (classifyControlPlaneError)
//
// Both are deliberately conservative: an unrecognised error never resolves to
// the "safe-looking" category. Git errors default to CLONE_FAILED, never
// BRANCH_NOT_FOUND. Control-plane errors default to STATE_UNKNOWN, never
// REPO_NOT_FOUND.

export const GIT_FAILURES = Object.freeze({
  AUTH: "AUTH_FAILED",
  BRANCH: "BRANCH_NOT_FOUND",
  CLONE: "CLONE_FAILED",
});

// There is deliberately no NOT_FOUND category. The binding's not-found code is
// not verified, so a failed lookup is never classified as absence.
export const CONTROL_FAILURES = Object.freeze({
  AUTH: "AUTH_FAILED",
  FORBIDDEN: "FORBIDDEN",
  TIMEOUT: "TIMEOUT",
  TRANSPORT: "TRANSPORT_FAILED",
  SERVER: "SERVER_ERROR",
  UNKNOWN: "STATE_UNKNOWN",
});

/**
 * isomorphic-git's structured missing-ref codes.
 *
 * These are thrown by ref resolution when the requested ref is not present in
 * the advertised refs. They positively identify the ref as absent.
 *
 * A generic HTTP 404 is NOT in this set: it can mean a missing route, a
 * missing repository, a proxy error, or a ref that is missing. Only these
 * codes justify the BRANCH_NOT_FOUND conclusion.
 */
const MISSING_REF_CODES = new Set([
  "NotFoundError",
  "MissingRefError",
  "ResolveRefError",
]);

export function classifyGitError(err) {
  const code = err && err.code;
  const status = err && err.data && err.data.statusCode;

  if (typeof code === "string" && MISSING_REF_CODES.has(code)) {
    return GIT_FAILURES.BRANCH;
  }

  if (code === "UserCanceledError") return GIT_FAILURES.AUTH;

  if (typeof status === "number") {
    if (status === 401 || status === 403) return GIT_FAILURES.AUTH;
    return GIT_FAILURES.CLONE;
  }

  if (code === "HttpError") return GIT_FAILURES.CLONE;

  return GIT_FAILURES.CLONE;
}

/**
 * Artifacts control-plane errors.
 *
 * This classifier never returns an absence category. The binding's not-found
 * code is not verified, and a bare HTTP 404 can mean a missing route as
 * easily as a missing resource, so neither is treated as evidence that the
 * repository does not exist. Callers must not create anything on the basis of
 * a failed lookup.
 */
export function classifyControlPlaneError(err) {
  if (err === null || typeof err !== "object") return CONTROL_FAILURES.UNKNOWN;

  const code = typeof err.code === "string" ? err.code : null;
  const name = typeof err.name === "string" ? err.name : "";
  const status =
    typeof err.status === "number"
      ? err.status
      : typeof err.statusCode === "number"
        ? err.statusCode
        : null;

  if (code === "UNAUTHORIZED" || status === 401) return CONTROL_FAILURES.AUTH;
  if (code === "FORBIDDEN" || status === 403) return CONTROL_FAILURES.FORBIDDEN;
  if (name === "TimeoutError" || code === "ETIMEDOUT" || code === "TIMEOUT") {
    return CONTROL_FAILURES.TIMEOUT;
  }
  if (
    code === "ECONNRESET" ||
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "EAI_AGAIN"
  ) {
    return CONTROL_FAILURES.TRANSPORT;
  }
  if (typeof status === "number" && status >= 500) return CONTROL_FAILURES.SERVER;

  return CONTROL_FAILURES.UNKNOWN;
}

/**
 * Repository inspection outcome.
 *
 * "empty" requires two independent positive signals: the Git probe must have
 * identified main as absent, AND control-plane metadata must report
 * lastPushAt === null. Either alone is insufficient, and any other probe
 * outcome is "unavailable".
 */
export function decideRepoState({ probeOutcome, lastPushAt }) {
  if (probeOutcome === "CLONED") return "available";
  if (probeOutcome === GIT_FAILURES.BRANCH && lastPushAt === null) return "empty";
  return "unavailable";
}