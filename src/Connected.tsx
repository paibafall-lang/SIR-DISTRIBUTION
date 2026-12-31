/// <reference types="vite/client" />
import React, { useEffect, useRef, useState } from "react";
import { get, set, del, keys } from "idb-keyval";
import fields from "../mobile/fields.json";
import Form, { fresh, Summary } from "./Form";
import {
  request,
  attachment,
  send,
  Failure,
  type Profile,
  type Local,
  type Remote,
} from "./api";
import { RefreshCw, Plus, LogOut } from "lucide-react";

type Session = { token: string; me: Profile };
const key = "sir-session";
const valid = (s: Session) =>
  Date.parse(s.me.expires_at.replace(" ", "T") + "Z") > Date.now();
const errorText = (e: unknown) =>
  e instanceof Failure
    ? e.message
    : "Connexion indisponible ou opération incomplète";
const can = (me: Profile, p: string) =>
  me.permissions.includes("read") && me.permissions.includes(p);

export default function Connected() {
  const [session, login] = useState<Session | null>(() => {
    const s = JSON.parse(sessionStorage.getItem(key) || "null");
    return s && valid(s) ? s : null;
  });
  const [error, msg] = useState("");
  const [unavailable, warn] = useState(false);
  useEffect(() => {
    if (import.meta.env.MODE !== "lws" || session) return;
    const controller = new AbortController();
    fetch("/SIR-API/v1/health", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => warn(!r.ok))
      .catch(() => {
        if (!controller.signal.aborted) warn(true);
      });
    return () => controller.abort();
  }, [session]);
  useEffect(() => {
    if (!import.meta.env.DEV && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js")
        .catch(() => msg("Cache hors connexion indisponible"));
  }, []);
  function logout(reason = "") {
    sessionStorage.removeItem(key);
    login(null);
    msg(reason);
  }
  useEffect(() => {
    if (session) {
      const timer = setInterval(() => {
        if (!valid(session)) logout("Session expirée");
      }, 10000);
      return () => clearInterval(timer);
    }
  }, [session]);
  if (session) return <Workspace session={session} logout={logout} />;
  return (
    <section className="login">
      <h1>SIR Distribution</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const token = String(
            new FormData(e.currentTarget).get("token"),
          ).trim();
          try {
            const me = await request<Profile>(token, "me");
            if (!can(me, "read")) return msg("Accès refusé");
            sessionStorage.setItem(key, JSON.stringify({ token, me }));
            login({ token, me });
          } catch (e) {
            msg(errorText(e));
          }
        }}
      >
        <h2>Espace connecté</h2>
        {unavailable && (
          <p role="status">
            La synchronisation avec le serveur est indisponible. La
            démonstration reste accessible dans ce navigateur.
          </p>
        )}
        <label className="field">
          Jeton d’accès web
          <input name="token" autoComplete="off" required type="password" />
        </label>
        <button className="primary">Se connecter</button>
        {error && <p role="alert">{error}</p>}
      </form>
      <a href={import.meta.env.BASE_URL}>Retour à la démonstration</a>
    </section>
  );
}

