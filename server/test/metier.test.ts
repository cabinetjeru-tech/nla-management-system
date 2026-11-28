import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { demarrer, fermer, api, tokens, creerCompte, app, login } from "./helpers.ts";
import { calculerIntervention } from "../src/modules/interventions.ts";
import { prisma } from "../src/db.ts";

let agent1: { employeId: string }, agent2: { employeId: string };
let tricycleId: string;

beforeAll(async () => {
  await demarrer();
  agent1 = await creerCompte("AGENT_MOBILE", "agent1", { estAgentMobile: true, tauxCommission: 10 });
  agent2 = await creerCompte("AGENT_MOBILE", "agent2", { estAgentMobile: true });
  await creerCompte("CAISSIER", "caissier");
  await creerCompte("COMPTABLE", "comptable");
  await creerCompte("AGENT_LAVERIE", "laverie");
  await creerCompte("COMMERCIAL", "commercial");
  await creerCompte("RESPONSABLE", "responsable");
});
afterAll(fermer);

describe("Authentification et sécurité", () => {
  it("refuse un mauvais mot de passe et journalise la tentative", async () => {
    const r = await app.inject({ method: "POST", url: "/api/auth/login", payload: { identifiant: "admin", motDePasse: "faux" } });
    expect(r.statusCode).toBe(401);
    expect(await prisma.historiqueConnexion.count({ where: { identifiant: "admin", succes: false } })).toBeGreaterThan(0);
  });
  it("refuse l'accès sans jeton", async () => {
    const r = await app.inject({ method: "GET", url: "/api/clients" });
    expect(r.statusCode).toBe(401);
  });
  it("bloque après 5 échecs consécutifs", async () => {
    for (let i = 0; i < 5; i++) await app.inject({ method: "POST", url: "/api/auth/login", payload: { identifiant: "inconnu", motDePasse: "x" } });
    const r = await app.inject({ method: "POST", url: "/api/auth/login", payload: { identifiant: "inconnu", motDePasse: "x" } });
    expect(r.json().erreur).toMatch(/Trop de tentatives/);
  });
  it("révoque les sessions d'un compte désactivé", async () => {
    const c = await creerCompte("CAISSIER", "temp");
    expect((await api(tokens.temp, "GET", "/api/auth/me")).status).toBe(200);
    await api(tokens.admin, "PUT", `/api/utilisateurs/${c.userId}`, { actif: false });
    expect((await api(tokens.temp, "GET", "/api/auth/me")).status).toBe(401);
  });
  it("empêche de désactiver le dernier administrateur", async () => {
    const u = await prisma.utilisateur.findUniqueOrThrow({ where: { identifiant: "admin" } });
    const r = await api(tokens.admin, "PUT", `/api/utilisateurs/${u.id}`, { actif: false });
    expect(r.status).toBe(400);
  });
});

describe("Permissions contrôlées côté serveur", () => {
  it("un agent mobile n'accède ni aux dépenses, ni au tableau de bord, ni aux rapports, ni aux clients", async () => {
    for (const url of ["/api/depenses", "/api/dashboard", "/api/rapports/financier", "/api/caisses", "/api/clients", "/api/utilisateurs", "/api/exports/rapport-financier"]) {
      expect((await api(tokens.agent1, "GET", url)).status, url).toBe(403);
    }
  });
  it("le responsable voit le tableau de bord sans les chiffres financiers", async () => {
    const r = await api(tokens.responsable, "GET", "/api/dashboard");
    expect(r.status).toBe(200);
    expect(r.body.finances).toBeNull();
  });
  it("le salaire est masqué aux profils non autorisés", async () => {
    const r = await api(tokens.responsable, "GET", `/api/employes/${agent1.employeId}`);
    expect(r.status).toBe(200);
    expect(r.body.salaire).toBeNull();
  });
});

describe("Calcul des interventions mobiles", () => {
  it("vêtements ordinaires × 50 + textiles lourds négociés − réduction", () => {
    const r = calculerIntervention({ nbOrdinaires: 12, prixOrdinaire: 50, particuliers: [{ designation: "Couette", quantite: 1, prixUnitaire: 1500 }], fraisDeplacement: 0, remise: 100 });
    expect(r.montantOrdinaire).toBe(600);
    expect(r.montantParticulier).toBe(1500);
    expect(r.montantTotal).toBe(2000);
  });
  it("refuse une réduction supérieure au montant", () => {
    expect(() => calculerIntervention({ nbOrdinaires: 1, prixOrdinaire: 50, particuliers: [], fraisDeplacement: 0, remise: 60 })).toThrow();
  });
});

