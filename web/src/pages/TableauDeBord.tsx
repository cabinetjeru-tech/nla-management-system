import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, BarChart, Bar, PieChart, Pie, Cell } from "recharts";
import { Banknote, Truck, Shirt, ShoppingCart, TrendingDown, TrendingUp, Users, UserCheck, Bike, Clock, CheckCircle2, PackageX, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { useApi, usePeriode } from "../lib/hooks";
import { fcfa, nombre } from "../lib/format";
import { Card, Chargement, Erreur, FiltrePeriode, PageHeader, StatCard, Vide } from "../components/ui";

const C = { mobile: "#0B5D3B", siege: "#C9A227", commerce: "#3B82F6", depenses: "#DC2626", enc: "#10B981" };
const court = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : Math.abs(n) >= 1e3 ? `${Math.round(n / 1e3)} k` : String(n));

export default function TableauDeBord() {
  const p = usePeriode(30);
  const { data, error, isLoading } = useApi<any>(`/api/dashboard?${p.qs}`);
  if (isLoading) return <Chargement />;
  if (error) return <Erreur erreur={error} />;
  const o = data.operationnel, f = data.finances, s = f?.periode;
  const serie = s?.serieJournaliere.map((j: any) => ({ ...j, jour: j.date.slice(8, 10) + "/" + j.date.slice(5, 7), ca: j.mobile + j.siege + j.commerce + j.autres }));
  const repartition = s ? [{ nom: "Laverie mobile", v: s.chiffreAffaires.mobile, c: C.mobile }, { nom: "Siège", v: s.chiffreAffaires.siege, c: C.siege }, { nom: "Commerce", v: s.chiffreAffaires.commerce, c: C.commerce }] : [];

  return (
    <div className="space-y-5">
      <PageHeader titre="Tableau de bord" sousTitre="Données réelles calculées à partir de la base" actions={<FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} />} />

      {f && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard titre="CA du jour" valeur={fcfa(f.caJour)} sous={`Encaissé : ${fcfa(f.encaissementsJour)}`} icone={<Banknote className="h-5 w-5" />} />
            <StatCard titre="CA du mois" valeur={fcfa(f.caMois)} sous={`Encaissé : ${fcfa(f.encaissementsMois)}`} icone={<TrendingUp className="h-5 w-5" />} accent="or" />
            <StatCard titre="Dépenses (période)" valeur={fcfa(s.depenses.total)} icone={<TrendingDown className="h-5 w-5" />} accent="rouge" />
            <StatCard titre="Résultat estimé (période)" valeur={fcfa(s.resultatEstime)} sous={`Trésorerie : ${fcfa(s.tresorerie)}`} icone={<Wallet className="h-5 w-5" />} accent={s.resultatEstime >= 0 ? "vert" : "rouge"} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard titre="Recettes laverie mobile" valeur={fcfa(s.chiffreAffaires.mobile)} sous={`Encaissé : ${fcfa(s.encaissements.parActivite.MOBILE)}`} icone={<Truck className="h-5 w-5" />} />
            <StatCard titre="Recettes laverie fixe & repassage" valeur={fcfa(s.chiffreAffaires.siege)} sous={`Encaissé : ${fcfa(s.encaissements.parActivite.SIEGE)}`} icone={<Shirt className="h-5 w-5" />} accent="or" />
            <StatCard titre="Recettes du commerce" valeur={fcfa(s.chiffreAffaires.commerce)} sous={`Encaissé : ${fcfa(s.encaissements.parActivite.COMMERCE)}`} icone={<ShoppingCart className="h-5 w-5" />} accent="bleu" />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard titre="Interventions réalisées" valeur={nombre(o.interventionsTerminees)} icone={<Truck className="h-5 w-5" />} />
        <StatCard titre="Interventions en cours" valeur={nombre(o.interventionsEnCours)} icone={<Clock className="h-5 w-5" />} accent="bleu" />
        <StatCard titre="Commandes en attente" valeur={nombre(o.commandesEnAttente)} icone={<Shirt className="h-5 w-5" />} accent="or" />
        <StatCard titre="Commandes prêtes" valeur={nombre(o.commandesPretes)} sous={`${o.commandesLivrees} livrées (période)`} icone={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard titre="Clients" valeur={nombre(o.nbClients)} icone={<Users className="h-5 w-5" />} accent="gris" />
        <StatCard titre="Agents actifs" valeur={nombre(o.agentsActifs)} icone={<UserCheck className="h-5 w-5" />} accent="gris" />
        <StatCard titre="Tricycles opérationnels" valeur={`${o.tricyclesOperationnels} / ${o.tricyclesTotal}`} icone={<Bike className="h-5 w-5" />} accent="gris" />
        <StatCard titre="Stocks à réapprovisionner" valeur={nombre(o.stocksAReapprovisionner.length)} icone={<PackageX className="h-5 w-5" />} accent={o.stocksAReapprovisionner.length ? "rouge" : "gris"} />
      </div>

      {f && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card titre="Évolution quotidienne du chiffre d'affaires" className="xl:col-span-2">
            <div className="h-72"><ResponsiveContainer>
              <LineChart data={serie}><CartesianGrid strokeDasharray="3 3" stroke="#eee" /><XAxis dataKey="jour" fontSize={11} /><YAxis tickFormatter={court} fontSize={11} width={45} />
                <Tooltip formatter={(v) => fcfa(Number(v))} /><Legend />
                <Line type="monotone" dataKey="ca" name="CA total" stroke={C.mobile} strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="encaissements" name="Encaissements" stroke={C.enc} strokeDasharray="5 3" dot={false} />
              </LineChart>
            </ResponsiveContainer></div>
          </Card>
          <Card titre="Comparaison des trois activités">
            {repartition.every((r) => !r.v) ? <Vide texte="Aucune recette sur la période" /> : (
              <div className="h-72"><ResponsiveContainer>
                <PieChart><Pie data={repartition} dataKey="v" nameKey="nom" innerRadius={55} outerRadius={95} paddingAngle={2}>{repartition.map((r) => <Cell key={r.nom} fill={r.c} />)}</Pie><Tooltip formatter={(v) => fcfa(Number(v))} /><Legend /></PieChart>
              </ResponsiveContainer></div>
            )}
          </Card>
          <Card titre="Recettes par activité et dépenses (par jour)" className="xl:col-span-2">
            <div className="h-72"><ResponsiveContainer>
              <BarChart data={serie}><CartesianGrid strokeDasharray="3 3" stroke="#eee" /><XAxis dataKey="jour" fontSize={11} /><YAxis tickFormatter={court} fontSize={11} width={45} /><Tooltip formatter={(v) => fcfa(Number(v))} /><Legend />
                <Bar dataKey="mobile" name="Mobile" stackId="a" fill={C.mobile} /><Bar dataKey="siege" name="Siège" stackId="a" fill={C.siege} /><Bar dataKey="commerce" name="Commerce" stackId="a" fill={C.commerce} />
                <Bar dataKey="depenses" name="Dépenses" fill={C.depenses} />
              </BarChart>
            </ResponsiveContainer></div>
          </Card>
          <Card titre="Rentabilité estimée par activité">
            {[["Laverie mobile", s.rentabilite.mobile], ["Siège", s.rentabilite.siege], ["Commerce", s.rentabilite.commerce]].map(([n, r]: any) => (
              <div key={n} className="mb-3 rounded-lg bg-gray-50 p-3">
                <div className="flex justify-between text-sm font-semibold"><span>{n}</span><span className={r.resultat >= 0 ? "text-nla-700" : "text-red-600"}>{fcfa(r.resultat)}</span></div>
                <div className="text-xs text-gray-500">CA {fcfa(r.ca)} − dépenses {fcfa(r.depenses)}{r.coutAchat ? ` − achats vendus ${fcfa(r.coutAchat)}` : ""}</div>
              </div>
            ))}
            <div className="text-xs text-gray-500">Charges communes non réparties : <b>{fcfa(s.rentabilite.chargesCommunes)}</b></div>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card titre="Performance des agents mobiles">
          {!o.performanceAgents.length ? <Vide texte="Aucune intervention réalisée" /> : (
            <div className="h-64"><ResponsiveContainer>
              <BarChart data={o.performanceAgents} layout="vertical" margin={{ left: 10 }}><XAxis type="number" fontSize={11} allowDecimals={false} /><YAxis type="category" dataKey="agent" width={100} fontSize={11} /><Tooltip formatter={(v, n) => (n === "Recettes" ? fcfa(Number(v)) : v)} />
                <Bar dataKey="interventions" name="Interventions" fill={C.mobile} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer></div>
          )}
        </Card>
        <Card titre="Interventions par zone">
          {!o.interventionsParZone.length ? <Vide texte="Aucune intervention" /> : (
            <div className="h-64"><ResponsiveContainer>
              <BarChart data={o.interventionsParZone} layout="vertical"><XAxis type="number" fontSize={11} allowDecimals={false} /><YAxis type="category" dataKey="zone" width={100} fontSize={11} /><Tooltip /><Bar dataKey="nombre" name="Interventions" fill={C.siege} radius={[0, 4, 4, 0]} /></BarChart>
            </ResponsiveContainer></div>
          )}
        </Card>
        <Card titre="Prestations les plus demandées">
          {!o.prestationsDemandees.length ? <Vide texte="Aucune prestation" /> : (
            <ul className="space-y-2">{o.prestationsDemandees.slice(0, 8).map((x: any) => {
              const max = o.prestationsDemandees[0].quantite;
              return <li key={x.prestation}><div className="flex justify-between text-sm"><span className="truncate">{x.prestation}</span><b>{nombre(x.quantite)}</b></div><div className="mt-1 h-1.5 rounded bg-gray-100"><div className="h-1.5 rounded bg-nla-600" style={{ width: `${(x.quantite / max) * 100}%` }} /></div></li>;
            })}</ul>
          )}
        </Card>
      </div>

      {o.stocksAReapprovisionner.length > 0 && (
        <Card titre="Stocks à réapprovisionner" actions={<Link className="text-sm font-semibold text-nla-700" to="/stocks?alerte=1">Voir les stocks →</Link>}>
          <div className="flex flex-wrap gap-2">{o.stocksAReapprovisionner.map((p: any) => <span key={p.id} className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">{p.nom} : {p.stockActuel} {p.unite}</span>)}</div>
        </Card>
      )}
    </div>
  );
}
