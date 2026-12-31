import React, { useEffect, useState } from "react";
import { get } from "idb-keyval";
import { prepareNetwork } from "./Network";
import type { Report } from "./Form";
import { LockKeyhole, UserRound, Eye, EyeOff, Zap } from "lucide-react";
export type Right = {
  titre: string;
  chemin: string;
  procedure: string;
  idFonctionnalite: number;
};
export type Profile = {
  id: number;
  nom: string;
  login: string;
  admin: number;
  droits: Right[];
};
export type Workspace = {
  account: Profile;
  initial: Report[];
  storageKey: string;
  logout: () => Promise<void>;
};
const activation = new URLSearchParams(location.hash.slice(1)).get(
  "activation",
);
if (location.hash)
  history.replaceState(null, "", location.pathname + location.search);
const signalKey = "sirdd-logout:" + import.meta.env.BASE_URL;
export async function request(action: string, payload: unknown = {}) {
  const response = await fetch(import.meta.env.BASE_URL + "gestion/api.php", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Sirdd": "1" },
    body: JSON.stringify({ action, payload }),
  });
  if (!response.ok) throw Error("Serveur indisponible");
  return response.json();
}
export function Session({
  Dashboard,
}: {
  Dashboard: React.ComponentType<Workspace>;
}) {
  const [profile, setProfile] = useState<Omit<Workspace, "logout"> | null>(
    null,
  );
  const [setup, activate] = useState(Boolean(activation));
  const [busy, wait] = useState(!activation);
  const [message, notify] = useState("");
  const [visible, show] = useState(false);
  const [ready, setReady] = useState(false);
  function close(reason = "") {
    setProfile(null);
    show(false);
    notify(reason);
    wait(false);
    setReady(true);
  }
  async function enter() {
    const session = await request("SESSION");
    if (!session.user) {
      close();
      return;
    }
    const info = await request("LOAD_PROFILE");
    if (!info.success || !info.user) {
      close();
      return;
    }
    const account = { ...info.user, droits: info.droits };
    const storageKey =
      Number(account.id) === 1 ? "sir-v1" : "sir-v1:user:" + account.id;
    const [initial] = await Promise.all([
      Number(account.admin) || account.droits.some((r: Right) => ["Interventions","Cartographie","Rapports"].includes(r.chemin)) ? get<Report[]>(storageKey) : undefined,
      prepareNetwork(),
    ]);
    setProfile({ account, storageKey, initial: initial ?? [] });
    wait(false);
    setReady(true);
  }
  useEffect(() => {
    if (!activation)
      enter().catch(() => close("Connexion au serveur impossible. Réessayez."));
    else setReady(true);
  }, []);
  useEffect(() => {
    if (!profile) return;
    let stopped = false,
      last = Date.now(),
      activity = false;
    function touch() {
      activity = true;
    }
    async function check() {
      try {
        const renew = activity && Date.now() - last > 60000;
        if (renew) {
          last = Date.now();
          activity = false;
        }
        const r = await request(renew ? "TOUCH" : "SESSION");
        if (!stopped && (!r.success || r.user?.id !== profile!.account.id))
          close("Session terminée. Reconnectez-vous.");
        else if (!stopped && (Number(r.user.admin) !== Number(profile!.account.admin) || JSON.stringify(r.droits) !== JSON.stringify(profile!.account.droits))) close("Vos droits ont changé. Reconnectez-vous.");
      } catch {
        if (!stopped) close("Session invérifiable. Reconnectez-vous.");
      }
    }
    function sync(e: StorageEvent) {
      if (e.key === signalKey) close();
    }
    const timer = setInterval(check, 30000);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [profile]);
  async function logout() {
    try {
      const r = await request("LOGOUT");
      if (!r.success) throw Error();
      close();
      localStorage.setItem(signalKey, String(Date.now()));
    } catch {
      close("Déconnexion non confirmée par le serveur. Fermez le navigateur.");
    }
  }
  if (profile) return <Dashboard {...profile} logout={logout} />;
  return (
    <div className="sirAuth">
      <section>
        <div className="sirBrand">
          <Zap fill="currentColor" /> SIR Distribution
        </div>
        {!ready ? (
          <p>Vérification de la session…</p>
        ) : (
          <>
            <h1>{setup ? "Créer le premier administrateur" : "Connexion"}</h1>
            <p>Interventions, essais et administration</p>
            <form
              key={String(setup)}
              onSubmit={async (e) => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.currentTarget));
                if (setup && data.confirmation !== data.motdepasse)
                  return notify("Les mots de passe ne correspondent pas.");
                wait(true);
                notify("");
                try {
                  const r = await request(
                    setup ? "ACTIVATE" : "LOGIN_USER",
                    setup ? { ...data, ticket: activation } : data,
                  );
                  if (!r.success) notify(r.message || "Accès refusé.");
                  else if (setup) {
                    activate(false);
                    show(false);
                    notify("Compte créé. Connectez-vous.");
                  } else await enter();
                } catch {
                  notify(
                    "Impossible de charger la session. Vérifiez votre connexion.",
                  );
                } finally {
                  wait(false);
                }
              }}
            >
              {setup && (
                <label>
                  Nom complet
                  <input name="nom" required />
                </label>
              )}
              <label htmlFor="sir-login">Identifiant local</label>
              <div>
                <UserRound size={19} />
                <input
                  id="sir-login"
                  name="login"
                  required
                  autoComplete="username"
                  maxLength={100}
                />
              </div>
              <label htmlFor="sir-password">Mot de passe</label>
              <div>
                <LockKeyhole size={19} />
                <input
                  id="sir-password"
                  name="motdepasse"
                  type={visible ? "text" : "password"}
                  autoComplete={setup ? "new-password" : "current-password"}
                  minLength={setup ? 12 : 1}
                  required
                />
                <button
                  type="button"
                  aria-label={
                    visible
                      ? "Masquer le mot de passe"
                      : "Afficher le mot de passe"
                  }
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {setup && (
                <label>
                  Confirmer le mot de passe (12 caractères minimum)
                  <input
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    required
                  />
                </label>
              )}
              {message && <p role="status">{message}</p>}
              <button className="primary" disabled={busy}>
                {busy
                  ? "Connexion…"
                  : setup
                    ? "Créer le compte"
                    : "Se connecter"}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