describe("Parcours complet d'une intervention mobile", () => {
  let interId: string;
  it("crée un tricycle", async () => {
    const r = await api(tokens.admin, "POST", "/api/tricycles", { code: "TRI-01", nom: "Tricycle LAVATOR 1", modele: "LAVATOR", agentResponsableId: agent1.employeId });
    expect(r.status).toBe(200);
    tricycleId = r.body.id;
  });
  it("enregistre la demande avec un nouveau client et affecte l'agent", async () => {
    const r = await api(tokens.responsable, "POST", "/api/interventions", {
      nouveauClient: { nom: "OUEDRAOGO", prenom: "Awa", telephone: "70 00 00 01", quartier: "Ouaga 2000", adresse: "Rue test" },
      nbVetementsEstime: 15, agentId: agent1.employeId, tricycleId,
    });
    expect(r.status).toBe(200);
    expect(r.body.statut).toBe("AGENT_AFFECTE");
    expect(r.body.numero).toMatch(/^INT-\d{4}-00001$/);
    expect(r.body.client.telephone).toBe("+22670000001");
    expect(r.body.quartier).toBe("Ouaga 2000");
    interId = r.body.id;
  });
  it("refuse un doublon de client (même téléphone)", async () => {
    const r = await api(tokens.responsable, "POST", "/api/clients", { nom: "X", telephone: "+226 70000001" });
    expect(r.status).toBe(409);
  });
  it("un autre agent ne voit pas l'intervention", async () => {
    expect((await api(tokens.agent2, "GET", `/api/interventions/${interId}`)).status).toBe(403);
    expect((await api(tokens.agent2, "GET", "/api/interventions")).body.total).toBe(0);
    expect((await api(tokens.agent1, "GET", "/api/interventions")).body.total).toBe(1);
  });
  it("l'agent fait avancer les statuts mais ne peut pas annuler", async () => {
    expect((await api(tokens.agent1, "POST", `/api/interventions/${interId}/statut`, { statut: "EN_DEPLACEMENT" })).status).toBe(200);
    expect((await api(tokens.agent1, "POST", `/api/interventions/${interId}/statut`, { statut: "LAVAGE_EN_COURS" })).status).toBe(200);
    expect((await api(tokens.agent1, "POST", `/api/interventions/${interId}/annuler`, { motif: "test" })).status).toBe(403);
    expect((await api(tokens.agent1, "POST", `/api/interventions/${interId}/statut`, { statut: "CONFIRMEE" })).status).toBe(403);
  });
  it("l'agent enregistre sa position (téléphone)", async () => {
    const r = await api(tokens.agent1, "POST", "/api/gps/positions", { interventionId: interId, latitude: 12.3714, longitude: -1.5197, precisionM: 12, source: "TELEPHONE_AGENT" });
    expect(r.status).toBe(200);
    expect(r.body.tricycleId).toBe(tricycleId);
  });
  it("l'agent ne peut pas accorder de réduction", async () => {
    const r = await api(tokens.agent1, "POST", `/api/interventions/${interId}/compte-rendu`, { nbVetementsOrdinaires: 14, remise: 100 });
    expect(r.status).toBe(403);
  });
  it("compte rendu : 14 vêtements + 1 couette à 1 500 avec paiement partiel", async () => {
    const r = await api(tokens.agent1, "POST", `/api/interventions/${interId}/compte-rendu`, {
      nbVetementsOrdinaires: 14, particuliers: [{ designation: "Couette", quantite: 1, prixUnitaire: 1500 }], lingeRemis: true,
      observationsAgent: "RAS", paiement: { montant: 1000, mode: "ORANGE_MONEY", reference: "OM123" },
    });
    expect(r.status).toBe(200);
    expect(r.body.montantTotal).toBe(2200);
    expect(r.body.montantPaye).toBe(1000);
    expect(r.body.statut).toBe("LAVAGE_TERMINE");
  });
  it("refuse la clôture tant qu'il reste un solde", async () => {
    expect((await api(tokens.responsable, "POST", `/api/interventions/${interId}/cloturer`, {})).status).toBe(400);
  });
  it("encaisse le solde, passe en « paiement effectué » puis clôture avec commission", async () => {
    expect((await api(tokens.caissier, "POST", `/api/interventions/${interId}/paiements`, { montant: 1300, mode: "ESPECES" })).status).toBe(400);
    const p = await api(tokens.caissier, "POST", `/api/interventions/${interId}/paiements`, { montant: 1200, mode: "ESPECES" });
    expect(p.status).toBe(200);
    const d = await api(tokens.admin, "GET", `/api/interventions/${interId}`);
    expect(d.body.statut).toBe("PAIEMENT_EFFECTUE");
    const c = await api(tokens.responsable, "POST", `/api/interventions/${interId}/cloturer`, {});
    expect(c.status).toBe(200);
    const com = await prisma.commission.findFirst({ where: { interventionId: interId } });
    expect(com?.montant).toBe(220);
  });
});

