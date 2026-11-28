export class AppError extends Error {
  constructor(public statusCode: number, message: string, public details?: unknown) {
    super(message);
  }
}
export const badRequest = (m: string, d?: unknown) => new AppError(400, m, d);
export const unauthorized = (m = "Authentification requise") => new AppError(401, m);
export const forbidden = (m = "Vous n'avez pas l'autorisation d'effectuer cette action") => new AppError(403, m);
export const notFound = (m = "Élément introuvable") => new AppError(404, m);
export const conflict = (m: string) => new AppError(409, m);
