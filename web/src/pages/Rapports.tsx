import { FileSpreadsheet, FileText } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { useApi, usePeriode } from "../lib/hooks";
import { fcfa, lib } from "../lib/format";
import { Button, Card, Chargement, Erreur, FiltrePeriode, Ligne, PageHeader, StatCard } from "../components/ui";
import { useDocuments } from "../components/Document";

export default function Rapports() {
  const p = usePeriode(30);
  const { data: s, error, isLoading } = useApi<any>(`/api/rapports/financier?${p.qs}`);
  const { ouvrirPDF, exporter } = useDocuments();
  if (error) return <Erreur erreur={error} />;
  return (
    <div className="space-y-4">
      <PageHeader titre="Rapports financiers" sousTitre="Chiffre d'affaires, encaissements, trésorerie et résultat estimé, par activité" actions={<>
        <Button icone={<FileText className="h-4 w-4" />} onClick={() => ouvrirPDF(`/api/documents/rapport-financier?${p.qs}`, "Rapport financier")}>PDF</Button>
        <Button variante="secondaire" icone={<FileSpreadsheet className="h-4 w-4" />} onClick={() => exporter(`/api/exports/rapport-financier?${p.qs}`)}>Excel</Button>
      </>} />
      <FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} />
      {isLoading || !s ? <Chargement /> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard titre="Chiffre d'affaires" valeur={fcfa(s.chiffreAffaires.total)} sous="Prestations réalisées et ventes, payées ou non" />
          <StatCard titre="Encaissements" valeur={fcfa(s.encaissements.total)} sous="Sommes réellement reçues" accent="bleu" />
          <StatCard titre="Dépenses" valeur={fcfa(s.depenses.total)} accent="rouge" />
          <StatCard titre="Trésorerie" valeur={fcfa(s.tresorerie)} sous="Encaissements − dépenses" accent="or" />
          <StatCard titre="Résultat estimé" valeur={fcfa(s.resultatEstime)} sous="CA − coût d'achat − dépenses" accent={s.resultatEstime >= 0 ? "vert" : "rouge"} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card titre="Rentabilité par activité" className="lg:col-span-2">
            <div className="h-72"><ResponsiveContainer>
              <BarChart data={[{ n: "Laverie mobile", ...s.rentabilite.mobile, coutAchat: 0 }, { n: "Siège", ...s.rentabilite.siege, coutAchat: 0 }, { n: "Commerce", ...s.rentabilite.commerce }]}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee" /><XAxis dataKey="n" fontSize={12} /><YAxis fontSize={11} width={60} /><Tooltip formatter={(v) => fcfa(Number(v))} /><Legend />
                <Bar dataKey="ca" name="CA" fill="#0B5D3B" /><Bar dataKey="coutAchat" name="Coût d'achat" fill="#9CA3AF" /><Bar dataKey="depenses" name="Dépenses" fill="#DC2626" /><Bar dataKey="resultat" name="Résultat" fill="#C9A227" />
              </BarChart>
            </ResponsiveContainer></div>
            <p className="text-xs text-gray-500">Charges communes non réparties (activité « Général ») : <b>{fcfa(s.rentabilite.chargesCommunes)}</b>. Elles sont déduites du résultat global.</p>
          </Card>
          <Card titre="Chiffre d'affaires par catégorie">
            {Object.entries(s.chiffreAffaires.parCategorie).map(([k, v]) => <Ligne key={k} label={lib(k)} valeur={fcfa(v as number)} />)}
            <div className="mt-3 text-xs text-gray-500">{s.nombres.interventions} interventions • {s.nombres.commandes} commandes • {s.nombres.ventes} ventes</div>
          </Card>
          <Card titre="Encaissements par mode">{Object.entries(s.encaissements.parMode).map(([k, v]) => <Ligne key={k} label={lib(k)} valeur={fcfa(v as number)} />)}{!Object.keys(s.encaissements.parMode).length && <p className="text-sm text-gray-400">Aucun</p>}</Card>
          <Card titre="Encaissements par activité">{Object.entries(s.encaissements.parActivite).map(([k, v]) => <Ligne key={k} label={lib(k)} valeur={fcfa(v as number)} />)}</Card>
          <Card titre="Dépenses par catégorie">{Object.entries(s.depenses.parCategorie).map(([k, v]) => <Ligne key={k} label={lib(k)} valeur={fcfa(v as number)} />)}{!Object.keys(s.depenses.parCategorie).length && <p className="text-sm text-gray-400">Aucune</p>}</Card>
        </div>
        <Card titre="Définitions">
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-600">
            <li><b>Chiffre d'affaires</b> : interventions mobiles réalisées (date de réalisation), commandes du siège non annulées (date de dépôt), ventes validées et recettes diverses – qu'elles soient payées ou non.</li>
            <li><b>Encaissements</b> : paiements effectivement reçus (non annulés), tous modes confondus.</li>
            <li><b>Trésorerie</b> : encaissements − dépenses de la période.</li>
            <li><b>Résultat estimé</b> : CA − coût d'achat des marchandises vendues − dépenses (hors « achat de marchandises », déjà compté via le coût d'achat). Indicateur de gestion à faire valider par un comptable ; il ne constitue pas un état financier SYSCOHADA.</li>
          </ul>
        </Card>
      </>}
    </div>
  );
}
