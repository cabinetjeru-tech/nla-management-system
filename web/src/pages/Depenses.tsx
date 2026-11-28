import { useState } from "react";
import { FileSpreadsheet, Plus, Undo2 } from "lucide-react";
import { useApi, useAction, usePeriode } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post } from "../lib/api";
import { CATEGORIES_DEPENSE, date, fcfa, lib, MODES, ymd } from "../lib/format";
import { Badge, Button, Card, Field, FiltrePeriode, Input, Modal, Onglets, PageHeader, Select, StatCard, Table, Textarea } from "../components/ui";
import { useDocuments } from "../components/Document";

const ACTIVITES = ["MOBILE", "SIEGE", "COMMERCE", "GENERAL"];

export default function Depenses() {
  const { peut } = useAuth();
  const p = usePeriode(30);
  const [onglet, setOnglet] = useState("depenses");
  const [cat, setCat] = useState("");
  const [act, setAct] = useState("");
  const dep = useApi<any[]>(`/api/depenses?${p.qs}${cat ? `&categorie=${cat}` : ""}${act ? `&activite=${act}` : ""}`);
  const rec = useApi<any[]>(onglet === "recettes" ? `/api/autres-recettes?${p.qs}` : null);
  const { exporter } = useDocuments();
  const [f, setF] = useState<any | null>(null);
  const [r, setR] = useState<any | null>(null);
  const [annul, setAnnul] = useState<any | null>(null);
  const save = useAction(() => post("/api/depenses", { ...f, montant: Number(f.montant), date: f.date ? new Date(f.date + "T12:00:00").toISOString() : undefined }), { succes: "Dépense enregistrée", onSuccess: () => setF(null) });
  const saveR = useAction(() => post("/api/autres-recettes", { ...r, montant: Number(r.montant), date: r.date ? new Date(r.date + "T12:00:00").toISOString() : undefined }), { succes: "Recette enregistrée", onSuccess: () => setR(null) });
  const annuler = useAction(() => post(`/api/depenses/${annul.id}/annuler`, { motif: annul.motif }), { succes: "Dépense annulée", onSuccess: () => setAnnul(null) });
  const actives = (dep.data ?? []).filter((d) => !d.annule);
  const total = actives.reduce((s, d) => s + d.montant, 0);
  const parAct = ACTIVITES.map((a) => ({ a, v: actives.filter((d) => d.activite === a).reduce((s, d) => s + d.montant, 0) }));
  return (
    <div>
      <PageHeader titre="Dépenses & recettes diverses" sousTitre="L'eau utilisée chez les clients mobiles est fournie par eux : elle n'est jamais comptée en dépense" actions={<>
        {peut("depenses.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setF({ date: ymd(new Date()), categorie: "AUTRES", activite: "GENERAL", montant: "", mode: "ESPECES", beneficiaire: "", description: "", payeeParCaisse: false })}>Nouvelle dépense</Button>}
        {peut("depenses.gerer") && <Button variante="secondaire" icone={<Plus className="h-4 w-4" />} onClick={() => setR({ date: ymd(new Date()), activite: "GENERAL", libelle: "", montant: "", mode: "ESPECES" })}>Recette diverse</Button>}
        <Button variante="secondaire" icone={<FileSpreadsheet className="h-4 w-4" />} onClick={() => exporter(`/api/exports/depenses?${p.qs}`)}>Excel</Button>
      </>} />
      <div className="mb-4"><FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard titre="Total dépenses" valeur={fcfa(total)} accent="rouge" />
        {parAct.map((x) => <StatCard key={x.a} titre={lib(x.a)} valeur={fcfa(x.v)} accent="gris" />)}
      </div>
      <Onglets actif={onglet} onChange={setOnglet} onglets={[{ id: "depenses", label: "Dépenses" }, { id: "recettes", label: "Autres recettes" }]} />
      {onglet === "depenses" ? (
        <Card sansPadding>
          <div className="flex flex-wrap gap-2 border-b p-3">
            <Select className="w-auto" vide="Toutes catégories" value={cat} onChange={(e) => setCat(e.target.value)} options={CATEGORIES_DEPENSE.map((c) => ({ value: c, label: lib(c) }))} />
            <Select className="w-auto" vide="Toutes activités" value={act} onChange={(e) => setAct(e.target.value)} options={ACTIVITES.map((c) => ({ value: c, label: lib(c) }))} />
          </div>
          <Table lignes={dep.data} cle={(d) => d.id} vide="Aucune dépense" colonnes={[
            { titre: "N°", rendu: (d) => <span className="text-xs">{d.numero}</span> }, { titre: "Date", rendu: (d) => date(d.date) },
            { titre: "Catégorie", rendu: (d) => lib(d.categorie) }, { titre: "Activité", rendu: (d) => lib(d.activite), masquerMobile: true },
            { titre: "Description", rendu: (d) => <span className="text-sm">{d.description ?? ""}{d.beneficiaire && <span className="text-gray-500"> • {d.beneficiaire}</span>}</span>, masquerMobile: true },
            { titre: "Mode", rendu: (d) => <span className="text-xs">{lib(d.mode)}{d.caisseId && " (caisse)"}</span>, masquerMobile: true },
            { titre: "Montant", rendu: (d) => <span className={d.annule ? "text-gray-400 line-through" : "font-semibold"}>{fcfa(d.montant)}</span>, className: "text-right" },
            { titre: "", rendu: (d) => d.annule ? <Badge texte="Annulée" couleur="red" /> : peut("depenses.gerer") && <Button variante="fantome" className="px-2 py-1 text-red-600" title="Annuler" onClick={() => setAnnul({ id: d.id, motif: "" })}><Undo2 className="h-4 w-4" /></Button> },
          ]} />
        </Card>
      ) : (
        <Card sansPadding>
          <Table lignes={rec.data} cle={(d) => d.id} vide="Aucune recette diverse" colonnes={[
            { titre: "N°", rendu: (d) => d.numero }, { titre: "Date", rendu: (d) => date(d.date) }, { titre: "Libellé", rendu: (d) => d.libelle },
            { titre: "Activité", rendu: (d) => lib(d.activite) }, { titre: "Mode", rendu: (d) => lib(d.mode) }, { titre: "Montant", rendu: (d) => <b>{fcfa(d.montant)}</b> },
          ]} />
        </Card>
      )}
      <Modal ouvert={!!f} titre="Nouvelle dépense" onFermer={() => setF(null)} pied={<Button disabled={!Number(f?.montant)} chargement={save.isPending} onClick={() => save.mutate(undefined)}>Enregistrer</Button>}>
        {f && <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Montant (FCFA)"><Input type="number" min={1} value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
          <Field label="Catégorie"><Select value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })} options={CATEGORIES_DEPENSE.map((c) => ({ value: c, label: lib(c) }))} /></Field>
          <Field label="Activité concernée"><Select value={f.activite} onChange={(e) => setF({ ...f, activite: e.target.value })} options={ACTIVITES.map((c) => ({ value: c, label: lib(c) }))} /></Field>
          <Field label="Mode de paiement"><Select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} options={MODES.map((m) => ({ value: m, label: lib(m) }))} /></Field>
          <Field label="Bénéficiaire"><Input value={f.beneficiaire} onChange={(e) => setF({ ...f, beneficiaire: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.payeeParCaisse} onChange={(e) => setF({ ...f, payeeParCaisse: e.target.checked })} />Payée avec l'argent de la caisse ouverte (décaissement)</label>
        </div>}
      </Modal>
      <Modal ouvert={!!r} titre="Recette diverse" onFermer={() => setR(null)} pied={<Button disabled={!Number(r?.montant) || (r?.libelle ?? "").length < 3} chargement={saveR.isPending} onClick={() => saveR.mutate(undefined)}>Enregistrer</Button>}>
        {r && <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date"><Input type="date" value={r.date} onChange={(e) => setR({ ...r, date: e.target.value })} /></Field>
          <Field label="Montant"><Input type="number" value={r.montant} onChange={(e) => setR({ ...r, montant: e.target.value })} /></Field>
          <Field label="Libellé" className="sm:col-span-2"><Input value={r.libelle} onChange={(e) => setR({ ...r, libelle: e.target.value })} /></Field>
          <Field label="Activité"><Select value={r.activite} onChange={(e) => setR({ ...r, activite: e.target.value })} options={ACTIVITES.map((c) => ({ value: c, label: lib(c) }))} /></Field>
          <Field label="Mode"><Select value={r.mode} onChange={(e) => setR({ ...r, mode: e.target.value })} options={MODES.map((m) => ({ value: m, label: lib(m) }))} /></Field>
        </div>}
      </Modal>
      <Modal ouvert={!!annul} titre="Annuler la dépense" onFermer={() => setAnnul(null)} pied={<Button variante="danger" disabled={(annul?.motif ?? "").length < 3} onClick={() => annuler.mutate(undefined)}>Confirmer</Button>}>
        <Field label="Motif"><Textarea value={annul?.motif ?? ""} onChange={(e) => setAnnul({ ...annul, motif: e.target.value })} /></Field>
      </Modal>
    </div>
  );
}
