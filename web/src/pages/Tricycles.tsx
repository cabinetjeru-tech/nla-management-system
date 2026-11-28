import { useState } from "react";
import { Crosshair, Pencil, Plus, Radio } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { post, put } from "../lib/api";
import { positionTelephone } from "../lib/geo";
import { date, dateHeure, ilYa, lib } from "../lib/format";
import { Badge, Button, Card, Field, Input, Ligne, Modal, PageHeader, Select, Textarea, useToast } from "../components/ui";

export default function Tricycles() {
  const { peut } = useAuth();
  const { notifier } = useToast();
  const { data } = useApi<any[]>("/api/tricycles");
  const agents = useApi<any[]>(peut("tricycles.gerer") ? "/api/employes?mobiles=1" : null);
  const [t, setT] = useState<any | null>(null);
  const [gps, setGps] = useState<any | null>(null);
  const [pos, setPos] = useState<any | null>(null);
  const save = useAction(() => {
    const b = { nom: t.nom, modele: t.modele, fabricant: t.fabricant, dateMiseService: t.dateMiseService || null, etat: t.etat, agentResponsableId: t.agentResponsableId || null, observations: t.observations };
    return t.id ? put(`/api/tricycles/${t.id}`, b) : post("/api/tricycles", { ...b, code: t.code });
  }, { succes: "Tricycle enregistré", onSuccess: () => setT(null) });
  const saveGps = useAction(() => put(`/api/tricycles/${gps.tricycleId}/gps`, { identifiantDispositif: gps.identifiantDispositif, fournisseur: gps.fournisseur, modele: gps.modele, protocole: gps.protocole, apiDisponible: gps.apiDisponible, notes: gps.notes }), { succes: "Dispositif GPS enregistré", onSuccess: () => setGps(null) });
  const savePos = useAction((b: any) => post("/api/gps/positions", b), { succes: "Position enregistrée", onSuccess: () => setPos(null) });
  const viaTel = async (tricycleId: string) => {
    try { const p = await positionTelephone(); savePos.mutate({ tricycleId, ...p, source: "TELEPHONE_AGENT" }); } catch (e) { notifier((e as Error).message, "erreur"); }
  };
  return (
    <div>
      <PageHeader titre="Tricycles solaires LAVATOR" sousTitre="Parc, affectations et dispositifs GPS" actions={peut("tricycles.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setT({ code: "", nom: "", modele: "", fabricant: "LAVATOR", etat: "OPERATIONNEL", agentResponsableId: "", dateMiseService: "", observations: "" })}>Nouveau tricycle</Button>} />
      <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <b>Intégration GPS :</b> la connexion automatique au GPS des tricycles LAVATOR n'est pas encore active. Elle nécessite d'identifier le modèle du dispositif, son protocole, son fournisseur et l'existence d'une API ou d'un flux de données (renseignez-les dans la fiche « Dispositif GPS »). En attendant, les positions proviennent d'une saisie manuelle ou du téléphone de l'agent, toujours avec leur date réelle.
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.map((x) => (
          <Card key={x.id} titre={<span>{x.code} – {x.nom}</span>} actions={<Badge statut={x.etat} />}>
            <Ligne label="Modèle" valeur={[x.fabricant, x.modele].filter(Boolean).join(" ") || "—"} />
            <Ligne label="Mise en service" valeur={date(x.dateMiseService)} />
            <Ligne label="Agent responsable" valeur={x.agentResponsable ? `${x.agentResponsable.prenom} ${x.agentResponsable.nom}` : "—"} />
            <Ligne label="Dispositif GPS" valeur={x.gpsDevice ? `${x.gpsDevice.identifiantDispositif}${x.gpsDevice.integrationActive ? " (connecté)" : " (non connecté)"}` : "Non renseigné"} />
            <Ligne label="Dernière position" valeur={x.dernierePosition ? <span title={dateHeure(x.dernierePosition.horodatage)}>{ilYa(x.dernierePosition.horodatage)} <span className="text-xs text-gray-500">({lib(x.dernierePosition.source)})</span></span> : <span className="text-gray-400">Aucune</span>} />
            {x.dernierePosition && <Ligne label="Date de transmission" valeur={dateHeure(x.dernierePosition.horodatage)} />}
            <div className="mt-3 flex flex-wrap gap-2">
              {peut("gps.saisir") && <Button variante="secondaire" className="py-1" icone={<Crosshair className="h-4 w-4" />} onClick={() => viaTel(x.id)}>Ma position</Button>}
              {peut("gps.saisir") && <Button variante="fantome" className="py-1" onClick={() => setPos({ tricycleId: x.id, lat: "", lng: "", horodatage: "", commentaire: "" })}>Saisie manuelle</Button>}
              {peut("tricycles.gerer") && <Button variante="fantome" className="py-1" icone={<Radio className="h-4 w-4" />} onClick={() => setGps({ tricycleId: x.id, identifiantDispositif: "", fournisseur: "", modele: "", protocole: "", apiDisponible: false, notes: "", ...x.gpsDevice })}>GPS</Button>}
              {peut("tricycles.gerer") && <Button variante="fantome" className="py-1" icone={<Pencil className="h-4 w-4" />} onClick={() => setT({ ...x, dateMiseService: x.dateMiseService?.slice(0, 10) ?? "", agentResponsableId: x.agentResponsableId ?? "" })}>Modifier</Button>}
            </div>
          </Card>
        ))}
      </div>
      {data && !data.length && <Card><p className="text-sm text-gray-500">Aucun tricycle enregistré.</p></Card>}
      <Modal ouvert={!!t} titre={t?.id ? "Modifier le tricycle" : "Nouveau tricycle"} onFermer={() => setT(null)} pied={<Button chargement={save.isPending} onClick={() => save.mutate(undefined)}>Enregistrer</Button>}>
        {t && <div className="grid gap-3 sm:grid-cols-2">
          {!t.id && <Field label="Code"><Input value={t.code} onChange={(e) => setT({ ...t, code: e.target.value })} placeholder="TRI-01" /></Field>}
          <Field label="Nom / numéro"><Input value={t.nom} onChange={(e) => setT({ ...t, nom: e.target.value })} /></Field>
          <Field label="Fabricant"><Input value={t.fabricant ?? ""} onChange={(e) => setT({ ...t, fabricant: e.target.value })} /></Field>
          <Field label="Modèle"><Input value={t.modele ?? ""} onChange={(e) => setT({ ...t, modele: e.target.value })} /></Field>
          <Field label="Mise en service"><Input type="date" value={t.dateMiseService} onChange={(e) => setT({ ...t, dateMiseService: e.target.value })} /></Field>
          <Field label="État"><Select value={t.etat} onChange={(e) => setT({ ...t, etat: e.target.value })} options={["OPERATIONNEL", "EN_MAINTENANCE", "EN_PANNE", "HORS_SERVICE"].map((v) => ({ value: v, label: lib(v) }))} /></Field>
          <Field label="Agent responsable" className="sm:col-span-2"><Select vide="—" value={t.agentResponsableId} onChange={(e) => setT({ ...t, agentResponsableId: e.target.value })} options={(agents.data ?? []).map((a) => ({ value: a.id, label: `${a.prenom} ${a.nom}` }))} /></Field>
          <Field label="Observations" className="sm:col-span-2"><Textarea value={t.observations ?? ""} onChange={(e) => setT({ ...t, observations: e.target.value })} /></Field>
        </div>}
      </Modal>
      <Modal ouvert={!!gps} titre="Identification du dispositif GPS" onFermer={() => setGps(null)} pied={<Button disabled={!gps?.identifiantDispositif} chargement={saveGps.isPending} onClick={() => saveGps.mutate(undefined)}>Enregistrer</Button>}>
        {gps && <div className="space-y-3">
          <p className="text-sm text-gray-600">Ces informations sont nécessaires avant tout développement de connexion automatique. Demandez-les à LAVATOR.</p>
          <Field label="Identifiant du dispositif (IMEI / n° de série)"><Input value={gps.identifiantDispositif} onChange={(e) => setGps({ ...gps, identifiantDispositif: e.target.value })} /></Field>
          <Field label="Fournisseur du GPS"><Input value={gps.fournisseur ?? ""} onChange={(e) => setGps({ ...gps, fournisseur: e.target.value })} /></Field>
          <Field label="Modèle"><Input value={gps.modele ?? ""} onChange={(e) => setGps({ ...gps, modele: e.target.value })} /></Field>
          <Field label="Protocole (si connu)"><Input value={gps.protocole ?? ""} onChange={(e) => setGps({ ...gps, protocole: e.target.value })} placeholder="Ex. GT06, TK103, plateforme web…" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={gps.apiDisponible} onChange={(e) => setGps({ ...gps, apiDisponible: e.target.checked })} />Le fournisseur propose une API / un flux de données</label>
          <Field label="Notes"><Textarea value={gps.notes ?? ""} onChange={(e) => setGps({ ...gps, notes: e.target.value })} /></Field>
        </div>}
      </Modal>
      <Modal ouvert={!!pos} titre="Saisie manuelle d'une position" onFermer={() => setPos(null)} pied={<Button disabled={!pos?.lat || !pos?.lng} onClick={() => savePos.mutate({ tricycleId: pos.tricycleId, latitude: Number(pos.lat.replace(",", ".")), longitude: Number(pos.lng.replace(",", ".")), source: "MANUELLE", horodatage: pos.horodatage ? new Date(pos.horodatage).toISOString() : undefined, commentaire: pos.commentaire })}>Enregistrer</Button>}>
        {pos && <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude"><Input value={pos.lat} onChange={(e) => setPos({ ...pos, lat: e.target.value })} placeholder="12.3714" /></Field>
          <Field label="Longitude"><Input value={pos.lng} onChange={(e) => setPos({ ...pos, lng: e.target.value })} placeholder="-1.5197" /></Field>
          <Field label="Date et heure réelles du relevé" className="col-span-2" aide="Laisser vide = maintenant"><Input type="datetime-local" value={pos.horodatage} onChange={(e) => setPos({ ...pos, horodatage: e.target.value })} /></Field>
          <Field label="Commentaire" className="col-span-2"><Input value={pos.commentaire} onChange={(e) => setPos({ ...pos, commentaire: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  );
}
