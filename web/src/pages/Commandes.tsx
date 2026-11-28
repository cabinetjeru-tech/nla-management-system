import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Ban, Check, ClipboardList, FileSpreadsheet, FileText, Plus, Printer, Receipt, ScanLine, Search, Trash2, Wallet } from "lucide-react";
import { useApi, useAction, usePeriode } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { api, post } from "../lib/api";
import { date, dateHeure, fcfa, lib, MODES, nomClient, ymd } from "../lib/format";
import { Badge, Button, Card, Chargement, Erreur, Field, FiltrePeriode, Input, Ligne, Modal, PageHeader, Select, Table, Textarea, useToast } from "../components/ui";
import ClientPicker, { type ClientMin } from "../components/ClientPicker";
import { useDocuments } from "../components/Document";
import { PaiementForm } from "./InterventionDetail";

const STATUTS = ["RECU", "EN_ATTENTE", "EN_LAVAGE", "EN_SECHAGE", "EN_REPASSAGE", "EN_PLIAGE", "PRET", "LIVRE", "ANNULE"];
const ETAPES = ["TRI", "LAVAGE", "SECHAGE", "REPASSAGE", "PLIAGE", "CONTROLE_QUALITE", "PREPARATION", "REMISE_CLIENT"];

function NouvelleCommande({ ouvert, onFermer }: { ouvert: boolean; onFermer: () => void }) {
  const [client, setClient] = useState<ClientMin | null>(null);
  const prest = useApi<any[]>(ouvert ? "/api/prestations?activite=SIEGE&actifs=1" : null);
  const params = useApi<any>(ouvert ? "/api/parametres" : null);
  const agents = useApi<any[]>(ouvert ? "/api/employes" : null);
  const { peut } = useAuth();
  const nav = useNavigate();
  const { ouvrirPDF } = useDocuments();
  const vide = { prestationId: "", tarifId: "", article: "", quantite: "1", prixUnitaire: "" };
  const [lignes, setLignes] = useState([vide]);
  const delai = params.data?.siege.delaiRetraitJours ?? 2;
  const [f, setF] = useState({ remise: "0", datePrevueRetrait: "", agentId: "", observations: "", acompte: "", mode: "ESPECES", reference: "" });
  const prixLigne = (l: typeof vide) => {
    const p = prest.data?.find((x) => x.id === l.prestationId);
    const t = p?.tarifs.find((x: any) => x.id === l.tarifId);
    return t && !t.surDevis && t.prixUnitaire !== null ? t.prixUnitaire : l.prixUnitaire === "" ? null : Number(l.prixUnitaire);
  };
  const brut = lignes.reduce((s, l) => s + (prixLigne(l) ?? 0) * Number(l.quantite || 0), 0);
  const total = brut - Number(f.remise || 0);
  const creer = useAction(() => post("/api/commandes", {
    clientId: client?.id,
    lignes: lignes.filter((l) => l.prestationId && l.article).map((l) => ({ prestationId: l.prestationId, tarifId: l.tarifId || null, article: l.article, quantite: Number(l.quantite), prixUnitaire: l.prixUnitaire === "" ? null : Number(l.prixUnitaire) })),
    remise: Number(f.remise || 0), datePrevueRetrait: f.datePrevueRetrait || null, agentId: f.agentId || null, observations: f.observations,
    acompte: Number(f.acompte) > 0 ? { montant: Number(f.acompte), mode: f.mode, reference: f.reference } : null,
  }), {
    succes: (r: any) => `Commande ${r.numero} – ticket ${r.ticket}`,
    onSuccess: (r: any) => { onFermer(); setLignes([vide]); setClient(null); nav(`/commandes/${r.id}`); ouvrirPDF(`/api/documents/bon-depot/${r.id}`, "Bon de dépôt"); },
  });
  return (
    <Modal ouvert={ouvert} titre="Réception d'une commande (dépôt au siège)" onFermer={onFermer} large="xl" pied={<><div className="mr-auto self-center text-lg font-bold text-nla-800">Total : {fcfa(total)}</div><Button onClick={() => creer.mutate(undefined)} chargement={creer.isPending} disabled={!client}>Enregistrer et imprimer le bon de dépôt</Button></>}>
      <div className="space-y-4">
        <Field label="Client"><ClientPicker valeur={client} onChange={setClient} /></Field>
        <div>
          <div className="label">Articles déposés</div>
          <div className="space-y-2">
            {lignes.map((l, i) => {
              const p = prest.data?.find((x) => x.id === l.prestationId);
              const prixCat = prixLigne({ ...l, prixUnitaire: "" });
              const maj = (v: Partial<typeof vide>) => { const n = [...lignes]; n[i] = { ...l, ...v }; setLignes(n); };
              return (
                <div key={i} className="grid grid-cols-12 gap-2 rounded-lg bg-gray-50 p-2">
                  <Select className="col-span-12 md:col-span-3" vide="Traitement…" value={l.prestationId} onChange={(e) => maj({ prestationId: e.target.value, tarifId: "", prixUnitaire: "" })} options={(prest.data ?? []).map((x) => ({ value: x.id, label: x.libelle }))} />
                  <Input className="col-span-12 md:col-span-3" list={`art-${i}`} placeholder="Article (chemise, robe…)" value={l.article} onChange={(e) => { const t = p?.tarifs.find((x: any) => x.article.toLowerCase() === e.target.value.toLowerCase()); maj({ article: e.target.value, tarifId: t?.id ?? "" }); }} />
                  <datalist id={`art-${i}`}>{p?.tarifs.map((t: any) => <option key={t.id} value={t.article} />)}</datalist>
                  <Input className="col-span-3 md:col-span-1" type="number" min={1} value={l.quantite} onChange={(e) => maj({ quantite: e.target.value })} />
                  {prixCat !== null
                    ? <div className="col-span-5 self-center text-sm md:col-span-2">{fcfa(prixCat)} <span className="text-xs text-gray-500">(tarif)</span></div>
                    : <Input className="col-span-5 md:col-span-2" type="number" min={0} placeholder="Prix convenu" value={l.prixUnitaire} onChange={(e) => maj({ prixUnitaire: e.target.value })} />}
                  <div className="col-span-3 self-center text-right text-sm font-semibold md:col-span-2">{fcfa((prixLigne(l) ?? 0) * Number(l.quantite || 0))}</div>
                  <button className="col-span-1 text-red-600" onClick={() => setLignes(lignes.filter((_, j) => j !== i))} aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
          </div>
          <Button variante="secondaire" className="mt-2" icone={<Plus className="h-4 w-4" />} onClick={() => setLignes([...lignes, vide])}>Ajouter un article</Button>
          {prest.data && prest.data.every((p) => !p.tarifs.length) && <p className="mt-2 text-xs text-amber-700">Aucun tarif du siège n'est encore défini : saisissez le prix convenu, ou demandez au promoteur de compléter « Prestations & tarifs ».</p>}
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Retrait prévu le"><Input type="date" value={f.datePrevueRetrait || ymd(new Date(Date.now() + delai * 86400000))} onChange={(e) => setF({ ...f, datePrevueRetrait: e.target.value })} /></Field>
          <Field label="Agent responsable"><Select vide="—" value={f.agentId} onChange={(e) => setF({ ...f, agentId: e.target.value })} options={(agents.data ?? []).map((a) => ({ value: a.id, label: `${a.prenom} ${a.nom}` }))} /></Field>
          {peut("interventions.remise", "tarifs.gerer") && <Field label="Remise (FCFA)"><Input type="number" min={0} value={f.remise} onChange={(e) => setF({ ...f, remise: e.target.value })} /></Field>}
          {peut("paiements.encaisser") && <Field label="Acompte versé"><Input type="number" min={0} value={f.acompte} onChange={(e) => setF({ ...f, acompte: e.target.value })} /></Field>}
          {Number(f.acompte) > 0 && <Field label="Mode de paiement"><Select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} options={MODES.map((m) => ({ value: m, label: lib(m) }))} /></Field>}
          {Number(f.acompte) > 0 && f.mode !== "ESPECES" && <Field label="Référence"><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>}
        </div>
        <Field label="Observations (taches, défauts constatés…)"><Textarea value={f.observations} onChange={(e) => setF({ ...f, observations: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export default function Commandes() {
  const { peut } = useAuth();
  const [sp] = useSearchParams();
  const [statut, setStatut] = useState(sp.get("statut") ?? "");
  const [q, setQ] = useState("");
  const [toutes, setToutes] = useState(true);
  const [nouveau, setNouveau] = useState(false);
  const [ticket, setTicket] = useState("");
  const p = usePeriode(30);
  const nav = useNavigate();
  const { notifier } = useToast();
  const { exporter } = useDocuments();
  const url = `/api/commandes?taille=200&q=${encodeURIComponent(q)}${statut === "EN_COURS" ? "&enCours=1" : statut ? `&statut=${statut}` : ""}${toutes ? "" : `&${p.qs}`}`;
  const { data, error } = useApi<{ total: number; items: any[] }>(url, { refetchInterval: 30000 });
  const chercherTicket = async () => {
    try { const c = await api(`/api/commandes/ticket/${encodeURIComponent(ticket.trim())}`); nav(`/commandes/${c.id}`); }
    catch (e) { notifier((e as Error).message, "erreur"); }
  };
  const retard = (c: any) => !["PRET", "LIVRE", "ANNULE"].includes(c.statut) && c.datePrevueRetrait && new Date(c.datePrevueRetrait) < new Date();
  const items = sp.get("filtre") === "retard" ? data?.items.filter(retard) : data?.items;
  return (
    <div>
      <PageHeader titre="Laverie & pressing – commandes du siège" sousTitre="De la réception à la remise au client"
        actions={<>{peut("commandes.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setNouveau(true)}>Nouvelle commande</Button>}<Button variante="secondaire" icone={<FileSpreadsheet className="h-4 w-4" />} onClick={() => exporter(`/api/exports/commandes?${p.qs}`)}>Excel</Button></>} />
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Retrouver une commande par ticket ou numéro"><div className="flex gap-2"><Input className="w-56 font-mono uppercase" placeholder="Ex. K7P2QX" value={ticket} onChange={(e) => setTicket(e.target.value)} onKeyDown={(e) => e.key === "Enter" && chercherTicket()} /><Button onClick={chercherTicket} icone={<ScanLine className="h-4 w-4" />}>Rechercher</Button></div></Field>
        </div>
      </Card>
      <Card sansPadding>
        <div className="flex flex-wrap items-end gap-3 border-b p-3">
          <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><Input className="pl-9" placeholder="N°, client, téléphone…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select className="w-auto" value={statut} onChange={(e) => setStatut(e.target.value)} vide="Tous les statuts" options={[{ value: "EN_COURS", label: "En cours (non livrées)" }, ...STATUTS.map((s) => ({ value: s, label: lib(s) }))]} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={toutes} onChange={(e) => setToutes(e.target.checked)} />Toutes les dates</label>
          {!toutes && <FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} />}
        </div>
        <Erreur erreur={error} />
        <Table lignes={items} cle={(c) => c.id} onClic={(c) => nav(`/commandes/${c.id}`)} vide="Aucune commande" colonnes={[
          { titre: "N° / ticket", rendu: (c) => <div><b className="text-nla-800">{c.numero}</b><div className="font-mono text-xs text-or-600">{c.ticket}</div></div> },
          { titre: "Client", rendu: (c) => <div>{nomClient(c.client)}<div className="text-xs text-gray-500">{c.client.telephone}</div></div> },
          { titre: "Dépôt", rendu: (c) => date(c.dateDepot), masquerMobile: true },
          { titre: "Retrait prévu", rendu: (c) => <span className={retard(c) ? "font-semibold text-red-600" : ""}>{date(c.datePrevueRetrait)}</span>, masquerMobile: true },
          { titre: "Statut", rendu: (c) => <Badge statut={c.statut} /> },
          { titre: "Total", rendu: (c) => <div className="text-right">{fcfa(c.montantTotal)}{c.montantPaye < c.montantTotal && c.statut !== "ANNULE" && <div className="text-xs text-red-600">reste {fcfa(c.montantTotal - c.montantPaye)}</div>}</div> },
        ]} />
      </Card>
      <NouvelleCommande ouvert={nouveau} onFermer={() => setNouveau(false)} />
    </div>
  );
}

export function CommandeDetail() {
  const { id } = useParams();
  const { peut } = useAuth();
  const { ouvrirPDF } = useDocuments();
  const { data: c, error, isLoading } = useApi<any>(`/api/commandes/${id}`);
  const agents = useApi<any[]>(peut("commandes.suivi") ? "/api/employes" : null);
  const [modal, setModal] = useState<"" | "paiement" | "annuler" | "etape">("");
  const [etape, setEtape] = useState({ etape: "", agentId: "", commentaire: "" });
  const [motif, setMotif] = useState("");
  const avancer = useAction((b: any) => post(`/api/commandes/${id}/etape`, b), { succes: "Étape enregistrée", onSuccess: () => setModal("") });
  const payer = useAction((p: any) => post(`/api/commandes/${id}/paiements`, p), { succes: (r: any) => `Paiement enregistré – reçu ${r.numeroRecu}`, onSuccess: (r: any) => { setModal(""); ouvrirPDF(`/api/documents/recu/${r.id}`, "Reçu"); } });
  const annuler = useAction(() => post(`/api/commandes/${id}/annuler`, { motif }), { succes: "Commande annulée", onSuccess: () => setModal("") });
  if (isLoading) return <Chargement />;
  if (error) return <Erreur erreur={error} />;
  const fini = ["LIVRE", "ANNULE"].includes(c.statut);
  const reste = c.montantTotal - c.montantPaye;
  const faites = new Set(c.etapes.map((e: any) => e.etape));
  return (
    <div className="space-y-4">
      <PageHeader titre={`Commande ${c.numero}`} sousTitre={`Déposée le ${dateHeure(c.dateDepot)}`} actions={<>
        <Badge statut={c.statut} />
        <Button variante="secondaire" icone={<Printer className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/bon-depot/${id}`, "Bon de dépôt")}>Bon de dépôt</Button>
        <Button variante="secondaire" icone={<ClipboardList className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/bon-travail/${id}`, "Fiche de travail")}>Fiche de travail</Button>
        {peut("documents.generer") && <Button variante="secondaire" icone={<FileText className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/facture/commande/${id}`, "Facture")}>Facture</Button>}
      </>} />
      <div className="card flex flex-wrap items-center justify-center gap-6 border-or-300 bg-gradient-to-r from-nla-800 to-nla-700 p-4 text-white">
        <div className="text-center"><div className="text-xs uppercase tracking-widest text-or-300">Ticket</div><div className="font-mono text-3xl font-bold tracking-[0.3em]">{c.ticket}</div></div>
        <div className="text-center"><div className="text-xs uppercase tracking-widest text-or-300">Retrait prévu</div><div className="text-xl font-bold">{date(c.datePrevueRetrait)}</div></div>
        <div className="text-center"><div className="text-xs uppercase tracking-widest text-or-300">Reste à payer</div><div className="text-xl font-bold">{fcfa(reste)}</div></div>
      </div>

      {!fini && peut("commandes.suivi") && (
        <Card titre="Suivi du traitement">
          <div className="flex flex-wrap gap-2">
            {ETAPES.map((e) => (
              <button key={e} onClick={() => { setEtape({ etape: e, agentId: "", commentaire: "" }); setModal("etape"); }}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${faites.has(e) ? "border-nla-600 bg-nla-600 text-white" : e === "REMISE_CLIENT" ? "border-or-500 text-or-600 hover:bg-amber-50" : "border-gray-300 text-gray-700 hover:border-nla-600 hover:bg-nla-50"}`}>
                {faites.has(e) && <Check className="h-4 w-4" />}{lib(e)}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
            {reste > 0 && peut("paiements.encaisser") && <Button variante="or" icone={<Wallet className="h-4 w-4" />} onClick={() => setModal("paiement")}>Encaisser</Button>}
            {peut("commandes.gerer") && <Button variante="fantome" className="text-red-600" icone={<Ban className="h-4 w-4" />} onClick={() => setModal("annuler")}>Annuler la commande</Button>}
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card titre="Articles" className="lg:col-span-2" sansPadding>
          <Table lignes={c.details} cle={(d: any) => d.id} colonnes={[
            { titre: "Article", rendu: (d: any) => <b>{d.article}</b> }, { titre: "Traitement", rendu: (d: any) => d.prestation.libelle },
            { titre: "Qté", rendu: (d: any) => d.quantite }, { titre: "P.U.", rendu: (d: any) => fcfa(d.prixUnitaire) }, { titre: "Montant", rendu: (d: any) => fcfa(d.montant), className: "text-right" },
          ]} />
          <div className="border-t p-4">
            {c.remise > 0 && <Ligne label="Remise" valeur={`− ${fcfa(c.remise)}`} />}
            <Ligne label="Total" valeur={<b>{fcfa(c.montantTotal)}</b>} />
            <Ligne label="Payé" valeur={fcfa(c.montantPaye)} />
            <Ligne label="Reste" valeur={<span className={reste > 0 ? "text-red-600" : ""}>{fcfa(reste)}</span>} />
            {c.observations && <p className="mt-2 whitespace-pre-line rounded bg-amber-50 p-2 text-sm">{c.observations}</p>}
          </div>
        </Card>
        <div className="space-y-4">
          <Card titre="Client">
            <div className="font-bold">{nomClient(c.client)}</div>
            <a className="text-nla-700" href={`tel:${c.client.telephone}`}>{c.client.telephone}</a>
            <Ligne label="Agent responsable" valeur={c.agent ? `${c.agent.prenom} ${c.agent.nom}` : "—"} />
            {c.dateRemise && <Ligne label="Remise au client" valeur={dateHeure(c.dateRemise)} />}
          </Card>
          <Card titre="Fiche de suivi">
            <ol className="relative ml-2 border-l-2 border-nla-100">
              {c.etapes.map((e: any) => <li key={e.id} className="mb-3 ml-4"><span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-nla-600" /><div className="text-sm font-semibold">{lib(e.etape)}</div><div className="text-xs text-gray-500">{dateHeure(e.date)}{e.agent && ` • ${e.agent.prenom} ${e.agent.nom}`}{e.commentaire && ` — ${e.commentaire}`}</div></li>)}
            </ol>
          </Card>
          <Card titre="Paiements">
            {c.paiements.map((p: any) => <div key={p.id} className="flex items-center justify-between border-b py-1.5 text-sm"><div>{p.numeroRecu} {p.annule && <Badge texte="Annulé" couleur="red" />}<div className="text-xs text-gray-500">{dateHeure(p.date)} • {lib(p.mode)}</div></div><div className="flex items-center gap-2"><b>{fcfa(p.montant)}</b><button className="text-nla-700" onClick={() => ouvrirPDF(`/api/documents/recu/${p.id}`, "Reçu")} aria-label="Reçu"><Receipt className="h-4 w-4" /></button></div></div>)}
            {!c.paiements.length && <p className="text-sm text-gray-400">Aucun paiement</p>}
          </Card>
        </div>
      </div>

      <Modal ouvert={modal === "etape"} titre={`Étape : ${lib(etape.etape)}`} onFermer={() => setModal("")}
        pied={<>{etape.etape === "REMISE_CLIENT" && reste > 0 && peut("commandes.gerer") && <Button variante="secondaire" onClick={() => avancer.mutate({ ...etape, agentId: etape.agentId || null, avecSolde: true })}>Remettre avec solde dû</Button>}<Button disabled={etape.etape === "REMISE_CLIENT" && reste > 0} chargement={avancer.isPending} onClick={() => avancer.mutate({ ...etape, agentId: etape.agentId || null })}>Valider l'étape</Button></>}>
        <div className="space-y-3">
          {etape.etape === "REMISE_CLIENT" && reste > 0 && <p className="rounded bg-red-50 p-2 text-sm text-red-700">Reste à payer : {fcfa(reste)}. Encaissez avant la remise.</p>}
          <Field label="Agent ayant réalisé l'étape"><Select vide="—" value={etape.agentId} onChange={(e) => setEtape({ ...etape, agentId: e.target.value })} options={(agents.data ?? []).map((a) => ({ value: a.id, label: `${a.prenom} ${a.nom}` }))} /></Field>
          <Field label="Commentaire"><Textarea value={etape.commentaire} onChange={(e) => setEtape({ ...etape, commentaire: e.target.value })} /></Field>
        </div>
      </Modal>
      <Modal ouvert={modal === "paiement"} titre="Encaissement" onFermer={() => setModal("")}><PaiementForm reste={reste} chargement={payer.isPending} onValider={(p) => payer.mutate(p)} /></Modal>
      <Modal ouvert={modal === "annuler"} titre="Annuler la commande" onFermer={() => setModal("")} pied={<Button variante="danger" disabled={motif.length < 3} onClick={() => annuler.mutate(undefined)}>Confirmer</Button>}>
        <Field label="Motif (obligatoire)"><Textarea value={motif} onChange={(e) => setMotif(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}
