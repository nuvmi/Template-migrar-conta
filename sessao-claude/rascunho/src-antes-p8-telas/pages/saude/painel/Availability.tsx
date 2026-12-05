// Disponibilidade: um traço por dia nos últimos 30 dias (clique mostra as quedas do dia) e por unidade (hoje e 30 dias).
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { cx } from '../../../lib/core';
import { brDay } from '../../../lib/dates';
import { dailyAvailability, dayStart, durationText, groupAvailability, lastDays, clockBr } from '../../../lib/health';
import { unitKey, type HealthData } from './useHealthData';

const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const tone = (v: number) => (v >= 99 ? 'ok' : v >= 96 ? 'warn' : 'bad');
const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function DailyBars({ data }: { data: HealthData }) {
  const today = brDay(data.now);
  const days = useMemo(() => dailyAvailability(data.cameras, data.problems, data.maintenances, lastDays(today, 30), data.now),
    // recalcula quando as listas mudam ou o dia vira (não a cada tique)
    [data.cameras, data.problems, data.maintenances, today]);
  const [picked, setPicked] = useState<string | null>(null);
  const avg = days.length ? Math.round((days.reduce((t, d) => t + d.pct, 0) / days.length) * 10) / 10 : 100;
  const worst = days.reduce((w, d) => (d.pct < w.pct ? d : w), days[0]);
  const ids = new Set(data.cameras.map(c => c.id));

  const drops = picked ? (() => {
    const from = Date.parse(dayStart(picked)), to = from + 86_400_000;
    return data.problems.filter(p => ids.has(p.cameraId) && p.check === 'no_signal' && Date.parse(p.since) < to && (p.until ? Date.parse(p.until) : Date.parse(data.now)) > from)
      .sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
  })() : [];
  const sel = picked ? days.find(d => d.day === picked) : null;

  return (
    <section className="card hl-side" aria-labelledby="hl-days-title">
      <div className="card-header"><h2 className="card-title" id="hl-days-title">Disponibilidade · últimos 30 dias</h2></div>
      <div className="card-body">
        <div className="hl-bars" role="group" aria-label="Disponibilidade por dia">
          {days.map(d => (
            <button key={d.day} type="button" className={cx('hl-bar', `hl-bar-${tone(d.pct)}`, picked === d.day && 'active')}
              style={{ ['--h' as string]: `${Math.max(8, 100 - (100 - d.pct) * 6)}%` }}
              aria-pressed={picked === d.day} aria-label={`${dm(d.day)}: ${pct(d.pct)} no ar`} title={`${dm(d.day)} · ${pct(d.pct)}`}
              onClick={() => setPicked(picked === d.day ? null : d.day)} />
          ))}
        </div>
        <div className="hl-bars-axis"><span>{dm(days[0]?.day ?? today)}</span><span>hoje</span></div>
        <p className="hl-small muted">Média {pct(avg)}{worst && worst.pct < 100 ? ` · pior dia ${dm(worst.day)} (${pct(worst.pct)})` : ''}. Toque num dia para ver as quedas.</p>
        {sel && (
          <div className="hl-day">
            <div className="hl-day-head"><strong>{dm(sel.day)} · {pct(sel.pct)} no ar</strong><button type="button" className="link" onClick={() => setPicked(null)}>Fechar</button></div>
            {drops.length ? (
              <ul>
                {drops.slice(0, 8).map(p => { const c = data.camera(p.cameraId); const end = p.until ?? data.now; return (
                  <li key={p.id}>
                    {c ? <Link className="link" to={`/cameras/${c.id}?aba=saude`}>{c.name}</Link> : p.cameraId}
                    <span className="muted">{brDay(p.since) === sel.day ? clockBr(p.since) : 'antes'} – {p.until ? (brDay(end) === sel.day ? clockBr(end) : 'depois') : 'agora'} · {durationText(Date.parse(end) - Date.parse(p.since))}</span>
                  </li>
                ); })}
                {drops.length > 8 && <li className="muted">e mais {drops.length - 8}</li>}
              </ul>
            ) : <p className="muted hl-small">Nenhuma queda de sinal neste dia.</p>}
          </div>
        )}
      </div>
    </section>
  );
}

export function UnitAvailability({ data, unit, onUnit }: { data: HealthData; unit: string; onUnit: (key: string) => void }) {
  const today = brDay(data.now);
  const units = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const c of data.cameras) map.set(unitKey(c), [...(map.get(unitKey(c)) ?? []), c.id]);
    const from30 = dayStart(lastDays(today, 30)[0]), fromToday = dayStart(today);
    return [...map.entries()].map(([key, ids]) => {
      const cam = data.camera(ids[0])!;
      const company = data.company(cam.companyId);
      return {
        key, name: data.unitName(cam), company: company?.name ?? '', count: ids.length,
        today: groupAvailability(ids, data.problems, data.maintenances, fromToday, data.now, data.cameras),
        month: groupAvailability(ids, data.problems, data.maintenances, from30, data.now, data.cameras)
      };
    }).sort((a, b) => a.today - b.today || a.name.localeCompare(b.name));
  }, [data.cameras, data.problems, data.maintenances, data.companies, today, Math.floor(Date.parse(data.now) / 60_000)]);
  if (!units.length) return null;
  return (
    <section className="card hl-side" aria-labelledby="hl-units-title">
      <div className="card-header"><h2 className="card-title" id="hl-units-title">Por unidade</h2></div>
      <div className="card-body">
        <div className="hl-units-head"><span>Unidade</span><span>Hoje</span><span>30 dias</span></div>
        <ul className="hl-units">
          {units.map(u => (
            <li key={u.key}>
              <button type="button" className={cx('hl-unit', unit === u.key && 'active')} aria-pressed={unit === u.key} onClick={() => onUnit(unit === u.key ? '' : u.key)}>
                <span className="hl-unit-name"><strong>{u.name}</strong>{u.company && <small>{u.company}</small>}</span>
                <span className={cx('hl-unit-pct', `hl-t-${tone(u.today)}`)}>{pct(u.today)}</span>
                <span className="hl-unit-pct">{pct(u.month)}</span>
                <span className={cx('hl-meter', `hl-meter-${tone(u.today)}`)}><span style={{ width: `${Math.max(2, 100 - (100 - u.today) * 5)}%` }} /></span>
              </button>
            </li>
          ))}
        </ul>
        <p className="hl-small muted">Clique numa unidade para ver só as câmeras dela.</p>
      </div>
    </section>
  );
}
