import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Pencil, Plus } from "lucide-react";
import { useApi, useAction, usePeriode } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post, put } from "../lib/api";
import { date, dateHeure, fcfa, lib } from "../lib/format";
import { Badge, Button, Card, Chargement, Erreur, Field, FiltrePeriode, Input, Ligne, Modal, PageHeader, Select, StatCard, Table, Textarea } from "../components/ui";

function FormEmploye({ e, onFermer }: { e: any; onFermer: () => void }) {
  const { peut } = useAuth();
  const [f, setF] = useState({ ...e, dateRecrutement: e.dateRecrutement ? e.dateRecrutement.slice(0, 10) : "" });
  const save = useAction(() => {
    const b = { nom: f.nom, prenom: f.prenom, telephone: f.telephone, adresse: f.adresse, fonction: f.fonction, dateRecrutement: f.dateRecrutement || null, typeContrat: f.typeContrat, statut: f.statut, estAgentMobile: f.estAgentMobile, zoneIntervention: f.zoneIntervention, planning: f.planning, ...(peut("employes.salaires") ? { salaire: Number(f.salaire || 0), tauxCommission: Number(f.tauxCommission || 0) } : {}) };
    return e.id ? put(`/api/employes/${e.id}`, b) : post("/api/employes", b);
  }, { succes: "Fiche enregistrée", onSuccess: onFermer });
  const s = (k: string) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nom"><Input value={f.nom} onChange={s("nom")} /></Field>
      <Field label="Prénom"><Input value={f.prenom} onChange={s("prenom")} /></Field>
      <Field label="Téléphone"><Input value={f.telephone ?? ""} onChange={s("telephone")} /></Field>
      <Field label="Adresse"><Input value={f.adresse ?? ""} onChange={s("adresse")} /></Field>
      <Field label="Fonction"><Input value={f.fonction} onChange={s("fonction")} placeholder="Agent mobile, repasseur, caissier…" /></Field>
      <Field label="Date de recrutement"><Input type="date" value={f.dateRecrutement} onChange={s("dateRecrutement")} /></Field>
      <Field label="Type de contrat"><Input value={f.typeContrat ?? ""} onChange={s("typeContrat")} placeholder="CDI, CDD, stage, journalier…" /></Field>
      <Field label="Statut"><Select value={f.statut} onChange={s("statut")} options={["ACTIF", "SUSPENDU", "PARTI"].map((x) => ({ value: x, label: lib(x) }))} /></Field>
      {peut("employes.salaires") && <><Field label="Salaire mensuel (FCFA)"><Input type="number" value={f.salaire ?? 0} onChange={s("salaire")} /></Field><Field label="Commission sur interventions (%)"><Input type="number" step="0.5" value={f.tauxCommission ?? 0} onChange={s("tauxCommission")} /></Field></>}
      <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" checked={f.estAgentMobile} onChange={(ev) => setF({ ...f, estAgentMobile: ev.target.checked })} />Agent mobile (tricycle)</label>
      {f.estAgentMobile && <><Field label="Zone d'intervention"><Input value={f.zoneIntervention ?? ""} onChange={s("zoneIntervention")} /></Field><Field label="Planning"><Textarea value={f.planning ?? ""} onChange={s("planning")} placeholder="Lun–Ven 7h–15h…" /></Field></>}
      <div className="sm:col-span-2"><Button chargement={save.isPending} onClick={() => save.mutate(undefined)}>Enregistrer</Button></div>
    </div>
  );
}

