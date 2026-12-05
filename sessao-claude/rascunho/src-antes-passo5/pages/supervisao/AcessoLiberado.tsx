// /acesso-liberado/:id — o que foi liberado para quem pediu: só aquelas câmeras, aquele período e aquele prazo.
// Cada câmera tem um player de gravação preso ao período; o que é assistido entra no Registro de atividades.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { usePlaybackSource, useLiveSource, useWatchTracking, useGrant } from '../../api/hooks';
import type { AccessRequest } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { VideoNotice, VideoSurface } from '../../components/VideoPlayer';
import { brClock, brDateTime } from '../../lib/dates';
import { grantAllows, grantState, modeLabels } from '../../lib/requests';
import { Facts, whoText, fullDateTime, isDemo, periodText, useNow } from './requests/shared';

export function GrantPage() {
  const { id } = useParams();
  const { data, isLoading, error } = useGrant(id);
  const now = useNow(15_000);

  if (isLoading) return <><PageHeader title="Acesso liberado" /><Loading /></>;
  if (error || !data) return (
    <>
      <PageHeader title="Acesso liberado" />
      <EmptyState title="Não foi possível abrir este acesso" description={error instanceof Error ? error.message : 'Pedido não encontrado.'} />
    </>
  );

  const r = data.request, d = r.decision;
  const state = grantState(r, now);
  const stateBadge = state === 'active' ? <Badge tone="success">Ativo</Badge>
    : state === 'expired' ? <Badge tone="warning">Acesso expirado</Badge>
      : state === 'revoked' ? <Badge tone="danger">Acesso revogado</Badge> : <Badge tone="neutral">Sem acesso às câmeras</Badge>;

  return (
    <div className="sl-grant">
      <PageHeader eyebrow={`Pedido nº ${r.number}`} title="Acesso liberado"
        description="Só estas câmeras e este período. Tudo o que você assistir entra no Registro de atividades da empresa." />
      {state !== 'active' && (
        <div className="callout callout-warning sl-grant-off" role="status">
          <Icon name="lock" />
          <span><strong>{state === 'expired' ? 'Acesso expirado.' : state === 'revoked' ? 'Acesso revogado.' : 'Este pedido não liberou acesso às câmeras.'}</strong>{' '}
            {state === 'revoked' && r.revoked ? `${r.revoked.byName} revogou em ${fullDateTime(r.revoked.at)}. ` : ''}
            Nenhuma câmera pode ser aberta. Se ainda precisar, faça um novo pedido.</span>
        </div>
      )}
      <div className="sl-grant-layout">
        <Card title="Resumo" action={stateBadge} className="sl-grant-summary">
          <Facts items={[
            ['Pedido', whoText(r)],
            ['Motivo', r.reason],
            !!d && ['Quem liberou', `${d.byName} · ${fullDateTime(d.at)}`],
            !!d && d.outcome === 'access' && ['Até quando', d.accessUntil ? fullDateTime(d.accessUntil) : 'Até ser revogado'],
            !!d && d.outcome === 'access' && ['O que foi liberado', d.granted.map(m => modeLabels[m]).join(', ')],
            !!r.period && ['Período', `${brDateTime(r.period.start)} até ${brDateTime(r.period.end)}`],
            !!d?.note && ['Recado', d.note]
          ]} />
        </Card>
        <div className="sl-grant-cams">
          {data.cameras.map(c => <GrantCamera key={c.id} r={r} cam={c} now={now} />)}
          {!data.cameras.length && <EmptyState title="Sem câmeras" description="Nenhuma câmera deste pedido está disponível." />}
        </div>
      </div>
    </div>
  );
}

