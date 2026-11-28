import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "./lib/auth";
import { Chargement, ToastProvider } from "./components/ui";
import { DocumentProvider } from "./components/Document";
import Layout from "./components/Layout";
import Connexion from "./pages/Connexion";
import MotDePasse from "./pages/MotDePasse";
import TableauDeBord from "./pages/TableauDeBord";
import Clients, { FicheClient } from "./pages/Clients";
import Interventions from "./pages/Interventions";
import InterventionDetail from "./pages/InterventionDetail";
import Commandes, { CommandeDetail } from "./pages/Commandes";
import Tarifs from "./pages/Tarifs";
import Stocks from "./pages/Stocks";
import Ventes, { VenteDetail } from "./pages/Ventes";
import Devis from "./pages/Devis";
import Fournisseurs from "./pages/Fournisseurs";
import Caisse from "./pages/Caisse";
import Depenses from "./pages/Depenses";
import Rapports from "./pages/Rapports";
import Personnel, { FicheEmploye } from "./pages/Personnel";
import Tricycles from "./pages/Tricycles";
import Carte from "./pages/Carte";
import Reclamations from "./pages/Reclamations";
import Utilisateurs from "./pages/Utilisateurs";
import { AccesTelephones, Journal, Parametres, Sauvegardes } from "./pages/Administration";

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 5000 } } });

function Garde({ perms, children }: { perms: string[]; children: ReactNode }) {
  const { peut } = useAuth();
  if (!peut(...perms)) return <div className="card p-6 text-sm text-gray-600">Vous n'avez pas accès à cette page. Contactez le promoteur si nécessaire.</div>;
  return <>{children}</>;
}

function Accueil() {
  const { peut } = useAuth();
  if (peut("dashboard.voir")) return <TableauDeBord />;
  if (peut("interventions.voir_toutes", "interventions.voir_siennes")) return <Navigate to="/interventions" replace />;
  if (peut("commandes.voir")) return <Navigate to="/commandes" replace />;
  if (peut("ventes.gerer", "ventes.voir")) return <Navigate to="/ventes" replace />;
  if (peut("caisse.voir")) return <Navigate to="/caisse" replace />;
  return <div className="card p-6">Bienvenue. Aucun module n'est attribué à votre profil.</div>;
}

function Routage() {
  const { user, chargement } = useAuth();
  if (chargement) return <Chargement />;
  if (!user) return <Connexion />;
  if (user.doitChangerMdp) return <MotDePasse force />;
  const G = (perms: string[], el: ReactNode) => <Garde perms={perms}>{el}</Garde>;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Accueil />} />
        <Route path="interventions" element={G(["interventions.voir_toutes", "interventions.voir_siennes"], <Interventions />)} />
        <Route path="interventions/:id" element={G(["interventions.voir_toutes", "interventions.voir_siennes"], <InterventionDetail />)} />
        <Route path="commandes" element={G(["commandes.voir"], <Commandes />)} />
        <Route path="commandes/:id" element={G(["commandes.voir"], <CommandeDetail />)} />
        <Route path="clients" element={G(["clients.voir"], <Clients />)} />
        <Route path="clients/:id" element={G(["clients.voir"], <FicheClient />)} />
        <Route path="reclamations" element={G(["reclamations.voir"], <Reclamations />)} />
        <Route path="tricycles" element={G(["tricycles.voir"], <Tricycles />)} />
        <Route path="carte" element={G(["gps.voir"], <Carte />)} />
        <Route path="ventes" element={G(["ventes.voir", "ventes.gerer"], <Ventes />)} />
        <Route path="ventes/:id" element={G(["ventes.voir"], <VenteDetail />)} />
        <Route path="stocks" element={G(["produits.voir"], <Stocks />)} />
        <Route path="fournisseurs" element={G(["fournisseurs.gerer"], <Fournisseurs />)} />
        <Route path="devis" element={G(["devis.gerer"], <Devis />)} />
        <Route path="caisse" element={G(["caisse.voir"], <Caisse />)} />
        <Route path="depenses" element={G(["depenses.voir"], <Depenses />)} />
        <Route path="rapports" element={G(["finances.rapports"], <Rapports />)} />
        <Route path="personnel" element={G(["employes.voir"], <Personnel />)} />
        <Route path="personnel/:id" element={G(["employes.voir"], <FicheEmploye />)} />
        <Route path="tarifs" element={G(["prestations.voir", "tarifs.gerer"], <Tarifs />)} />
        <Route path="utilisateurs" element={G(["utilisateurs.gerer", "roles.gerer"], <Utilisateurs />)} />
        <Route path="sauvegardes" element={G(["sauvegardes.gerer"], <Sauvegardes />)} />
        <Route path="journal" element={G(["journal.voir"], <Journal />)} />
        <Route path="parametres" element={G(["parametres.gerer"], <Parametres />)} />
        <Route path="acces" element={<AccesTelephones />} />
        <Route path="mot-de-passe" element={<MotDePasse />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <AuthProvider>
          <DocumentProvider>
            <BrowserRouter><Routage /></BrowserRouter>
          </DocumentProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