export default function Personnel() {
  const { peut } = useAuth();
  const [tous, setTous] = useState(false);
  const { data } = useApi<any[]>(`/api/employes${tous ? "?tous=1" : ""}`);
  const [e, setE] = useState<any | null>(null);
  const nav = useNavigate();
  return (
    <div>
      <PageHeader titre="Personnel & agents" actions={peut("employes.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setE({ nom: "", prenom: "", fonction: "", statut: "ACTIF", estAgentMobile: false })}>Nouvel employé</Button>} />
      <Card sansPadding>
        <div className="border-b p-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tous} onChange={(x) => setTous(x.target.checked)} />Inclure les anciens employés</label></div>
        <Table lignes={data} cle={(x) => x.id} onClic={(x) => nav(`/personnel/${x.id}`)} vide="Aucun employé" colonnes={[
          { titre: "Code", rendu: (x) => <span className="font-mono text-xs">{x.code}</span> }, { titre: "Nom", rendu: (x) => <b>{x.prenom} {x.nom}</b> },
          { titre: "Fonction", rendu: (x) => <span>{x.fonction} {x.estAgentMobile && <Badge texte="Mobile" couleur="gold" />}</span> },
          { titre: "Téléphone", rendu: (x) => x.telephone ?? "—", masquerMobile: true },
          { titre: "Tricycle", rendu: (x) => x.tricycles?.map((t: any) => t.code).join(", ") || "—", masquerMobile: true },
          { titre: "Compte", rendu: (x) => x.utilisateur?.identifiant ?? <span className="text-gray-400">—</span>, masquerMobile: true },
          ...(peut("employes.salaires") ? [{ titre: "Salaire", rendu: (x: any) => fcfa(x.salaire), masquerMobile: true }] : []),
          { titre: "Statut", rendu: (x) => <Badge statut={x.statut} /> },
        ]} />
      </Card>
      <Modal ouvert={!!e} titre="Nouvel employé" large onFermer={() => setE(null)}>{e && <FormEmploye e={e} onFermer={() => setE(null)} />}</Modal>
    </div>
  );
}

export function FicheEmploye() {
  const { id } = useParams();
  const { peut } = useAuth();
  const p = usePeriode(30);
  const { data: e, error, isLoading } = useApi<any>(`/api/employes/${id}?${p.qs}`);
  const [edit, setEdit] = useState(false);
  const nav = useNavigate();
  const payer = useAction((cid: string) => post(`/api/commissions/${cid}/payer`), { succes: "Commission marquée payée" });
  if (isLoading) return <Chargement />;
  if (error) return <Erreur erreur={error} />;
  return (
    <div className="space-y-4">
      <PageHeader titre={`${e.prenom} ${e.nom}`} sousTitre={`${e.code} • ${e.fonction}`} actions={<><Badge statut={e.statut} />{peut("employes.gerer") && <Button variante="secondaire" icone={<Pencil className="h-4 w-4" />} onClick={() => setEdit(true)}>Modifier</Button>}</>} />
      <FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard titre="Interventions réalisées" valeur={e.performance.interventionsRealisees} />
        <StatCard titre="Recettes générées" valeur={fcfa(e.performance.recettesGenerees)} accent="or" />
        <StatCard titre="Vêtements lavés" valeur={e.performance.vetementsLaves} accent="bleu" />
        <StatCard titre="Commandes siège suivies" valeur={e.performance.commandesSiege} accent="gris" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card titre="Fiche">
          <Ligne label="Téléphone" valeur={e.telephone ?? "—"} /><Ligne label="Adresse" valeur={e.adresse ?? "—"} />
          <Ligne label="Recrutement" valeur={date(e.dateRecrutement)} /><Ligne label="Contrat" valeur={e.typeContrat ?? "—"} />
          {e.salaire !== null && <Ligne label="Salaire" valeur={fcfa(e.salaire)} />}
          {e.tauxCommission !== null && <Ligne label="Commission" valeur={`${e.tauxCommission} %`} />}
          <Ligne label="Compte utilisateur" valeur={e.utilisateur?.identifiant ?? "—"} />
          {e.estAgentMobile && <><Ligne label="Tricycle(s)" valeur={e.tricycles.map((t: any) => t.code).join(", ") || "—"} /><Ligne label="Zone" valeur={e.zoneIntervention ?? "—"} />{e.planning && <p className="mt-2 whitespace-pre-line rounded bg-gray-50 p-2 text-sm">{e.planning}</p>}</>}
        </Card>
        <Card titre="Historique des prestations" className="lg:col-span-2" sansPadding>
          <Table lignes={e.interventions} cle={(x: any) => x.id} onClic={(x: any) => nav(`/interventions/${x.id}`)} vide="Aucune intervention sur la période" colonnes={[
            { titre: "N°", rendu: (x: any) => x.numero }, { titre: "Date", rendu: (x: any) => dateHeure(x.dateDemande) }, { titre: "Client", rendu: (x: any) => `${x.client.prenom ?? ""} ${x.client.nom}` },
            { titre: "Quartier", rendu: (x: any) => x.quartier ?? "—", masquerMobile: true }, { titre: "Statut", rendu: (x: any) => <Badge statut={x.statut} /> }, { titre: "Montant", rendu: (x: any) => fcfa(x.montantTotal) },
          ]} />
        </Card>
      </div>
      {e.commissions.length > 0 && (
        <Card titre="Commissions" sansPadding>
          <Table lignes={e.commissions} cle={(x: any) => x.id} colonnes={[{ titre: "Date", rendu: (x: any) => date(x.date) }, { titre: "Base", rendu: (x: any) => fcfa(x.base) }, { titre: "Taux", rendu: (x: any) => `${x.taux} %` }, { titre: "Montant", rendu: (x: any) => <b>{fcfa(x.montant)}</b> }, { titre: "Statut", rendu: (x: any) => <Badge statut={x.statut} /> }, { titre: "", rendu: (x: any) => x.statut === "DUE" && <Button variante="secondaire" className="py-1" onClick={() => payer.mutate(x.id)}>Marquer payée</Button> }]} />
        </Card>
      )}
      <Modal ouvert={edit} titre="Modifier la fiche" large onFermer={() => setEdit(false)}><FormEmploye e={e} onFermer={() => setEdit(false)} /></Modal>
    </div>
  );
}
