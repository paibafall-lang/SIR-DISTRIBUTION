import React, { useEffect, useState } from "react";

const api = (action, payload) => window.senedis(action, payload);
export function Settings({ page, go }) {
  const [data, set] = useState(null),
    [msg, message] = useState("");
  useEffect(() => {
    api("CANAL", { page }).then((r) =>
      r.success ? set(r.config) : message(r.message),
    );
  }, [page]);
  async function save(e) {
    e.preventDefault();
    const r = await api("CONFIGURER", {
      page,
      ...Object.fromEntries(new FormData(e.target)),
    });
    message(r.message);
    if (r.success) e.target.secret.value = "";
  }
  return (
    <section className="sirTools">
      <button onClick={() => go("PROFIL")}>← Administration</button>
      <h1>Configuration {page}</h1>
      <p>Envois désactivés pendant la migration.</p>
      {data && (
        <form onSubmit={save}>
          {Object.entries({
            serveur: page === "SMS" ? "URL HTTPS" : "Serveur SMTP",
            ...(page === "SMTP" ? { port: "Port" } : {}),
            identifiant: "Identifiant",
            expediteur: "Expéditeur",
            secret: "Secret (vide pour conserver)",
          }).map(([k, v]) => (
            <label key={k}>
              {v}
              <input
                name={k}
                type={k === "secret" ? "password" : "text"}
                defaultValue={data[k] || ""}
                required={k !== "secret"}
              />
            </label>
          ))}
          {page === "SMTP" && (
            <label>
              Protection
              <select name="mode" defaultValue={data.mode || "STARTTLS"}>
                <option>STARTTLS</option>
                <option>TLS</option>
              </select>
            </label>
          )}
          <button>Enregistrer</button>
        </form>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}

export function Tarifs() {
  const [items, update] = useState([]),
    [msg, set] = useState("");
  async function refresh() {
    const r = await api("TARIFS");
    if (r.success) update(r.tarifs);
    else set(r.message);
  }
  useEffect(() => {
    refresh();
  }, []);
  const editor = (item = {}) => (
    <form
      key={item.IDTypeEssais || 0}
      onSubmit={async (e) => {
        e.preventDefault();
        const el = e.currentTarget;
        const r = await api("SAVE_TARIF", {
          id: item.IDTypeEssais,
          ...Object.fromEntries(new FormData(el)),
        });
        set(r.message);
        if (r.success) {
          if (!item.IDTypeEssais) el.reset();
          refresh();
        }
      }}
    >
      <label>
        Type d’essai
        <input required name="designation" defaultValue={item.Designation} />
      </label>
      <label>
        Unité
        <input required name="unite" defaultValue={item.Unites} />
      </label>
      <label>
        Prix unitaire
        <input
          required
          type="number"
          min="0"
          step="0.01"
          name="prix"
          defaultValue={item.PrixUnitaire}
        />
      </label>
      <button>{item.IDTypeEssais ? "Modifier" : "Ajouter"}</button>
    </form>
  );
  return (
    <section className="sirTools">
      <h1>Tarifs des essais</h1>
      <p role="status">{msg}</p>
      {editor()}
      {items.map(editor)}
    </section>
  );
}
