import { useState } from "react";
import { FileText, Plus, Trash2 } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { post } from "../lib/api";
import { date, fcfa, lib, nomClient } from "../lib/format";
import { Button, Card, Field, Input, Modal, PageHeader, Select, Table, Textarea } from "../components/ui";
import ClientPicker, { type ClientMin } from "../components/ClientPicker";
import { useDocuments } from "../components/Document";

export default function Devis() {
  const { data } = useApi<any[]>("/api/devis");
  const { ouvrirPDF } = useDocuments();
  const [ouvert, setOuvert] = useState(false);
  const [client, setClient] = useState<ClientMin | null>(null);
  const [f, setF] = useState({ activite: "MOBILE", objet: "", validiteJours: "15", observations: "" });
  const [lignes, setLignes] = useState([{ designation: "", quantite: "1", prixUnitaire: "" }]);
  const total = lignes.reduce((s, l) => s + Number(l.quantite || 0) * Number(l.prixUnitaire || 0), 0);
  const creer = useAction(() => post("/api/devis", { clientId: client?.id, ...f, validiteJours: Number(f.validiteJours), lignes: lignes.filter((l) => l.designation).map((l) => ({ designation: l.designation, quantite: Number(l.quantite), prixUnitaire: Number(l.prixUnitaire) })) }),
    { succes: (r: any) => `Devis ${r.numero} créé`, onSuccess: (r: any) => { setOuvert(false); ouvrirPDF(`/api/documents/devis/${r.id}`, "Devis"); } });
  const statut = useAction(({ id, s }: { id: string; s: string }) => post(`/api/devis/${id}/statut`, { statut: s }), { succes: "Statut mis à jour" });
  return (
    <div>
      <PageHeader titre="Devis" sousTitre="Textiles lourds, prestations spéciales, matériels" actions={<Button icone={<Plus className="h-4 w-4" />} onClick={() => setOuvert(true)}>Nouveau devis</Button>} />
      <Card sansPadding>
        <Table lignes={data} cle={(d) => d.id} vide="Aucun devis" colonnes={[
          { titre: "N°", rendu: (d) => <b>{d.numero}</b> }, { titre: "Date", rendu: (d) => date(d.date) }, { titre: "Client", rendu: (d) => nomClient(d.client) },
          { titre: "Objet", rendu: (d) => d.objet, masquerMobile: true }, { titre: "Montant", rendu: (d) => fcfa(d.montantTotal) },
          { titre: "Statut", rendu: (d) => <Select className="w-32 py-1" value={d.statut} onChange={(e) => statut.mutate({ id: d.id, s: e.target.value })} options={["BROUILLON", "ENVOYE", "ACCEPTE", "REFUSE"].map((s) => ({ value: s, label: lib(s) }))} /> },
          { titre: "", rendu: (d) => <Button variante="fantome" className="px-2 py-1" onClick={() => ouvrirPDF(`/api/documents/devis/${d.id}`, "Devis " + d.numero)}><FileText className="h-4 w-4" /></Button> },
        ]} />
      </Card>
      <Modal ouvert={ouvert} titre="Nouveau devis" large onFermer={() => setOuvert(false)} pied={<><span className="mr-auto self-center font-bold">Total : {fcfa(total)}</span><Button disabled={!client || !f.objet} chargement={creer.isPending} onClick={() => creer.mutate(undefined)}>Créer et imprimer</Button></>}>
        <div className="space-y-3">
          <Field label="Client"><ClientPicker valeur={client} onChange={setClient} /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Activité"><Select value={f.activite} onChange={(e) => setF({ ...f, activite: e.target.value })} options={["MOBILE", "SIEGE", "COMMERCE"].map((a) => ({ value: a, label: lib(a) }))} /></Field>
            <Field label="Objet" className="sm:col-span-2"><Input value={f.objet} onChange={(e) => setF({ ...f, objet: e.target.value })} placeholder="Lavage de couettes et rideaux…" /></Field>
          </div>
          {lignes.map((l, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <Input className="col-span-12 sm:col-span-6" placeholder="Désignation" value={l.designation} onChange={(e) => setLignes(lignes.map((x, j) => j === i ? { ...x, designation: e.target.value } : x))} />
              <Input className="col-span-4 sm:col-span-2" type="number" placeholder="Qté" value={l.quantite} onChange={(e) => setLignes(lignes.map((x, j) => j === i ? { ...x, quantite: e.target.value } : x))} />
              <Input className="col-span-6 sm:col-span-3" type="number" placeholder="Prix unitaire" value={l.prixUnitaire} onChange={(e) => setLignes(lignes.map((x, j) => j === i ? { ...x, prixUnitaire: e.target.value } : x))} />
              <button className="col-span-2 text-red-600 sm:col-span-1" onClick={() => setLignes(lignes.filter((_, j) => j !== i))} aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          <Button variante="secondaire" icone={<Plus className="h-4 w-4" />} onClick={() => setLignes([...lignes, { designation: "", quantite: "1", prixUnitaire: "" }])}>Ligne</Button>
          <div className="grid gap-3 sm:grid-cols-3"><Field label="Validité (jours)"><Input type="number" value={f.validiteJours} onChange={(e) => setF({ ...f, validiteJours: e.target.value })} /></Field><Field label="Observations" className="sm:col-span-2"><Textarea value={f.observations} onChange={(e) => setF({ ...f, observations: e.target.value })} /></Field></div>
        </div>
      </Modal>
    </div>
  );
}
