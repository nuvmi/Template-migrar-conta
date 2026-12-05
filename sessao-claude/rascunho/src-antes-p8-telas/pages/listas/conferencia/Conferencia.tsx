// Tela de conferência do alerta de lista (Passo 6), aberta em /alertas/:id quando a ocorrência tem watchHitId.
// Mostra a imagem da passagem, a leitura × a lista, por que avisou, por onde passou e as respostas
// "É o veículo / É a pessoa", "Não é" e "Não sei". Rosto é sempre "possível correspondência".
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useWatchHit } from '../../../api/hooks';
import type { WatchHitView } from '../../../api/client';
import type { Camera, VmsEvent, WatchEntry, WatchHit } from '../../../api/types';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useIsMobile } from '../../../hooks/useQueryParams';
import { brClock, brDate, brDay, nowIso, todayIso } from '../../../lib/dates';
import { displayPlate, personDismissReasons, hitStatusLabels, hitTitle, matchLabels, validityText } from '../../../lib/watchlists';
import { CameraMedia, StateBadge, severity, isDemo } from '../../analiticos/shared';
import { CategoryBadge, OriginBadge, PersonFigure, PlateTag } from '../shared';
import { confirmSteps, reasonLabel, useAnswerDialog, useGroupNames } from './Respostas';
import { SimulateReadButton } from './Simulador';

export const hitTone: Record<WatchHit['status'], string> = { pending: 'warning', confirmed: 'danger', dismissed: 'neutral', unsure: 'info' };

