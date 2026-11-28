import type { FastifyInstance } from "fastify";
import { requirePerm, has } from "../plugins/auth.ts";
import { periode, startOfDay, startOfMonth } from "../lib/util.ts";
import { syntheseFinanciere, indicateursOperationnels } from "../services/stats.ts";

export default async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/dashboard", { preHandler: requirePerm("dashboard.voir") }, async (req) => {
    const q = req.query as { debut?: string; fin?: string };
    const per = periode(q, 30);
    const ops = await indicateursOperationnels(per.debut, per.fin);
    if (!has(req, "dashboard.finances")) {
      return { operationnel: { ...ops, performanceAgents: ops.performanceAgents.map((a) => ({ ...a, recettes: null })) }, finances: null };
    }
    const now = new Date();
    const lendemain = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const [jour, mois, periodeSel] = await Promise.all([
      syntheseFinanciere(startOfDay(now), lendemain),
      syntheseFinanciere(startOfMonth(now), lendemain),
      syntheseFinanciere(per.debut, per.fin),
    ]);
    return {
      operationnel: ops,
      finances: {
        caJour: jour.chiffreAffaires.total, encaissementsJour: jour.encaissements.total,
        caMois: mois.chiffreAffaires.total, encaissementsMois: mois.encaissements.total,
        periode: periodeSel,
      },
    };
  });

  app.get("/api/rapports/financier", { preHandler: requirePerm("finances.rapports") }, async (req) => {
    const per = periode(req.query as { debut?: string; fin?: string }, 30);
    return syntheseFinanciere(per.debut, per.fin);
  });
}
