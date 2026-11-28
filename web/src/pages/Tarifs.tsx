import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post, put } from "../lib/api";
import { fcfa, lib } from "../lib/format";
import { Badge, Button, Card, Chargement, Field, Input, Modal, PageHeader, Select, Textarea } from "../components/ui";

export default function Tarifs() {
  const { peut } = useAuth();
  const gerer = peut("tarifs.gerer");
  const { data, isLoading } = useApi<any[]>("/api/prestations");
  const [tarif, setTarif] = useState<any | null>(null);
  const [prest, setPrest] = useState<any | null>(null);
  const saveTarif = useAction((t: any) => t.id ? put(`/api/tarifs/${t.id}`, { article: t.article, prixUnitaire: t.surDevis ? null : Number(t.prixUnitaire), surDevis: t.surDevis, actif: t.actif }) : post(`/api/prestations/${t.prestationId}/tarifs`, { article: t.article, prixUnitaire: t.surDevis ? null : Number(t.prixUnitaire), surDevis: t.surDevis }), { succes: "Tarif enregistré", onSuccess: () => setTarif(null) });
  const savePrest = useAction((p: any) => p.id ? put(`/api/prestations/${p.id}`, p) : post("/api/prestations", p), { succes: "Prestation enregistrée", onSuccess: () => setPrest(null) });
  if (isLoading) return <Chargement />;
  const groupes = [["MOBILE", "Laverie mobile (à domicile)"], ["SIEGE", "Laverie & pressing au siège"]] as const;
  return (
    <div className="space-y-4">
      <PageHeader titre="Prestations & tarifs" sousTitre="Catalogue entièrement configurable par le promoteur – aucun tarif du siège n'est prédéfini"
        actions={gerer && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setPrest({ code: "", libelle: "", activite: "SIEGE", categorieRecette: "LAVERIE_FIXE", modeTarification: "PAR_ARTICLE", inclutLavage: false, inclutSechage: false, inclutRepassage: false, inclutPliage: false, actif: true })}>Nouvelle prestation</Button>} />
      {groupes.map(([act, titre]) => (
        <div key={act}>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-or-600">{titre}</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {data!.filter((p) => p.activite === act).map((p) => (
              <Card key={p.id} titre={<span>{p.libelle} <span className="ml-1 font-mono text-xs text-gray-400">{p.code}</span></span>}
                actions={<>{!p.actif && <Badge texte="Inactive" couleur="red" />}{p.modeTarification === "SUR_DEVIS" && <Badge texte="Sur devis" couleur="gold" />}{gerer && <><Button variante="fantome" className="px-2 py-1" onClick={() => setPrest(p)} aria-label="Modifier"><Pencil className="h-4 w-4" /></Button><Button variante="secondaire" className="py-1" icone={<Plus className="h-4 w-4" />} onClick={() => setTarif({ prestationId: p.id, article: "", prixUnitaire: "", surDevis: p.modeTarification === "SUR_DEVIS", actif: true })}>Tarif</Button></>}</>}>
                {p.description && <p className="mb-2 text-xs text-gray-500">{p.description}</p>}
                <div className="mb-2 flex flex-wrap gap-1">{[["inclutLavage", "Lavage"], ["inclutSechage", "Séchage"], ["inclutRepassage", "Repassage"], ["inclutPliage", "Pliage"]].filter(([k]) => p[k]).map(([, l]) => <Badge key={l} texte={l} couleur="blue" />)}</div>
                {!p.tarifs.length ? <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">Aucun tarif défini. {act === "SIEGE" ? "Le prix sera demandé à chaque commande." : ""}</p> : (
                  <table className="w-full text-sm"><tbody>{p.tarifs.map((t: any) => (
                    <tr key={t.id} className={`border-t ${!t.actif ? "opacity-50" : ""}`}><td className="py-1.5">{t.article}</td><td className="py-1.5 text-right font-semibold">{t.surDevis ? <Badge texte="Prix négocié / devis" couleur="gold" /> : fcfa(t.prixUnitaire)}</td>
                      <td className="w-8 text-right">{gerer && <button onClick={() => setTarif({ ...t, prixUnitaire: t.prixUnitaire ?? "" })} className="text-gray-500 hover:text-nla-700" aria-label="Modifier le tarif"><Pencil className="h-4 w-4" /></button>}</td></tr>
                  ))}</tbody></table>
                )}
              </Card>
            ))}
          </div>
        </div>
      ))}
      <Modal ouvert={!!tarif} titre={tarif?.id ? "Modifier le tarif" : "Nouveau tarif"} onFermer={() => setTarif(null)} pied={<Button chargement={saveTarif.isPending} onClick={() => saveTarif.mutate(tarif)}>Enregistrer</Button>}>
        {tarif && <div className="space-y-3">
          <Field label="Article"><Input value={tarif.article} onChange={(e) => setTarif({ ...tarif, article: e.target.value })} placeholder="Chemise, pantalon, robe, costume…" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tarif.surDevis} onChange={(e) => setTarif({ ...tarif, surDevis: e.target.checked })} />Prix négocié / sur devis (pas de prix fixe)</label>
          {!tarif.surDevis && <Field label="Prix unitaire (FCFA)"><Input type="number" min={0} value={tarif.prixUnitaire} onChange={(e) => setTarif({ ...tarif, prixUnitaire: e.target.value })} /></Field>}
          {tarif.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tarif.actif} onChange={(e) => setTarif({ ...tarif, actif: e.target.checked })} />Tarif actif</label>}
        </div>}
      </Modal>
      <Modal ouvert={!!prest} titre={prest?.id ? "Modifier la prestation" : "Nouvelle prestation"} onFermer={() => setPrest(null)} pied={<Button chargement={savePrest.isPending} onClick={() => { const { tarifs, createdAt, updatedAt, ...x } = prest; void tarifs; void createdAt; void updatedAt; savePrest.mutate(prest.id ? { ...x, code: undefined, id: prest.id } : x); }}>Enregistrer</Button>}>
        {prest && <div className="grid gap-3 sm:grid-cols-2">
          {!prest.id && <Field label="Code"><Input value={prest.code} onChange={(e) => setPrest({ ...prest, code: e.target.value.toUpperCase() })} placeholder="SIE-DETACH" /></Field>}
          <Field label="Libellé" className={prest.id ? "sm:col-span-2" : ""}><Input value={prest.libelle} onChange={(e) => setPrest({ ...prest, libelle: e.target.value })} /></Field>
          <Field label="Activité"><Select value={prest.activite} onChange={(e) => setPrest({ ...prest, activite: e.target.value })} options={[{ value: "SIEGE", label: "Siège" }, { value: "MOBILE", label: "Mobile" }]} /></Field>
          <Field label="Catégorie de recette"><Select value={prest.categorieRecette} onChange={(e) => setPrest({ ...prest, categorieRecette: e.target.value })} options={["LAVAGE_MOBILE", "LAVERIE_FIXE", "REPASSAGE", "AUTRES"].map((v) => ({ value: v, label: lib(v) }))} /></Field>
          <Field label="Tarification"><Select value={prest.modeTarification} onChange={(e) => setPrest({ ...prest, modeTarification: e.target.value })} options={[{ value: "PAR_ARTICLE", label: "Prix par article" }, { value: "SUR_DEVIS", label: "Sur devis / négocié" }]} /></Field>
          <Field label="Ordre d'affichage"><Input type="number" value={prest.ordre ?? 0} onChange={(e) => setPrest({ ...prest, ordre: Number(e.target.value) })} /></Field>
          <div className="flex flex-wrap gap-3 sm:col-span-2">{[["inclutLavage", "Lavage"], ["inclutSechage", "Séchage"], ["inclutRepassage", "Repassage"], ["inclutPliage", "Pliage"], ["actif", "Active"]].map(([k, l]) => <label key={k} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={!!prest[k]} onChange={(e) => setPrest({ ...prest, [k]: e.target.checked })} />{l}</label>)}</div>
          <Field label="Description" className="sm:col-span-2"><Textarea value={prest.description ?? ""} onChange={(e) => setPrest({ ...prest, description: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  );
}
