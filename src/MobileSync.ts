import React from "react";
import { request } from "./Session";
import type { Report } from "./Form";
import type { Branch } from "./Network";

export function useMobileSync(access: boolean, page: number) {
  const [reports, setReports] = React.useState<Report[]>([]);
  const [state, setState] = React.useState("");
  const [enabled, setEnabled] = React.useState(false);
  const [lists, setLists] = React.useState<Record<string, string[]>>({});
  const [branches, setBranches] = React.useState<Branch[]>();
  const generation = React.useRef(0);
  const refresh = React.useCallback(async () => {
    if (!access) return;
    const call = ++generation.current;
    try {
      const result = await request("SYNC_READ");
      if (call !== generation.current) return;
      if (!result.success) throw new Error();
      setEnabled(result.enabled);
      if (!result.enabled) return;
      setReports(result.reports);
      setLists(result.lists);
      setBranches(result.branches);
      setState("Mis à jour à " + new Date().toLocaleTimeString("fr"));
    } catch {
      if (call === generation.current)
        setState("Actualisation impossible. Vérifiez la connexion.");
    }
  }, [access]);
  React.useEffect(() => {
    if (!access || ![0, 1, 2, 3, 5, 7, 10, 11].includes(page)) return;
    void refresh();
    const check = () => {
      if (!document.hidden) void refresh();
    };
    const timer = window.setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [access, page, refresh]);
  return { enabled, state, reports, refresh, branches, lists };
}

export async function attachment(id: number, index: number, name: string) {
  try {
    const response = await fetch(import.meta.env.BASE_URL + "gestion/api.php", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Sirdd": "1" },
      body: JSON.stringify({ action: "SYNC_FILE", payload: { id, index } }),
    });
    if (
      !response.ok ||
      !response.headers
        .get("content-type")
        ?.startsWith("application/octet-stream")
    )
      throw Error();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await response.blob());
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch {
    window.alert(
      "Téléchargement impossible. Vérifiez la connexion et vos droits.",
    );
  }
}
