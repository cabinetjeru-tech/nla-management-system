import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, UserPlus, X } from "lucide-react";
import { api, post } from "../lib/api";
import { Button, Field, Input, Textarea, useToast } from "./ui";

export interface ClientMin { id: string; code: string; nom: string; prenom: string | null; telephone: string; quartier: string | null; adresse: string | null; pointRepere: string | null; latitude?: number | null; longitude?: number | null }

export function FormClient({ initial, onEnregistre, onAnnuler }: { initial?: Partial<ClientMin> & { observations?: string | null; telephone2?: string | null }; onEnregistre: (c: ClientMin) => void; onAnnuler?: () => void }) {
  const [f, setF] = useState({ nom: "", prenom: "", telephone: "", telephone2: "", quartier: "", adresse: "", pointRepere: "", observations: "", ...Object.fromEntries(Object.entries(initial ?? {}).map(([k, v]) => [k, v ?? ""])) } as Record<string, string>);
  const [load, setLoad] = useState(false);
  const { notifier } = useToast();
  const qc = useQueryClient();
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setLoad(true);
    try {
      const body = { nom: f.nom, prenom: f.prenom, telephone: f.telephone, telephone2: f.telephone2, quartier: f.quartier, adresse: f.adresse, pointRepere: f.pointRepere, observations: f.observations };
      const c = initial?.id ? await api(`/api/clients/${initial.id}`, { method: "PUT", body }) : await post("/api/clients", body);
      notifier(initial?.id ? "Client modifié" : `Client ${c.code} enregistré`);
      qc.invalidateQueries();
      onEnregistre(c);
    } catch (e) { notifier((e as Error).message, "erreur"); } finally { setLoad(false); }
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nom *"><Input value={f.nom} onChange={set("nom")} /></Field>
      <Field label="Prénom"><Input value={f.prenom} onChange={set("prenom")} /></Field>
      <Field label="Téléphone *" aide="Ex. 70 12 34 56 (l'indicatif +226 est ajouté)"><Input inputMode="tel" value={f.telephone} onChange={set("telephone")} /></Field>
      <Field label="Autre téléphone"><Input inputMode="tel" value={f.telephone2} onChange={set("telephone2")} /></Field>
      <Field label="Quartier"><Input value={f.quartier} onChange={set("quartier")} /></Field>
      <Field label="Adresse"><Input value={f.adresse} onChange={set("adresse")} /></Field>
      <Field label="Point de repère" className="sm:col-span-2"><Input value={f.pointRepere} onChange={set("pointRepere")} /></Field>
      <Field label="Observations" className="sm:col-span-2"><Textarea value={f.observations} onChange={set("observations")} /></Field>
      <div className="flex gap-2 sm:col-span-2"><Button onClick={save} chargement={load}>Enregistrer le client</Button>{onAnnuler && <Button variante="fantome" onClick={onAnnuler}>Annuler</Button>}</div>
    </div>
  );
}

/** Recherche rapide d'un client par téléphone ou nom, avec création à la volée */
export default function ClientPicker({ valeur, onChange }: { valeur: ClientMin | null; onChange: (c: ClientMin | null) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ClientMin[]>([]);
  const [creer, setCreer] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return; }
    const t = setTimeout(() => api<{ items: ClientMin[] }>(`/api/clients?taille=8&q=${encodeURIComponent(q)}`).then((r) => setRes(r.items)).catch(() => setRes([])), 250);
    return () => clearTimeout(t);
  }, [q]);

  if (valeur) return (
    <div className="flex items-center justify-between rounded-lg border border-nla-200 bg-nla-50 px-3 py-2">
      <div><div className="font-semibold text-nla-900">{valeur.prenom} {valeur.nom} <span className="text-xs text-gray-500">({valeur.code})</span></div><div className="text-xs text-gray-600">{valeur.telephone} {valeur.quartier && `• ${valeur.quartier}`}</div></div>
      <button onClick={() => onChange(null)} className="rounded p-1 hover:bg-white" aria-label="Changer de client"><X className="h-4 w-4" /></button>
    </div>
  );
  if (creer) return <div className="rounded-lg border border-dashed border-nla-200 p-3"><FormClient initial={/^[\d\s+]+$/.test(q) ? { telephone: q } : { nom: q }} onEnregistre={(c) => { onChange(c); setCreer(false); }} onAnnuler={() => setCreer(false)} /></div>;
  return (
    <div className="relative">
      <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><Input className="pl-9" placeholder="Téléphone ou nom du client…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {(res.length > 0 || q.length >= 2) && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border bg-white shadow-lg">
          {res.map((c) => (
            <button key={c.id} type="button" onClick={() => { onChange(c); setQ(""); }} className="block w-full border-b px-3 py-2 text-left text-sm hover:bg-nla-50">
              <b>{c.prenom} {c.nom}</b> <span className="text-gray-500">{c.telephone}</span> {c.quartier && <span className="text-xs text-gray-400">• {c.quartier}</span>}
            </button>
          ))}
          <button type="button" onClick={() => setCreer(true)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold text-nla-700 hover:bg-nla-50"><UserPlus className="h-4 w-4" />Nouveau client{q && ` « ${q} »`}</button>
        </div>
      )}
    </div>
  );
}
