import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useApi, useAction } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { del, post, put } from "../lib/api";
import { dateHeure } from "../lib/format";
import { Badge, Button, Card, Field, Input, Modal, Onglets, PageHeader, Select, Table } from "../components/ui";

export default function Utilisateurs() {
  const { peut } = useAuth();
  const [onglet, setOnglet] = useState(peut("utilisateurs.gerer") ? "utilisateurs" : "roles");
  const users = useApi<any[]>(peut("utilisateurs.gerer") ? "/api/utilisateurs" : null);
  const roles = useApi<any[]>("/api/roles");
  const perms = useApi<any[]>("/api/permissions");
  const employes = useApi<any[]>(peut("utilisateurs.gerer") ? "/api/employes" : null);
  const [u, setU] = useState<any | null>(null);
  const [r, setR] = useState<any | null>(null);
  const saveU = useAction(() => {
    const b = { identifiant: u.identifiant, nomComplet: u.nomComplet, roleId: u.roleId, employeId: u.employeId || null, motDePasse: u.motDePasse || undefined, actif: u.actif };
    return u.id ? put(`/api/utilisateurs/${u.id}`, { ...b, identifiant: undefined }) : post("/api/utilisateurs", b);
  }, { succes: "Utilisateur enregistré", onSuccess: () => setU(null) });
  const saveR = useAction(() => r.id ? put(`/api/roles/${r.id}`, { nom: r.nom, description: r.description, permissions: r.permissions }) : post("/api/roles", { nom: r.nom, description: r.description, permissions: r.permissions }), { succes: "Rôle enregistré", onSuccess: () => setR(null) });
  const delR = useAction((id: string) => del(`/api/roles/${id}`), { succes: "Rôle supprimé" });
  const modules = [...new Set((perms.data ?? []).map((p) => p.module))];
  return (
    <div>
      <PageHeader titre="Utilisateurs & rôles" sousTitre="Chaque employé dispose de son propre identifiant ; les autorisations sont vérifiées par le serveur"
        actions={<>{onglet === "utilisateurs" && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setU({ identifiant: "", nomComplet: "", roleId: "", employeId: "", motDePasse: "", actif: true })}>Nouvel utilisateur</Button>}
          {onglet === "roles" && peut("roles.gerer") && <Button icone={<Plus className="h-4 w-4" />} onClick={() => setR({ nom: "", description: "", permissions: [] })}>Nouveau rôle</Button>}</>} />
      <Onglets actif={onglet} onChange={setOnglet} onglets={[...(peut("utilisateurs.gerer") ? [{ id: "utilisateurs", label: "Utilisateurs" }] : []), { id: "roles", label: "Rôles & autorisations" }]} />
      {onglet === "utilisateurs" && <Card sansPadding>
        <Table lignes={users.data} cle={(x) => x.id} onClic={(x) => setU({ ...x, roleId: x.role.id, employeId: x.employe?.id ?? "", motDePasse: "" })} colonnes={[
          { titre: "Identifiant", rendu: (x) => <span className="font-mono">{x.identifiant}</span> }, { titre: "Nom", rendu: (x) => <b>{x.nomComplet}</b> },
          { titre: "Rôle", rendu: (x) => x.role.nom }, { titre: "Employé lié", rendu: (x) => x.employe ? `${x.employe.prenom} ${x.employe.nom}` : "—", masquerMobile: true },
          { titre: "Dernière connexion", rendu: (x) => dateHeure(x.derniereConnexion), masquerMobile: true },
          { titre: "État", rendu: (x) => x.actif ? <Badge texte="Actif" couleur="green" /> : <Badge texte="Désactivé" couleur="red" /> },
        ]} />
      </Card>}
      {onglet === "roles" && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.data?.map((x) => (
          <Card key={x.id} titre={x.nom} actions={<>{x.systeme && <Badge texte="Prédéfini" couleur="blue" />}{peut("roles.gerer") && x.code !== "ADMIN" && <Button variante="fantome" className="px-2 py-1" onClick={() => setR({ ...x })}><Pencil className="h-4 w-4" /></Button>}{peut("roles.gerer") && !x.systeme && <Button variante="fantome" className="px-2 py-1 text-red-600" onClick={() => confirm(`Supprimer le rôle ${x.nom} ?`) && delR.mutate(x.id)}><Trash2 className="h-4 w-4" /></Button>}</>}>
            <p className="mb-2 text-sm text-gray-500">{x.description}</p>
            <p className="text-xs text-gray-600"><b>{x.permissions.length}</b> autorisation(s) • <b>{x.nbUtilisateurs}</b> utilisateur(s)</p>
          </Card>
        ))}
      </div>}
      <Modal ouvert={!!u} titre={u?.id ? "Modifier l'utilisateur" : "Nouvel utilisateur"} onFermer={() => setU(null)} pied={<Button chargement={saveU.isPending} onClick={() => saveU.mutate(undefined)}>Enregistrer</Button>}>
        {u && <div className="space-y-3">
          <Field label="Identifiant de connexion" aide="Lettres minuscules, chiffres, . _ -"><Input disabled={!!u.id} value={u.identifiant} onChange={(e) => setU({ ...u, identifiant: e.target.value.toLowerCase() })} /></Field>
          <Field label="Nom complet"><Input value={u.nomComplet} onChange={(e) => setU({ ...u, nomComplet: e.target.value })} /></Field>
          <Field label="Rôle"><Select vide="Choisir…" value={u.roleId} onChange={(e) => setU({ ...u, roleId: e.target.value })} options={(roles.data ?? []).map((x) => ({ value: x.id, label: x.nom }))} /></Field>
          <Field label="Fiche employé liée" aide="Obligatoire pour un agent mobile : il ne verra que ses interventions."><Select vide="—" value={u.employeId} onChange={(e) => setU({ ...u, employeId: e.target.value })} options={(employes.data ?? []).map((x) => ({ value: x.id, label: `${x.prenom} ${x.nom} (${x.fonction})` }))} /></Field>
          <Field label={u.id ? "Nouveau mot de passe (laisser vide pour ne pas changer)" : "Mot de passe initial"} aide="8 caractères minimum, lettres et chiffres. L'utilisateur devra le changer à la première connexion."><Input type="text" autoComplete="off" value={u.motDePasse} onChange={(e) => setU({ ...u, motDePasse: e.target.value })} /></Field>
          {u.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={u.actif} onChange={(e) => setU({ ...u, actif: e.target.checked })} />Compte actif</label>}
        </div>}
      </Modal>
      <Modal ouvert={!!r} titre={r?.id ? `Rôle : ${r.nom}` : "Nouveau rôle"} large onFermer={() => setR(null)} pied={<Button chargement={saveR.isPending} onClick={() => saveR.mutate(undefined)}>Enregistrer</Button>}>
        {r && <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Nom"><Input value={r.nom} onChange={(e) => setR({ ...r, nom: e.target.value })} /></Field><Field label="Description"><Input value={r.description ?? ""} onChange={(e) => setR({ ...r, description: e.target.value })} /></Field></div>
          {modules.map((m) => (
            <div key={m} className="rounded-lg border p-3">
              <div className="mb-2 text-sm font-bold text-nla-800">{m}</div>
              <div className="grid gap-1 sm:grid-cols-2">{perms.data!.filter((p) => p.module === m).map((p) => (
                <label key={p.code} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={r.permissions.includes(p.code)} onChange={(e) => setR({ ...r, permissions: e.target.checked ? [...r.permissions, p.code] : r.permissions.filter((x: string) => x !== p.code) })} />{p.libelle}</label>
              ))}</div>
            </div>
          ))}
        </div>}
      </Modal>
    </div>
  );
}
