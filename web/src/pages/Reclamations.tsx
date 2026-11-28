import { useState } from "react";
import { Plus } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { api, post, put } from "../lib/api";
import { date, lib, nomClient } from "../lib/format";
import { Badge, Button, Card, Field, Input, Ligne, Modal, PageHeader, Select, Table, Textarea } from "../components/ui";
import ClientPicker, { type ClientMin } from "../components/ClientPicker";

export default function Reclamations() {
  const { peut } = useAuth();
  const [statut, setStatut] = useState("");
  const { data } = useApi<any[]>(`/api/reclamations${statut ? `?statut=${statut}` : ""}`);
  const agents = useApi<any[]>(peut("reclamations.gerer") ? "/api/employes" : null);
  const [nouv, setNouv] = useState(false);
  const [client, setClient] = useState<ClientMin | null>(null);
  const [hist, setHist] = useState<any>(null);
  const [f, setF] = useState({ nature: "", description: "", lien: "", agentConcerneId: "" });
  const [edit, setEdit] = useState<any | null>(null);
  const choisirClient = async (c: ClientMin | null) => { setClient(c); setHist(c ? await api(`/api/clients/${c.id}`) : null); };
  const creer = useAction(() => {
    const [type, id] = f.lien.split(":");
    return post("/api/reclamations", { clientId: client!.id, nature: f.nature, description: f.description, agentConcerneId: f.agentConcerneId || null, interventionId: type === "i" ? id : null, commandeId: type === "c" ? id : null, venteId: type === "v" ? id : null });
  }, { succes: "Réclamation enregistrée", onSuccess: () => { setNouv(false); setClient(null); setF({ nature: "", description: "", lien: "", agentConcerneId: "" }); } });
  const maj = useAction(() => put(`/api/reclamations/${edit.id}`, { solutionProposee: edit.solutionProposee, decision: edit.decision, statut: edit.statut, agentConcerneId: edit.agentConcerneId || null }), { succes: "Réclamation mise à jour", onSuccess: () => setEdit(null) });
  const liens = hist ? [...hist.interventions.map((x: any) => ({ value: `i:${x.id}`, label: `Intervention ${x.numero} (${date(x.dateDemande)})` })), ...hist.commandes.map((x: any) => ({ value: `c:${x.id}`, label: `Commande ${x.numero} (${date(x.dateDepot)})` })), ...hist.ventes.map((x: any) => ({ value: `v:${x.id}`, label: `Vente ${x.numero} (${date(x.date)})` }))] : [];
  return (
    <div>
      <PageHeader titre="Réclamations & qualité" sousTitre="Historique pour améliorer la qualité des prestations" actions={peut("reclamations.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setNouv(true)}>Nouvelle réclamation</Button>} />
      <Card sansPadding>
        <div className="border-b p-3"><Select className="w-auto" vide="Tous les statuts" value={statut} onChange={(e) => setStatut(e.target.value)} options={["OUVERTE", "EN_COURS", "RESOLUE", "REJETEE"].map((s) => ({ value: s, label: lib(s) }))} /></div>
        <Table lignes={data} cle={(r) => r.id} onClic={(r) => peut("reclamations.gerer") && setEdit({ ...r, agentConcerneId: r.agentConcerneId ?? "" })} vide="Aucune réclamation" colonnes={[
          { titre: "N°", rendu: (r) => <b>{r.numero}</b> }, { titre: "Date", rendu: (r) => date(r.date) }, { titre: "Client", rendu: (r) => nomClient(r.client) },
          { titre: "Concerne", rendu: (r) => r.intervention?.numero ?? r.commande?.numero ?? r.vente?.numero ?? "—", masquerMobile: true },
          { titre: "Nature", rendu: (r) => r.nature }, { titre: "Agent", rendu: (r) => r.agentConcerne ? `${r.agentConcerne.prenom} ${r.agentConcerne.nom}` : "—", masquerMobile: true },
          { titre: "Statut", rendu: (r) => <Badge statut={r.statut} /> },
        ]} />
      </Card>
      <Modal ouvert={nouv} titre="Nouvelle réclamation" large onFermer={() => setNouv(false)} pied={<Button disabled={!client || f.nature.length < 3} chargement={creer.isPending} onClick={() => creer.mutate(undefined)}>Enregistrer</Button>}>
        <div className="space-y-3">
          <Field label="Client"><ClientPicker valeur={client} onChange={choisirClient} /></Field>
          {client && <Field label="Opération concernée"><Select vide="— Aucune en particulier —" value={f.lien} onChange={(e) => setF({ ...f, lien: e.target.value })} options={liens} /></Field>}
          <Field label="Nature du problème"><Input value={f.nature} onChange={(e) => setF({ ...f, nature: e.target.value })} placeholder="Tache persistante, vêtement abîmé, retard, article manquant…" /></Field>
          <Field label="Description"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Agent concerné"><Select vide="—" value={f.agentConcerneId} onChange={(e) => setF({ ...f, agentConcerneId: e.target.value })} options={(agents.data ?? []).map((a) => ({ value: a.id, label: `${a.prenom} ${a.nom}` }))} /></Field>
        </div>
      </Modal>
      <Modal ouvert={!!edit} titre={`Réclamation ${edit?.numero ?? ""}`} large onFermer={() => setEdit(null)} pied={<Button chargement={maj.isPending} onClick={() => maj.mutate(undefined)}>Enregistrer</Button>}>
        {edit && <div className="space-y-3">
          <Ligne label="Client" valeur={`${nomClient(edit.client)} – ${edit.client.telephone}`} />
          <Ligne label="Nature" valeur={edit.nature} />
          {edit.description && <p className="rounded bg-gray-50 p-2 text-sm">{edit.description}</p>}
          <Field label="Agent concerné"><Select vide="—" value={edit.agentConcerneId} onChange={(e) => setEdit({ ...edit, agentConcerneId: e.target.value })} options={(agents.data ?? []).map((a) => ({ value: a.id, label: `${a.prenom} ${a.nom}` }))} /></Field>
          <Field label="Solution proposée"><Textarea value={edit.solutionProposee ?? ""} onChange={(e) => setEdit({ ...edit, solutionProposee: e.target.value })} /></Field>
          <Field label="Décision du responsable"><Textarea value={edit.decision ?? ""} onChange={(e) => setEdit({ ...edit, decision: e.target.value })} /></Field>
          <Field label="Statut"><Select value={edit.statut} onChange={(e) => setEdit({ ...edit, statut: e.target.value })} options={["OUVERTE", "EN_COURS", "RESOLUE", "REJETEE"].map((s) => ({ value: s, label: lib(s) }))} /></Field>
        </div>}
      </Modal>
    </div>
  );
}
