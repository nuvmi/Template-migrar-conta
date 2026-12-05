// Só na demonstração: menu discreto para simular problemas numa câmera e ver o painel reagir.
import { useEffect, useRef, useState } from 'react';
import type { HealthSimulation } from '../../../api/client';
import { useHealthActions } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Icon, SelectField } from '../../../components/ui';
import type { HealthData } from './useHealthData';

const kinds: Array<{ kind: HealthSimulation; label: string; done: string }> = [
  { kind: 'cover', label: 'Tampar a câmera', done: 'Imagem tampada simulada: abre "Imagem tampada" e uma ocorrência de atenção.' },
  { kind: 'rotate', label: 'Girar a câmera', done: 'Cena 40% diferente: abre "Posição alterada".' },
  { kind: 'stop_recording', label: 'Parar a gravação', done: 'Sem arquivo novo há 3 min: abre "Sem gravar", no topo da lista.' },
  { kind: 'no_signal', label: 'Derrubar o sinal', done: 'Câmera sem responder: abre "Sem sinal".' },
  { kind: 'site_down', label: 'Queda do local inteiro', done: 'Todas as câmeras do local sem sinal: viram uma linha só e um aviso.' },
  { kind: 'recover', label: 'Voltar ao normal', done: 'Leituras normais de novo: os problemas fecham e sai o aviso de volta.' }
];

export function SimulateMenu({ data }: { data: HealthData }) {
  const { simulate } = useHealthActions();
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [cam, setCam] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!simulate || !data.cameras.length) return null;
  const target = cam || data.cameras[0].id;
  const run = async (k: (typeof kinds)[number]) => {
    setBusy(true);
    try { await simulate(k.kind, target); toast(`${data.camera(target)?.name}: ${k.done}`, 'info'); setOpen(false); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não deu para simular.', 'danger'); }
    finally { setBusy(false); }
  };
  return (
    <div className="hl-sim" ref={ref}>
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen(o => !o)}><Icon name="sliders" size={15} />Simular</button>
      {open && (
        <div className="hl-sim-pop" role="dialog" aria-label="Simular problema (demonstração)">
          <p className="hl-small muted">Demonstração: simula o que as verificações automáticas detectam.</p>
          <SelectField id="hl-sim-cam" label="Câmera" value={target} onChange={e => setCam(e.target.value)}
            options={data.cameras.map(c => ({ value: c.id, label: `${c.name} · ${data.placeOf(c)}` }))} />
          <div className="hl-sim-list">
            {kinds.map(k => <button key={k.kind} type="button" className="hl-sim-item" disabled={busy} onClick={() => run(k)}>{k.label}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
