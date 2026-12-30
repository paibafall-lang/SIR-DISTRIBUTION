import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import fields from "../mobile/fields.json" with { type: "json" };

const url =
  "http://127.0.0.1:" +
  (process.env.SIR_PORT || 8080) +
  "/api/v1/interventions";
function account(role, zone = "SDDV", name = randomUUID()) {
  const token = execFileSync(
    "docker",
    ["compose", "exec", "-T", "api", "php", "api/access.php", name, role, zone],
    { encoding: "utf8" },
  ).trim();
  assert.ok(
    /^[a-f0-9]{64}$/.test(token),
    "Échec de création du compte temporaire",
  );
  return token;
}
async function call(token, code, path = "", body) {
  const headers = { Authorization: "Bearer " + token };
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const res = await fetch(url + path, {
    method: body ? "POST" : "GET",
    headers,
    body,
  });
  assert.equal(
    res.status,
    code,
    path + " HTTP " + res.status + " attendu " + code,
  );
  return res.headers.has("content-disposition")
    ? Buffer.from(await res.arrayBuffer())
    : res.json();
}
const temporary = randomUUID();
const original = account("submit", "SDDV", temporary);
function manage(command) {
  return execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "api",
      "php",
      "api/access.php",
      command,
      temporary,
    ],
    { encoding: "utf8" },
  ).trim();
}
const renewed = manage("rotate");
await call(original, 401);
await call(renewed, 200);
manage("revoke");
await call(renewed, 401);

const reviewerName = randomUUID();
function permission(action, op) {
  execFileSync("docker", [
    "compose",
    "exec",
    "-T",
    "api",
    "php",
    "api/access.php",
    action,
    reviewerName,
    op,
  ]);
}
const agent = account("submit"),
  review = account("review", "SDDV", reviewerName),
  outside = account("review", "SDPG"),
  other = account("submit");
const answers = Object.fromEntries(
  fields.filter((f) => f.required).map((f) => [f.id, f.options[0] || "Test"]),
);
Object.assign(answers, { 1: "2026-01-31", 2: "09:42", 14: "15,5" });
const report = { uuid: randomUUID(), answers, sha256: [] };
await call("", 401);
await call(review, 403, "", report);
await call(agent, 422, "", {
  ...report,
  answers: { ...answers, 1: "2026-02-30" },
});
await call(agent, 422, "", {
  ...report,
  answers: { ...answers, 15: "L1, Aucun" },
});
await call(agent, 422, "", { ...report, answers: { ...answers, 4: "Autre" } });
await call(agent, 403, "", { ...report, answers: { ...answers, 7: "SDPG" } });
await call(agent, 422, "", { ...report, sha256: ["missing"] });
assert.deepEqual(await call(agent, 200), []);
const pdf = Buffer.concat([
  Buffer.from("%PDF-1.4\n"),
  Buffer.alloc(1100000, 32),
  Buffer.from("\n%%EOF"),
]);
function multipart(
  bytes,
  sha = createHash("sha256").update(bytes).digest("hex"),
) {
  const f = new FormData();
  f.set("payload", JSON.stringify({ ...report, sha256: [sha] }));
  f.set("file0", new Blob([bytes]), "test.pdf");
  return f;
}
await call(agent, 422, "", multipart(Buffer.from("fake")));
await call(agent, 422, "", multipart(pdf, "wrong"));
const row = await call(agent, 201, "", multipart(pdf));
assert.match(row.number, /^IR-\d{4}-\d{6,}$/);
assert.equal(row.answers[14], "15.5");
assert.equal((await call(agent, 200, "", multipart(pdf))).id, row.id);
await call(agent, 409, "", report);
const path = "/" + row.id;
for (const denied of [other, outside]) {
  await call(denied, 404, path);
  await call(denied, 404, path + "/files/0");
  assert.ok(!(await call(denied, 200)).some((x) => x.id === row.id));
}
assert.deepEqual(await call(review, 200, path + "/files/0"), pdf);
permission("deny", "files");
await call(review, 403, path + "/files/0");
await call(review, 200, path);
permission("allow", "files");
await call(review, 200, path + "/files/0");
const decision = path + "/decision";
permission("deny", "return");
await call(review, 403, decision, {
  version: 1,
  state: "À corriger",
  comment: "Motif",
});
permission("allow", "return");
await call(agent, 403, decision, { version: 1, state: "En validation" });
await call(review, 409, decision, { version: 1, state: "Validée" });
await call(review, 422, decision, { version: 1, state: "À corriger" });
await call(review, 200, decision, {
  version: 1,
  state: "À corriger",
  comment: "Compléter",
});
await call(review, 409, decision, { version: 1, state: "En validation" });
const correction = {
  version: 2,
  answers: { ...answers, 22: "Précision ajoutée" },
  sha256: [],
};
await call(agent, 200, path + "/resubmit", correction);
await call(agent, 404, path + "/files/0");
for (const [version, state] of [
  [3, "En validation"],
  [4, "Validée"],
  [5, "Archivée"],
]) {
  for (let n = 0; n < 2; n++)
    await call(review, 200, decision, { version, state });
}
const final = await call(agent, 200, path);
assert.equal(final.state, "Archivée");
assert.equal(final.history.length, 6);
assert.equal(final.answers[22], correction.answers[22]);
assert.equal(final.number, row.number);
console.log(
  "OK • réception, documents, droits, conflits, correction, validation, archivage et historique",
);
