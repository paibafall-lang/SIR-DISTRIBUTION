import type { Report } from "./Form";
export type Profile = {
  id: number;
  name: string;
  zone: string;
  capability: string;
  permissions: string[];
  expires_at: string;
};
export type Local = Report & {
  base?: { id: number; version: number };
  issue?: string;
};
export type Remote = {
  id: number;
  client_uuid: string;
  number: string;
  state: string;
  answers: Report["v"];
  version: number;
  files: { name: string; sha256: string }[];
  history?: {
    actor: string;
    state: string;
    comment_text: string;
    happened_at: string;
  }[];
};
export class Failure extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}
export async function request<T>(
  token: string,
  path: string,
  body?: FormData | object,
): Promise<T> {
  const headers = new Headers({ Authorization: "Bearer " + token });
  const form = body instanceof FormData;
  if (body && !form) headers.set("Content-Type", "application/json");
  const res = await fetch(
    (import.meta.env.MODE === "lws" ? "/SIR-API/v1/" : "/api/v1/") + path,
    {
      headers,
      method: body ? "POST" : "GET",
      body: form ? body : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(180000),
    },
  );
  if (!res.ok)
    throw new Failure(
      res.status,
      (await res.json().catch(() => ({}))).error || "Erreur HTTP " + res.status,
    );
  return res.headers.has("content-disposition")
    ? (res.blob() as Promise<T>)
    : res.json();
}
async function digest(file: Blob) {
  const data = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(data), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function send(token: string, r: Local) {
  const form = new FormData(),
    sha256 = [];
  for (const [i, f] of r.files.entries()) {
    sha256.push(await digest(f));
    form.append("file" + i, f, f.name);
  }
  form.append(
    "payload",
    JSON.stringify({
      ...(r.base ? { version: r.base.version } : { uuid: r.id }),
      answers: r.v,
      sha256,
    }),
  );
  const row = await request<Remote>(
    token,
    "interventions" + (r.base ? "/" + r.base.id + "/resubmit" : ""),
    form,
  );
  if (!row.number || row.client_uuid !== r.id)
    throw Error("Confirmation incomplète");
  return row;
}
export async function attachment(token: string, r: Remote, i: number) {
  const blob = await request<Blob>(
    token,
    "interventions/" + r.id + "/files/" + i,
  );
  if ((await digest(blob)) !== r.files[i].sha256)
    throw Error("Pièce corrompue");
  return new File([blob], r.files[i].name, { type: blob.type });
}
