// Organização das câmeras (Passo 9): pontos (o lugar físico), regiões e etiquetas.
// Regras puras, usadas pelo servidor de demonstração e pelas telas. Região e etiqueta só agrupam:
// quem vê cada câmera continua decidido por empresa, unidade e grupos (Passo 1).
import type { Camera, CameraPoint, CameraSense, Company, PointAddress, Region } from '../api/types';

export const EMPTY_ADDRESS: PointAddress = { cep: '', street: '', number: '', district: '', city: '', uf: '' };

/** Compara textos sem acento, sem diferença de maiúscula e sem espaços sobrando. */
export const foldText = (v: string) => (v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const senseLabels: Record<CameraSense, string> = { in: 'entrando', out: 'saindo', both: 'entrando e saindo' };
export const senseOptions: Array<{ value: CameraSense; label: string }> = [
  { value: 'in', label: 'Entrando' }, { value: 'out', label: 'Saindo' }, { value: 'both', label: 'Os dois' }
];

/** "70°, entrando" (ou "" sem direção nem sentido). */
export function directionText(c: Pick<Camera, 'address' | 'sense'>) {
  const parts: string[] = [];
  if (c.address?.heading != null) parts.push(`${Math.round(c.address.heading)}° ${compass(c.address.heading)}`);
  if (c.sense) parts.push(senseLabels[c.sense]);
  return parts.join(', ');
}

/** Rumo em texto curto: N, NE, L, SE, S, SO, O, NO. */
export function compass(deg: number) {
  const names = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  return names[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export const normalizeHeading = (deg: number) => Math.round((((deg % 360) + 360) % 360));

/** Endereço em uma linha: "Rua das Acácias, 120 · Setor Bueno · Goiânia/GO". */
export function addressLine(a: Partial<PointAddress> | null | undefined) {
  if (!a) return '';
  const street = [a.street, a.number].filter(Boolean).join(', ');
  const city = [a.city, a.uf].filter(Boolean).join('/');
  return [street, a.district, city].filter(Boolean).join(' · ');
}

export const cepDigits = (cep: string) => (cep ?? '').replace(/\D/g, '').slice(0, 8);
export const formatCep = (cep: string) => { const d = cepDigits(cep); return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d; };
export const cepProblem = (cep: string) => (cepDigits(cep).length === 0 || cepDigits(cep).length === 8 ? null : 'O CEP tem 8 números.');

/** Etiqueta: minúscula, sem espaço sobrando, até 32 letras. */
export const normalizeTag = (t: string) => (t ?? '').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 32);
export const suggestedTags = ['acesso de veículos', 'acesso de pedestres', '24 h', 'área externa', 'área interna', 'garagem', 'perímetro'];

/** Todas as etiquetas em uso (câmeras e pontos), em ordem alfabética. */
export function tagsInUse(cameras: Array<Pick<Camera, 'tags'>>, points: Array<Pick<CameraPoint, 'tags'>> = []) {
  const all = new Set<string>();
  for (const c of cameras) for (const t of c.tags ?? []) all.add(t);
  for (const p of points) for (const t of p.tags ?? []) all.add(t);
  return [...all].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** Problema do cadastro do ponto ([idDoCampo, mensagem]) ou null. Ids: pt-name, pt-cep, pt-position. */
export function pointProblem(d: { name: string; address: PointAddress; lat: number | null; lng: number | null }, others: Array<Pick<CameraPoint, 'id' | 'name' | 'unitId'>> = [], selfId?: string, unitId?: string | null): [string, string] | null {
  const name = d.name.trim();
  if (name.length < 3) return ['pt-name', 'Dê um nome ao ponto (ex.: Portão principal).'];
  if (others.some(o => o.id !== selfId && (o.unitId ?? null) === (unitId ?? null) && foldText(o.name) === foldText(name))) return ['pt-name', 'Já existe um ponto com esse nome nesta unidade.'];
  const cep = cepProblem(d.address.cep);
  if (cep) return ['pt-cep', cep];
  if ((d.lat == null) !== (d.lng == null)) return ['pt-position', 'Informe latitude e longitude juntas.'];
  if (d.lat != null && (d.lat < -90 || d.lat > 90 || d.lng! < -180 || d.lng! > 180)) return ['pt-position', 'Posição fora do mapa.'];
  return null;
}

/** Câmeras do ponto, na ordem do nome. */
export const camerasOfPoint = <C extends Pick<Camera, 'pointId' | 'name'>>(cameras: C[], pointId: string) =>
  cameras.filter(c => c.pointId === pointId).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

/** "Câmeras sem ponto": sem ponto ou com ponto sem endereço nem posição. */
export function camerasWithoutPoint<C extends Pick<Camera, 'pointId' | 'status'>>(cameras: C[], points: CameraPoint[]) {
  const byId = new Map(points.map(p => [p.id, p]));
  return cameras.filter(c => c.status !== 'draft').filter(c => {
    const p = c.pointId ? byId.get(c.pointId) : null;
    return !p || (p.lat == null && !p.address.street && !p.address.city);
  });
}

/** Posição efetiva da câmera: a do ponto, ou a própria quando há ajuste fino (ou não há ponto). */
export function cameraPosition(c: Pick<Camera, 'lat' | 'lng' | 'pointId' | 'fineTune'>, points: CameraPoint[]): { lat: number; lng: number } | null {
  const p = c.pointId ? points.find(x => x.id === c.pointId) : null;
  if (p && !c.fineTune && p.lat != null && p.lng != null) return { lat: p.lat, lng: p.lng };
  return Number.isFinite(c.lat) && Number.isFinite(c.lng) ? { lat: c.lat, lng: c.lng } : null;
}

/** A região de um ponto (pela lista de pontos da região ou pelo regionId). */
export const regionOfPoint = (p: Pick<CameraPoint, 'id' | 'regionId'>, regions: Region[]) =>
  regions.find(r => r.id === p.regionId) ?? regions.find(r => r.pointIds.includes(p.id)) ?? null;

/** Regiões que tocam uma empresa (pela empresa ou por algum ponto dela). */
export const regionsOfCompany = (companyId: string, regions: Region[], points: CameraPoint[]) =>
  regions.filter(r => r.companyIds.includes(companyId) || points.some(p => p.companyId === companyId && (p.regionId === r.id || r.pointIds.includes(p.id))));

/** Câmeras de uma região: das empresas da região e dos pontos da região. */
export function camerasOfRegion<C extends Pick<Camera, 'id' | 'companyId' | 'pointId'>>(region: Region, cameras: C[], points: CameraPoint[]) {
  const pointIds = new Set([...region.pointIds, ...points.filter(p => p.regionId === region.id).map(p => p.id)]);
  return cameras.filter(c => (c.companyId && region.companyIds.includes(c.companyId)) || (c.pointId && pointIds.has(c.pointId)));
}

/** Câmeras com a etiqueta (na câmera ou no ponto dela). */
export function camerasWithTag<C extends Pick<Camera, 'tags' | 'pointId'>>(tag: string, cameras: C[], points: CameraPoint[]) {
  const pts = new Set(points.filter(p => p.tags.includes(tag)).map(p => p.id));
  return cameras.filter(c => (c.tags ?? []).includes(tag) || (c.pointId && pts.has(c.pointId)));
}

/** Texto do registro de atividades: "Portaria · Saída movida de Rampa da garagem para Portão principal". */
export function moveText(cameraName: string, from: string | null, to: string | null) {
  if (!from && to) return `${cameraName} colocada no ponto ${to}`;
  if (from && !to) return `${cameraName} tirada do ponto ${from}`;
  return `${cameraName} movida de ${from} para ${to}`;
}

/* ---------- Passagem dos dados de hoje (textos livres → pontos e regiões) ---------- */

export interface MigrationResult {
  points: CameraPoint[];
  regions: Region[];
  /** Para cada câmera: o ponto e se ficou com ajuste fino (posição diferente da do ponto). */
  cameras: Record<string, { pointId: string | null; fineTune: boolean }>;
}

/**
 * Regra do PDF (3.6): em cada unidade, textos iguais de "Ponto de câmeras" (sem acento e sem maiúscula) viram um
 * ponto; os textos de "Região ou município" viram regiões; endereço e posição do ponto vêm da primeira câmera e as
 * diferenças ficam como ajuste fino na câmera. Câmera sem texto de ponto fica em "Câmeras sem ponto".
 */
export function migrateFreeText(cameras: Camera[], companies: Array<Pick<Company, 'id' | 'resellerId'>>, opts: { now: string; byName: string; newId: (prefix: string) => string }): MigrationResult {
  const points: CameraPoint[] = [];
  const regions: Region[] = [];
  const out: MigrationResult['cameras'] = {};
  const pointKey = new Map<string, CameraPoint>();
  const regionKey = new Map<string, Region>();
  const sorted = [...cameras].sort((a, b) => a.id.localeCompare(b.id));
  for (const c of sorted) {
    if (!c.companyId) { out[c.id] = { pointId: null, fineTune: false }; continue; }
    const pointText = (c.point ?? '').trim();
    let region: Region | null = null;
    const regionText = (c.region ?? '').trim();
    if (regionText) {
      const reseller = companies.find(x => x.id === c.companyId)?.resellerId ?? null;
      const rk = `${reseller ?? '-'}|${foldText(regionText)}`;
      region = regionKey.get(rk) ?? null;
      if (!region) {
        region = { id: opts.newId('rg'), resellerId: reseller, name: regionText, companyIds: [], pointIds: [], createdAt: opts.now };
        regionKey.set(rk, region);
        regions.push(region);
      }
      if (!region.companyIds.includes(c.companyId)) region.companyIds.push(c.companyId);
    }
    if (!pointText) { out[c.id] = { pointId: null, fineTune: false }; continue; }
    const key = `${c.companyId}|${c.unitId ?? '-'}|${foldText(pointText)}`;
    let p = pointKey.get(key);
    if (!p) {
      p = {
        id: opts.newId('pt'), companyId: c.companyId, unitId: c.unitId ?? null, name: pointText,
        address: { cep: c.address?.cep ?? '', street: c.address?.street ?? '', number: c.address?.number ?? '', district: c.address?.district ?? '', city: c.address?.city ?? '', uf: '' },
        lat: Number.isFinite(c.lat) ? c.lat : null, lng: Number.isFinite(c.lng) ? c.lng : null,
        photoUrl: null, note: '', regionId: region?.id ?? null, tags: [], createdAt: opts.now, createdByName: opts.byName
      };
      pointKey.set(key, p);
      points.push(p);
    }
    const fine = p.lat != null && (Math.abs(p.lat - c.lat) > 1e-6 || Math.abs((p.lng ?? 0) - c.lng) > 1e-6);
    out[c.id] = { pointId: p.id, fineTune: fine };
  }
  for (const r of regions) r.pointIds = points.filter(p => p.regionId === r.id).map(p => p.id);
  return { points, regions, cameras: out };
}

/* ---------- Seletor "Onde" ---------- */

/** O que o seletor "Onde" devolve: as câmeras escolhidas (vazio = todas as permitidas) e um resumo. */
export interface WhereValue { cameraIds: string[] }

export interface WhereNodeCamera { id: string; name: string; status: Camera['status'] }
export interface WhereNodePoint { id: string | null; name: string; cameras: WhereNodeCamera[] }
export interface WhereNodeUnit { id: string | null; name: string; points: WhereNodePoint[] }
export interface WhereNodeCompany { id: string; name: string; units: WhereNodeUnit[] }

/** Árvore Empresa › Unidade › Ponto › Câmera das câmeras dadas (já filtradas pelo que a pessoa vê e pelo tipo). */
export function whereTree(cameras: Camera[], points: CameraPoint[], companies: Array<Pick<Company, 'id' | 'name' | 'units'>>): WhereNodeCompany[] {
  const byPoint = new Map(points.map(p => [p.id, p]));
  const out: WhereNodeCompany[] = [];
  for (const co of companies) {
    const cams = cameras.filter(c => c.companyId === co.id);
    if (!cams.length) continue;
    const unitIds = [...new Set(cams.map(c => c.unitId ?? null))];
    const units: WhereNodeUnit[] = unitIds.map(uid => {
      const ucams = cams.filter(c => (c.unitId ?? null) === uid);
      // Quem não vê a organização (sem organizacao.ver) recebe a lista de pontos vazia: o nome vem do texto da câmera.
      const pids = [...new Set(ucams.map(c => c.pointId ?? null))];
      const pts: WhereNodePoint[] = pids.map(pid => {
        const pc = ucams.filter(c => (c.pointId ?? null) === pid);
        return {
          id: pid, name: pid ? byPoint.get(pid)?.name ?? (pc[0]?.point || 'Ponto') : 'Sem ponto',
          cameras: pc.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(c => ({ id: c.id, name: c.name, status: c.status }))
        };
      }).sort((a, b) => (a.id === null ? 1 : b.id === null ? -1 : a.name.localeCompare(b.name, 'pt-BR')));
      return { id: uid, name: (co.units ?? []).find(u => u.id === uid)?.name ?? (uid ? uid : 'Sem unidade'), points: pts };
    }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    out.push({ id: co.id, name: co.name, units });
  }
  return out;
}

/** Resumo do botão: "Residencial Aurora · Portão principal · 2 câmeras" ou "Todas as câmeras (12)". */
export function whereSummary(selected: string[], cameras: Camera[], points: CameraPoint[], companies: Array<Pick<Company, 'id' | 'name' | 'units'>>, allLabel = 'Todas as câmeras') {
  if (!selected.length || selected.length === cameras.length) return `${allLabel} (${cameras.length})`;
  const chosen = cameras.filter(c => selected.includes(c.id));
  if (chosen.length === 1) return chosen[0].name;
  const cos = [...new Set(chosen.map(c => c.companyId))];
  const pts = [...new Set(chosen.map(c => c.pointId ?? null))];
  const units = [...new Set(chosen.map(c => c.unitId ?? null))];
  const parts: string[] = [];
  if (cos.length === 1) parts.push(companies.find(x => x.id === cos[0])?.name ?? '');
  if (pts.length === 1 && pts[0]) parts.push(points.find(p => p.id === pts[0])?.name ?? chosen[0].point ?? '');
  else if (units.length === 1 && units[0]) parts.push(companies.flatMap(x => x.units ?? []).find(u => u.id === units[0])?.name ?? '');
  parts.push(`${chosen.length} câmeras`);
  return parts.filter(Boolean).join(' · ');
}

/** Câmeras que leem placa (o seletor dos relatórios de placa só lista estas). */
export const readsPlates = (c: Pick<Camera, 'algorithms' | 'status'>) => c.status !== 'draft' && (c.algorithms ?? []).some(a => a.key === 'plates' && a.enabled);
