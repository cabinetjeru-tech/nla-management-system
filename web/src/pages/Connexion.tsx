import { useState, type FormEvent } from "react";
import { Lock, User } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useApi } from "../lib/hooks";
import { Button } from "../components/ui";

export default function Connexion() {
  const { connexion } = useAuth();
  const info = useApi<{ nom: string; slogan: string; telephone: string; version: string }>("/api/public/info");
  const [identifiant, setId] = useState("");
  const [mdp, setMdp] = useState("");
  const [err, setErr] = useState("");
  const [load, setLoad] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setLoad(true);
    try { await connexion(identifiant, mdp); } catch (x) { setErr((x as Error).message); } finally { setLoad(false); }
  };
  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-nla-900 via-nla-800 to-nla-700 p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl md:grid-cols-2">
        <div className="relative hidden flex-col justify-between bg-nla-800 p-8 text-white md:flex">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-or-500" />
          <div>
            <img src="/logo.png" alt="Logo NLA" className="mb-6 h-28 w-28 drop-shadow-xl" />
            <h1 className="text-3xl font-extrabold leading-tight">NOUVELLE LAVERIE<br />AFRICAINE</h1>
            <div className="mt-2 text-sm font-bold tracking-[0.3em] text-or-300">MANAGEMENT SYSTEM</div>
          </div>
          <div>
            <p className="text-lg font-medium italic text-nla-100">« {info.data?.slogan ?? "L'INNOVATION AFRICAINE AU SERVICE DE LA PROPRETÉ."} »</p>
            <p className="mt-4 text-xs text-nla-200">Laverie mobile • Laverie & pressing • Commerce</p>
          </div>
        </div>
        <form onSubmit={submit} className="flex flex-col justify-center p-8 sm:p-10">
          <img src="/logo.png" alt="" className="mx-auto mb-3 h-20 w-20 md:hidden" />
          <h2 className="text-2xl font-bold text-nla-800">Connexion</h2>
          <p className="mb-6 text-sm text-gray-500">Saisissez vos identifiants personnels.</p>
          <label className="label">Identifiant</label>
          <div className="relative mb-4"><User className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><input autoFocus autoCapitalize="none" autoComplete="username" className="input pl-9" value={identifiant} onChange={(e) => setId(e.target.value)} required /></div>
          <label className="label">Mot de passe</label>
          <div className="relative mb-4"><Lock className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><input type="password" autoComplete="current-password" className="input pl-9" value={mdp} onChange={(e) => setMdp(e.target.value)} required /></div>
          {err && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
          <Button type="submit" chargement={load} className="w-full py-2.5">Se connecter</Button>
          <p className="mt-6 text-center text-xs text-gray-400">Assistance : {info.data?.telephone ?? "+226 73 12 26 12"} • v{info.data?.version ?? "1.0.0"}</p>
        </form>
      </div>
    </div>
  );
}
