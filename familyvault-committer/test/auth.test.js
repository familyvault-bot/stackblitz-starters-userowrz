import test from "node:test";
import assert from "node:assert/strict";

import {
  validateAccessTeamDomain,
  validateAccessAud,
  verifyAccessJwt,
} from "../src/auth.js";

const AUD = "aud-tag-123";
const NOW_MS = 1_800_000_000_000;
const NOW_S = Math.floor(NOW_MS / 1000);

function b64url(bytes) {
  const arr = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < arr.length; i++) {
    s += String.fromCharCode(arr[i]);
  }
  return btoa(s)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function b64urlJson(value) {
  return b64url(
    new TextEncoder().encode(JSON.stringify(value)),
  );
}

async function makeKey(kid) {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );

  const jwk = await crypto.subtle.exportKey(
    "jwk",
    pair.publicKey,
  );

  return {
    privateKey: pair.privateKey,
    jwk: {
      kty: jwk.kty,
      n: jwk.n,
      e: jwk.e,
      kid,
      alg: "RS256",
      use: "sig",
    },
  };
}

async function sign(privateKey, header, body) {
  const h = b64urlJson(header);
  const p = b64urlJson(body);

  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(`${h}.${p}`),
  );

  return `${h}.${p}.${b64url(sig)}`;
}

function jwksFetch(keys, opts = {}) {
  const body =
    opts.body !== undefined
      ? opts.body
      : JSON.stringify({ keys });

  return async () =>
    new Response(body, {
      status: opts.status ?? 200,
    });
}

function claimsFor(domain, over = {}) {
  return {
    iss: `https://${domain}`,
    aud: AUD,
    exp: NOW_S + 300,
    iat: NOW_S - 10,
    sub: "service-token",
    ...over,
  };
}

function verify(token, domain, fetchImpl) {
  return verifyAccessJwt({
    token,
    teamDomain: domain,
    expectedAud: AUD,
    fetchImpl,
    now: NOW_MS,
  });
}

// --- team domain ----------------------------------------------------------

test("malformed team domain is rejected", () => {
  assert.equal(
    validateAccessTeamDomain(
      "https://t1.cloudflareaccess.com",
    ),
    null,
  );
  assert.equal(
    validateAccessTeamDomain(
      "t1.cloudflareaccess.com:443",
    ),
    null,
  );
  assert.equal(
    validateAccessTeamDomain(
      "t1.cloudflareaccess.com/path",
    ),
    null,
  );
  assert.equal(
    validateAccessTeamDomain(
      "user@t1.cloudflareaccess.com",
    ),
    null,
  );
  assert.equal(
    validateAccessTeamDomain(
      " t1.cloudflareaccess.com",
    ),
    null,
  );
  assert.equal(validateAccessTeamDomain(""), null);
  assert.equal(validateAccessTeamDomain(null), null);
});

test("wrong team-domain suffix is rejected", () => {
  assert.equal(
    validateAccessTeamDomain("t1.example.com"),
    null,
  );
  assert.equal(
    validateAccessTeamDomain("cloudflareaccess.com"),
    null,
  );
  assert.equal(
    validateAccessTeamDomain(
      "t1.cloudflareaccess.com.evil.example",
    ),
    null,
  );
  assert.equal(
    validateAccessTeamDomain(
      "t1.cloudflareaccess.com",
    ),
    "t1.cloudflareaccess.com",
  );
});

// --- kid selection --------------------------------------------------------

test("exact matching kid verifies", async () => {
  const domain = "t1.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, true);
  assert.equal(result.subject, "service-token");
});

test("missing kid is rejected", async () => {
  const domain = "t2.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256" },
    claimsFor(domain),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "MISSING_KID");
});

test("unknown kid is rejected", async () => {
  const domain = "t3.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-zzz" },
    claimsFor(domain),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "UNKNOWN_KID");
});

