import assert from "node:assert/strict";
import test from "node:test";
import { keepLastWordsTogether } from "./typography.ts";

test("keeps the final two words together without shifting rich-text offsets", () => {
  for (const [source, expected] of [
    ["Report meaningful change", "Report meaningful\u00a0change"],
    ["Multiple  spaces.", "Multiple\u00a0\u00a0spaces."],
    ["Last two words. ", "Last two\u00a0words. "],
  ]) {
    const result = keepLastWordsTogether(source);
    assert.equal(result, expected);
    assert.equal(result.length, source.length);
    assert.equal(keepLastWordsTogether(result), result);
  }
});

test("preserves explicit line breaks and single-word labels", () => {
  for (const label of ["Engagement", "First\nLast", "First\r\nLast", ""]) {
    assert.equal(keepLastWordsTogether(label), label);
  }
});
