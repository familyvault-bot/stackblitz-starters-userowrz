import test from "node:test";
import assert from "node:assert/strict";

import {
  BodyLimitError,
  readBoundedBytes,
  readBoundedResponse,
  parseDeclaredLength,
} from "../src/body.js";

function streamOf(chunks) {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

function bytes(n, fill = 0x61) {
  return new Uint8Array(n).fill(fill);
}

test("reads a body under the limit", async () => {
  const out = await readBoundedBytes(streamOf([bytes(10), bytes(10)]), 100);
  assert.equal(out.byteLength, 20);
});

test("accepts a body exactly at the limit", async () => {
  const out = await readBoundedBytes(streamOf([bytes(50), bytes(50)]), 100);
  assert.equal(out.byteLength, 100);
});

test("rejects a body one byte over the limit", async () => {
  await assert.rejects(
    () => readBoundedBytes(streamOf([bytes(101)]), 100),
    (err) => err instanceof BodyLimitError,
  );
});

test("rejects an oversized declared Content-Length before reading", () => {
  assert.throws(() => parseDeclaredLength("101", 100), BodyLimitError);
  assert.equal(parseDeclaredLength("100", 100), 100);
  assert.equal(parseDeclaredLength(null, 100), null);
});

test("rejects a malformed declared Content-Length", () => {
  assert.throws(() => parseDeclaredLength("abc", 100), BodyLimitError);
  assert.throws(() => parseDeclaredLength("-1", 100), BodyLimitError);
  assert.throws(() => parseDeclaredLength("1.5", 100), BodyLimitError);
  assert.throws(() => parseDeclaredLength("", 100), BodyLimitError);
});

test("aborts a stream that exceeds the cap when Content-Length is absent", async () => {
  const response = new Response(streamOf([bytes(60), bytes(60)]));
  await assert.rejects(
    () => readBoundedResponse(response, 100),
    (err) => err instanceof BodyLimitError,
  );
});

test("rejects a response whose declared length exceeds the cap", async () => {
  const response = new Response(streamOf([bytes(4)]), {
    headers: { "content-length": "101" },
  });
  await assert.rejects(
    () => readBoundedResponse(response, 100),
    (err) => err instanceof BodyLimitError,
  );
});