test("no fallback to the first key", async () => {
  const domain = "t4.cloudflareaccess.com";
  const first = await makeKey("kid-a");
  const other = await makeKey("kid-b");

  const token = await sign(
    other.privateKey,
    { alg: "RS256", kid: "kid-b" },
    claimsFor(domain),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([first.jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "UNKNOWN_KID");
});

test("malformed JWK is rejected", async () => {
  const domain = "t5.cloudflareaccess.com";
  const { privateKey } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain),
  );

  const badKeys = [
    {
      kid: "kid-a",
      kty: "EC",
      n: "",
      e: "",
    },
  ];

  const result = await verify(
    token,
    domain,
    jwksFetch(badKeys),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "BAD_JWK");
});

// --- time claims ----------------------------------------------------------

test("expired token is rejected", async () => {
  const domain = "t6.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      exp: NOW_S - 120,
    }),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "EXPIRED");
});

test("valid optional nbf and iat are accepted", async () => {
  const domain = "t7.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      nbf: NOW_S - 5,
      iat: NOW_S - 5,
    }),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, true);
});

test("future nbf is rejected", async () => {
  const domain = "t8.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      nbf: NOW_S + 300,
    }),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "NOT_YET_VALID");
});

test("future iat is rejected", async () => {
  const domain = "t9.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      iat: NOW_S + 300,
    }),
  );

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "ISSUED_IN_FUTURE");
});

test("clock-skew boundary is exactly 60 seconds", async () => {
  const domain = "t10.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");
  const fetchImpl = jwksFetch([jwk]);

  const atBoundary = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      exp: NOW_S - 60,
    }),
  );

  assert.equal(
    (await verify(
      atBoundary,
      domain,
      fetchImpl,
    )).reason,
    "EXPIRED",
  );

  const inside = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      exp: NOW_S - 59,
    }),
  );

  assert.equal(
    (await verify(inside, domain, fetchImpl)).ok,
    true,
  );

  const nbfBoundary = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      nbf: NOW_S + 60,
    }),
  );

  assert.equal(
    (await verify(
      nbfBoundary,
      domain,
      fetchImpl,
    )).ok,
    true,
  );

  const nbfBeyond = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain, {
      nbf: NOW_S + 61,
    }),
  );

  assert.equal(
    (await verify(
      nbfBeyond,
      domain,
      fetchImpl,
    )).reason,
    "NOT_YET_VALID",
  );
});

// --- JWKS handling --------------------------------------------------------

test("JWKS cache is separated by domain", async () => {
  const domainA = "t11.cloudflareaccess.com";
  const domainB = "t12.cloudflareaccess.com";

  const keyA = await makeKey("shared-kid");
  const keyB = await makeKey("shared-kid");

  const fetchA = jwksFetch([keyA.jwk]);
  const fetchB = jwksFetch([keyB.jwk]);

  const tokenA = await sign(
    keyA.privateKey,
    { alg: "RS256", kid: "shared-kid" },
    claimsFor(domainA),
  );

  assert.equal(
    (await verify(tokenA, domainA, fetchA)).ok,
    true,
  );

  const crossToken = await sign(
    keyA.privateKey,
    { alg: "RS256", kid: "shared-kid" },
    claimsFor(domainB),
  );

  const cross = await verify(
    crossToken,
    domainB,
    fetchB,
  );

  assert.equal(cross.ok, false);
  assert.equal(cross.reason, "BAD_SIGNATURE");

  const tokenB = await sign(
    keyB.privateKey,
    { alg: "RS256", kid: "shared-kid" },
    claimsFor(domainB),
  );

  assert.equal(
    (await verify(tokenB, domainB, fetchB)).ok,
    true,
  );
});

test("malformed or empty JWKS response is rejected", async () => {
  const domain = "t13.cloudflareaccess.com";
  const { privateKey, jwk } = await makeKey("kid-a");

  const token = await sign(
    privateKey,
    { alg: "RS256", kid: "kid-a" },
    claimsFor(domain),
  );

  const empty = await verify(
    token,
    domain,
    jwksFetch([], {
      body: '{"keys":[]}',
    }),
  );

  assert.equal(empty.ok, false);
  assert.equal(
    empty.reason,
    "JWKS_UNAVAILABLE",
  );

  const notJson = await verify(
    token,
    "t14.cloudflareaccess.com",
    jwksFetch([], {
      body: "not json",
    }),
  );

  assert.equal(notJson.ok, false);
  assert.equal(
    notJson.reason,
    "JWKS_UNAVAILABLE",
  );

  const noKeys = await verify(
    token,
    "t15.cloudflareaccess.com",
    jwksFetch([], {
      body: "{}",
    }),
  );

  assert.equal(noKeys.ok, false);
  assert.equal(
    noKeys.reason,
    "JWKS_UNAVAILABLE",
  );

  const httpError = await verify(
    token,
    "t16.cloudflareaccess.com",
    jwksFetch([jwk], {
      status: 500,
    }),
  );

  assert.equal(httpError.ok, false);
  assert.equal(
    httpError.reason,
    "JWKS_UNAVAILABLE",
  );
});