describe("Laverie fixe et pressing", () => {
  let cmdId: string, clientId: string, prestLR: string;
  it("exige un prix lorsqu'aucun tarif n'est défini (pas de tarif inventé)", async () => {
    const prests = (await api(tokens.laverie, "GET", "/api/prestations?activite=SIEGE")).body;
    prestLR = prests.find((p: any) => p.code === "SIE-LR").id;
    expect(prests.find((p: any) => p.code === "SIE-LR").tarifs).toHaveLength(0);
    const cl = await api(tokens.laverie, "POST", "/api/clients", { nom: "KABORE", prenom: "Issa", telephone: "76000002" });
    clientId = cl.body.id;
    const r = await api(tokens.laverie, "POST", "/api/commandes", { clientId, lignes: [{ prestationId: prestLR, article: "Chemise", quantite: 3 }] });
    expect(r.status).toBe(400);
    expect(r.body.erreur).toMatch(/saisir le prix/);
  });
  it("le promoteur saisit un tarif, l'agent ne peut pas", async () => {
    expect((await api(tokens.laverie, "POST", `/api/prestations/${prestLR}/tarifs`, { article: "Chemise", prixUnitaire: 300 })).status).toBe(403);
    expect((await api(tokens.admin, "POST", `/api/prestations/${prestLR}/tarifs`, { article: "Chemise", prixUnitaire: 300 })).status).toBe(200);
  });
  it("crée une commande avec acompte, numéro et ticket", async () => {
    const tarif = (await api(tokens.laverie, "GET", "/api/prestations?activite=SIEGE")).body.find((p: any) => p.code === "SIE-LR").tarifs[0];
    const prestRep = (await api(tokens.laverie, "GET", "/api/prestations?activite=SIEGE")).body.find((p: any) => p.code === "SIE-REP").id;
    const r = await api(tokens.laverie, "POST", "/api/commandes", {
      clientId, lignes: [
        { prestationId: prestLR, tarifId: tarif.id, article: "Chemise", quantite: 3, prixUnitaire: 1 },
        { prestationId: prestRep, article: "Pantalon", quantite: 2, prixUnitaire: 200 },
      ], acompte: { montant: 500, mode: "ESPECES" },
    });
    expect(r.status).toBe(200);
    expect(r.body.montantTotal).toBe(3 * 300 + 2 * 200); // le prix catalogue fait foi
    expect(r.body.montantPaye).toBe(500);
    expect(r.body.ticket).toMatch(/^[A-Z2-9]{6}$/);
    expect(r.body.etapes[0].etape).toBe("RECEPTION");
    cmdId = r.body.id;
    const t = await api(tokens.laverie, "GET", `/api/commandes/ticket/${r.body.ticket.toLowerCase()}`);
    expect(t.body.id).toBe(cmdId);
  });
  it("suit les étapes de traitement et met à jour le statut", async () => {
    for (const [etape, statut] of [["TRI", "EN_ATTENTE"], ["LAVAGE", "EN_LAVAGE"], ["SECHAGE", "EN_SECHAGE"], ["REPASSAGE", "EN_REPASSAGE"], ["PLIAGE", "EN_PLIAGE"], ["CONTROLE_QUALITE", "EN_PLIAGE"], ["PREPARATION", "PRET"]]) {
      const r = await api(tokens.laverie, "POST", `/api/commandes/${cmdId}/etape`, { etape });
      expect(r.status).toBe(200);
      expect(r.body.statut).toBe(statut);
    }
  });
  it("refuse la remise au client avant paiement complet, puis livre", async () => {
    expect((await api(tokens.laverie, "POST", `/api/commandes/${cmdId}/etape`, { etape: "REMISE_CLIENT" })).status).toBe(400);
    expect((await api(tokens.caissier, "POST", `/api/commandes/${cmdId}/paiements`, { montant: 800, mode: "MOOV_MONEY" })).status).toBe(200);
    const r = await api(tokens.laverie, "POST", `/api/commandes/${cmdId}/etape`, { etape: "REMISE_CLIENT" });
    expect(r.body.statut).toBe("LIVRE");
  });
  it("catégorise le paiement 100 % repassage en REPASSAGE", async () => {
    const prestRep = (await api(tokens.laverie, "GET", "/api/prestations?activite=SIEGE")).body.find((p: any) => p.code === "SIE-REP").id;
    const r = await api(tokens.laverie, "POST", "/api/commandes", { clientId, lignes: [{ prestationId: prestRep, article: "Boubou", quantite: 1, prixUnitaire: 500 }], acompte: { montant: 500, mode: "ESPECES" } });
    const p = await prisma.paiement.findFirst({ where: { commandeId: r.body.id } });
    expect(p?.categorieRecette).toBe("REPASSAGE");
  });
});

