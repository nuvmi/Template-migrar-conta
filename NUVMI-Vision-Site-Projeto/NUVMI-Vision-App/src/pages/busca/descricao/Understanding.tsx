// Faixa "Entendi assim": o que a IA entendeu do texto, em pílulas. Clicar tira; com alternativas, abre o menu para trocar.
import type { SearchTarget, SearchUnderstanding } from '../../../api/types';
import { Icon } from '../../../components/ui';
import { applyPill, understandingPills, type Pill } from '../../../lib/search';
import { MenuOption, PillMenu } from './Popover';
import { photoSeen, type PhotoSearch } from './model';
import { SceneShot } from '../../../components/SceneShot';

export function UnderstandingStrip({ understood, loading, empty, placeWarning, sensitiveOff, onChange }: {
  understood: SearchUnderstanding | null; loading: boolean; empty: boolean;
  /** "Nenhuma câmera de jardim aqui: buscando em todas". */
  placeWarning: string | null;
  /** A empresa não ligou termos sensíveis. */
  sensitiveOff: boolean;
  onChange: (next: SearchUnderstanding) => void;
}) {
  const pills = understood ? understandingPills(understood) : [];
  return (
    <div className="bu-understood" aria-live="polite">
      <span className="bu-understood-title"><Icon name="brain" size={15} />Entendi assim:</span>
      {loading && !pills.length && <span className="bu-understood-wait">entendendo…</span>}
      {!loading && empty && <span className="bu-understood-wait">ainda não entendi o que procurar. Use as sugestões ou veja o que a busca entende.</span>}
      {pills.map(p => <UnderstandingPill key={p.id} pill={p} onPick={values => understood && onChange(applyPill(understood, p, values))} />)}
      {pills.some(p => p.kind === 'sensitive') && sensitiveOff && <span className="bu-understood-note warn">Termos sensíveis estão desligados nesta empresa.</span>}
      {placeWarning && <span className="bu-understood-note warn"><Icon name="info" size={13} />{placeWarning}</span>}
    </div>
  );
}

function UnderstandingPill({ pill, onPick }: { pill: Pill; onPick: (values?: string[]) => void }) {
  const tone = pill.kind === 'sensitive' ? ' sensitive' : pill.id === 'state:any' ? ' soft' : '';
  if (!pill.alternatives.length) {
    return (
      <button type="button" className={`bu-chip${tone}`} onClick={() => onPick()} aria-label={`Tirar "${pill.label}"`} title="Clique para tirar">
        {pill.label}<Icon name="x" size={12} />
      </button>
    );
  }
  return (
    <PillMenu value={pill.label} className={`bu-chip-menu${tone}`} ariaLabel={`Trocar ou tirar "${pill.label}"`}>
      {close => (
        <div role="menu">
          {pill.id !== 'state:any' && <MenuOption onClick={() => { onPick(); close(); }}>Tirar “{pill.label}”</MenuOption>}
          {pill.alternatives.map(a => <MenuOption key={a.label} onClick={() => { onPick(a.values); close(); }}>Trocar por {a.label}</MenuOption>)}
        </div>
      )}
    </PillMenu>
  );
}

/** Na busca por foto, a faixa mostra a foto marcada e o que a IA viu nela. */
export function PhotoStrip({ photo, seen, onEdit, onClear }: {
  photo: PhotoSearch; seen: { target: SearchTarget; type: string | null; color: string | null; note: string | null } | null;
  onEdit: () => void; onClear: () => void;
}) {
  const p = photo.preview;
  const opts = [photo.query.keepColor ? 'mantendo a cor' : 'qualquer cor', photo.query.sameType ? 'mesmo tipo' : 'qualquer tipo'];
  return (
    <div className="bu-understood bu-photo-strip">
      <div className="bu-photo-thumb">
        {p.kind === 'scene' ? <SceneShot scene={p.scene} box={p.box} alt={p.caption} /> : (
          <div className="bu-photo-img"><img src={p.url} alt={p.caption} /><span className="bu-photo-box" style={{ left: `${p.box[0] * 100}%`, top: `${p.box[1] * 100}%`, width: `${p.box[2] * 100}%`, height: `${p.box[3] * 100}%` }} /></div>
        )}
      </div>
      <div className="bu-photo-text">
        <span className="bu-understood-title"><Icon name="camera" size={15} />Buscando por foto · {p.caption}</span>
        <span>{seen ? <>A IA viu: <strong>{photoSeen(seen)}</strong> · {opts.join(' · ')}</> : opts.join(' · ')}</span>
        {seen?.note && <small>{seen.note}</small>}
      </div>
      <div className="bu-photo-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onEdit}><Icon name="edit" size={14} />Ajustar</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}>Voltar ao texto</button>
      </div>
    </div>
  );
}
