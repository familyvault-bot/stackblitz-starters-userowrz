// Pure validation logic. No imports, no bindings, no I/O.
// Kept dependency-free so it can be unit-tested with `node --test`
// inside the Workers Builds image without pulling in isomorphic-git.

export const ALLOWED_PATHS = Object.freeze([
  "hunter-mccabe-family-tree/worker.js",
  "hunter-mccabe-family-tree/wrangler.jsonc",
  "hunter-mccabe-family-tree/package.json",
  "hunter-mccabe-family-tree/.gitignore",
  "hunter-mccabe-family-tree/README.md",
  "hunter-mccabe-family-tree/migrations/0001_existing_schema.sql",
  "hunter-mccabe-family-tree/.github/copilot-instructions.md",
]);

export const LIMITS = Object.freeze({
  maxFileBytes: 262144,
  maxFiles: 20,
  maxBodyBytes: 1048576,
  maxMessageChars: 200,
  maxRefLength: 47,
});

const REF_RE = /^preview\/[a-z0-9][a-z0-9-]{0,38}$/;
const ALLOWED_EXT = new Set([
  ".js", ".mjs", ".cjs", ".json", ".jsonc", ".md",
  ".sql", ".txt", ".yml", ".yaml",
]);
const ALLOWED_DOTFILES = new Set([".gitignore"]);

const encoder = new TextEncoder();

export class ValidationError extends Error {
  constructor(code, detail) {
    super(code);
    this.code = code;
    this.detail = detail ?? null;
  }
}

/** Branch refs. `main` is never valid here — bootstrap handles it separately. */
export function validateRef(ref) {
  if (typeof ref !== "string" || ref.length === 0) {
    throw new ValidationError("INVALID_REF", "ref is required");
  }
  if (ref.length > LIMITS.maxRefLength) {
    throw new ValidationError("INVALID_REF", "ref too long");
  }
  if (ref === "main" || ref === "master" || ref === "HEAD") {
    throw new ValidationError("INVALID_REF", "main is not writable after bootstrap");
  }
  if (ref.startsWith("-") || ref.includes("..") || ref.includes("\\") ||
      ref.includes("\0") || ref.includes("//") || ref.endsWith("/") ||
      ref.endsWith(".lock") || ref.includes("~") || ref.includes("^") ||
      ref.includes(":") || ref.includes("?") || ref.includes("*") ||
      ref.includes("[") || ref.includes("@{")) {
    throw new ValidationError("INVALID_REF", "ref contains forbidden characters");
  }
  if (!REF_RE.test(ref)) {
    throw new ValidationError("INVALID_REF", "ref must match preview/<slug>");
  }
  return ref;
}

/** Exact allow-list match, plus structural rejection of traversal. */
export function validatePath(path) {
  if (typeof path !== "string" || path.length === 0) {
    throw new ValidationError("PATH_INVALID", "path is required");
  }
  if (path.length > 512) {
    throw new ValidationError("PATH_INVALID", "path too long");
  }
  if (path.startsWith("/") || /^[A-Za-z]:/.test(path)) {
    throw new ValidationError("PATH_INVALID", "absolute paths are not allowed");
  }
  if (path.includes("..") || path.includes("\\") || path.includes("\0") ||
      path.includes("//") || path.startsWith("./") || path.endsWith("/")) {
    throw new ValidationError("PATH_INVALID", "path traversal is not allowed");
  }
  if (!ALLOWED_PATHS.includes(path)) {
    throw new ValidationError("PATH_NOT_ALLOWED", path);
  }
  return path;
}

function extensionOf(path) {
  const base = path.slice(path.lastIndexOf("/") + 1);
  if (ALLOWED_DOTFILES.has(base)) return base;
  const dot = base.lastIndexOf(".");
  return dot === -1 ? "" : base.slice(dot).toLowerCase();
}

/**
 * Rejects unpaired UTF-16 surrogates in the JavaScript string itself.
 *
 * This must run before TextEncoder: the encoder silently replaces an unpaired
 * surrogate with U+FFFD, so the resulting bytes are valid UTF-8 and a fatal
 * decode would succeed. Valid surrogate pairs (supplementary characters) are
 * accepted and skipped as a unit.
 */
