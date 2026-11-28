// Génère dist/guide.html (menu Aide › Guide d'utilisation) à partir de docs/GUIDE_UTILISATEUR.md
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const ici = path.dirname(fileURLToPath(import.meta.url));
const md = fs.readFileSync(path.resolve(ici, "../../docs/GUIDE_UTILISATEUR.md"), "utf8");
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guide d'utilisation – NLA MANAGEMENT SYSTEM</title>
<style>
body{font-family:"Segoe UI",system-ui,sans-serif;max-width:900px;margin:0 auto;padding:24px;color:#1f2937;line-height:1.6;background:#fff}
header{display:flex;gap:14px;align-items:center;border-bottom:3px solid #0b5d3b;padding-bottom:12px;margin-bottom:8px}
header img{width:56px;height:56px} h1{color:#0b5d3b;margin:0;font-size:24px} h2{color:#0b5d3b;border-bottom:1px solid #e5e7eb;padding-bottom:4px;margin-top:28px}
table{border-collapse:collapse;width:100%;font-size:14px} th{background:#eef7f2;color:#08482e;text-align:left} th,td{border:1px solid #e5e7eb;padding:6px 8px}
code{background:#f3f4f6;padding:1px 5px;border-radius:4px} a.retour{display:inline-block;margin:12px 0;color:#0b5d3b;font-weight:600}
@media print{a.retour{display:none}}
</style></head><body>
<header><img src="/logo.png" alt=""><div><div style="font-weight:800;color:#0b5d3b">NOUVELLE LAVERIE AFRICAINE</div><div style="color:#a8861c;letter-spacing:.2em;font-size:12px;font-weight:700">MANAGEMENT SYSTEM</div></div></header>
<a class="retour" href="/">← Retour au logiciel</a>
${marked.parse(md)}
<a class="retour" href="/">← Retour au logiciel</a></body></html>`;
fs.writeFileSync(path.resolve(ici, "../dist/guide.html"), html);
console.log("guide.html généré");
