import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.ts";
import { parse, optStr, periode } from "../lib/util.ts";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm, has } from "../plugins/auth.ts";

/**
 * Module Tricycles & GPS.
 * IMPORTANT : aucune connexion automatique au GPS LAVATOR n'est implémentée tant que le modèle,
 * le protocole et l'API du dispositif ne sont pas identifiés. Les positions proviennent :
 *  - d'une saisie manuelle (source MANUELLE),
 *  - du téléphone de l'agent avec son autorisation (source TELEPHONE_AGENT),
 *  - plus tard, d'un connecteur dédié (source DISPOSITIF_GPS) via POST /api/gps/ingestion.
 * Chaque position conserve son horodatage réel : aucune position fictive n'est affichée comme réelle.
 */
const triBody = z.object({
  code: z.string().trim().toUpperCase().min(2),
  nom: z.string().trim().min(2),
  modele: optStr, fabricant: optStr,
  dateMiseService: z.coerce.date().optional().nullable(),
  etat: z.enum(["OPERATIONNEL", "EN_MAINTENANCE", "EN_PANNE", "HORS_SERVICE"]).default("OPERATIONNEL"),
  agentResponsableId: z.string().uuid().optional().nullable(),
  observations: optStr,
});

export default async function tricyclesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  const derniere = (tricycleId: string) => prisma.positionGps.findFirst({ where: { tricycleId }, orderBy: { horodatage: "desc" } });

  app.get("/api/tricycles", { preHandler: requirePerm("tricycles.voir", "gps.voir", "interventions.gerer", "gps.saisir") }, async () => {
    const list = await prisma.tricycle.findMany({
      where: { supprimeLe: null }, orderBy: { code: "asc" },
      include: { agentResponsable: { select: { id: true, nom: true, prenom: true, telephone: true } }, gpsDevice: true },
    });
    return Promise.all(list.map(async (t) => ({ ...t, dernierePosition: await derniere(t.id) })));
  });

  app.post("/api/tricycles", { preHandler: requirePerm("tricycles.gerer") }, async (req) => {
    const b = parse(triBody, req.body);
    if (await prisma.tricycle.findUnique({ where: { code: b.code } })) throw conflict("Code tricycle déjà utilisé");
    const t = await prisma.tricycle.create({ data: b });
    await audit(req, "CREATION", "tricycle", t.id, b);
    return t;
  });

  app.put("/api/tricycles/:id", { preHandler: requirePerm("tricycles.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(triBody.partial().omit({ code: true }), req.body);
    const t = await prisma.tricycle.update({ where: { id }, data: b });
    await audit(req, "MODIFICATION", "tricycle", id, b);
    return t;
  });

  // Dispositif GPS : fiche d'identification (préalable à toute intégration)
  app.put("/api/tricycles/:id/gps", { preHandler: requirePerm("tricycles.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({
      identifiantDispositif: z.string().trim().min(1), fournisseur: optStr, modele: optStr, protocole: optStr,
      apiDisponible: z.boolean().default(false), notes: optStr,
    }), req.body);
    const exist = await prisma.gpsDevice.findUnique({ where: { identifiantDispositif: b.identifiantDispositif } });
    if (exist && exist.tricycleId !== id) throw conflict("Ce dispositif est déjà rattaché à un autre tricycle");
    const cur = await prisma.gpsDevice.findUnique({ where: { tricycleId: id } });
    const d = cur ? await prisma.gpsDevice.update({ where: { id: cur.id }, data: b }) : await prisma.gpsDevice.create({ data: { ...b, tricycleId: id } });
    await audit(req, "GPS_DISPOSITIF", "tricycle", id, b);
    return d;
  });

  // ── Positions
  const posBody = z.object({
    tricycleId: z.string().uuid().optional().nullable(),
    interventionId: z.string().uuid().optional().nullable(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    precisionM: z.number().min(0).optional().nullable(),
    source: z.enum(["MANUELLE", "TELEPHONE_AGENT"]),
    horodatage: z.coerce.date().optional(),
    commentaire: optStr,
  });

  app.post("/api/gps/positions", { preHandler: requirePerm("gps.saisir") }, async (req) => {
    const b = parse(posBody, req.body);
    if (!b.tricycleId && !b.interventionId) throw badRequest("Indiquer un tricycle ou une intervention");
    if (b.horodatage && b.horodatage.getTime() > Date.now() + 5 * 60000) throw badRequest("Horodatage dans le futur");
    // Un agent ne peut localiser que son tricycle / ses interventions
    if (!has(req, "tricycles.gerer")) {
      if (b.interventionId) {
        const it = await prisma.interventionMobile.findUnique({ where: { id: b.interventionId } });
        if (!it || it.agentId !== req.user.employeId) throw forbidden("Intervention non attribuée");
        b.tricycleId = b.tricycleId ?? it.tricycleId;
      }
      if (b.tricycleId) {
        const t = await prisma.tricycle.findUnique({ where: { id: b.tricycleId } });
        const it = b.interventionId ? await prisma.interventionMobile.findUnique({ where: { id: b.interventionId } }) : null;
        if (!t || (t.agentResponsableId !== req.user.employeId && it?.tricycleId !== t.id)) throw forbidden("Tricycle non attribué");
      }
    }
    const pos = await prisma.positionGps.create({ data: { ...b, horodatage: b.horodatage ?? new Date(), saisiParId: req.user.id } });
    // La position relevée chez le client complète l'intervention si elle n'était pas localisée
    if (b.interventionId) {
      const it = await prisma.interventionMobile.findUnique({ where: { id: b.interventionId } });
      if (it && it.latitude === null) await prisma.interventionMobile.update({ where: { id: it.id }, data: { latitude: b.latitude, longitude: b.longitude } });
    }
    return pos;
  });

  app.get("/api/gps/historique/:tricycleId", { preHandler: requirePerm("gps.voir") }, async (req) => {
    const { tricycleId } = req.params as { tricycleId: string };
    const per = periode(req.query as { debut?: string; fin?: string }, 1);
    return prisma.positionGps.findMany({ where: { tricycleId, horodatage: { gte: per.debut, lt: per.fin } }, orderBy: { horodatage: "asc" }, take: 5000 });
  });

  /** Données de la carte : tricycles (dernière position connue) + interventions localisées */
  app.get("/api/gps/carte", { preHandler: requirePerm("gps.voir") }, async (req) => {
    const per = periode(req.query as { debut?: string; fin?: string }, 7);
    const tricycles = await prisma.tricycle.findMany({ where: { supprimeLe: null }, include: { agentResponsable: { select: { nom: true, prenom: true } } } });
    const tri = await Promise.all(tricycles.map(async (t) => ({ id: t.id, code: t.code, nom: t.nom, etat: t.etat, agent: t.agentResponsable, position: await derniere(t.id) })));
    const interventions = await prisma.interventionMobile.findMany({
      where: { latitude: { not: null }, OR: [{ dateDemande: { gte: per.debut, lt: per.fin } }, { statut: { notIn: ["CLOTUREE", "ANNULEE"] } }] },
      select: { id: true, numero: true, statut: true, quartier: true, latitude: true, longitude: true, dateDemande: true, client: { select: { nom: true, prenom: true } } },
    });
    const zones = await prisma.interventionMobile.groupBy({
      by: ["quartier"], where: { dateDemande: { gte: per.debut, lt: per.fin }, statut: { not: "ANNULEE" } }, _count: true,
      orderBy: { _count: { quartier: "desc" } },
    });
    return { tricycles: tri, interventions, zones: zones.map((z) => ({ quartier: z.quartier ?? "Non renseigné", nombre: z._count })) };
  });

  /**
   * Point d'entrée réservé au futur connecteur GPS LAVATOR (désactivé par défaut).
   * Il n'accepte que des dispositifs déclarés avec integrationActive = true.
   */
  app.post("/api/gps/ingestion", { preHandler: requirePerm("tricycles.gerer") }, async (req) => {
    const b = parse(z.object({ identifiantDispositif: z.string(), latitude: z.number(), longitude: z.number(), horodatage: z.coerce.date(), precisionM: z.number().optional() }), req.body);
    const d = await prisma.gpsDevice.findUnique({ where: { identifiantDispositif: b.identifiantDispositif } });
    if (!d) throw notFound("Dispositif GPS non déclaré");
    if (!d.integrationActive) throw badRequest("Intégration non activée pour ce dispositif : protocole à valider");
    return prisma.positionGps.create({ data: { tricycleId: d.tricycleId, gpsDeviceId: d.id, latitude: b.latitude, longitude: b.longitude, precisionM: b.precisionM, horodatage: b.horodatage, source: "DISPOSITIF_GPS" } });
  });
}
