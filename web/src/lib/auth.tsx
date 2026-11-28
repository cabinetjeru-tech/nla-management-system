import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, post, setToken, getToken, setOnUnauthorized } from "./api";

export interface Utilisateur {
  id: string; identifiant: string; nomComplet: string; roleCode: string; roleNom: string;
  employeId: string | null; permissions: string[]; doitChangerMdp: boolean;
}
interface Ctx {
  user: Utilisateur | null; chargement: boolean;
  connexion: (identifiant: string, motDePasse: string) => Promise<void>;
  deconnexion: () => void;
  rafraichir: () => Promise<void>;
  peut: (...perms: string[]) => boolean;
}
const AuthCtx = createContext<Ctx>(null as never);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Utilisateur | null>(null);
  const [chargement, setChargement] = useState(true);
  const rafraichir = async () => {
    if (!getToken()) { setUser(null); return; }
    try { setUser(await api<Utilisateur>("/api/auth/me")); } catch { setToken(null); setUser(null); }
  };
  useEffect(() => {
    setOnUnauthorized(() => { setToken(null); setUser(null); });
    rafraichir().finally(() => setChargement(false));
  }, []);
  const value: Ctx = {
    user, chargement, rafraichir,
    connexion: async (identifiant, motDePasse) => {
      const r = await post<{ token: string; utilisateur: Utilisateur }>("/api/auth/login", { identifiant, motDePasse });
      setToken(r.token); setUser(r.utilisateur);
    },
    deconnexion: () => { setToken(null); setUser(null); },
    peut: (...perms) => !!user && perms.some((p) => user.permissions.includes(p)),
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
