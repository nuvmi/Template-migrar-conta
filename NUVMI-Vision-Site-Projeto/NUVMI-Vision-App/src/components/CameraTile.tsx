// Bloco de câmera (miniatura, mosaico, ao vivo). Mesma marcação de ui.camera() da demonstração,
// com o vídeo real no lugar da imagem ilustrativa quando a fonte de dados é o servidor.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { useLiveSource, useWatchTracking } from '../api/hooks';
import type { Camera, StreamQuality } from '../api/types';
import { cx } from '../lib/core';
import { EmptyState, Icon } from './ui';
import { VideoNotice, VideoSurface, type PlayerState } from './VideoPlayer';

export interface CameraTileProps {
  camera: Camera | null | undefined;
  /** Mostra a caixa de detecção de exemplo. */
  detection?: boolean;
  /** false = rótulo "Gravação · exemplo" no lugar do status. */
  live?: boolean;
  /** Sem a linha de nome e unidade embaixo. */
  compact?: boolean;
  /** false = não é link para a tela Ao vivo. */
  link?: boolean;
  quality?: StreamQuality;
  className?: string;
}

const DEMO_TIMESTAMP = '01/12/2026 15:42:08';

export function useClock(enabled: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [enabled]);
  return now;
}

export function formatTimestamp(date: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

export function CameraTile({ camera: c, detection, live, compact, link = true, quality = 'sub', className }: CameraTileProps) {
  const isMock = api.mode === 'mock';
  const { data: source } = useLiveSource(c?.status === 'online' ? c.id : undefined, quality);
  const [player, setPlayer] = useState<{ state: PlayerState; message?: string }>({ state: 'connecting' });
  const now = useClock(!isMock);
  // Registro de atividades: ver o ao vivo é uma sessão de vídeo (o servidor junta num só registro).
  useWatchTracking(c?.status === 'online' && live !== false ? c.id : undefined, 'live', true);
  if (!c) return <EmptyState title="Câmera não encontrada" description="Escolha outra câmera para continuar." />;

  const ok = c.status === 'online', status = ok ? 'Online' : c.status === 'offline' ? 'Offline' : c.status === 'draft' ? 'Rascunho' : 'Com erro';
  const streamProblem = ok && !isMock && (source?.kind === 'unavailable' ? source.reason : player.state === 'error' ? player.message : null);
  const inner = (
    <>
      <div className={cx('camera-frame', !ok && 'unavailable')}>
        {ok
          ? <VideoSurface source={source} label={c.name} onStateChange={(state, message) => setPlayer({ state, message })} />
          : <div className={`camera-scene scene-${Number(c.scene) % 4}`} role="img" aria-label={`Imagem ilustrativa: ${c.name}`} />}
        <div className="camera-top">
          <span className={cx('camera-live', !ok && 'camera-live-off')}><span />{live === false ? 'Gravação · exemplo' : status}</span>
          <span className="camera-resolution">HD</span>
        </div>
        {ok
          ? (streamProblem ? <VideoNotice icon="wifi" title="Sem vídeo" detail={String(streamProblem)} /> : detection && <span className="detection-box"><span>Veículo · 99%</span></span>)
          : <VideoNotice icon={c.status === 'error' ? 'alert' : 'wifi'} title={status} detail={c.status === 'error' ? 'Verifique a configuração' : 'Aguardando reconexão'} />}
        <div className="camera-bottom"><span className="mono">{isMock ? DEMO_TIMESTAMP : formatTimestamp(now)}</span><Icon name="maximize" size={15} /></div>
        {isMock && <span className="camera-demo-label">CENA ILUSTRATIVA</span>}
      </div>
      {!compact && <div className="camera-meta"><div><strong>{c.name}</strong><span>{c.unit}</span></div><Icon name="more" size={18} /></div>}
    </>
  );
  const cls = cx('camera-tile', compact && 'compact', className);
  return link === false
    ? <div className={cls}>{inner}</div>
    : <Link className={cls} to={`/ao-vivo?camera=${encodeURIComponent(c.id)}`}>{inner}</Link>;
}
