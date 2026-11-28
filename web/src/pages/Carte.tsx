import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useApi, usePeriode } from "../lib/hooks";
import { dateHeure, ilYa, lib, nomClient } from "../lib/format";
import { Badge, Card, FiltrePeriode, PageHeader, Select, Table } from "../components/ui";

const OUAGA: [number, number] = [12.3714, -1.5197];

export default function Carte() {
  const p = usePeriode(7);
  const { data } = useApi<any>(`/api/gps/carte?${p.qs}`, { refetchInterval: 60000 });
  const [tri, setTri] = useState("");
  const histo = useApi<any[]>(tri ? `/api/gps/historique/${tri}?${p.qs}` : null);
  const div = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const couche = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!div.current || map.current) return;
    map.current = L.map(div.current).setView(OUAGA, 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map.current);
    couche.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!couche.current || !data) return;
    couche.current.clearLayers();
    const pts: L.LatLngExpression[] = [];
    for (const i of data.interventions) {
      const enCours = !["CLOTUREE", "ANNULEE"].includes(i.statut);
      L.circleMarker([i.latitude, i.longitude], { radius: 7, color: enCours ? "#C9A227" : "#6B7280", fillOpacity: 0.7, weight: 2 })
        .bindPopup(`<b>${i.numero}</b><br>${nomClient(i.client)}<br>${i.quartier ?? ""}<br>${lib(i.statut)}<br>${dateHeure(i.dateDemande)}`).addTo(couche.current);
      pts.push([i.latitude, i.longitude]);
    }
    for (const t of data.tricycles) {
      if (!t.position) continue;
      const icone = L.divIcon({ className: "", html: `<div style="background:#0B5D3B;color:#fff;border:2px solid #C9A227;border-radius:8px;padding:2px 6px;font:bold 11px sans-serif;white-space:nowrap;box-shadow:0 2px 6px #0005">${t.code}</div>`, iconAnchor: [20, 10] });
      L.marker([t.position.latitude, t.position.longitude], { icon: icone })
        .bindPopup(`<b>${t.code} – ${t.nom}</b><br>${t.agent ? `${t.agent.prenom} ${t.agent.nom}<br>` : ""}Dernière localisation : ${dateHeure(t.position.horodatage)} (${ilYa(t.position.horodatage)})<br>Source : ${lib(t.position.source)}`).addTo(couche.current);
      pts.push([t.position.latitude, t.position.longitude]);
    }
    if (histo.data?.length) {
      const ligne = histo.data.map((h) => [h.latitude, h.longitude] as [number, number]);
      L.polyline(ligne, { color: "#0B5D3B", weight: 3, dashArray: "6 4" }).addTo(couche.current);
      pts.push(...ligne);
    }
    if (pts.length) map.current?.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 15 });
  }, [data, histo.data]);

  return (
    <div className="space-y-4">
      <PageHeader titre="Carte & localisation" sousTitre="Positions réelles uniquement : chaque position affiche sa date et sa source" />
      <div className="flex flex-wrap items-end gap-3">
        <FiltrePeriode debut={p.debut} fin={p.fin} onChange={p.set} />
        <div><span className="label">Historique des déplacements</span><Select className="w-56" vide="— Aucun —" value={tri} onChange={(e) => setTri(e.target.value)} options={(data?.tricycles ?? []).map((t: any) => ({ value: t.id, label: `${t.code} – ${t.nom}` }))} /></div>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" sansPadding>
          <div ref={div} className="h-[60vh] w-full rounded-xl" />
          <div className="flex flex-wrap gap-4 border-t px-4 py-2 text-xs text-gray-600">
            <span className="flex items-center gap-1"><span className="inline-block rounded border-2 border-or-500 bg-nla-700 px-1 font-bold text-white">TRI</span> Tricycle (dernière position connue)</span>
            <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full bg-or-500" /> Intervention en cours</span>
            <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full bg-gray-500" /> Intervention terminée</span>
            <span>Le fond de carte nécessite Internet ; les positions restent consultables dans les tableaux.</span>
          </div>
        </Card>
        <div className="space-y-4">
          <Card titre="Tricycles" sansPadding>
            <Table lignes={data?.tricycles} cle={(t: any) => t.id} colonnes={[
              { titre: "Tricycle", rendu: (t: any) => <div><b>{t.code}</b><div className="text-xs text-gray-500">{t.agent ? `${t.agent.prenom} ${t.agent.nom}` : "—"}</div></div> },
              { titre: "Dernière localisation", rendu: (t: any) => t.position ? <div className="text-xs"><b>{ilYa(t.position.horodatage)}</b><div className="text-gray-500">{dateHeure(t.position.horodatage)} • {lib(t.position.source)}</div></div> : <span className="text-xs text-gray-400">Jamais localisé</span> },
              { titre: "État", rendu: (t: any) => <Badge statut={t.etat} /> },
            ]} />
          </Card>
          <Card titre="Zones d'intervention (période)">
            {data?.zones.map((z: any) => <div key={z.quartier} className="flex justify-between border-b py-1 text-sm"><span>{z.quartier}</span><b>{z.nombre}</b></div>)}
            {!data?.zones.length && <p className="text-sm text-gray-400">Aucune intervention</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
