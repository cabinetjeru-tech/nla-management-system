import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDownToLine, ClipboardCheck, FileSpreadsheet, History, Pencil, Plus } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { api, post, put } from "../lib/api";
import { dateHeure, fcfa, lib } from "../lib/format";
import { Badge, Button, Card, Field, Input, Modal, Onglets, PageHeader, Select, Table, Textarea } from "../components/ui";
import { useDocuments } from "../components/Document";

export default function Stocks() {
  const { peut } = useAuth();
  const [sp] = useSearchParams();
  const [type, setType] = useState("");
  const [alerte, setAlerte] = useState(sp.get("alerte") === "1");
  const [q, setQ] = useState("");
  const { data } = useApi<any[]>(`/api/produits?q=${encodeURIComponent(q)}${type ? `&typeStock=${type}` : ""}${alerte ? "&alerte=1" : ""}`);
  const cats = useApi<any[]>("/api/categories-produits");
  const fourn = useApi<any[]>(peut("fournisseurs.gerer", "produits.voir") ? "/api/fournisseurs" : null);
  const [prod, setProd] = useState<any | null>(null);
  const [mvt, setMvt] = useState<any | null>(null);
  const [histo, setHisto] = useState<any | null>(null);
  const [inv, setInv] = useState<Record<string, string> | null>(null);
  const [cat, setCat] = useState("");
  const histoData = useApi<any[]>(histo ? `/api/produits/${histo.id}/mouvements` : null);
  const { exporter } = useDocuments();
  const saveProd = useAction((p: any) => p.id ? put(`/api/produits/${p.id}`, p) : post("/api/produits", p), { succes: "Produit enregistré", onSuccess: () => setProd(null) });
  const saveMvt = useAction((m: any) => post(`/api/produits/${m.produitId}/mouvements`, m), { succes: "Mouvement enregistré", onSuccess: () => setMvt(null) });
  const saveInv = useAction(() => post("/api/inventaires", { lignes: Object.entries(inv!).filter(([, v]) => v !== "").map(([produitId, v]) => ({ produitId, quantiteComptee: Number(v) })), motif: "Inventaire physique" }), { succes: (r: any) => `Inventaire validé : ${r.ecarts.length} écart(s) ajusté(s)`, onSuccess: () => setInv(null) });
  const addCat = useAction(() => post("/api/categories-produits", { nom: cat }), { succes: "Catégorie ajoutée", onSuccess: () => setCat("") });
  const nouveau = { reference: "", nom: "", categorieId: "", typeStock: "VENTE", nature: "PRODUIT", unite: "unité", prixAchat: 0, prixVente: 0, seuilAlerte: 0, fournisseurId: "", stockInitial: 0, actif: true };
  const voirCout = peut("produits.gerer", "finances.rapports");

  return (
    <div>
      <PageHeader titre="Produits & stocks" sousTitre="Stock consommé par l'entreprise et stock destiné à la vente sont distincts"
        actions={<>
          {peut("produits.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setProd(nouveau)}>Nouveau produit</Button>}
          {peut("stocks.gerer") && <Button variante="secondaire" icone={<ClipboardCheck className="h-4 w-4" />} onClick={() => setInv({})}>Inventaire</Button>}
          <Button variante="secondaire" icone={<FileSpreadsheet className="h-4 w-4" />} onClick={() => exporter("/api/exports/stocks")}>Excel</Button>
        </>} />
      <Onglets actif={type} onChange={setType} onglets={[{ id: "", label: "Tous" }, { id: "VENTE", label: "Destinés à la vente" }, { id: "CONSOMMATION_INTERNE", label: "Consommation interne (lavage)" }]} />
      <Card sansPadding>
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <Input className="max-w-xs" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={alerte} onChange={(e) => setAlerte(e.target.checked)} />Uniquement les alertes</label>
        </div>
        <Table lignes={data} cle={(p) => p.id} vide="Aucun produit" colonnes={[
          { titre: "Réf.", rendu: (p) => <span className="font-mono text-xs">{p.reference}</span> },
          { titre: "Produit", rendu: (p) => <div><b>{p.nom}</b><div className="text-xs text-gray-500">{p.categorie?.nom ?? "—"} • {lib(p.nature)}</div></div> },
          { titre: "Type", rendu: (p) => <Badge texte={p.typeStock === "VENTE" ? "Vente" : "Interne"} couleur={p.typeStock === "VENTE" ? "blue" : "gray"} />, masquerMobile: true },
          { titre: "Stock", rendu: (p) => <span className={p.enAlerte ? "font-bold text-red-600" : "font-semibold"}>{p.stockActuel} {p.unite}{p.enAlerte && " ⚠"}</span> },
          { titre: "Seuil", rendu: (p) => p.seuilAlerte, masquerMobile: true },
          ...(voirCout ? [{ titre: "Achat", rendu: (p: any) => fcfa(p.prixAchat), masquerMobile: true }] : []),
          { titre: "Vente", rendu: (p) => p.typeStock === "VENTE" ? fcfa(p.prixVente) : "—" },
          { titre: "", rendu: (p) => <div className="flex justify-end gap-1">
            {peut("stocks.gerer") && <Button variante="secondaire" className="px-2 py-1" title="Mouvement" onClick={() => setMvt({ produitId: p.id, nom: p.nom, unite: p.unite, type: "ENTREE", quantite: "", motif: "", coutUnitaire: p.prixAchat || "", fournisseurId: p.fournisseurId ?? "", majPrixAchat: false })}><ArrowDownToLine className="h-4 w-4" /></Button>}
            <Button variante="fantome" className="px-2 py-1" title="Historique" onClick={() => setHisto(p)}><History className="h-4 w-4" /></Button>
            {peut("produits.gerer") && <Button variante="fantome" className="px-2 py-1" title="Modifier" onClick={() => setProd({ ...p, categorieId: p.categorieId ?? "", fournisseurId: p.fournisseurId ?? "" })}><Pencil className="h-4 w-4" /></Button>}
          </div> },
        ]} />
      </Card>

      <Modal ouvert={!!prod} titre={prod?.id ? "Modifier le produit" : "Nouveau produit"} large onFermer={() => setProd(null)} pied={<Button chargement={saveProd.isPending} onClick={() => saveProd.mutate({ id: prod.id, reference: prod.id ? undefined : prod.reference, nom: prod.nom, categorieId: prod.categorieId || null, typeStock: prod.typeStock, nature: prod.nature, unite: prod.unite, prixAchat: Number(prod.prixAchat), prixVente: Number(prod.prixVente), seuilAlerte: Number(prod.seuilAlerte), fournisseurId: prod.fournisseurId || null, actif: prod.actif, ...(prod.id ? {} : { stockInitial: Number(prod.stockInitial) }) })}>Enregistrer</Button>}>
        {prod && <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Référence"><Input disabled={!!prod.id} value={prod.reference} onChange={(e) => setProd({ ...prod, reference: e.target.value })} /></Field>
          <Field label="Désignation"><Input value={prod.nom} onChange={(e) => setProd({ ...prod, nom: e.target.value })} /></Field>
          <Field label="Type de stock"><Select value={prod.typeStock} onChange={(e) => setProd({ ...prod, typeStock: e.target.value })} options={[{ value: "VENTE", label: "Destiné à la vente" }, { value: "CONSOMMATION_INTERNE", label: "Consommation interne (prestations de lavage)" }]} /></Field>
          <Field label="Nature"><Select value={prod.nature} onChange={(e) => setProd({ ...prod, nature: e.target.value })} options={[{ value: "PRODUIT", label: "Produit (lessive, savon…)" }, { value: "MATERIEL", label: "Matériel / équipement / pièce" }]} /></Field>
          <Field label="Catégorie"><Select vide="—" value={prod.categorieId} onChange={(e) => setProd({ ...prod, categorieId: e.target.value })} options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.nom }))} /></Field>
          <Field label="Fournisseur"><Select vide="—" value={prod.fournisseurId} onChange={(e) => setProd({ ...prod, fournisseurId: e.target.value })} options={(fourn.data ?? []).map((f) => ({ value: f.id, label: f.nom }))} /></Field>
          <Field label="Unité"><Input value={prod.unite} onChange={(e) => setProd({ ...prod, unite: e.target.value })} placeholder="unité, kg, litre, carton…" /></Field>
          <Field label="Seuil d'alerte"><Input type="number" min={0} value={prod.seuilAlerte} onChange={(e) => setProd({ ...prod, seuilAlerte: e.target.value })} /></Field>
          <Field label="Prix d'achat (FCFA)"><Input type="number" min={0} value={prod.prixAchat} onChange={(e) => setProd({ ...prod, prixAchat: e.target.value })} /></Field>
          {prod.typeStock === "VENTE" && <Field label="Prix de vente (FCFA)"><Input type="number" min={0} value={prod.prixVente} onChange={(e) => setProd({ ...prod, prixVente: e.target.value })} /></Field>}
          {!prod.id && <Field label="Stock initial"><Input type="number" min={0} value={prod.stockInitial} onChange={(e) => setProd({ ...prod, stockInitial: e.target.value })} /></Field>}
          {prod.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={prod.actif} onChange={(e) => setProd({ ...prod, actif: e.target.checked })} />Produit actif</label>}
          <div className="rounded-lg bg-gray-50 p-3 sm:col-span-2">
            <div className="label">Ajouter une catégorie</div>
            <div className="flex gap-2"><Input value={cat} onChange={(e) => setCat(e.target.value)} /><Button variante="secondaire" disabled={cat.length < 2} onClick={() => addCat.mutate(undefined)}>Ajouter</Button></div>
          </div>
        </div>}
      </Modal>

      <Modal ouvert={!!mvt} titre={`Mouvement de stock – ${mvt?.nom ?? ""}`} onFermer={() => setMvt(null)} pied={<Button chargement={saveMvt.isPending} onClick={() => saveMvt.mutate({ ...mvt, quantite: Number(mvt.quantite), coutUnitaire: mvt.coutUnitaire === "" ? null : Number(mvt.coutUnitaire), fournisseurId: mvt.fournisseurId || null })}>Enregistrer</Button>}>
        {mvt && <div className="space-y-3">
          <Field label="Type"><Select value={mvt.type} onChange={(e) => setMvt({ ...mvt, type: e.target.value })} options={[{ value: "ENTREE", label: "Entrée (achat, réception)" }, { value: "SORTIE", label: "Sortie (perte, casse, don…)" }, { value: "CONSOMMATION", label: "Consommation interne (lavage)" }, { value: "AJUSTEMENT", label: "Ajustement (+ / −)" }]} /></Field>
          <Field label={`Quantité (${mvt.unite})`} aide={mvt.type === "AJUSTEMENT" ? "Nombre négatif pour diminuer le stock" : undefined}><Input type="number" step="any" value={mvt.quantite} onChange={(e) => setMvt({ ...mvt, quantite: e.target.value })} /></Field>
          {mvt.type === "ENTREE" && <>
            <Field label="Fournisseur"><Select vide="—" value={mvt.fournisseurId} onChange={(e) => setMvt({ ...mvt, fournisseurId: e.target.value })} options={(fourn.data ?? []).map((f) => ({ value: f.id, label: f.nom }))} /></Field>
            <Field label="Coût unitaire d'achat (FCFA)"><Input type="number" value={mvt.coutUnitaire} onChange={(e) => setMvt({ ...mvt, coutUnitaire: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mvt.majPrixAchat} onChange={(e) => setMvt({ ...mvt, majPrixAchat: e.target.checked })} />Mettre à jour le prix d'achat du produit</label>
            <p className="text-xs text-gray-500">Le paiement du fournisseur s'enregistre dans « Dépenses » (catégorie Achat de marchandises ou Produits de lavage).</p>
          </>}
          <Field label="Motif"><Textarea value={mvt.motif} onChange={(e) => setMvt({ ...mvt, motif: e.target.value })} /></Field>
        </div>}
      </Modal>

      <Modal ouvert={!!histo} titre={`Historique – ${histo?.nom ?? ""}`} large onFermer={() => setHisto(null)}>
        <Table lignes={histoData.data} cle={(m) => m.id} colonnes={[
          { titre: "Date", rendu: (m) => dateHeure(m.date) }, { titre: "Type", rendu: (m) => lib(m.type) },
          { titre: "Quantité", rendu: (m) => <b className={m.quantite < 0 ? "text-red-600" : "text-nla-700"}>{m.quantite > 0 ? "+" : ""}{m.quantite}</b> },
          { titre: "Stock après", rendu: (m) => m.stockApres }, { titre: "Motif", rendu: (m) => <span className="text-xs">{m.motif ?? ""}{m.fournisseur && ` (${m.fournisseur.nom})`}</span> },
        ]} />
      </Modal>

      <Modal ouvert={!!inv} titre="Inventaire physique" large onFermer={() => setInv(null)} pied={<Button chargement={saveInv.isPending} onClick={() => saveInv.mutate(undefined)}>Valider l'inventaire</Button>}>
        <p className="mb-3 text-sm text-gray-600">Saisissez la quantité réellement comptée. Laissez vide les produits non comptés. Les écarts seront ajustés et tracés.</p>
        <div className="max-h-[55vh] overflow-y-auto">
          {(data ?? []).map((p) => <div key={p.id} className="flex items-center gap-3 border-b py-1.5"><div className="flex-1 text-sm"><b>{p.nom}</b><div className="text-xs text-gray-500">Théorique : {p.stockActuel} {p.unite}</div></div><Input className="w-28" type="number" step="any" min={0} value={inv?.[p.id] ?? ""} onChange={(e) => setInv({ ...inv, [p.id]: e.target.value })} /></div>)}
        </div>
      </Modal>
    </div>
  );
}
void api;
