// Bounded byte reading for request and response bodies.
//
// Dependency-free: no imports, no bindings. Uses only the WHATWG Streams API
// so it works identically in Workers and under `node --test`.
//
// JavaScript string length is never used as a byte limit. Everything here
// counts bytes as they arrive and aborts as soon as the cap is exceeded.

export class BodyLimitError extends Error {
  constructor() {
    super("BODY_TOO_LARGE");
    this.code = "BODY_TOO_LARGE";
  }
}

/**
 * Read a ReadableStream<Uint8Array> into a single Uint8Array, aborting as
 * soon as more than maxBytes have been received.
 */
export async function readBoundedBytes(stream, maxBytes) {
  if (stream === null || stream === undefined) return new Uint8Array(0);
  if (typeof maxBytes !== "number" || !Number.isFinite(maxBytes) || maxBytes < 0) {
    throw new BodyLimitError();
  }

  const reader = stream.getReader();
  const chunks = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* cancellation is best-effort */
        }
        throw new BodyLimitError();
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* release is best-effort */
    }
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Strict Content-Length parsing for a response. Returns the declared length,
 * or null when absent. Throws BodyLimitError when malformed or over the cap.
 */
export function parseDeclaredLength(value, maxBytes) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || value.length === 0) throw new BodyLimitError();
  if (!/^\d+$/.test(value)) throw new BodyLimitError();

  const length = Number(value);
  if (!Number.isFinite(length) || length < 0) throw new BodyLimitError();
  if (length > maxBytes) throw new BodyLimitError();

  return length;
}

/**
 * Read a Response body with a hard byte cap.
 *
 * A declared Content-Length is validated strictly before any bytes are read.
 * The stream is then read incrementally and aborted the moment the cap is
 * exceeded, so a dishonest or absent Content-Length cannot bypass the limit.
 */
export async function readBoundedResponse(response, maxBytes) {
  if (!response || typeof response !== "object") throw new BodyLimitError();

  parseDeclaredLength(response.headers.get("content-length"), maxBytes);
  return readBoundedBytes(response.body, maxBytes);
}