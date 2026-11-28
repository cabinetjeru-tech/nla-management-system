import Fastify, { type FastifyServerOptions } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fstatic from "@fastify/static";
import fs from "node:fs";
import path from "node:path";
import { AppError } from "./lib/errors.ts";
import { config } from "./config.ts";
import authPlugin from "./plugins/auth.ts";
import authRoutes from "./modules/auth.ts";
import utilisateursRoutes from "./modules/utilisateurs.ts";
import parametresRoutes from "./modules/parametres.ts";
import clientsRoutes from "./modules/clients.ts";
import employesRoutes from "./modules/employes.ts";
import prestationsRoutes from "./modules/prestations.ts";
import interventionsRoutes from "./modules/interventions.ts";
import commandesRoutes from "./modules/commandes.ts";
import commerceRoutes from "./modules/commerce.ts";
import financesRoutes from "./modules/finances.ts";
import reclamationsRoutes from "./modules/reclamations.ts";
import tricyclesRoutes from "./modules/tricycles.ts";
import dashboardRoutes from "./modules/dashboard.ts";
import documentsRoutes from "./modules/documents.ts";
import sauvegardesRoutes from "./modules/sauvegardes.ts";
import notificationsRoutes from "./modules/notifications.ts";

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({ trustProxy: false, bodyLimit: 5 * 1024 * 1024, ...opts });

  await app.register(helmet, {
    hsts: false, // serveur local en HTTP sur le réseau Wi-Fi
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:", "https://*.tile.openstreetmap.org"],
        connectSrc: ["'self'"], fontSrc: ["'self'", "data:"], objectSrc: ["'none'"], frameSrc: ["'self'", "blob:"],
        frameAncestors: ["'self'"], baseUri: ["'self'"], formAction: ["'self'"],
      },
    },
  });
  // Jetons Bearer (pas de cookies) : CORS ouvert pour la future application Android (Capacitor)
  await app.register(cors, { origin: true });
  await app.register(rateLimit, { global: false });
  await app.register(authPlugin);

  app.setErrorHandler((err, req, rep) => {
    const e = err as Error & { statusCode?: number; code?: string; meta?: { target?: unknown } };
    if (err instanceof AppError) return rep.status(err.statusCode).send({ erreur: err.message, details: err.details });
    if (e.code === "P2002") return rep.status(409).send({ erreur: "Cet enregistrement existe déjà (doublon)" });
    if (e.code === "P2025") return rep.status(404).send({ erreur: "Élément introuvable" });
    if (e.code === "P2003") return rep.status(400).send({ erreur: "Référence invalide (élément lié introuvable)" });
    if (e.statusCode === 429) return rep.status(429).send({ erreur: "Trop de requêtes, patientez un instant" });
    if (e.statusCode && e.statusCode < 500) return rep.status(e.statusCode).send({ erreur: e.message });
    req.log.error(err);
    return rep.status(500).send({ erreur: "Erreur interne du serveur" });
  });

  app.get("/api/sante", async () => ({ ok: true, heure: new Date() }));

  // Arrêt propre demandé par l'application de bureau (jeton secret, depuis cet ordinateur uniquement)
  app.post("/api/systeme/arret", async (req, rep) => {
    const jeton = process.env.NLA_JETON_ARRET;
    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip);
    if (!jeton || !local || req.headers["x-nla-arret"] !== jeton) return rep.status(404).send({ erreur: "Route inconnue" });
    setTimeout(() => process.emit("nla-arret" as never), 100);
    return { ok: true };
  });

  for (const r of [authRoutes, utilisateursRoutes, parametresRoutes, clientsRoutes, employesRoutes, prestationsRoutes, interventionsRoutes,
    commandesRoutes, commerceRoutes, financesRoutes, reclamationsRoutes, tricyclesRoutes, dashboardRoutes, documentsRoutes, sauvegardesRoutes, notificationsRoutes]) {
    await app.register(r);
  }

  // Interface web (React compilée) servie par le même serveur : PC du siège + téléphones
  if (fs.existsSync(path.join(config.webDist, "index.html"))) {
    await app.register(fstatic, { root: config.webDist, prefix: "/", wildcard: true });
    app.setNotFoundHandler((req, rep) => {
      if (req.url.startsWith("/api/")) return rep.status(404).send({ erreur: "Route inconnue" });
      return rep.type("text/html").sendFile("index.html");
    });
  } else {
    app.setNotFoundHandler((req, rep) => rep.status(404).send({ erreur: "Route inconnue" }));
  }
  return app;
}
