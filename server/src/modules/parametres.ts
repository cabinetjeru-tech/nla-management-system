import type { FastifyInstance } from "fastify";
import os from "node:os";
import { z } from "zod";
import { prisma } from "../db.ts";
import { parse } from "../lib/util.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm } from "../plugins/auth.ts";
import { lireParametres, PARAMETRES_DEFAUT } from "../lib/parametres.ts";
import { config } from "../config.ts";
import { badRequest } from "../lib/errors.ts";

export function adressesLocales() {
  const res: { interface: string; adresse: string }[] = [];
  for (const [nom, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === "IPv4" && !a.internal) res.push({ interface: nom, adresse: a.address });
    }
  }
  // Les adresses privées 192.168.x.x en premier (Wi-Fi / box)
  return res.sort((a, b) => Number(b.adresse.startsWith("192.168.")) - Number(a.adresse.startsWith("192.168.")));
}

export default async function parametresRoutes(app: FastifyInstance) {
  // Informations publiques (écran de connexion) – aucune donnée sensible
  app.get("/api/public/info", async () => {
    const p = await lireParametres();
    return { nom: p.entreprise.nom, sousTitre: p.entreprise.sousTitre, slogan: p.entreprise.slogan, telephone: p.entreprise.telephone, version: "1.0.0" };
  });

  app.get("/api/parametres", { onRequest: [app.authenticate] }, async () => lireParametres());

  app.put("/api/parametres/:cle", { onRequest: [app.authenticate], preHandler: requirePerm("parametres.gerer") }, async (req) => {
    const { cle } = req.params as { cle: string };
    if (!(cle in PARAMETRES_DEFAUT)) throw badRequest("Paramètre inconnu");
    const schemas: Record<string, z.ZodTypeAny> = {
      entreprise: z.object({
        nom: z.string().min(2), sousTitre: z.string(), slogan: z.string(), telephone: z.string().min(4),
        adresse: z.string(), ville: z.string(), ifu: z.string(), rccm: z.string(), piedDePage: z.string(),
      }).partial(),
      mobile: z.object({
        prixVetementOrdinaire: z.number().int().min(0), fraisDeplacementActifs: z.boolean(),
        fraisDeplacementDefaut: z.number().int().min(0), dureeIndicativeMinutes: z.number().int().min(1),
      }).partial(),
      siege: z.object({ delaiRetraitJours: z.number().int().min(0).max(60) }).partial(),
      sauvegarde: z.object({
        active: z.boolean(), heure: z.string().regex(/^\d{2}:\d{2}$/), conserverNombre: z.number().int().min(3).max(365),
        dossierSecondaire: z.string().max(400),
      }).partial(),
    };
    const v = parse(schemas[cle], req.body) as Record<string, unknown>;
    const actuel = (await lireParametres())[cle as keyof typeof PARAMETRES_DEFAUT];
    const valeur = { ...actuel, ...v };
    await prisma.parametre.upsert({ where: { cle }, create: { cle, valeur }, update: { valeur } });
    // Le prix du vêtement ordinaire est aussi le tarif de la prestation mobile standard
    if (cle === "mobile" && typeof v.prixVetementOrdinaire === "number") {
      await prisma.tarif.updateMany({ where: { prestation: { code: "MOB-LAVAGE" }, article: "Vêtement ordinaire" }, data: { prixUnitaire: v.prixVetementOrdinaire } });
    }
    await audit(req, "MODIFICATION", "parametre", cle, v);
    return valeur;
  });

  /** Adresse d'accès à communiquer aux employés */
  app.get("/api/systeme/reseau", { onRequest: [app.authenticate] }, async () => {
    const ips = adressesLocales();
    return {
      nomOrdinateur: os.hostname(),
      accesReseau: !["127.0.0.1", "localhost", "::1"].includes(config.host),
      port: config.port,
      httpsPort: config.httpsPort || null,
      adresses: ips.map((i) => ({
        ...i,
        url: `http://${i.adresse}:${config.port}`,
        urlSecurisee: config.httpsPort ? `https://${i.adresse}:${config.httpsPort}` : null,
      })),
    };
  });
}