describe("Commerce et stocks", () => {
  let prodVente: string, prodConso: string, venteId: string;
  it("crée un produit à vendre et un produit consommé (stocks distincts)", async () => {
    const a = await api(tokens.commercial, "POST", "/api/produits", { reference: "LES-1KG", nom: "Lessive 1 kg", typeStock: "VENTE", prixAchat: 900, prixVente: 1250, seuilAlerte: 5, stockInitial: 10 });
    const b = await api(tokens.commercial, "POST", "/api/produits", { reference: "DET-INT", nom: "Détergent atelier", typeStock: "CONSOMMATION_INTERNE", unite: "litre", stockInitial: 20, seuilAlerte: 3 });
    expect(a.status).toBe(200); expect(b.status).toBe(200);
    prodVente = a.body.id; prodConso = b.body.id;
  });
  it("refuse de vendre un produit de consommation interne", async () => {
    expect((await api(tokens.commercial, "POST", "/api/ventes", { lignes: [{ produitId: prodConso, quantite: 1 }] })).status).toBe(400);
  });
  it("refuse une vente supérieure au stock", async () => {
    const r = await api(tokens.commercial, "POST", "/api/ventes", { lignes: [{ produitId: prodVente, quantite: 11 }] });
    expect(r.status).toBe(400);
    expect(r.body.erreur).toMatch(/Stock insuffisant/);
    expect((await prisma.produit.findUniqueOrThrow({ where: { id: prodVente } })).stockActuel).toBe(10);
  });
  it("vend 6 unités, décrémente le stock et déclenche l'alerte", async () => {
    const r = await api(tokens.commercial, "POST", "/api/ventes", { lignes: [{ produitId: prodVente, quantite: 6 }], remise: 500, paiement: { montant: 7000, mode: "ESPECES" } });
    expect(r.status).toBe(200);
    expect(r.body.montantTotal).toBe(6 * 1250 - 500);
    venteId = r.body.id;
    const p = (await api(tokens.commercial, "GET", "/api/produits?alerte=1")).body;
    expect(p.find((x: any) => x.id === prodVente).stockActuel).toBe(4);
  });
  it("consommation interne et inventaire avec écart", async () => {
    expect((await api(tokens.commercial, "POST", `/api/produits/${prodConso}/mouvements`, { type: "CONSOMMATION", quantite: 2.5, motif: "Atelier" })).status).toBe(200);
    const inv = await api(tokens.commercial, "POST", "/api/inventaires", { lignes: [{ produitId: prodConso, quantiteComptee: 17 }] });
    expect(inv.body.ecarts[0].ecart).toBe(-0.5);
  });
  it("l'annulation de vente restitue le stock et annule le paiement", async () => {
    expect((await api(tokens.commercial, "POST", `/api/ventes/${venteId}/annuler`, { motif: "Erreur" })).status).toBe(403);
    const r = await api(tokens.admin, "POST", `/api/ventes/${venteId}/annuler`, { motif: "Erreur de saisie" });
    expect(r.status).toBe(200);
    expect((await prisma.produit.findUniqueOrThrow({ where: { id: prodVente } })).stockActuel).toBe(10);
    expect(await prisma.paiement.count({ where: { venteId, annule: false } })).toBe(0);
  });
  it("revend avec paiement à crédit partiel (pour les rapports)", async () => {
    const r = await api(tokens.commercial, "POST", "/api/ventes", { lignes: [{ produitId: prodVente, quantite: 2 }], paiement: { montant: 2000, mode: "ESPECES" } });
    expect(r.body.coutAchat).toBe(1800);
  });
});

