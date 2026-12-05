// Resultado da busca de rosto: "possíveis correspondências", cada uma com a foto de referência ao lado da imagem
// da câmera (caixa na pessoa), a % de semelhança, onde e quando, e "Ver vídeo". Exportar leva quem exportou e o motivo.
import { useState } from 'react';
import { api } from '../../../api';
import { useSearchActions } from '../../../api/hooks';
import type { FaceSearch } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { SceneShot } from '../../../components/SceneShot';
import { Button, Card, EmptyState, Icon } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { brDateTime } from '../../../lib/dates';
import { FACE_DAYS, UPLOAD_HOURS, faceSimilarityText, recordingLink } from '../../../lib/search';
import { PersonFigure } from '../../listas/shared';
import { saveExport } from '../../relatorios/shared';

/** Foto de referência: figuras do cadastro (lista), a foto enviada nesta sessão, guardada no servidor ou já apagada. */
export type RefPhoto =
  | { kind: 'figure'; photos: string[]; label: string }
  | { kind: 'upload'; url: string }
  | { kind: 'kept' }
  | { kind: 'deleted' };

const brHour = (iso: string) => new Date(Date.parse(iso) - 3 * 3_600_000).getUTCHours();
const isNight = (iso: string) => { const h = brHour(iso); return h < 6 || h >= 19; };

function Reference({ reference, index }: { reference: RefPhoto; index: number }) {
  if (reference.kind === 'figure') {
    const src = reference.photos[index % reference.photos.length];
    return <div className="br-ref"><PersonFigure src={src} label={reference.label} size="lg" /><span>Foto do cadastro</span></div>;
  }
  if (reference.kind === 'upload') return <div className="br-ref br-ref-img"><img src={reference.url} alt="Foto enviada (referência)" /><span>Foto enviada</span></div>;
  if (reference.kind === 'kept') return <div className="br-ref br-ref-muted"><Icon name="lock" size={22} /><span>Foto enviada · guardada só no servidor</span></div>;
  return <div className="br-ref br-ref-muted"><Icon name="trash" size={22} /><span>Foto enviada · já apagada</span></div>;
}

export function FaceResults({ search: fs, reference }: { search: FaceSearch; reference: RefPhoto }) {
  const actions = useSearchActions();
  const { toast } = useFeedback();
  const { can } = useMyPermissions();
  const [busy, setBusy] = useState(false);
  const canVideo = can('recordings.view');

  const doExport = async () => {
    setBusy(true);
    try {
      const file = await actions.exportFaces(fs.id);
      saveExport(file);
      toast(`Arquivo gerado. ${file.footer}`, 'success');
    } catch (e) { toast(e instanceof Error ? e.message : 'Não foi possível exportar.', 'danger'); }
    finally { setBusy(false); }
  };

  return (
    <Card title="Possíveis correspondências" className="br-results"
      action={fs.results.length ? <Button icon="download" disabled={busy} onClick={doExport}>{busy ? 'Gerando…' : 'Exportar'}</Button> : undefined}>
      <div className="br-results-meta">
        <span><Icon name="calendar" size={14} />Últimos {FACE_DAYS} dias · até {brDateTime(fs.to)}</span>
        <span><Icon name="user" size={14} />Feita por {fs.byName} em {brDateTime(fs.at)}</span>
        <span className="br-results-reason"><Icon name="file" size={14} />Motivo: {fs.reason}</span>
      </div>
      {fs.photoExpiresAt && (
        <p className={`br-photo-note${fs.photoDeletedAt ? ' gone' : ''}`}>
          <Icon name={fs.photoDeletedAt ? 'trash' : 'clock'} size={15} />
          {fs.photoDeletedAt
            ? <>A foto enviada foi apagada em {brDateTime(fs.photoDeletedAt)}. O registro de atividades guarda que ela existiu.</>
            : <>A foto enviada é apagada em {UPLOAD_HOURS} h: às {brDateTime(fs.photoExpiresAt)}.</>}
        </p>
      )}
      {fs.results.length ? (
        <ul className="br-matches">
          {fs.results.map((m, i) => (
            <li key={m.id} className="br-match">
              <div className="br-pair">
                <Reference reference={reference} index={i} />
                <div className="br-cam">
                  <SceneShot scene={m.scene} box={m.box} tone="warning" dim={isNight(m.at)} alt={`Imagem da câmera ${m.cameraName} em ${brDateTime(m.at)}, com a pessoa marcada`} />
                  <span>Câmera</span>
                </div>
              </div>
              <div className="br-match-info">
                <strong className="br-sim">{faceSimilarityText(m.similarity)}</strong>
                <span className="br-where"><Icon name="camera" size={14} />{m.cameraName}</span>
                <span className="br-where"><Icon name="clock" size={14} />{brDateTime(m.at)}</span>
                {canVideo && <Button icon="play" to={recordingLink(m.cameraId, m.at)}>Ver vídeo</Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhuma correspondência" description={`A pessoa não foi encontrada nas câmeras dos últimos ${FACE_DAYS} dias. Isso não quer dizer que ela não passou por lá.`} />
      )}
      <p className="br-foot">
        Semelhança é só uma pista: confira sempre no vídeo antes de agir. O arquivo exportado leva o seu nome, a hora e o motivo.
        {api.mode === 'mock' && ' Imagem ilustrativa.'}
      </p>
    </Card>
  );
}