// --- decoding -------------------------------------------------------------

test("invalid base64url is rejected", async () => {
  const domain = "t17.cloudflareaccess.com";
  const { jwk } = await makeKey("kid-a");

  const token = "!!!.@@@.###";

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "MALFORMED");
});

test("invalid UTF-8 in a segment is rejected", async () => {
  const domain = "t18.cloudflareaccess.com";
  const { jwk } = await makeKey("kid-a");

  const badSegment = b64url(
    new Uint8Array([0xff, 0xfe, 0xfd]),
  );

  const token =
    `${badSegment}.${b64urlJson({})}.AAAA`;

  const result = await verify(
    token,
    domain,
    jwksFetch([jwk]),
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "MALFORMED");
});

test("array or primitive header and payload are rejected", async () => {
  const domain = "t19.cloudflareaccess.com";
  const { jwk } = await makeKey("kid-a");
  const fetchImpl = jwksFetch([jwk]);

  const arrayHeader =
    `${b64urlJson([])}.` +
    `${b64urlJson(claimsFor(domain))}.AAAA`;

  assert.equal(
    (await verify(
      arrayHeader,
      domain,
      fetchImpl,
    )).reason,
    "MALFORMED",
  );

  const primitivePayload =
    `${b64urlJson({
      alg: "RS256",
      kid: "kid-a",
    })}.${b64urlJson(123)}.AAAA`;

  assert.equal(
    (await verify(
      primitivePayload,
      domain,
      fetchImpl,
    )).reason,
    "MALFORMED",
  );

  const nullPayload =
    `${b64urlJson({
      alg: "RS256",
      kid: "kid-a",
    })}.${b64urlJson(null)}.AAAA`;

  assert.equal(
    (await verify(
      nullPayload,
      domain,
      fetchImpl,
    )).reason,
    "MALFORMED",
  );
});

// --- token shape ----------------------------------------------------------

