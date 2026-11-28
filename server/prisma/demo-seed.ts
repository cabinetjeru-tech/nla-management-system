/**
 * Données de DÉMONSTRATION fictives, clairement identifiées par « DÉMO ».
 * À n'utiliser que sur une base de test/formation – jamais sur la base de production.
 * Passe par l'API (mêmes règles métier que l'application).
 */
import { buildApp } from "../src/app.ts";
import { prisma } from "../src/db.ts";
import { seed } from "./seed.ts";

if (!process.argv.includes("--confirmer")) {
  console.error("Ajoutez --confirmer pour insérer des données fictives de démonstration.");
  process.exit(1);
}
await seed({ silencieux: true });
const app = await buildApp({ logger: false });
const admin = await prisma.utilisateur.findUniqueOrThrow({ where: { identifiant: "admin" } });
const token = app.jwt.sign({ sub: admin.id, v: admin.versionJeton });
const call = async (method: string, url: string, payload?: unknown) => {
  const r = await app.inject({ method: method as never, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } });
  if (r.statusCode >= 300) throw new Error(`${method} ${url} → ${r.statusCode} ${r.body}`);
  return r.json();
};
const roles = Object.fromEntries((await prisma.role.findMany()).map((r) => [r.code, r.id]));

const ag1 = await call("POST", "/api/employes", { nom: "DÉMO-SAWADOGO", prenom: "Moussa", fonction: "Agent mobile", telephone: "+22670000101", estAgentMobile: true, zoneIntervention: "Ouaga 2000 / Patte d'Oie", salaire: 60000 });
const ag2 = await call("POST", "/api/employes", { nom: "DÉMO-ZONGO", prenom: "Aminata", fonction: "Agent mobile", telephone: "+22670000102", estAgentMobile: true, zoneIntervention: "Gounghin / Cissin", salaire: 60000 });
const lav = await call("POST", "/api/employes", { nom: "DÉMO-KABORE", prenom: "Fatim", fonction: "Agent de laverie", salaire: 55000 });
await call("POST", "/api/utilisateurs", { identifiant: "demo.agent", nomComplet: "Moussa DÉMO-SAWADOGO", roleId: roles.AGENT_MOBILE, employeId: ag1.id, motDePasse: "Demo2026" });
await call("POST", "/api/utilisateurs", { identifiant: "demo.caisse", nomComplet: "Caissier DÉMO", roleId: roles.CAISSIER, motDePasse: "Demo2026" });
const t1 = await call("POST", "/api/tricycles", { code: "TRI-DEMO-1", nom: "Tricycle DÉMO 1", modele: "Tricycle solaire", agentResponsableId: ag1.id, dateMiseService: "2026-01-15" });
await call("POST", "/api/tricycles", { code: "TRI-DEMO-2", nom: "Tricycle DÉMO 2", modele: "Tricycle solaire", agentResponsableId: ag2.id, etat: "EN_MAINTENANCE" });

const quartiers = ["Ouaga 2000", "Patte d'Oie", "Gounghin", "Cissin", "Tampouy", "Dassasgho"];
const clients = [];
for (let i = 1; i <= 8; i++) clients.push(await call("POST", "/api/clients", { nom: `DÉMO-CLIENT ${i}`, prenom: ["Awa", "Issa", "Salif", "Mariam", "Ali", "Rasmata", "Paul", "Adja"][i - 1], telephone: `+2267600${String(i).padStart(4, "0")}`, quartier: quartiers[i % quartiers.length], adresse: "Adresse fictive", pointRepere: "Repère fictif" }));