describe("Caisse, dépenses et rapports", () => {
  let caisseId: string;
  it("ouvre la caisse, encaisse et décaisse", async () => {
    const o = await api(tokens.caissier, "POST", "/api/caisses/ouvrir", { soldeOuverture: 10000 });
    expect(o.status).toBe(200);
    caisseId = o.body.id;
    expect((await api(tokens.caissier, "POST", "/api/caisses/ouvrir", { soldeOuverture: 0 })).status).toBe(400);
    const cl = await api(tokens.caissier, "GET", "/api/clients?q=KABORE");
    const prestRep = (await api(tokens.caissier, "GET", "/api/prestations?activite=SIEGE")).body.find((p: any) => p.code === "SIE-REP").id;
    const cmd = await api(tokens.laverie, "POST", "/api/commandes", { clientId: cl.body.items[0].id, lignes: [{ prestationId: prestRep, article: "Robe", quantite: 2, prixUnitaire: 400 }] });
    await api(tokens.caissier, "POST", `/api/commandes/${cmd.body.id}/paiements`, { montant: 800, mode: "ESPECES" });
    await api(tokens.caissier, "POST", "/api/depenses", { categorie: "ELECTRICITE", activite: "SIEGE", montant: 3000, mode: "ESPECES", payeeParCaisse: true, description: "Facture SONABEL" });
    await api(tokens.caissier, "POST", "/api/depenses", { categorie: "ENTRETIEN_TRICYCLES", activite: "MOBILE", montant: 1500, mode: "ORANGE_MONEY" });
    const e = await api(tokens.caissier, "GET", "/api/caisses/courante");
    expect(e.body.soldeTheorique).toBe(10000 + 800 - 3000);
  });
  it("un agent mobile ne peut pas enregistrer de dépense", async () => {
    expect((await api(tokens.agent1, "POST", "/api/depenses", { categorie: "AUTRES", activite: "MOBILE", montant: 100, mode: "ESPECES" })).status).toBe(403);
  });
  it("clôture : un écart exige une observation", async () => {
    expect((await api(tokens.caissier, "POST", `/api/caisses/${caisseId}/cloturer`, { soldeReel: 7700 })).status).toBe(400);
    const r = await api(tokens.caissier, "POST", `/api/caisses/${caisseId}/cloturer`, { soldeReel: 7700, observations: "Manque 100 FCFA" });
    expect(r.body.ecart).toBe(-100);
    expect(r.body.soldeTheorique).toBe(7800);
  });
  it("le rapport distingue CA, encaissements, trésorerie et résultat", async () => {
    const r = await api(tokens.comptable, "GET", "/api/rapports/financier");
    expect(r.status).toBe(200);
    const s = r.body;
    expect(s.chiffreAffaires.mobile).toBe(2200);
    expect(s.chiffreAffaires.parCategorie.REPASSAGE).toBe(400 + 500 + 800);
    expect(s.chiffreAffaires.parCategorie.LAVERIE_FIXE).toBe(900);
    expect(s.chiffreAffaires.commerce).toBe(2500);
    expect(s.chiffreAffaires.total).toBe(2200 + 2600 + 2500);
    expect(s.encaissements.total).toBe(2200 + 1300 + 500 + 800 + 2000);
    expect(s.depenses.total).toBe(4500);
    expect(s.coutAchatMarchandisesVendues).toBe(1800);
    expect(s.resultatEstime).toBe(7300 - 1800 - 4500);
    expect(s.tresorerie).toBe(6800 - 4500);
    expect(s.rentabilite.mobile.resultat).toBe(2200 - 1500);
  });
  it("le tableau de bord du comptable affiche les chiffres du jour", async () => {
    const r = await api(tokens.comptable, "GET", "/api/dashboard");
    expect(r.body.finances.caJour).toBe(7300);
    expect(r.body.operationnel.performanceAgents[0].interventions).toBe(1);
    expect(r.body.operationnel.tricyclesOperationnels).toBe(1);
  });
});

