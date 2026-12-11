import test from "node:test";
import assert from "node:assert/strict";

import {
  ALLOWED_PATHS,
  LIMITS,
  ValidationError,
  validateRef,
  validatePath,
  validateContent,
  validateMessage,
  validateFiles,
  validateCommitRequest,
  validateBootstrapRequest,
  decideBootstrap,
  BOOTSTRAP_DECISIONS,
  validateRemote,
  parseTokenSecret,
  validateFileRef,
  validateJsonContentType,
  parseContentLength,
} from "../src/validate.js";

const WORKER_PATH = "hunter-mccabe-family-tree/worker.js";

function expectCode(fn, code) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof ValidationError, `expected ValidationError, got ${err}`);
    assert.equal(err.code, code);
    return;
  }
  assert.fail(`expected ValidationError ${code}, nothing thrown`);
}

// --- refs -----------------------------------------------------------------

test("accepts a well-formed preview ref", () => {
  assert.equal(validateRef("preview/ui-polish"), "preview/ui-polish");
  assert.equal(validateRef("preview/a"), "preview/a");
});

test("rejects main, master and HEAD", () => {
  expectCode(() => validateRef("main"), "INVALID_REF");
  expectCode(() => validateRef("master"), "INVALID_REF");
  expectCode(() => validateRef("HEAD"), "INVALID_REF");
});

test("rejects refs that are not preview/*", () => {
  expectCode(() => validateRef("feature/x"), "INVALID_REF");
  expectCode(() => validateRef("preview/"), "INVALID_REF");
  expectCode(() => validateRef("Preview/x"), "INVALID_REF");
});

test("rejects ref injection and git refspec tricks", () => {
  expectCode(() => validateRef("preview/../main"), "INVALID_REF");
  expectCode(() => validateRef("preview/x:main"), "INVALID_REF");
  expectCode(() => validateRef("preview/x^"), "INVALID_REF");
  expectCode(() => validateRef("preview/x~1"), "INVALID_REF");
  expectCode(() => validateRef("preview/x@{0}"), "INVALID_REF");
  expectCode(() => validateRef("preview/x.lock"), "INVALID_REF");
  expectCode(() => validateRef("preview/x//y"), "INVALID_REF");
  expectCode(() => validateRef("preview/x\\y"), "INVALID_REF");
  expectCode(() => validateRef("-preview/x"), "INVALID_REF");
});

// --- paths ----------------------------------------------------------------

test("accepts every allow-listed path", () => {
  for (const p of ALLOWED_PATHS) assert.equal(validatePath(p), p);
});

test("rejects paths outside the allow-list", () => {
  expectCode(
    () => validatePath("hunter-mccabe-family-tree/src/index.js"),
    "PATH_NOT_ALLOWED",
  );
  expectCode(() => validatePath("README.md"), "PATH_NOT_ALLOWED");
  expectCode(
    () => validatePath("hunter-mccabe-family-tree/worker.js.bak"),
    "PATH_NOT_ALLOWED",
  );
});

test("rejects absolute paths", () => {
  expectCode(() => validatePath("/etc/passwd"), "PATH_INVALID");
  expectCode(() => validatePath("C:/windows/system32"), "PATH_INVALID");
});

test("rejects traversal", () => {
  expectCode(
    () => validatePath("../hunter-mccabe-family-tree/worker.js"),
    "PATH_INVALID",
  );
  expectCode(
    () => validatePath("hunter-mccabe-family-tree/../../etc/passwd"),
    "PATH_INVALID",
  );
  expectCode(
    () => validatePath("hunter-mccabe-family-tree/worker.js\0"),
    "PATH_INVALID",
  );
  expectCode(
    () => validatePath("hunter-mccabe-family-tree//worker.js"),
    "PATH_INVALID",
  );
  expectCode(
    () => validatePath("./hunter-mccabe-family-tree/worker.js"),
    "PATH_INVALID",
  );
});

