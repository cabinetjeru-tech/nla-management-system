import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileSpreadsheet, MapPin, Phone, Plus, Search } from "lucide-react";
import { useApi, useAction, usePeriode } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post } from "../lib/api";
import { dateHeure, fcfa, lib, nomClient, pourInputDateTime } from "../lib/format";
import { Badge, Button, Card, Erreur, Field, FiltrePeriode, Input, Modal, PageHeader, Select, Table, Textarea } from "../components/ui";
import ClientPicker, { type ClientMin } from "../components/ClientPicker";
import { useDocuments } from "../components/Document";

export const STATUTS_INT = ["NOUVELLE_DEMANDE", "A_CONFIRMER", "CONFIRMEE", "AGENT_AFFECTE", "EN_DEPLACEMENT", "ARRIVE_CHEZ_CLIENT", "LAVAGE_EN_COURS", "LAVAGE_TERMINE", "PAIEMENT_EFFECTUE", "CLOTUREE", "ANNULEE"];

export function NouvelleIntervention({ ouvert, onFermer }: { ouvert: boolean; onFermer: () => void }) {
  const [client, setClient] = useState<ClientMin | null>(null);
  const [f, setF] = useState<Record<string, string>>({ statut: "NOUVELLE_DEMANDE" });
  const agents = useApi<any[]>(ouvert ? "/api/employes?mobiles=1" : null);
  const tricycles = useApi<any[]>(ouvert ? "/api/tricycles" : null);
  const nav = useNavigate();
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const creer = useAction(() => post("/api/interventions", {
    clientId: client?.id, quartier: f.quartier || undefined, adresse: f.adresse || undefined, pointRepere: f.pointRepere || undefined,
    dateSouhaitee: f.dateSouhaitee || null, nbVetementsEstime: f.nbVetementsEstime ? Number(f.nbVetementsEstime) : null,
    observations: f.observations, agentId: f.agentId || null, tricycleId: f.tricycleId || null, statut: f.statut,
  }), { succes: (r: any) => `Intervention ${r.numero} enregistrée`, onSuccess: (r: any) => { onFermer(); setClient(null); setF({ statut: "NOUVELLE_DEMANDE" }); nav(`/interventions/${r.id}`); } });
  const choisirAgent = (id: string) => {
    const t = tricycles.data?.find((x) => x.agentResponsableId === id);
    setF({ ...f, agentId: id, tricycleId: f.tricycleId || t?.id || "" });
  };
  return (
    <Modal ouvert={ouvert} titre="Nouvelle demande d'intervention" onFermer={onFermer} large pied={<Button onClick={() => creer.mutate(undefined)} chargement={creer.isPending} disabled={!client}>Enregistrer la demande</Button>}>
      <div className="space-y-4">
        <Field label="Client (appelant)"><ClientPicker valeur={client} onChange={(c) => { setClient(c); setF({ ...f, quartier: c?.quartier ?? "", adresse: c?.adresse ?? "", pointRepere: c?.pointRepere ?? "" }); }} /></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Quartier"><Input value={f.quartier ?? ""} onChange={set("quartier")} /></Field>
          <Field label="Adresse précise"><Input value={f.adresse ?? ""} onChange={set("adresse")} /></Field>
          <Field label="Point de repère"><Input value={f.pointRepere ?? ""} onChange={set("pointRepere")} /></Field>
          <Field label="Date et heure souhaitées"><Input type="datetime-local" value={f.dateSouhaitee ?? pourInputDateTime(null)} onChange={set("dateSouhaitee")} /></Field>
          <Field label="Nombre estimé de vêtements"><Input type="number" min={0} value={f.nbVetementsEstime ?? ""} onChange={set("nbVetementsEstime")} /></Field>
          <Field label="Statut initial"><Select value={f.statut} onChange={set("statut")} options={[{ value: "NOUVELLE_DEMANDE", label: "Nouvelle demande" }, { value: "A_CONFIRMER", label: "À confirmer" }, { value: "CONFIRMEE", label: "Confirmée" }]} /></Field>
          <Field label="Agent affecté"><Select vide="— Plus tard —" value={f.agentId ?? ""} onChange={(e) => choisirAgent(e.target.value)} options={(agents.data ?? []).filter((a) => a.statut === "ACTIF").map((a) => ({ value: a.id, label: `${a.prenom} ${a.nom}` }))} /></Field>
          <Field label="Tricycle"><Select vide="— Aucun —" value={f.tricycleId ?? ""} onChange={set("tricycleId")} options={(tricycles.data ?? []).filter((t) => t.etat === "OPERATIONNEL").map((t) => ({ value: t.id, label: `${t.code} – ${t.nom}` }))} /></Field>
        </div>
        <Field label="Observations"><Textarea value={f.observations ?? ""} onChange={set("observations")} /></Field>
        <p className="text-xs text-gray-500">Tarif : vêtement ordinaire au prix configuré ; textiles lourds (couettes, draps, rideaux, tapis…) au prix négocié lors du compte rendu. L'eau est fournie par le client.</p>
      </div>
    </Modal>
  );
}

