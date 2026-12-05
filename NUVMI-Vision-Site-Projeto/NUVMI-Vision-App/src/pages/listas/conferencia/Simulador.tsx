// Simulador da demonstração (Passo 6): simula a leitura de uma placa numa câmera, uma leitura distante (para testar o
// possível clone) ou um rosto parecido com uma pessoa de interesse. Só aparece quando a API tem simulateRead (modo demo).
import { useState } from 'react';
import { Link } from 'react-router';
import { useCollection, useWatchActions } from '../../../api/hooks';
import type { PlateClone, WatchHit } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Icon, SelectField, TextField } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { cx } from '../../../lib/core';
import { nowIso } from '../../../lib/dates';
import { displayPlate, normalizePlate, plateFormat, vehicleColors, vehicleTypes, watchStatusNow } from '../../../lib/watchlists';
import { PlateTag } from '../shared';

/** ~120 km ao norte da câmera (1° de latitude ≈ 111 km). */
const REMOTE_DEG = 1.08;
const REMOTE_GAP_MIN = 20;

interface SimResult { hits: WatchHit[]; clone: PlateClone | null; plate: string; face?: boolean }

interface Props { plate?: string; cameraId?: string; personId?: string; label?: string; variant?: string }

/** Botão discreto "Simular leitura" (só na demonstração). */
export function SimulateReadButton({ plate, cameraId, personId, label = 'Simular leitura', variant = 'ghost' }: Props) {
  const { simulateRead } = useWatchActions();
  const { openModal, closeModal } = useFeedback();
  if (!simulateRead) return null;
  return (
    <Button variant={variant} icon="play" className="cf-sim-btn"
      onClick={() => openModal({ title: 'Simular leitura (demonstração)', body: <SimulateForm plate={plate} cameraId={cameraId} personId={personId} onDone={closeModal} /> })}>
      {label}
    </Button>
  );
}

