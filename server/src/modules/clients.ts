import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.ts";
import { parse, optStr, pageQuery, skipTake } from "../lib/util.ts";
import { conflict, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm, has } from "../plugins/auth.ts";
import { nextNumero } from "../lib/numbering.ts";

export const normTel = (t: string) => {
  let s = t.replace(/[^\d+]/g, "");
  if (s.startsWith("00226")) s = "+226" + s.slice(5);
  if (/^\d{8}$/.test(s)) s = "+226" + s;
  return s;
};

export const clientBody = z.object({
  nom: z.string().trim().min(1, "Nom obligatoire"),
  prenom: optStr,
  telephone: z.string().trim().min(8, "Téléphone obligatoire").transform(normTel),
  telephone2: optStr,
  quartier: optStr,
  adresse: optStr,
  pointRepere: optStr,
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  observations: optStr,
});

export default async function clientsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/clients", { preHandler: requirePerm("clients.voir") }, async (req) => {
    const p = parse(pageQuery, req.query);
    const where: Prisma.ClientWhereInput = { supprimeLe: null };
    if (p.q) {
      const t = p.q.replace(/[\s.-]/g, "");
      where.OR = [
        { nom: { contains: p.q, mode: "insensitive" } },
        { prenom: { contains: p.q, mode: "insensitive" } },
        { telephone: { contains: t } },
        { code: { contains: p.q, mode: "insensitive" } },
        { quartier: { contains: p.q, mode: "insensitive" } },
      ];
    }
    const [total, items] = await Promise.all([
      prisma.client.count({ where }),
      prisma.client.findMany({ where, orderBy: { nom: "asc" }, ...skipTake(p) }),
    ]);
    return { total, items };
  });

  app.get("/api/clients/:id", { preHandler: requirePerm("clients.voir") }, async (req) => {
    const { id } = req.params as { id: string };
    const c = await prisma.client.findFirst({
      where: { id, supprimeLe: null },
      include: {
        interventions: { orderBy: { dateDemande: "desc" }, take: 100, select: { id: true, numero: true, dateDemande: true, statut: true, montantTotal: true, montantPaye: true } },
        commandes: { orderBy: { dateDepot: "desc" }, take: 100, select: { id: true, numero: true, ticket: true, dateDepot: true, statut: true, montantTotal: true, montantPaye: true } },
        ventes: { orderBy: { date: "desc" }, take: 100, select: { id: true, numero: true, date: true, statut: true, montantTotal: true, montantPaye: true } },
        paiements: { where: { annule: false }, orderBy: { date: "desc" }, take: 200 },
        reclamations: { orderBy: { date: "desc" } },
      },
    });
    if (!c) throw notFound("Client introuvable");
    const du = (xs: { montantTotal: number; montantPaye: number; statut: string }[], exclus: string[]) =>
      xs.filter((x) => !exclus.includes(x.statut)).reduce((s, x) => s + Math.max(0, x.montantTotal - x.montantPaye), 0);
    const soldeDu = du(c.interventions, ["ANNULEE", "NOUVELLE_DEMANDE", "A_CONFIRMER", "CONFIRMEE", "AGENT_AFFECTE", "EN_DEPLACEMENT", "ARRIVE_CHEZ_CLIENT", "LAVAGE_EN_COURS"])
      + du(c.commandes, ["ANNULE"]) + du(c.ventes, ["ANNULEE"]);
    const totalPaye = c.paiements.reduce((s, x) => s + x.montant, 0);
    return { ...c, resume: { soldeDu, totalPaye } };
  });

  /** Recherche rapide par téléphone exact (création de commande/intervention) */
  app.get("/api/clients/par-telephone/:tel", { preHandler: requirePerm("clients.voir", "interventions.gerer", "commandes.gerer", "ventes.gerer") }, async (req) => {
    const { tel } = req.params as { tel: string };
    return prisma.client.findFirst({ where: { telephone: normTel(tel), supprimeLe: null } });
  });

  app.post("/api/clients", { preHandler: requirePerm("clients.gerer", "interventions.gerer", "commandes.gerer", "ventes.gerer") }, async (req) => {
    const b = parse(clientBody, req.body);
    const exist = await prisma.client.findUnique({ where: { telephone: b.telephone } });
    if (exist) throw conflict(`Un client existe déjà avec ce numéro : ${exist.nom} ${exist.prenom ?? ""} (${exist.code})`);
    const c = await prisma.$transaction(async (tx) => {
      const code = (await nextNumero(tx, "CLI")).replace(/^CLI-\d{4}-/, "CLI-");
      return tx.client.create({ data: { ...b, code } });
    });
    await audit(req, "CREATION", "client", c.id, { code: c.code, nom: c.nom });
    return c;
  });

  app.put("/api/clients/:id", { preHandler: requirePerm("clients.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(clientBody.partial(), req.body);
    if (b.telephone) {
      const exist = await prisma.client.findUnique({ where: { telephone: b.telephone } });
      if (exist && exist.id !== id) throw conflict(`Numéro déjà utilisé par ${exist.nom} (${exist.code})`);
    }
    const c = await prisma.client.update({ where: { id }, data: b });
    await audit(req, "MODIFICATION", "client", id, b);
    return c;
  });

  /** Suppression logique : l'historique est conservé */
  app.delete("/api/clients/:id", { preHandler: requirePerm("clients.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    if (!has(req, "utilisateurs.gerer")) {
      // seuls les administrateurs archivent un client
      const { forbidden } = await import("../lib/errors.ts");
      throw forbidden("Seul l'administrateur peut archiver un client");
    }
    const c = await prisma.client.findUnique({ where: { id } });
    if (!c) throw notFound();
    // libère le numéro de téléphone pour une éventuelle nouvelle fiche
    await prisma.client.update({ where: { id }, data: { supprimeLe: new Date(), telephone: `${c.telephone}#archive-${Date.now()}` } });
    await audit(req, "ARCHIVAGE", "client", id, { code: c.code, nom: c.nom, telephone: c.telephone });
    return { ok: true };
  });
}
