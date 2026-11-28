import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Ban, CheckCheck, Crosshair, FileText, MapPin, Navigation, Phone, Plus, Printer, Receipt, Trash2, Wallet } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post, put } from "../lib/api";
import { positionTelephone } from "../lib/geo";
import { dateHeure, fcfa, heure, ilYa, lib, MODES, nomClient, pourInputDateTime } from "../lib/format";
import { Badge, Button, Card, Chargement, Erreur, Field, Input, Ligne, Modal, PageHeader, Select, Textarea, useToast } from "../components/ui";
import { useDocuments } from "../components/Document";

const ETAPES_AGENT = [
  { s: "EN_DEPLACEMENT", l: "Je pars chez le client" },
  { s: "ARRIVE_CHEZ_CLIENT", l: "Je suis arrivé" },
  { s: "LAVAGE_EN_COURS", l: "Je commence le lavage" },
];
const ORDRE = ["NOUVELLE_DEMANDE", "A_CONFIRMER", "CONFIRMEE", "AGENT_AFFECTE", "EN_DEPLACEMENT", "ARRIVE_CHEZ_CLIENT", "LAVAGE_EN_COURS", "LAVAGE_TERMINE", "PAIEMENT_EFFECTUE", "CLOTUREE"];

export function PaiementForm({ reste, onValider, chargement }: { reste: number; onValider: (p: { montant: number; mode: string; reference: string }) => void; chargement?: boolean }) {
  const [p, setP] = useState({ montant: String(reste), mode: "ESPECES", reference: "" });
  useEffect(() => setP((x) => ({ ...x, montant: String(reste) })), [reste]);
  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-nla-50 p-3 text-sm">Reste à payer : <b>{fcfa(reste)}</b></div>
      <Field label="Montant reçu (FCFA)"><Input type="number" min={1} max={reste} value={p.montant} onChange={(e) => setP({ ...p, montant: e.target.value })} /></Field>
      <Field label="Mode de paiement"><Select value={p.mode} onChange={(e) => setP({ ...p, mode: e.target.value })} options={MODES.map((m) => ({ value: m, label: lib(m) }))} /></Field>
      {p.mode !== "ESPECES" && <Field label="Référence de la transaction"><Input value={p.reference} onChange={(e) => setP({ ...p, reference: e.target.value })} /></Field>}
      <Button chargement={chargement} disabled={!Number(p.montant)} onClick={() => onValider({ montant: Number(p.montant), mode: p.mode, reference: p.reference })} icone={<Wallet className="h-4 w-4" />}>Enregistrer le paiement</Button>
    </div>
  );
}

