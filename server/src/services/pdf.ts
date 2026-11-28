import PDFDocument from "pdfkit";
import path from "node:path";
import fs from "node:fs";
import { lireParametres } from "../lib/parametres.ts";

export const VERT = "#0B5D3B";
export const OR = "#B8912A";
export const GRIS = "#F1F4F2";

/** Format monétaire compatible avec les polices PDF standard (espaces normaux) */
export const fcfa = (n: number | null | undefined) =>
  `${Math.round(n ?? 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
export const nb = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ","));
export const dateFr = (d: Date | string | null | undefined, heure = false) => {
  if (!d) return "—";
  const x = new Date(d);
  const s = `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`;
  return heure ? `${s} ${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}` : s;
};

function logoPath() {
  const cands = [path.join(process.cwd(), "assets", "logo.png"), path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "assets", "logo.png"), path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..", "assets", "logo.png")];
  return cands.find((c) => fs.existsSync(c));
}

export interface Colonne { titre: string; largeur: number; align?: "left" | "right" | "center" }
export interface DocSpec {
  titre: string;
  numero?: string;
  date?: Date | string;
  format?: "A4" | "A5";
  paysage?: boolean;
  blocs?: { titre: string; lignes: [string, string][] }[];
  tableau?: { colonnes: Colonne[]; lignes: string[][] };
  tableaux?: { titre: string; colonnes: Colonne[]; lignes: string[][] }[];
  totaux?: [string, string, boolean?][];
  notes?: string[];
  signatures?: string[];
  grandCode?: string;
}

export async function genererPDF(spec: DocSpec): Promise<Buffer> {
  const p = await lireParametres();
  const doc = new PDFDocument({ size: spec.format ?? "A4", layout: spec.paysage ? "landscape" : "portrait", margin: 36, bufferPages: true, info: { Title: spec.titre, Author: p.entreprise.nom } });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const W = doc.page.width, M = 36, CW = W - 2 * M;
  const petit = spec.format === "A5";

  // ── En-tête
  const logo = logoPath();
  const lh = petit ? 44 : 58;
  if (logo) doc.image(logo, M, M, { width: lh, height: lh });
  const tx = M + lh + 10;
  doc.fillColor(VERT).font("Helvetica-Bold").fontSize(petit ? 13 : 17).text(p.entreprise.nom, tx, M + 2, { width: CW - lh - 10 });
  doc.fillColor(OR).font("Helvetica-Bold").fontSize(petit ? 7 : 8.5).text(p.entreprise.sousTitre, tx, doc.y + 1, { characterSpacing: 2 });
  doc.fillColor("#555").font("Helvetica-Oblique").fontSize(petit ? 6.5 : 8).text(p.entreprise.slogan, tx, doc.y + 1);
  const coord = [`Tél : ${p.entreprise.telephone}`, p.entreprise.adresse, p.entreprise.ville, p.entreprise.ifu && `IFU : ${p.entreprise.ifu}`, p.entreprise.rccm && `RCCM : ${p.entreprise.rccm}`].filter(Boolean).join("  •  ");
  doc.fillColor("#333").font("Helvetica").fontSize(petit ? 6.5 : 8).text(coord, tx, doc.y + 2, { width: CW - lh - 10 });
  let y = Math.max(doc.y, M + lh) + 8;
  doc.moveTo(M, y).lineTo(W - M, y).lineWidth(2).strokeColor(VERT).stroke();
  doc.moveTo(M, y + 3).lineTo(W - M, y + 3).lineWidth(0.7).strokeColor(OR).stroke();
  y += 12;

  // ── Titre
  doc.fillColor(VERT).font("Helvetica-Bold").fontSize(petit ? 12 : 15).text(spec.titre.toUpperCase(), M, y, { width: CW, align: "center" });
  y = doc.y + 2;
  const sous = [spec.numero && `N° ${spec.numero}`, spec.date && `Date : ${dateFr(spec.date, true)}`].filter(Boolean).join("     ");
  if (sous) { doc.fillColor("#333").font("Helvetica").fontSize(9).text(sous, M, y, { width: CW, align: "center" }); y = doc.y; }
  if (spec.grandCode) {
    y += 4;
    doc.roundedRect(M + CW / 2 - 90, y, 180, 30, 4).lineWidth(1.2).strokeColor(OR).stroke();
    doc.fillColor(VERT).font("Courier-Bold").fontSize(18).text(spec.grandCode, M, y + 7, { width: CW, align: "center", characterSpacing: 3 });
    y += 34;
  }
  y += 8;

  // ── Blocs d'informations (2 colonnes)
  if (spec.blocs?.length) {
    const n = spec.blocs.length, bw = (CW - (n - 1) * 10) / n;
    let maxY = y;
    spec.blocs.forEach((b, i) => {
      const bx = M + i * (bw + 10);
      doc.rect(bx, y, bw, 16).fill(VERT);
      doc.fillColor("white").font("Helvetica-Bold").fontSize(8.5).text(b.titre, bx + 6, y + 4, { width: bw - 12 });
      let by = y + 20;
      for (const [k, v] of b.lignes) {
        doc.fillColor("#666").font("Helvetica").fontSize(8).text(k, bx + 6, by, { width: bw * 0.38 });
        const h1 = doc.y;
        doc.fillColor("#111").font("Helvetica-Bold").fontSize(8.5).text(v || "—", bx + 6 + bw * 0.38, by, { width: bw * 0.62 - 12 });
        by = Math.max(h1, doc.y) + 2;
      }
      doc.rect(bx, y, bw, by - y + 2).lineWidth(0.5).strokeColor("#ccc").stroke();
      maxY = Math.max(maxY, by + 2);
    });
    y = maxY + 10;
  }

  // ── Tableaux
  const dessinerTableau = (t: { titre?: string; colonnes: Colonne[]; lignes: string[][] }) => {
    const tot = t.colonnes.reduce((s, c) => s + c.largeur, 0);
    const cols = t.colonnes.map((c) => ({ ...c, w: (c.largeur / tot) * CW }));
    const enTete = () => {
      doc.rect(M, y, CW, 18).fill(VERT);
      let x = M;
      for (const c of cols) { doc.fillColor("white").font("Helvetica-Bold").fontSize(8).text(c.titre, x + 4, y + 5, { width: c.w - 8, align: c.align ?? "left" }); x += c.w; }
      y += 18;
    };
    if (t.titre) { doc.fillColor(VERT).font("Helvetica-Bold").fontSize(10).text(t.titre, M, y); y = doc.y + 4; }
    enTete();
    t.lignes.forEach((l, idx) => {
      doc.font("Helvetica").fontSize(8);
      const h = Math.max(16, ...cols.map((c, i) => doc.heightOfString(l[i] ?? "", { width: c.w - 8 }) + 7));
      if (y + h > doc.page.height - 60) { doc.addPage(); y = M; enTete(); }
      if (idx % 2 === 1) doc.rect(M, y, CW, h).fill(GRIS);
      let x = M;
      cols.forEach((c, i) => { doc.fillColor("#111").font("Helvetica").fontSize(8).text(l[i] ?? "", x + 4, y + 4, { width: c.w - 8, align: c.align ?? "left" }); x += c.w; });
      y += h;
    });
    if (!t.lignes.length) { doc.fillColor("#888").font("Helvetica-Oblique").fontSize(8).text("Aucune donnée", M, y + 4, { width: CW, align: "center" }); y += 18; }
    doc.moveTo(M, y).lineTo(W - M, y).lineWidth(0.5).strokeColor(VERT).stroke();
    y += 10;
  };
  if (spec.tableau) dessinerTableau(spec.tableau);
  for (const t of spec.tableaux ?? []) { if (y > doc.page.height - 120) { doc.addPage(); y = M; } dessinerTableau(t); }

  // ── Totaux
  if (spec.totaux?.length) {
    const tw = petit ? CW * 0.7 : CW * 0.45, tx0 = W - M - tw;
    if (y + spec.totaux.length * 17 > doc.page.height - 60) { doc.addPage(); y = M; }
    for (const [k, v, fort] of spec.totaux) {
      if (fort) doc.rect(tx0, y - 2, tw, 17).fill(VERT);
      doc.fillColor(fort ? "white" : "#333").font(fort ? "Helvetica-Bold" : "Helvetica").fontSize(fort ? 10 : 9).text(k, tx0 + 6, y + 2, { width: tw * 0.55 });
      doc.fillColor(fort ? "white" : "#111").font("Helvetica-Bold").fontSize(fort ? 10 : 9).text(v, tx0 + tw * 0.5, y + 2, { width: tw * 0.5 - 6, align: "right" });
      y += 17;
    }
    y += 8;
  }

  // ── Notes
  for (const n of spec.notes ?? []) {
    if (y > doc.page.height - 70) { doc.addPage(); y = M; }
    doc.fillColor("#444").font("Helvetica").fontSize(8).text(n, M, y, { width: CW }); y = doc.y + 3;
  }

  // ── Signatures
  if (spec.signatures?.length) {
    y += 12;
    if (y > doc.page.height - 90) { doc.addPage(); y = M; }
    const sw = CW / spec.signatures.length;
    spec.signatures.forEach((s, i) => {
      doc.fillColor("#333").font("Helvetica-Bold").fontSize(8.5).text(s, M + i * sw, y, { width: sw - 10, align: "center" });
      doc.moveTo(M + i * sw + 20, y + 45).lineTo(M + (i + 1) * sw - 30, y + 45).dash(2, { space: 2 }).strokeColor("#999").stroke().undash();
    });
  }

  // ── Pied de page sur chaque page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const H = doc.page.height;
    doc.page.margins.bottom = 0;
    doc.moveTo(M, H - 34).lineTo(W - M, H - 34).lineWidth(0.5).strokeColor(OR).stroke();
    doc.fillColor("#555").font("Helvetica").fontSize(7)
      .text(`${p.entreprise.nom} – ${p.entreprise.telephone} – ${p.entreprise.piedDePage}`, M, H - 28, { width: CW - 80, lineBreak: false })
      .text(`Page ${i - range.start + 1}/${range.count}`, W - M - 80, H - 28, { width: 80, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}
