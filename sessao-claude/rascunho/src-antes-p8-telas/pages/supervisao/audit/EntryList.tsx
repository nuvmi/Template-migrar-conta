// Lista do registro: tabela no computador, cartões no celular. Clicar abre o detalhe.
import type { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router';
import type { AuditEntry } from '../../../api/types';
import { Icon } from '../../../components/ui';
import { objectPath, watchedText } from '../../../lib/audit';
import { cx } from '../../../lib/core';
import { ResultBadge, SupportBadge, categoryIcon, whenText } from './shared';

function ObjectLink({ entry }: { entry: AuditEntry }) {
  const path = entry.targetKind && entry.targetKind !== 'audit' ? objectPath(entry.targetKind, entry.targetId) : null;
  if (!path || !entry.targetName) return null;
  return <Link className="sv-object" to={path} onClick={e => e.stopPropagation()}><Icon name="arrowUpRight" size={13} />{entry.targetName}</Link>;
}

function What({ entry, onOpen }: { entry: AuditEntry; onOpen: () => void }) {
  const video = entry.video;
  return (
    <div className="sv-what">
      <span className={cx('sv-cat-icon', `sv-cat-${entry.category}`)}><Icon name={categoryIcon(entry)} size={16} /></span>
      <div className="sv-what-body">
        <button type="button" className="sv-phrase" onClick={e => { e.stopPropagation(); onOpen(); }}>{entry.text}</button>
        <div className="sv-what-meta">
          <ObjectLink entry={entry} />
          {video && <span className="sv-muted"><Icon name="clock" size={13} />{video.mode === 'live' ? 'Ao vivo' : 'Gravação'} · {watchedText(video.watchedSeconds)}</span>}
          <ResultBadge entry={entry} />
        </div>
      </div>
    </div>
  );
}

const Where = ({ entry }: { entry: AuditEntry }) => (
  <div className="sv-where">
    {entry.origin.ip !== '—' && <span className="mono">{entry.origin.ip}</span>}
    <small>{[entry.origin.city && `${entry.origin.city} (aprox.)`, entry.origin.device].filter(Boolean).join(' · ')}</small>
  </div>
);

const rowClick = (open: () => void) => (e: MouseEvent) => { if ((e.target as HTMLElement).closest('a,button')) return; open(); };

export function EntryTable({ entries, selectedId, onSelect }: { entries: AuditEntry[]; selectedId: string; onSelect: (id: string) => void }) {
  return (
    <div className="table-wrap sv-table-wrap">
      <table className="data-table sv-table">
        <thead><tr><th scope="col">Quando</th><th scope="col">Quem</th><th scope="col">O quê</th><th scope="col">De onde</th></tr></thead>
        <tbody>
          {entries.map(e => {
            const open = () => onSelect(e.id);
            return (
              <tr key={e.id} className={cx('sv-row', e.id === selectedId && 'sv-row-active', e.result !== 'ok' && 'sv-row-alert')} onClick={rowClick(open)}>
                <td className="sv-when">{whenText(e.at)}</td>
                <td className="sv-who"><strong>{e.actorName}</strong><small>{e.actorRole}</small><SupportBadge entry={e} /></td>
                <td><What entry={e} onOpen={open} /></td>
                <td><Where entry={e} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function EntryCards({ entries, selectedId, onSelect, detail }: { entries: AuditEntry[]; selectedId: string; onSelect: (id: string) => void; detail: ReactNode }) {
  return (
    <ul className="sv-cards">
      {entries.map(e => {
        const open = () => onSelect(e.id === selectedId ? '' : e.id);
        const active = e.id === selectedId;
        return (
          <li key={e.id} className={cx('sv-card-item', active && 'active')}>
            <div className="sv-card" onClick={rowClick(open)}>
              <div className="sv-card-top">
                <span className="sv-when">{whenText(e.at)}</span>
                <span className="sv-card-who"><strong>{e.actorName}</strong> · {e.actorRole}</span>
              </div>
              <What entry={e} onOpen={open} />
              <SupportBadge entry={e} />
              <div className="sv-card-where"><Icon name="wifi" size={13} />{e.origin.ip !== '—' && <span className="mono">{e.origin.ip}</span>}{e.origin.city && <span>· {e.origin.city} (aprox.)</span>}<span>{e.origin.ip !== '—' ? '· ' : ''}{e.origin.device}</span></div>
            </div>
            {active && detail}
          </li>
        );
      })}
    </ul>
  );
}