function CompteRendu({ it, onFermer }: { it: any; onFermer: () => void }) {
  const { peut } = useAuth();
  const params = useApi<any>("/api/parametres");
  const prest = useApi<any[]>("/api/prestations?activite=MOBILE&actifs=1");
  const lourds = prest.data?.flatMap((p) => p.tarifs.filter((t: any) => t.surDevis || p.modeTarification === "SUR_DEVIS")) ?? [];
  const [f, setF] = useState({
    nb: String(it.nbVetementsOrdinaires || it.nbVetementsEstime || 0), remise: String(it.remise || 0), motifRemise: it.motifRemise ?? "",
    frais: String(it.fraisDeplacement || 0), debut: pourInputDateTime(it.heureDebut), fin: pourInputDateTime(it.heureFin ?? new Date()),
    obs: it.observationsAgent ?? "", lingeRemis: it.lingeRemis as boolean, payer: false, montant: "", mode: "ESPECES", reference: "",
  });
  const [lignes, setLignes] = useState<{ designation: string; quantite: string; prixUnitaire: string; tarifId?: string }[]>(
    it.details.filter((d: any) => d.type === "PARTICULIER").map((d: any) => ({ designation: d.designation, quantite: String(d.quantite), prixUnitaire: String(d.prixUnitaire), tarifId: d.tarifId })));
  const fraisActifs = params.data?.mobile.fraisDeplacementActifs;
  const ord = Number(f.nb || 0) * it.prixUnitaireOrdinaire;
  const part = lignes.reduce((s, l) => s + Number(l.quantite || 0) * Number(l.prixUnitaire || 0), 0);
  const total = ord + part + (fraisActifs ? Number(f.frais || 0) : 0) - Number(f.remise || 0);
  const reste = total - it.montantPaye;
  const envoyer = useAction(() => post(`/api/interventions/${it.id}/compte-rendu`, {
    nbVetementsOrdinaires: Number(f.nb || 0),
    particuliers: lignes.filter((l) => l.designation).map((l) => ({ designation: l.designation, quantite: Number(l.quantite), prixUnitaire: Number(l.prixUnitaire), tarifId: l.tarifId || null })),
    fraisDeplacement: fraisActifs ? Number(f.frais || 0) : undefined, remise: Number(f.remise || 0), motifRemise: f.motifRemise,
    heureDebut: f.debut ? new Date(f.debut).toISOString() : null, heureFin: f.fin ? new Date(f.fin).toISOString() : null,
    observationsAgent: f.obs, lingeRemis: f.lingeRemis,
    paiement: f.payer && Number(f.montant) > 0 ? { montant: Number(f.montant), mode: f.mode, reference: f.reference } : null,
  }), { succes: "Compte rendu enregistré", onSuccess: onFermer });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Vêtements ordinaires (× ${fcfa(it.prixUnitaireOrdinaire)})`} aide="Chemise, T-shirt, pantalon, jupe, habit ordinaire"><Input type="number" min={0} inputMode="numeric" value={f.nb} onChange={(e) => setF({ ...f, nb: e.target.value })} /></Field>
        <div className="rounded-lg bg-gray-50 p-3 text-sm"><div>Montant ordinaire : <b>{fcfa(ord)}</b></div><div>Textiles particuliers : <b>{fcfa(part)}</b></div></div>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between"><span className="label mb-0">Textiles lourds / particuliers (prix négocié)</span><Button variante="secondaire" className="py-1" icone={<Plus className="h-4 w-4" />} onClick={() => setLignes([...lignes, { designation: "", quantite: "1", prixUnitaire: "" }])}>Ajouter</Button></div>
        {lignes.map((l, i) => (
          <div key={i} className="mb-2 grid grid-cols-12 gap-2">
            <div className="col-span-12 sm:col-span-5">
              <Input list="textiles" placeholder="Couette, drap, rideau…" value={l.designation} onChange={(e) => { const t = lourds.find((x: any) => x.article === e.target.value); const n = [...lignes]; n[i] = { ...l, designation: e.target.value, tarifId: t?.id }; setLignes(n); }} />
            </div>
            <Input className="col-span-3 sm:col-span-2" type="number" min={1} placeholder="Qté" value={l.quantite} onChange={(e) => { const n = [...lignes]; n[i] = { ...l, quantite: e.target.value }; setLignes(n); }} />
            <Input className="col-span-6 sm:col-span-4" type="number" min={0} placeholder="Prix négocié" value={l.prixUnitaire} onChange={(e) => { const n = [...lignes]; n[i] = { ...l, prixUnitaire: e.target.value }; setLignes(n); }} />
            <button className="col-span-3 flex items-center justify-center text-red-600 sm:col-span-1" onClick={() => setLignes(lignes.filter((_, j) => j !== i))} aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <datalist id="textiles">{lourds.map((t: any) => <option key={t.id} value={t.article} />)}</datalist>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {fraisActifs && <Field label="Frais de déplacement"><Input type="number" min={0} value={f.frais} onChange={(e) => setF({ ...f, frais: e.target.value })} /></Field>}
        {peut("interventions.remise") && <>
          <Field label="Réduction autorisée (FCFA)"><Input type="number" min={0} value={f.remise} onChange={(e) => setF({ ...f, remise: e.target.value })} /></Field>
          {Number(f.remise) > 0 && <Field label="Motif de la réduction"><Input value={f.motifRemise} onChange={(e) => setF({ ...f, motifRemise: e.target.value })} /></Field>}
        </>}
        <Field label="Heure de début"><Input type="datetime-local" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} /></Field>
        <Field label="Heure de fin"><Input type="datetime-local" value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} /></Field>
      </div>
      <Field label="Observations"><Textarea value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></Field>
      <label className="flex items-center gap-2 rounded-lg border p-3 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={f.lingeRemis} onChange={(e) => setF({ ...f, lingeRemis: e.target.checked })} />Je confirme la remise du linge au client</label>
      <div className="rounded-xl bg-nla-800 p-4 text-white"><div className="flex justify-between"><span>Montant total</span><b className="text-xl">{fcfa(total)}</b></div>{it.montantPaye > 0 && <div className="text-sm text-nla-100">Déjà payé : {fcfa(it.montantPaye)}</div>}</div>
      {peut("paiements.encaisser") && reste > 0 && (
        <div className="rounded-lg border p-3">
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={f.payer} onChange={(e) => setF({ ...f, payer: e.target.checked, montant: String(reste) })} />Le client paie maintenant</label>
          {f.payer && <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Montant reçu"><Input type="number" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
            <Field label="Mode"><Select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} options={MODES.map((m) => ({ value: m, label: lib(m) }))} /></Field>
            {f.mode !== "ESPECES" && <Field label="Référence"><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>}
          </div>}
        </div>
      )}
      <Button className="w-full py-3" onClick={() => envoyer.mutate(undefined)} chargement={envoyer.isPending} icone={<CheckCheck className="h-5 w-5" />}>Valider le compte rendu</Button>
    </div>
  );
}

export default function InterventionDetail() {
  const { id } = useParams();
  const { peut, user } = useAuth();
  const { notifier } = useToast();
  const { ouvrirPDF } = useDocuments();
  const { data: it, error, isLoading } = useApi<any>(`/api/interventions/${id}`);
  const gestion = peut("interventions.gerer");
  const agents = useApi<any[]>(gestion ? "/api/employes?mobiles=1" : null);
  const tricycles = useApi<any[]>(gestion ? "/api/tricycles" : null);
  const [modal, setModal] = useState<"" | "cr" | "paiement" | "annuler" | "cloturer" | "position">("");
  const [motif, setMotif] = useState("");
  const [posMan, setPosMan] = useState({ lat: "", lng: "" });
  const statut = useAction((s: string) => post(`/api/interventions/${id}/statut`, { statut: s }), { succes: "Statut mis à jour" });
  const affecter = useAction((b: any) => put(`/api/interventions/${id}`, b), { succes: "Affectation enregistrée" });
  const payer = useAction((p: any) => post(`/api/interventions/${id}/paiements`, p), { succes: (r: any) => `Paiement enregistré – reçu ${r.numeroRecu}`, onSuccess: (r: any) => { setModal(""); ouvrirPDF(`/api/documents/recu/${r.id}`, "Reçu " + r.numeroRecu); } });
  const cloturer = useAction((avecSolde: boolean) => post(`/api/interventions/${id}/cloturer`, { avecSolde }), { succes: "Intervention clôturée", onSuccess: () => setModal("") });
  const annuler = useAction(() => post(`/api/interventions/${id}/annuler`, { motif }), { succes: "Intervention annulée", onSuccess: () => setModal("") });
  const position = useAction((b: any) => post("/api/gps/positions", { interventionId: id, tricycleId: it?.tricycleId, ...b }), { succes: "Position enregistrée", onSuccess: () => setModal("") });
  const localiser = async () => {
    try { const p = await positionTelephone(); position.mutate({ ...p, source: "TELEPHONE_AGENT" }); }
    catch (e) { notifier((e as Error).message, "erreur"); setModal("position"); }
  };

  if (isLoading) return <Chargement />;
  if (error) return <Erreur erreur={error} />;
  const termine = ["CLOTUREE", "ANNULEE"].includes(it.statut);
  const realise = ["LAVAGE_TERMINE", "PAIEMENT_EFFECTUE", "CLOTUREE"].includes(it.statut);
  const reste = it.montantTotal - it.montantPaye;
  const estAgent = it.agentId && it.agentId === user?.employeId;
  const rangActuel = ORDRE.indexOf(it.statut);
  const mapsUrl = it.latitude ? `https://www.google.com/maps/search/?api=1&query=${it.latitude},${it.longitude}` : null;

  return (
    <div className="space-y-4">
      <PageHeader titre={`Intervention ${it.numero}`} sousTitre={`Demandée le ${dateHeure(it.dateDemande)}`}
        actions={<>
          <Badge statut={it.statut} />
          <Button variante="secondaire" icone={<Printer className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/ticket-intervention/${id}`, "Ticket d'intervention")}>Ticket</Button>
          {peut("documents.generer") && realise && <Button variante="secondaire" icone={<FileText className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/facture/intervention/${id}`, "Facture")}>Facture</Button>}
        </>} />

      {/* Actions rapides agent */}
      {!termine && (estAgent || gestion) && peut("interventions.rapport", "interventions.gerer") && (
        <Card titre="Actions">
          <div className="flex flex-wrap gap-2">
            {it.agentId && ETAPES_AGENT.filter((e) => ORDRE.indexOf(e.s) > rangActuel).slice(0, 1).map((e) => <Button key={e.s} onClick={() => statut.mutate(e.s)} chargement={statut.isPending} icone={<Navigation className="h-4 w-4" />}>{e.l}</Button>)}
            {it.agentId && peut("interventions.rapport") && (estAgent || gestion) && <Button variante="or" onClick={() => setModal("cr")} icone={<CheckCheck className="h-4 w-4" />}>{realise ? "Modifier le compte rendu" : "Saisir le compte rendu / terminer"}</Button>}
            {realise && reste > 0 && peut("paiements.encaisser") && <Button variante="secondaire" onClick={() => setModal("paiement")} icone={<Wallet className="h-4 w-4" />}>Encaisser</Button>}
            {peut("gps.saisir") && <Button variante="secondaire" onClick={localiser} chargement={position.isPending} icone={<Crosshair className="h-4 w-4" />}>Envoyer ma position</Button>}
            {gestion && realise && <Button onClick={() => setModal("cloturer")} icone={<CheckCheck className="h-4 w-4" />}>Clôturer</Button>}
            {gestion && <Button variante="fantome" className="text-red-600" onClick={() => setModal("annuler")} icone={<Ban className="h-4 w-4" />}>Annuler</Button>}
          </div>
          {gestion && rangActuel < ORDRE.indexOf("AGENT_AFFECTE") && (
            <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
              {["A_CONFIRMER", "CONFIRMEE"].filter((s) => ORDRE.indexOf(s) > rangActuel).map((s) => <Button key={s} variante="secondaire" onClick={() => statut.mutate(s)}>Marquer « {lib(s)} »</Button>)}
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card titre="Client & lieu">
          <div className="text-lg font-bold">{nomClient(it.client)}</div>
          <a href={`tel:${it.client.telephone}`} className="mb-2 flex items-center gap-1 text-nla-700"><Phone className="h-4 w-4" />{it.client.telephone}</a>
          <Ligne label="Quartier" valeur={it.quartier ?? "—"} />
          <Ligne label="Adresse" valeur={it.adresse ?? "—"} />
          <Ligne label="Point de repère" valeur={it.pointRepere ?? "—"} />
          <Ligne label="Souhaitée le" valeur={dateHeure(it.dateSouhaitee)} />
          <Ligne label="Vêtements estimés" valeur={it.nbVetementsEstime ?? "—"} />
          {mapsUrl ? <a href={mapsUrl} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 text-sm font-semibold text-nla-700"><MapPin className="h-4 w-4" />Itinéraire ({it.latitude.toFixed(5)}, {it.longitude.toFixed(5)})</a> : <p className="mt-2 text-xs text-gray-400">Lieu non géolocalisé</p>}
          {it.observations && <p className="mt-2 rounded bg-amber-50 p-2 text-sm">{it.observations}</p>}
        </Card>
        <Card titre="Affectation">
          {gestion && !termine ? (
            <div className="space-y-3">
              <Field label="Agent"><Select vide="— Non affecté —" value={it.agentId ?? ""} onChange={(e) => affecter.mutate({ agentId: e.target.value || null })} options={(agents.data ?? []).map((a) => ({ value: a.id, label: `${a.prenom} ${a.nom}` }))} /></Field>
              <Field label="Tricycle"><Select vide="— Aucun —" value={it.tricycleId ?? ""} onChange={(e) => affecter.mutate({ tricycleId: e.target.value || null })} options={(tricycles.data ?? []).map((t) => ({ value: t.id, label: `${t.code} – ${t.nom} (${lib(t.etat)})` }))} /></Field>
            </div>
          ) : (<><Ligne label="Agent" valeur={it.agent ? `${it.agent.prenom} ${it.agent.nom}` : "—"} /><Ligne label="Tricycle" valeur={it.tricycle ? `${it.tricycle.code} – ${it.tricycle.nom}` : "—"} /></>)}
          <div className="mt-3"><Ligne label="Début" valeur={dateHeure(it.heureDebut)} /><Ligne label="Fin" valeur={dateHeure(it.heureFin)} />
            {it.heureDebut && it.heureFin && <Ligne label="Durée" valeur={`${Math.round((+new Date(it.heureFin) - +new Date(it.heureDebut)) / 60000)} min`} />}
            <Ligne label="Linge remis" valeur={it.lingeRemis ? <Badge texte="Oui" couleur="green" /> : <Badge texte="Non" couleur="gray" />} />
          </div>
        </Card>
        <Card titre="Montants">
          {it.details.map((d: any) => <Ligne key={d.id} label={`${d.designation} × ${d.quantite}`} valeur={fcfa(d.montant)} />)}
          {it.fraisDeplacement > 0 && <Ligne label="Frais de déplacement" valeur={fcfa(it.fraisDeplacement)} />}
          {it.remise > 0 && <Ligne label={`Réduction${it.motifRemise ? ` (${it.motifRemise})` : ""}`} valeur={`− ${fcfa(it.remise)}`} />}
          <div className="mt-2 flex justify-between rounded-lg bg-nla-50 p-2 font-bold"><span>Total</span><span>{fcfa(it.montantTotal)}</span></div>
          <Ligne label="Payé" valeur={fcfa(it.montantPaye)} />
          <Ligne label="Reste à payer" valeur={<span className={reste > 0 ? "text-red-600" : ""}>{fcfa(reste)}</span>} />
          {!realise && <p className="mt-2 text-xs text-gray-500">Le montant réel est calculé lors du compte rendu de l'agent.</p>}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card titre="Historique des statuts">
          <ol className="relative ml-2 border-l-2 border-nla-100">
            {it.historique.map((h: any) => <li key={h.id} className="mb-3 ml-4"><span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-nla-600" /><div className="text-sm font-semibold">{lib(h.statut)}</div><div className="text-xs text-gray-500">{dateHeure(h.date)}{h.commentaire && ` — ${h.commentaire}`}</div></li>)}
          </ol>
        </Card>
        <Card titre="Paiements & positions">
          {it.paiements.map((p: any) => (
            <div key={p.id} className="flex items-center justify-between border-b py-2 text-sm">
              <div><b>{p.numeroRecu}</b> {p.annule && <Badge texte="Annulé" couleur="red" />}<div className="text-xs text-gray-500">{dateHeure(p.date)} • {lib(p.mode)}</div></div>
              <div className="flex items-center gap-2"><b>{fcfa(p.montant)}</b><button onClick={() => ouvrirPDF(`/api/documents/recu/${p.id}`, "Reçu")} className="text-nla-700" aria-label="Reçu"><Receipt className="h-4 w-4" /></button></div>
            </div>
          ))}
          {!it.paiements.length && <p className="text-sm text-gray-400">Aucun paiement</p>}
          <div className="mt-3 text-xs font-semibold uppercase text-gray-500">Positions enregistrées</div>
          {it.positions.map((p: any) => <div key={p.id} className="text-xs text-gray-600">{dateHeure(p.horodatage)} ({ilYa(p.horodatage)}) — {lib(p.source)} — {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}{p.precisionM ? ` ±${p.precisionM} m` : ""}</div>)}
          {!it.positions.length && <p className="text-xs text-gray-400">Aucune</p>}
        </Card>
      </div>

      <Modal ouvert={modal === "cr"} titre="Compte rendu de l'intervention" onFermer={() => setModal("")} large><CompteRendu it={it} onFermer={() => setModal("")} /></Modal>
      <Modal ouvert={modal === "paiement"} titre="Encaissement" onFermer={() => setModal("")}><PaiementForm reste={reste} chargement={payer.isPending} onValider={(p) => payer.mutate(p)} /></Modal>
      <Modal ouvert={modal === "cloturer"} titre="Clôturer l'intervention" onFermer={() => setModal("")}
        pied={<>{reste > 0 && <Button variante="secondaire" onClick={() => cloturer.mutate(true)}>Clôturer avec solde dû</Button>}<Button disabled={reste > 0} onClick={() => cloturer.mutate(false)} chargement={cloturer.isPending}>Clôturer</Button></>}>
        <p className="text-sm">Linge remis : <b>{it.lingeRemis ? "oui" : "non confirmé"}</b>. Reste à payer : <b>{fcfa(reste)}</b>.</p>
        {reste > 0 && <p className="mt-2 text-sm text-amber-700">Le solde restera enregistré comme dette du client.</p>}
      </Modal>
      <Modal ouvert={modal === "annuler"} titre="Annuler l'intervention" onFermer={() => setModal("")} pied={<Button variante="danger" disabled={motif.length < 3} onClick={() => annuler.mutate(undefined)} chargement={annuler.isPending}>Confirmer l'annulation</Button>}>
        <Field label="Motif (obligatoire)"><Textarea value={motif} onChange={(e) => setMotif(e.target.value)} /></Field>
      </Modal>
      <Modal ouvert={modal === "position"} titre="Saisie manuelle de la position" onFermer={() => setModal("")} pied={<Button disabled={!posMan.lat || !posMan.lng} onClick={() => position.mutate({ latitude: Number(posMan.lat.replace(",", ".")), longitude: Number(posMan.lng.replace(",", ".")), source: "MANUELLE" })}>Enregistrer</Button>}>
        <p className="mb-3 text-sm text-gray-600">Saisissez les coordonnées réelles (ex. relevées sur Google Maps). Elles seront enregistrées comme « saisie manuelle » avec l'heure actuelle.</p>
        <div className="grid grid-cols-2 gap-3"><Field label="Latitude"><Input placeholder="12.3714" value={posMan.lat} onChange={(e) => setPosMan({ ...posMan, lat: e.target.value })} /></Field><Field label="Longitude"><Input placeholder="-1.5197" value={posMan.lng} onChange={(e) => setPosMan({ ...posMan, lng: e.target.value })} /></Field></div>
      </Modal>
    </div>
  );
}