function assertNoLoneSurrogates(path, content) {
  for (let i = 0; i < content.length; i++) {
    const unit = content.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = content.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        throw new ValidationError(
          "BINARY_REJECTED",
          `${path} contains an unpaired high surrogate`,
        );
      }
      i++;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      throw new ValidationError(
        "BINARY_REJECTED",
        `${path} contains an unpaired low surrogate`,
      );
    }
  }
}

/** Text-only enforcement: UTF-8, no NUL, low non-printable ratio, known extension. */
export function validateContent(path, content) {
  if (typeof content !== "string") {
    throw new ValidationError("BINARY_REJECTED", "content must be a string");
  }

  const ext = extensionOf(path);
  if (!ALLOWED_EXT.has(ext) && !ALLOWED_DOTFILES.has(ext)) {
    throw new ValidationError(
      "BINARY_REJECTED",
      `extension not allowed: ${ext || "(none)"}`,
    );
  }

  // Must precede encoding: see assertNoLoneSurrogates.
  assertNoLoneSurrogates(path, content);

  const bytes = encoder.encode(content);
  if (bytes.byteLength > LIMITS.maxFileBytes) {
    throw new ValidationError(
      "TOO_LARGE",
      `${path} exceeds ${LIMITS.maxFileBytes} bytes`,
    );
  }

  let nonPrintable = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x00) {
      throw new ValidationError(
        "BINARY_REJECTED",
        `${path} contains a NUL byte`,
      );
    }
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) {
      nonPrintable++;
    }
  }

  if (bytes.length > 0 && nonPrintable / bytes.length > 0.05) {
    throw new ValidationError("BINARY_REJECTED", `${path} looks binary`);
  }

  // Round-trip check: rejects byte sequences that are not valid UTF-8.
  // Lone surrogates are rejected earlier, before encoding. The encoder would
  // otherwise substitute U+FFFD and this check would pass.
  const decoded = new TextDecoder("utf-8", { fatal: true });
  try {
    decoded.decode(bytes);
  } catch {
    throw new ValidationError(
      "BINARY_REJECTED",
      `${path} is not valid UTF-8`,
    );
  }

  return bytes.byteLength;
}

export function validateMessage(message) {
  if (typeof message !== "string") {
    throw new ValidationError("MESSAGE_REQUIRED", "message is required");
  }

  const trimmed = message.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("MESSAGE_REQUIRED", "message is required");
  }

  if (trimmed.length > LIMITS.maxMessageChars) {
    throw new ValidationError("MESSAGE_REQUIRED", "message too long");
  }

  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(trimmed)) {
    throw new ValidationError(
      "MESSAGE_REQUIRED",
      "message contains control characters",
    );
  }

  if (trimmed.includes("\n") || trimmed.includes("\r")) {
    throw new ValidationError(
      "MESSAGE_REQUIRED",
      "message must be a single line",
    );
  }

  return trimmed;
}

/** Validates and normalises a files[] array. Returns {files, totalBytes}. */
export function validateFiles(files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new ValidationError("PATH_INVALID", "files[] is required");
  }

  if (files.length > LIMITS.maxFiles) {
    throw new ValidationError(
      "TOO_MANY_FILES",
      `max ${LIMITS.maxFiles} files per request`,
    );
  }

  const seen = new Set();
  const out = [];
  let totalBytes = 0;

  for (const entry of files) {
    if (entry === null || typeof entry !== "object") {
      throw new ValidationError(
        "PATH_INVALID",
        "each file must be an object",
      );
    }

    const path = validatePath(entry.path);

    if (seen.has(path)) {
      throw new ValidationError(
        "PATH_INVALID",
        `duplicate path: ${path}`,
      );
    }

    seen.add(path);

    const bytes = validateContent(path, entry.content);
    totalBytes += bytes;
    out.push({ path, content: entry.content, bytes });
  }

  if (totalBytes > LIMITS.maxBodyBytes) {
    throw new ValidationError(
      "TOO_LARGE",
      "combined file size exceeds limit",
    );
  }

  return { files: out, totalBytes };
}