// --- content --------------------------------------------------------------

test("accepts ordinary text", () => {
  assert.equal(validateContent(WORKER_PATH, "const a = 1;\n"), 13);
});

test("rejects NUL bytes", () => {
  expectCode(
    () => validateContent(WORKER_PATH, "abc\0def"),
    "BINARY_REJECTED",
  );
});

test("rejects high non-printable ratio", () => {
  expectCode(
    () => validateContent(WORKER_PATH, "\u0001\u0002\u0003\u0004\u0005abc"),
    "BINARY_REJECTED",
  );
});

test("allowed text extensions pass, while non-allow-listed binary paths are rejected", () => {
  assert.equal(validateContent(WORKER_PATH, "x"), 1);
  expectCode(
    () => validatePath("hunter-mccabe-family-tree/image.png"),
    "PATH_NOT_ALLOWED",
  );
});

test("every allow-listed path accepts ordinary text and returns its byte length", () => {
  for (const path of ALLOWED_PATHS) {
    assert.equal(validatePath(path), path);
    assert.equal(validateContent(path, "x"), 1);
  }
});

test("rejects oversized files", () => {
  const big = "a".repeat(LIMITS.maxFileBytes + 1);
  expectCode(() => validateContent(WORKER_PATH, big), "TOO_LARGE");
});

test("rejects non-string content", () => {
  expectCode(
    () => validateContent(WORKER_PATH, 12345),
    "BINARY_REJECTED",
  );
});

// --- UTF-16 surrogate handling -------------------------------------------

test("accepts a valid surrogate pair (supplementary character)", () => {
  assert.equal(validateContent(WORKER_PATH, "a\uD83D\uDE00b"), 6);
});

test("rejects an isolated high surrogate", () => {
  expectCode(
    () => validateContent(WORKER_PATH, "a\uD83Db"),
    "BINARY_REJECTED",
  );
});

test("rejects an isolated low surrogate", () => {
  expectCode(
    () => validateContent(WORKER_PATH, "a\uDE00b"),
    "BINARY_REJECTED",
  );
});

test("rejects a high surrogate followed by a normal character", () => {
  expectCode(
    () => validateContent(WORKER_PATH, "\uD83Da"),
    "BINARY_REJECTED",
  );
});

// --- messages -------------------------------------------------------------

test("accepts a normal message", () => {
  assert.equal(
    validateMessage("  Adjust zoom limits  "),
    "Adjust zoom limits",
  );
});

test("rejects empty, multiline and oversized messages", () => {
  expectCode(() => validateMessage(""), "MESSAGE_REQUIRED");
  expectCode(() => validateMessage("   "), "MESSAGE_REQUIRED");
  expectCode(() => validateMessage("a\nb"), "MESSAGE_REQUIRED");
  expectCode(
    () => validateMessage("a".repeat(LIMITS.maxMessageChars + 1)),
    "MESSAGE_REQUIRED",
  );
  expectCode(() => validateMessage(undefined), "MESSAGE_REQUIRED");
});

// --- files ----------------------------------------------------------------

test("rejects duplicate paths", () => {
  expectCode(
    () =>
      validateFiles([
        { path: WORKER_PATH, content: "a" },
        { path: WORKER_PATH, content: "b" },
      ]),
    "PATH_INVALID",
  );
});

test("rejects too many files", () => {
  const files = Array.from(
    { length: LIMITS.maxFiles + 1 },
    (_, i) => ({
      path: ALLOWED_PATHS[i % ALLOWED_PATHS.length],
      content: "x",
    }),
  );
  expectCode(() => validateFiles(files), "TOO_MANY_FILES");
});

// --- request bodies -------------------------------------------------------

