// "Meus cortes" resumido: os 5 cortes mais recentes da câmera, com situação e validade.
import { useState } from 'react';
import { Link } from 'react-router';
import { useClipActions, useFileProgress } from '../../../api/hooks';
import type { Clip } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon } from '../../../components/ui';
import { CLIP_STATUS, canDownload, isExpired } from '../../../lib/clips';
import { brClock, brDate, brDay, todayIso } from '../../../lib/dates';
import { downloadText } from '../../../lib/core';

const period = (clip: Clip) => {
  const day = brDay(clip.start);
  return `${brDate(day).slice(0, 5)} ${brClock(clip.start, true)} → ${brClock(clip.end, true)}`;
};

function validity(clip: Clip, today: string) {
  if (clip.validUntil === null) return 'Manter';
  if (clip.status === 'expired' || isExpired(clip.validUntil, today)) return 'Venceu';
  return 'até ' + brDate(clip.validUntil).slice(0, 5);
}

export function MyClips({ cameraId }: { cameraId: string }) {
  // useFileProgress devolve Clip[] | Timelapse[] no tipo; com 'clips' são sempre cortes.
  const all = useFileProgress('clips').data as Clip[];
  const actions = useClipActions();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState<string | null>(null);
  const today = todayIso();
  const items = all.filter(c => c.cameraIds.includes(cameraId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  const download = async (clip: Clip) => {
    setBusy(clip.id);
    try {
      const file = await actions.download('clips', clip.id);
      if (file.url) window.open(file.url, '_blank', 'noopener');
      else downloadText(file.filename.replace(/\.mp4$/, '.txt'), [
        'Corte de demonstração (sem vídeo de verdade)', `Protocolo: ${clip.protocol}`, `Nome: ${clip.name}`, `Período: ${period(clip)}`,
        ...clip.files.map(f => `SHA-256 ${f.cameraId}: ${f.sha256}`)
      ].join('\r\n'));
      toast(`Download de ${clip.protocol} registrado.`, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível baixar.', 'danger');
    } finally { setBusy(null); }
  };

  return (
    <Card title="Meus cortes" className="gv-myclips" action={<Link className="gv-see-all" to="/gravacoes/cortes">Ver todos <Icon name="chevronRight" size={14} /></Link>}>
      <p className="gv-myclips-note">Cortes desta câmera. São apagados automaticamente no fim da validade.</p>
      {items.length ? (
        <ul className="gv-clip-rows">
          {items.map(clip => {
            const status = CLIP_STATUS[clip.status];
            return (
              <li key={clip.id} className="gv-clip-row">
                <div className="gv-clip-main">
                  <Link to={'/gravacoes/cortes/' + encodeURIComponent(clip.id)} className="gv-clip-name">{clip.name}</Link>
                  <small><span className="mono">{clip.protocol}</span> · <span className="mono">{period(clip)}</span>{clip.cameraIds.length > 1 ? ` · ${clip.cameraIds.length} câmeras` : ''}</small>
                  {clip.status === 'processing' && <span className="gv-progress" aria-hidden="true"><i style={{ width: `${clip.progress}%` }} /></span>}
                </div>
                <div className="gv-clip-meta">
                  <Badge tone={status.tone}>{status.label}{clip.status === 'processing' ? ` ${Math.round(clip.progress)}%` : ''}</Badge>
                  <small>Validade: {validity(clip, today)}</small>
                </div>
                <div className="gv-clip-actions">
                  {canDownload(clip, today)
                    ? <Button variant="ghost" icon="download" onClick={() => download(clip)} disabled={busy === clip.id} aria-label={`Baixar ${clip.protocol}`}>Baixar</Button>
                    : <Button variant="ghost" to={'/gravacoes/cortes/' + encodeURIComponent(clip.id)} aria-label={`Abrir ${clip.protocol}`}>Abrir</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <EmptyState title="Nenhum corte desta câmera" description='Marque um trecho na linha do tempo e use "Gerar corte".' />}
    </Card>
  );
}
