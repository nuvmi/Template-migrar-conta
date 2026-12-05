// /saude/relatorio — Relatório mensal de disponibilidade por unidade e por câmera: % no ar, % gravando,
// quedas, maior queda e tempo em manutenção (separado, não conta como falha). Imprimir/salvar PDF e CSV.
// Gerar o relatório fica registrado no registro de atividades.
import { useMemo, useState } from 'react';
import type { AvailabilityReportData } from '../../api/client';
import { useHealthActions } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Button, EmptyState, PageHeader, SelectField } from '../../components/ui';
import { brDateTime, brDay } from '../../lib/dates';
import { durationText, type ReportUnit } from '../../lib/health';
import { cx } from '../../lib/core';
import { ReportSettingsForm, useCanConfigureReport } from './painel/ReportSettings';
import { unitKey, useHealthData } from './painel/useHealthData';
import { useHealthAbilities } from './shared';

const pct = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const mins = (m: number) => (m ? durationText(m * 60_000) : '—');
const monthName = (month: string) => {
  const t = new Date(`${month}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const tone = (v: number | null) => (v === null ? '' : v >= 99 ? 'hl-t-ok' : v >= 96 ? 'hl-t-warn' : 'hl-t-bad');

function monthOptions(today: string, count = 12) {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const v = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    return { value: v, label: i === 0 ? `${monthName(v)} (até hoje)` : monthName(v) };
  });
}

function toCsv(r: AvailabilityReportData, label: (u: ReportUnit) => string) {
  const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const n = (v: number | null) => (v === null ? '' : v.toLocaleString('pt-BR'));
  const lines = [['Empresa', 'Unidade', 'Câmera', '% no ar', '% gravando', 'Quedas', 'Maior queda (min)', 'Fora do ar (min)', 'Em manutenção (min)'].map(q).join(';')];
  for (const u of r.units) {
    for (const row of u.rows) {
      const a = row.availability;
      lines.push([u.companyName, label(u), row.name, n(a.upPct), n(a.recPct), a.drops, a.longestMin, a.downMin, a.maintenanceMin].map(q).join(';'));
    }
    lines.push([u.companyName, label(u), 'Total da unidade', n(u.upPct), n(u.recPct), u.drops, u.longestMin, '', u.maintenanceMin].map(q).join(';'));
  }
  return '﻿' + lines.join('\r\n');
}

export function AvailabilityReportPage() {
  const data = useHealthData();
  const abilities = useHealthAbilities();
  const canConfigure = useCanConfigureReport();
  const { report } = useHealthActions();
  const { toast } = useFeedback();
  const today = brDay(data.now);
  const months = useMemo(() => monthOptions(today), [today]);
  const [month, setMonth] = useState(months[1]?.value ?? months[0].value);
  const units = useMemo(() => {
    const map = new Map<string, { key: string; name: string; company: string; companyId: string; count: number }>();
    for (const c of data.cameras) {
      const k = unitKey(c), cur = map.get(k);
      if (cur) cur.count++; else map.set(k, { key: k, name: data.unitName(c), company: data.company(c.companyId)?.name ?? '', companyId: c.companyId ?? '', count: 1 });
    }
    return [...map.values()].sort((a, b) => a.company.localeCompare(b.company) || a.name.localeCompare(b.name));
  }, [data.cameras, data.companies]);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const chosen = picked ?? new Set(units.map(u => u.key));
  const [result, setResult] = useState<AvailabilityReportData | null>(null);
  const [busy, setBusy] = useState(false);
  const companies = [...new Set(units.map(u => u.companyId))];
  const reportCompanies = data.companies.filter(c => companies.includes(c.id));

  const unitLabel = (u: ReportUnit) => data.companies.flatMap(c => c.units ?? []).find(x => x.id === u.unitId)?.name ?? u.unit;
  const toggle = (key: string) => setPicked(() => { const n = new Set(chosen); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const generate = async () => {
    if (!chosen.size) { toast('Escolha pelo menos uma unidade.', 'warning'); return; }
    setBusy(true);
    try { const r = await report(month, [...chosen]); setResult(r); toast('Relatório gerado. Ficou registrado no registro de atividades.', 'success'); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível gerar o relatório.', 'danger'); }
    finally { setBusy(false); }
  };
  const download = () => {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([toCsv(result, unitLabel)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `disponibilidade-${result.month}.csv`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!abilities.report) {
    return (
      <div className="hl-page">
        <PageHeader title="Relatório de disponibilidade" actions={<Button to="/saude" icon="chevronLeft">Saúde das câmeras</Button>} />
        <EmptyState title="Você não pode gerar este relatório" description="Peça ao administrador a permissão &quot;Gerar relatório de disponibilidade&quot;." />
      </div>
    );
  }

  return (
    <div className="hl-page hl-report-page">
      <PageHeader title="Relatório de disponibilidade" description="Por unidade e por câmera, para mostrar ao cliente ou ao síndico que o serviço está sendo cumprido."
        actions={<>
          <Button to="/saude" icon="chevronLeft" variant="ghost">Saúde das câmeras</Button>
          {result && <Button icon="download" onClick={download}>Baixar CSV</Button>}
          {result && <Button icon="file" variant="primary" onClick={() => window.print()}>Imprimir ou salvar PDF</Button>}
        </>} />

      <div className="hl-report-grid">
        <section className="card hl-noprint" aria-labelledby="hl-rep-form">
          <div className="card-header"><h2 className="card-title" id="hl-rep-form">O que entra</h2></div>
          <div className="card-body section-stack">
            <SelectField id="hl-rep-month" label="Mês" value={month} onChange={e => { setMonth(e.target.value); setResult(null); }} options={months} />
            <fieldset className="hl-units-pick">
              <legend>Unidades <button type="button" className="link" onClick={() => setPicked(chosen.size === units.length ? new Set() : new Set(units.map(u => u.key)))}>{chosen.size === units.length ? 'Tirar todas' : 'Marcar todas'}</button></legend>
              {units.map(u => (
                <label key={u.key} className="hl-check">
                  <input type="checkbox" checked={chosen.has(u.key)} onChange={() => { toggle(u.key); setResult(null); }} />
                  <span><strong>{u.name}</strong><small>{[companies.length > 1 ? u.company : '', `${u.count} ${u.count === 1 ? 'câmera' : 'câmeras'}`].filter(Boolean).join(' · ')}</small></span>
                </label>
              ))}
            </fieldset>
            <Button variant="primary" icon="chart" disabled={busy || !chosen.size} onClick={generate}>{busy ? 'Gerando…' : 'Gerar relatório'}</Button>
            <p className="hl-small muted">Gerar o relatório fica no registro de atividades.</p>
          </div>
        </section>
        {canConfigure && reportCompanies.length > 0 && (
          <section className="card hl-noprint" aria-labelledby="hl-rep-mail">
            <div className="card-header"><h2 className="card-title" id="hl-rep-mail">Envio automático</h2></div>
            <div className="card-body section-stack"><ReportSettingsForm companyIds={reportCompanies.map(c => c.id)} inline /></div>
          </section>
        )}
      </div>

      {result ? <ReportView r={result} label={unitLabel} /> : (
        <div className="card hl-noprint"><EmptyState title="Escolha o mês e as unidades" description="O relatório mostra % no ar, % gravando, quedas e a maior queda. O tempo em manutenção fica separado e não conta como falha." /></div>
      )}
    </div>
  );
}

function ReportView({ r, label }: { r: AvailabilityReportData; label: (u: ReportUnit) => string }) {
  const cams = r.units.reduce((t, u) => t + u.rows.length, 0);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((t, v) => t + v, 0) / xs.length) * 10) / 10 : null);
  const allRows = r.units.flatMap(u => u.rows);
  const up = avg(allRows.map(x => x.availability.upPct));
  const rec = avg(allRows.map(x => x.availability.recPct).filter((v): v is number => v !== null));
  const maint = r.units.reduce((t, u) => t + u.maintenanceMin, 0);
  return (
    <article className="hl-report" aria-labelledby="hl-rep-title">
      <header className="hl-report-head">
        <div>
          <span className="eyebrow">NUVMI Vision · relatório de disponibilidade</span>
          <h2 id="hl-rep-title">{monthName(r.month)}</h2>
          <p className="muted">De {brDateTime(r.from)} a {brDateTime(r.to)} · {r.units.length} {r.units.length === 1 ? 'unidade' : 'unidades'}, {cams} câmeras · gerado por {r.generatedBy} em {brDateTime(r.generatedAt)}</p>
        </div>
      </header>
      <div className="hl-report-kpis">
        <div><span>No ar</span><strong className={tone(up)}>{pct(up)}</strong></div>
        <div><span>Gravando</span><strong className={tone(rec)}>{pct(rec)}</strong></div>
        <div><span>Quedas</span><strong>{r.units.reduce((t, u) => t + u.drops, 0)}</strong></div>
        <div><span>Em manutenção</span><strong>{mins(maint)}</strong></div>
      </div>
      <p className="hl-small muted">O tempo em manutenção fica separado: não conta como falha nem entra no % no ar.</p>

      <h3 className="hl-h3">Por unidade</h3>
      <UnitTable units={r.units} label={label} />

      {r.units.map(u => (
        <section key={(u.unitId ?? '') + u.companyName} className="hl-report-unit">
          <h3 className="hl-h3">{label(u)}<small> · {u.companyName}</small></h3>
          <div className="hl-table-wrap">
            <table className="data-table hl-table hl-rtable">
              <thead><tr><th scope="col">Câmera</th><th scope="col">% no ar</th><th scope="col">% gravando</th><th scope="col">Quedas</th><th scope="col">Maior queda</th><th scope="col">Fora do ar</th><th scope="col">Em manutenção</th></tr></thead>
              <tbody>
                {u.rows.map(row => { const a = row.availability; return (
                  <tr key={row.cameraId}>
                    <td><strong>{row.name}</strong></td>
                    <td className={tone(a.upPct)}>{pct(a.upPct)}</td>
                    <td className={tone(a.recPct)}>{a.recPct === null ? <span className="muted">não grava contínuo</span> : pct(a.recPct)}</td>
                    <td>{a.drops}</td><td>{mins(a.longestMin)}</td><td>{mins(a.downMin)}</td><td>{mins(a.maintenanceMin)}</td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <footer className="hl-report-foot">% no ar: tempo com sinal fora da manutenção. % gravando: tempo com arquivo novo nas câmeras de gravação contínua. Queda: período sem sinal.</footer>
    </article>
  );
}

function UnitTable({ units, label }: { units: ReportUnit[]; label: (u: ReportUnit) => string }) {
  return (
    <div className="hl-table-wrap">
      <table className="data-table hl-table hl-rtable">
        <thead><tr><th scope="col">Unidade</th><th scope="col">Câmeras</th><th scope="col">% no ar</th><th scope="col">% gravando</th><th scope="col">Quedas</th><th scope="col">Maior queda</th><th scope="col">Em manutenção</th></tr></thead>
        <tbody>
          {units.map(u => (
            <tr key={(u.unitId ?? '') + u.companyName}>
              <td><strong>{label(u)}</strong><span className="muted">{u.companyName}</span></td>
              <td>{u.rows.length}</td>
              <td className={cx(tone(u.upPct))}>{pct(u.upPct)}</td>
              <td className={tone(u.recPct)}>{pct(u.recPct)}</td>
              <td>{u.drops}</td><td>{mins(u.longestMin)}</td><td>{mins(u.maintenanceMin)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

