import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { post, put } from "../lib/api";
import { dateHeure, lib } from "../lib/format";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Table, Textarea } from "../components/ui";

export default function Fournisseurs() {
  const { data } = useApi<any[]>("/api/fournisseurs");
  const [f, setF] = useState<any | null>(null);
  const [voir, setVoir] = useState<string | null>(null);
  const detail = useApi<any>(voir ? `/api/fournisseurs/${voir}` : null);
  const save = useAction((x: any) => x.id ? put(`/api/fournisseurs/${x.id}`, x) : post("/api/fournisseurs", x), { succes: "Fournisseur enregistré", onSuccess: () => setF(null) });
  return (
    <div>
      <PageHeader titre="Fournisseurs" actions={<Button icone={<Plus className="h-4 w-4" />} onClick={() => setF({ nom: "", telephone: "", adresse: "", email: "", observations: "", actif: true })}>Nouveau fournisseur</Button>} />
      <Card sansPadding>
        <Table lignes={data} cle={(x) => x.id} onClic={(x) => setVoir(x.id)} vide="Aucun fournisseur" colonnes={[
          { titre: "Code", rendu: (x) => <span className="font-mono text-xs">{x.code}</span> }, { titre: "Nom", rendu: (x) => <b>{x.nom}</b> },
          { titre: "Téléphone", rendu: (x) => x.telephone ?? "—" }, { titre: "Produits", rendu: (x) => x._count.produits },
          { titre: "", rendu: (x) => <div className="flex justify-end gap-2">{!x.actif && <Badge texte="Inactif" couleur="red" />}<button onClick={(e) => { e.stopPropagation(); setF(x); }} aria-label="Modifier"><Pencil className="h-4 w-4 text-gray-500" /></button></div> },
        ]} />
      </Card>
      <Modal ouvert={!!f} titre={f?.id ? "Modifier le fournisseur" : "Nouveau fournisseur"} onFermer={() => setF(null)} pied={<Button chargement={save.isPending} onClick={() => save.mutate({ id: f.id, nom: f.nom, telephone: f.telephone, adresse: f.adresse, email: f.email, observations: f.observations, actif: f.actif })}>Enregistrer</Button>}>
        {f && <div className="space-y-3">
          {(["nom", "telephone", "adresse", "email"] as const).map((k) => <Field key={k} label={{ nom: "Nom", telephone: "Téléphone", adresse: "Adresse", email: "E-mail" }[k]}><Input value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
          <Field label="Observations"><Textarea value={f.observations ?? ""} onChange={(e) => setF({ ...f, observations: e.target.value })} /></Field>
          {f.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.actif} onChange={(e) => setF({ ...f, actif: e.target.checked })} />Actif</label>}
        </div>}
      </Modal>
      <Modal ouvert={!!voir} titre={detail.data?.nom ?? "Fournisseur"} large onFermer={() => setVoir(null)}>
        {detail.data && <>
          <h4 className="mb-1 font-semibold text-nla-800">Produits</h4>
          <p className="mb-4 text-sm">{detail.data.produits.map((p: any) => p.nom).join(", ") || "—"}</p>
          <h4 className="mb-1 font-semibold text-nla-800">Livraisons / mouvements</h4>
          <Table lignes={detail.data.mouvements} cle={(m: any) => m.id} colonnes={[{ titre: "Date", rendu: (m: any) => dateHeure(m.date) }, { titre: "Produit", rendu: (m: any) => m.produit.nom }, { titre: "Type", rendu: (m: any) => lib(m.type) }, { titre: "Qté", rendu: (m: any) => `${m.quantite} ${m.produit.unite}` }]} />
        </>}
      </Modal>
    </div>
  );
}
