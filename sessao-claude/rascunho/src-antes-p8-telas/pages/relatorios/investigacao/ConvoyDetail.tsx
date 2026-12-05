// Detalhe do par em "Andaram juntos": linha do tempo, lista das passagens e ações (vídeos e lista de alerta).
import { useState } from 'react';
import { Link } from 'react-router';
import type { ReportContext } from '../../../api/client';
import type { ConvoyResult, ConvoyRow } from '../../../api/types';
import { useClipActions, useCollection } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { brClock, brDate, brDay, nowIso } from '../../../lib/dates';
import { clipLimits } from '../../../lib/clips';
import { deltaText, reasonText } from '../../../lib/reports';
import { PlateTag } from '../../listas/shared';
import { AuditNotice, SituationBadge, cameraNameOf, recordingLink, vehicleText, whenText } from './common';

const MARGIN_MS = 60_000;
const SHOWN = 5;

/** Linha do tempo simples: uma faixa para cada placa, um ponto por encontro no período. */
function PairTimeline({ result, row }: { result: ConvoyResult; row: ConvoyRow }) {
  const from = Date.parse(result.from);
  const end = Math.max(from + 1, Math.min(Date.parse(result.to), Date.parse(nowIso())));
  const W = 600, L = 92, R = 12;
  const x = (iso: string) => L + ((Date.parse(iso) - from) / Math.max(1, end - from)) * (W - L - R);
  const day = (ms: number) => brDate(brDay(new Date(ms).toISOString())).slice(0, 5);
  return (
    <figure className="ri-timeline">
      <svg viewBox={`0 0 ${W} 86`} role="img" aria-label={`Linha do tempo: ${row.times} encontros entre ${day(from)} e ${day(end)}`}>
        {[22, 52].map(y => <line key={y} x1={L} x2={W - R} y1={y} y2={y} className="ri-tl-track" />)}
        <text x={0} y={26} className="ri-tl-label">{result.plate}</text>
        <text x={0} y={56} className="ri-tl-label">{row.plate}</text>
        {row.passes.map((p, i) => (
          <g key={i}>
            <line x1={x(p.targetAt)} x2={x(p.otherAt)} y1={22} y2={52} className="ri-tl-link" />
            <circle cx={x(p.targetAt)} cy={22} r={5} className="ri-tl-target"><title>{`${result.plate} · ${whenText(p.targetAt)}`}</title></circle>
            <circle cx={x(p.otherAt)} cy={52} r={5} className="ri-tl-other"><title>{`${row.plate} · ${whenText(p.otherAt)} (${deltaText(p.deltaSec)})`}</title></circle>
          </g>
        ))}
        <text x={L} y={80} className="ri-tl-axis">{day(from)}</text>
        <text x={W - R} y={80} className="ri-tl-axis" textAnchor="end">{day(end)}</text>
      </svg>
    </figure>
  );
}

