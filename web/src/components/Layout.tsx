import { useState, type ReactNode } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, Truck, Shirt, ShoppingCart, Package, Wallet, Receipt, BarChart3, UserCog, Bike, Map, MessageSquareWarning,
  Tags, Settings, ShieldCheck, DatabaseBackup, History, Menu, X, Bell, LogOut, KeyRound, Wifi, FileText, Building2,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { useApi } from "../lib/hooks";

interface Item { to: string; label: string; icone: ReactNode; perms: string[] }
const I = "h-[18px] w-[18px]";
const SECTIONS: { titre: string; items: Item[] }[] = [
  { titre: "Pilotage", items: [{ to: "/", label: "Tableau de bord", icone: <LayoutDashboard className={I} />, perms: ["dashboard.voir"] }] },
  { titre: "Exploitation", items: [
    { to: "/interventions", label: "Interventions mobiles", icone: <Truck className={I} />, perms: ["interventions.voir_toutes", "interventions.voir_siennes"] },
    { to: "/commandes", label: "Laverie & pressing", icone: <Shirt className={I} />, perms: ["commandes.voir"] },
    { to: "/clients", label: "Clients", icone: <Users className={I} />, perms: ["clients.voir"] },
    { to: "/reclamations", label: "Réclamations & qualité", icone: <MessageSquareWarning className={I} />, perms: ["reclamations.voir"] },
  ] },
  { titre: "Tricycles & GPS", items: [
    { to: "/tricycles", label: "Tricycles", icone: <Bike className={I} />, perms: ["tricycles.voir"] },
    { to: "/carte", label: "Carte & localisation", icone: <Map className={I} />, perms: ["gps.voir"] },
  ] },
  { titre: "Commerce", items: [
    { to: "/ventes", label: "Ventes", icone: <ShoppingCart className={I} />, perms: ["ventes.voir", "ventes.gerer"] },
    { to: "/stocks", label: "Produits & stocks", icone: <Package className={I} />, perms: ["produits.voir"] },
    { to: "/fournisseurs", label: "Fournisseurs", icone: <Building2 className={I} />, perms: ["fournisseurs.gerer"] },
    { to: "/devis", label: "Devis", icone: <FileText className={I} />, perms: ["devis.gerer"] },
  ] },
  { titre: "Finances", items: [
    { to: "/caisse", label: "Caisse", icone: <Wallet className={I} />, perms: ["caisse.voir"] },
    { to: "/depenses", label: "Dépenses & recettes", icone: <Receipt className={I} />, perms: ["depenses.voir"] },
    { to: "/rapports", label: "Rapports financiers", icone: <BarChart3 className={I} />, perms: ["finances.rapports"] },
  ] },
  { titre: "Administration", items: [
    { to: "/personnel", label: "Personnel & agents", icone: <UserCog className={I} />, perms: ["employes.voir"] },
    { to: "/tarifs", label: "Prestations & tarifs", icone: <Tags className={I} />, perms: ["prestations.voir", "tarifs.gerer"] },
    { to: "/utilisateurs", label: "Utilisateurs & rôles", icone: <ShieldCheck className={I} />, perms: ["utilisateurs.gerer", "roles.gerer"] },
    { to: "/sauvegardes", label: "Sauvegardes", icone: <DatabaseBackup className={I} />, perms: ["sauvegardes.gerer"] },
    { to: "/journal", label: "Journal d'activité", icone: <History className={I} />, perms: ["journal.voir"] },
    { to: "/parametres", label: "Paramètres", icone: <Settings className={I} />, perms: ["parametres.gerer"] },
  ] },
];

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/logo.png" alt="" className={compact ? "h-9 w-9" : "h-11 w-11"} />
      <div className="leading-tight">
        <div className="text-[13px] font-extrabold tracking-wide text-white">NOUVELLE LAVERIE<br />AFRICAINE</div>
        <div className="text-[10px] font-bold tracking-[0.2em] text-or-300">MANAGEMENT SYSTEM</div>
      </div>
    </div>
  );
}

export default function Layout() {
  const { user, peut, deconnexion } = useAuth();
  const [menu, setMenu] = useState(false);
  const [notifOuv, setNotifOuv] = useState(false);
  const nav = useNavigate();
  const notifs = useApi<{ texte: string; lien: string; niveau: string }[]>("/api/notifications", { refetchInterval: 60000 });
  const sections = SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => peut(...i.perms)) })).filter((s) => s.items.length);
  const nb = notifs.data?.length ?? 0;

  return (
    <div className="flex h-full">
      {menu && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMenu(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-gradient-to-b from-nla-800 to-nla-900 text-nla-50 transition-transform lg:static lg:translate-x-0 ${menu ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <Logo />
          <button className="lg:hidden" onClick={() => setMenu(false)} aria-label="Fermer le menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {sections.map((s) => (
            <div key={s.titre} className="mb-3">
              <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-widest text-or-300/80">{s.titre}</div>
              {s.items.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.to === "/"} onClick={() => setMenu(false)}
                  className={({ isActive }) => `mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? "bg-white/15 text-white shadow-inner" : "text-nla-100 hover:bg-white/10"}`}>
                  {i.icone}{i.label}
                </NavLink>
              ))}
            </div>
          ))}
          <div className="mb-3">
            <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-widest text-or-300/80">Mon compte</div>
            <NavLink to="/acces" onClick={() => setMenu(false)} className={({ isActive }) => `mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-white/15 text-white" : "text-nla-100 hover:bg-white/10"}`}><Wifi className={I} />Accès téléphones</NavLink>
            <NavLink to="/mot-de-passe" onClick={() => setMenu(false)} className={({ isActive }) => `mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-white/15 text-white" : "text-nla-100 hover:bg-white/10"}`}><KeyRound className={I} />Mot de passe</NavLink>
          </div>
        </nav>
        <div className="border-t border-white/10 px-4 py-3 text-[10px] italic text-nla-200">L'innovation africaine au service de la propreté.</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-gray-200 bg-white/95 px-4 py-2.5 backdrop-blur">
          <button className="rounded-lg p-1.5 hover:bg-gray-100 lg:hidden" onClick={() => setMenu(true)} aria-label="Menu"><Menu className="h-6 w-6 text-nla-800" /></button>
          <div className="h-1 w-10 rounded bg-or-500 max-lg:hidden" />
          <div className="flex-1" />
          <div className="relative">
            <button onClick={() => setNotifOuv(!notifOuv)} className="relative rounded-lg p-2 hover:bg-gray-100" aria-label="Notifications">
              <Bell className="h-5 w-5 text-nla-800" />
              {nb > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{nb}</span>}
            </button>
            {notifOuv && (
              <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border bg-white shadow-xl">
                <div className="border-b px-4 py-2 text-sm font-bold text-nla-800">Notifications</div>
                {nb === 0 ? <div className="p-4 text-sm text-gray-500">Aucune alerte.</div> : notifs.data!.map((n, i) => (
                  <button key={i} onClick={() => { setNotifOuv(false); nav(n.lien); }} className="flex w-full items-start gap-2 border-b px-4 py-2.5 text-left text-sm last:border-0 hover:bg-nla-50">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.niveau === "alerte" ? "bg-red-500" : "bg-nla-500"}`} />{n.texte}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="text-right leading-tight">
            <div className="text-sm font-semibold text-gray-900">{user?.nomComplet}</div>
            <div className="text-xs text-or-600">{user?.roleNom}</div>
          </div>
          <button onClick={deconnexion} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" title="Se déconnecter" aria-label="Se déconnecter"><LogOut className="h-5 w-5" /></button>
        </header>
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