test("missing JWT is rejected", async () => {
    const domain = "t20.cloudflareaccess.com";
    const { jwk } = await makeKey("kid-a");
    const fetchImpl = jwksFetch([jwk]);
  
    assert.equal(
      (await verify(null, domain, fetchImpl)).reason,
      "NO_JWT",
    );
    assert.equal(
      (await verify(undefined, domain, fetchImpl)).reason,
      "NO_JWT",
    );
    assert.equal(
      (await verify("", domain, fetchImpl)).reason,
      "NO_JWT",
    );
  });
  
  test("malformed JWT structure is rejected", async () => {
    const domain = "t21.cloudflareaccess.com";
    const { jwk } = await makeKey("kid-a");
    const fetchImpl = jwksFetch([jwk]);
  
    assert.equal(
      (await verify("abc", domain, fetchImpl)).reason,
      "MALFORMED",
    );
    assert.equal(
      (await verify("a.b", domain, fetchImpl)).reason,
      "MALFORMED",
    );
    assert.equal(
      (await verify("a.b.c.d", domain, fetchImpl)).reason,
      "MALFORMED",
    );
  });
  
  test("wrong algorithm is rejected", async () => {
    const domain = "t22.cloudflareaccess.com";
    const { privateKey, jwk } = await makeKey("kid-a");
  
    const token = await sign(
      privateKey,
      { alg: "HS256", kid: "kid-a" },
      claimsFor(domain),
    );
  
    const result = await verify(
      token,
      domain,
      jwksFetch([jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "BAD_ALG");
  });
  
  test("bad signature is rejected", async () => {
    const domain = "t23.cloudflareaccess.com";
    const signer = await makeKey("kid-a");
    const verifier = await makeKey("kid-a");
  
    const token = await sign(
      signer.privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain),
    );
  
    const result = await verify(
      token,
      domain,
      jwksFetch([verifier.jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "BAD_SIGNATURE");
  });
  
  test("wrong issuer is rejected", async () => {
    const domain = "t24.cloudflareaccess.com";
    const { privateKey, jwk } = await makeKey("kid-a");
  
    const token = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain, {
        iss: "https://other.cloudflareaccess.com",
      }),
    );
  
    const result = await verify(
      token,
      domain,
      jwksFetch([jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "BAD_ISSUER");
  });
  
  test("wrong audience is rejected", async () => {
    const domain = "t25.cloudflareaccess.com";
    const { privateKey, jwk } = await makeKey("kid-a");
  
    const token = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain, {
        aud: "someone-else",
      }),
    );
  
    const result = await verify(
      token,
      domain,
      jwksFetch([jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "BAD_AUDIENCE");
  });
  
  test("missing exp is rejected", async () => {
    const domain = "t26.cloudflareaccess.com";
    const { privateKey, jwk } = await makeKey("kid-a");
    const claims = claimsFor(domain);
    delete claims.exp;
  
    const token = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claims,
    );
  
    const result = await verify(
      token,
      domain,
      jwksFetch([jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "BAD_EXP");
  });
  
  test("non-numeric exp, nbf and iat are rejected", async () => {
    const domain = "t27.cloudflareaccess.com";
    const { privateKey, jwk } = await makeKey("kid-a");
    const fetchImpl = jwksFetch([jwk]);
  
    const badExp = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain, {
        exp: String(NOW_S + 300),
      }),
    );
  
    assert.equal(
      (await verify(badExp, domain, fetchImpl)).reason,
      "BAD_EXP",
    );
  
    const badNbf = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain, {
        nbf: "soon",
      }),
    );
  
    assert.equal(
      (await verify(badNbf, domain, fetchImpl)).reason,
      "BAD_NBF",
    );
  
    const badIat = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain, {
        iat: "recently",
      }),
    );
  
    assert.equal(
      (await verify(badIat, domain, fetchImpl)).reason,
      "BAD_IAT",
    );
  });
  
  test("oversized total JWT is rejected", async () => {
    const domain = "t28.cloudflareaccess.com";
    const { jwk } = await makeKey("kid-a");
  
    const huge =
      `${b64urlJson({
        alg: "RS256",
        kid: "kid-a",
      })}.${b64urlJson(claimsFor(domain))}.` +
      "a".repeat(17000);
  
    const result = await verify(
      huge,
      domain,
      jwksFetch([jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "MALFORMED");
  });
  
  test("empty signature is rejected", async () => {
    const domain = "t29.cloudflareaccess.com";
    const { jwk } = await makeKey("kid-a");
  
    const token =
      `${b64urlJson({
        alg: "RS256",
        kid: "kid-a",
      })}.${b64urlJson(claimsFor(domain))}.`;
  
    const result = await verify(
      token,
      domain,
      jwksFetch([jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "MALFORMED");
  });
  
  test("invalid signature base64url is rejected", async () => {
    const domain = "t30.cloudflareaccess.com";
    const { jwk } = await makeKey("kid-a");
  
    const token =
      `${b64urlJson({
        alg: "RS256",
        kid: "kid-a",
      })}.${b64urlJson(claimsFor(domain))}.!!!`;
  
    const result = await verify(
      token,
      domain,
      jwksFetch([jwk]),
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "MALFORMED");
  });
  
  test("oversized signature is rejected before any JWKS request", async () => {
    const domain = "t31.cloudflareaccess.com";
    const { jwk } = await makeKey("kid-a");
  
    let fetches = 0;
  
    const fetchImpl = async () => {
      fetches += 1;
      return new Response(
        JSON.stringify({ keys: [jwk] }),
        { status: 200 },
      );
    };
  
    const token =
      `${b64urlJson({
        alg: "RS256",
        kid: "kid-a",
      })}.${b64urlJson(claimsFor(domain))}.` +
      "a".repeat(2000);
  
    const result = await verify(
      token,
      domain,
      fetchImpl,
    );
  
    assert.equal(result.ok, false);
    assert.equal(result.reason, "MALFORMED");
    assert.equal(fetches, 0);
  });
  
  // --- unknown-kid refresh control -----------------------------------------
  
  test("repeated unknown kids do not cause repeated forced refreshes", async () => {
    const domain = "t32.cloudflareaccess.com";
    const { privateKey, jwk } = await makeKey("kid-a");
  
    let fetches = 0;
  
    const fetchImpl = async () => {
      fetches += 1;
      return new Response(
        JSON.stringify({ keys: [jwk] }),
        { status: 200 },
      );
    };
  
    const first = await sign(
      privateKey,
      { alg: "RS256", kid: "unknown-1" },
      claimsFor(domain),
    );
  
    assert.equal(
      (await verify(
        first,
        domain,
        fetchImpl,
      )).reason,
      "UNKNOWN_KID",
    );
  
    const afterFirst = fetches;
    assert.ok(afterFirst >= 1);
  
    for (const kid of [
      "unknown-2",
      "unknown-3",
      "unknown-4",
    ]) {
      const token = await sign(
        privateKey,
        { alg: "RS256", kid },
        claimsFor(domain),
      );
  
      assert.equal(
        (await verify(
          token,
          domain,
          fetchImpl,
        )).reason,
        "UNKNOWN_KID",
      );
    }
  
    assert.equal(fetches, afterFirst);
  });
  
  // --- ACCESS_AUD -----------------------------------------------------------
  
  test("ACCESS_AUD rejects empty, padded, control and oversized values", () => {
    assert.equal(validateAccessAud(""), null);
    assert.equal(validateAccessAud("   "), null);
    assert.equal(validateAccessAud(" aud"), null);
    assert.equal(validateAccessAud("aud "), null);
    assert.equal(validateAccessAud("au\u0000d"), null);
    assert.equal(
      validateAccessAud("a".repeat(513)),
      null,
    );
    assert.equal(validateAccessAud(null), null);
    assert.equal(validateAccessAud(123), null);
  });
  
  test("ACCESS_AUD accepts a normal opaque value", () => {
    assert.equal(
      validateAccessAud("aud-tag-123"),
      "aud-tag-123",
    );
  });
  
  // --- JWKS byte limits -----------------------------------------------------
  
  test("JWKS oversized declared Content-Length is rejected", async () => {
    const domain = "t33.cloudflareaccess.com";
    const { privateKey } = await makeKey("kid-a");
  
    const token = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain),
    );
  
    const fetchImpl = async () => {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode("{}"),
          );
          controller.close();
        },
      });
  
      return new Response(stream, {
        headers: {
          "content-length": "65537",
        },
      });
    };
  
    const result = await verify(
      token,
      domain,
      fetchImpl,
    );
  
    assert.equal(result.ok, false);
    assert.equal(
      result.reason,
      "JWKS_UNAVAILABLE",
    );
  });
  
  test("JWKS oversized streamed body is rejected", async () => {
    const domain = "t34.cloudflareaccess.com";
    const { privateKey } = await makeKey("kid-a");
  
    const token = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain),
    );
  
    const fetchImpl = async () => {
      const big =
        new Uint8Array(70000).fill(0x61);
  
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(big);
          controller.close();
        },
      });
  
      return new Response(stream);
    };
  
    const result = await verify(
      token,
      domain,
      fetchImpl,
    );
  
    assert.equal(result.ok, false);
    assert.equal(
      result.reason,
      "JWKS_UNAVAILABLE",
    );
  });
  
  test("JWKS malformed UTF-8 is rejected", async () => {
    const domain = "t35.cloudflareaccess.com";
    const { privateKey } = await makeKey("kid-a");
  
    const token = await sign(
      privateKey,
      { alg: "RS256", kid: "kid-a" },
      claimsFor(domain),
    );
  
    const fetchImpl = async () => {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            new Uint8Array([0xff, 0xfe, 0xfd]),
          );
          controller.close();
        },
      });
  
      return new Response(stream);
    };
  
    const result = await verify(
      token,
      domain,
      fetchImpl,
    );
  
    assert.equal(result.ok, false);
    assert.equal(
      result.reason,
      "JWKS_UNAVAILABLE",
    );
  });