export function ConvoyDetail({ result, row, ctx, eventTitle }: { result: ConvoyResult; row: ConvoyRow; ctx: ReportContext; eventTitle?: string }) {
  const { can } = useMyPermissions();
  const { toast } = useFeedback();
  const clips = useClipActions();
  const { data: companies } = useCollection('companies');
  const { data: plans } = useCollection('plans');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<number | null>(null);
  const passes = all ? row.passes : row.passes.slice(0, SHOWN);
  const reason = reasonText(result.reason, eventTitle);

  const makeVideos = async () => {
    if (busy) return;
    setBusy(true);
    const company = companies.find(c => c.id === ctx.companyId);
    const limits = clipLimits(plans.find(p => p.id === company?.planId) ?? null);
    const validityDays = limits.validities.includes(7) ? 7 : (limits.validities[0] ?? 7);
    let ok = 0, failed = 0;
    // Um corte por encontro: 1 minuto antes do primeiro carro até 1 minuto depois do segundo.
    for (const p of [...row.passes].reverse()) {
      const a = Math.min(Date.parse(p.targetAt), Date.parse(p.otherAt)) - MARGIN_MS;
      const b = Math.max(Date.parse(p.targetAt), Date.parse(p.otherAt)) + MARGIN_MS;
      try {
        const clip = await clips.create({
          cameraIds: [p.cameraId], name: `Andaram juntos · ${result.plate} e ${row.plate} · ${brDate(brDay(p.targetAt))} ${brClock(p.targetAt)}`,
          start: new Date(a).toISOString(), end: new Date(b).toISOString(), speed: 'normal', eventId: null,
          options: { timestamp: true, watermark: true }, validityDays
        });
        if (clip.status === 'failed') failed++; else ok++;
      } catch { failed++; }
    }
    setBusy(false);
    setMade(ok);
    toast(failed
      ? `${ok} de ${row.passes.length} cortes pedidos. ${failed} não puderam ser gerados. Veja em Cortes e timelapses.`
      : `${ok} cortes pedidos. Eles ficam prontos em Cortes e timelapses.`, failed ? 'warning' : 'success');
  };

  const listHref = `/listas-alerta/novo?${new URLSearchParams({ placa: row.plate, motivo: `Andou junto com ${result.plate} ${row.times} vezes (${deltaText(row.avgDeltaSec)}). Motivo da pesquisa: ${reason}` })}`;

  return (
    <div className="ri-detail">
      <div className="ri-detail-head">
        <PlateTag text={result.plate} size="sm" />
        <span className="ri-detail-and">e</span>
        <PlateTag text={row.plate} size="sm" />
        <strong>{row.times} vezes</strong>
        <SituationBadge situation={row.situation} label={row.situationLabel} />
      </div>
      <p className="ri-muted">{vehicleText(row.vehicle)} · {row.side === 'after' ? 'sempre depois' : row.side === 'before' ? 'sempre antes' : 'às vezes antes, às vezes depois'} · em média {deltaText(row.avgDeltaSec)}</p>

      <PairTimeline result={result} row={row} />

      <ol className="ri-pass-list" aria-label="Passagens juntos">
        {passes.map((p, i) => (
          <li key={i}>
            <Link className="ri-pass-when" to={recordingLink(p.cameraId, p.targetAt)} title="Abrir a gravação deste momento">{whenText(p.targetAt)}</Link>
            <span className="ri-pass-cam">{cameraNameOf(ctx, p.cameraId)}</span>
            <span className="ri-pass-other">{row.plate} às {brClock(p.otherAt, true)}</span>
            <span className="ri-pass-delta">{p.deltaSec > 0 ? '+' : p.deltaSec < 0 ? '−' : ''}{deltaText(p.deltaSec).replace(/ (depois|antes)$/, '').replace('no mesmo instante', '0 s')}</span>
          </li>
        ))}
      </ol>
      {row.passes.length > SHOWN && (
        <button type="button" className="link ri-more" onClick={() => setAll(v => !v)}>{all ? 'Mostrar menos' : `+ ${row.passes.length - SHOWN} vezes`}</button>
      )}

      <div className="ri-detail-actions">
        {can('recordings.export') && (made === null
          ? <Button variant="primary" icon="film" disabled={busy} onClick={makeVideos}>{busy ? 'Pedindo cortes…' : `Ver os ${row.passes.length} vídeos`}</Button>
          : <Button variant="primary" icon="film" to="/gravacoes/cortes">Abrir os cortes</Button>)}
        {row.watchEntryId
          ? <Button icon="bell" to={`/listas-alerta/${row.watchEntryId}`}>Ver o alerta de {row.plate}</Button>
          : can('plates.lists') && <Button icon="plus" to={listHref}>Pôr {row.plate} em lista</Button>}
      </div>
      {can('recordings.export') && made === null && <p className="ri-muted ri-small">Um corte por vez que passaram juntos, de 1 minuto antes a 1 minuto depois.</p>}
      <AuditNotice>Pesquisa registrada no registro de atividades. Motivo informado: {reason}.</AuditNotice>
      {!can('recordings.export') && <p className="ri-muted ri-small"><Icon name="lock" size={12} /> Para gerar os vídeos é preciso a permissão de baixar trechos de vídeo.</p>}
    </div>
  );
}
