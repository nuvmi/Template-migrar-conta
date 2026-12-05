// Peças dos servidores de vídeo: barra fina de uso, selo de estado, recado do servidor e o cartão da lista.
// Regra de ouro: quando o dado não chega, a tela mostra "—" e há quanto tempo está sem dados. Nunca 0%.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Camera, VideoServerInfo } from '../../../api/types';
import { Badge, Icon } from '../../../components/ui';
import { nowIso } from '../../../lib/dates';
import {
  clockBr, diskFullInDays, freeSlots, guaranteedDays, isStale, serverAdvice, serverCameraCount, serverState, staleText
} from '../../../lib/health';

export const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const integer = new Intl.NumberFormat('pt-BR');
export const DASH = '—';

export const serverPath = (id: string, tab?: string) => `/servidores/${encodeURIComponent(id)}${tab ? `?aba=${tab}` : ''}`;

/** Relógio da tela: refaz a conta de "Sem dados há X min" a cada 15 s. */
export function useNow(every = 15_000) {
  const [now, setNow] = useState(nowIso);
  useEffect(() => {
    const t = window.setInterval(() => setNow(nowIso()), every);
    return () => window.clearInterval(t);
  }, [every]);
  return now;
}

/** Tudo o que o cartão e o detalhe mostram sobre um servidor, já calculado. */
export function serverFacts(s: VideoServerInfo, all: VideoServerInfo[], cameras: Camera[], now: string) {
  const count = serverCameraCount(s, cameras);
  const stale = isStale(s, now);
  const full = stale ? null : diskFullInDays(s);
  return {
    count,
    stale,
    state: serverState(s, now),
    advice: serverAdvice(s, all, cameras, now),
    slots: freeSlots(s, count),
    days: guaranteedDays(s, count),
    full: full !== null && full < 30 ? full : null,
    lastClock: clockBr(s.lastDataAt)
  };
}

export function StateBadge({ server, now }: { server: VideoServerInfo; now: string }) {
  const state = serverState(server, now);
  if (state === 'stale') return <Badge tone="danger">{staleText(server, now)}</Badge>;
  if (state === 'warning') return <Badge tone="warning">Atenção</Badge>;
  return <Badge tone="success">Operando</Badge>;
}

const level = (pct: number, warnAt: number) => (pct >= 90 ? 'danger' : pct >= warnAt ? 'warning' : 'ok');

/** Linha "Processador ▬▬▬── 41%". Sem dado: trilho tracejado e "—". */
export function Meter({ label, pct, warnAt = 80, marker, note }: { label: string; pct: number | null; warnAt?: number; marker?: number; note?: string }) {
  const known = pct !== null;
  return (
    <div className={`sv-meter${known ? '' : ' is-unknown'}`}>
      <span className="sv-meter-label">{label}</span>
      <span className="sv-meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={known ? pct : undefined} aria-valuetext={known ? `${pct}%` : 'sem dados'}>
        {known && <span className={`sv-meter-fill is-${level(pct, warnAt)}`} style={{ '--sv-pct': `${Math.min(100, Math.max(0, pct))}%` } as CSSProperties} />}
        {marker !== undefined && <span className="sv-meter-marker" style={{ '--sv-pct': `${marker}%` } as CSSProperties} title={`Limite de aviso: ${marker}%`} />}
      </span>
      <span className="sv-meter-value">{known ? `${pct}%` : DASH}</span>
      {note && <small className="sv-meter-note">{note}</small>}
    </div>
  );
}

/** Recado do servidor (previsão de disco cheio, sem dados, folga). */
export function Advice({ tone, children, action }: { tone: 'warning' | 'danger' | 'success' | 'info'; children: ReactNode; action?: ReactNode }) {
  const icon = tone === 'success' ? 'checkCircle' : tone === 'info' ? 'info' : 'alert';
  return (
    <div className={`sv-advice is-${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon name={icon} size={16} />
      <p>{children}{action && <> {action}</>}</p>
    </div>
  );
}

/** Número grande com legenda ("30 dias · gravação garantida"). */
export function Figure({ value, label, muted }: { value: ReactNode; label: ReactNode; muted?: boolean }) {
  return <div className={`sv-figure${muted ? ' is-muted' : ''}`}><strong>{value}</strong><span>{label}</span></div>;
}

export const daysText = (n: number | null) => (n === null ? DASH : `${integer.format(n)} ${n === 1 ? 'dia' : 'dias'}`);

/** Cartão de um servidor na lista. O cartão inteiro abre o detalhe. */
export function ServerCard({ server, all, cameras, now, threshold }: { server: VideoServerInfo; all: VideoServerInfo[]; cameras: Camera[]; now: string; threshold: number }) {
  const f = serverFacts(server, all, cameras, now);
  const v = (pct: number | null) => (f.stale ? null : pct);
  const usage = Math.round((f.count / server.cameraLimit) * 100);
  return (
    <article className={`sv-card is-${f.state}`}>
      <header className="sv-card-head">
        <div className="sv-card-title">
          <h2><Link to={serverPath(server.id)} className="sv-card-link">{server.name}</Link></h2>
          <p>{server.region}{server.ownerResellerId ? ' · servidor do parceiro' : ''}</p>
        </div>
        <StateBadge server={server} now={now} />
      </header>

      <div className="sv-card-cams">
        <span><strong>{integer.format(f.count)}</strong> de {integer.format(server.cameraLimit)} câmeras</span>
        <span className="sv-cams-track" aria-hidden="true"><span style={{ '--sv-pct': `${Math.min(100, usage)}%` } as CSSProperties} /></span>
        <small>{f.slots > 0 ? `cabem mais ${integer.format(f.slots)}` : 'sem vaga'}</small>
      </div>

      <div className="sv-meters">
        <Meter label="Processador" pct={v(server.cpuPct)} />
        <Meter label="Memória" pct={v(server.memoryPct)} />
        <Meter label="Disco de vídeo" pct={v(server.diskPct)} warnAt={threshold} />
        <Meter label="Rede de entrada" pct={v(server.networkPct)} />
      </div>
      {f.stale && <p className="sv-stale-note"><Icon name="clock" size={14} />Último dado às {f.lastClock}. Sem número novo desde então.</p>}

      <div className="sv-figures">
        <Figure value={daysText(f.days)} label="gravação garantida" muted={f.stale} />
        <Figure value={`${decimal.format(server.medianGbDay)} GB`} label="por câmera ao dia (mediana)" muted={f.stale} />
      </div>

      {f.full !== null
        ? <Advice tone="warning"><strong>Disco cheio em ~{f.full} {f.full === 1 ? 'dia' : 'dias'}.</strong> {f.advice.text.replace(/^No ritmo atual o disco enche em \d+ dias?\. /, '')}</Advice>
        : <Advice tone={f.advice.tone} action={f.stale ? <Link className="sv-inline-link" to={serverPath(server.id, 'cameras')}>Ver câmeras</Link> : undefined}>{f.advice.text}</Advice>}
    </article>
  );
}