await call("POST", "/api/caisses/ouvrir", { soldeOuverture: 20000, observations: "Caisse DÉMO" });
for (let i = 0; i < 6; i++) {
  const it = await call("POST", "/api/interventions", { clientId: clients[i].id, nbVetementsEstime: 10 + i * 3, agentId: i % 2 ? ag2.id : ag1.id, tricycleId: i % 2 ? undefined : t1.id, latitude: 12.33 + i * 0.012, longitude: -1.55 + i * 0.01 });
  if (i < 4) {
    await call("POST", `/api/interventions/${it.id}/statut`, { statut: "LAVAGE_EN_COURS" });
    await call("POST", `/api/interventions/${it.id}/compte-rendu`, { nbVetementsOrdinaires: 12 + i * 4, particuliers: i === 1 ? [{ designation: "Couette", quantite: 1, prixUnitaire: 1500 }] : [], lingeRemis: true, paiement: { montant: (12 + i * 4) * 50 + (i === 1 ? 1500 : 0), mode: i % 2 ? "ORANGE_MONEY" : "ESPECES" } });
    if (i < 2) await call("POST", `/api/interventions/${it.id}/cloturer`, {});
  }
}
await call("POST", "/api/interventions", { clientId: clients[6].id, nbVetementsEstime: 20, observations: "Demande DÉMO à affecter" });

const prest = await call("GET", "/api/prestations?activite=SIEGE");
const lr = prest.find((p: { code: string }) => p.code === "SIE-LR"), rep = prest.find((p: { code: string }) => p.code === "SIE-REP");
for (let i = 0; i < 4; i++) {
  const c = await call("POST", "/api/commandes", { clientId: clients[i + 2].id, lignes: [{ prestationId: lr.id, article: "Chemise (prix DÉMO)", quantite: 3 + i, prixUnitaire: 250 }, { prestationId: rep.id, article: "Pantalon (prix DÉMO)", quantite: 2, prixUnitaire: 200 }], agentId: lav.id, acompte: { montant: 500, mode: "ESPECES" } });
  for (const e of ["TRI", "LAVAGE", "SECHAGE", "REPASSAGE"].slice(0, i + 1)) await call("POST", `/api/commandes/${c.id}/etape`, { etape: e, agentId: lav.id });
}
const cats = await call("GET", "/api/categories-produits");
const p1 = await call("POST", "/api/produits", { reference: "DEMO-LES1", nom: "Lessive 1 kg (DÉMO)", categorieId: cats.find((c: { nom: string }) => c.nom === "Lessives").id, typeStock: "VENTE", prixAchat: 900, prixVente: 1250, seuilAlerte: 5, stockInitial: 30 });
await call("POST", "/api/produits", { reference: "DEMO-ASS", nom: "Assouplissant 1 L (DÉMO)", categorieId: cats.find((c: { nom: string }) => c.nom === "Assouplissants").id, typeStock: "VENTE", prixAchat: 1100, prixVente: 1500, seuilAlerte: 5, stockInitial: 4 });
await call("POST", "/api/produits", { reference: "DEMO-DET", nom: "Détergent atelier 5 L (DÉMO)", categorieId: cats.find((c: { nom: string }) => c.nom === "Détergents").id, typeStock: "CONSOMMATION_INTERNE", unite: "bidon", prixAchat: 4000, seuilAlerte: 2, stockInitial: 6 });
await call("POST", "/api/ventes", { clientId: clients[7].id, lignes: [{ produitId: p1.id, quantite: 3 }], paiement: { montant: 3750, mode: "MOOV_MONEY" } });
await call("POST", "/api/depenses", { categorie: "ENTRETIEN_TRICYCLES", activite: "MOBILE", montant: 2500, mode: "ESPECES", description: "Dépense DÉMO", payeeParCaisse: true });
await call("POST", "/api/depenses", { categorie: "ELECTRICITE", activite: "SIEGE", montant: 8000, mode: "ORANGE_MONEY", description: "Dépense DÉMO" });
await call("POST", "/api/gps/positions", { tricycleId: t1.id, latitude: 12.3402, longitude: -1.5381, source: "MANUELLE", commentaire: "Position DÉMO" });
await call("POST", "/api/reclamations", { clientId: clients[2].id, nature: "Retard de livraison (DÉMO)" });
console.log("Données de démonstration insérées. Comptes : demo.agent / demo.caisse (mot de passe Demo2026).");
await app.close();
await prisma.$disconnect();
