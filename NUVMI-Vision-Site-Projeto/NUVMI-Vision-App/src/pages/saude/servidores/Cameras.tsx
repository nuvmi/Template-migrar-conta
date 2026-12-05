// Aba "Câmeras": cada câmera do servidor com a retenção configurada e os dias realmente gravados.
// Quem grava menos do que o configurado fica em destaque. "Mover para outro servidor" é só da equipe NUVMI.
import { useState } from 'react';
import { Link } from 'react-router';
import type { ServerCameraRow } from '../../../api/client';
import type { Camera, VideoServerInfo } from '../../../api/types';
import { useHealthActions, useServerCameras } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Loading, SelectField } from '../../../components/ui';
import { dayBr, freeSlots, isStale, serverCameraCount } from '../../../lib/health';
import { cameraPath } from '../../operacao/shared';
import { useHealthAbilities } from '../shared';
import { decimal, integer, useNow } from './parts';

const statusLabels: Record<ServerCameraRow['status'], [string, string]> = {
  online: ['No ar', 'success'], offline: ['Fora do ar', 'danger'], error: ['Com erro', 'danger'], draft: ['Rascunho', 'neutral']
};

const short = (iso: string) => { const d = dayBr(iso); return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`; };
const daysN = (n: number) => `${integer.format(n)} ${n === 1 ? 'dia' : 'dias'}`;

export function CamerasTab({ server, servers, cameras }: { server: VideoServerInfo; servers: VideoServerInfo[]; cameras: Camera[] }) {
  const { data: rows, isLoading, error } = useServerCameras(server.id);
  const { moveServer } = useHealthAbilities();
  const { openModal } = useFeedback();
  const [onlyShort, setOnlyShort] = useState(false);
  if (isLoading) return <Loading />;
  if (error) return <Card><EmptyState title="Não deu para carregar as câmeras" description={error instanceof Error ? error.message : 'Tente de novo em instantes.'} /></Card>;
  const list = rows ?? [];
  const shortRows = list.filter(r => r.recordedDays < r.retention);
  const shown = onlyShort ? shortRows : list;
  const others = server.otherCameras;

  const move = (row: ServerCameraRow) => openModal({
    title: `Mover para outro servidor · ${row.name}`,
    body: <MoveForm row={row} server={server} servers={servers} cameras={cameras} />
  });

  const headers = ['Câmera', 'Empresa', 'Situação', 'Problema', 'Gravados / configurados', 'Desde', 'GB por dia', ...(moveServer ? [''] : [])];
  return (
    <Card title="Câmeras neste servidor" action={
      <div className="sv-cam-filter" role="group" aria-label="Mostrar">
        <button type="button" className={!onlyShort ? 'is-on' : ''} aria-pressed={!onlyShort} onClick={() => setOnlyShort(false)}>Todas · {list.length}</button>
        <button type="button" className={onlyShort ? 'is-on' : ''} aria-pressed={onlyShort} onClick={() => setOnlyShort(true)}>Gravando menos · {shortRows.length}</button>
      </div>
    }>
      <p className="sv-muted sv-cam-intro">
        {list.length} {list.length === 1 ? 'câmera' : 'câmeras'} dos clientes nesta lista{others ? ` e mais ${integer.format(others)} de outros clientes` : ''}.
        {' '}“Gravados” é o dia mais antigo que ainda está no disco.
      </p>
      <DataTable className="sv-cam-table" headers={headers} rowKeys={shown.map(r => r.cameraId)}
        empty={onlyShort ? 'Todas as câmeras gravam os dias configurados.' : 'Nenhuma câmera dos clientes neste servidor.'}
        rows={shown.map(r => {
          const lacking = r.recordedDays < r.retention;
          const [label, tone] = statusLabels[r.status];
          return [
            <Link className="sv-cam-name" to={cameraPath(r.cameraId)}>{lacking && <span className="sv-flag" aria-hidden="true" />}{r.name}</Link>,
            <span className="sv-muted">{r.companyName || '—'}</span>,
            <Badge tone={tone}>{label}</Badge>,
            r.problem ? <span className="sv-problem">{r.problem}</span> : <span className="sv-muted">—</span>,
            <span className={`sv-retention${lacking ? ' is-short' : ''}`}>
              <strong>{daysN(r.recordedDays)}</strong> de {daysN(r.retention)}
              {lacking && <small>faltam {daysN(r.retention - r.recordedDays)}</small>}
            </span>,
            r.oldestAt ? short(r.oldestAt) : <span className="sv-muted">sem gravação</span>,
            r.gbDay > 0 ? `${decimal.format(r.gbDay)} GB` : <span className="sv-muted">parada</span>,
            ...(moveServer ? [<Button className="btn-sm" icon="route" aria-label={`Mover ${r.name} para outro servidor`} title="Mover para outro servidor" onClick={() => move(r)}>Mover</Button>] : [])
          ];
        })} />
    </Card>
  );
}

function MoveForm({ row, server, servers, cameras }: { row: ServerCameraRow; server: VideoServerInfo; servers: VideoServerInfo[]; cameras: Camera[] }) {
  const { toast, closeModal } = useFeedback();
  const { moveCamera } = useHealthActions();
  const now = useNow();
  const options = servers
    .filter(o => o.id !== server.id && o.ownerResellerId === server.ownerResellerId && !isStale(o, now))
    .map(o => ({ server: o, slots: freeSlots(o, serverCameraCount(o, cameras)) }))
    .filter(o => o.slots > 0)
    .sort((a, b) => Number(b.server.region === server.region) - Number(a.server.region === server.region) || b.slots - a.slots);
  const [target, setTarget] = useState(options[0]?.server.id ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const chosen = options.find(o => o.server.id === target);
    if (!chosen) { toast('Escolha o servidor de destino.', 'warning'); document.getElementById('sv-move-target')?.focus(); return; }
    setBusy(true);
    try {
      await moveCamera(row.cameraId, chosen.server.id);
      toast(`${row.name} agora grava em ${chosen.server.name}.`, 'success');
      closeModal();
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível mover a câmera.', 'danger'); }
    finally { setBusy(false); }
  };

  if (!options.length) return (
    <div className="section-stack">
      <p className="sv-muted">Nenhum outro servidor tem vaga agora (com dados recentes, folga de câmeras e de disco).</p>
      <div className="sv-form-actions"><Button onClick={closeModal}>Fechar</Button></div>
    </div>
  );

  return (
    <div className="section-stack">
      <p className="sv-muted">A câmera passa a gravar no servidor escolhido. O que já foi gravado continua em {server.name} até vencer.</p>
      <SelectField id="sv-move-target" label="Servidor de destino" value={target} onChange={e => setTarget(e.target.value)} required full
        options={options.map(o => ({ value: o.server.id, label: `${o.server.name} · ${o.server.region} · cabem mais ${integer.format(o.slots)}` }))} />
      <div className="sv-form-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="primary" icon="route" disabled={busy} onClick={save}>{busy ? 'Movendo…' : 'Mover câmera'}</Button>
      </div>
    </div>
  );
}
