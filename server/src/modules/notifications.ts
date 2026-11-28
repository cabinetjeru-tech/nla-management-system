import type { FastifyInstance } from "fastify";
import { prisma } from "../db.ts";
import { has } from "../plugins/auth.ts";

/** Alertes adaptées aux autorisations de l'utilisateur connecté */
export default async function notificationsRoutes(app: FastifyInstance) {
  app.get("/api/notifications", { onRequest: [app.authenticate] }, async (req) => {
    const n: { type: string; niveau: "info" | "alerte"; texte: string; lien: string }[] = [];
    if (has(req, "interventions.gerer")) {
      const c = await prisma.interventionMobile.count({ where: { statut: { in: ["NOUVELLE_DEMANDE", "A_CONFIRMER", "CONFIRMEE"] } } });
      if (c) n.push({ type: "interventions", niveau: "info", texte: `${c} demande(s) d'intervention à traiter / affecter`, lien: "/interventions?filtre=a_traiter" });
    }
    if (has(req, "interventions.voir_siennes") && req.user.employeId) {
      const c = await prisma.interventionMobile.count({ where: { agentId: req.user.employeId, statut: { in: ["AGENT_AFFECTE", "EN_DEPLACEMENT", "ARRIVE_CHEZ_CLIENT", "LAVAGE_EN_COURS"] } } });
      if (c) n.push({ type: "mes_interventions", niveau: "info", texte: `${c} intervention(s) vous sont attribuée(s)`, lien: "/interventions" });
    }
    if (has(req, "commandes.voir")) {
      const pretes = await prisma.commandeLaverie.count({ where: { statut: "PRET" } });
      if (pretes) n.push({ type: "commandes", niveau: "info", texte: `${pretes} commande(s) prête(s) à récupérer`, lien: "/commandes?statut=PRET" });
      const retard = await prisma.commandeLaverie.count({ where: { statut: { notIn: ["PRET", "LIVRE", "ANNULE"] }, datePrevueRetrait: { lt: new Date() } } });
      if (retard) n.push({ type: "retard", niveau: "alerte", texte: `${retard} commande(s) en retard sur la date de retrait`, lien: "/commandes?filtre=retard" });
    }
    if (has(req, "produits.voir")) {
      const p = await prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*)::bigint AS n FROM produits WHERE actif AND "stockActuel" <= "seuilAlerte"`;
      const c = Number(p[0].n);
      if (c) n.push({ type: "stock", niveau: "alerte", texte: `${c} produit(s) à réapprovisionner`, lien: "/stocks?alerte=1" });
    }
    if (has(req, "reclamations.voir")) {
      const c = await prisma.reclamation.count({ where: { statut: { in: ["OUVERTE", "EN_COURS"] } } });
      if (c) n.push({ type: "reclamations", niveau: "alerte", texte: `${c} réclamation(s) en cours`, lien: "/reclamations" });
    }
    if (has(req, "caisse.gerer")) {
      const c = await prisma.caisse.findFirst({ where: { statut: "OUVERTE" } });
      if (c && Date.now() - c.dateOuverture.getTime() > 24 * 3600000) n.push({ type: "caisse", niveau: "alerte", texte: `Caisse ${c.numero} ouverte depuis plus de 24 h : pensez à la clôturer`, lien: "/caisse" });
    }
    if (has(req, "sauvegardes.gerer")) {
      const s = await prisma.sauvegarde.findFirst({ where: { statut: "REUSSIE" }, orderBy: { date: "desc" } });
      if (!s || Date.now() - s.date.getTime() > 2 * 86400000) n.push({ type: "sauvegarde", niveau: "alerte", texte: s ? "Aucune sauvegarde réussie depuis plus de 2 jours" : "Aucune sauvegarde n'a encore été réalisée", lien: "/sauvegardes" });
      const e = await prisma.sauvegarde.findFirst({ orderBy: { date: "desc" } });
      if (e?.statut === "ECHOUEE") n.push({ type: "sauvegarde_echec", niveau: "alerte", texte: "La dernière sauvegarde a échoué", lien: "/sauvegardes" });
    }
    return n;
  });
}