const actions = [
  ["review", "En validation"],
  ["return", "À corriger"],
  ["validate", "Validée"],
  ["archive", "Archivée"],
];
function Workspace({
  session,
  logout,
}: {
  session: Session;
  logout: (reason?: string) => void;
}) {
  const { token } = session;
  const [filter, filterBy] = useState("");
  const [me, profile] = useState(session.me);
  const prefix = "api:" + me.id + ":" + me.name + ":" + me.zone + ":";
  const [local, show] = useState<Local[]>([]),
    [remote, list] = useState<Remote[]>([]),
    [detail, view] = useState<Remote>(),
    [edit, open] = useState<Local>(),
    [notice, msg] = useState(""),
    [busy, working] = useState(false);
  const editing = useRef(false),
    locking = useRef(false),
    mounted = useRef(true);
  const may = (p: string) => can(me, p);
  function handle(e: unknown) {
    if (!mounted.current) return;
    if (e instanceof Failure && e.status === 401)
      logout("Session expirée ou révoquée");
    else msg(errorText(e));
  }
  async function readLocal() {
    const ids = (await keys()).filter((k) => String(k).startsWith(prefix));
    const rows = (await Promise.all(ids.map((k) => get<Local>(k)))).filter(
      (r): r is Local => !!r,
    );
    show(rows);
    return rows;
  }
  async function refresh() {
    if (editing.current || locking.current || !mounted.current) return;
    locking.current = true;
    working(true);
    try {
      const drafts = await readLocal();
      if (!navigator.onLine) {
        msg("Hors connexion · File conservée");
        return;
      }
      const current = await request<Profile>(token, "me");
      if (!mounted.current) return;
      if (
        !can(current, "read") ||
        current.zone !== me.zone ||
        current.id !== me.id
      )
        return logout("Accès modifié");
      profile(current);
      sessionStorage.setItem(key, JSON.stringify({ token, me: current }));
      const catalog = await request<{ version: number; fields: typeof fields }>(
        token,
        "fields",
      );
      if (
        catalog.version !== 1 ||
        JSON.stringify(catalog.fields) !== JSON.stringify(fields)
      ) {
        msg(
          "Référentiel modifié. Mettez à jour l’application avant de transmettre.",
        );
        return;
      }
      for (const d of drafts) {
        if (!mounted.current) return;
        if (!["En attente", "Échec"].includes(d.status)) continue;
        if (!can(current, d.base ? "resubmit" : "submit")) {
          await set(prefix + d.id, {
            ...d,
            status: "Échec",
            issue: "Accès refusé",
          });
          continue;
        }
        try {
          msg("Envoi en cours · " + d.v[1]);
          await send(token, d);
          await del(prefix + d.id);
        } catch (e) {
          if (e instanceof Failure && e.status === 401) throw e;
          await set(prefix + d.id, {
            ...d,
            status:
              e instanceof Failure && e.status === 409 ? "Conflit" : "Échec",
            issue: errorText(e),
          });
        }
      }
      const remaining = await readLocal();
      const all: Remote[] = [];
      for (;;) {
        if (!mounted.current) return;
        const batch = await request<Remote[]>(
          token,
          "interventions" + (all.length ? "?before=" + all.at(-1)!.id : ""),
        );
        all.push(...batch);
        if (batch.length < 50) break;
      }
      list(all);
      if (!all.some((r) => r.state === filter)) filterBy("");
      msg(
        "Synchronisation terminée · " +
          all.length +
          " dossier(s) serveur · " +
          remaining.filter((x) => x.status !== "Brouillon").length +
          " en attente ou à traiter",
      );
    } catch (e) {
      handle(e);
    } finally {
      locking.current = false;
      working(false);
    }
  }
  useEffect(() => {
    const offline = () => msg("Hors connexion · File conservée");
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    refresh();
    return () => {
      mounted.current = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, []);
  const writes = useRef(Promise.resolve());
  function save(d: Local) {
    editing.current = true;
    open(d);
    writes.current = set(prefix + d.id, d);
    writes.current.catch(() =>
      msg("Stockage local insuffisant. Gardez la page ouverte."),
    );
  }
  async function close() {
    try {
      await writes.current;
      editing.current = false;
      open(undefined);
      await readLocal();
      await refresh();
    } catch {
      msg("Sauvegarde impossible");
    }
  }
  async function inspect(id: number) {
    try {
      view(await request<Remote>(token, "interventions/" + id));
    } catch (e) {
      handle(e);
    }
  }
  async function decide(row: Remote, state: string) {
    const comment = prompt(
      state === "À corriger"
        ? "Motif obligatoire"
        : "Confirmer la décision · Commentaire facultatif",
    );
    if (comment === null) return;
    try {
      await request(token, "interventions/" + row.id + "/decision", {
        version: row.version,
        state,
        comment,
      });
      view(undefined);
      await refresh();
    } catch (e) {
      handle(e);
      if (e instanceof Failure && e.status === 409) await inspect(row.id);
    }
  }
  async function correct(row: Remote) {
    try {
      const files: File[] = [];
      for (let i = 0; i < row.files.length; i++)
        files.push(await attachment(token, row, i));
      if (await get(prefix + row.client_uuid))
        return msg("Un brouillon existe déjà");
      save({
        ...fresh(),
        id: row.client_uuid,
        v: row.answers,
        files,
        base: { id: row.id, version: row.version },
      });
      view(undefined);
    } catch (e) {
      handle(e);
    }
  }
  function compare(row: Remote) {
    return (
      <>
        <h2>
          {row.number} · {row.state}
        </h2>
        <Summary r={{ ...fresh(), v: row.answers }} />
        {may("files") &&
          row.files.map((f, i) => (
            <button
              key={i}
              onClick={async () => {
                try {
                  const file = await attachment(token, row, i);
                  const a = document.createElement("a");
                  a.download = f.name;
                  a.href = URL.createObjectURL(file);
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
                } catch (e) {
                  handle(e);
                }
              }}
            >
              {f.name}
            </button>
          ))}
      </>
    );
  }
  return (
    <>
      <aside>
        <strong>SIR Distribution</strong>
        <span>Senelec</span>
        <button
          className="active"
          onClick={() => {
            view(undefined);
            if (edit) close();
          }}
        >
          Interventions
        </button>
        <button onClick={refresh} disabled={busy || !!edit}>
          <RefreshCw />
          Synchronisation
        </button>
        <button className="exit" onClick={() => logout()}>
          <LogOut />
          Déconnexion
        </button>
      </aside>
      <header>
        {me.name} · {me.zone}
        <button aria-label="Déconnexion" onClick={() => logout()}>
          <LogOut />
        </button>
      </header>
      <main>
        <p role="status">{busy ? "Synchronisation en cours…" : notice}</p>
        {edit ? (
          <Form connected r={edit} save={save} close={close} />
        ) : detail ? (
          <section>
            <button onClick={() => view(undefined)}>Retour</button>
            {compare(detail)}
            {detail.history?.map((h) => (
              <p key={h.happened_at}>
                {h.happened_at} · {h.actor} · {h.state} {h.comment_text}
              </p>
            ))}
            <div className="row">
              {actions
                .filter(
                  ([op]) =>
                    may(op) &&
                    (
                      {
                        review: ["Transmise"],
                        return: ["Transmise", "En validation"],
                        validate: ["En validation"],
                        archive: ["Validée"],
                      } as Record<string, string[]>
                    )[op].includes(detail.state),
                )
                .map(([op, state]) => (
                  <button
                    className="primary"
                    key={op}
                    onClick={() => decide(detail, state)}
                  >
                    {state}
                  </button>
                ))}
              {may("resubmit") &&
                (!detail.files.length || may("files")) &&
                detail.state === "À corriger" && (
                  <button onClick={() => correct(detail)}>Corriger</button>
                )}
            </div>
          </section>
        ) : (
          <>
            <div className="heading">
              <h1>Interventions</h1>
              <button onClick={refresh} disabled={busy}>
                <RefreshCw />
                Actualiser
              </button>
            </div>
            <div className="row">
              {may("submit") && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => {
                    const d = fresh();
                    d.v[7] = me.zone;
                    save(d);
                  }}
                >
                  <Plus />
                  Nouvelle intervention
                </button>
              )}
            </div>
            {local.map((d) => {
              const other = remote.find((x) => x.client_uuid === d.id);
              return (
                <section key={d.id}>
                  <h2>
                    {d.status} · {d.v[1]}
                  </h2>
                  {d.issue}
                  {d.status === "Conflit" ? (
                    <div className="charts">
                      <div>
                        <h2>Copie locale</h2>
                        <Summary r={d} />
                      </div>
                      <div>
                        {other ? compare(other) : "Actualiser pour comparer"}
                      </div>
                    </div>
                  ) : (
                    d.status !== "En attente" &&
                    may(d.base ? "resubmit" : "submit") && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          save({ ...d, status: "Brouillon", issue: undefined })
                        }
                      >
                        Reprendre
                      </button>
                    )
                  )}
                  {d.status !== "En attente" && (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (
                          confirm("Supprimer uniquement cette copie locale ?")
                        ) {
                          await del(prefix + d.id);
                          await readLocal();
                        }
                      }}
                    >
                      Supprimer la copie locale
                    </button>
                  )}
                </section>
              );
            })}
            <section>
              <h2>Dossiers serveur</h2>
              <div className="row">
                <button onClick={() => filterBy("")}>
                  Tous ({remote.length})
                </button>
                {Array.from(new Set(remote.map((r) => r.state))).map(
                  (state) => (
                    <button
                      key={state}
                      className={filter === state ? "primary" : ""}
                      onClick={() => filterBy(state)}
                    >
                      {state} ({remote.filter((r) => r.state === state).length})
                    </button>
                  ),
                )}
              </div>
              {remote
                .filter((r) => !filter || r.state === filter)
                .map((r) => (
                  <button key={r.id} onClick={() => inspect(r.id)}>
                    {r.number} · {r.state}
                  </button>
                ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