function GrantCamera({ r, cam, now }: { r: AccessRequest; cam: { id: string; name: string; location: string }; now: string }) {
  const { toast } = useFeedback();
  const demo = isDemo();
  const period = r.period;
  const total = period ? Math.max(1, Math.round((Date.parse(period.end) - Date.parse(period.start)) / 1000)) : 0;
  const [offset, setOffset] = useState(0);
  const [base, setBase] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<'recording' | 'live'>('recording');
  const at = period ? new Date(Date.parse(period.start) + offset * 1000).toISOString() : now;
  const rec = grantAllows(r, cam.id, 'recording', now, at);
  const live = grantAllows(r, cam.id, 'live', now);
  const down = grantAllows(r, cam.id, 'download', now);
  const canRec = rec.ok && !!period;
  const showing = mode === 'live' ? live.ok : canRec;
  const active = grantState(r, now) === 'active';

  const { data: recSource } = usePlaybackSource(canRec && mode === 'recording' ? cam.id : undefined, period ? new Date(Date.parse(period.start) + base * 1000).toISOString() : '');
  const { data: liveSource } = useLiveSource(live.ok && mode === 'live' ? cam.id : undefined, 'main');
  useWatchTracking(cam.id, 'recording', canRec && mode === 'recording' && playing, at, r.id);
  useWatchTracking(cam.id, 'live', live.ok && mode === 'live', undefined, r.id);

  // Acesso revogado ou vencido: para na hora.
  useEffect(() => { if (!rec.ok && !live.ok) setPlaying(false); }, [rec.ok, live.ok]);
  useEffect(() => {
    if (!playing || mode !== 'recording') return;
    const t = window.setInterval(() => setOffset(o => { if (o + 1 >= total) { setPlaying(false); return total; } return o + 1; }), 1000);
    return () => window.clearInterval(t);
  }, [playing, mode, total]);

  const seek = (v: number) => { const n = Math.max(0, Math.min(total, Math.round(v))); setOffset(n); setBase(n); };
  const download = () => toast(demo
    ? 'Na versão integrada, o servidor gera o arquivo do período com protocolo e código de integridade. Na demonstração nada é baixado.'
    : 'O servidor está gerando o arquivo com protocolo. Você recebe o link quando ficar pronto.', 'info');

  const blocked = mode === 'live' ? live.reason : !period ? 'Este pedido não tem período de gravação.' : rec.reason;

  return (
    <section className="card sl-grant-cam" aria-label={`Câmera ${cam.name}`}>
      <div className="card-body">
        <div className="sl-grant-cam-head">
          <div><h2 className="card-title">{cam.name}</h2><span className="muted small">{cam.location}</span></div>
          <div className="segmented" role="group" aria-label={`O que ver em ${cam.name}`}>
            <button type="button" className={mode === 'recording' ? 'active' : ''} aria-pressed={mode === 'recording'} onClick={() => setMode('recording')}>Gravação</button>
            <button type="button" className={mode === 'live' ? 'active' : ''} aria-pressed={mode === 'live'} disabled={!live.ok} title={live.ok ? undefined : live.reason}
              onClick={() => { setPlaying(false); setMode('live'); }}>Ao vivo</button>
          </div>
        </div>
        <div className="camera-tile sl-grant-video">
          <div className={`camera-frame${showing ? '' : ' unavailable'}`}>
            {showing && <VideoSurface source={mode === 'live' ? liveSource : recSource} label={cam.name} />}
            {showing && <div className="camera-top"><span className="camera-live"><span />{mode === 'live' ? 'AO VIVO' : 'GRAVAÇÃO'}{demo ? ' · EXEMPLO' : ''}</span></div>}
            {showing && mode === 'recording' && <div className="camera-bottom"><span className="mono">{brDateTime(at)}</span></div>}
            {showing && demo && <span className="camera-demo-label">CENA ILUSTRATIVA</span>}
            {!showing && <VideoNotice icon="lock" title={mode === 'live' ? 'Ao vivo bloqueado' : 'Sem acesso'} detail={blocked} />}
          </div>
        </div>
        {active && mode === 'recording' && period && (
          <div className="sl-seek">
            <Button variant="secondary" icon={playing ? 'pause' : 'play'} className="btn-sm" disabled={!canRec}
              onClick={() => { if (offset >= total) seek(0); setPlaying(p => !p); }} aria-label={playing ? 'Pausar' : 'Assistir'}>{playing ? 'Pausar' : 'Assistir'}</Button>
            <span className="mono sl-seek-time">{brClock(period.start)}</span>
            <input type="range" min={0} max={total} step={1} value={offset} disabled={!canRec} onChange={e => seek(Number(e.target.value))}
              aria-label="Posição dentro do período liberado" aria-valuetext={brDateTime(at)} />
            <span className="mono sl-seek-time">{brClock(period.end)}</span>
          </div>
        )}
        {active && <div className="sl-grant-rules">
          {!live.ok && rec.ok && <p><Icon name="info" size={14} />{live.reason}</p>}
          {mode === 'recording' && period && <p><Icon name="clock" size={14} />Só dá para ver {periodText(period)}.</p>}
          <div className="sl-grant-down">
            <Button icon="download" className="btn-sm" disabled={!down.ok} onClick={download}>Baixar o período</Button>
            {!down.ok && <span className="muted small">{down.reason}</span>}
          </div>
        </div>}
      </div>
    </section>
  );
}