describe("Documents, exports, sauvegardes et journal", () => {
  it("génère un reçu PDF, une facture, un bon de travail et un rapport", async () => {
    const p = await prisma.paiement.findFirstOrThrow({ where: { annule: false } });
    const c = await prisma.commandeLaverie.findFirstOrThrow();
    for (const url of [`/api/documents/recu/${p.id}`, `/api/documents/facture/commande/${c.id}`, `/api/documents/bon-travail/${c.id}`, `/api/documents/bon-depot/${c.id}`, "/api/documents/rapport-financier"]) {
      const r = await api(tokens.admin, "GET", url);
      expect(r.status, url).toBe(200);
      expect(r.headers["content-type"]).toBe("application/pdf");
      expect(r.raw.subarray(0, 4).toString()).toBe("%PDF");
    }
  });
  it("l'agent obtient le ticket de son intervention mais pas une facture", async () => {
    const i = await prisma.interventionMobile.findFirstOrThrow();
    expect((await api(tokens.agent1, "GET", `/api/documents/ticket-intervention/${i.id}`)).status).toBe(200);
    expect((await api(tokens.agent2, "GET", `/api/documents/ticket-intervention/${i.id}`)).status).toBe(403);
    expect((await api(tokens.agent1, "GET", `/api/documents/facture/intervention/${i.id}`)).status).toBe(403);
  });
  it("exporte en Excel", async () => {
    for (const t of ["clients", "interventions", "commandes", "ventes", "paiements", "depenses", "stocks", "rapport-financier"]) {
      const r = await api(tokens.admin, "GET", `/api/exports/${t}`);
      expect(r.status, t).toBe(200);
      expect(r.raw.subarray(0, 2).toString()).toBe("PK");
    }
  });
  it("réalise une sauvegarde complète et l'export JSON", async () => {
    const r = await api(tokens.admin, "POST", "/api/sauvegardes");
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.statut).toBe("REUSSIE");
    expect(r.body.tailleOctets).toBeGreaterThan(500);
    const j = await api(tokens.admin, "GET", "/api/sauvegardes/export-json");
    expect(j.body.tables.clients.length).toBeGreaterThan(0);
    expect(JSON.stringify(j.body.tables.utilisateurs)).not.toMatch(/motDePasseHash/);
    expect((await api(tokens.caissier, "POST", "/api/sauvegardes")).status).toBe(403);
  });
  it("restaure une sauvegarde (retour exact à l'état sauvegardé) et importe un fichier", async () => {
    const s = await api(tokens.admin, "POST", "/api/sauvegardes");
    const nbClients = await prisma.client.count();
    const nbPaiements = await prisma.paiement.count();
    await api(tokens.admin, "POST", "/api/clients", { nom: "APRES-SAUVEGARDE", telephone: "70999999" });
    expect(await prisma.client.count()).toBe(nbClients + 1);
    const ko = await api(tokens.admin, "POST", "/api/sauvegardes/restaurer", { fichier: s.body.fichier, confirmation: "non" });
    expect(ko.status).toBe(400);
    const r = await api(tokens.admin, "POST", "/api/sauvegardes/restaurer", { fichier: s.body.fichier, confirmation: "RESTAURER" });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await prisma.client.count()).toBe(nbClients);
    expect(await prisma.paiement.count()).toBe(nbPaiements);
    expect(await prisma.client.findFirst({ where: { nom: "APRES-SAUVEGARDE" } })).toBeNull();
    // les sessions sont révoquées après restauration
    expect((await api(tokens.admin, "GET", "/api/auth/me")).status).toBe(401);
    tokens.admin = await login("admin", "Admin2026");
    const sv = await prisma.sauvegarde.findFirst({ where: { fichier: s.body.fichier } });
    expect(sv?.destinations.length).toBeGreaterThan(0);
    // import d'un fichier
    const brut = (await api(tokens.admin, "GET", `/api/sauvegardes/telecharger/${s.body.fichier}`)).raw;
    const imp = await app.inject({ method: "POST", url: "/api/sauvegardes/importer", payload: brut, headers: { authorization: `Bearer ${tokens.admin}`, "content-type": "application/octet-stream" } });
    expect(imp.statusCode, imp.body).toBe(200);
    const faux = await app.inject({ method: "POST", url: "/api/sauvegardes/importer", payload: Buffer.from("pas une sauvegarde"), headers: { authorization: `Bearer ${tokens.admin}`, "content-type": "application/octet-stream" } });
    expect(faux.statusCode).toBe(400);
  });
  it("journalise les opérations sensibles", async () => {
    const r = await api(tokens.admin, "GET", "/api/journal/actions");
    const actions = r.body.map((a: any) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["ENCAISSEMENT", "CLOTURE_CAISSE", "ANNULATION", "SAUVEGARDE", "RESTAURATION"]));
  });
});
