import type { FastifyInstance } from "fastify";
import fs from "node:fs";
import { z } from "zod";
import { prisma } from "../db.ts";
import { requirePerm } from "../plugins/auth.ts";
import { parse } from "../lib/util.ts";
import { badRequest } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { sauvegarder, restaurer, cheminSauvegarde, dossiersSauvegarde, importerFichier } from "../services/sauvegarde.ts";

const ser = <T extends { tailleOctets: bigint | null }>(s: T) => ({ ...s, tailleOctets: s.tailleOctets === null ? null : Number(s.tailleOctets) });

export default async function sauvegardesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("preHandler", requirePerm("sauvegardes.gerer"));

  app.get("/api/sauvegardes", async () => {
    const list = await prisma.sauvegarde.findMany({ orderBy: { date: "desc" }, take: 200 });
    const d = await dossiersSauvegarde();
    return { dossiers: d, sauvegardes: list.map((s) => ({ ...ser(s), present: s.statut === "REUSSIE" && fs.existsSync(`${d.principal}/${s.fichier}`) })) };
  });

  app.post("/api/sauvegardes", async (req) => {
    try {
      const s = await sauvegarder("MANUELLE", req.user.id);
      await audit(req, "SAUVEGARDE", "sauvegarde", s.id, { fichier: s.fichier });
      return ser(s);
    } catch (e) { throw badRequest((e as Error).message); }
  });

  app.get("/api/sauvegardes/telecharger/:fichier", async (req, rep) => {
    const { fichier } = req.params as { fichier: string };
    let p: string;
    try { p = cheminSauvegarde(fichier); } catch (e) { throw badRequest((e as Error).message); }
    await audit(req, "TELECHARGEMENT_SAUVEGARDE", "sauvegarde", null, { fichier });
    return rep.header("Content-Type", "application/octet-stream").header("Content-Disposition", `attachment; filename="${fichier}"`).send(fs.createReadStream(p));
  });

  /** Import d'un fichier .nlabak (clé USB, autre ordinateur) – il pourra ensuite être restauré */
  app.addContentTypeParser("application/octet-stream", { parseAs: "buffer", bodyLimit: 1024 * 1024 * 1024 }, (_req, body, done) => done(null, body));
  app.post("/api/sauvegardes/importer", { bodyLimit: 1024 * 1024 * 1024 }, async (req) => {
    if (!Buffer.isBuffer(req.body)) throw badRequest("Envoyer le fichier .nlabak");
    try {
      const fichier = importerFichier(req.body);
      await audit(req, "IMPORT_SAUVEGARDE", "sauvegarde", null, { fichier });
      return { fichier };
    } catch (e) { throw badRequest((e as Error).message); }
  });

  app.post("/api/sauvegardes/restaurer", async (req) => {
    const b = parse(z.object({ fichier: z.string(), confirmation: z.literal("RESTAURER", { message: "Saisir RESTAURER pour confirmer" }) }), req.body);
    try { return await restaurer(b.fichier, req.user.id); } catch (e) { throw badRequest("Restauration impossible : " + (e as Error).message); }
  });

  /** Export complet lisible (JSON) de toutes les tables, hors mots de passe */
  app.get("/api/sauvegardes/export-json", async (req, rep) => {
    const tables = {
      parametres: await prisma.parametre.findMany(), agences: await prisma.agence.findMany(), roles: await prisma.role.findMany({ include: { permissions: { include: { permission: true } } } }),
      utilisateurs: await prisma.utilisateur.findMany({ omit: { motDePasseHash: true } }), employes: await prisma.employe.findMany(), clients: await prisma.client.findMany(),
      tricycles: await prisma.tricycle.findMany(), gps_devices: await prisma.gpsDevice.findMany(), positions_gps: await prisma.positionGps.findMany(),
      prestations: await prisma.prestation.findMany(), tarifs: await prisma.tarif.findMany(),
      interventions_mobiles: await prisma.interventionMobile.findMany({ include: { details: true, historique: true } }),
      commandes_laverie: await prisma.commandeLaverie.findMany({ include: { details: true, etapes: true } }),
      categories_produits: await prisma.categorieProduit.findMany(), fournisseurs: await prisma.fournisseur.findMany(), produits: await prisma.produit.findMany(),
      mouvements_stock: await prisma.mouvementStock.findMany(), ventes: await prisma.vente.findMany({ include: { details: true } }), devis: await prisma.devis.findMany(),
      paiements: await prisma.paiement.findMany(), caisses: await prisma.caisse.findMany(), mouvements_caisse: await prisma.mouvementCaisse.findMany(),
      depenses: await prisma.depense.findMany(), autres_recettes: await prisma.autreRecette.findMany(), commissions: await prisma.commission.findMany(),
      reclamations: await prisma.reclamation.findMany(), documents: await prisma.document.findMany(), historique_actions: await prisma.historiqueAction.findMany(),
    };
    await audit(req, "EXPORT_COMPLET", "base", null);
    const json = JSON.stringify({ application: "NLA MANAGEMENT SYSTEM", exporteLe: new Date(), tables }, (_k, v) => (typeof v === "bigint" ? Number(v) : v), 1);
    return rep.header("Content-Type", "application/json").header("Content-Disposition", `attachment; filename="nla-export-complet-${new Date().toISOString().slice(0, 10)}.json"`).send(json);
  });
}
