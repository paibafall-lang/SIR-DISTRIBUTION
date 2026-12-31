const byId = (id) => document.getElementById(id);
const base = new URL("v1/", location.href);
byId("base").textContent = base.href;
let active;
function clearResult() {
  active?.abort();
  byId("response").textContent = "";
  byId("status").textContent = "";
}
async function run() {
  clearResult();
  const path = byId("route").value;
  const headers = { Accept: "application/json" };
  if (path !== "health") {
    const token = byId("token").value.trim();
    if (!token) {
      byId("status").textContent = "Saisissez un jeton pour cet appel.";
      return;
    }
    headers.Authorization = "Bearer " + token;
  }
  const controller = (active = new AbortController());
  try {
    const r = await fetch(new URL(path, base), {
      headers,
      redirect: "error",
      cache: "no-store",
      signal: controller.signal,
    });
    const result = await r.json();
    if (controller.signal.aborted) return;
    byId("status").textContent = "GET /" + path + " · HTTP " + r.status;
    byId("response").textContent = JSON.stringify(result, null, 2);
  } catch {
    if (!controller.signal.aborted)
      byId("status").textContent = "Service inaccessible ou réponse non JSON.";
  }
}
byId("route").onchange = clearResult;
byId("run").onclick = run;
byId("clear").onclick = () => {
  clearResult();
  byId("token").value = "";
};
window.addEventListener("pagehide", byId("clear").onclick);
run();
