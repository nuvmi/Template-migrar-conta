// "+ Pedir acesso": pedido de câmeras de outra empresa ou condomínio (janela).
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useRequestActions, useRequestDirectory } from '../../../api/hooks';
import type { AccessMode } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon, Loading, SelectField, TextAreaField } from '../../../components/ui';
import { brIso } from '../../../lib/dates';
import { cameraRequestProblem, desiredDurations, modeLabels } from '../../../lib/requests';
import { bytesText, isDemo } from './shared';

const MODES: AccessMode[] = ['live', 'recording', 'download'];
const modeHelp: Record<AccessMode, string> = { live: 'Ver as câmeras agora', recording: 'Assistir a um período gravado', download: 'Receber o arquivo do período' };

/** "AAAA-MM-DDTHH:MM" (campo datetime-local, horário de Brasília) para ISO. */
const localToIso = (v: string) => (v && v.includes('T') ? brIso(v.slice(0, 10), v.slice(11, 16)) : '');

function FieldError({ id, problem }: { id: string; problem: [string, string] | null }) {
  return problem?.[0] === id ? <p className="sl-error" id={`${id}-err`} role="alert">{problem[1]}</p> : null;
}

export function NewRequestForm() {
  const { data: directory = [], isLoading } = useRequestDirectory();
  const { createCamera } = useRequestActions();
  const { toast, closeModal } = useFeedback();
  const navigate = useNavigate();
  const [companyId, setCompanyId] = useState('');
  const [cameraIds, setCameraIds] = useState<string[]>([]);
  const [wants, setWants] = useState<AccessMode[]>(['recording']);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<Array<{ name: string; bytes: number }>>([]);
  const [desired, setDesired] = useState('168');
  const [problem, setProblem] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);

  const company = directory.find(c => c.companyId === companyId);
  const allCameras = useMemo(() => directory.flatMap(d => d.cameras.map(c => ({ ...c, companyId: d.companyId }))), [directory]);
  const needsPeriod = wants.some(w => w !== 'live');

  const draft = () => ({
    companyId, cameraIds, wants, reason, attachments: files,
    period: needsPeriod && start && end ? { start: localToIso(start), end: localToIso(end) } : null,
    desiredHours: desired === '' ? null : desired === 'none' ? null : Number(desired)
  });

  const submit = async () => {
    const d = draft();
    const p: [string, string] | null = needsPeriod && start && !end ? ['rq-end', 'Informe o fim do período.'] : cameraRequestProblem(d, allCameras);
    setProblem(p);
    if (p) {
      const target = document.getElementById(p[0]);
      (target?.matches('input,select,textarea') ? target : target?.querySelector<HTMLElement>('input,button') ?? target)?.focus();
      return;
    }
    setBusy(true);
    try {
      const r = await createCamera(d);
      toast(`Pedido ${r.number} enviado a ${company?.companyName ?? 'empresa'}.`, 'success');
      closeModal();
      navigate(`/solicitacoes?aba=mine&pedido=${encodeURIComponent(r.id)}`);
    } catch (err) {
      setProblem(['rq-reason', err instanceof Error ? err.message : 'Não foi possível enviar o pedido.']);
    } finally { setBusy(false); }
  };

  const clear = (id: string) => { if (problem?.[0] === id) setProblem(null); };
  const err = (id: string) => ({ 'aria-invalid': problem?.[0] === id || undefined, 'aria-describedby': problem?.[0] === id ? `${id}-err` : undefined });

  if (isLoading) return <Loading label="Carregando empresas…" />;

  return (
    <form className="sl-new section-stack" noValidate onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="muted">Peça para ver câmeras de outra empresa ou condomínio. Quem cuida das câmeras decide e pode liberar só uma parte ou enviar só um corte.</p>

      <div>
        <SelectField id="rq-company" label="Empresa ou condomínio" required value={companyId} {...err('rq-company')}
          onChange={e => { setCompanyId(e.target.value); setCameraIds([]); clear('rq-company'); }}
          options={[{ value: '', label: directory.length ? 'Escolha…' : 'Nenhuma empresa disponível' }, ...directory.map(d => ({ value: d.companyId, label: d.companyName }))]} />
        <FieldError id="rq-company" problem={problem} />
      </div>

      <fieldset className="sl-fieldset" id="rq-cameras" tabIndex={-1} aria-describedby={problem?.[0] === 'rq-cameras' ? 'rq-cameras-err' : undefined}>
        <legend className="field-label">Câmeras <span className="required">*</span></legend>
        {!company ? <p className="sl-note">Escolha a empresa para ver as câmeras.</p> : (
          <ul className="sl-camera-pick">
            {company.cameras.map(c => (
              <li key={c.id}>
                <label>
                  <input type="checkbox" checked={cameraIds.includes(c.id)}
                    onChange={e => { setCameraIds(ids => e.target.checked ? [...ids, c.id] : ids.filter(x => x !== c.id)); clear('rq-cameras'); }} />
                  <span><strong>{c.name}</strong><small>{c.location}</small></span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <FieldError id="rq-cameras" problem={problem} />
      </fieldset>

      <fieldset className="sl-fieldset" id="rq-wants" tabIndex={-1} aria-describedby={problem?.[0] === 'rq-wants' ? 'rq-wants-err' : undefined}>
        <legend className="field-label">O que você quer <span className="required">*</span></legend>
        <div className="sl-wants">
          {MODES.map(m => (
            <label key={m} className="sl-want">
              <input type="checkbox" checked={wants.includes(m)} onChange={e => { setWants(w => e.target.checked ? [...w, m] : w.filter(x => x !== m)); clear('rq-wants'); }} />
              <span><strong>{modeLabels[m]}</strong><small>{modeHelp[m]}</small></span>
            </label>
          ))}
        </div>
        <FieldError id="rq-wants" problem={problem} />
      </fieldset>

      {needsPeriod && (
        <div className="form-grid sl-grid">
          <Labeled id="rq-start" label="Início do período" problem={problem}>
            <input id="rq-start" className="field-control" type="datetime-local" value={start} {...err('rq-start')} onChange={e => { setStart(e.target.value); clear('rq-start'); }} />
          </Labeled>
          <Labeled id="rq-end" label="Fim do período" problem={problem}>
            <input id="rq-end" className="field-control" type="datetime-local" value={end} {...err('rq-end')} onChange={e => { setEnd(e.target.value); clear('rq-end'); }} />
          </Labeled>
        </div>
      )}

      <div>
        <TextAreaField id="rq-reason" label="Motivo" required rows={3} maxLength={600} value={reason} {...err('rq-reason')}
          onChange={e => { setReason(e.target.value); clear('rq-reason'); }} placeholder="Ex.: furto de veículo, ocorrência nº 2026/00000" help="Informe o número da ocorrência, se houver." />
        <FieldError id="rq-reason" problem={problem} />
      </div>

      <div className="form-grid sl-grid">
        <div className="field">
          <label className="field-label" htmlFor="rq-file">Anexo (opcional)</label>
          <input id="rq-file" className="field-control sl-file" type="file" multiple accept=".pdf,.jpg,.jpeg,.png"
            onChange={e => setFiles([...(e.target.files ?? [])].slice(0, 5).map(f => ({ name: f.name, bytes: f.size })))} />
          <p className="field-help">{files.length ? files.map(f => `${f.name} (${bytesText(f.bytes)})`).join(', ') : 'Boletim ou ofício, em PDF ou imagem.'}
            {isDemo() && ' Na demonstração o arquivo não é enviado: guardamos só o nome e o tamanho.'}</p>
        </div>
        <SelectField id="rq-desired" label="Prazo desejado" value={desired} onChange={e => setDesired(e.target.value)}
          options={desiredDurations.map(d => ({ value: d.hours === null ? 'none' : String(d.hours), label: d.label }))} />
      </div>

      <p className="sl-explain"><Icon name="info" size={15} />Se aprovado, você recebe um link que só abre essas câmeras e esse período. O que você assistir fica registrado.</p>
      <div className="sl-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="send" disabled={busy}>{busy ? 'Enviando…' : 'Enviar pedido'}</Button>
      </div>
    </form>
  );
}

function Labeled({ id, label, problem, children }: { id: string; label: string; problem: [string, string] | null; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label} <span className="required">*</span></label>
      {children}
      <FieldError id={id} problem={problem} />
    </div>
  );
}
