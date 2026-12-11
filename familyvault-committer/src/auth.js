// Cloudflare Access JWT verification.
//
// No npm dependencies and no bindings: the only imports are a relative pure
// module, so this is loadable by `node --test` and the verification logic can
// be exercised directly.
//
// Access validates the service token at the edge. This module re-verifies the
// signed JWT so the Worker fails closed if the Access application is ever
// removed or misconfigured and the Worker becomes directly reachable.

import { readBoundedResponse } from "./body.js";

const TEAM_DOMAIN_SUFFIX = ".cloudflareaccess.com";
const TEAM_DOMAIN_MAX_LENGTH = 253;
const TEAM_DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.cloudflareaccess\.com$/i;

const AUD_MAX_LENGTH = 512;
const AUD_CONTROL_RE = /[\u0000-\u001f\u007f]/;

const MAX_JWT_LENGTH = 16384;
const MAX_SEGMENT_LENGTH = 8192;
const MAX_SIGNATURE_LENGTH = 1024;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

const JWKS_TIMEOUT_MS = 5000;
const JWKS_MAX_BYTES = 65536;
const JWKS_TTL_MS = 3_600_000;

// After a forced refresh fails to resolve a kid, further unknown-kid tokens
// for that domain are rejected without another outbound request until the
// cooldown expires. This stops unauthenticated traffic from turning into a
// JWKS fetch amplifier.
const UNKNOWN_KID_COOLDOWN_MS = 30_000;

const CLOCK_SKEW_SECONDS = 60;

/**
 * Accepts only a bare hostname ending in .cloudflareaccess.com.
 * Rejects schemes, ports, paths, credentials, query strings, fragments,
 * whitespace and malformed labels. Returns the lowercased hostname, or null.
 */
export function validateAccessTeamDomain(teamDomain) {
  if (typeof teamDomain !== "string") return null;
  if (
    teamDomain.length === 0 ||
    teamDomain.length > TEAM_DOMAIN_MAX_LENGTH
  ) {
    return null;
  }
  if (teamDomain !== teamDomain.trim()) return null;
  if (!TEAM_DOMAIN_RE.test(teamDomain)) return null;
  if (!teamDomain.toLowerCase().endsWith(TEAM_DOMAIN_SUFFIX)) return null;
  return teamDomain.toLowerCase();
}

/**
 * ACCESS_AUD is an opaque exact-match string. Rejects empty values,
 * surrounding whitespace, control characters and excessive length.
 */
export function validateAccessAud(aud) {
  if (typeof aud !== "string") return null;
  if (aud.length === 0 || aud.length > AUD_MAX_LENGTH) return null;
  if (aud !== aud.trim()) return null;
  if (AUD_CONTROL_RE.test(aud)) return null;
  return aud;
}

function base64UrlToBytes(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad =
    padded.length % 4 === 0
      ? ""
      : "=".repeat(4 - (padded.length % 4));

  const binary = atob(padded + pad);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

/**
 * Strict JWT segment decode: bounded length, base64url alphabet only,
 * fatal UTF-8, and a non-null plain object (not an array, not a primitive).
 */
function decodeSegment(segment) {
  if (typeof segment !== "string") return null;
  if (
    segment.length === 0 ||
    segment.length > MAX_SEGMENT_LENGTH
  ) {
    return null;
  }
  if (!BASE64URL_RE.test(segment)) return null;

  let bytes;
  try {
    bytes = base64UrlToBytes(segment);
  } catch {
    return null;
  }

  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }

  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }

  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return null;
  }

  return value;
}

// Both caches are keyed by validated team domain. Keys belonging to one
// domain are never served for another.
const jwksCache = new Map();
const unknownKidCooldown = new Map();

