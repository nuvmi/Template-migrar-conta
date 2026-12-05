// Peças comuns de "Avisos e alertas" e "Padrões de aviso": matriz tipo de aviso × canal.
import { useId } from 'react';
import { useCollection, useSession } from '../../../api/hooks';
import type { AlertChannel, AlertKind, AlertPrefs, Company } from '../../../api/types';
import { Icon } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { alertKinds, prefChannels } from '../../../lib/alertPrefs';

export type Matrix = AlertPrefs['matrix'];

export const LOCK_TEXT = 'Bloqueado pelo administrador (operação 24 h)';

/** Colunas que valem para quem usa: Telegram só quando o parceiro tem o canal ligado (equipe NUVMI vê sempre). */
export function useChannelsFor(company: Company | null | undefined) {
  const { data: session } = useSession();
  const { data: resellers } = useCollection('resellers');
  const user = session?.user;
  const resellerId = user?.resellerId ?? company?.resellerId ?? null;
  const reseller = resellers.find(r => r.id === resellerId);
  const telegram = user?.tier === 'plataforma' && !company ? true : !!reseller?.channels.telegram.enabled;
  return prefChannels.filter(c => c.id !== 'telegram' || telegram);
}

/** Cópia limpa da matriz (só o que está ligado). */
export function cleanMatrix(matrix: Partial<Matrix> | undefined): Matrix {
  const out = {} as Matrix;
  for (const k of alertKinds) {
    const row = matrix?.[k.id] ?? {};
    out[k.id] = Object.fromEntries(Object.entries(row).filter(([, v]) => v)) as Partial<Record<AlertChannel, boolean>>;
  }
  return out;
}

export const sameMatrix = (a: Partial<Matrix> | undefined, b: Partial<Matrix> | undefined) => {
  const norm = (m: Partial<Matrix> | undefined) => JSON.stringify(alertKinds.map(k => Object.keys(cleanMatrix(m)[k.id]).sort()));
  return norm(a) === norm(b);
};

export function setCell(matrix: Matrix, kind: AlertKind, channel: AlertChannel, on: boolean): Matrix {
  const row = { ...matrix[kind] };
  if (on) row[channel] = true; else delete row[channel];
  return { ...matrix, [kind]: row };
}

interface MatrixProps {
  value: Matrix;
  channels: Array<{ id: AlertChannel; label: string }>;
  onChange: (kind: AlertKind, channel: AlertChannel, on: boolean) => void;
  /** Célula travada: fica ligada e desabilitada, com cadeado. */
  locked?: (kind: AlertKind, channel: AlertChannel) => boolean;
  lockText?: string;
  mobile: boolean;
  /** Texto de apoio de cada linha (ex.: resumo de saúde a cada X horas). */
  helpFor?: (kind: AlertKind, fallback: string) => string;
  caption: string;
}

/** Matriz de interruptores. No computador vira tabela com cabeçalho fixo; no celular, uma lista por tipo de aviso. */
export function AlertMatrix({ value, channels, onChange, locked, lockText = LOCK_TEXT, mobile, helpFor, caption }: MatrixProps) {
  const lockId = useId();
  const anyLocked = !!locked && alertKinds.some(k => channels.some(c => locked(k.id, c.id)));

  const cell = (kind: { id: AlertKind; label: string }, ch: { id: AlertChannel; label: string }, withText: boolean) => {
    const isLocked = !!locked?.(kind.id, ch.id);
    const on = isLocked || !!value[kind.id]?.[ch.id];
    return (
      <label className={cx('av-cell', isLocked && 'is-locked', withText && 'av-cell-row')} title={isLocked ? lockText : undefined}>
        {withText && <span className="av-cell-label">{ch.label}</span>}
        <span className="av-cell-control">
          {isLocked && <Icon name="lock" size={13} />}
          <input type="checkbox" role="switch" className="switch" checked={on} disabled={isLocked}
            aria-label={withText ? undefined : `${kind.label}: ${ch.label}`}
            aria-describedby={isLocked ? lockId : undefined}
            onChange={e => onChange(kind.id, ch.id, e.target.checked)} />
        </span>
      </label>
    );
  };

  const legend = anyLocked && <p className="av-lock-note" id={lockId}><Icon name="lock" size={14} />{lockText}. Estes avisos ficam sempre ligados.</p>;

  if (mobile) return (
    <div className="av-matrix-list" role="group" aria-label={caption}>
      {alertKinds.map(kind => (
        <fieldset key={kind.id} className="av-kind">
          <legend><strong>{kind.label}</strong><small>{helpFor ? helpFor(kind.id, kind.help) : kind.help}</small></legend>
          <div className="av-kind-grid">{channels.map(ch => <div key={ch.id}>{cell(kind, ch, true)}</div>)}</div>
        </fieldset>
      ))}
      {legend}
    </div>
  );

  return (
    <div className="av-matrix-wrap">
      <table className="av-matrix">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr><th scope="col">Tipo de aviso</th>{channels.map(ch => <th key={ch.id} scope="col">{ch.label}</th>)}</tr>
        </thead>
        <tbody>
          {alertKinds.map(kind => (
            <tr key={kind.id}>
              <th scope="row"><strong>{kind.label}</strong><small>{helpFor ? helpFor(kind.id, kind.help) : kind.help}</small></th>
              {channels.map(ch => <td key={ch.id}>{cell(kind, ch, false)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {legend}
    </div>
  );
}
