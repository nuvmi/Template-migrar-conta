// Detalhe de um registro: antes e depois, sessão, endereço, aparelho, motivo, vídeo, cópia do apagado
// e o selo de integridade. Abrir o detalhe também fica registrado ("quem vigia o vigia").
import { useEffect, useState } from 'react';
import type { AuditEntry } from '../../../api/types';
import { useAuditActions, useAuditSeal } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon } from '../../../components/ui';
import { actionLabel, categoryLabel, objectNouns, objectPath, watchedText } from '../../../lib/audit';
import { cx } from '../../../lib/core';
import { brClock, brDateTime, brDay } from '../../../lib/dates';
import { ResultBadge, SupportBadge, appLabel, categoryIcon, errorText } from './shared';

function Seal({ entry, entries }: { entry: AuditEntry; entries: AuditEntry[] }) {
  const seal = useAuditSeal(entry.companyId);
  if (seal.isLoading) return <div className="callout callout-info sv-seal"><Icon name="loader" size={17} /><p>Registro nº {entry.seq} · conferindo o selo de integridade…</p></div>;
  if (seal.error || !seal.data) {
    return <div className="callout callout-info sv-seal"><Icon name="info" size={17} /><p>Registro nº {entry.seq}. Não deu para conferir o selo agora. Quem abriu este registro também fica registrado.</p></div>;
  }
  if (!seal.data.ok) {
    const broken = entries.find(e => e.id === seal.data.brokenAt);
    return (
      <div className="callout sv-callout-danger sv-seal" role="alert"><Icon name="alert" size={17} />
        <p><strong>Selo de integridade quebrado</strong> a partir do registro {broken ? `nº ${broken.seq}` : seal.data.brokenAt}. Algum registro foi mexido fora do sistema. Avise a equipe NUVMI.</p>
      </div>
    );
  }
  return <div className="callout sv-seal"><Icon name="shield" size={17} /><p>Registro nº {entry.seq} · selo de integridade conferido. Quem abriu este registro também fica registrado.</p></div>;
}

const canUndo = (e: AuditEntry) => e.action.endsWith('.update') || e.action === 'change.undo';

export function EntryDetail({ entry, entries, companyName, onClose, onSelect, onSession, mobile }: {
  entry: AuditEntry; entries: AuditEntry[]; companyName: (id: string | null) => string;
  onClose: () => void; onSelect: (id: string) => void; onSession: (sessionId: string) => void; mobile?: boolean;
}) {
  const actions = useAuditActions();
  const { toast, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);

  useEffect(() => { actions.open(entry.id).catch(() => { /* abrir não pode travar a tela */ }); }, [actions, entry.id]);

  const kind = entry.targetKind;
  const path = kind && kind !== 'audit' ? objectPath(kind, entry.targetId) : null;
  const noun = kind ? objectNouns[kind] : null;
  const video = entry.video;
  const sameSession = entries.filter(e => e.origin.sessionId === entry.origin.sessionId).length;

  const undo = () => confirm({
    title: 'Desfazer esta alteração?',
    body: `Os campos voltam a ser como eram antes. O registro nº ${entry.seq} continua aqui e fica um registro novo dizendo que você desfez.`,
    label: 'Desfazer',
    onConfirm: async () => {
      setBusy(true);
      try {
        const out = await actions.undo(entry.id);
        toast(`Alteração desfeita. Ficou registrada como nº ${out.seq}.`, 'success');
        onSelect(out.id);
      } catch (err) {
        toast(errorText(err, 'Não deu para desfazer esta alteração.'), 'danger');
      } finally { setBusy(false); }
    }
  });

  return (
    <section className={cx('sv-detail', mobile && 'sv-detail-inline')} aria-labelledby="sv-detail-title">
      <header className="sv-detail-head">
        <span className={cx('sv-cat-icon', 'sv-cat-lg', `sv-cat-${entry.category}`)}><Icon name={categoryIcon(entry)} size={20} /></span>
        <div className="sv-detail-title">
          <span className="sv-eyebrow">{categoryLabel(entry.category)} · {actionLabel(entry.action)}</span>
          <h2 id="sv-detail-title">{entry.text}</h2>
          <p className="sv-muted">{entry.actorName} · {entry.actorRole} · {brDateTime(entry.at)}</p>
          <div className="sv-detail-badges"><ResultBadge entry={entry} /><SupportBadge entry={entry} /></div>
        </div>
        <button type="button" className="icon-button" aria-label="Fechar detalhe" onClick={onClose}><Icon name="x" size={18} /></button>
      </header>

      <Seal entry={entry} entries={entries} />

      {entry.changes.length > 0 && (
        <div className="sv-changes">
          <h3>O que mudou</h3>
          <table>
            <thead><tr><th scope="col">Campo</th><th scope="col">Antes</th><th scope="col">Depois</th></tr></thead>
            <tbody>
              {entry.changes.map((c, i) => (
                <tr key={i}>
                  <th scope="row">{c.field}</th>
                  <td>{c.before ? <del>{c.before}</del> : <span className="sv-muted">vazio</span>}</td>
                  <td>{c.after ? <ins>{c.after}</ins> : <span className="sv-muted">vazio</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dl className="sv-facts">
        <div><dt>Empresa</dt><dd>{companyName(entry.companyId)}</dd></div>
        {entry.reason && <div><dt>Motivo</dt><dd>{entry.reason}</dd></div>}
        {video && (
          <div><dt>Vídeo</dt><dd>
            {video.mode === 'live' ? 'Ao vivo' : 'Gravação'} · {brDay(video.start) === brDay(video.end) ? `${brDateTime(video.start)} às ${brClock(video.end)}` : `${brDateTime(video.start)} a ${brDateTime(video.end)}`}
            <small>Assistiu {watchedText(video.watchedSeconds)}</small>
          </dd></div>
        )}
        {entry.rows !== null && <div><dt>Linhas</dt><dd>{entry.rows}</dd></div>}
        <div><dt>Endereço</dt><dd><span className="mono">{entry.origin.ip === '—' ? 'sem IP (ação automática)' : entry.origin.ip}</span>{entry.origin.city && <> · {entry.origin.city} (aprox.)</>}</dd></div>
        <div><dt>Aparelho</dt><dd>{entry.origin.device}<small>{appLabel[entry.origin.app]}</small></dd></div>
        <div><dt>Sessão</dt><dd>
          <span className="mono sv-session">{entry.origin.sessionId}</span>
          <button type="button" className="sv-linkish" onClick={() => onSession(entry.origin.sessionId)}>
            Ver tudo desta sessão{sameSession > 1 ? ` (${sameSession})` : ''}
          </button>
        </dd></div>
      </dl>

      {entry.snapshot && (
        <details className="sv-snapshot">
          <summary><Icon name="file" size={15} />Cópia do que foi apagado</summary>
          <pre>{pretty(entry.snapshot)}</pre>
        </details>
      )}

      {(path || canUndo(entry)) && (
        <div className="sv-detail-actions">
          {path && noun && <Button to={path} icon="external">Abrir {noun.article} {noun.noun}</Button>}
          {canUndo(entry) && <Button icon="refresh" onClick={undo} disabled={busy}>{busy ? 'Desfazendo…' : 'Desfazer alteração'}</Button>}
        </div>
      )}
      <p className="sv-detail-foot"><Icon name="lock" size={13} />Registros não podem ser alterados nem apagados.</p>
    </section>
  );
}

function pretty(text: string) {
  try { return JSON.stringify(JSON.parse(text), null, 2); } catch { return text; }
}
