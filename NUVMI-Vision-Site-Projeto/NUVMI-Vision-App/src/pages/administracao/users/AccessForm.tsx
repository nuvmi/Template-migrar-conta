// Aba Acesso: regras de login do usuário. Vazio = segue a política da empresa (o valor aparece ao lado).
import { useState, type KeyboardEvent } from 'react';
import type { AccessWindow, SecurityPolicy, UserAccess } from '../../../api/types';
import { Button, Icon } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { Hint, MfaBadge } from './common';
import { describeWindow, idleLabel, isValidIp, lockLabel, mfaLabel, normalizeIp, sessionsLabel, weekDays } from './model';

const lockChoices = [0, 3, 5, 10];

export function Switch({ id, title, description, checked, onChange }: { id: string; title: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="ad-setting-switch us-switch" htmlFor={id}>
      <span><strong>{title}</strong><small>{description}</small></span>
      <input id={id} type="checkbox" className="switch" checked={checked} onChange={e => onChange(e.target.checked)} />
    </label>
  );
}

/** Lista de IPs: digite e aperte Enter (ou vírgula). */
export function IpChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  function add() {
    const items = text.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
    if (!items.length) return;
    const invalid = items.find(ip => !isValidIp(ip));
    if (invalid) { setError(`“${invalid}” não é um IP válido. Use, por exemplo, 203.0.113.10, 203.0.113.0/24 ou 2001:db8::1.`); return; }
    const known = new Set(value.map(normalizeIp));
    const fresh = items.filter(ip => !known.has(normalizeIp(ip)));
    if (!fresh.length) { setError('Este endereço já está na lista.'); return; }
    onChange([...value, ...fresh.map(normalizeIp)]);
    setText(''); setError('');
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
    else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
  };
  return (
    <div className="field full-width">
      <label className="field-label" htmlFor="uf-ipAllow">IPs permitidos</label>
      <div className={cx('us-chip-input', error && 'invalid')}>
        {value.map(ip => (
          <span key={ip} className="chip active us-chip">{ip}
            <button type="button" aria-label={`Remover ${ip}`} onClick={() => onChange(value.filter(x => x !== ip))}><Icon name="x" size={12} /></button>
          </span>
        ))}
        <input id="uf-ipAllow" value={text} onChange={e => { setText(e.target.value); setError(''); }} onKeyDown={onKey} onBlur={() => text.trim() && add()}
          placeholder={value.length ? 'Adicionar outro IP' : 'Digite um IP e aperte Enter'} inputMode="url" autoCapitalize="none" spellCheck={false} aria-invalid={!!error} aria-describedby="uf-ipAllow-help" />
      </div>
      <p className={cx('field-help', error && 'us-error')} id="uf-ipAllow-help" role={error ? 'alert' : undefined}>
        {error || (value.length ? `${value.length === 1 ? 'Só este endereço pode' : `Só estes ${value.length} endereços podem`} entrar. Aceita faixas como /24.` : 'Vazio = qualquer endereço. Aceita IPv4, IPv6 e faixas (/24).')}
      </p>
    </div>
  );
}

/** Horários permitidos: dias da semana + das/até. */
export function ScheduleEditor({ value, onChange }: { value: AccessWindow[]; onChange: (v: AccessWindow[]) => void }) {
  const set = (i: number, patch: Partial<AccessWindow>) => onChange(value.map((w, j) => (j === i ? { ...w, ...patch } : w)));
  return (
    <div className="field full-width us-schedule">
      <span className="field-label">Horários permitidos</span>
      {!value.length && <Hint icon="clock">Sem restrição: o usuário pode entrar em qualquer horário. Adicione um horário para limitar.</Hint>}
      {value.map((w, i) => (
        <fieldset key={i} className="us-window" id={`uf-schedule-${i}`} tabIndex={-1}>
          <legend className="ad-visually-hidden">Horário {i + 1}</legend>
          <div className="us-days" role="group" aria-label={`Dias do horário ${i + 1}`}>
            {weekDays.map((d, day) => {
              const on = w.days.includes(day);
              return <button key={d} type="button" className={cx('chip', on && 'active')} aria-pressed={on}
                onClick={() => set(i, { days: on ? w.days.filter(x => x !== day) : [...w.days, day].sort((a, b) => a - b) })}>{d}</button>;
            })}
          </div>
          <div className="us-window-times">
            <label><span>Das</span><input className="field-control" type="time" value={w.from} onChange={e => set(i, { from: e.target.value })} aria-label={`Início do horário ${i + 1}`} /></label>
            <label><span>até</span><input className="field-control" type="time" value={w.to} onChange={e => set(i, { to: e.target.value })} aria-label={`Fim do horário ${i + 1}`} /></label>
            <button type="button" className="icon-button" aria-label={`Remover horário ${i + 1}`} title="Remover horário" onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="trash" size={16} /></button>
          </div>
          <small className={cx('field-help', !w.days.length && 'us-error')}>
            {!w.days.length ? 'Escolha pelo menos um dia.' : w.from === w.to ? 'O início e o fim não podem ser iguais.' : describeWindow(w)}
          </small>
        </fieldset>
      ))}
      <div><Button icon="plus" onClick={() => onChange([...value, { days: [1, 2, 3, 4, 5], from: '08:00', to: '18:00' }])}>Adicionar horário</Button></div>
    </div>
  );
}

