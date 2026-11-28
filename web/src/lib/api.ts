const TOKEN = "nla_token";
export const getToken = () => localStorage.getItem(TOKEN);
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN));

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

let onUnauthorized: () => void = () => {};
export const setOnUnauthorized = (f: () => void) => { onUnauthorized = f; };

export async function api<T = any>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  let r: Response;
  try {
    r = await fetch(url, { method: opts.method ?? "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new ApiError(0, "Serveur injoignable. Vérifiez que l'ordinateur du siège est allumé et que vous êtes sur le même Wi-Fi.");
  }
  if (r.status === 401 && !url.includes("/auth/login")) { onUnauthorized(); }
  const ct = r.headers.get("content-type") ?? "";
  const data = ct.includes("json") ? await r.json() : await r.text();
  if (!r.ok) throw new ApiError(r.status, (data as { erreur?: string })?.erreur ?? `Erreur ${r.status}`);
  return data as T;
}
export const post = <T = any>(url: string, body?: unknown) => api<T>(url, { method: "POST", body: body ?? {} });
export const put = <T = any>(url: string, body?: unknown) => api<T>(url, { method: "PUT", body: body ?? {} });
export const del = <T = any>(url: string) => api<T>(url, { method: "DELETE" });

/** Récupère un fichier protégé (PDF, Excel, sauvegarde) */
export async function fichier(url: string): Promise<{ blob: Blob; nom: string }> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!r.ok) {
    let msg = `Erreur ${r.status}`;
    try { msg = (await r.json()).erreur ?? msg; } catch { /* */ }
    throw new ApiError(r.status, msg);
  }
  const cd = r.headers.get("content-disposition") ?? "";
  const nom = /filename="([^"]+)"/.exec(cd)?.[1] ?? "document";
  return { blob: await r.blob(), nom };
}

export function telecharger(blob: Blob, nom: string) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
export const estMobile = () => /Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768;
