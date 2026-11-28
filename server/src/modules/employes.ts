import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.ts";
import { parse, optStr, montant, periode } from "../lib/util.ts";
import { notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm, has } from "../plugins/auth.ts";
import { nextNumero } from "../lib/numbering.ts";

const body = z.object({
  nom: z.string().trim().min(1), prenom: z.string().trim().min(1),
  telephone: optStr, adresse: optStr, fonction: z.string().trim().min(2),
  dateRecrutement: z.coerce.date().optional().nullable(),
  typeContrat: optStr, salaire: montant.default(0),
  statut: z.enum(["ACTIF", "SUSPENDU", "PARTI"]).default("ACTIF"),
  estAgentMobile: z.boolean().default(false),
  zoneIntervention: optStr, planning: optStr,
  tauxCommission: z.number().min(0).max(100).default(0),
});

export default async function employesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  const masquer = <T extends { salaire: number; tauxCommission: number }>(req: Parameters<typeof has>[0], e: T) =>
    has(req, "employes.salaires") ? e : { ...e, salaire: null, tauxCommission: null };

  app.get("/api/employes", { preHandler: requirePerm("employes.voir", "interventions.gerer", "commandes.gerer", "tricycles.gerer", "reclamations.gerer") }, async (req) => {
    const q = req.query as { mobiles?: string; tous?: string };
    const list = await prisma.employe.findMany({
      where: { supprimeLe: null, ...(q.mobiles ? { estAgentMobile: true } : {}), ...(q.tous ? {} : { statut: { not: "PARTI" } }) },
      include: { tricycles: { where: { supprimeLe: null }, select: { id: true, code: true, nom: true } }, utilisateur: { select: { identifiant: true } } },
      orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    });
    // Les profils sans "employes.voir" ne reçoivent que l'identité (sélection d'agent)
    if (!has(req, "employes.voir")) return list.map((e) => ({ id: e.id, code: e.code, nom: e.nom, prenom: e.prenom, fonction: e.fonction, estAgentMobile: e.estAgentMobile, statut: e.statut, tricycles: e.tricycles }));
    return list.map((e) => masquer(req, e));
  });

  app.get("/api/employes/:id", { preHandler: requirePerm("employes.voir") }, async (req) => {
    const { id } = req.params as { id: string };
    const e = await prisma.employe.findFirst({
      where: { id, supprimeLe: null },
      include: { tricycles: true, utilisateur: { select: { identifiant: true, actif: true } } },
    });
    if (!e) throw notFound();
    const p = periode(req.query as { debut?: string; fin?: string }, 365);
    const fini = ["LAVAGE_TERMINE", "PAIEMENT_EFFECTUE", "CLOTUREE"] as const;
    const [interventions, stats, commandes, commissions] = await Promise.all([
      prisma.interventionMobile.findMany({
        where: { agentId: id, dateDemande: { gte: p.debut, lt: p.fin } }, orderBy: { dateDemande: "desc" }, take: 200,
        select: { id: true, numero: true, dateDemande: true, statut: true, montantTotal: true, quartier: true, client: { select: { nom: true, prenom: true } } },
      }),
      prisma.interventionMobile.aggregate({
        where: { agentId: id, statut: { in: [...fini] }, dateRealisation: { gte: p.debut, lt: p.fin } },
        _count: true, _sum: { montantTotal: true, nbVetementsOrdinaires: true },
      }),
      prisma.commandeLaverie.count({ where: { agentId: id, dateDepot: { gte: p.debut, lt: p.fin } } }),
      has(req, "employes.salaires") ? prisma.commission.findMany({ where: { employeId: id }, orderBy: { date: "desc" }, take: 100 }) : Promise.resolve([]),
    ]);
    return {
      ...masquer(req, e), interventions, commissions,
      performance: { interventionsRealisees: stats._count, recettesGenerees: stats._sum.montantTotal ?? 0, vetementsLaves: stats._sum.nbVetementsOrdinaires ?? 0, commandesSiege: commandes },
    };
  });

  app.post("/api/employes", { preHandler: requirePerm("employes.gerer") }, async (req) => {
    const b = parse(body, req.body);
    if (!has(req, "employes.salaires")) { b.salaire = 0; b.tauxCommission = 0; }
    const e = await prisma.$transaction(async (tx) => {
      const code = (await nextNumero(tx, "EMP")).replace(/^EMP-\d{4}-/, "EMP-");
      return tx.employe.create({ data: { ...b, code } });
    });
    await audit(req, "CREATION", "employe", e.id, { code: e.code, nom: e.nom });
    return e;
  });

  app.put("/api/employes/:id", { preHandler: requirePerm("employes.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(body.partial(), req.body);
    if (!has(req, "employes.salaires")) { delete b.salaire; delete b.tauxCommission; }
    const e = await prisma.employe.update({ where: { id }, data: b });
    await audit(req, "MODIFICATION", "employe", id, has(req, "employes.salaires") ? b : { ...b, salaire: undefined });
    return masquer(req, e);
  });

  app.post("/api/commissions/:id/payer", { preHandler: requirePerm("employes.salaires") }, async (req) => {
    const { id } = req.params as { id: string };
    const c = await prisma.commission.update({ where: { id }, data: { statut: "PAYEE", datePaiement: new Date() } });
    await audit(req, "PAIEMENT_COMMISSION", "commission", id, { montant: c.montant });
    return c;
  });
}