export default function Interventions() {
  const { peut } = useAuth();
  const [sp] = useSearchParams();
  const [statut, setStatut] = useState(sp.get("filtre") === "a_traiter" ? "NOUVELLE_DEMANDE,A_CONFIRMER,CONFIRMEE" : "");
  const [q, setQ] = useState("");
  const [toutes, setToutes] = useState(false);
  const p = usePeriode(30);
  const [nouveau, setNouveau] = useState(false);
  const nav = useNavigate();
  const { exporter } = useDocuments();
  const gestion = peut("interventions.voir_toutes");
  const url = `/api/interventions?taille=200&q=${encodeURIComponent(q)}${statut ? `&statut=${statut}` : ""}${toutes || !gestion ? "" : `&${p.qs}`}${!gestion && !statut ? "&enCours=1" : ""}`;
  const { data, error } = useApi<{ total: number; items: any[] }>(url, { refetchInterval: 30000 });

  return (
    <div>
      <PageHeader titre={gestion ? "Gestion des interventions mobiles" : "Mes interventions"} sousTitre={gestion ? "Lavage à domicile avec le tricycle solaire LAVATOR" : "Interventions qui vous sont attribuées"}
        actions={<>
          {peut("interventions.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setNouveau(true)}>Nouvelle demande</Button>}
          {gestion && <Button variante="secondaire" icone={<FileSpreadsheet className="h-4 w-4" />} onClick={() => exporter(`/api/exports/interventions?${p.qs}`)}>Excel</Button>}
        </>} />
      <Card sansPadding>
        <div className="flex flex-wrap items-end gap-3 border-b p-3">
          <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><Input className="pl-9" placeholder="N°, client, téléphone, quartier…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select className="w-auto" value={statut} onChange={(e) => setStatut(e.target.value)} vide={gestion ? "Tous les statuts" : "En cours"} options={[{ value: "NOUVELLE_DEMANDE,A_CONFIRMER,CONFIRMEE", label: "À traiter / affecter" }, ...STATUTS_INT.map((s) => ({ value: s, label: lib(s) }))]} />
          {gestion && !toutes && <FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} />}
          {gestion && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={toutes} onChange={(e) => setToutes(e.target.checked)} />Toutes les dates</label>}
        </div>
        <Erreur erreur={error} />
        {/* Vue cartes pour téléphone */}
        <div className="divide-y md:hidden">
          {data?.items.map((i) => (
            <button key={i.id} onClick={() => nav(`/interventions/${i.id}`)} className="block w-full p-3 text-left active:bg-nla-50">
              <div className="flex items-center justify-between"><b className="text-nla-800">{i.numero}</b><Badge statut={i.statut} /></div>
              <div className="mt-1 font-semibold">{nomClient(i.client)}</div>
              <div className="flex flex-wrap gap-x-3 text-xs text-gray-600"><span className="flex items-center gap-1"><Phone className="h-3 w-3" />{i.client.telephone}</span><span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{i.quartier ?? "—"}</span></div>
              <div className="mt-1 text-xs text-gray-500">{dateHeure(i.dateSouhaitee ?? i.dateDemande)} {i.agent && `• ${i.agent.prenom} ${i.agent.nom}`} {i.montantTotal > 0 && `• ${fcfa(i.montantTotal)}`}</div>
            </button>
          ))}
          {data && !data.items.length && <div className="p-6 text-center text-sm text-gray-400">Aucune intervention</div>}
        </div>
        <div className="hidden md:block">
          <Table lignes={data?.items} cle={(i) => i.id} onClic={(i) => nav(`/interventions/${i.id}`)} vide="Aucune intervention" colonnes={[
            { titre: "N°", rendu: (i) => <b className="text-nla-800">{i.numero}</b> },
            { titre: "Demande", rendu: (i) => dateHeure(i.dateDemande) },
            { titre: "Client", rendu: (i) => <div>{nomClient(i.client)}<div className="text-xs text-gray-500">{i.client.telephone}</div></div> },
            { titre: "Quartier", rendu: (i) => i.quartier ?? "—" },
            { titre: "Agent / tricycle", rendu: (i) => i.agent ? <div>{i.agent.prenom} {i.agent.nom}<div className="text-xs text-gray-500">{i.tricycle?.code}</div></div> : <span className="text-gray-400">Non affecté</span> },
            { titre: "Statut", rendu: (i) => <Badge statut={i.statut} /> },
            { titre: "Montant", rendu: (i) => i.montantTotal ? <div>{fcfa(i.montantTotal)}{i.montantPaye < i.montantTotal && <div className="text-xs text-red-600">reste {fcfa(i.montantTotal - i.montantPaye)}</div>}</div> : "—", className: "text-right" },
          ]} />
        </div>
        {data && <div className="border-t px-3 py-2 text-xs text-gray-500">{data.total} intervention(s)</div>}
      </Card>
      <NouvelleIntervention ouvert={nouveau} onFermer={() => setNouveau(false)} />
    </div>
  );
}
