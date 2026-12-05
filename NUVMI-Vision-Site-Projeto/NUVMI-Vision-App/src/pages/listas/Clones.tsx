// Possíveis clones (Passo 6): a mesma placa lida em dois pontos longe demais para o tempo entre as passagens.
// ClonesList = conteúdo da aba "Possíveis clones" em /listas-alerta; CloneDetailPage = /listas-alerta/clones/:id.
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useCollection, useWatchActions } from '../../api/hooks';
import type { Camera, CloneSighting, PlateClone } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, TextAreaField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx } from '../../lib/core';
import { brClock, brDate, brDay } from '../../lib/dates';
import { CLONE_KMH, displayPlate } from '../../lib/watchlists';
import { RouteMap } from '../../components/map';
import { distanceKm, kmText } from '../../components/map/geo';
import { BackLink, CameraMedia, isDemo } from '../analiticos/shared';
import { whenText } from './conferencia/Conferencia';
import { SimulateReadButton } from './conferencia/Simulador';
import { PlateTag } from './shared';

const cloneStatus: Record<PlateClone['status'], [string, string]> = {
  pending: ['Sem avaliação', 'warning'], clone: ['É clone', 'danger'], not: ['Não é clone', 'neutral'], unsure: ['Em dúvida', 'info']
};
const notReasons = ['Erro de leitura', 'Placa de outro estado', 'Horário errado numa câmera', 'Mesmo veículo, outro trajeto possível'];