test("commit request forces dryRun from the body only", () => {
    const parsed = validateCommitRequest({
      ref: "preview/x",
      message: "m",
      files: [{ path: WORKER_PATH, content: "a" }],
    });
    assert.equal(parsed.dryRun, false);
  });
  
  test("bootstrap requires all seven paths", () => {
    expectCode(
      () =>
        validateBootstrapRequest({
          confirm: "familyvault",
          message: "init",
          files: [{ path: WORKER_PATH, content: "a" }],
        }),
      "PATH_INVALID",
    );
  });
  
  test("bootstrap requires the confirm token", () => {
    expectCode(
      () =>
        validateBootstrapRequest({
          confirm: "nope",
          message: "init",
          files: ALLOWED_PATHS.map((p) => ({ path: p, content: "a" })),
        }),
      "PATH_INVALID",
    );
  });
  
  test("bootstrap accepts all seven paths", () => {
    const parsed = validateBootstrapRequest({
      confirm: "familyvault",
      message: "init",
      files: ALLOWED_PATHS.map((p) => ({ path: p, content: "a" })),
    });
    assert.equal(parsed.files.length, 7);
  });
  
  // --- bootstrap state machine ---------------------------------------------
  
  test("bootstrap refuses when main already clones", () => {
    assert.equal(
      decideBootstrap({ lastPushAt: null, probeOutcome: "CLONED" }),
      BOOTSTRAP_DECISIONS.ALREADY,
    );
  });
  
  test("bootstrap proceeds only when main is absent AND lastPushAt is null", () => {
    assert.equal(
      decideBootstrap({ lastPushAt: null, probeOutcome: "BRANCH_NOT_FOUND" }),
      BOOTSTRAP_DECISIONS.PROCEED,
    );
  });
  
  test("bootstrap aborts when main is absent but the repo has been pushed to", () => {
    assert.equal(
      decideBootstrap({
        lastPushAt: "2026-12-10T18:23:22Z",
        probeOutcome: "BRANCH_NOT_FOUND",
      }),
      BOOTSTRAP_DECISIONS.ABORT,
    );
  });
  
  test("bootstrap aborts when lastPushAt is unavailable", () => {
    assert.equal(
      decideBootstrap({
        lastPushAt: undefined,
        probeOutcome: "BRANCH_NOT_FOUND",
      }),
      BOOTSTRAP_DECISIONS.ABORT,
    );
  });
  
  test("bootstrap aborts on AUTH_FAILED", () => {
    assert.equal(
      decideBootstrap({ lastPushAt: null, probeOutcome: "AUTH_FAILED" }),
      BOOTSTRAP_DECISIONS.ABORT,
    );
  });
  
  test("bootstrap aborts on CLONE_FAILED", () => {
    assert.equal(
      decideBootstrap({ lastPushAt: null, probeOutcome: "CLONE_FAILED" }),
      BOOTSTRAP_DECISIONS.ABORT,
    );
  });
  
  test("bootstrap aborts when the probe never ran", () => {
    assert.equal(
      decideBootstrap({ lastPushAt: null, probeOutcome: "NOT_RUN" }),
      BOOTSTRAP_DECISIONS.ABORT,
    );
  });
  
  // --- remote validation ----------------------------------------------------
  
  const HOST = "acct123.artifacts.cloudflare.net";
  const VALID_REMOTE = `https://${HOST}/git/default/familyvault.git`;
  const OPTS = { hostname: HOST };
  
  test("accepts the expected remote", () => {
    assert.equal(validateRemote(VALID_REMOTE, OPTS), true);
  });
  
  test("rejects a missing configured hostname", () => {
    expectCode(() => validateRemote(VALID_REMOTE, {}), "REMOTE_INVALID");
    expectCode(
      () => validateRemote(VALID_REMOTE, { hostname: "" }),
      "REMOTE_INVALID",
    );
    expectCode(
      () => validateRemote(VALID_REMOTE, { hostname: null }),
      "REMOTE_INVALID",
    );
    expectCode(
      () => validateRemote(VALID_REMOTE, { hostname: undefined }),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects a malformed configured hostname", () => {
    expectCode(
      () => validateRemote(VALID_REMOTE, { hostname: `https://${HOST}` }),
      "REMOTE_INVALID",
    );
    expectCode(
      () => validateRemote(VALID_REMOTE, { hostname: `${HOST}/git` }),
      "REMOTE_INVALID",
    );
    expectCode(
      () => validateRemote(VALID_REMOTE, { hostname: `${HOST}:443` }),
      "REMOTE_INVALID",
    );
    expectCode(
      () => validateRemote(VALID_REMOTE, { hostname: ` ${HOST}` }),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects a remote whose hostname differs from the configured one", () => {
    expectCode(
      () =>
        validateRemote(
          "https://other.artifacts.cloudflare.net/git/default/familyvault.git",
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects http:", () => {
    expectCode(
      () =>
        validateRemote(
          `http://${HOST}/git/default/familyvault.git`,
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects a misleading suffix hostname", () => {
    expectCode(
      () =>
        validateRemote(
          `https://${HOST}.evil.example/git/default/familyvault.git`,
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects embedded username and password", () => {
    expectCode(
      () =>
        validateRemote(
          `https://user:pass@${HOST}/git/default/familyvault.git`,
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects the wrong repository", () => {
    expectCode(
      () =>
        validateRemote(
          `https://${HOST}/git/default/other.git`,
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects the wrong namespace", () => {
    expectCode(
      () =>
        validateRemote(
          `https://${HOST}/git/other/familyvault.git`,
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects a query string", () => {
    expectCode(
      () =>
        validateRemote(
          `https://${HOST}/git/default/familyvault.git?x=1`,
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });
  
  test("rejects a fragment", () => {
    expectCode(
      () =>
        validateRemote(
          `https://${HOST}/git/default/familyvault.git#x`,
          OPTS,
        ),
      "REMOTE_INVALID",
    );
  });

 // --- token parsing --------------------------------------------------------

const OPAQUE = "opaque-credential-value_123";

test("accepts an opaque credential without a suffix", () => {
  assert.equal(parseTokenSecret(OPAQUE), OPAQUE);
});

test("accepts an opaque credential with the supported expiry suffix", () => {
  assert.equal(
    parseTokenSecret(`${OPAQUE}?expires=1765000000`),
    OPAQUE,
  );
});

test("rejects leading whitespace", () => {
  expectCode(
    () => parseTokenSecret(` ${OPAQUE}`),
    "TOKEN_INVALID",
  );
});

test("rejects trailing whitespace", () => {
  expectCode(
    () => parseTokenSecret(`${OPAQUE} `),
    "TOKEN_INVALID",
  );
  expectCode(
    () => parseTokenSecret(`${OPAQUE}\n`),
    "TOKEN_INVALID",
  );
});

test("rejects embedded whitespace", () => {
  expectCode(
    () => parseTokenSecret("abc def"),
    "TOKEN_INVALID",
  );
  expectCode(
    () => parseTokenSecret("abc\tdef"),
    "TOKEN_INVALID",
  );
});

test("rejects an unknown query parameter", () => {
  expectCode(
    () => parseTokenSecret(`${OPAQUE}?other=1`),
    "TOKEN_INVALID",
  );
  expectCode(
    () => parseTokenSecret(`${OPAQUE}?expires=soon`),
    "TOKEN_INVALID",
  );
});

test("rejects multiple query separators", () => {
  expectCode(
    () => parseTokenSecret(`${OPAQUE}?expires=1?x=2`),
    "TOKEN_INVALID",
  );
  expectCode(
    () => parseTokenSecret(`${OPAQUE}?a=1&b=2`),
    "TOKEN_INVALID",
  );
});

test("rejects a fragment", () => {
  expectCode(
    () => parseTokenSecret(`${OPAQUE}#frag`),
    "TOKEN_INVALID",
  );
});

test("rejects non-string token values", () => {
  expectCode(() => parseTokenSecret(null), "TOKEN_INVALID");
  expectCode(() => parseTokenSecret(undefined), "TOKEN_INVALID");
  expectCode(
    () => parseTokenSecret({ plaintext: OPAQUE }),
    "TOKEN_INVALID",
  );
  expectCode(() => parseTokenSecret(12345), "TOKEN_INVALID");
});

test("rejects an empty credential", () => {
  expectCode(() => parseTokenSecret(""), "TOKEN_INVALID");
  expectCode(() => parseTokenSecret("   "), "TOKEN_INVALID");
});

test("rejects an over-length credential", () => {
  expectCode(
    () => parseTokenSecret("a".repeat(4097)),
    "TOKEN_INVALID",
  );
});

test("rejects a value that is only an expiry suffix", () => {
  expectCode(
    () => parseTokenSecret("?expires=1765000000"),
    "TOKEN_INVALID",
  );
});

// --- read-route refs ------------------------------------------------------

test("file ref accepts main and preview refs", () => {
  assert.equal(validateFileRef("main"), "main");
  assert.equal(
    validateFileRef("preview/ui-polish"),
    "preview/ui-polish",
  );
});

test("file ref rejects HEAD, master, hashes, tags and refspecs", () => {
  expectCode(() => validateFileRef("HEAD"), "INVALID_REF");
  expectCode(() => validateFileRef("master"), "INVALID_REF");
  expectCode(
    () =>
      validateFileRef(
        "3f9c1a2b7d4e5f60718293a4b5c6d7e8f9012345",
      ),
    "INVALID_REF",
  );
  expectCode(
    () => validateFileRef("refs/tags/v1.0.0"),
    "INVALID_REF",
  );
  expectCode(
    () => validateFileRef("refs/remotes/origin/main"),
    "INVALID_REF",
  );
  expectCode(
    () => validateFileRef("main:other"),
    "INVALID_REF",
  );
});

// --- content type ---------------------------------------------------------

test("accepts application/json with an optional charset", () => {
  assert.equal(
    validateJsonContentType("application/json"),
    true,
  );
  assert.equal(
    validateJsonContentType("application/json; charset=utf-8"),
    true,
  );
  assert.equal(
    validateJsonContentType("Application/JSON; Charset=UTF-8"),
    true,
  );
});

test("rejects other or missing content types", () => {
  assert.equal(validateJsonContentType("text/plain"), false);
  assert.equal(
    validateJsonContentType("application/json-patch+json"),
    false,
  );
  assert.equal(
    validateJsonContentType("application/json; boundary=x"),
    false,
  );
  assert.equal(
    validateJsonContentType("application/json; charset="),
    false,
  );
  assert.equal(validateJsonContentType(null), false);
  assert.equal(validateJsonContentType(undefined), false);
});

// --- content length -------------------------------------------------------

test("accepts a valid or absent Content-Length", () => {
  assert.deepEqual(
    parseContentLength(null),
    { ok: true, length: null },
  );
  assert.deepEqual(
    parseContentLength("0"),
    { ok: true, length: 0 },
  );
  assert.deepEqual(
    parseContentLength("1024"),
    { ok: true, length: 1024 },
  );
});

test("rejects malformed or negative Content-Length", () => {
  assert.equal(parseContentLength("abc").ok, false);
  assert.equal(parseContentLength("-1").ok, false);
  assert.equal(parseContentLength("1.5").ok, false);
  assert.equal(parseContentLength(" 12").ok, false);
  assert.equal(parseContentLength("").ok, false);
});

test("rejects an oversized Content-Length", () => {
  const result = parseContentLength(
    String(LIMITS.maxBodyBytes + 1),
  );
  assert.equal(result.ok, false);
  assert.equal(result.tooLarge, true);
}); 