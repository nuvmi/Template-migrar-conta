// /cameras/:id — ficha da câmera em abas (?aba=): Saúde (padrão), Configuração, Inteligência e Histórico.
// Nenhuma senha ou código fica no registro da câmera: só aparecem em "Mostrar" do acesso técnico, por 30 s,
// com permissão e registro no histórico, e nunca entram no cache.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError, api } from '../../api';
import { useAuditActions, useCameraActions, useCameraHealth, useCollection, useRequestActions } from '../../api/hooks';
import { useDecider } from '../../hooks/useRequests';
import { canDecide, grantState, grantsForCamera, modeLabels } from '../../lib/requests';
import { ActivityFeed } from '../supervisao/ActivityFeed';
import { HealthChecksCard } from './camera-detail/checks';
import { HealthNow, RecentEvents, ReferenceCard, useRestartStream } from './camera-detail/health';
import { HealthTimeline } from './camera-detail/timeline';
import { CameraMovementTab } from './camera-movimento/MovementTab';
import type { Camera, CameraHealth, ConnectionType, TimeWindow } from '../../api/types';
import { CameraTile } from '../../components/CameraTile';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, Tabs } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import {
  WEEKDAYS, algorithmCatalog, cameraModes, connectionSummary, connectionTypes, planImpact, publicSystemCatalog, recordingModes, sourceLabels, timezones
} from '../../lib/cameraSetup';
import { cx } from '../../lib/core';
import { brDateTime, nowIso, todayIso } from '../../lib/dates';
import { Back, DefinitionList, Missing, NoAccess, StatusBadge, cameraPath, formatDate, hasLocation, isDemo, link } from './shared';

const tabs = { saude: 'Saúde', configuracao: 'Configuração', inteligencia: 'Inteligência', movimento: 'Movimento', historico: 'Histórico' } as const;
type TabKey = keyof typeof tabs;

/** Por quanto tempo as credenciais ficam à mostra depois de "Mostrar". */
const REVEAL_SECONDS = 30;

/* ---------- Formatação ---------- */

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const percent = (n: number) => `${number.format(n)}%`;

/** "Agora" da tela: nos dados de exemplo é o momento fixo da demonstração (01/12/2026 15:00). */
const referenceNow = () => (api.mode === 'mock' ? Date.parse('2026-12-01T15:00:00-03:00') : Date.now());

