import { useEffect, useRef, useState } from "react";
import { DatabaseBackup, Download, FileJson, RotateCcw, Smartphone, Upload, Wifi, WifiOff } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { getToken, post, put } from "../lib/api";
import { dateHeure, lib } from "../lib/format";
import { Badge, Button, Card, Field, Input, Ligne, Modal, Onglets, PageHeader, Table, Textarea } from "../components/ui";
import { useDocuments } from "../components/Document";

export function Sauvegardes() {
  const { data } = useApi<any>("/api/sauvegardes");
  const { exporter } = useDocuments();
  const [rest, setRest] = useState<any | null>(null);
  const sauver = useAction(() => post("/api/sauvegardes"), { succes: (r: any) => `Sauvegarde réussie : ${r.fichier}` });
  const restaurer = useAction(() => post("/api/sauvegardes/restaurer", { fichier: rest.fichier, confirmation: rest.confirmation }), { succes: "Base restaurée. Reconnectez-vous.", onSuccess: () => { setRest(null); setTimeout(() => location.reload(), 1500); } });
  const fichierRef = useRef<HTMLInputElement>(null);
  const importer = useAction(async (f: File) => {
    const r = await fetch("/api/sauvegardes/importer", { method: "POST", headers: { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/octet-stream" }, body: f });
    const j = await r.json();
    if (!r.ok) throw new Error(j.erreur ?? "Import impossible");
    return j;
  }, { succes: (r: any) => `Fichier importé : ${r.fichier}. Vous pouvez maintenant le restaurer.` });
  const taille = (o: number | null) => (o === null ? "—" : o > 1e6 ? `${(o / 1e6).toFixed(1)} Mo` : `${Math.round(o / 1e3)} Ko`);
  return (
    <div className="space-y-4">
      <PageHeader titre="Sauvegardes" sousTitre="Copie complète de la base PostgreSQL" actions={<>
        <Button icone={<DatabaseBackup className="h-4 w-4" />} chargement={sauver.isPending} onClick={() => sauver.mutate(undefined)}>Sauvegarder maintenant</Button>
        <Button variante="secondaire" icone={<Upload className="h-4 w-4" />} chargement={importer.isPending} onClick={() => fichierRef.current?.click()}>Importer un fichier</Button>
        <Button variante="secondaire" icone={<FileJson className="h-4 w-4" />} onClick={() => exporter("/api/sauvegardes/export-json")}>Export complet (JSON)</Button>
        <input ref={fichierRef} type="file" accept=".nlabak" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importer.mutate(f); e.target.value = ""; }} />
      </>} />
      {data && <Card titre="Emplacements">
        <Ligne label="Dossier principal (ordinateur du siège)" valeur={<span className="font-mono text-xs">{data.dossiers.principal}</span>} />
        <Ligne label="Support secondaire (clé USB / disque externe)" valeur={data.dossiers.secondaire ? <span className="font-mono text-xs">{data.dossiers.secondaire} {data.dossiers.secondaireDisponible ? <Badge texte="Branché" couleur="green" /> : <Badge texte="Non branché" couleur="red" />}</span> : <span className="text-amber-700">Non configuré (menu Paramètres › Sauvegarde automatique)</span>} />
        <p className="mt-2 text-xs text-gray-500">Une sauvegarde sur le même disque ne protège pas contre une panne de l'ordinateur : branchez régulièrement le support externe et téléchargez une copie. Planification : menu Paramètres.</p>
      </Card>}
      <Card titre="Historique" sansPadding>
        <Table lignes={data?.sauvegardes} cle={(s: any) => s.id} vide="Aucune sauvegarde" colonnes={[
          { titre: "Date", rendu: (s: any) => dateHeure(s.date) }, { titre: "Type", rendu: (s: any) => lib(s.type === "MANUELLE" ? "MANUELLE_S" : s.type) },
          { titre: "Fichier", rendu: (s: any) => <span className="font-mono text-xs">{s.fichier}</span>, masquerMobile: true }, { titre: "Taille", rendu: (s: any) => taille(s.tailleOctets) },
          { titre: "Statut", rendu: (s: any) => <div><Badge statut={s.statut} />{s.message && s.statut === "ECHOUEE" && <div className="max-w-xs truncate text-xs text-red-600" title={s.message}>{s.message}</div>}</div> },
          { titre: "", rendu: (s: any) => s.present && <div className="flex justify-end gap-1"><Button variante="fantome" className="px-2 py-1" title="Télécharger" onClick={() => exporter(`/api/sauvegardes/telecharger/${s.fichier}`)}><Download className="h-4 w-4" /></Button><Button variante="fantome" className="px-2 py-1 text-red-600" title="Restaurer" onClick={() => setRest({ fichier: s.fichier, confirmation: "" })}><RotateCcw className="h-4 w-4" /></Button></div> },
        ]} />
      </Card>
      <Modal ouvert={!!rest} titre="Restaurer une sauvegarde" onFermer={() => setRest(null)} pied={<Button variante="danger" disabled={rest?.confirmation !== "RESTAURER"} chargement={restaurer.isPending} onClick={() => restaurer.mutate(undefined)}>Restaurer</Button>}>
        {rest && <div className="space-y-3 text-sm">
          <p className="rounded bg-red-50 p-3 text-red-800">Toutes les données actuelles seront remplacées par celles du fichier <b>{rest.fichier}</b>. Une sauvegarde de sécurité de l'état actuel sera réalisée automatiquement juste avant.</p>
          <Field label="Saisissez RESTAURER pour confirmer"><Input value={rest.confirmation} onChange={(e) => setRest({ ...rest, confirmation: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  );
}

export function Journal() {
  const [onglet, setOnglet] = useState("actions");
  const actions = useApi<any[]>(onglet === "actions" ? "/api/journal/actions" : null);
  const connexions = useApi<any[]>(onglet === "connexions" ? "/api/journal/connexions" : null);
  return (
    <div>
      <PageHeader titre="Journal d'activité" sousTitre="Historique des opérations et des connexions" />
      <Onglets actif={onglet} onChange={setOnglet} onglets={[{ id: "actions", label: "Opérations" }, { id: "connexions", label: "Connexions" }]} />
      <Card sansPadding>
        {onglet === "actions" ? <Table lignes={actions.data} cle={(a: any) => a.id} colonnes={[
          { titre: "Date", rendu: (a: any) => dateHeure(a.date) }, { titre: "Utilisateur", rendu: (a: any) => a.utilisateur?.nomComplet ?? "Système" },
          { titre: "Action", rendu: (a: any) => <b className="text-xs">{a.action}</b> }, { titre: "Élément", rendu: (a: any) => a.entite },
          { titre: "Détails", rendu: (a: any) => <span className="block max-w-md truncate font-mono text-[11px] text-gray-500" title={JSON.stringify(a.details)}>{a.details ? JSON.stringify(a.details) : ""}</span>, masquerMobile: true },
        ]} /> : <Table lignes={connexions.data} cle={(a: any) => a.id} colonnes={[
          { titre: "Date", rendu: (a: any) => dateHeure(a.date) }, { titre: "Identifiant", rendu: (a: any) => a.identifiant },
          { titre: "Résultat", rendu: (a: any) => a.succes ? <Badge texte="Réussie" couleur="green" /> : <Badge texte={a.motif ?? "Échec"} couleur="red" /> },
          { titre: "Adresse IP", rendu: (a: any) => a.ip }, { titre: "Appareil", rendu: (a: any) => <span className="block max-w-xs truncate text-xs text-gray-500">{a.agentUtilisateur}</span>, masquerMobile: true },
        ]} />}
      </Card>
    </div>
  );
}

export function AccesTelephones() {
  const { data } = useApi<any>("/api/systeme/reseau");
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader titre="Accès depuis les téléphones" sousTitre="Réseau Wi-Fi local de l'entreprise – sans Internet" />
      {data && !data.accesReseau && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0" />
          <div><b>L'accès depuis les téléphones est désactivé.</b> Les téléphones ne peuvent pas se connecter. Pour l'activer : menu <b>Fichier › Accès depuis les téléphones (Wi-Fi)</b> de l'application.</div>
        </div>
      )}
      <Card titre={<span className="flex items-center gap-2"><Wifi className="h-5 w-5" />Adresse(s) à communiquer aux employés</span>}>
        {data?.adresses.length ? data.adresses.map((a: any) => (
          <div key={a.adresse} className="mb-3 rounded-xl border-2 border-nla-200 bg-nla-50 p-4">
            <div className="font-mono text-2xl font-bold text-nla-800">{a.url}</div>
            {a.urlSecurisee && <div className="mt-1 font-mono text-sm text-gray-700">{a.urlSecurisee} <span className="font-sans text-xs text-gray-500">(sécurisée – nécessaire pour la localisation GPS du téléphone)</span></div>}
            <div className="mt-1 text-xs text-gray-500">Interface réseau : {a.interface}</div>
          </div>
        )) : <p className="text-sm text-red-600">Aucune connexion réseau détectée sur l'ordinateur serveur.</p>}
        <Ligne label="Nom de l'ordinateur serveur" valeur={data?.nomOrdinateur} />
        <Ligne label="Port" valeur={data?.port} />
      </Card>
      <Card titre={<span className="flex items-center gap-2"><Smartphone className="h-5 w-5" />Procédure pour un téléphone Android</span>}>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li>Connecter le téléphone au <b>même réseau Wi-Fi</b> que l'ordinateur du siège.</li>
          <li>Ouvrir Chrome et saisir l'adresse ci-dessus (ex. <span className="font-mono">http://192.168.1.100:3000</span>).</li>
          <li>Se connecter avec son identifiant personnel.</li>
          <li>Menu ⋮ de Chrome → « Ajouter à l'écran d'accueil » pour créer une icône NLA.</li>
          <li>Pour envoyer sa position GPS : utiliser l'adresse <b>https://…:3443</b>, accepter l'avertissement de sécurité (certificat local), puis autoriser la localisation.</li>
        </ol>
        <p className="mt-3 text-xs text-gray-500">Si la page ne s'ouvre pas : vérifier que l'ordinateur est allumé et que le logiciel NLA y est <b>ouvert</b> (les téléphones fonctionnent tant que le logiciel est ouvert sur l'ordinateur ; cochez « Lancer au démarrage de Windows » dans le menu Fichier), et que le réseau Wi-Fi de l'ordinateur est en profil « Privé ». L'adresse IP peut changer si la box redémarre : réservez-la dans la box (bail DHCP fixe) ou consultez cette page.</p>
      </Card>
    </div>
  );
}

export function Parametres() {
  const { data } = useApi<any>("/api/parametres");
  const [onglet, setOnglet] = useState("entreprise");
  const [v, setV] = useState<any>(null);
  useEffect(() => { if (data) setV(structuredClone(data)); }, [data]);
  const save = useAction((cle: string) => put(`/api/parametres/${cle}`, v[cle]), { succes: "Paramètres enregistrés" });
  if (!v) return null;
  const ch = (cle: string, k: string, type: "t" | "n" | "b" = "t") => ({
    value: type === "b" ? undefined : v[cle][k] ?? "", checked: type === "b" ? !!v[cle][k] : undefined,
    onChange: (e: any) => setV({ ...v, [cle]: { ...v[cle], [k]: type === "b" ? e.target.checked : type === "n" ? Number(e.target.value) : e.target.value } }),
  });
  return (
    <div className="max-w-3xl">
      <PageHeader titre="Paramètres" />
      <Onglets actif={onglet} onChange={setOnglet} onglets={[{ id: "entreprise", label: "Entreprise & documents" }, { id: "mobile", label: "Laverie mobile" }, { id: "siege", label: "Siège" }, { id: "sauvegarde", label: "Sauvegarde automatique" }]} />
      <Card>
        {onglet === "entreprise" && <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nom"><Input {...ch("entreprise", "nom")} /></Field><Field label="Sous-titre"><Input {...ch("entreprise", "sousTitre")} /></Field>
          <Field label="Slogan" className="sm:col-span-2"><Input {...ch("entreprise", "slogan")} /></Field>
          <Field label="Téléphone officiel (documents)"><Input {...ch("entreprise", "telephone")} /></Field><Field label="Ville"><Input {...ch("entreprise", "ville")} /></Field>
          <Field label="Adresse" className="sm:col-span-2"><Input {...ch("entreprise", "adresse")} /></Field>
          <Field label="N° IFU"><Input {...ch("entreprise", "ifu")} /></Field><Field label="N° RCCM"><Input {...ch("entreprise", "rccm")} /></Field>
          <Field label="Pied de page des documents" className="sm:col-span-2"><Textarea {...ch("entreprise", "piedDePage")} /></Field>
        </div>}
        {onglet === "mobile" && <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Prix d'un vêtement ordinaire (FCFA)" aide="S'applique aux nouvelles interventions."><Input type="number" {...ch("mobile", "prixVetementOrdinaire", "n")} /></Field>
          <Field label="Durée indicative d'une intervention (min)"><Input type="number" {...ch("mobile", "dureeIndicativeMinutes", "n")} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" {...ch("mobile", "fraisDeplacementActifs", "b")} />Appliquer des frais de déplacement</label>
          {v.mobile.fraisDeplacementActifs && <Field label="Frais de déplacement par défaut (FCFA)"><Input type="number" {...ch("mobile", "fraisDeplacementDefaut", "n")} /></Field>}
          <p className="text-xs text-gray-500 sm:col-span-2">L'eau est fournie par le client : aucun frais d'eau n'est ajouté aux interventions.</p>
        </div>}
        {onglet === "siege" && <Field label="Délai de retrait par défaut (jours)"><Input type="number" {...ch("siege", "delaiRetraitJours", "n")} /></Field>}
        {onglet === "sauvegarde" && <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" {...ch("sauvegarde", "active", "b")} />Sauvegarde automatique quotidienne</label>
          <Field label="Heure de la sauvegarde" aide="Si le logiciel est fermé à cette heure-là, la sauvegarde est faite à la prochaine ouverture."><Input type="time" {...ch("sauvegarde", "heure")} /></Field>
          <Field label="Nombre de sauvegardes automatiques conservées"><Input type="number" {...ch("sauvegarde", "conserverNombre", "n")} /></Field>
          <Field label="Copie sur un support externe (clé USB, disque)" className="sm:col-span-2" aide="Exemple : E:\NLA-Sauvegardes. La copie est faite à chaque sauvegarde quand le support est branché."><Input placeholder="E:\NLA-Sauvegardes" {...ch("sauvegarde", "dossierSecondaire")} /></Field>
        </div>}
        <div className="mt-4"><Button chargement={save.isPending} onClick={() => save.mutate(onglet)}>Enregistrer</Button></div>
      </Card>
    </div>
  );
}