async function fetchJwks(domain, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    JWKS_TIMEOUT_MS,
  );

  try {
    const res = await fetchImpl(
      `https://${domain}/cdn-cgi/access/certs`,
      { signal: controller.signal },
    );

    if (!res || !res.ok) return null;

    let bytes;
    try {
      bytes = await readBoundedResponse(res, JWKS_MAX_BYTES);
    } catch {
      return null;
    }

    let text;
    try {
      text = new TextDecoder(
        "utf-8",
        { fatal: true },
      ).decode(bytes);
    } catch {
      return null;
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return null;
    }

    if (
        data === null ||
        typeof data !== "object" ||
        Array.isArray(data)
      ) {
      return null;
    }

    if (
      !Array.isArray(data.keys) ||
      data.keys.length === 0
    ) {
      return null;
    }

    return data.keys;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns the JWKS key set for a domain, or null. Malformed and empty
 * responses are never cached.
 */
export async function getJwks(domain, options = {}) {
    const {
      fetchImpl = fetch,
      now = Date.now(),
      ttlMs = JWKS_TTL_MS,
      force = false,
    } = options;
  
    const cached = jwksCache.get(domain);
    if (!force && cached && now - cached.fetchedAt < ttlMs) {
      return cached.keys;
    }
  
    const keys = await fetchJwks(domain, fetchImpl);
    if (!keys) return null;
  
    jwksCache.set(domain, { keys, fetchedAt: now });
    return keys;
  }
  
  /** A JWK is usable only if it is an RSA signing key with a usable modulus. */
  function isUsableKey(jwk) {
    if (jwk === null || typeof jwk !== "object" || Array.isArray(jwk)) {
      return false;
    }
    if (jwk.kty !== "RSA") return false;
    if (jwk.use !== undefined && jwk.use !== "sig") return false;
    if (jwk.alg !== undefined && jwk.alg !== "RS256") return false;
    if (typeof jwk.n !== "string" || jwk.n.length === 0) return false;
    if (typeof jwk.e !== "string" || jwk.e.length === 0) return false;
    return true;
  }
  
  /**
   * Verify a Cloudflare Access JWT.
   *
   * @param {object} args
   * @param {string} args.token
   * @param {string} args.teamDomain
   * @param {string} args.expectedAud
   * @param {Function} [args.fetchImpl]
   * @param {number} [args.now] Milliseconds since epoch.
   */
  export async function verifyAccessJwt({
    token,
    teamDomain,
    expectedAud,
    fetchImpl = fetch,
    now = Date.now(),
  }) {
    const domain = validateAccessTeamDomain(teamDomain);
    if (!domain) {
      return { ok: false, reason: "BAD_TEAM_DOMAIN" };
    }
  
    const aud = validateAccessAud(expectedAud);
    if (!aud) {
      return { ok: false, reason: "NOT_CONFIGURED" };
    }
  
    if (typeof token !== "string" || token.length === 0) {
      return { ok: false, reason: "NO_JWT" };
    }
  
    // Total length bound before any splitting or decoding.
    if (token.length > MAX_JWT_LENGTH) {
      return { ok: false, reason: "MALFORMED" };
    }
  
    const parts = token.split(".");
    if (parts.length !== 3) {
      return { ok: false, reason: "MALFORMED" };
    }
  
    const header = decodeSegment(parts[0]);
    const payload = decodeSegment(parts[1]);
  
    if (!header || !payload) {
      return { ok: false, reason: "MALFORMED" };
    }
  
    if (header.alg !== "RS256") {
      return { ok: false, reason: "BAD_ALG" };
    }
  
    if (typeof header.kid !== "string" || header.kid.length === 0) {
      return { ok: false, reason: "MISSING_KID" };
    }
  
    // Signature shape is validated before any JWKS request is made.
    const signature = parts[2];
  
    if (typeof signature !== "string" || signature.length === 0) {
      return { ok: false, reason: "MALFORMED" };
    }
  
    if (signature.length > MAX_SIGNATURE_LENGTH) {
      return { ok: false, reason: "MALFORMED" };
    }
  
    if (!BASE64URL_RE.test(signature)) {
      return { ok: false, reason: "MALFORMED" };
    }
  
    let keys = await getJwks(domain, { fetchImpl, now });
  
    if (!keys) {
      return { ok: false, reason: "JWKS_UNAVAILABLE" };
    }
  
    // Exact kid match only. No fallback to the first key.
    let jwk = keys.find((key) => key && key.kid === header.kid);
  
    if (!jwk) {
      // One forced refresh supports key rotation, rate-limited per domain so
      // repeated unknown kids cannot drive an outbound fetch per request.
      const lastRefresh = unknownKidCooldown.get(domain);
  
      const cooling =
        typeof lastRefresh === "number" &&
        now - lastRefresh < UNKNOWN_KID_COOLDOWN_MS;
  
      if (cooling) {
        return { ok: false, reason: "UNKNOWN_KID" };
      }
  
      unknownKidCooldown.set(domain, now);
  
      keys = await getJwks(domain, {
        fetchImpl,
        now,
        force: true,
      });
  
      if (!keys) {
        return { ok: false, reason: "JWKS_UNAVAILABLE" };
      }
  
      jwk = keys.find((key) => key && key.kid === header.kid);
    }
  
    if (!jwk) {
      return { ok: false, reason: "UNKNOWN_KID" };
    }
  
    if (!isUsableKey(jwk)) {
      return { ok: false, reason: "BAD_JWK" };
    }

    let valid = false;

    try {
      const key = await crypto.subtle.importKey(
        "jwk",
        {
          kty: jwk.kty,
          n: jwk.n,
          e: jwk.e,
          alg: "RS256",
          ext: true,
        },
        {
          name: "RSASSA-PKCS1-v1_5",
          hash: "SHA-256",
        },
        false,
        ["verify"],
      );
  
      valid = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        key,
        base64UrlToBytes(signature),
        new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
      );
    } catch {
      return { ok: false, reason: "VERIFY_FAILED" };
    }
  
    if (!valid) {
      return { ok: false, reason: "BAD_SIGNATURE" };
    }
  
    const nowSeconds = Math.floor(now / 1000);
  
    if (!Number.isFinite(payload.exp)) {
      return { ok: false, reason: "BAD_EXP" };
    }
  
    if (payload.exp + CLOCK_SKEW_SECONDS <= nowSeconds) {
      return { ok: false, reason: "EXPIRED" };
    }
  
    if (payload.nbf !== undefined) {
      if (!Number.isFinite(payload.nbf)) {
        return { ok: false, reason: "BAD_NBF" };
      }
  
      if (payload.nbf > nowSeconds + CLOCK_SKEW_SECONDS) {
        return { ok: false, reason: "NOT_YET_VALID" };
      }
    }
  
    if (payload.iat !== undefined) {
      if (!Number.isFinite(payload.iat)) {
        return { ok: false, reason: "BAD_IAT" };
      }
  
      if (payload.iat > nowSeconds + CLOCK_SKEW_SECONDS) {
        return { ok: false, reason: "ISSUED_IN_FUTURE" };
      }
    }
  
    if (payload.iss !== `https://${domain}`) {
      return { ok: false, reason: "BAD_ISSUER" };
    }
  
    const audiences = Array.isArray(payload.aud)
      ? payload.aud
      : [payload.aud];
  
    if (!audiences.includes(aud)) {
      return { ok: false, reason: "BAD_AUDIENCE" };
    }
  
    const subject =
      typeof payload.sub === "string" && payload.sub.length > 0
        ? payload.sub
        : "service-token";
  
    return { ok: true, subject };
  } 