/** "12 s", "4 min", "2 h", "3 dias". */
export function elapsed(fromIso: string, now = referenceNow()) {
  const s = Math.max(0, Math.round((now - Date.parse(fromIso)) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? '1 dia' : `${d} dias`;
}

const duration = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/** "01/12/2026 14:05" a partir de data e hora ISO. */
function dateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
}

/** "Seg a Sex", "Todos os dias", "Fins de semana", "Seg, Qua, Sex". */
export function describeDays(days: number[]) {
  const list = [...new Set(days)].filter(d => d >= 0 && d <= 6).sort((a, b) => a - b);
  if (list.length === 7) return 'Todos os dias';
  if (!list.length) return 'Nenhum dia';
  if (list.length === 2 && list[0] === 0 && list[1] === 6) return 'Fins de semana';
  const consecutive = list.length > 2 && list.every((d, i) => i === 0 || d === list[i - 1] + 1);
  if (consecutive) return `${WEEKDAYS[list[0]]} a ${WEEKDAYS[list[list.length - 1]]}`;
  return list.map(d => WEEKDAYS[d]).join(', ');
}

/** Agenda em palavras: "Todos os dias, o dia todo" · "Seg a Sex, das 08:00 às 18:00". */
export function describeSchedule(schedule: TimeWindow[]) {
  if (!schedule.length) return 'Sem agenda';
  return schedule.map(w => `${describeDays(w.days)}, ${w.from === '00:00' && w.to === '23:59' ? 'o dia todo' : `das ${w.from} às ${w.to}`}`).join(' · ');
}

const bitrate = (kbps: number) => (kbps >= 1000 ? `${number.format(kbps / 1000)} Mbps` : `${kbps} kbps`);

const dropLabels: Record<CameraHealth['drops'][number]['kind'], string> = {
  lost: 'Perdeu a conexão',
  restored: 'Conexão restabelecida',
  password: 'Senha recusada pela câmera',
  restart: 'Transmissão reiniciada'
};

/* ---------- Página ---------- */

export function CameraDetailPage() {
  const { id } = useParams();
  // A ficha abre também rascunhos (a lista de Câmeras mostra os dois).
  const { data: cameras, isLoading, isHidden } = useVisibleCameras({ includeDrafts: true });
  const me = useMyPermissions();
  const raw = useQueryParam('aba');
  const asked: TabKey = Object.hasOwn(tabs, raw) ? (raw as TabKey) : 'saude';
  if (isLoading) return <Loading />;
  if (isHidden(id)) return <div className="section-stack"><NoAccess to="/cameras" /></div>;
  const camera = cameras.find(c => c.id === id);
  if (!camera) return <div className="section-stack"><Missing kind="Câmera" to="/cameras" /></div>;
  const href = cameraPath(camera.id);
  const draft = camera.status === 'draft';
  // Movimento (mapa de calor da cena, Passo 8) só existe para câmera ativa.
  const tab: TabKey = draft && asked === 'movimento' ? 'saude' : asked;
  return (
    <div className="section-stack op-cd-page">
      <Back to="/cameras" label="Todas as câmeras" />
      <CameraHeader camera={camera} canManage={me.can('cameras.manage')} canRecordings={me.can('recordings.view')} />
      {draft && (
        <div className="callout callout-warning op-cd-draft" role="note">
          <Icon name="alert" size={18} />
          <p><strong>Rascunho:</strong> não aparece no ao vivo nem conta no plano. Termine o cadastro e ative a câmera para começar a receber o vídeo.</p>
          {me.can('cameras.manage') && <Button to={href + '/editar'} icon="edit" variant="primary">Continuar cadastro</Button>}
        </div>
      )}
      {camera.retentionRequested !== null && camera.retentionRequested !== undefined && <RetentionPending camera={camera} />}
      <Tabs items={(Object.keys(tabs) as TabKey[]).filter(t => !(draft && t === 'movimento')).map(t => ({ label: tabs[t], to: `${href}?aba=${t}`, active: tab === t }))} />
      {tab === 'saude' && <HealthTab camera={camera} />}
      {tab === 'configuracao' && <ConfigTab camera={camera} />}
      {tab === 'inteligencia' && <IntelligenceTab camera={camera} />}
      {tab === 'movimento' && <CameraMovementTab camera={camera} />}
      {tab === 'historico' && <HistoryTab camera={camera} />}
    </div>
  );
}

function CameraHeader({ camera, canManage, canRecordings }: { camera: Camera; canManage: boolean; canRecordings: boolean }) {
  const draft = camera.status === 'draft';
  const restart = useRestartStream(camera);
  const meta = [camera.unit, camera.location, camera.createdAt ? `cadastrada em ${formatDate(camera.createdAt)}` : ''].filter(Boolean).join(' · ');
  return (
    <PageHeader title={camera.name || 'Câmera sem nome'}
      description={<span className="op-cd-meta"><StatusBadge camera={camera} /><span>{meta}</span></span>}
      actions={<>
        {!draft && <Button to={link('/ao-vivo', { camera: camera.id })} icon="video">Ao vivo</Button>}
        {canRecordings && !draft && <Button to={link('/gravacoes', { camera: camera.id })} icon="film">Ver gravações</Button>}
        {canManage && !draft && <Button onClick={restart} icon="refresh">Reiniciar stream</Button>}
        {/* No rascunho, "Continuar cadastro" fica no aviso logo abaixo. */}
        {canManage && !draft && <Button variant="primary" to={cameraPath(camera.id) + '/editar'} icon="edit">Editar câmera</Button>}
      </>} />
  );
}

/* ---------- Saúde ---------- */

function HealthTab({ camera }: { camera: Camera }) {
  // Rascunho ainda não recebe vídeo: não há disponibilidade, sinal nem quedas para mostrar.
  const draft = camera.status === 'draft';
  const { data: health, isLoading, isError } = useCameraHealth(draft ? undefined : camera.id);
  const canRecordings = useMyPermissions().can('recordings.view');
  if (draft) return (
    <div className="op-cd-health">
      <Card title="Saúde">
        <EmptyState title="Câmera ainda não ativada" description="Disponibilidade, sinal de vídeo, quedas e algoritmos aparecem aqui depois que o cadastro for concluído e a câmera, ativada." />
      </Card>
      <div className="op-cd-col"><TechnicalAccess camera={camera} firewall={[]} /></div>
    </div>
  );
  const online = camera.status === 'online';
  return (
    <div className="section-stack">
    <HealthNow camera={camera} />
    <div className="op-cd-health">
      <div className="op-cd-col">
        <Card title="Ao vivo" action={hasLocation(camera) ? <Button to={link('/mapa', { camera: camera.id })} icon="map" variant="ghost">Ver no mapa</Button> : <StatusBadge camera={camera} />} className="op-media-card">
          <div className="op-detail-preview">
            <CameraTile camera={camera} link={false} quality="main" />
            {isDemo() && <div className="op-visual-note"><Icon name="info" size={16} /><span>Cena de referência da demonstração.</span></div>}
          </div>
        </Card>
        {health ? <>
          <Uptime values={health.uptime} />
          <Card title="Sinal de vídeo">
            {!online && <p className="op-cd-note"><Icon name="info" size={15} />Sem sinal agora. Valores da última conexão.</p>}
            <DefinitionList fields={[
              ['Codec', health.signal.codec], ['Resolução', health.signal.resolution], ['FPS', health.signal.fps],
              ['Taxa de bits', bitrate(health.signal.bitrateKbps)], ['Latência', `${health.signal.latencyMs} ms`],
              ['Consumo no mês', `${number.format(health.signal.monthlyGb)} GB`]
            ]} />
          </Card>
        </> : <Card title="Disponibilidade">{isError ? <p className="muted">Não foi possível carregar a saúde da câmera.</p> : isLoading ? <Loading /> : null}</Card>}
        <RecentEvents camera={camera} canRecordings={canRecordings} />
      </div>
      <div className="op-cd-col">
        <ReferenceCard camera={camera} />
        {health && <AlgorithmStates camera={camera} health={health} />}
        {health && <Drops drops={health.drops} />}
        <TechnicalAccess camera={camera} firewall={health?.firewall ?? []} />
      </div>
    </div>
    </div>
  );
}

function uptimeTone(value: number) {
  return value >= 100 ? 'ok' : value < 90 ? 'danger' : 'warning';
}

function Uptime({ values }: { values: number[] }) {
  const today = Date.parse(`${todayIso()}T12:00:00`);
  const days = values.map((value, i) => {
    const iso = new Date(today - (values.length - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { value, label: formatDate(iso) };
  });
  const average = values.length ? values.reduce((t, v) => t + v, 0) / values.length : 0;
  const below = days.filter(d => d.value < 100);
  const summary = `Disponibilidade nos últimos ${values.length} dias: média de ${percent(average)}. ` +
    (below.length ? `${below.length} ${below.length === 1 ? 'dia' : 'dias'} abaixo de 100%: ${below.map(d => `${d.label} (${percent(d.value)})`).join(', ')}.` : 'Todos os dias em 100%.');
  return (
    <Card title={`Disponibilidade · últimos ${values.length} dias`} action={<strong className={cx('op-cd-uptime-avg', `is-${uptimeTone(average)}`)}>{percent(average)}</strong>}>
      <div className="op-cd-uptime" role="img" aria-label={summary}>
        {days.map(d => <span key={d.label} className={`is-${uptimeTone(d.value)}`} title={`${d.label}: ${percent(d.value)}`} />)}
      </div>
      <div className="op-cd-uptime-axis" aria-hidden="true"><span>{days[0]?.label}</span><span>Hoje</span></div>
      <p className="op-cd-legend" aria-hidden="true">
        <span><i className="is-ok" />100%</span><span><i className="is-warning" />Abaixo de 100%</span><span><i className="is-danger" />Abaixo de 90%</span>
      </p>
    </Card>
  );
}

function AlgorithmStates({ camera, health }: { camera: Camera; health: CameraHealth }) {
  const now = referenceNow();
  return (
    <Card title="Algoritmos">
      {health.algorithms.length ? (
        <ul className="op-cd-list">
          {health.algorithms.map(a => {
            const meta = algorithmCatalog[a.key];
            const config = camera.algorithms.find(x => x.key === a.key);
            const chip = a.state === 'receiving'
              ? <Badge tone="success">Recebendo{a.lastCaptureAt ? ` · há ${elapsed(a.lastCaptureAt, now)}` : ''}</Badge>
              : a.state === 'silent'
                ? <Badge tone="warning">{a.lastCaptureAt ? `Sem captura há ${elapsed(a.lastCaptureAt, now)}` : 'Sem captura'}</Badge>
                : <Badge>Desligado</Badge>;
            return (
              <li key={a.key}>
                <span className="op-cd-list-icon"><Icon name={meta?.icon ?? 'brain'} size={17} /></span>
                <span className="op-cd-list-text"><strong>{meta?.label ?? a.key}</strong>{config?.enabled && <small>{sourceLabels[config.source]}</small>}</span>
                {chip}
              </li>
            );
          })}
        </ul>
      ) : <p className="muted">Nenhum algoritmo configurado nesta câmera.</p>}
    </Card>
  );
}

function Drops({ drops }: { drops: CameraHealth['drops'] }) {
  return (
    <Card title="Quedas e eventos de conexão">
      {drops.length ? (
        <ul className="op-cd-list op-cd-drops">
          {drops.map((d, i) => {
            const ongoing = d.minutes === null && (d.kind === 'lost' || d.kind === 'password');
            return (
              <li key={d.at + i}>
                <span className={cx('op-cd-list-icon', ongoing && 'is-danger')}><Icon name={d.kind === 'restart' ? 'refresh' : d.kind === 'password' ? 'lock' : d.kind === 'restored' ? 'wifi' : 'power'} size={17} /></span>
                <span className="op-cd-list-text"><strong>{dropLabels[d.kind] ?? d.kind}</strong><small>{dateTime(d.at)}{d.by ? ` · ${d.by}` : ''}</small></span>
                {ongoing ? <Badge tone="danger">Em andamento</Badge>
                  : d.minutes !== null ? <span className="op-cd-drop-time">voltou em {duration(d.minutes)}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : <p className="muted">Nenhuma queda nos últimos 30 dias.</p>}
    </Card>
  );
}

interface Revealed { username: string; password: string; verificationCode: string }

/** Endereço com IP ou domínio (RTSP e ONVIF): fica oculto como a senha, até "Mostrar". */
const addressHidden = (c: Camera['connection']) => c.type === 'rtsp' || c.type === 'onvif';
const OCULTO = '•••• (oculto)';
/** Resumo da conexão sem o endereço da câmera: "rtsp://•••• (oculto) · canal 1". */
function maskedSummary(c: Camera['connection']) {
  if (c.type === 'rtsp') return `rtsp://${OCULTO} · canal ${c.channel}`;
  if (c.type === 'onvif') return `ONVIF ${OCULTO}`;
  return connectionSummary(c);
}
const lanText = (camera: Camera) => (camera.lan.host ? `${camera.lan.host}${camera.lan.port ? ':' + camera.lan.port : ''}` : '');

/** Endereço, usuário e senha. Só aparecem com permissão, por 30 s, e cada vez fica no histórico. */
function TechnicalAccess({ camera, firewall }: { camera: Camera; firewall: string[] }) {
  const me = useMyPermissions();
  const canSee = me.can('cameras.credentials');
  const c = camera.connection;
  const hasUser = c.type === 'rtsp' || c.type === 'onvif';
  const hasCode = c.type === 'p2p';
  const lan = lanText(camera);
  return (
    <Card title="Acesso técnico">
      <dl className="op-definitions op-cd-access">
        {canSee && (hasUser || hasCode) ? <SecretFields key={camera.id} camera={camera} /> : <>
          <div><dt>Endereço</dt><dd className="mono">{maskedSummary(c)}</dd></div>
          <div><dt>Caminho</dt><dd>{connectionTypes[c.type].label}</dd></div>
          {lan && <div><dt>Rede local</dt><dd className="mono">{OCULTO}</dd></div>}
        </>}
      </dl>
      {!canSee && (hasUser || hasCode) && <p className="op-cd-note"><Icon name="lock" size={15} />Endereço, usuário e senha: só administradores e técnicos do integrador veem.</p>}
      {c.type === 'push' && <p className="op-cd-note"><Icon name="info" size={15} />A câmera envia o vídeo: o endereço e a chave de envio são gerados pela NUVMI no cadastro.</p>}
      <TechGuides type={c.type} firewall={firewall} />
    </Card>
  );
}

function SecretFields({ camera }: { camera: Camera }) {
  const { revealSecrets } = useCameraActions();
  const { sensitive } = useAuditActions();
  const { toast } = useFeedback();
  // O endereço RTSP revelado vira um registro "dados sensíveis" (só a primeira vez nesta visita).
  const rtspLogged = useRef(false);
  // Os valores ficam só neste estado (nada de cache, nada de console) e somem sozinhos.
  const [shown, setShown] = useState<Revealed | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setInterval(() => setLeft(n => Math.max(0, n - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [shown]);
  // Passados os 30 s, os valores saem da tela (e da memória do componente).
  useEffect(() => { if (shown && left <= 0) setShown(null); }, [shown, left]);
  const c = camera.connection;
  const isP2p = c.type === 'p2p';
  const stored = c.type === 'p2p' ? c.verificationSet : c.type === 'rtsp' || c.type === 'onvif' ? c.passwordSet : false;
  const lan = lanText(camera);
  const hide = () => { setShown(null); setLeft(0); };
  async function reveal() {
    setBusy(true);
    try {
      const r = await revealSecrets(camera.id);
      if (!alive.current) return;
      setShown({ username: r.username, password: r.password, verificationCode: r.verificationCode });
      setLeft(REVEAL_SECONDS);
      if (c.type === 'rtsp' && !rtspLogged.current) {
        rtspLogged.current = true;
        sensitive('camera.rtsp.view', camera.id).catch(() => { rtspLogged.current = false; });
      }
    } catch (error) {
      toast(error instanceof ApiError && error.status === 403 ? 'Você não tem permissão para ver as credenciais desta câmera.' : 'Não foi possível mostrar as credenciais. Tente novamente.', 'danger');
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  const mask = <span className="op-cd-mask" aria-label="Oculto">••••••</span>;
  const value = (text: string) => <span className="mono op-cd-secret">{text || '—'}</span>;
  // O endereço (com IP) só aparece junto com o usuário e a senha, depois de "Mostrar".
  const address = shown || !addressHidden(c) ? connectionSummary(c) : maskedSummary(c);
  return <>
    <div><dt>Endereço</dt><dd className={cx('mono', shown && addressHidden(c) && 'op-cd-secret')}>{address}</dd></div>
    <div><dt>Caminho</dt><dd>{connectionTypes[c.type].label}</dd></div>
    {lan && <div><dt>Rede local</dt><dd>{shown ? value(lan) : <span className="mono">{OCULTO}</span>}</dd></div>}
    {!isP2p && <div><dt>Usuário</dt><dd>{shown ? value(shown.username) : mask}</dd></div>}
    <div><dt>{isP2p ? 'Código de verificação' : 'Senha'}</dt><dd>{!stored ? <span className="muted">Não informada</span> : shown ? value(isP2p ? shown.verificationCode : shown.password) : mask}</dd></div>
    <div className="op-cd-reveal">
      <dt className="sr-only">Credenciais</dt>
      <dd>
        {shown ? <>
          <Button onClick={hide} icon="eyeoff">Ocultar</Button>
          <span className="op-cd-countdown" aria-live="polite">Some em {left} s</span>
        </> : <Button onClick={reveal} icon="eye" disabled={busy}>Mostrar (fica registrado no histórico)</Button>}
      </dd>
    </div>
  </>;
}

const guideOrder: ConnectionType[] = ['rtsp', 'p2p', 'onvif', 'push'];
const guideText: Record<ConnectionType, string> = {
  rtsp: 'Libere no roteador a porta RTSP da câmera (normalmente 554) apontando para o IP local dela, e só para os IPs da NUVMI acima. Confira se o fluxo principal e o secundário estão ligados na câmera.',
  p2p: 'Ative a nuvem do fabricante na câmera (Hik-Connect, Intelbras Cloud ou similar) e confira se ela aparece online no aplicativo do fabricante. Não é preciso abrir porta.',
  onvif: 'Ative o ONVIF na câmera e crie um usuário ONVIF. Libere a porta ONVIF (normalmente 80) e a porta RTSP para os IPs da NUVMI acima.',
  push: 'Configure na câmera o envio por RTMP (vídeo) ou FTP (capturas de placa) com o endereço e a chave gerados pela NUVMI. A saída para a internet precisa estar liberada.'
};

function TechGuides({ type, firewall }: { type: ConnectionType; firewall: string[] }) {
  const order = [type, ...guideOrder.filter(t => t !== type)];
  return (
    <details className="op-cd-guides">
      <summary><span><Icon name="tool" size={17} />Guias para o técnico</span><Icon name="chevron" size={18} /></summary>
      <div className="op-cd-guides-body">
        <p className="op-cd-guide-title">IPs para liberar no firewall</p>
        {firewall.length
          ? <ul className="op-cd-ips">{firewall.map(ip => <li key={ip} className="mono">{ip}</li>)}</ul>
          : <p className="muted">Os IPs aparecem aqui com a câmera ativa (o servidor de vídeo é escolhido ao ativar).</p>}
        <ul className="op-cd-guide-list">
          {order.map(t => (
            <li key={t}>
              <strong>{connectionTypes[t].label}{t === type && <> <Badge tone="info">Esta câmera</Badge></>}</strong>
              <p>{guideText[t]}</p>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/* ---------- Configuração ---------- */

const yesNo = (v: boolean) => (v ? 'Sim' : 'Não');

function ConfigTab({ camera }: { camera: Camera }) {
  const { data: groups } = useCollection('groups');
  const mine = groups.filter(g => g.cameraIds.includes(camera.id));
  const c = camera.connection;
  const rec = camera.recordingConfig;
  const a = camera.address;
  const street = [a.street, a.number].filter(Boolean).join(', ');
  const address = [street, a.district, a.city, a.cep && `CEP ${a.cep}`].filter(Boolean).join(' · ');
  const publicOn = publicSystemCatalog.filter(s => camera.publicSystems?.[s.id]);
  const lan = lanText(camera);
  const canSee = useMyPermissions().can('cameras.credentials');
  const hiddenNote = <small className="op-cd-hidden-note">{canSee ? 'Para ver, use "Mostrar" em Saúde › Acesso técnico.' : 'Só administradores e técnicos do integrador veem.'}</small>;
  return (
    <div className="op-cd-config">
      <Card title="Identificação">
        <DefinitionList fields={[
          ['Nome', camera.name], ['Unidade', camera.unit], ['Local', camera.location],
          ['Tipo', cameraModes[camera.mode]?.label ?? camera.mode], ['Referência', camera.reference], ['Número de série', camera.serial],
          ['Observações', camera.notes]
        ]} />
      </Card>
      <Card title="Conexão">
        <DefinitionList fields={[
          ['Caminho', connectionTypes[c.type].label], ['Endereço', addressHidden(c) ? <><span className="mono">{maskedSummary(c)}</span>{hiddenNote}</> : <span className="mono">{connectionSummary(c)}</span>],
          ['Fabricante e modelo', camera.model && camera.model.startsWith(camera.manufacturer) ? camera.model : [camera.manufacturer, camera.model].filter(Boolean).join(' · ')],
          ['Fuso horário', timezones.find(t => t.value === camera.timezone)?.label ?? camera.timezone],
          ['Áudio, PTZ e alarme', `Áudio: ${yesNo(camera.audio)} · PTZ: ${yesNo(camera.ptz)} · Alarme: ${yesNo(camera.alarm)}`],
          ['Qualidade do ao vivo', camera.liveQuality === 'main' ? 'Fluxo principal' : 'Fluxo secundário (mais leve)'],
          ['Rede local', lan ? <><span className="mono">{OCULTO}</span>{hiddenNote}</> : camera.lan.customUrl ? 'Link personalizado' : ''],
          ['Servidor de vídeo', camera.videoServer ? `${camera.videoServer.name} · ${camera.videoServer.region} (escolhido automaticamente)` : 'Escolhido automaticamente ao ativar']
        ]} />
      </Card>
      <Card title="Gravação">
        <DefinitionList fields={[
          ['Modo', recordingModes[rec.mode]?.label ?? rec.mode],
          ...(rec.mode !== 'off' ? [
            ['Dias guardados', <>{camera.retention} {camera.retention === 1 ? 'dia' : 'dias'}{camera.retentionRequested ? <small className="hc-ret-inline">Pedido de {camera.retentionRequested} dias aguardando aprovação</small> : null}</>],
            ['Qualidade', rec.quality === 'main' ? 'Fluxo principal' : 'Fluxo secundário'],
            ['Agenda', describeSchedule(rec.schedule)]
          ] as Array<[string, ReactNode]> : [])
        ]} />
      </Card>
      <Card title="Localização">
        <DefinitionList fields={[
          ['Endereço', address], ['Coordenadas', hasLocation(camera) && (camera.lat || camera.lng) ? `${Number(camera.lat).toFixed(5)}, ${Number(camera.lng).toFixed(5)}` : ''],
          ['Região', camera.region], ['Ponto', camera.point],
          ['Direção', a.heading !== null && a.heading !== undefined ? `${a.heading}° (0° = norte)` : '']
        ]} />
      </Card>
      <Card title="Acesso">
        <DefinitionList fields={[
          ['Grupos', mine.length ? mine.map(g => `${g.name}${g.visibility === 'private' ? ' (privado)' : ''}`).join(', ') : 'Nenhum grupo'],
          ['Mosaico padrão', camera.defaultMosaic ? 'Entra no mosaico padrão da empresa' : 'Fora do mosaico padrão']
        ]} />
      </Card>
      <Card title="Integrações">
        <p className="op-cd-subtitle">Botões de ação</p>
        {camera.actions.length ? (
          <ul className="op-cd-list op-cd-actions">
            {camera.actions.map(act => (
              <li key={act.id}>
                <span className="op-cd-list-text">
                  <strong>{act.name}</strong>
                  <small><Badge tone="info">{act.method}</Badge> <span className="mono">{act.url}</span></small>
                  {act.headerNames.length > 0 && <small>Cabeçalhos: {act.headerNames.join(', ')} (valores guardados no servidor)</small>}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Nenhum botão de ação.</p>}
        <p className="op-cd-subtitle">Sistemas públicos</p>
        {publicOn.length
          ? <p className="op-cd-badges">{publicOn.map(s => <Badge key={s.id} tone="info">{s.label}</Badge>)}</p>
          : <p className="muted">Não envia imagens a sistemas públicos.</p>}
      </Card>
    </div>
  );
}

/* ---------- Inteligência ---------- */

function IntelligenceTab({ camera }: { camera: Camera }) {
  const { data: companies } = useCollection('companies');
  const { data: plans } = useCollection('plans');
  const { data: health } = useCameraHealth(camera.status === 'draft' ? undefined : camera.id);
  const company = companies.find(x => x.id === camera.companyId);
  const plan = plans.find(p => p.id === company?.planId) ?? null;
  const outOfPlan = plan ? planImpact(camera, plan, []).outOfPlan : [];
  const now = referenceNow();
  return (
    <div className="section-stack">
      <HealthChecksCard camera={camera} />
      <h2 className="hc-section-title">Algoritmos</h2>
      {!plan && <div className="callout callout-info"><Icon name="info" size={18} /><p>A empresa desta câmera ainda não tem plano. Os algoritmos ligados só funcionam depois que um plano os liberar.</p></div>}
      <div className="op-cd-algos">
        {camera.algorithms.map(alg => {
          const meta = algorithmCatalog[alg.key];
          const state = health?.algorithms.find(x => x.key === alg.key);
          const out = outOfPlan.includes(alg.key);
          return (
            <article key={alg.key} className={cx('card op-cd-algo', !alg.enabled && 'is-off')}>
              <header>
                <span className="op-cd-list-icon"><Icon name={meta.icon} size={18} /></span>
                <h2>{meta.label}</h2>
                {alg.enabled ? <Badge tone="success">Ligado</Badge> : <Badge>Desligado</Badge>}
              </header>
              {out && plan && <p className="op-cd-plan"><Badge tone="warning">Fora do plano {plan.name}</Badge> <small>Não funciona nem é cobrado até o plano liberar.</small></p>}
              {alg.enabled ? (
                <DefinitionList fields={[
                  ['Origem', sourceLabels[alg.source]],
                  ['Registros', `${alg.recordsDays} dias`],
                  ['Imagens', alg.imagesDays ? `${alg.imagesDays} dias` : 'Não guarda'],
                  ...(alg.key === 'plates' ? [['Faixa ou sentido', alg.lane || '']] as Array<[string, ReactNode]> : []),
                  ['Aviso de saúde', alg.health.noCaptureMinutes > 0 ? `Sem capturas por ${duration(alg.health.noCaptureMinutes)} · ${describeSchedule(alg.health.schedule)}` : 'Sem aviso'],
                  ...(state && state.state !== 'off' ? [['Agora', state.state === 'receiving'
                    ? `Recebendo${state.lastCaptureAt ? ` · há ${elapsed(state.lastCaptureAt, now)}` : ''}`
                    : `Sem captura${state.lastCaptureAt ? ` há ${elapsed(state.lastCaptureAt, now)}` : ''}`]] as Array<[string, ReactNode]> : [])
                ]} />
              ) : <p className="muted">Não está em uso nesta câmera.</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Histórico ---------- */

function HistoryTab({ camera }: { camera: Camera }) {
  return (
    <div className="at-history">
      <HealthTimeline camera={camera} />
      <Card title="Histórico da câmera" className="op-cd-history">
        <p className="at-note"><Icon name="info" size={14} /><span>Alterações, quem viu as credenciais e quem assistiu ao vídeo desta câmera (ao vivo e gravação).</span></p>
        <ActivityFeed filter={{ targetId: camera.id }} footer label={`Histórico de ${camera.name}`}
          emptyText="Cadastro, alterações, reinícios, quem viu as credenciais e quem assistiu ao vídeo desta câmera aparecem aqui." />
      </Card>
      <CameraGrants camera={camera} />
    </div>
  );
}

const grantStateLabel = { active: ['Ativo', 'success'], expired: ['Expirado', 'neutral'], revoked: ['Revogado', 'danger'], none: ['—', 'neutral'] } as const;

/** Acessos liberados a quem é de fora (pedidos aprovados), com revogar para quem decide. */
function CameraGrants({ camera }: { camera: Camera }) {
  const { data: requests, isLoading } = useCollection('accessRequests');
  const { data: groups } = useCollection('groups');
  const decider = useDecider();
  const { revoke } = useRequestActions();
  const { confirm, toast } = useFeedback();
  const now = nowIso();
  const grants = grantsForCamera(requests, camera.id)
    .sort((a, b) => Number(grantState(b, now) === 'active') - Number(grantState(a, now) === 'active') || Date.parse(b.decision?.at ?? b.createdAt) - Date.parse(a.decision?.at ?? a.createdAt));
  const ask = (id: string, org: string) => confirm({
    title: 'Revogar este acesso?', label: 'Revogar', danger: true,
    body: `${org} deixa de ver ${camera.name} na hora, mesmo antes do prazo. Fica no registro de atividades.`,
    async onConfirm() {
      try { await revoke(id); toast('Acesso revogado.', 'success'); }
      catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível revogar.', 'danger'); }
    }
  });
  return (
    <Card title="Acessos concedidos">
      {isLoading ? <Loading /> : grants.length ? (
        <ul className="at-grants">
          {grants.map(r => {
            const state = grantState(r, now);
            const [label, tone] = grantStateLabel[state];
            const d = r.decision!;
            const canRevoke = state === 'active' && !!decider && canDecide(r, decider, groups);
            return (
              <li key={r.id} className="at-grant">
                <div>
                  <div className="at-grant-head"><strong>{r.requester.organization || r.requester.name}</strong><Badge tone={tone}>{label}</Badge></div>
                  <div className="at-grant-facts">
                    <span>Liberado: <b>{d.granted.map(m => modeLabels[m]).join(', ') || '—'}</b></span>
                    {r.period && <span>Período: <b>{brDateTime(r.period.start)} – {brDateTime(r.period.end)}</b></span>}
                    <span>{state === 'revoked' && r.revoked ? <>Revogado em <b>{brDateTime(r.revoked.at)}</b></> : d.accessUntil ? <>Até <b>{brDateTime(d.accessUntil)}</b></> : <b>Até revogar</b>}</span>
                  </div>
                </div>
                <div className="at-grant-actions">
                  <Link className="link" to={`/solicitacoes?pedido=${encodeURIComponent(r.id)}`}>{r.number}</Link>
                  {canRevoke && <Button variant="danger" icon="x" onClick={() => ask(r.id, r.requester.organization || r.requester.name)}>Revogar</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="muted">Ninguém de fora recebeu acesso a esta câmera.</p>}
    </Card>
  );
}

/** Dias acima do plano pedidos por alguém da empresa: só valem depois que o parceiro (ou a NUVMI) aprovar. */
function RetentionPending({ camera }: { camera: Camera }) {
  const { data: requests } = useCollection('accessRequests');
  const pending = requests.find(r => r.kind === 'retention' && r.status === 'pending' && r.cameraIds[0] === camera.id);
  const days = camera.retentionRequested ?? 0;
  return (
    <div className="callout callout-info hc-retention" role="note">
      <Icon name="harddrive" size={18} />
      <p><strong>Pedido de {days} dias aguardando aprovação.</strong> Passa do plano e depende do parceiro (ou da NUVMI). Até a aprovação, a câmera guarda {camera.retention} {camera.retention === 1 ? 'dia' : 'dias'}.</p>
      {pending && <Link className="link" to={`/solicitacoes?pedido=${encodeURIComponent(pending.id)}`}>Ver pedido {pending.number}</Link>}
    </div>
  );
}
