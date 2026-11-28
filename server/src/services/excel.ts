import ExcelJS from "exceljs";

export interface FeuilleSpec { nom: string; titre: string; colonnes: { titre: string; cle: string; largeur?: number; format?: "fcfa" | "date" | "nombre" }[]; lignes: Record<string, unknown>[]; totaux?: string[] }

export async function genererExcel(feuilles: FeuilleSpec[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "NLA MANAGEMENT SYSTEM";
  wb.created = new Date();
  for (const f of feuilles) {
    const ws = wb.addWorksheet(f.nom.slice(0, 31));
    ws.mergeCells(1, 1, 1, Math.max(1, f.colonnes.length));
    ws.getCell(1, 1).value = `NOUVELLE LAVERIE AFRICAINE – ${f.titre}`;
    ws.getCell(1, 1).font = { bold: true, size: 13, color: { argb: "FF0B5D3B" } };
    ws.getCell(2, 1).value = `Généré le ${new Date().toLocaleString("fr-FR")}`;
    ws.getCell(2, 1).font = { italic: true, size: 9, color: { argb: "FF666666" } };
    const header = ws.getRow(4);
    f.colonnes.forEach((c, i) => {
      const cell = header.getCell(i + 1);
      cell.value = c.titre;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B5D3B" } };
      cell.alignment = { vertical: "middle", wrapText: true };
      ws.getColumn(i + 1).width = c.largeur ?? 18;
      if (c.format === "fcfa") ws.getColumn(i + 1).numFmt = '#,##0" FCFA"';
      if (c.format === "date") ws.getColumn(i + 1).numFmt = "dd/mm/yyyy hh:mm";
    });
    header.height = 22;
    f.lignes.forEach((l, r) => {
      const row = ws.getRow(5 + r);
      f.colonnes.forEach((c, i) => {
        const v = l[c.cle];
        row.getCell(i + 1).value = v instanceof Date ? v : (v as ExcelJS.CellValue) ?? null;
      });
    });
    if (f.totaux?.length && f.lignes.length) {
      const row = ws.getRow(5 + f.lignes.length);
      row.getCell(1).value = "TOTAL";
      row.font = { bold: true };
      f.colonnes.forEach((c, i) => {
        if (f.totaux!.includes(c.cle)) {
          const col = ws.getColumn(i + 1).letter;
          row.getCell(i + 1).value = { formula: `SUM(${col}5:${col}${4 + f.lignes.length})` };
        }
      });
    }
    ws.views = [{ state: "frozen", ySplit: 4 }];
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: f.colonnes.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
