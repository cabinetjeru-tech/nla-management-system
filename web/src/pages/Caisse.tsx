import { useState } from "react";
import { Lock, LockOpen, Plus, Printer, Receipt, Undo2 } from "lucide-react";
import { useApi, useAction, usePeriode } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post } from "../lib/api";
import { dateHeure, fcfa, lib, MODES, nomClient } from "../lib/format";
import { Badge, Button, Card, Field, FiltrePeriode, Input, Modal, Onglets, PageHeader, Select, StatCard, Table, Textarea } from "../components/ui";
import { useDocuments } from "../components/Document";

export default function Caisse() {
  const { peut } = useAuth();
  const { ouvrirPDF, exporter } = useDocuments();
  const [onglet, setOnglet] = useState("courante");
  const courante = useApi<any>("/api/caisses/courante", { refetchInterval: 30000 });
  const historique = useApi<any[]>(onglet === "historique" ? "/api/caisses" : null);
  const p = usePeriode(7);
  const paiements = useApi<any[]>(onglet === "paiements" ? `/api/paiements?${p.qs}` : null);
  const [modal, setModal] = useState("");
  const [f, setF] = useState<any>({});
  const ouvrir = useAction(() => post("/api/caisses/ouvrir", { soldeOuverture: Number(f.solde || 0), observations: f.obs }), { succes: "Caisse ouverte", onSuccess: () => setModal("") });
  const mvt = useAction(() => post(`/api/caisses/${courante.data.caisse.id}/mouvements`, { type: f.type, montant: Number(f.montant), mode: f.mode, libelle: f.libelle }), { succes: "Mouvement enregistré", onSuccess: () => setModal("") });
  const cloturer = useAction(() => post(`/api/caisses/${courante.data.caisse.id}/cloturer`, { soldeReel: Number(f.reel), observations: f.obs }), { succes: (r: any) => `Caisse clôturée – écart ${fcfa(r.ecart)}`, onSuccess: (r: any) => { setModal(""); ouvrirPDF(`/api/documents/etat-caisse/${r.id}`, "État de caisse"); } });
  const annulerP = useAction(() => post(`/api/paiements/${f.paiementId}/annuler`, { motif: f.motif }), { succes: "Paiement annulé", onSuccess: () => setModal("") });
  const c = courante.data;
  return (
    <div>
      <PageHeader titre="Caisse" sousTitre="Ouverture, encaissements, décaissements, clôture" actions={<>
        {peut("caisse.gerer") && !c && <Button icone={<LockOpen className="h-4 w-4" />} onClick={() => { setF({ solde: "0" }); setModal("ouvrir"); }}>Ouvrir la caisse</Button>}
        {peut("caisse.gerer") && c && <><Button variante="secondaire" icone={<Plus className="h-4 w-4" />} onClick={() => { setF({ type: "DECAISSEMENT", mode: "ESPECES", montant: "", libelle: "" }); setModal("mvt"); }}>Mouvement</Button><Button variante="or" icone={<Lock className="h-4 w-4" />} onClick={() => { setF({ reel: "", obs: "" }); setModal("cloturer"); }}>Clôturer</Button></>}
      </>} />
      <Onglets actif={onglet} onChange={setOnglet} onglets={[{ id: "courante", label: "Caisse du jour" }, { id: "paiements", label: "Encaissements" }, { id: "historique", label: "Historique des clôtures" }]} />
      {onglet === "courante" && (!c ? <Card><p className="text-sm text-gray-600">Aucune caisse ouverte. Les paiements enregistrés sans caisse ouverte restent tracés mais ne figurent dans aucune session de caisse.</p></Card> : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard titre={`Session ${c.caisse.numero}`} valeur={fcfa(c.caisse.soldeOuverture)} sous={`Ouverte le ${dateHeure(c.caisse.dateOuverture)}`} accent="gris" />
            <StatCard titre="Encaissements espèces" valeur={fcfa(c.parMode.ESPECES.encaissements)} />
            <StatCard titre="Décaissements espèces" valeur={fcfa(c.parMode.ESPECES.decaissements)} accent="rouge" />
            <StatCard titre="Solde théorique (espèces)" valeur={fcfa(c.soldeTheorique)} accent="or" />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{MODES.filter((m) => m !== "ESPECES").map((m) => <StatCard key={m} titre={lib(m)} valeur={fcfa(c.parMode[m].encaissements - c.parMode[m].decaissements)} accent="bleu" />)}</div>
          <Card titre="Mouvements de la session" sansPadding actions={<Button variante="secondaire" icone={<Printer className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/etat-caisse/${c.caisse.id}`, "État de caisse")}>État de caisse</Button>}>
            <Table lignes={[...c.mouvements].reverse()} cle={(m: any) => m.id} vide="Aucun mouvement" colonnes={[
              { titre: "Heure", rendu: (m: any) => dateHeure(m.date) }, { titre: "Libellé", rendu: (m: any) => m.libelle }, { titre: "Mode", rendu: (m: any) => lib(m.mode) },
              { titre: "Montant", rendu: (m: any) => <b className={m.type === "ENCAISSEMENT" ? "text-nla-700" : "text-red-600"}>{m.type === "ENCAISSEMENT" ? "+" : "−"} {fcfa(m.montant)}</b>, className: "text-right" },
            ]} />
          </Card>
        </div>
      ))}
      {onglet === "paiements" && (
        <Card sansPadding actions={<Button variante="secondaire" onClick={() => exporter(`/api/exports/paiements?${p.qs}`)}>Excel</Button>} titre={<FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} />}>
          <Table lignes={paiements.data} cle={(x: any) => x.id} vide="Aucun encaissement" colonnes={[
            { titre: "Reçu", rendu: (x: any) => <b>{x.numeroRecu}</b> }, { titre: "Date", rendu: (x: any) => dateHeure(x.date) }, { titre: "Client", rendu: (x: any) => nomClient(x.client), masquerMobile: true },
            { titre: "Objet", rendu: (x: any) => x.intervention?.numero ?? x.commande?.numero ?? x.vente?.numero ?? "—", masquerMobile: true },
            { titre: "Mode", rendu: (x: any) => lib(x.mode) }, { titre: "Montant", rendu: (x: any) => <span className={x.annule ? "line-through text-gray-400" : "font-semibold"}>{fcfa(x.montant)}</span> },
            { titre: "", rendu: (x: any) => <div className="flex justify-end gap-1">
              <Button variante="fantome" className="px-2 py-1" onClick={() => ouvrirPDF(`/api/documents/recu/${x.id}`, "Reçu")}><Receipt className="h-4 w-4" /></Button>
              {!x.annule && peut("paiements.annuler") && <Button variante="fantome" className="px-2 py-1 text-red-600" title="Annuler" onClick={() => { setF({ paiementId: x.id, motif: "" }); setModal("annulerP"); }}><Undo2 className="h-4 w-4" /></Button>}
              {x.annule && <Badge texte="Annulé" couleur="red" />}
            </div> },
          ]} />
        </Card>
      )}
      {onglet === "historique" && (
        <Card sansPadding>
          <Table lignes={historique.data} cle={(x: any) => x.id} onClic={(x: any) => ouvrirPDF(`/api/documents/etat-caisse/${x.id}`, "État de caisse " + x.numero)} colonnes={[
            { titre: "N°", rendu: (x: any) => <b>{x.numero}</b> }, { titre: "Ouverture", rendu: (x: any) => dateHeure(x.dateOuverture) }, { titre: "Clôture", rendu: (x: any) => dateHeure(x.dateCloture) },
            { titre: "Théorique", rendu: (x: any) => fcfa(x.soldeTheorique) }, { titre: "Réel", rendu: (x: any) => fcfa(x.soldeReel) },
            { titre: "Écart", rendu: (x: any) => x.ecart === null ? "—" : <b className={x.ecart === 0 ? "text-nla-700" : "text-red-600"}>{fcfa(x.ecart)}</b> },
            { titre: "Statut", rendu: (x: any) => <Badge statut={x.statut} texte={x.statut === "OUVERTE" ? "Ouverte" : "Clôturée"} couleur={x.statut === "OUVERTE" ? "blue" : "green"} /> },
          ]} />
        </Card>
      )}

      <Modal ouvert={modal === "ouvrir"} titre="Ouverture de caisse" onFermer={() => setModal("")} pied={<Button chargement={ouvrir.isPending} onClick={() => ouvrir.mutate(undefined)}>Ouvrir</Button>}>
        <Field label="Fond de caisse en espèces (FCFA)"><Input type="number" min={0} value={f.solde} onChange={(e) => setF({ ...f, solde: e.target.value })} /></Field>
        <Field label="Observations" className="mt-3"><Textarea value={f.obs ?? ""} onChange={(e) => setF({ ...f, obs: e.target.value })} /></Field>
      </Modal>
      <Modal ouvert={modal === "mvt"} titre="Mouvement de caisse" onFermer={() => setModal("")} pied={<Button disabled={!Number(f.montant) || (f.libelle ?? "").length < 3} chargement={mvt.isPending} onClick={() => mvt.mutate(undefined)}>Enregistrer</Button>}>
        <div className="space-y-3">
          <Field label="Type"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} options={[{ value: "DECAISSEMENT", label: "Décaissement (sortie)" }, { value: "ENCAISSEMENT", label: "Encaissement (apport)" }]} /></Field>
          <Field label="Montant"><Input type="number" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
          <Field label="Mode"><Select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} options={MODES.map((m) => ({ value: m, label: lib(m) }))} /></Field>
          <Field label="Libellé" aide="Pour une dépense de l'entreprise, utilisez plutôt « Dépenses » (cochez « payée par la caisse »)."><Input value={f.libelle} onChange={(e) => setF({ ...f, libelle: e.target.value })} /></Field>
        </div>
      </Modal>
      <Modal ouvert={modal === "cloturer"} titre="Clôture de caisse" onFermer={() => setModal("")} pied={<Button variante="or" disabled={f.reel === ""} chargement={cloturer.isPending} onClick={() => cloturer.mutate(undefined)}>Clôturer</Button>}>
        {c && <div className="space-y-3">
          <div className="rounded-lg bg-nla-50 p-3 text-sm">Solde théorique en espèces : <b>{fcfa(c.soldeTheorique)}</b></div>
          <Field label="Espèces réellement comptées (FCFA)"><Input type="number" min={0} value={f.reel} onChange={(e) => setF({ ...f, reel: e.target.value })} /></Field>
          {f.reel !== "" && <div className={`rounded-lg p-3 text-sm font-semibold ${Number(f.reel) - c.soldeTheorique === 0 ? "bg-nla-50 text-nla-800" : "bg-red-50 text-red-700"}`}>Écart : {fcfa(Number(f.reel) - c.soldeTheorique)}</div>}
          <Field label="Observations (obligatoire en cas d'écart)"><Textarea value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></Field>
        </div>}
      </Modal>
      <Modal ouvert={modal === "annulerP"} titre="Annuler un paiement" onFermer={() => setModal("")} pied={<Button variante="danger" disabled={(f.motif ?? "").length < 3} onClick={() => annulerP.mutate(undefined)}>Confirmer</Button>}>
        <p className="mb-2 text-sm text-gray-600">Le montant payé de l'opération sera réduit et une contre-passation sera passée en caisse si une caisse est ouverte.</p>
        <Field label="Motif"><Textarea value={f.motif ?? ""} onChange={(e) => setF({ ...f, motif: e.target.value })} /></Field>
      </Modal>
    </div>
  );
}
