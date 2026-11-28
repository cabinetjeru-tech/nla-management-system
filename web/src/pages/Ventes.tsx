import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Ban, FileSpreadsheet, FileText, Minus, Plus, Receipt, ShoppingCart, Trash2, Wallet } from "lucide-react";
import { useApi, useAction, usePeriode } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post } from "../lib/api";
import { dateHeure, fcfa, lib, MODES, nomClient } from "../lib/format";
import { Badge, Button, Card, Chargement, Erreur, Field, FiltrePeriode, Input, Ligne, Modal, PageHeader, Select, Table, Textarea } from "../components/ui";
import ClientPicker, { type ClientMin } from "../components/ClientPicker";
import { useDocuments } from "../components/Document";
import { PaiementForm } from "./InterventionDetail";

function Caisse({ onFermer }: { onFermer: () => void }) {
  const produits = useApi<any[]>("/api/produits?typeStock=VENTE&actifs=1");
  const [q, setQ] = useState("");
  const [panier, setPanier] = useState<{ p: any; quantite: number; remise: number }[]>([]);
  const [client, setClient] = useState<ClientMin | null>(null);
  const [remise, setRemise] = useState("0");
  const [paie, setPaie] = useState({ montant: "", mode: "ESPECES", reference: "" });
  const nav = useNavigate();
  const { ouvrirPDF } = useDocuments();
  const ajouter = (p: any) => setPanier((x) => x.find((l) => l.p.id === p.id) ? x.map((l) => l.p.id === p.id ? { ...l, quantite: l.quantite + 1 } : l) : [...x, { p, quantite: 1, remise: 0 }]);
  const brut = panier.reduce((s, l) => s + Math.round(l.p.prixVente * l.quantite) - l.remise, 0);
  const total = brut - Number(remise || 0);
  const valider = useAction(() => post("/api/ventes", {
    clientId: client?.id ?? null, remise: Number(remise || 0),
    lignes: panier.map((l) => ({ produitId: l.p.id, quantite: l.quantite, remise: l.remise })),
    paiement: Number(paie.montant || total) > 0 ? { montant: Math.min(Number(paie.montant || total), total), mode: paie.mode, reference: paie.reference } : null,
  }), { succes: (r: any) => `Vente ${r.numero} enregistrée`, onSuccess: (r: any) => { onFermer(); nav(`/ventes/${r.id}`); ouvrirPDF(`/api/documents/facture/vente/${r.id}`, "Facture"); } });
  const liste = (produits.data ?? []).filter((p) => !q || p.nom.toLowerCase().includes(q.toLowerCase()) || p.reference.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <Input placeholder="Rechercher un produit…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
        <div className="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
          {liste.map((p) => (
            <button key={p.id} disabled={p.stockActuel <= 0} onClick={() => ajouter(p)} className="rounded-lg border p-3 text-left transition hover:border-nla-600 hover:bg-nla-50 disabled:opacity-40">
              <div className="text-sm font-semibold leading-tight">{p.nom}</div>
              <div className="mt-1 text-sm font-bold text-nla-700">{fcfa(p.prixVente)}</div>
              <div className={`text-xs ${p.enAlerte ? "text-red-600" : "text-gray-500"}`}>Stock : {p.stockActuel} {p.unite}</div>
            </button>
          ))}
          {!liste.length && <p className="col-span-3 p-4 text-center text-sm text-gray-400">Aucun produit destiné à la vente</p>}
        </div>
      </div>
      <div className="space-y-3 lg:col-span-2">
        <Field label="Client (facultatif)"><ClientPicker valeur={client} onChange={setClient} /></Field>
        <div className="rounded-lg border">
          {panier.map((l, i) => (
            <div key={l.p.id} className="flex items-center gap-2 border-b p-2 text-sm">
              <div className="flex-1"><b>{l.p.nom}</b><div className="text-xs text-gray-500">{fcfa(l.p.prixVente)} / {l.p.unite}</div></div>
              <button onClick={() => setPanier(panier.map((x, j) => j === i ? { ...x, quantite: Math.max(1, x.quantite - 1) } : x))} className="rounded border p-1" aria-label="Moins"><Minus className="h-3 w-3" /></button>
              <Input className="w-16 px-1 text-center" type="number" step="any" value={l.quantite} onChange={(e) => setPanier(panier.map((x, j) => j === i ? { ...x, quantite: Number(e.target.value) } : x))} />
              <button onClick={() => setPanier(panier.map((x, j) => j === i ? { ...x, quantite: x.quantite + 1 } : x))} className="rounded border p-1" aria-label="Plus"><Plus className="h-3 w-3" /></button>
              <div className="w-24 text-right font-semibold">{fcfa(Math.round(l.p.prixVente * l.quantite))}</div>
              <button onClick={() => setPanier(panier.filter((_, j) => j !== i))} className="text-red-600" aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {!panier.length && <p className="p-4 text-center text-sm text-gray-400">Panier vide</p>}
        </div>
        <Field label="Remise globale (FCFA)"><Input type="number" min={0} value={remise} onChange={(e) => setRemise(e.target.value)} /></Field>
        <div className="flex justify-between rounded-lg bg-nla-800 p-3 text-white"><span>Total</span><b className="text-lg">{fcfa(total)}</b></div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Montant payé"><Input type="number" min={0} placeholder={String(total)} value={paie.montant} onChange={(e) => setPaie({ ...paie, montant: e.target.value })} /></Field>
          <Field label="Mode"><Select value={paie.mode} onChange={(e) => setPaie({ ...paie, mode: e.target.value })} options={MODES.map((m) => ({ value: m, label: lib(m) }))} /></Field>
        </div>
        {paie.mode !== "ESPECES" && <Field label="Référence"><Input value={paie.reference} onChange={(e) => setPaie({ ...paie, reference: e.target.value })} /></Field>}
        <p className="text-xs text-gray-500">Laisser « Montant payé » vide = paiement intégral. Saisir 0 pour une vente à crédit (client obligatoire).</p>
        <Button className="w-full py-3" disabled={!panier.length || (paie.montant === "0" && !client)} chargement={valider.isPending} onClick={() => valider.mutate(undefined)} icone={<ShoppingCart className="h-5 w-5" />}>Valider la vente</Button>
      </div>
    </div>
  );
}

export default function Ventes() {
  const { peut } = useAuth();
  const p = usePeriode(30);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState(false);
  const nav = useNavigate();
  const { exporter } = useDocuments();
  const { data, error } = useApi<{ total: number; items: any[] }>(peut("ventes.voir") ? `/api/ventes?taille=300&${p.qs}&q=${encodeURIComponent(q)}` : null);
  return (
    <div>
      <PageHeader titre="Ventes de produits et matériels" actions={<>
        {peut("ventes.gerer") && <Button icone={<ShoppingCart className="h-4 w-4" />} onClick={() => setPos(true)}>Nouvelle vente</Button>}
        {peut("ventes.voir") && <Button variante="secondaire" icone={<FileSpreadsheet className="h-4 w-4" />} onClick={() => exporter(`/api/exports/ventes?${p.qs}`)}>Excel</Button>}
      </>} />
      {peut("ventes.voir") && <Card sansPadding>
        <div className="flex flex-wrap items-end gap-3 border-b p-3"><Input className="max-w-xs" placeholder="N° ou client…" value={q} onChange={(e) => setQ(e.target.value)} /><FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} /></div>
        <Erreur erreur={error} />
        <Table lignes={data?.items} cle={(v) => v.id} onClic={(v) => nav(`/ventes/${v.id}`)} vide="Aucune vente" colonnes={[
          { titre: "N°", rendu: (v) => <b className="text-nla-800">{v.numero}</b> }, { titre: "Date", rendu: (v) => dateHeure(v.date) },
          { titre: "Client", rendu: (v) => nomClient(v.client) }, { titre: "Articles", rendu: (v) => v._count.details, masquerMobile: true },
          { titre: "Statut", rendu: (v) => <Badge statut={v.statut} texte={v.statut === "VALIDEE" ? "Validée" : "Annulée"} /> },
          { titre: "Total", rendu: (v) => <div className="text-right">{fcfa(v.montantTotal)}{v.montantPaye < v.montantTotal && v.statut === "VALIDEE" && <div className="text-xs text-red-600">reste {fcfa(v.montantTotal - v.montantPaye)}</div>}</div> },
        ]} />
      </Card>}
      <Modal ouvert={pos} titre="Nouvelle vente" large="xl" onFermer={() => setPos(false)}><Caisse onFermer={() => setPos(false)} /></Modal>
    </div>
  );
}

export function VenteDetail() {
  const { id } = useParams();
  const { peut } = useAuth();
  const { ouvrirPDF } = useDocuments();
  const { data: v, error, isLoading } = useApi<any>(`/api/ventes/${id}`);
  const [modal, setModal] = useState("");
  const [motif, setMotif] = useState("");
  const payer = useAction((p: any) => post(`/api/ventes/${id}/paiements`, p), { succes: "Paiement enregistré", onSuccess: (r: any) => { setModal(""); ouvrirPDF(`/api/documents/recu/${r.id}`, "Reçu"); } });
  const annuler = useAction(() => post(`/api/ventes/${id}/annuler`, { motif }), { succes: "Vente annulée, stock restitué", onSuccess: () => setModal("") });
  if (isLoading) return <Chargement />;
  if (error) return <Erreur erreur={error} />;
  const reste = v.montantTotal - v.montantPaye;
  return (
    <div className="space-y-4">
      <PageHeader titre={`Vente ${v.numero}`} sousTitre={dateHeure(v.date)} actions={<>
        <Badge statut={v.statut} texte={v.statut === "VALIDEE" ? "Validée" : "Annulée"} />
        <Button variante="secondaire" icone={<FileText className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/facture/vente/${id}`, "Facture")}>Facture</Button>
        {v.statut === "VALIDEE" && reste > 0 && peut("paiements.encaisser") && <Button variante="or" icone={<Wallet className="h-4 w-4" />} onClick={() => setModal("paiement")}>Encaisser</Button>}
        {v.statut === "VALIDEE" && peut("ventes.annuler") && <Button variante="fantome" className="text-red-600" icone={<Ban className="h-4 w-4" />} onClick={() => setModal("annuler")}>Annuler</Button>}
      </>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card titre="Articles" className="lg:col-span-2" sansPadding>
          <Table lignes={v.details} cle={(d: any) => d.id} colonnes={[{ titre: "Produit", rendu: (d: any) => d.designation }, { titre: "Qté", rendu: (d: any) => d.quantite }, { titre: "P.U.", rendu: (d: any) => fcfa(d.prixUnitaire) }, { titre: "Remise", rendu: (d: any) => d.remise ? fcfa(d.remise) : "" }, { titre: "Montant", rendu: (d: any) => fcfa(d.montant), className: "text-right" }]} />
        </Card>
        <Card titre="Règlement">
          <Ligne label="Client" valeur={nomClient(v.client)} />
          {v.remise > 0 && <Ligne label="Remise globale" valeur={`− ${fcfa(v.remise)}`} />}
          <Ligne label="Total" valeur={<b>{fcfa(v.montantTotal)}</b>} />
          <Ligne label="Payé" valeur={fcfa(v.montantPaye)} />
          <Ligne label="Reste" valeur={fcfa(reste)} />
          <div className="mt-3 space-y-1">{v.paiements.map((p: any) => <button key={p.id} onClick={() => ouvrirPDF(`/api/documents/recu/${p.id}`, "Reçu")} className="flex w-full items-center justify-between rounded bg-gray-50 px-2 py-1 text-sm"><span>{p.numeroRecu} {p.annule && "(annulé)"}</span><span className="flex items-center gap-1">{fcfa(p.montant)}<Receipt className="h-4 w-4 text-nla-700" /></span></button>)}</div>
          {v.observations && <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{v.observations}</p>}
        </Card>
      </div>
      <Modal ouvert={modal === "paiement"} titre="Encaissement" onFermer={() => setModal("")}><PaiementForm reste={reste} onValider={(p) => payer.mutate(p)} chargement={payer.isPending} /></Modal>
      <Modal ouvert={modal === "annuler"} titre="Annuler la vente" onFermer={() => setModal("")} pied={<Button variante="danger" disabled={motif.length < 3} onClick={() => annuler.mutate(undefined)}>Confirmer</Button>}>
        <p className="mb-2 text-sm text-gray-600">Le stock sera restitué et les paiements annulés (contre-passation en caisse si elle est ouverte).</p>
        <Field label="Motif"><Textarea value={motif} onChange={(e) => setMotif(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}