/** Full /commit and /validate body. */
export function validateCommitRequest(body) {
  if (body === null || typeof body !== "object") {
    throw new ValidationError(
      "PATH_INVALID",
      "body must be a JSON object",
    );
  }

  const ref = validateRef(body.ref);
  const message = validateMessage(body.message);
  const { files, totalBytes } = validateFiles(body.files);
  const dryRun = body.dryRun === true;

  return { ref, message, files, totalBytes, dryRun };
}

// ---------------------------------------------------------------------------
// Bootstrap state machine
//
// Bootstrap may proceed ONLY when one of two states has been positively
// established. Every ambiguous, unclassified or transport-level outcome
// aborts. A non-forced push is NOT treated as a safety net for an unknown
// repository state.
// ---------------------------------------------------------------------------

export const BOOTSTRAP_DECISIONS = Object.freeze({
  PROCEED: "PROCEED",
  ALREADY: "ALREADY_BOOTSTRAPPED",
  ABORT: "ABORT",
});

/**
 * There is no "created by this request" state. The Artifacts binding does not
 * document a reliable not-found discriminator, so the Worker never creates a
 * repository and never concludes absence from a failed lookup. The repository
 * must exist already, created deliberately out of band.
 *
 * @param {object} signals
 * @param {string|null|undefined} signals.lastPushAt Repo metadata; null = never pushed.
 * @param {string} signals.probeOutcome CLONED | BRANCH_NOT_FOUND | AUTH_FAILED |
 *                                      CLONE_FAILED | NOT_RUN
 */
export function decideBootstrap({ lastPushAt, probeOutcome }) {
  // main clones successfully => the repository already has commits.
  if (probeOutcome === "CLONED") {
    return BOOTSTRAP_DECISIONS.ALREADY;
  }

  // Anything other than a positively identified missing ref aborts.
  if (probeOutcome !== "BRANCH_NOT_FOUND") {
    return BOOTSTRAP_DECISIONS.ABORT;
  }

  // Control-plane confirmation that the repo has never been pushed to.
  // Absent or non-null both mean "cannot positively establish zero commits".
  if (lastPushAt === null) {
    return BOOTSTRAP_DECISIONS.PROCEED;
  }

  return BOOTSTRAP_DECISIONS.ABORT;
}

/** Full /bootstrap body. Only the seven allow-listed paths are accepted. */
export function validateBootstrapRequest(body) {
  if (body === null || typeof body !== "object") {
    throw new ValidationError(
      "PATH_INVALID",
      "body must be a JSON object",
    );
  }

  if (body.confirm !== "familyvault") {
    throw new ValidationError(
      "PATH_INVALID",
      'confirm must equal "familyvault"',
    );
  }

  const message = validateMessage(body.message);
  const { files, totalBytes } = validateFiles(body.files);

  const missing = ALLOWED_PATHS.filter(
    (path) => !files.some((file) => file.path === path),
  );

  if (missing.length > 0) {
    throw new ValidationError(
      "PATH_INVALID",
      `bootstrap must include all seven paths; missing: ${missing.join(", ")}`,
    );
  }

  return { message, files, totalBytes };
}

// ---------------------------------------------------------------------------
// Remote validation
//
// Called before every clone and every push. The rejected value is never
// included in the error detail, so it cannot reach a client response or a log.
// ---------------------------------------------------------------------------

// A bare hostname: at least two labels, no scheme, no port, no path, no
// whitespace. Rejects "https://host", "host:443", "host/path", " host".
const HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

const HOSTNAME_MAX_LENGTH = 253;

/**
 * The expected hostname is supplied by the ARTIFACTS_HOST Worker variable and
 * must match exactly. There is no wildcard fallback: a single-label
 * *.artifacts.cloudflare.net rule would accept any tenant's host.
 *
 * @param {string} remote
 * @param {object} options
 * @param {string} options.hostname Exact expected hostname. Required.
 * @param {string} [options.namespace] Expected namespace segment.
 * @param {string} [options.repo] Expected repository name without .git.
 */