const numberOrNull = (text: string) => (text.trim() === '' ? null : Number(text));

export function AccessForm({ access, onChange, policy, source, lastAccess }: {
  access: UserAccess; onChange: (patch: Partial<UserAccess>) => void;
  policy: SecurityPolicy; source: string; lastAccess?: string;
}) {
  const lockOptions = [...new Set([...lockChoices, ...(access.lockAfter !== null ? [access.lockAfter] : [])])].sort((a, b) => a - b);
  return (
    <div className="us-access">
      <div className="us-access-top">
        <span><Icon name="clock" size={16} />Último acesso: <strong>{lastAccess || 'Ainda não entrou'}</strong></span>
        <span><Icon name="key" size={16} />Autenticador: <MfaBadge enabled={access.mfaEnabled} /></span>
      </div>
      <h3 className="us-section-title">Login</h3>
      <div className="form-grid ad-form-grid">
        <div className="field">
          <label className="field-label" htmlFor="uf-mfa">Verificação em duas etapas</label>
          <select id="uf-mfa" className="field-control" value={access.mfa ?? ''} onChange={e => onChange({ mfa: (e.target.value || null) as UserAccess['mfa'] })}>
            <option value="">Seguir o padrão {source} ({mfaLabel(policy.mfa).toLowerCase()})</option>
            <option value="required">Obrigatório para este usuário</option>
            <option value="optional">Opcional para este usuário</option>
          </select>
          <p className="field-help">Com “obrigatório”, o usuário precisa ativar o aplicativo autenticador no próximo login.</p>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="uf-maxSessions">Sessões simultâneas</label>
          <input id="uf-maxSessions" className="field-control" type="number" min={0} max={50} step={1} inputMode="numeric"
            value={access.maxSessions ?? ''} placeholder={`Padrão: ${sessionsLabel(policy.maxSessions).toLowerCase()}`}
            onChange={e => onChange({ maxSessions: numberOrNull(e.target.value) })} />
          <p className="field-help">Vazio = padrão {source} ({sessionsLabel(policy.maxSessions).toLowerCase()}). 0 = sem limite.</p>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="uf-lockAfter">Bloquear após senhas erradas</label>
          <select id="uf-lockAfter" className="field-control" value={access.lockAfter ?? ''} onChange={e => onChange({ lockAfter: numberOrNull(e.target.value) })}>
            <option value="">Padrão {source} ({lockLabel(policy.lockAfter).toLowerCase()})</option>
            {lockOptions.map(n => <option key={n} value={n}>{n === 0 ? 'Não bloquear' : `${n} tentativas`}</option>)}
          </select>
          <p className="field-help">Depois de bloqueado, um administrador precisa liberar ou enviar nova senha.</p>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="uf-idleMinutes">Expira por inatividade (minutos)</label>
          <input id="uf-idleMinutes" className="field-control" type="number" min={1} max={1440} step={1} inputMode="numeric"
            value={access.idleMinutes ?? ''} placeholder={`Padrão: ${idleLabel(policy.idleMinutes)}`}
            onChange={e => onChange({ idleMinutes: numberOrNull(e.target.value) })} />
          <p className="field-help">Vazio = padrão {source} ({idleLabel(policy.idleMinutes)}). Sem uso por esse tempo, a sessão é encerrada.</p>
        </div>
      </div>

      <h3 className="us-section-title">Onde e quando</h3>
      <div className="form-grid ad-form-grid">
        <IpChips value={access.ipAllow} onChange={ipAllow => onChange({ ipAllow })} />
        <div className="field">
          <label className="field-label" htmlFor="uf-validUntil">Acesso válido até</label>
          <div className="us-inline">
            <input id="uf-validUntil" className="field-control" type="date" value={access.validUntil ?? ''} onChange={e => onChange({ validUntil: e.target.value || null })} />
            {access.validUntil && <Button onClick={() => onChange({ validUntil: null })}>Sem data</Button>}
          </div>
          <p className="field-help">Vazio = sem data final. Útil para prestadores e acessos temporários.</p>
        </div>
        <ScheduleEditor value={access.schedule} onChange={schedule => onChange({ schedule })} />
      </div>

      <h3 className="us-section-title">Outras opções</h3>
      <div className="us-switches">
        <Switch id="uf-appAccess" title="Acesso pelo aplicativo" description="Permite entrar pelo aplicativo NUVMI no celular. Desligado, só pelo computador." checked={access.appAccess} onChange={appAccess => onChange({ appAccess })} />
        <Switch id="uf-logs" title="Registrar também as páginas visitadas" description="Login, alterações, vídeo, downloads, compartilhamentos e dados sensíveis são sempre registrados. Isto só acrescenta cada página aberta." checked={access.logPages} onChange={logPages => onChange({ logPages })} />
      </div>
    </div>
  );
}
