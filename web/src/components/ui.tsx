import { createContext, useCallback, useContext, useEffect, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { X, Loader2, CheckCircle2, AlertTriangle, Info, Inbox } from "lucide-react";
import { couleurStatut, lib } from "../lib/format";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variante = "primaire" | "secondaire" | "danger" | "or" | "fantome";
export function Button({ variante = "primaire", chargement, className, children, icone, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; chargement?: boolean; icone?: ReactNode }) {
  const v: Record<Variante, string> = {
    primaire: "bg-nla-700 text-white hover:bg-nla-800 shadow-sm",
    secondaire: "bg-white text-nla-800 border border-nla-200 hover:bg-nla-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
    or: "bg-or-500 text-white hover:bg-or-600 shadow-sm",
    fantome: "text-gray-600 hover:bg-gray-100",
  };
  return (
    <button {...p} disabled={p.disabled || chargement}
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50", v[variante], className)}>
      {chargement ? <Loader2 className="h-4 w-4 animate-spin" /> : icone}
      {children}
    </button>
  );
}

export function Field({ label, children, aide, className }: { label: string; children: ReactNode; aide?: string; className?: string }) {
  return <label className={cx("block", className)}><span className="label">{label}</span>{children}{aide && <span className="mt-1 block text-xs text-gray-500">{aide}</span>}</label>;
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx("input", p.className)} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cx("input", p.className)} />;
export function Select({ options, vide, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; vide?: string }) {
  return <select {...p} className={cx("input", p.className)}>{vide !== undefined && <option value="">{vide}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}

export function Card({ titre, actions, children, className, sansPadding }: { titre?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; sansPadding?: boolean }) {
  return (
    <section className={cx("card", className)}>
      {(titre || actions) && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3"><h3 className="font-semibold text-nla-800">{titre}</h3><div className="flex flex-wrap gap-2">{actions}</div></div>}
      <div className={sansPadding ? "" : "p-4"}>{children}</div>
    </section>
  );
}

export function StatCard({ titre, valeur, icone, sous, accent = "vert" }: { titre: string; valeur: ReactNode; icone?: ReactNode; sous?: ReactNode; accent?: "vert" | "or" | "rouge" | "bleu" | "gris" }) {
  const a = { vert: "bg-nla-50 text-nla-700", or: "bg-amber-50 text-or-600", rouge: "bg-red-50 text-red-600", bleu: "bg-sky-50 text-sky-700", gris: "bg-gray-100 text-gray-600" }[accent];
  return (
    <div className="card flex items-start gap-3 p-4">
      {icone && <div className={cx("rounded-lg p-2.5", a)}>{icone}</div>}
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{titre}</div>
        <div className="mt-0.5 truncate text-xl font-bold text-gray-900">{valeur}</div>
        {sous && <div className="mt-0.5 text-xs text-gray-500">{sous}</div>}
      </div>
    </div>
  );
}

export function Badge({ statut, texte, couleur }: { statut?: string; texte?: string; couleur?: string }) {
  const c = couleur ?? couleurStatut(statut ?? "");
  const m: Record<string, string> = { red: "bg-red-100 text-red-700", green: "bg-nla-100 text-nla-800", gold: "bg-amber-100 text-amber-800", blue: "bg-sky-100 text-sky-800", gray: "bg-gray-100 text-gray-700" };
  return <span className={cx("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", m[c] ?? m.gray)}>{texte ?? lib(statut)}</span>;
}

export function PageHeader({ titre, sousTitre, actions }: { titre: string; sousTitre?: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-xl font-bold text-nla-900 sm:text-2xl">{titre}</h1>{sousTitre && <p className="text-sm text-gray-500">{sousTitre}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

export interface Col<T> { titre: string; rendu: (x: T) => ReactNode; className?: string; masquerMobile?: boolean }
export function Table<T>({ colonnes, lignes, cle, onClic, vide = "Aucun élément" }: { colonnes: Col<T>[]; lignes: T[] | undefined; cle: (x: T) => string; onClic?: (x: T) => void; vide?: string }) {
  if (!lignes) return <Chargement />;
  if (!lignes.length) return <Vide texte={vide} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead><tr>{colonnes.map((c, i) => <th key={i} className={cx("th", c.masquerMobile && "hidden md:table-cell", c.className)}>{c.titre}</th>)}</tr></thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={cle(l)} onClick={onClic ? () => onClic(l) : undefined} className={cx(onClic && "cursor-pointer hover:bg-nla-50/60")}>
              {colonnes.map((c, i) => <td key={i} className={cx("td", c.masquerMobile && "hidden md:table-cell", c.className)}>{c.rendu(l)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Chargement = () => <div className="flex justify-center p-8 text-nla-700"><Loader2 className="h-6 w-6 animate-spin" /></div>;
export const Vide = ({ texte }: { texte: string }) => <div className="flex flex-col items-center gap-2 p-8 text-sm text-gray-400"><Inbox className="h-8 w-8" />{texte}</div>;
export const Erreur = ({ erreur }: { erreur: unknown }) => erreur ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{(erreur as Error).message}</div> : null;

export function Modal({ ouvert, titre, onFermer, children, large, pied }: { ouvert: boolean; titre: string; onFermer: () => void; children: ReactNode; large?: boolean | "xl"; pied?: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    if (ouvert) window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [ouvert, onFermer]);
  if (!ouvert) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className={cx("flex max-h-[95vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl", large === "xl" ? "sm:max-w-6xl" : large ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="text-lg font-bold text-nla-800">{titre}</h2>
          <button onClick={onFermer} className="rounded-lg p-1 text-gray-500 hover:bg-gray-100" aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
        {pied && <div className="flex flex-wrap justify-end gap-2 border-t bg-gray-50 px-5 py-3">{pied}</div>}
      </div>
    </div>
  );
}

// ── Notifications (toasts)
type Toast = { id: number; type: "succes" | "erreur" | "info"; texte: string };
const ToastCtx = createContext<{ notifier: (texte: string, type?: Toast["type"]) => void }>(null as never);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const notifier = useCallback((texte: string, type: Toast["type"] = "succes") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, type, texte }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === "erreur" ? 7000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={{ notifier }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[2000] flex max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={cx("flex items-start gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg", t.type === "succes" ? "bg-nla-700" : t.type === "erreur" ? "bg-red-600" : "bg-gray-800")}>
            {t.type === "succes" ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : t.type === "erreur" ? <AlertTriangle className="h-5 w-5 shrink-0" /> : <Info className="h-5 w-5 shrink-0" />}
            <span>{t.texte}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function Onglets({ onglets, actif, onChange }: { onglets: { id: string; label: string }[]; actif: string; onChange: (id: string) => void }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-gray-200">
      {onglets.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} className={cx("whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold transition", actif === o.id ? "border-nla-700 text-nla-800" : "border-transparent text-gray-500 hover:text-nla-700")}>{o.label}</button>
      ))}
    </div>
  );
}

export function Ligne({ label, valeur }: { label: string; valeur: ReactNode }) {
  return <div className="flex justify-between gap-4 border-b border-dashed border-gray-100 py-1.5 text-sm"><span className="text-gray-500">{label}</span><span className="text-right font-medium text-gray-900">{valeur}</span></div>;
}

export function FiltrePeriode({ debut, fin, onChange }: { debut: string; fin: string; onChange: (d: string, f: string) => void }) {
  const raccourci = (j: number | "mois" | "annee") => {
    const n = new Date(); const f = n.toISOString().slice(0, 10);
    let d: Date;
    if (j === "mois") d = new Date(n.getFullYear(), n.getMonth(), 1);
    else if (j === "annee") d = new Date(n.getFullYear(), 0, 1);
    else d = new Date(n.getTime() - (j - 1) * 86400000);
    const p = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    onChange(p(d), j === 1 ? p(n) : f);
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div><span className="label">Du</span><input type="date" className="input" value={debut} onChange={(e) => onChange(e.target.value, fin)} /></div>
      <div><span className="label">Au</span><input type="date" className="input" value={fin} onChange={(e) => onChange(debut, e.target.value)} /></div>
      <div className="flex gap-1">
        {([[1, "Jour"], [7, "7 j"], ["mois", "Mois"], [30, "30 j"], ["annee", "Année"]] as const).map(([v, l]) => (
          <button key={l} onClick={() => raccourci(v)} className="rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-xs font-semibold text-gray-600 hover:bg-nla-50">{l}</button>
        ))}
      </div>
    </div>
  );
}