/** "Hoje, 15:31", "Ontem, 23:40" ou "20/11/2026 08:12". */
export function whenText(iso: string, seconds = false) {
  const day = brDay(iso), today = todayIso();
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const clock = brClock(iso, seconds);
  return day === today ? `Hoje, ${clock}` : day === yesterday ? `Ontem, ${clock}` : `${brDate(day)} ${clock}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface Props { event: VmsEvent; cameras: Camera[]; backLink?: ReactNode; aside?: ReactNode; main?: ReactNode }

/** Conferência completa (cabeçalho com h1 incluído). `aside` entra no fim da coluna lateral (central); `main`, no fim da principal (histórico). */
export function WatchConference({ event, cameras, backLink, aside, main }: Props) {
  const { data: view, isLoading, error } = useWatchHit(event.watchHitId);
  const mobile = useIsMobile();
  if (isLoading) return <Loading />;
  if (!view) {
    return <>
      {backLink}
      <PageHeader title={event.title || 'Alerta de lista'} description="Alerta de lista" />
      <EmptyState title="Não foi possível abrir a conferência" description={error instanceof Error ? error.message : 'Este alerta não está disponível para você.'}
        action={<Button to="/alertas" icon="chevronLeft">Voltar aos alertas</Button>} />
    </>;
  }
  return <ConferenceBody view={view} cameras={cameras} backLink={backLink} mobile={mobile} aside={aside} main={main} />;
}

function ConferenceBody({ view, cameras, backLink, mobile, aside, main }: Omit<Props, 'event'> & { view: WatchHitView; mobile: boolean }) {
  const { hit, entry } = view;
  const me = useMyPermissions();
  const camOf = (id: string) => cameras.find(c => c.id === id);
  const camera = camOf(hit.cameraId);
  const face = hit.match === 'face';
  const person = entry.kind === 'person';
  const plate = hit.read?.text ?? '';
  const title = hitTitle(entry as unknown as WatchEntry, hit.match, plate);
  const canSeeEntry = me.tier === 'plataforma' || (person ? me.can('faces.manage') : me.can('lists.view'));
  const where = camera ? [camera.name, camera.unit].filter(Boolean).join(' · ') : 'Câmera';
  const confidence = face ? `possível correspondência (${Math.round((hit.similarity ?? 0) * 100)}%)` : hit.read ? `leitura com ${hit.read.confidence}% de confiança` : '';

  const evidence = face ? <FaceCompare view={view} camera={camera} /> : <PlateEvidence hit={hit} camera={camera} where={where} />;
  const compare = face ? null : <ReadVsList view={view} />;
  const passes = hit.passes.length > 1 || hit.match === 'behavior' ? <PassesCard hit={hit} camOf={camOf} /> : null;
  const answer = <AnswerCard view={view} />;
  const why = <WhyCard view={view} />;
  const trail = face ? null : <TrailCard view={view} camOf={camOf} />;

  return (
    <>
      {backLink}
      <PageHeader eyebrow={<span className="cf-eyebrow">Alerta de lista · {entry.number}</span>} title={title}
        description={<span className="cf-subtitle">{[whenText(hit.at, true), where, confidence].filter(Boolean).join(' · ')}</span>}
        actions={<>
          <Badge tone={hitTone[hit.status]}>{hitStatusLabels[hit.status]}</Badge>
          {canSeeEntry && <Button to={`/listas-alerta/${encodeURIComponent(entry.id)}`} icon="file" variant="secondary">Ver cadastro do alerta</Button>}
          <SimulateReadButton plate={plate || undefined} cameraId={hit.cameraId} personId={person ? entry.id : undefined} />
        </>} />
      {mobile ? (
        <div className="cf-grid">{evidence}{answer}{compare}{why}{passes}{trail}{aside}{main}</div>
      ) : (
        <div className="cf-grid">
          <div className="section-stack cf-main">{evidence}{compare}{passes}{main}</div>
          <div className="section-stack cf-aside">{answer}{why}{trail}{aside}</div>
        </div>
      )}
      {isDemo() && <p className="cf-demo-note"><Icon name="info" size={14} />Imagem e leituras de demonstração. A placa, o veículo e a pessoa são fictícios.</p>}
    </>
  );
}

/** Quadro da câmera com a placa marcada e a faixa de horário. */
function PlateEvidence({ hit, camera, where }: { hit: WatchHit; camera: Camera | undefined; where: string }) {
  return (
    <Card className="cf-evidence-card">
      <div className="an-evidence cf-frame">
        <CameraMedia camera={camera} />
        {hit.read && <span className="cf-target" aria-hidden="true"><span className="cf-target-label">{hit.match === 'similar' ? hit.read.text : displayPlate(hit.read.text)} · {hit.read.confidence}%</span><span className="cf-target-box" /></span>}
        <span className="cf-stamp">{brDate(brDay(hit.at))} {brClock(hit.at, true)} · {where}</span>
      </div>
    </Card>
  );
}

/** Rosto: figura do quadro da câmera ao lado da figura da foto da lista (nunca foto real). */
function FaceCompare({ view, camera }: { view: WatchHitView; camera: Camera | undefined }) {
  const pct = Math.round((view.hit.similarity ?? 0) * 100);
  const ref = view.entry.person?.reference ?? view.entry.target;
  return (
    <Card title={`Possível correspondência (${pct}%)`} className="cf-face-card" action={<Badge tone="warning">Confira antes de agir</Badge>}>
      <div className="cf-face">
        <figure className="cf-face-side">
          <div className="cf-face-frame">
            <PersonFigure src="face:0" label="pessoa vista pela câmera" size="lg" />
            <span className="cf-stamp">{brClock(view.hit.at, true)} · {camera?.name ?? 'Câmera'}</span>
          </div>
          <figcaption><strong>Quadro da câmera</strong><span>{camera ? [camera.name, camera.unit].filter(Boolean).join(' · ') : 'Câmera'}</span></figcaption>
        </figure>
        <div className="cf-face-meter" aria-label={`Semelhança de ${pct}%`}>
          <span className="cf-face-pct">{pct}%</span>
          <span className="cf-face-bar"><span style={{ width: `${pct}%` }} /></span>
          <small>semelhança</small>
        </div>
        <figure className="cf-face-side">
          <div className="cf-face-frame cf-face-listed">
            {view.photo ? <PersonFigure src={view.photo} label={ref} size="lg" /> : <span className="cf-muted">Foto apagada</span>}
          </div>
          <figcaption><strong>Foto da lista</strong><span>{ref}{view.entry.person?.name ? ` · ${view.entry.person.name}` : ''}</span></figcaption>
        </figure>
      </div>
      <p className="cf-lgpd"><Icon name="shield" size={15} /><span><strong>Nada é enviado para fora antes de você confirmar.</strong> Você vê só esta comparação; a galeria de fotos fica com quem cadastrou.</span></p>
    </Card>
  );
}

/** "Lido pela câmera" × "Na lista". */
function ReadVsList({ view }: { view: WatchHitView }) {
  const { hit, entry } = view;
  const read = hit.read;
  if (!read) return null;
  const similar = hit.match === 'similar';
  const diffs = similar ? read.diffs : [];
  const vehicle = hit.vehicle ? [hit.vehicle.model, hit.vehicle.color, hit.vehicle.type].filter(Boolean).join(' · ') : '';
  let listed: ReactNode;
  let listedMeta = `cadastrado por ${entry.createdByName}`;
  if (entry.kind === 'features' && entry.features) {
    listed = <PlateTag text={entry.features.fragment || '???????'} fragment size="lg" />;
    listedMeta = [...entry.features.models, ...entry.features.colors, ...entry.features.types].join(' · ') || 'Qualquer modelo e cor';
  } else if (entry.kind === 'behavior' && entry.behavior) {
    listed = <span className="cf-any"><Icon name="route" size={18} />Qualquer veículo</span>;
    listedMeta = `${entry.behavior.passes} passagens em ${entry.behavior.minutes} min`;
  } else listed = <PlateTag text={read.listed} diffs={diffs} size="lg" />;
  return (
    <div className="cf-compare">
      <section className="card cf-compare-side">
        <h2 className="cf-label">Lido pela câmera</h2>
        <PlateTag text={read.text} diffs={diffs} size="lg" like={read.listed} />
        <p className="cf-muted">{vehicle ? `${vehicle} (detectado)` : 'Veículo não identificado'} · {read.confidence}%</p>
      </section>
      <span className="cf-compare-sign" aria-hidden="true">{similar ? '≈' : '='}</span>
      <section className="card cf-compare-side">
        <h2 className="cf-label">Na lista</h2>
        {listed}
        <p className="cf-muted">{listedMeta}</p>
      </section>
      {similar && diffs.length > 0 && (
        <p className="cf-diff-note">
          <Badge tone="warning">Possível: {plural(diffs.length, 'caractere diferente', 'caracteres diferentes')}</Badge>
          <span>{diffs.map(i => `a câmera leu “${read.text[i]}”, a lista tem “${read.listed[i]}”`).join('; ')}. É uma troca comum de leitura: confira a imagem.</span>
        </p>
      )}
    </div>
  );
}

/** Passagens agrupadas (mesma placa em até 10 min) ou as N passagens do comportamento, lado a lado. */
function PassesCard({ hit, camOf }: { hit: WatchHit; camOf: (id: string) => Camera | undefined }) {
  const behavior = hit.match === 'behavior';
  const list = hit.passes.slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const span = list.length > 1 ? Math.round((Date.parse(list[list.length - 1].at) - Date.parse(list[0].at)) / 60_000) : 0;
  return (
    <Card title={behavior ? `As ${list.length} passagens lado a lado` : `Passagens juntas neste alerta (${list.length})`}
      action={<span className="cf-muted">{span ? `em ${span} min` : ''}</span>}>
      <p className="cf-muted cf-card-intro">{behavior ? 'Confira se é a mesma placa em todas.' : 'A mesma placa em até 10 minutos vira um alerta só.'}</p>
      <ol className="cf-passes">
        {list.map((p, i) => {
          const cam = camOf(p.cameraId);
          return (
            <li key={`${p.cameraId}-${p.at}`} className={p.at === hit.at && p.cameraId === hit.cameraId ? 'cf-pass-current' : undefined}>
              <span className="cf-pass-n">{i + 1}</span>
              <div className="cf-pass-frame" aria-hidden="true"><Icon name="camera" size={18} /></div>
              <time className="mono">{brClock(p.at)}</time>
              <span className="cf-pass-cam">{cam?.name ?? 'Câmera sem acesso'}</span>
              {p.plate && <PlateTag text={p.plate} size="sm" />}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function WhyCard({ view }: { view: WatchHitView }) {
  const { entry, hit } = view;
  const now = nowIso();
  const match = (() => {
    if (hit.match === 'similar') return `${matchLabels.similar} (1 caractere diferente)`;
    if (hit.match === 'features' && entry.features) return `Características: ${[entry.features.fragment && `placa compatível com ${entry.features.fragment}`, ...entry.features.models, ...entry.features.colors].filter(Boolean).join(' · ')}`;
    if (hit.match === 'behavior' && entry.behavior) return `Comportamento: ${hit.passes.length} passagens em até ${entry.behavior.minutes} min`;
    if (hit.match === 'face') return `Possível correspondência (${Math.round((hit.similarity ?? 0) * 100)}%)`;
    return entry.plate?.exactOnly ? 'Placa igual (alerta só com placa exata)' : matchLabels.exact;
  })();
  const rows: Array<[string, ReactNode]> = [
    ['Lista', <span className="cf-inline"><CategoryBadge category={entry.category} note={entry.categoryNote} /><StateBadge labels={severity} value={entry.priority} /></span>],
    ['Alvo', entry.target],
    ['Motivo', entry.reason],
    ...(entry.basis ? [['Base', entry.basis] as [string, ReactNode]] : []),
    ['Validade', `até ${brDate(brDay(entry.validUntil))} · ${validityText(entry.validUntil, now)}`],
    ['Combina', match],
    ...(entry.origin ? [['Enviado por', <OriginBadge origin={entry.origin} />] as [string, ReactNode]] : [])
  ];
  return (
    <Card title="Por que avisou">
      <dl className="cf-defs">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {entry.status !== 'active' && <p className="cf-muted cf-entry-state">O alerta da lista está {entry.status === 'closed' ? 'encerrado' : entry.status === 'expired' ? 'vencido' : 'pausado'}.</p>}
    </Card>
  );
}

function TrailCard({ view, camOf }: { view: WatchHitView; camOf: (id: string) => Camera | undefined }) {
  const { hit } = view;
  const rows = view.trail.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <Card title="Por onde passou (últimas 24 h)">
      {rows.length ? (
        <ol className="cf-trail">
          {rows.map(r => {
            const cam = camOf(r.cameraId);
            const current = r.cameraId === hit.cameraId && r.at === hit.at;
            return (
              <li key={r.id} className={current ? 'cf-trail-current' : undefined}>
                <span className="cf-trail-when"><time className="mono">{brClock(r.at)}</time>{brDay(r.at) !== todayIso() && <small>{whenText(r.at).split(/,| /)[0].toLowerCase()}</small>}</span>
                <span><strong>{cam?.name ?? 'Câmera'}</strong>{cam?.unit && <small>{cam.unit}</small>}</span>
                {current ? <Badge tone="warning">este alerta</Badge> : cam && <Link className="link" to={`/gravacoes?${new URLSearchParams({ camera: cam.id, date: brDay(r.at), time: brClock(r.at, true) })}`}>ver</Link>}
              </li>
            );
          })}
        </ol>
      ) : <p className="cf-muted">Nenhuma passagem desta placa nas câmeras que você vê.</p>}
      <p className="cf-muted cf-card-foot">Só aparecem as câmeras a que você tem acesso.</p>
    </Card>
  );
}

/** Respostas ou o resultado da conferência. */
function AnswerCard({ view }: { view: WatchHitView }) {
  const { hit, entry } = view;
  const open = useAnswerDialog(view);
  const groupNames = useGroupNames(entry.notify.groupIds);
  const person = entry.kind === 'person';
  const done = hit.status === 'confirmed' || hit.status === 'dismissed';
  return (
    <Card title={done ? 'Resultado da conferência' : 'Sua conferência'} className="cf-answer-card">
      {hit.answer && <AnswerResult hit={hit} person={person} />}
      {view.canAnswer ? <>
        {hit.status === 'unsure' && <p className="cf-muted">Ficou em análise. Responda quando tiver certeza.</p>}
        <div className="cf-answer-buttons">
          <Button variant="primary" icon="check" onClick={() => open('confirmed')}>{person ? 'É a pessoa' : 'É o veículo'}</Button>
          <Button icon="x" onClick={() => open('dismissed')}>Não é</Button>
          {hit.status !== 'unsure' && <Button icon="help" onClick={() => open('unsure')}>Não sei</Button>}
        </div>
        <ul className="cf-steps cf-steps-small">
          <li><strong>{person ? '“É a pessoa”' : '“É o veículo”'}:</strong> {confirmSteps(view, groupNames).map(s => s.charAt(0).toLowerCase() + s.slice(1).replace(/\.$/, '')).join('; ')}.</li>
          <li><strong>“Não é”:</strong> pede o motivo ({(person ? personDismissReasons.filter(r => r !== 'other') : (['misread', 'similar', 'recovered'] as const)).map(r => reasonLabel(r, person).toLowerCase()).join(', ')}).</li>
        </ul>
      </> : !hit.answer && <p className="cf-muted">Você pode ver este alerta, mas não conferir. Quem recebe o alerta nas câmeras dele confere.</p>}
    </Card>
  );
}

function AnswerResult({ hit, person }: { hit: WatchHit; person: boolean }) {
  const a = hit.answer!;
  const label = hit.status === 'confirmed' ? (person ? 'É a pessoa' : 'É o veículo') : hit.status === 'dismissed' ? 'Não é' : 'Não sei';
  return (
    <div className={`cf-result cf-result-${hit.status}`}>
      <p className="cf-result-head"><Badge tone={hitTone[hit.status]}>{label}</Badge><span>{a.byName} · {whenText(a.at)}</span></p>
      {a.reason && <p><span className="cf-muted">Motivo:</span> {reasonLabel(a.reason, person)}</p>}
      {a.note && <p><span className="cf-muted">Observação:</span> {a.note}</p>}
      {hit.actions && (
        <ul className="cf-steps">
          <li><Icon name={hit.actions.central ? 'check' : 'x'} size={14} />{hit.actions.central ? 'Central de monitoramento acionada.' : 'Sem envio à central.'}</li>
          <li><Icon name={hit.actions.clipId ? 'check' : 'x'} size={14} />
            {hit.actions.clipId ? <span>Corte gerado (30 s antes e depois). <Link className="link" to={`/gravacoes/cortes/${encodeURIComponent(hit.actions.clipId)}`}>Ver corte</Link></span> : 'Sem corte automático.'}</li>
          {hit.actions.notified.length > 0 && <li><Icon name="check" size={14} />Avisados: {hit.actions.notified.join(', ')}.</li>}
        </ul>
      )}
    </div>
  );
}
