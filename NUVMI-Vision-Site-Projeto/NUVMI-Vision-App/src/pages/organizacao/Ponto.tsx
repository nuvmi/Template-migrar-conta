// /organizacao/pontos/:id e /organizacao/pontos/novo — cadastro do ponto (o lugar físico que junta as câmeras).
// Novo ponto aceita ?empresa=emp-xx&unidade=un-xx&camera=cam-xx para já vir preenchido; depois de salvar, a câmera
// vai para o ponto e a tela volta para ?voltar=… (ex.: o wizard da câmera) ou para a Organização.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api';
import { useCollection, useOrganizationActions } from '../../api/hooks';
import type { Camera, CameraPoint, Company, GeoAddress, PointAddress, PointInput, Region } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { PinPicker } from '../../components/map';
import { camerasToGeo } from '../../components/map/geo';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, SelectField, TextAreaField, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx } from '../../lib/core';
import {
  EMPTY_ADDRESS, addressLine, camerasOfPoint, cepDigits, compass, formatCep, normalizeTag, pointProblem, senseLabels, suggestedTags, tagsInUse
} from '../../lib/organization';

const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Não deu certo. Tente de novo.');
/** Endereço de volta: só caminhos internos. */
const safeBack = (v: string) => (v.startsWith('/') && !v.startsWith('//') ? v : '');
const parseCoord = (v: string) => { const t = v.trim().replace(',', '.'); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
const coordText = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '' : String(Math.round(n * 1e6) / 1e6));
const UFS = ['', 'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const SCENES = [0, 1, 2, 3];

export function PointPage() {
  const { id = '' } = useParams();
  const isNew = id === 'novo';
  const { can } = useMyPermissions();
  const pointsQ = useCollection('points');
  const regionsQ = useCollection('regions');
  const companiesQ = useCollection('companies');
  const camsQ = useVisibleCameras();
  const back = safeBack(useQueryParam('voltar'));
  const title = isNew ? 'Novo ponto' : 'Ponto de câmeras';
  if (!can('org.view')) {
    return <div className="og-page"><PageHeader title={title} /><EmptyState title="Sem acesso à organização" description="Seu perfil não inclui ver os pontos das câmeras. Se precisar, peça ao administrador." /></div>;
  }
  if (isNew && !can('org.edit')) {
    return <div className="og-page"><PageHeader title={title} /><EmptyState title="Sem permissão para criar ponto" description="Quem cria e muda pontos é o administrador ou o técnico." action={<Button to="/organizacao">Voltar à organização</Button>} /></div>;
  }
  if (pointsQ.isLoading || companiesQ.isLoading || camsQ.isLoading) return <Loading />;
  const point = isNew ? null : pointsQ.data.find(p => p.id === id) ?? null;
  if (!isNew && !point) {
    return <div className="og-page"><PageHeader title={title} /><EmptyState title="Ponto não encontrado" description="Ele pode ter sido apagado, ou você não tem acesso às câmeras dele." action={<Button to="/organizacao">Voltar à organização</Button>} /></div>;
  }
  return <PointForm key={id} point={point} points={pointsQ.data} regions={regionsQ.data} companies={companiesQ.data} cameras={camsQ.data}
    canEdit={can('org.edit')} back={back} />;
}

interface Draft {
  name: string; companyId: string; unitId: string; address: PointAddress; lat: string; lng: string;
  photoUrl: string | null; note: string; regionId: string; tags: string[];
}

function PointForm({ point, points, regions, companies, cameras, canEdit, back }: {
  point: CameraPoint | null; points: CameraPoint[]; regions: Region[]; companies: Company[]; cameras: Camera[]; canEdit: boolean; back: string;
}) {
  const navigate = useNavigate();
  const org = useOrganizationActions();
  const { toast, confirm } = useFeedback();
  const qCompany = useQueryParam('empresa'), qUnit = useQueryParam('unidade'), qCamera = useQueryParam('camera');
  const camera = qCamera ? cameras.find(c => c.id === qCamera) ?? null : null;
  const myCompanies = useMemo(() => companies.filter(co => cameras.some(c => c.companyId === co.id) || points.some(p => p.companyId === co.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [companies, cameras, points]);

  const [d, setD] = useState<Draft>(() => {
    if (point) {
      return { name: point.name, companyId: point.companyId, unitId: point.unitId ?? '', address: { ...EMPTY_ADDRESS, ...point.address }, lat: coordText(point.lat), lng: coordText(point.lng),
        photoUrl: point.photoUrl, note: point.note, regionId: point.regionId ?? '', tags: [...point.tags] };
    }
    const companyId = (myCompanies.some(c => c.id === qCompany) ? qCompany : '') || camera?.companyId || (myCompanies.length === 1 ? myCompanies[0].id : '');
    const co = companies.find(c => c.id === companyId);
    const unitId = (co?.units.some(u => u.id === qUnit) ? qUnit : '') || (camera && co?.units.some(u => u.id === camera.unitId) ? camera.unitId ?? '' : '');
    const a = camera?.address;
    const hasPos = camera && Number.isFinite(camera.lat) && Number.isFinite(camera.lng) && !(camera.lat === 0 && camera.lng === 0);
    return {
      name: '', companyId, unitId, lat: hasPos ? coordText(camera!.lat) : '', lng: hasPos ? coordText(camera!.lng) : '',
      address: a ? { cep: a.cep ?? '', street: a.street ?? '', number: a.number ?? '', district: a.district ?? '', city: a.city ?? '', uf: /goi[aâ]nia/i.test(a.city ?? '') ? 'GO' : '' } : { ...EMPTY_ADDRESS },
      photoUrl: null, note: '', regionId: '', tags: []
    };
  });
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [cepNote, setCepNote] = useState<{ tone: 'info' | 'ok'; text: string } | null>(null);
  const [approx, setApprox] = useState(false);
  const [tagText, setTagText] = useState('');
  const [busy, setBusy] = useState(false);
  const lastCep = useRef(cepDigits(d.address.cep));
  const readOnly = !canEdit;

  const company = companies.find(c => c.id === d.companyId);
  const pointCams = point ? camerasOfPoint(cameras, point.id) : [];
  const others = useMemo(() => camerasToGeo(pointCams, points, companies), [pointCams, points, companies]);
  const companyRegions = regions.filter(r => !company || r.resellerId === company.resellerId || r.companyIds.includes(company.id) || r.id === point?.regionId);
  const allTags = [...new Set([...suggestedTags, ...tagsInUse(cameras, points), ...d.tags])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const lat = parseCoord(d.lat), lng = parseCoord(d.lng);
  const position = lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  const backTo = back || (point ? `/organizacao?ponto=${encodeURIComponent(point.id)}` : '/organizacao');

  const fieldOf: Partial<Record<string, string>> = { name: 'pt-name', companyId: 'pt-company', lat: 'pt-position', lng: 'pt-position', cep: 'pt-cep' };
  /** Mexeu no campo com erro: o aviso some. */
  const clearFor = (k: string) => setError(e => (e && e.field === fieldOf[k] ? null : e));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { clearFor(k); setD(x => ({ ...x, [k]: v })); };
  const setAddr = (k: keyof PointAddress, v: string) => { clearFor(k); setD(x => ({ ...x, address: { ...x.address, [k]: v } })); };

  // CEP com 8 números: busca rua, bairro, cidade e UF. Não achou: a pessoa preenche à mão.
  useEffect(() => {
    const digits = cepDigits(d.address.cep);
    if (readOnly || digits.length !== 8 || digits === lastCep.current) { if (digits.length !== 8) lastCep.current = digits; return; }
    lastCep.current = digits;
    let alive = true;
    org.lookupCep(digits).then(found => {
      if (!alive) return;
      if (!found) { setCepNote({ tone: 'info', text: 'CEP não encontrado; preencha à mão.' }); return; }
      setD(x => ({
        ...x,
        address: { ...x.address, street: found.address.street || x.address.street, district: found.address.district || x.address.district, city: found.address.city || x.address.city, uf: found.address.uf || x.address.uf },
        lat: x.lat || coordText(found.lat), lng: x.lng || coordText(found.lng)
      }));
      setCepNote({ tone: 'ok', text: 'Endereço preenchido pelo CEP. Confira o número.' });
    }).catch(() => { if (alive) setCepNote({ tone: 'info', text: 'CEP não encontrado; preencha à mão.' }); });
    return () => { alive = false; };
  }, [d.address.cep, org, readOnly]);

  const onAddressFound = (g: GeoAddress) => {
    setD(x => {
      const a = { ...x.address };
      (Object.keys(a) as Array<keyof PointAddress>).forEach(k => { if (!a[k] && g.address[k]) a[k] = g.address[k]; });
      return { ...x, address: a };
    });
    setApprox(!!g.approximate);
  };

  const addTag = () => { const t = normalizeTag(tagText); if (t && !d.tags.includes(t)) set('tags', [...d.tags, t]); setTagText(''); };

  const save = async () => {
    if (readOnly || busy) return;
    if (Number.isNaN(lat) || Number.isNaN(lng)) { setError({ field: 'pt-position', text: 'Use números na latitude e na longitude (ex.: -16.70712).' }); document.getElementById('pt-position')?.focus(); return; }
    const input: PointInput = {
      companyId: d.companyId, unitId: d.unitId || null, name: d.name.trim(), address: { ...d.address, cep: formatCep(d.address.cep) },
      lat: lat ?? null, lng: lng ?? null, photoUrl: d.photoUrl, note: d.note.trim(), regionId: d.regionId || null, tags: d.tags
    };
    const problem = pointProblem({ name: input.name, address: input.address, lat: input.lat, lng: input.lng }, points.filter(p => p.companyId === d.companyId), point?.id, input.unitId);
    if (problem) { setError({ field: problem[0], text: problem[1] }); document.getElementById(problem[0])?.focus(); return; }
    if (!d.companyId) { setError({ field: 'pt-company', text: 'Escolha a empresa do ponto.' }); document.getElementById('pt-company')?.focus(); return; }
    setError(null); setBusy(true);
    try {
      const saved = await org.savePoint(input, point?.id);
      let moved = '';
      if (camera && camera.pointId !== saved.id && camera.companyId === saved.companyId) {
        try { await org.moveCameras([camera.id], saved.id); moved = ` ${camera.name} foi para o ponto.`; }
        catch (e) { toast(`Ponto salvo, mas não deu para mover ${camera.name}: ${errorText(e)}`, 'warning'); }
      }
      toast(`${point ? 'Ponto salvo.' : `Ponto ${saved.name} criado.`}${moved}`, 'success');
      navigate(back || `/organizacao?ponto=${encodeURIComponent(saved.id)}`);
    } catch (e) {
      const msg = errorText(e);
      const field = /nome/i.test(msg) ? 'pt-name' : /cep/i.test(msg) ? 'pt-cep' : /posi|latitude|mapa/i.test(msg) ? 'pt-position' : '';
      setError({ field, text: msg });
      if (field) document.getElementById(field)?.focus();
    } finally { setBusy(false); }
  };

  const remove = () => {
    if (!point) return;
    confirm({
      title: 'Apagar ponto', danger: true, label: 'Apagar ponto',
      body: `O ponto "${point.name}" deixa de existir. Isso fica no Registro de atividades.`,
      onConfirm: async () => {
        try { await org.removePoint(point.id); toast('Ponto apagado.', 'success'); navigate(back || '/organizacao'); }
        catch (e) { toast(errorText(e), 'danger'); }
      }
    });
  };

  const invalid = (field: string) => error?.field === field;
  const errorFor = (field: string) => (invalid(field) ? <p className="og-field-error" id={`${field}-error`} role="alert"><Icon name="alert" size={13} />{error!.text}</p> : null);
  const described = (field: string) => (invalid(field) ? { 'aria-invalid': true, 'aria-describedby': `${field}-error` } : {});

  return (
    <div className="og-page og-point-page">
      <Link className="back-link" to={backTo}><Icon name="chevronLeft" size={16} />{back ? 'Voltar' : 'Voltar à organização'}</Link>
      <PageHeader title={point ? point.name : 'Novo ponto'}
        description={point ? `Ponto · ${[company?.name, company?.units.find(u => u.id === point.unitId)?.name].filter(Boolean).join(' · ')}` : 'O lugar físico (portão, poste, cruzamento) que junta as câmeras. As câmeras herdam o endereço e a posição.'}
        actions={readOnly ? <Badge tone="neutral">Somente leitura</Badge> : undefined} />
      {camera && !point && (
        <div className="callout callout-info og-callout"><Icon name="info" size={16} /><p>Depois de salvar, <strong>{camera.name}</strong> vai para este ponto.</p></div>
      )}
      {error && !error.field && <p className="error-message" role="alert">{error.text}</p>}

      <form className="og-form" onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
        <fieldset className="og-form-main" disabled={readOnly}>
          <Card title="Identificação">
            <div className="form-grid">
              <div className="full-width">
                <TextField label="Nome do ponto" id="pt-name" required value={d.name} maxLength={60} placeholder="ex.: Portão principal" onChange={e => set('name', e.target.value)} {...described('pt-name')} />
                {errorFor('pt-name')}
              </div>
              {(myCompanies.length > 1 && !point) ? (
                <div>
                  <SelectField label="Empresa" id="pt-company" required value={d.companyId} onChange={e => { clearFor('companyId'); setD(x => ({ ...x, companyId: e.target.value, unitId: '', regionId: '' })); }}
                    options={[{ value: '', label: 'Escolha a empresa' }, ...myCompanies.map(c => ({ value: c.id, label: c.name }))]} {...described('pt-company')} />
                  {errorFor('pt-company')}
                </div>
              ) : (
                <div className="field"><span className="field-label">Empresa</span><p className="og-static-field">{company?.name ?? '—'}</p></div>
              )}
              <SelectField label="Unidade" id="pt-unit" value={d.unitId} onChange={e => set('unitId', e.target.value)}
                options={[{ value: '', label: 'Sem unidade' }, ...(company?.units ?? []).map(u => ({ value: u.id, label: u.name }))]} help="A unidade continua igual; o ponto fica dentro dela." />
            </div>
          </Card>

          <Card title="Endereço e posição">
            <div className="form-grid og-address-grid">
              <div>
                <TextField label="CEP" id="pt-cep" inputMode="numeric" autoComplete="postal-code" value={d.address.cep} placeholder="00000-000" maxLength={9}
                  onChange={e => { setCepNote(null); setAddr('cep', formatCep(e.target.value)); }} {...described('pt-cep')}
                  help={readOnly ? undefined : api.mode === 'mock' ? 'Na demonstração, use 74000-101, 74000-202 ou 74900-303.' : 'Com 8 números, a rua, o bairro e a cidade vêm sozinhos.'} />
                {errorFor('pt-cep')}
                {cepNote && <p className={cx('og-cep-note', cepNote.tone === 'ok' && 'ok')} role="status"><Icon name={cepNote.tone === 'ok' ? 'checkCircle' : 'info'} size={13} />{cepNote.text}</p>}
              </div>
              <TextField label="Número" id="pt-number" value={d.address.number} maxLength={12} onChange={e => setAddr('number', e.target.value)} />
              <TextField label="Rua" id="pt-street" full value={d.address.street} maxLength={120} onChange={e => setAddr('street', e.target.value)} />
              <TextField label="Bairro" id="pt-district" value={d.address.district} maxLength={80} onChange={e => setAddr('district', e.target.value)} />
              <div className="og-city-uf">
                <TextField label="Cidade" id="pt-city" value={d.address.city} maxLength={80} onChange={e => setAddr('city', e.target.value)} />
                <SelectField label="UF" id="pt-uf" value={d.address.uf} onChange={e => setAddr('uf', e.target.value)} options={UFS.map(u => ({ value: u, label: u || '—' }))} />
              </div>
            </div>

            <div className="og-position">
              <div className="og-position-head">
                <span className="field-label">Posição no mapa</span>
                {approx && <Badge tone="warning">Endereço aproximado</Badge>}
              </div>
              <div className="og-map"><PinPicker value={position} heading={null} height={280} disabled={readOnly} others={others} label={`Posição do ponto ${d.name || 'novo'}`}
                onChange={v => { setD(x => ({ ...x, lat: coordText(v.lat), lng: coordText(v.lng) })); if (invalid('pt-position')) setError(null); }}
                onAddressFound={onAddressFound} /></div>
              {!readOnly && <p className="og-note">Arraste o pino até o lugar. Se preferir, digite a latitude e a longitude.{approx ? ' O endereço achado pela posição é aproximado: confira.' : ''}</p>}
              <div className="form-grid">
                <TextField label="Latitude" id="pt-position" inputMode="decimal" value={d.lat} placeholder="-16.70712" onChange={e => set('lat', e.target.value)} {...described('pt-position')} />
                <TextField label="Longitude" id="pt-lng" inputMode="decimal" value={d.lng} placeholder="-49.26688" onChange={e => set('lng', e.target.value)} />
              </div>
              {errorFor('pt-position')}
            </div>
          </Card>

          <Card title="Foto e observação">
            <div className="field">
              <span className="field-label" id="pt-photo-label">Foto do local <span className="muted">(opcional)</span></span>
              <div className="og-photos" role="radiogroup" aria-labelledby="pt-photo-label">
                <label className={cx('og-photo-opt', !d.photoUrl && 'on')}>
                  <input type="radio" name="pt-photo" checked={!d.photoUrl} onChange={() => set('photoUrl', null)} />
                  <span className="og-photo-none"><Icon name="x" size={18} /></span><small>Sem foto</small>
                </label>
                {SCENES.map(n => (
                  <label key={n} className={cx('og-photo-opt', d.photoUrl === `scene:${n}` && 'on')}>
                    <input type="radio" name="pt-photo" checked={d.photoUrl === `scene:${n}`} onChange={() => set('photoUrl', `scene:${n}`)} />
                    <span className="og-photo-thumb"><span className={`camera-scene scene-${n}`} aria-hidden="true" /></span><small>Cena {n + 1}</small>
                  </label>
                ))}
              </div>
              {!readOnly && <p className="field-help">{api.mode === 'mock' ? 'Na demonstração, escolha uma imagem ilustrativa ou nenhuma.' : 'Uma foto ajuda o técnico a achar o poste certo.'}</p>}
            </div>
            <TextAreaField label="Observação" id="pt-note" value={d.note} maxLength={300} rows={3} placeholder="ex.: poste do lado esquerdo do portão" onChange={e => set('note', e.target.value)} />
          </Card>

          <Card title="Agrupar">
            <div className="form-grid">
              <SelectField label="Região" id="pt-region" value={d.regionId} onChange={e => set('regionId', e.target.value)}
                options={[{ value: '', label: 'Sem região' }, ...companyRegions.map(r => ({ value: r.id, label: r.name }))]}
                help={companyRegions.length ? 'Região só agrupa; não muda quem vê.' : 'Nenhuma região disponível. Quem cria regiões é o parceiro.'} />
            </div>
            <div className="field og-tags-field">
              <span className="field-label" id="pt-tags-label">Etiquetas</span>
              <div className="chips" role="group" aria-labelledby="pt-tags-label">
                {allTags.map(t => {
                  const on = d.tags.includes(t);
                  return <button key={t} type="button" className={cx('chip', on && 'active')} aria-pressed={on} onClick={() => set('tags', on ? d.tags.filter(x => x !== t) : [...d.tags, t])}>{on && <Icon name="check" size={12} />} {t}</button>;
                })}
              </div>
              {!readOnly && (
                <div className="og-inline">
                  <input className="field-control" aria-label="Etiqueta nova" value={tagText} maxLength={32} placeholder="Etiqueta nova" onChange={e => setTagText(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} />
                  <Button onClick={addTag} disabled={!normalizeTag(tagText)}>Incluir</Button>
                </div>
              )}
            </div>
          </Card>
        </fieldset>

        <aside className="og-form-side">
          <Card title={point ? `Câmeras do ponto (${pointCams.length})` : 'Câmeras do ponto'}>
            {pointCams.length ? (
              <ul className="og-side-cams">
                {pointCams.map(c => (
                  <li key={c.id}>
                    <span className={`og-dot og-${c.status}`} aria-hidden="true" />
                    <span><Link className="og-cam-link" to={`/cameras/${encodeURIComponent(c.id)}`}>{c.name}</Link>
                      <small>{[c.address?.heading != null ? `${Math.round(c.address.heading)}° (${compass(c.address.heading)})` : '', c.sense ? senseLabels[c.sense] : '', c.fineTune ? 'ajuste fino' : 'posição do ponto'].filter(Boolean).join(' · ')}</small></span>
                  </li>
                ))}
              </ul>
            ) : <p className="og-note">{point ? 'Nenhuma câmera neste ponto ainda.' : camera ? `${camera.name} entra aqui ao salvar.` : 'Depois de criar, mova câmeras para cá na Organização ou no cadastro da câmera.'}</p>}
            {point && pointCams.length > 0 && <p className="og-note">Sem ajuste fino, as câmeras mostram este endereço: {addressLine(d.address) || 'sem endereço'}.</p>}
          </Card>
          {point && canEdit && (
            <Card title="Apagar ponto">
              <p className="og-note">{pointCams.length ? 'Só dá para apagar um ponto vazio. Mova as câmeras antes.' : 'O ponto está vazio e pode ser apagado.'}</p>
              <Button variant="danger" icon="trash" disabled={pointCams.length > 0} onClick={remove}>Apagar ponto</Button>
            </Card>
          )}
        </aside>

        {!readOnly && (
          <div className="form-actions og-form-actions">
            <Button to={backTo}>Cancelar</Button>
            <Button type="submit" variant="primary" icon="save" disabled={busy}>{busy ? 'Salvando…' : point ? 'Salvar ponto' : 'Criar ponto'}</Button>
          </div>
        )}
      </form>
    </div>
  );
}