export function validateRemote(remote, options = {}) {
  const {
    namespace = "default",
    repo = "familyvault",
    hostname,
  } = options;

  const reject = () => {
    throw new ValidationError("REMOTE_INVALID", null);
  };

  // Configured hostname must be present and well formed.
  if (typeof hostname !== "string" || hostname.length === 0) reject();
  if (hostname.length > HOSTNAME_MAX_LENGTH) reject();
  if (!HOSTNAME_RE.test(hostname)) reject();

  if (typeof remote !== "string" || remote.length === 0) reject();

  let url;
  try {
    url = new URL(remote);
  } catch {
    reject();
  }

  if (url.protocol !== "https:") reject();
  if (url.port !== "") reject();
  if (url.username !== "" || url.password !== "") reject();
  if (url.search !== "") reject();
  if (url.hash !== "") reject();

  // Exact match against the configured host. No suffix rule, no wildcard.
  if (url.hostname.toLowerCase() !== hostname.toLowerCase()) reject();

  if (url.pathname !== `/git/${namespace}/${repo}.git`) reject();

  return true;
}

// ---------------------------------------------------------------------------
// Token parsing
//
// The binding's token format is NOT guaranteed by documentation, so no prefix
// is assumed and no character set beyond "safe for a Basic-auth password" is
// enforced. The plaintext is treated as opaque.
//
// Parsing fails closed: malformed values throw TOKEN_INVALID rather than
// producing a credential candidate.
// ---------------------------------------------------------------------------

const TOKEN_MAX_LENGTH = 4096;
const TOKEN_EXPIRY_SUFFIX_RE = /\?expires=\d+$/;
const TOKEN_UNSAFE_RE = /[\s\u0000-\u001f\u007f]/;

export function parseTokenSecret(plaintext) {
  const reject = () => {
    throw new ValidationError("TOKEN_INVALID", null);
  };

  if (typeof plaintext !== "string") reject();
  if (plaintext.length === 0 || plaintext.length > TOKEN_MAX_LENGTH) reject();

  // Credentials are never trimmed. Surrounding whitespace is malformed.
  if (plaintext !== plaintext.trim()) reject();
  if (TOKEN_UNSAFE_RE.test(plaintext)) reject();

  // Strip only the terminal expiry suffix.
  const secret = plaintext.replace(TOKEN_EXPIRY_SUFFIX_RE, "");
  if (secret.length === 0) reject();

  // Any surviving query separator or fragment marker is malformed.
  if (secret.includes("?") || secret.includes("#")) reject();
  if (TOKEN_UNSAFE_RE.test(secret)) reject();

  return secret;
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

/**
 * Accepts application/json with an optional charset parameter, and nothing
 * else. Returns false for a missing or non-string value.
 */
 export function validateJsonContentType(value) {
  if (typeof value !== "string") return false;

  const segments = value.split(";").map((part) => part.trim());
  if (segments.length === 0) return false;
  if (segments[0].toLowerCase() !== "application/json") return false;

  for (const param of segments.slice(1)) {
    if (param === "") continue;

    const eq = param.indexOf("=");
    if (eq === -1) return false;

    const key = param.slice(0, eq).trim().toLowerCase();
    const val = param.slice(eq + 1).trim();

    if (key !== "charset") return false;
    if (val.length === 0) return false;
  }

  return true;
}

/**
 * Strict Content-Length parsing.
 * Returns { ok: true, length } when absent or valid, { ok: false } when
 * malformed, and { ok: false, tooLarge: true } when over the body limit.
 */
export function parseContentLength(value) {
  if (value === null || value === undefined) {
    return { ok: true, length: null };
  }

  if (typeof value !== "string" || value.length === 0) {
    return { ok: false };
  }

  if (!/^\d+$/.test(value)) {
    return { ok: false };
  }

  const length = Number(value);

  if (!Number.isFinite(length) || length < 0) {
    return { ok: false };
  }

  if (length > LIMITS.maxBodyBytes) {
    return { ok: false, tooLarge: true };
  }

  return { ok: true, length };
}

/**
 * Read routes accept the literal `main` or a validated preview ref.
 * HEAD, master, tags, commit hashes, remote refs and arbitrary refspecs are
 * all rejected by validateRef().
 */
export function validateFileRef(ref) {
  if (ref === "main") return "main";
  return validateRef(ref);
}