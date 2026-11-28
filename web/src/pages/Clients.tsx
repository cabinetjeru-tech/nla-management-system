import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FileSpreadsheet, Pencil, Plus, Search } from "lucide-react";
import { useApi } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { date, dateHeure, fcfa, lib, nomClient } from "../lib/format";
import { Badge, Button, Card, Chargement, Erreur, Input, Ligne, Modal, Onglets, PageHeader, StatCard, Table } from "../components/ui";
import { FormClient } from "../components/ClientPicker";
import { useDocuments } from "../components/Document";

export default function Clients() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [nouveau, setNouveau] = useState(false);
  const nav = useNavigate();
  const { peut } = useAuth();
  const { exporter } = useDocuments();
  const { data, error } = useApi<{ total: number; items: any[] }>(`/api/clients?page=${page}&taille=50&q=${encodeURIComponent(q)}`);
  return (
    <div>
      <PageHeader titre="Clients" sousTitre="Base centralisée : une seule fiche par client pour les trois activités"
        actions={<>{peut("clients.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setNouveau(true)}>Nouveau client</Button>}<Button variante="secondaire" icone={<FileSpreadsheet className="h-4 w-4" />} onClick={() => exporter("/api/exports/clients")}>Excel</Button></>} />
      <Card sansPadding>
        <div className="border-b p-3"><div className="relative max-w-md"><Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><Input className="pl-9" placeholder="Rechercher par téléphone, nom, code, quartier…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div></div>
        <Erreur erreur={error} />
        <Table lignes={data?.items} cle={(c) => c.id} onClic={(c) => nav(`/clients/${c.id}`)} vide="Aucun client" colonnes={[
          { titre: "Code", rendu: (c) => <span className="font-mono text-xs">{c.code}</span> },
          { titre: "Nom", rendu: (c) => <b>{nomClient(c)}</b> },
          { titre: "Téléphone", rendu: (c) => c.telephone },
          { titre: "Quartier", rendu: (c) => c.quartier ?? "—", masquerMobile: true },
          { titre: "Inscription", rendu: (c) => date(c.dateInscription), masquerMobile: true },
        ]} />
        {data && data.total > 50 && (
          <div className="flex items-center justify-between border-t p-3 text-sm"><span>{data.total} clients</span><div className="flex gap-2"><Button variante="secondaire" disabled={page === 1} onClick={() => setPage(page - 1)}>Précédent</Button><Button variante="secondaire" disabled={page * 50 >= data.total} onClick={() => setPage(page + 1)}>Suivant</Button></div></div>
        )}
      </Card>
      <Modal ouvert={nouveau} titre="Nouveau client" onFermer={() => setNouveau(false)} large>
        <FormClient onEnregistre={(c) => { setNouveau(false); nav(`/clients/${c.id}`); }} />
      </Modal>
    </div>
  );
}

export function FicheClient() {
  const { id } = useParams();
  const { data: c, error, isLoading } = useApi<any>(`/api/clients/${id}`);
  const [onglet, setOnglet] = useState("interventions");
  const [edit, setEdit] = useState(false);
  const nav = useNavigate();
  const { peut } = useAuth();
  const { ouvrirPDF } = useDocuments();
  if (isLoading) return <Chargement />;
  if (error) return <Erreur erreur={error} />;
  return (
    <div className="space-y-4">
      <PageHeader titre={nomClient(c)} sousTitre={`${c.code} • client depuis le ${date(c.dateInscription)}`} actions={peut("clients.gerer") && <Button variante="secondaire" icone={<Pencil className="h-4 w-4" />} onClick={() => setEdit(true)}>Modifier</Button>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card titre="Coordonnées">
          <Ligne label="Téléphone" valeur={<a className="text-nla-700" href={`tel:${c.telephone}`}>{c.telephone}</a>} />
          {c.telephone2 && <Ligne label="Autre téléphone" valeur={c.telephone2} />}
          <Ligne label="Quartier" valeur={c.quartier ?? "—"} />
          <Ligne label="Adresse" valeur={c.adresse ?? "—"} />
          <Ligne label="Point de repère" valeur={c.pointRepere ?? "—"} />
          <Ligne label="GPS" valeur={c.latitude ? `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}` : "Non renseigné"} />
          {c.observations && <p className="mt-2 rounded bg-gray-50 p-2 text-sm">{c.observations}</p>}
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:col-span-2">
          <StatCard titre="Total payé" valeur={fcfa(c.resume.totalPaye)} />
          <StatCard titre="Reste dû (dettes)" valeur={fcfa(c.resume.soldeDu)} accent={c.resume.soldeDu > 0 ? "rouge" : "vert"} />
          <StatCard titre="Interventions mobiles" valeur={c.interventions.length} accent="gris" />
          <StatCard titre="Commandes au siège / achats" valeur={`${c.commandes.length} / ${c.ventes.length}`} accent="gris" />
        </div>
      </div>
      <Card sansPadding>
        <div className="px-3 pt-2"><Onglets actif={onglet} onChange={setOnglet} onglets={[{ id: "interventions", label: "Interventions" }, { id: "commandes", label: "Commandes siège" }, { id: "ventes", label: "Achats" }, { id: "paiements", label: "Paiements" }, { id: "reclamations", label: "Réclamations" }]} /></div>
        {onglet === "interventions" && <Table lignes={c.interventions} cle={(x: any) => x.id} onClic={(x: any) => nav(`/interventions/${x.id}`)} colonnes={[{ titre: "N°", rendu: (x: any) => x.numero }, { titre: "Date", rendu: (x: any) => date(x.dateDemande) }, { titre: "Statut", rendu: (x: any) => <Badge statut={x.statut} /> }, { titre: "Total", rendu: (x: any) => fcfa(x.montantTotal) }, { titre: "Reste", rendu: (x: any) => fcfa(x.montantTotal - x.montantPaye) }]} />}
        {onglet === "commandes" && <Table lignes={c.commandes} cle={(x: any) => x.id} onClic={(x: any) => nav(`/commandes/${x.id}`)} colonnes={[{ titre: "N°", rendu: (x: any) => x.numero }, { titre: "Ticket", rendu: (x: any) => x.ticket }, { titre: "Dépôt", rendu: (x: any) => date(x.dateDepot) }, { titre: "Statut", rendu: (x: any) => <Badge statut={x.statut} /> }, { titre: "Total", rendu: (x: any) => fcfa(x.montantTotal) }, { titre: "Reste", rendu: (x: any) => fcfa(x.montantTotal - x.montantPaye) }]} />}
        {onglet === "ventes" && <Table lignes={c.ventes} cle={(x: any) => x.id} onClic={(x: any) => nav(`/ventes/${x.id}`)} colonnes={[{ titre: "N°", rendu: (x: any) => x.numero }, { titre: "Date", rendu: (x: any) => date(x.date) }, { titre: "Statut", rendu: (x: any) => <Badge statut={x.statut} /> }, { titre: "Total", rendu: (x: any) => fcfa(x.montantTotal) }, { titre: "Reste", rendu: (x: any) => fcfa(x.montantTotal - x.montantPaye) }]} />}
        {onglet === "paiements" && <Table lignes={c.paiements} cle={(x: any) => x.id} onClic={(x: any) => ouvrirPDF(`/api/documents/recu/${x.id}`, "Reçu " + x.numeroRecu)} colonnes={[{ titre: "Reçu", rendu: (x: any) => x.numeroRecu }, { titre: "Date", rendu: (x: any) => dateHeure(x.date) }, { titre: "Activité", rendu: (x: any) => lib(x.activite) }, { titre: "Mode", rendu: (x: any) => lib(x.mode) }, { titre: "Montant", rendu: (x: any) => <b>{fcfa(x.montant)}</b> }]} />}
        {onglet === "reclamations" && <Table lignes={c.reclamations} cle={(x: any) => x.id} onClic={() => nav("/reclamations")} colonnes={[{ titre: "N°", rendu: (x: any) => x.numero }, { titre: "Date", rendu: (x: any) => date(x.date) }, { titre: "Nature", rendu: (x: any) => x.nature }, { titre: "Statut", rendu: (x: any) => <Badge statut={x.statut} /> }]} />}
      </Card>
      <Modal ouvert={edit} titre="Modifier le client" onFermer={() => setEdit(false)} large><FormClient initial={c} onEnregistre={() => setEdit(false)} /></Modal>
    </div>
  );
}
