// Player único para todas as telas de câmera. Recebe uma StreamSource (de api.video.live/playback)
// e escolhe a tecnologia: WebRTC (WHEP), HLS (hls.js ou nativo no Safari), MJPEG, arquivo ou imagem de exemplo.
import { useEffect, useRef, useState } from 'react';
import type { StreamSource } from '../api/types';
import { Icon } from './ui';

export type PlayerState = 'connecting' | 'playing' | 'error';

interface Props {
  source: StreamSource | undefined;
  label: string;
  muted?: boolean;
  /** Avisa quem usa o player quando o estado muda (para mostrar "Conectando…", erro etc.). */
  onStateChange?: (state: PlayerState, message?: string) => void;
}

export function VideoSurface({ source, label, muted = true, onStateChange }: Props) {
  const [failure, setFailure] = useState<string | null>(null);
  const report = useRef(onStateChange);
  report.current = onStateChange;

  useEffect(() => { setFailure(null); }, [source]);

  if (!source) return <div className="camera-scene camera-connecting" role="img" aria-label={`Conectando: ${label}`} />;
  if (source.kind === 'demo') return <div className={`camera-scene scene-${source.scene % 4}`} role="img" aria-label={`Imagem ilustrativa: ${label}`} />;
  if (source.kind === 'unavailable') return <div className="camera-scene camera-connecting" role="img" aria-label={`${label}: ${source.reason}`} />;
  if (failure) return <div className="camera-scene camera-connecting" role="img" aria-label={`${label}: ${failure}`} />;
  if (source.kind === 'mjpeg') {
    return <img className="camera-video" src={source.url} alt={`Ao vivo: ${label}`}
      onLoad={() => report.current?.('playing')} onError={() => { setFailure('Vídeo indisponível'); report.current?.('error', 'Vídeo indisponível'); }} />;
  }
  return <MediaElement source={source} label={label} muted={muted}
    onState={(state, message) => { if (state === 'error') setFailure(message || 'Vídeo indisponível'); report.current?.(state, message); }} />;
}

function MediaElement({ source, label, muted, onState }: {
  source: Extract<StreamSource, { kind: 'webrtc' | 'hls' | 'file' }>; label: string; muted: boolean;
  onState: (state: PlayerState, message?: string) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const stateRef = useRef(onState);
  stateRef.current = onState;

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let cleanup: (() => void) | undefined, cancelled = false;
    const fail = (message: string) => { if (!cancelled) stateRef.current('error', message); };
    const playing = () => { if (!cancelled) stateRef.current('playing'); };
    video.addEventListener('playing', playing);
    stateRef.current('connecting');

    if (source.kind === 'file') {
      video.src = source.url;
      cleanup = () => { video.removeAttribute('src'); video.load(); };
    } else if (source.kind === 'hls') {
      if (video.canPlayType('application/vnd.apple.mpegurl') && !source.headers) {
        video.src = source.url;
        cleanup = () => { video.removeAttribute('src'); video.load(); };
      } else {
        import('hls.js').then(({ default: Hls }) => {
          if (cancelled) return;
          if (!Hls.isSupported()) return fail('Este navegador não reproduz HLS.');
          const hls = new Hls({
            lowLatencyMode: true,
            xhrSetup: xhr => { for (const [k, v] of Object.entries(source.headers || {})) xhr.setRequestHeader(k, v); }
          });
          hls.on(Hls.Events.ERROR, (_event, data) => { if (data.fatal) fail('Falha ao carregar o vídeo.'); });
          hls.loadSource(source.url);
          hls.attachMedia(video);
          cleanup = () => hls.destroy();
        }, () => fail('Não foi possível carregar o player.'));
      }
    } else {
      startWhep(video, source.url, source.headers).then(stop => {
        if (cancelled) stop(); else cleanup = stop;
      }, error => fail(error instanceof Error ? error.message : 'Falha na conexão WebRTC.'));
    }
    video.play().catch(() => { /* autoplay é liberado quando o vídeo chega, porque o player começa sem som */ });

    return () => { cancelled = true; video.removeEventListener('playing', playing); cleanup?.(); };
  }, [source]);

  return <video ref={ref} className="camera-video" muted={muted} autoPlay playsInline aria-label={`Ao vivo: ${label}`} />;
}

/**
 * Cliente WHEP mínimo (WebRTC-HTTP Egress Protocol), padrão usado por servidores como MediaMTX, go2rtc,
 * Janus e outros: envia a oferta SDP por POST e recebe a resposta SDP.
 */
export async function startWhep(video: HTMLVideoElement, url: string, headers: Record<string, string> = {}) {
  const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' });
  pc.addTransceiver('video', { direction: 'recvonly' });
  pc.addTransceiver('audio', { direction: 'recvonly' });
  const stream = new MediaStream();
  pc.ontrack = event => { stream.addTrack(event.track); video.srcObject = stream; };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForIce(pc);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/sdp', ...headers },
    body: pc.localDescription!.sdp
  });
  if (!response.ok) { pc.close(); throw new Error(`O servidor de vídeo recusou a conexão (${response.status}).`); }
  const resource = response.headers.get('Location');
  await pc.setRemoteDescription({ type: 'answer', sdp: await response.text() });

  return () => {
    pc.close();
    video.srcObject = null;
    if (resource) fetch(new URL(resource, url), { method: 'DELETE', headers }).catch(() => {});
  };
}

function waitForIce(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>(resolve => {
    const timer = setTimeout(resolve, 2000);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
    });
  });
}

/** Aviso sobre o vídeo, no mesmo estilo de "câmera offline". */
export function VideoNotice({ icon, title, detail }: { icon: string; title: string; detail: string }) {
  return <div className="camera-unavailable"><Icon name={icon} size={28} /><strong>{title}</strong><span>{detail}</span></div>;
}
