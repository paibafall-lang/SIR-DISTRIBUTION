import { test } from "node:test";
import assert from "node:assert/strict";
import fields from "../mobile/fields.json" with { type: "json" };
test("22 questions, six étapes et trois champs facultatifs", () => {
  assert.deepEqual(
    fields.map((f) => +f.id),
    Array.from({ length: 22 }, (_, i) => i + 1),
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map(
      (step) => fields.filter((f) => f.step === step).length,
    ),
    [2, 3, 6, 4, 5, 2],
  );
  assert.deepEqual(
    fields.filter((f) => !f.required).map((f) => +f.id),
    [9, 12, 21],
  );
});
test("listes initiales et cas non applicables", () => {
  assert.equal(fields[3].options.length, 10);
  assert.equal(fields[5].options.length, 5);
  assert.deepEqual(fields[14].options, [
    "L1",
    "L2",
    "L3",
    "N",
    "Aucun",
    "Autre",
  ]);
  for (const i of [13, 16, 17, 18, 19, 20])
    assert.ok(
      fields[i - 1].options.some(
        (o) => o.includes("essai concluant") || o.includes("Essai concluant"),
      ),
    );
});
