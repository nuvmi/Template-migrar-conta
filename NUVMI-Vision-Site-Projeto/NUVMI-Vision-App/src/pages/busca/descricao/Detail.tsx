// Detalhe de um resultado: imagem com o objeto marcado, onde e quando, por que apareceu, placa, mesmo veículo,
// ações (vídeo, corte, mais como este, por onde passou) e "Este resultado está certo?".
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../../api';
import { useSearchActions } from '../../../api/hooks';
import type { DescriptionHit, RatingReason } from '../../../api/types';
import { SceneShot } from '../../../components/SceneShot';
import { Badge, Button, Icon } from '../../../components/ui';
import { brClock } from '../../../lib/dates';
import { isNight, likenessLabels, likenessTone, ratingReasons, recordingLink, TRAIL_MINUTES } from '../../../lib/search';
import { cardWhen, hitLabel, isDemo, whenText } from './model';

const situationTone: Record<string, string> = { watch: 'danger', resident: 'success', registered: 'success', provider: 'info', visitor: 'info', unregistered: 'neutral' };

export function HitDetail({ hit, searchId, canCut, canPlates, onMoreLikeThis, onRated, onClose }: {
  hit: DescriptionHit; searchId: string; canCut: boolean; canPlates: boolean;
  onMoreLikeThis: (hit: DescriptionHit) => void;
  onRated: (hit: DescriptionHit) => void;
  /** Celular: fecha a folha. */
  onClose?: () => void;
}) {
  const actions = useSearchActions();
  const navigate = useNavigate();
  const [trail, setTrail] = useState<{ hits: DescriptionHit[]; minutes: number } | null>(null);
  const [trailBusy, setTrailBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [peek, setPeek] = useState<DescriptionHit | null>(null);
  const shown = peek ?? hit;
  const night = isNight(shown.at);
  const same = shown.target === 'person' ? 'Mesma pessoa' : shown.target === 'vehicle' ? 'Mesmo veículo' : 'Mesmo objeto';

  const runTrail = async () => {
    setTrailBusy(true); setError(null);
    try {
      const t = await actions.trail(searchId, hit.id);
      if (t.kind === 'plate') { navigate(`/ocr-lpr/busca?placa=${encodeURIComponent(t.plate)}`); return; }
      setTrail({ hits: t.hits, minutes: t.minutes });
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Não deu para procurar agora. Tente de novo.'); }
    finally { setTrailBusy(false); }
  };

  return (
    <div className="bu-detail">
      <div className="bu-detail-shot">
        {/* Caixa perto da borda direita: o rótulo fica alinhado à direita da caixa para não sair da imagem. */}
        {shown.box[0] + 0.28 > 1 ? (
          <SceneShot scene={shown.scene} box={shown.box} dim={night} alt={`${shown.cameraName}, ${whenText(shown.at)}: ${hitLabel(shown)}`}>
            <span className="bu-shot-label" style={{ right: `${(1 - shown.box[0] - shown.box[2]) * 100}%`, bottom: `calc(${(1 - shown.box[1]) * 100}% + 4px)` }}>{hitLabel(shown)}</span>
          </SceneShot>
        ) : <SceneShot scene={shown.scene} box={shown.box} label={hitLabel(shown)} dim={night} alt={`${shown.cameraName}, ${whenText(shown.at)}: ${hitLabel(shown)}`} />}
        {onClose && <button type="button" className="bu-detail-close icon-button" aria-label="Fechar detalhe" onClick={onClose}><Icon name="x" size={18} /></button>}
      </div>
      {isDemo() && <p className="bu-demo-note">Imagem ilustrativa</p>}
      {peek && (
        <p className="callout callout-info bu-peek"><Icon name="route" size={15} /><span>Vendo a passagem vizinha de {peek.cameraName}, {whenText(peek.at)}. <button type="button" className="bu-link" onClick={() => setPeek(null)}>Voltar ao resultado</button></span></p>
      )}
      <dl className="bu-facts">
        <div><dt>Onde e quando</dt><dd><strong>{shown.cameraName}</strong> · {whenText(shown.at, true)}</dd></div>
        <div><dt>Por que apareceu</dt><dd>{shown.reasons.join(' · ')}{shown.caveat && <span className="bu-caveat"> · {shown.caveat}</span>} <Badge tone={likenessTone[shown.likeness]}>{likenessLabels[shown.likeness]}</Badge></dd></div>
        {shown.target === 'vehicle' && (
          <div><dt>Placa</dt><dd>
            {shown.plate ? <>
              <strong className="mono">{shown.plate.text}</strong>{' '}
              <Badge tone={shown.plate.situation ? situationTone[shown.plate.situation] ?? 'neutral' : 'neutral'}>{shown.plate.label}</Badge>
              {canPlates && shown.plate.full && <> <Link className="bu-link" to={`/ocr-lpr/busca?placa=${encodeURIComponent(shown.plate.text)}`}>Ver passagens</Link></>}
            </> : <span className="muted-text">não lida</span>}
          </dd></div>
        )}
        <div><dt>{same}</dt><dd>{shown.photos > 1 ? `${shown.photos} fotos entre ${brClock(shown.start, true)} e ${brClock(shown.end, true)}` : `1 foto às ${brClock(shown.at, true)}`}</dd></div>
      </dl>

      {!peek && <>
        <div className="bu-detail-actions">
          <Button variant="primary" icon="play" to={recordingLink(hit.cameraId, hit.at)}>Ver vídeo (30 s)</Button>
          {canCut && <Button icon="film" to={recordingLink(hit.cameraId, hit.at, { clip: true })}>Gerar corte</Button>}
          <Button icon="camera" onClick={() => onMoreLikeThis(hit)}>Mais como este</Button>
          <Button icon="route" disabled={trailBusy} onClick={runTrail}>{trailBusy ? 'Procurando…' : 'Por onde passou'}</Button>
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        {trail && (
          <div className="bu-trail">
            <p className="bu-trail-title"><Icon name="route" size={15} />{trail.hits.length ? `Parecidos nas outras câmeras, ${TRAIL_MINUTES} min antes e depois` : `Nada parecido nas outras câmeras, ${trail.minutes} min antes e depois.`}</p>
            {trail.hits.length > 0 && (
              <ul className="bu-trail-list">
                {trail.hits.map(t => (
                  <li key={t.id}>
                    <button type="button" onClick={() => setPeek(t)}>
                      <SceneShot scene={t.scene} box={t.box} dim={isNight(t.at)} alt="" />
                      <span><strong>{t.cameraName}</strong><small>{cardWhen(t.at)} · {likenessLabels[t.likeness]}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <Rating hit={hit} searchId={searchId} onRated={onRated} />
      </>}
    </div>
  );
}

function Rating({ hit, searchId, onRated }: { hit: DescriptionHit; searchId: string; onRated: (hit: DescriptionHit) => void }) {
  const actions = useSearchActions();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const send = async (useful: boolean, reason?: RatingReason) => {
    setBusy(true); setError(null);
    try {
      const fb = await actions.rate(searchId, hit.id, useful, reason ?? null);
      onRated({ ...hit, rating: { useful: fb.useful, reason: fb.reason } });
      setAsking(false); setEditing(false);
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Não deu para enviar a avaliação.'); }
    finally { setBusy(false); }
  };
  if (hit.rating && !editing) {
    return (
      <div className="bu-rate done">
        <span><Icon name="checkCircle" size={15} />Você avaliou: <strong>{hit.rating.useful ? 'certo' : `errado${hit.rating.reason ? ` (${ratingReasons[hit.rating.reason].toLowerCase()})` : ''}`}</strong>. Obrigado.</span>
        <button type="button" className="bu-link" onClick={() => setEditing(true)}>Mudar</button>
      </div>
    );
  }
  return (
    <div className="bu-rate">
      <div className="bu-rate-row">
        <span>Este resultado está certo?</span>
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => send(true)}><span aria-hidden>👍</span> Sim</button>
        <button type="button" className={`btn btn-secondary btn-sm${asking ? ' bu-on' : ''}`} disabled={busy} aria-expanded={asking} onClick={() => setAsking(a => !a)}><span aria-hidden>👎</span> Não</button>
      </div>
      {asking && (
        <div className="bu-rate-why" role="group" aria-label="O que está errado?">
          <span>O que está errado?</span>
          {(Object.keys(ratingReasons) as RatingReason[]).map(r => (
            <button key={r} type="button" className="bu-chip" disabled={busy} onClick={() => send(false, r)}>{ratingReasons[r]}</button>
          ))}
        </div>
      )}
      {error && <p className="error-message" role="alert">{error}</p>}
      <small className="bu-rate-note">As respostas ajudam a equipe NUVMI a medir a qualidade da busca.</small>
    </div>
  );
}
