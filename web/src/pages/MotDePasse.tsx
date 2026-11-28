import { useState, type FormEvent } from "react";
import { post, setToken } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button, Card, Field, Input, useToast } from "../components/ui";

export default function MotDePasse({ force }: { force?: boolean }) {
  const { rafraichir, deconnexion } = useAuth();
  const { notifier } = useToast();
  const [f, setF] = useState({ ancien: "", nouveau: "", confirmation: "" });
  const [err, setErr] = useState("");
  const [load, setLoad] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    if (f.nouveau !== f.confirmation) return setErr("Les deux mots de passe ne correspondent pas");
    setLoad(true);
    try {
      const r = await post<{ token: string }>("/api/auth/mot-de-passe", { ancien: f.ancien, nouveau: f.nouveau });
      setToken(r.token); await rafraichir(); notifier("Mot de passe modifié");
      setF({ ancien: "", nouveau: "", confirmation: "" });
    } catch (x) { setErr((x as Error).message); } finally { setLoad(false); }
  };
  const form = (
    <form onSubmit={submit} className="space-y-3">
      {force && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Pour votre sécurité, choisissez un nouveau mot de passe personnel avant de continuer.</p>}
      <Field label="Mot de passe actuel"><Input type="password" value={f.ancien} onChange={(e) => setF({ ...f, ancien: e.target.value })} required /></Field>
      <Field label="Nouveau mot de passe" aide="Au moins 8 caractères, avec des lettres et des chiffres."><Input type="password" value={f.nouveau} onChange={(e) => setF({ ...f, nouveau: e.target.value })} required /></Field>
      <Field label="Confirmer le nouveau mot de passe"><Input type="password" value={f.confirmation} onChange={(e) => setF({ ...f, confirmation: e.target.value })} required /></Field>
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      <div className="flex gap-2"><Button type="submit" chargement={load}>Enregistrer</Button>{force && <Button type="button" variante="fantome" onClick={deconnexion}>Se déconnecter</Button>}</div>
    </form>
  );
  if (force) return <div className="flex min-h-full items-center justify-center bg-nla-800 p-4"><div className="w-full max-w-md"><Card titre="Changement du mot de passe">{form}</Card></div></div>;
  return <div className="max-w-md"><Card titre="Changer mon mot de passe">{form}</Card></div>;
}
