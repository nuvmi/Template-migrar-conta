// Peças do formulário de alerta de lista: seção numerada, erro do campo, escolha em fichas, horários e fotos.
import { useState, type ChangeEvent, type ReactNode } from 'react';
import { api } from '../../../api';
import type { TimeWindow, WatchPhoto } from '../../../api/types';
import { Badge, Button, Icon } from '../../../components/ui';
import { crossesMidnight, daysLabel } from '../../../lib/alarmRules';
import { cx } from '../../../lib/core';
import { photoOk, photoProblemText } from '../../../lib/watchlists';
import { PersonFigure } from '../shared';

export function Section({ n, title, help, children, id }: { n: number; title: string; help?: string; children: ReactNode; id?: string }) {
  return (
    <section className="card wl-section" aria-labelledby={`wl-sec-${n}`} id={id}>
      <header className="wl-section-head">
        <span className="wl-section-n" aria-hidden="true">{n}</span>
        <div><h2 id={`wl-sec-${n}`}>{title}</h2>{help && <p>{help}</p>}</div>
      </header>
      <div className="wl-section-body">{children}</div>
    </section>
  );
}

/** Mensagem do problema embaixo do campo que tem o id indicado. */
export function FieldError({ id, error }: { id: string; error: [string, string] | null }) {
  if (!error || error[0] !== id) return null;
  return <p className="wl-error" role="alert" id={`${id}-error`}><Icon name="alert" size={14} />{error[1]}</p>;
}

/** Fichas liga/desliga (unidades, câmeras, cores, tipos). */
export function ChipPick({ label, options, value, onChange, empty }: { label: string; options: Array<{ value: string; label: string }>; value: string[]; onChange: (v: string[]) => void; empty?: string }) {
  if (!options.length) return <p className="wl-muted">{empty ?? 'Nada para escolher.'}</p>;
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
  return (
    <div className="chips wl-chips" role="group" aria-label={label}>
      {options.map(o => {
        const on = value.includes(o.value);
        return <button key={o.value} type="button" className={cx('chip', on && 'active')} aria-pressed={on} onClick={() => toggle(o.value)}>{on && <Icon name="check" size={12} />}{o.label}</button>;
      })}
    </div>
  );
}

/** Lista de textos livres (modelos de veículo). */
export function TagInput({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState('');
  const add = () => {
    const t = text.trim();
    if (t && !value.some(v => v.toLowerCase() === t.toLowerCase())) onChange([...value, t.charAt(0).toUpperCase() + t.slice(1)]);
    setText('');
  };
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="wl-tag-input">
        <input id={id} className="field-control" value={text} placeholder={placeholder} maxLength={30} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button icon="plus" onClick={add} disabled={!text.trim()}>Adicionar</Button>
      </div>
      {value.length > 0 && (
        <div className="chips wl-chips">
          {value.map(v => <button key={v} type="button" className="chip active" onClick={() => onChange(value.filter(x => x !== v))} aria-label={`Tirar ${v}`}>{v}<Icon name="x" size={12} /></button>)}
        </div>
      )}
    </div>
  );
}