function SimulateForm({ plate: initialPlate = '', cameraId: initialCamera, personId, onDone }: Omit<Props, 'label' | 'variant'> & { onDone: () => void }) {
  const { simulateRead, simulateFace } = useWatchActions();
  const { data: cameras } = useVisibleCameras();
  const { data: entries } = useCollection('watchEntries');
  const me = useMyPermissions();
  const now = nowIso();
  const people = simulateFace ? entries.filter(e => e.kind === 'person' && watchStatusNow(e, now) === 'active') : [];
  const [mode, setMode] = useState<'plate' | 'face'>(personId && people.some(p => p.id === personId) ? 'face' : 'plate');
  const [plate, setPlate] = useState(initialPlate);
  const [cameraId, setCameraId] = useState(initialCamera && cameras.some(c => c.id === initialCamera) ? initialCamera : cameras[0]?.id ?? '');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [type, setType] = useState('');
  const [remote, setRemote] = useState(false);
  const [person, setPerson] = useState(personId && people.some(p => p.id === personId) ? personId : people[0]?.id ?? '');
  const [similarity, setSimilarity] = useState('87');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SimResult | null>(null);

  const entry = people.find(p => p.id === person);
  const faceCameras = cameras.filter(c => !entry || c.companyId === entry.companyId);
  const faceCamera = faceCameras.some(c => c.id === cameraId) ? cameraId : faceCameras[0]?.id ?? '';
  const canClones = me.tier === 'plataforma' || me.can('clones.review');

  const run = async () => {
    setError('');
    if (mode === 'face') {
      if (!simulateFace || !entry) { setError('Escolha uma pessoa de interesse ativa.'); return; }
      const pct = Number(similarity);
      if (!faceCamera) { setError('Escolha a câmera.'); return; }
      if (!(pct >= 50 && pct <= 99)) { setError('Use uma semelhança entre 50% e 99%.'); return; }
      setBusy(true);
      try { const hit = await simulateFace(entry.id, faceCamera, pct / 100); setResult({ hits: [hit], clone: null, plate: '', face: true }); }
      catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível simular.'); }
      finally { setBusy(false); }
      return;
    }
    const p = normalizePlate(plate);
    if (!plateFormat(p)) { setError('Digite uma placa válida (ABC1D23 ou ABC-1234).'); document.getElementById('cf-sim-plate')?.focus(); return; }
    const cam = cameras.find(c => c.id === cameraId);
    if (!cam) { setError('Escolha a câmera.'); return; }
    const vehicle = model || color || type ? { model: model.trim() || 'Não identificado', color: color || 'Não identificada', type: type || 'Carro' } : undefined;
    setBusy(true);
    try {
      if (!remote) {
        const r = await simulateRead!({ plate: p, cameraId: cam.id, vehicle });
        setResult({ hits: r.hits, clone: r.clone, plate: p });
      } else {
        // Passa aqui há 20 min e, agora, numa câmera de rede parceira a ~120 km: rápido demais para ser o mesmo carro.
        const before = new Date(Date.parse(nowIso()) - REMOTE_GAP_MIN * 60_000).toISOString();
        const here = await simulateRead!({ plate: p, cameraId: cam.id, vehicle, at: before });
        const far = await simulateRead!({
          plate: p, cameraId: null, vehicle: vehicle ? { ...vehicle, color: vehicle.color === 'Preta' ? 'Prata' : 'Preta' } : { model: 'Onix', color: 'Preta', type: 'Carro' },
          remote: { place: 'Rodovia de exemplo · km 120 (rede parceira)', city: 'Interior (exemplo)', lat: cam.lat + REMOTE_DEG, lng: cam.lng }
        });
        setResult({ hits: here.hits, clone: far.clone ?? here.clone, plate: p });
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível simular.'); }
    finally { setBusy(false); }
  };

  if (result) {
    return (
      <div className="cf-sim">
        <div className="cf-sim-result">
          {result.face ? <p><strong>Rosto simulado.</strong> O alerta entra como “possível correspondência” e espera a conferência.</p>
            : <p className="cf-sim-plate-line"><PlateTag text={result.plate} size="sm" /> <span>Leitura simulada{remote ? ' aqui e a ~120 km' : ''}.</span></p>}
          {result.hits.length > 0 ? (
            <ul className="cf-sim-links">
              {result.hits.map(h => (
                <li key={h.id}><Icon name="bell" size={15} /><Link className="link" to={`/alertas/${encodeURIComponent(h.eventId)}`} onClick={onDone}>Abrir o alerta gerado</Link>
                  {h.passes.length > 1 && <Badge tone="info">{h.passes.length} passagens juntas</Badge>}</li>
              ))}
            </ul>
          ) : !result.face && <p className="cf-muted">Nenhum alerta: a placa não está em nenhuma lista ativa que vale nesta câmera e neste horário.</p>}
          {result.clone && (
            <p className="cf-sim-links"><Icon name="copy" size={15} />
              {canClones ? <Link className="link" to={`/listas-alerta/clones/${encodeURIComponent(result.clone.id)}`} onClick={onDone}>Ver o possível clone ({result.clone.distanceKm.toLocaleString('pt-BR')} km em {result.clone.minutes} min)</Link>
                : <span>Possível clone gerado ({result.clone.distanceKm.toLocaleString('pt-BR')} km em {result.clone.minutes} min). Quem avalia clones vai conferir.</span>}
            </p>
          )}
          {remote && !result.clone && <p className="cf-muted">Nenhum clone novo: já existe um possível clone desta placa esperando avaliação.</p>}
        </div>
        <div className="cf-modal-actions">
          <Button onClick={() => { setResult(null); setError(''); }} icon="refresh">Simular outra</Button>
          <Button variant="primary" onClick={onDone}>Fechar</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="cf-sim">
      <p className="cf-muted">Só para testar a demonstração: nada é lido de uma câmera de verdade.</p>
      {people.length > 0 && (
        <div className="segmented cf-sim-mode" role="tablist" aria-label="O que simular">
          <button type="button" role="tab" aria-selected={mode === 'plate'} className={cx(mode === 'plate' && 'active')} onClick={() => { setMode('plate'); setError(''); }}>Placa</button>
          <button type="button" role="tab" aria-selected={mode === 'face'} className={cx(mode === 'face' && 'active')} onClick={() => { setMode('face'); setError(''); }}>Simular rosto</button>
        </div>
      )}
      {mode === 'plate' ? <>
        <div className="cf-sim-grid">
          <TextField id="cf-sim-plate" label="Placa" value={plate} maxLength={8} placeholder="ABC1D23" autoComplete="off"
            onChange={e => setPlate(e.target.value.toUpperCase())} help={plate && plateFormat(plate) ? `Formato ${plateFormat(plate) === 'old' ? 'antigo' : 'Mercosul'}: ${displayPlate(plate)}` : undefined} />
          <SelectField label="Câmera" value={cameraId} onChange={e => setCameraId(e.target.value)}
            options={cameras.length ? cameras.map(c => ({ value: c.id, label: c.name })) : [{ value: '', label: 'Nenhuma câmera visível' }]} />
          <TextField label="Modelo (opcional)" value={model} maxLength={30} placeholder="Ex.: Onix" onChange={e => setModel(e.target.value)} />
          <SelectField label="Cor (opcional)" value={color} onChange={e => setColor(e.target.value)} options={[{ value: '', label: 'Não informar' }, ...vehicleColors.map(c => ({ value: c, label: c }))]} />
          <SelectField label="Tipo (opcional)" value={type} onChange={e => setType(e.target.value)} options={[{ value: '', label: 'Não informar' }, ...vehicleTypes.map(c => ({ value: c, label: c }))]} />
        </div>
        <label className="cf-sim-check">
          <input type="checkbox" checked={remote} onChange={e => setRemote(e.target.checked)} />
          <span><strong>Leitura em rede parceira longe daqui (testar clone)</strong>
            <small>Simula esta placa nesta câmera há {REMOTE_GAP_MIN} min e agora num ponto fictício a ~120 km.</small></span>
        </label>
      </> : (
        <div className="cf-sim-grid">
          <SelectField label="Pessoa de interesse" value={person} onChange={e => setPerson(e.target.value)}
            options={people.map(p => ({ value: p.id, label: [p.person?.reference, p.person?.name].filter(Boolean).join(' · ') }))} />
          <SelectField label="Câmera" value={faceCamera} onChange={e => setCameraId(e.target.value)}
            options={faceCameras.length ? faceCameras.map(c => ({ value: c.id, label: c.name })) : [{ value: '', label: 'Nenhuma câmera desta empresa' }]} />
          <TextField label="Semelhança (%)" type="number" min={50} max={99} value={similarity} onChange={e => setSimilarity(e.target.value)}
            help="O alerta de rosto é sempre “possível correspondência”." />
        </div>
      )}
      {error && <p className="cf-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
      <div className="cf-modal-actions">
        <Button onClick={onDone}>Cancelar</Button>
        <Button variant="primary" icon="play" onClick={() => void run()} disabled={busy}>{busy ? 'Simulando…' : 'Simular'}</Button>
      </div>
    </div>
  );
}