const sightingPlace = (s: CloneSighting, cameras: Camera[]) => cameras.find(c => c.id === s.cameraId)?.name ?? s.place;
const vehicleText = (s: CloneSighting) => [s.vehicle.model, s.vehicle.color, s.vehicle.type].filter(Boolean).join(' · ');
const durationText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`);

function StatusBadge({ status }: { status: PlateClone['status'] }) {
  const [label, tone] = cloneStatus[status];
  return <Badge tone={tone}>{label}</Badge>;
}

/** Aba "Possíveis clones". */
export function ClonesList() {
  const { data: clones, isLoading } = useCollection('plateClones');
  const { data: cameras } = useVisibleCameras();
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  if (isLoading) return <Loading />;
  const sorted = clones.slice().sort((a, b) => Number(a.status !== 'pending') - Number(b.status !== 'pending') || Date.parse(b.b.at) - Date.parse(a.b.at));
  const shown = filter === 'open' ? sorted.filter(c => c.status === 'pending' || c.status === 'unsure') : sorted;
  const open = sorted.filter(c => c.status === 'pending' || c.status === 'unsure').length;

  return (
    <div className="cf-clones">
      <div className="cf-clones-head">
        <p className="cf-muted">A NUVMI confere sozinha: a mesma placa em dois lugares, com velocidade acima de {CLONE_KMH} km/h em linha reta. Trocas comuns de leitura (0↔A, 8↔I, 1↔B) ficam fora.</p>
        <div className="cf-clones-tools">
          <div className="segmented" role="group" aria-label="Mostrar">
            <button type="button" className={cx(filter === 'open' && 'active')} aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>Para avaliar ({open})</button>
            <button type="button" className={cx(filter === 'all' && 'active')} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Todos ({sorted.length})</button>
          </div>
          <SimulateReadButton plate="ZXC9V12" />
        </div>
      </div>
      {shown.length ? (
        <ul className="cf-clone-list">
          {shown.map(c => (
            <li key={c.id} className="card cf-clone-row">
              <div className="cf-clone-plate">
                <PlateTag text={c.plate} size="md" />
                <StatusBadge status={c.status} />
              </div>
              <div className="cf-clone-route">
                <span className="cf-clone-point"><time className="mono">{whenText(c.a.at)}</time><span>{sightingPlace(c.a, cameras)}</span><small>{c.a.city}</small></span>
                <span className="cf-clone-arrow" aria-hidden="true"><Icon name="chevronRight" size={16} /></span>
                <span className="cf-clone-point"><time className="mono">{whenText(c.b.at)}</time><span>{sightingPlace(c.b, cameras)}</span><small>{c.b.city}</small></span>
              </div>
              <div className="cf-clone-numbers">
                <span><strong>{c.distanceKm.toLocaleString('pt-BR')} km</strong><small>distância</small></span>
                <span><strong>{durationText(c.minutes)}</strong><small>entre as passagens</small></span>
                <span className="cf-speed"><strong>~{c.speedKmh} km/h</strong><small>velocidade</small></span>
              </div>
              <Button to={`/listas-alerta/clones/${encodeURIComponent(c.id)}`} icon="chevronRight" variant={c.status === 'pending' ? 'primary' : 'ghost'}
                aria-label={`${c.status === 'pending' ? 'Avaliar' : 'Ver'} possível clone ${displayPlate(c.plate)}`}>{c.status === 'pending' ? 'Avaliar' : 'Ver'}</Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={filter === 'open' ? 'Nada para avaliar' : 'Nenhum possível clone'}
          description={filter === 'open' ? 'Quando a mesma placa aparecer em dois lugares longe demais, ela entra aqui.' : 'A NUVMI ainda não encontrou placas em dois lugares ao mesmo tempo.'}
          action={filter === 'open' && sorted.length ? <Button onClick={() => setFilter('all')}>Ver avaliados</Button> : undefined} />
      )}
    </div>
  );
}

/** /listas-alerta/clones/:id */
export function CloneDetailPage() {
  const { id } = useParams();
  const { data: clones, isLoading } = useCollection('plateClones');
  const { data: cameras, isLoading: loadingCams } = useVisibleCameras();
  const me = useMyPermissions();
  const mobile = useIsMobile();
  const back = <BackLink to="/listas-alerta?aba=clones" label="Possíveis clones" />;
  if (isLoading || loadingCams) return <Loading />;
  const c = clones.find(x => x.id === id);
  if (!c) {
    return <div className="section-stack">
      {back}
      <PageHeader title="Possível clone" description="Verifique o endereço ou volte à lista." />
      <EmptyState title="Possível clone não encontrado" description="Ele pode ser de outra empresa ou você não tem permissão para avaliar clones."
        action={<Button to="/listas-alerta?aba=clones" icon="chevronLeft">Voltar</Button>} />
    </div>;
  }
  const canReview = me.tier === 'plataforma' || me.can('clones.review');
  const sameModel = c.a.vehicle.model === c.b.vehicle.model;
  const sameColor = c.a.vehicle.color === c.b.vehicle.color;
  const placeA = sightingPlace(c.a, cameras), placeB = sightingPlace(c.b, cameras);

  const answer = <CloneAnswerCard clone={c} canReview={canReview} />;
  const explain = (
    <Card title="Por que é suspeito">
      <div className="cf-clone-math">
        <span><strong>{c.distanceKm.toLocaleString('pt-BR')} km</strong><small>em linha reta</small></span>
        <span><strong>{durationText(c.minutes)}</strong><small>entre as passagens</small></span>
        <span className="cf-speed"><strong>~{c.speedKmh} km/h</strong><small>velocidade necessária</small></span>
      </div>
      <p>Para ir de <strong>{placeA}</strong> a <strong>{placeB}</strong> em {durationText(c.minutes)} seria preciso andar a {c.speedKmh} km/h. Acima de {CLONE_KMH} km/h o sistema avisa.</p>
      <p className="cf-muted">{sameModel && sameColor ? 'Modelo e cor iguais: pode ser clone bem feito ou erro de horário de uma câmera.' : `${!sameModel ? 'Modelos' : 'Cores'} diferentes nas duas passagens: forte sinal de que são dois carros.`}</p>
    </Card>
  );

  return (
    <div className="section-stack">
      {back}
      <PageHeader eyebrow="Possível clone" title={<span className="cf-clone-title">Placa {displayPlate(c.plate)} em dois lugares</span>}
        description={`${whenText(c.a.at)} em ${c.a.city} e ${whenText(c.b.at).replace('Hoje, ', '')} em ${c.b.city}`}
        actions={<><StatusBadge status={c.status} />{canReview && <SimulateReadButton plate={c.plate} cameraId={c.a.cameraId ?? undefined} />}</>} />
      <div className="cf-grid">
        <div className="section-stack cf-main">
          <div className="cf-sightings">
            <Sighting label="Passagem 1" s={c.a} cameras={cameras} plate={c.plate} differs={{ model: !sameModel, color: !sameColor }} />
            <div className="cf-sightings-gap" aria-hidden="true"><Icon name="chevronRight" size={18} /><span>{c.distanceKm.toLocaleString('pt-BR')} km</span><span>{durationText(c.minutes)}</span></div>
            <Sighting label="Passagem 2" s={c.b} cameras={cameras} plate={c.plate} differs={{ model: !sameModel, color: !sameColor }} />
          </div>
          <Card title="No mapa" action={<Badge tone="info">{durationText(c.minutes)} entre as passagens</Badge>} className="nm-clone-route">
            <RouteMap height={mobile ? 280 : 340} compact={mobile} showDistance
              points={[{ lat: c.a.lat, lng: c.a.lng, label: placeA, time: brClock(c.a.at) }, { lat: c.b.lat, lng: c.b.lng, label: placeB, time: brClock(c.b.at) }]} />
            <p className="cf-muted nm-clone-note">{kmText(distanceKm(c.a, c.b))} em linha reta entre {placeA} e {placeB}, em {durationText(c.minutes)}. O caminho de carro é maior.</p>
          </Card>
          {mobile ? null : explain}
        </div>
        <div className="section-stack cf-aside">{answer}{mobile ? explain : null}</div>
      </div>
      {isDemo() && <p className="cf-demo-note"><Icon name="info" size={14} />Placas, lugares e imagens de demonstração.</p>}
    </div>
  );
}

function Sighting({ label, s, cameras, plate, differs }: { label: string; s: CloneSighting; cameras: Camera[]; plate: string; differs: { model: boolean; color: boolean } }) {
  const cam = cameras.find(c => c.id === s.cameraId);
  return (
    <section className="card cf-sighting">
      <div className="an-evidence cf-frame cf-frame-sm">
        {cam ? <CameraMedia camera={cam} /> : <div className="cf-partner-frame"><Icon name="handshake" size={26} /><span>Câmera de rede parceira</span></div>}
        <span className="cf-stamp">{brDate(brDay(s.at))} {brClock(s.at, true)}</span>
      </div>
      <div className="cf-sighting-body">
        <h2 className="cf-label">{label}</h2>
        <p className="cf-sighting-place"><strong>{cam?.name ?? s.place}</strong><span>{s.city}{!s.cameraId ? ' · compartilhada' : ''}</span></p>
        <p className="cf-sighting-time"><Icon name="clock" size={14} />{whenText(s.at, true)}</p>
        <div className="cf-sighting-vehicle">
          <PlateTag text={plate} size="sm" />
          <span>{vehicleText(s)}{(differs.model || differs.color) && <> <Badge tone="warning">{differs.model ? 'modelo diferente' : 'cor diferente'}</Badge></>}</span>
        </div>
        <small className="cf-muted">Veículo detectado pela câmera</small>
      </div>
    </section>
  );
}

function CloneAnswerCard({ clone: c, canReview }: { clone: PlateClone; canReview: boolean }) {
  const { answerClone } = useWatchActions();
  const { toast } = useFeedback();
  const [mode, setMode] = useState<'clone' | 'not' | 'unsure' | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const done = c.status === 'clone' || c.status === 'not';

  const save = async () => {
    if (!mode) return;
    if (mode === 'not' && !reason) { setError('Escolha o motivo.'); return; }
    const text = mode === 'not' ? [reason, note.trim()].filter(Boolean).join(': ') : note.trim();
    setBusy(true); setError('');
    try {
      await answerClone(c.id, { status: mode, note: text });
      toast(mode === 'clone' ? 'Clone confirmado: alerta “Clonado ou adulterado” criado.' : mode === 'not' ? 'Marcado como não é clone.' : 'Deixado em dúvida.', mode === 'clone' ? 'success' : 'info');
      setMode(null); setReason(''); setNote('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setBusy(false); }
  };

  return (
    <Card title={done ? 'Avaliação' : 'É clone?'} className="cf-answer-card">
      {c.answer && (
        <div className={`cf-result cf-result-${c.status}`}>
          <p className="cf-result-head"><StatusBadge status={c.status} /><span>{c.answer.byName} · {whenText(c.answer.at)}</span></p>
          {c.answer.note && <p><span className="cf-muted">Nota:</span> {c.answer.note}</p>}
          {c.answer.entryIds.map(eid => (
            <p key={eid}><Icon name="bell" size={14} /> <Link className="link" to={`/listas-alerta/${encodeURIComponent(eid)}`}>Ver o alerta “Clonado ou adulterado” criado</Link></p>
          ))}
        </div>
      )}
      {!done && canReview && (mode === null ? <>
        <div className="cf-answer-buttons">
          <Button variant="primary" icon="copy" onClick={() => setMode('clone')}>É clone</Button>
          <Button icon="x" onClick={() => setMode('not')}>Não é</Button>
          {c.status !== 'unsure' && <Button icon="help" onClick={() => setMode('unsure')}>Não sei</Button>}
        </div>
        <ul className="cf-steps cf-steps-small">
          <li><strong>“É clone”:</strong> cria o alerta “Clonado ou adulterado” para a placa {displayPlate(c.plate)}.</li>
          <li><strong>“Não é”:</strong> pede o motivo (ex.: erro de leitura) e ajuda a calibrar.</li>
        </ul>
      </> : (
        <div className="cf-answer">
          {mode === 'clone' && <p>Vai criar o alerta <strong>Clonado ou adulterado</strong> (crítico, 90 dias) para {displayPlate(c.plate)}, com as duas passagens no motivo.</p>}
          {mode === 'not' && (
            <fieldset className="cf-fieldset">
              <legend>Por que não é clone?</legend>
              <div className="chips">
                {notReasons.map(r => <button key={r} type="button" className={cx('chip', reason === r && 'active')} aria-pressed={reason === r} onClick={() => { setReason(r); setError(''); }}>{r}</button>)}
              </div>
            </fieldset>
          )}
          {mode === 'unsure' && <p className="cf-muted">Fica em dúvida. Outra pessoa pode avaliar depois.</p>}
          <TextAreaField label="Nota (opcional)" value={note} rows={2} maxLength={300} onChange={e => setNote(e.target.value)}
            placeholder={mode === 'not' ? 'Ex.: a outra placa era LKJ4H82' : 'O que você viu'} />
          {error && <p className="cf-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
          <div className="cf-modal-actions">
            <Button onClick={() => { setMode(null); setError(''); }}>Cancelar</Button>
            <Button variant="primary" icon="check" onClick={() => void save()} disabled={busy}>{busy ? 'Salvando…' : mode === 'clone' ? 'Confirmar: é clone' : mode === 'not' ? 'Salvar: não é' : 'Deixar em dúvida'}</Button>
          </div>
        </div>
      ))}
      {!done && !canReview && <p className="cf-muted">Você pode ver este par, mas não avaliar.</p>}
    </Card>
  );
}