const weekdayShort = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const weekdayLong = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Janelas de horário (podem atravessar a meia-noite). Sem janela = o dia todo. */
export function WindowsEditor({ value, onChange }: { value: TimeWindow[]; onChange: (v: TimeWindow[]) => void }) {
  const set = (i: number, w: TimeWindow) => onChange(value.map((x, j) => (j === i ? w : x)));
  return (
    <div className="wl-windows">
      {!value.length && <p className="wl-muted">Vale o dia todo, todos os dias.</p>}
      {value.map((w, i) => {
        const night = /^\d{2}:\d{2}$/.test(w.from) && /^\d{2}:\d{2}$/.test(w.to) && crossesMidnight(w);
        return (
          <div key={i} className="wl-window">
            <div className="wl-days" role="group" aria-label={`Dias do horário ${i + 1}`}>
              {weekdayShort.map((l, d) => {
                const on = w.days.includes(d);
                return <button key={d} type="button" className={cx('wl-day', on && 'active')} aria-pressed={on} aria-label={weekdayLong[d]}
                  onClick={() => set(i, { ...w, days: on ? w.days.filter(x => x !== d) : [...w.days, d].sort() })}>{l}</button>;
              })}
            </div>
            <div className="wl-times">
              <input type="time" className="field-control" aria-label={`Início do horário ${i + 1}`} value={w.from} onChange={e => set(i, { ...w, from: e.target.value })} />
              <Icon name="chevronRight" size={15} />
              <input type="time" className="field-control" aria-label={`Fim do horário ${i + 1}`} value={w.to} onChange={e => set(i, { ...w, to: e.target.value })} />
              <button type="button" className="icon-button" aria-label={`Remover horário ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="trash" size={15} /></button>
            </div>
            <small className="wl-window-label">{daysLabel(w.days)}{night && <Badge tone="info">vira a meia-noite</Badge>}</small>
          </div>
        );
      })}
      <div className="wl-window-add">
        <Button icon="plus" onClick={() => onChange([...value, { days: [0, 1, 2, 3, 4, 5, 6], from: '22:00', to: '05:00' }])}>Adicionar horário</Button>
      </div>
    </div>
  );
}

export interface DraftPhoto { key: string; src: string; quality: WatchPhoto['quality'] | null; saved?: boolean }

const DEMO_FIGURES = ['face:1', 'face:2', 'face:3', 'face:4', 'face:5', 'face:6'];
const DEMO_BAD: Array<[string, string]> = [['face:ruim', 'Foto tremida'], ['face:lado', 'Rosto de lado']];

/** 1 a 5 fotos do rosto, cada uma conferida (rosto visível, de frente e nítido). Na demo, figuras no lugar de fotos. */
export function PhotoPicker({ value, onChange, check, lockedSaved }: { value: DraftPhoto[]; onChange: (fn: (v: DraftPhoto[]) => DraftPhoto[]) => void; check: (src: string) => Promise<WatchPhoto['quality']>; lockedSaved?: boolean }) {
  const demo = api.mode === 'mock';
  const full = value.length >= 5;
  const add = (src: string) => {
    if (full) return;
    const key = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    onChange(v => [...v, { key, src, quality: null }]);
    void check(src).then(quality => onChange(v => v.map(p => (p.key === key ? { ...p, quality } : p))))
      .catch(() => onChange(v => v.map(p => (p.key === key ? { ...p, quality: { face: false, frontal: false, sharp: false } } : p))));
  };
  const fromFile = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => add(String(reader.result ?? ''));
    reader.readAsDataURL(file);
    ev.target.value = '';
  };
  return (
    <div className="wl-photos">
      <ul className="wl-photo-list" id="wl-photos" tabIndex={-1} aria-label="Fotos escolhidas">
        {value.map((p, i) => {
          const problem = p.quality ? photoProblemText(p.quality) : null;
          const ok = p.quality && photoOk(p.quality);
          return (
            <li key={p.key} className={cx('wl-photo', problem && 'bad')}>
              <PersonFigure src={p.saved ? null : p.src} label={`foto ${i + 1}`} size="md" />
              <span className="wl-photo-text">
                <strong>Foto {i + 1}{p.saved ? ' (salva)' : ''}</strong>
                {!p.quality ? <small className="wl-muted"><Icon name="loader" size={12} />Conferindo…</small>
                  : ok ? <small className="wl-ok"><Icon name="check" size={12} />Rosto de frente e nítido</small>
                    : <small className="wl-bad">{problem} Troque a foto.</small>}
              </span>
              {!(lockedSaved && p.saved) && <button type="button" className="icon-button" aria-label={`Tirar a foto ${i + 1}`} onClick={() => onChange(v => v.filter(x => x.key !== p.key))}><Icon name="trash" size={15} /></button>}
            </li>
          );
        })}
        {!value.length && <li className="wl-photo-empty">Nenhuma foto ainda.</li>}
      </ul>
      {demo ? (
        <div className="wl-photo-demo">
          <span className="wl-muted">Demonstração: escolha uma figura no lugar da foto (nunca usamos fotos reais).</span>
          <div className="chips">
            {DEMO_FIGURES.map((src, i) => <button key={src} type="button" className="chip wl-fig-chip" disabled={full} onClick={() => add(src)}>
              <PersonFigure src={src} size="sm" />Figura {i + 1}</button>)}
            {DEMO_BAD.map(([src, label]) => <button key={src} type="button" className="chip wl-fig-chip" disabled={full} onClick={() => add(src)}>
              <PersonFigure src={src} size="sm" />{label}</button>)}
          </div>
        </div>
      ) : (
        <label className={cx('btn btn-secondary wl-file', full && 'disabled')}><Icon name="camera" />Enviar foto<input type="file" accept="image/*" disabled={full} onChange={fromFile} /></label>
      )}
      <small className="wl-muted">{value.length} de 5 fotos. Use fotos com o rosto de frente, bem iluminado e nítido: fotos ruins geram alarmes falsos.</small>
    </div>
  );
}

export function SwitchRow({ label, help, checked, onChange, disabled }: { label: string; help?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cx('wl-switch-row', disabled && 'disabled')}>
      <span><strong>{label}</strong>{help && <small>{help}</small>}</span>
      <input type="checkbox" className="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
    </label>
  );
}
