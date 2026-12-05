// Formulário da regra de alarme: cena com o desenho à esquerda e abas à direita
// (Detecção | Quando | Quem é avisado | Resposta). No celular, uma coluna só.
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAlertActions, useCollection, useCollectionActions } from '../../../api/hooks';
import type { AlertChannel, Camera, Perimeter, RuleShape, RuleTrigger, Severity, TimeWindow } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, Icon, PageHeader, SelectField, TextField } from '../../../components/ui';
import { useIsMobile } from '../../../hooks/useQueryParams';
import {
  blankRule, channelLabels, crossesMidnight, legacyFields, priorityLabels, ruleActiveAt, ruleObjects, ruleProblems, ruleSentence,
  scheduleSummary, triggerOptions, windowLabel
} from '../../../lib/alarmRules';
import { cx } from '../../../lib/core';
import { brClock, brWeekday, nowIso } from '../../../lib/dates';
import { BackLink, detailPath, isDemo } from '../shared';
import { RuleStage, type DrawMode } from './RuleStage';
import { PanicScene, priorityTone, ruleCompanyId, weekdayInitials, weekdayLong, weekdayName } from './ruleUi';

type TabKey = 'detect' | 'when' | 'notify' | 'response';
const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'detect', label: 'Detecção' }, { key: 'when', label: 'Quando' }, { key: 'notify', label: 'Quem é avisado' }, { key: 'response', label: 'Resposta' }
];

function tabOf(problem: string): TabKey {
  if (/^Horário \d/.test(problem)) return 'when';
  if (/quem é avisado/i.test(problem)) return 'notify';
  if (/central/i.test(problem)) return 'response';
  return 'detect';
}

const channelOrder: AlertChannel[] = ['screen', 'push', 'email', 'whatsapp', 'telegram', 'central'];
const sensitivityLabels = ['', 'Pouco sensível', 'Baixa', 'Média', 'Alta', 'Muito sensível'];
const polygonTemplate: Array<[number, number]> = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.78], [0.3, 0.78]];

interface FormProps {
  rule: Perimeter | null;
  cameras: Camera[];
  rules: Perimeter[];
  initialCamera?: string;
  panic?: boolean;
}

export function RuleForm({ rule, cameras, rules, initialCamera, panic }: FormProps) {
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const { create, update } = useCollectionActions('perimeters');
  const alerts = useAlertActions();
  const { data: groups } = useCollection('groups');
  const { data: users } = useCollection('users');
  const { data: companies } = useCollection('companies');
  const { data: centrals } = useCollection('centrals');

  const initial = useMemo<Perimeter>(() => {
    if (rule) return structuredClone(rule);
    const base = blankRule(panic ? '' : (cameras.some(c => c.id === initialCamera) ? initialCamera! : cameras[0]?.id ?? ''));
    return panic
      ? { ...base, kind: 'panic', priority: 'critical', objects: [], name: 'Pânico · ', notify: { ...base.notify, channels: ['screen', 'push', 'whatsapp'] }, responses: { ...base.responses, markRecording: false } }
      : base;
  }, [rule, panic, cameras, initialCamera]);

  const [r, setR] = useState<Perimeter>(initial);
  const current = useRef(r); current.current = r;
  const [history, setHistory] = useState<Array<RuleShape | null>>([]);
  const [mode, setMode] = useState<DrawMode>(initial.shape?.kind ?? (initial.trigger === 'cross' ? 'line' : 'polygon'));
  const [tab, setTab] = useState<TabKey>('detect');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastTest, setLastTest] = useState<string | null>(null);
  const isPanic = r.kind === 'panic';

  const visibleCompanyIds = [...new Set(cameras.map(c => c.companyId).filter(Boolean))] as string[];
  const [panicCompany, setPanicCompany] = useState<string>(() => ruleCompanyId(initial, cameras, groups) ?? visibleCompanyIds[0] ?? '');
  const camera = cameras.find(c => c.id === r.cameraId);
  const companyId = isPanic ? panicCompany : camera?.companyId ?? null;
  const company = companies.find(c => c.id === companyId);
  const companyGroups = groups.filter(g => g.companyId === companyId);
  const companyUsers = users.filter(u => u.companyId === companyId && u.status !== 'disabled');
  const actionCameras = isPanic ? cameras.filter(c => c.companyId === companyId && c.actions?.length) : camera ? [camera] : [];
  const central = company?.monitoring ? centrals.find(c => c.id === company.monitoring!.centralId) : undefined;
  const sameCamera = rules.filter(x => x.cameraId && x.cameraId === r.cameraId && x.id !== rule?.id).length;

  const set = (patch: Partial<Perimeter>) => setR(x => ({ ...x, ...patch }));
  const setResponses = (patch: Partial<Perimeter['responses']>) => setR(x => ({ ...x, responses: { ...x.responses, ...patch } }));
  const setNotify = (patch: Partial<Perimeter['notify']>) => setR(x => ({ ...x, notify: { ...x.notify, ...patch } }));

  const problems = ruleProblems(r);
  const problemsBy = (key: TabKey) => problems.filter(p => tabOf(p) === key);
  const dirty = JSON.stringify(r) !== JSON.stringify(initial);

  // ---- desenho ----
  const onShape = (shape: RuleShape | null, opts?: { continuing?: boolean }) => {
    if (!opts?.continuing) setHistory(h => [...h.slice(-49), current.current.shape]);
    set({ shape });
  };
  const undo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory(h => h.slice(0, -1));
    set({ shape: prev });
    if (prev) setMode(prev.kind);
  };
  const clear = () => onShape(null);
  const switchMode = (next: DrawMode) => {
    if (next === mode) return;
    setMode(next);
    const trigger: RuleTrigger = r.trigger === 'count' ? 'count' : next === 'line' ? 'cross' : 'enter';
    setHistory(h => [...h, r.shape]);
    set({ shape: next === 'line' ? { kind: 'line', a: [0.22, 0.62], b: [0.78, 0.55], direction: 'ab' } : null, trigger });
  };
  const addPoint = () => {
    const pts = r.shape?.kind === 'polygon' ? r.shape.points : [];
    let p: [number, number];
    if (pts.length < polygonTemplate.length && pts.length < 3) p = polygonTemplate[pts.length];
    else { const a = pts[pts.length - 1], b = pts[0]; p = [Math.round((a[0] + b[0]) * 500) / 1000, Math.round((a[1] + b[1]) * 500) / 1000]; }
    onShape({ kind: 'polygon', points: [...pts, p] });
  };
  const setDirection = (direction: 'ab' | 'ba' | 'both') => { if (r.shape?.kind === 'line') onShape({ ...r.shape, direction }); };

  // ---- canais e central (o canal "central" anda junto com a resposta "enviar para a central") ----
  const setCentral = (on: boolean) => setR(x => ({
    ...x,
    notify: { ...x.notify, channels: on ? [...new Set([...x.notify.channels, 'central' as AlertChannel])] : x.notify.channels.filter(c => c !== 'central') },
    responses: { ...x.responses, central: on ? x.responses.central ?? { zone: '', partition: '', onlyAfterConfirm: true } : null }
  }));
  const toggleChannel = (ch: AlertChannel) => {
    if (ch === 'central') { setCentral(!r.notify.channels.includes('central')); return; }
    setNotify({ channels: r.notify.channels.includes(ch) ? r.notify.channels.filter(c => c !== ch) : [...r.notify.channels, ch] });
  };

  // ---- salvar e testar ----
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (problems.length) {
      setTried(true);
      setTab(tabOf(problems[0]));
      toast(problems.length === 1 ? problems[0] : `Corrija ${problems.length} pontos antes de salvar.`, 'warning');
      return;
    }
    const clean: Perimeter = isPanic
      ? { ...r, cameraId: '', shape: null, objects: [], priority: 'critical', trigger: 'enter', name: r.name.trim() }
      : { ...r, name: r.name.trim(), responses: { ...r.responses, central: company?.monitoring ? r.responses.central : null } };
    const payload = { ...clean, companyId: companyId || null, ...legacyFields(clean) };
    setSaving(true);
    try {
      if (rule) { await update(rule.id, payload); navigate(detailPath('/perimetros', rule.id)); }
      else {
        const { id: _drop, ...rest } = payload; void _drop;
        const saved = await create(rest);
        navigate(detailPath('/perimetros', (saved as Perimeter | undefined)?.id ?? ''));
      }
      toast(isDemo() ? 'Regra salva na demonstração.' : 'Regra salva.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Não foi possível salvar a regra.', 'danger');
    } finally { setSaving(false); }
  };

  const runTest = async () => {
    if (!rule) return;
    try {
      const ev = await alerts.simulate(rule.id);
      setLastTest(ev.id);
      toast(`Ocorrência de teste criada (${ev.id}). Abra pelo link no topo da regra.`, 'success');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível testar.', 'danger'); }
  };

  // ---- partes ----
  const now = nowIso();
  const nowDay = brWeekday(now), nowClock = brClock(now);
  const activeNow = ruleActiveAt(r, nowDay, nowClock, company?.businessHours ?? []);
  const cameraOptions = [{ value: '', label: 'Selecione a câmera' }, ...cameras.map(c => ({ value: c.id, label: `${c.name}${c.unit ? ' · ' + c.unit : ''}` }))];
  if (r.cameraId && !camera) cameraOptions.push({ value: r.cameraId, label: 'Câmera indisponível' });

  const sceneCard = (
    <Card className="rg-scene-card" title={isPanic ? 'Origem do disparo' : 'Cena e desenho'}
      action={!isPanic && camera ? <span className="rg-muted">{rule ? (sameCamera ? `${sameCamera + 1} regras nesta câmera` : '1 regra nesta câmera') : sameCamera ? `A câmera já tem ${sameCamera} ${sameCamera === 1 ? 'regra' : 'regras'}` : 'Primeira regra da câmera'}</span> : undefined}>
      {isPanic ? <PanicScene /> : <>
        <RuleStage camera={camera} shape={r.shape} onChange={onShape} mode={mode} />
        <div className="rg-toolbar">
          <div className="segmented rg-seg" role="group" aria-label="Tipo de desenho">
            <button type="button" className={cx(mode === 'polygon' && 'active')} aria-pressed={mode === 'polygon'} onClick={() => switchMode('polygon')}><Icon name="target" size={14} />Área (polígono)</button>
            <button type="button" className={cx(mode === 'line' && 'active')} aria-pressed={mode === 'line'} onClick={() => switchMode('line')}><Icon name="route" size={14} />Linha de passagem</button>
          </div>
          {mode === 'polygon' && <Button className="btn-sm" icon="plus" onClick={addPoint}>Ponto</Button>}
          <Button className="btn-sm" icon="refresh" onClick={undo} disabled={!history.length}>Desfazer</Button>
          <Button className="btn-sm" icon="x" variant="ghost" onClick={clear} disabled={!r.shape}>Limpar</Button>
        </div>
        {mode === 'line' && r.shape?.kind === 'line' && (
          <div className="rg-direction">
            <span className="rg-label">Sentido que dispara</span>
            <div className="segmented rg-seg" role="group" aria-label="Sentido da passagem">
              {([['ab', 'A → B'], ['ba', 'B → A'], ['both', 'Ambos']] as const).map(([v, l]) =>
                <button key={v} type="button" className={cx(r.shape?.kind === 'line' && r.shape.direction === v && 'active')} aria-pressed={r.shape?.kind === 'line' && r.shape.direction === v} onClick={() => setDirection(v)}>{l}</button>)}
            </div>
          </div>
        )}
        <p className="rg-help">{mode === 'polygon'
          ? 'Clique na cena para marcar os cantos. Arraste os pontos para ajustar. Pelo teclado: Tab até o ponto, setas para mover (Shift = passo maior) e Delete para apagar.'
          : 'A e B são os dois lados da linha. A seta mostra o sentido que dispara. Arraste as pontas para ajustar (ou use Tab e as setas).'}</p>
        {isDemo() && <p className="rg-muted">Cena de demonstração. Coordenadas de 0 a 1 da imagem.</p>}
      </>}
    </Card>
  );

  const detectTab = isPanic ? (
    <div className="rg-tab-body">
      <div className="callout callout-info"><Icon name="info" size={17} /><span>O botão de pânico não usa câmera de detecção nem desenho. Ele é disparado pelo aplicativo, por um botão físico ou pela API, e é sempre crítico.</span></div>
      <SelectField label="Empresa" value={panicCompany} full
        onChange={e => { const id = e.target.value; setPanicCompany(id); setNotify({ groupIds: r.notify.groupIds.filter(g => groups.find(x => x.id === g)?.companyId === id), userIds: r.notify.userIds.filter(u => users.find(x => x.id === u)?.companyId === id) }); setResponses({ actionId: null }); }}
        options={visibleCompanyIds.map(id => ({ value: id, label: companies.find(c => c.id === id)?.name ?? id }))}
        help="Define quem pode ser avisado, os botões de ação e a central." />
      <div className="field"><span className="field-label">Prioridade</span><div><Badge tone="danger">Crítica</Badge> <span className="rg-muted">Sempre crítica no botão de pânico.</span></div></div>
    </div>
  ) : (
    <div className="rg-tab-body">
      <SelectField label="Câmera" value={r.cameraId} required full options={cameraOptions}
        onChange={e => { const id = e.target.value; const cam = cameras.find(c => c.id === id); set({ cameraId: id }); if (!cam?.actions?.some(a => a.id === r.responses.actionId)) setResponses({ actionId: null }); }}
        help={sameCamera ? `Esta câmera já tem ${sameCamera} ${sameCamera === 1 ? 'outra regra' : 'outras regras'}. Uma câmera pode ter várias regras.` : 'Uma câmera pode ter várias regras (áreas e horários diferentes).'} />

      <fieldset className="rg-fieldset">
        <legend>O que dispara</legend>
        <ObjectPicker value={r.objects} onChange={objects => set({ objects })} />
      </fieldset>

      <fieldset className="rg-fieldset">
        <legend>Gatilho</legend>
        <div className="rg-options" role="radiogroup" aria-label="Gatilho">
          {triggerOptions.filter(t => mode === 'line' ? t.value === 'cross' || t.value === 'count' : t.value !== 'cross').map(t => (
            <label key={t.value} className={cx('rg-option', r.trigger === t.value && 'active')}>
              <input type="radio" name="rg-trigger" checked={r.trigger === t.value} onChange={() => set({ trigger: t.value })} />
              <span><strong>{t.label}</strong><small>{t.help}</small></span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="rg-fieldset">
        <legend>Ajuste fino</legend>
        <Range label="Sensibilidade" min={1} max={5} value={r.sensitivity} onChange={v => set({ sensitivity: v })} display={`${r.sensitivity} · ${sensitivityLabels[r.sensitivity]}`}
          help="Mais sensível pega objetos pequenos ou longe, e erra mais." />
        <Range label="Confiança mínima" min={30} max={99} value={r.minConfidence} onChange={v => set({ minConfidence: v })} display={`${r.minConfidence}%`}
          help="Só dispara quando a câmera tiver pelo menos esta certeza." />
        {r.trigger === 'dwell' && <Range label="Tempo na área" min={1} max={120} value={r.dwellSeconds} onChange={v => set({ dwellSeconds: v })} display={`${r.dwellSeconds} s`}
          help="Quanto tempo o objeto precisa ficar na área para disparar." />}
      </fieldset>

      <div className="field">
        <span className="field-label" id="rg-priority">Prioridade</span>
        <div className="segmented rg-seg rg-priority" role="radiogroup" aria-labelledby="rg-priority">
          {(['critical', 'warning', 'info'] as Severity[]).map(p =>
            <button key={p} type="button" role="radio" aria-checked={r.priority === p} className={cx(r.priority === p && 'active', `rg-p-${priorityTone[p]}`)} onClick={() => set({ priority: p })}>{priorityLabels[p]}</button>)}
        </div>
        <p className="field-help">Crítica toca a sirene e aparece em destaque. Informativa só fica registrada.</p>
      </div>
    </div>
  );

  const whenTab = (
    <div className="rg-tab-body">
      <p className="rg-muted">Sem nenhum horário, a regra vale sempre. Início maior que o fim significa que a janela atravessa a meia-noite.</p>
      {r.windows.map((w, i) => <WindowRow key={i} index={i} value={w}
        onChange={next => set({ windows: r.windows.map((x, j) => j === i ? next : x) })}
        onRemove={() => set({ windows: r.windows.filter((_, j) => j !== i) })} />)}
      <div className="rg-row-actions">
        <Button className="btn-sm" icon="plus" onClick={() => set({ windows: [...r.windows, { days: [1, 2, 3, 4, 5], from: '08:00', to: '18:00' }] })}>Adicionar horário</Button>
        <Button className="btn-sm" icon="moon" variant="ghost" onClick={() => set({ windows: [...r.windows, { days: [0, 1, 2, 3, 4, 5, 6], from: '20:00', to: '06:00' }] })}>Noite (20:00 → 06:00)</Button>
        <Button className="btn-sm" icon="calendar" variant="ghost" onClick={() => set({ windows: [...r.windows, { days: [0, 6], from: '00:00', to: '23:59' }] })}>Fim de semana inteiro</Button>
      </div>
      <label className="rg-switch-row">
        <span><strong>Fora do horário comercial da empresa</strong>
          <small>{company?.businessHours?.length ? `Horário comercial: ${scheduleSummary(company.businessHours)}.` : `${company?.name ?? 'A empresa'} não tem horário comercial cadastrado: com esta opção, a regra vale o tempo todo.`}</small></span>
        <input type="checkbox" className="switch" checked={r.outsideBusinessHours} onChange={e => set({ outsideBusinessHours: e.target.checked })} />
      </label>
      <div className="rg-summary">
        <span className="rg-label">Resumo</span>
        <strong>{scheduleSummary(r.windows, r.outsideBusinessHours)}</strong>
        <span className={cx('rg-now', activeNow ? 'on' : 'off')}><span className="rg-now-dot" />
          {r.active ? `Agora (${weekdayName(nowDay).toLowerCase()}, ${nowClock}) a regra está ${activeNow ? 'ativa' : 'inativa'}.` : 'A regra está pausada: não dispara em nenhum horário.'}</span>
      </div>
      <MomentCheck rule={r} businessHours={company?.businessHours ?? []} />
    </div>
  );

  const notifyTab = (
    <div className="rg-tab-body">
      {r.trigger === 'count' && !isPanic
        ? <div className="callout callout-info"><Icon name="info" size={17} /><span>"Só contar" não gera alerta, então ninguém é avisado. A contagem alimenta os relatórios de fluxo.</span></div>
        : <>
          {!companyId && <p className="rg-muted">Escolha a câmera para ver os grupos e usuários da empresa.</p>}
          <fieldset className="rg-fieldset">
            <legend>Grupos</legend>
            {companyGroups.length ? <div className="rg-checks">{companyGroups.map(g => (
              <label key={g.id} className="rg-check"><input type="checkbox" checked={r.notify.groupIds.includes(g.id)}
                onChange={e => setNotify({ groupIds: e.target.checked ? [...r.notify.groupIds, g.id] : r.notify.groupIds.filter(x => x !== g.id) })} />
                <span><strong>{g.name}</strong><small>{g.userIds.length} {g.userIds.length === 1 ? 'pessoa' : 'pessoas'}</small></span></label>))}</div>
              : <p className="rg-muted">Esta empresa ainda não tem grupos.</p>}
          </fieldset>
          <fieldset className="rg-fieldset">
            <legend>Usuários</legend>
            {companyUsers.length ? <div className="rg-checks">{companyUsers.map(u => (
              <label key={u.id} className="rg-check"><input type="checkbox" checked={r.notify.userIds.includes(u.id)}
                onChange={e => setNotify({ userIds: e.target.checked ? [...r.notify.userIds, u.id] : r.notify.userIds.filter(x => x !== u.id) })} />
                <span><strong>{u.name}</strong><small>{u.email}</small></span></label>))}</div>
              : <p className="rg-muted">Nenhum usuário nesta empresa.</p>}
          </fieldset>
          <fieldset className="rg-fieldset">
            <legend>Por onde</legend>
            <div className="chips rg-chips">
              {channelOrder.map(ch => {
                const blocked = ch === 'central' && !company?.monitoring;
                const on = r.notify.channels.includes(ch);
                return <button key={ch} type="button" className={cx('chip', on && 'active')} aria-pressed={on} disabled={blocked && !on}
                  title={blocked ? 'A empresa não tem central de monitoramento' : undefined} onClick={() => toggleChannel(ch)}>
                  {on && <Icon name="check" size={13} />}{channelLabels[ch]}</button>;
              })}
            </div>
            <div className="callout callout-info rg-callout"><Icon name="info" size={17} />
              <span>O canal só chega a quem também o ligou nas próprias preferências, menos as críticas bloqueadas pelo administrador. <Link className="link" to="/preferencias/avisos">Ver minhas preferências de aviso</Link></span></div>
          </fieldset>
        </>}
    </div>
  );

  const actionOptions = [{ value: '', label: 'Nenhum' }, ...actionCameras.flatMap(c => c.actions.map(a => ({ value: a.id, label: isPanic ? `${a.name} · ${c.name}` : a.name })))];
  const responseTab = (
    <div className="rg-tab-body">
      <Toggle label="Gerar alerta" help="Cria a ocorrência na fila de alertas e avisa as pessoas escolhidas." checked={r.responses.alert} onChange={v => setResponses({ alert: v })} />
      {!isPanic && <>
        <Toggle label="Marcar a gravação" help="Deixa uma marca na linha do tempo das gravações." checked={r.responses.markRecording} onChange={v => setResponses({ markRecording: v })} />
        <Toggle label="Gerar corte automático" help="Salva um corte de 30 s antes a 30 s depois do disparo." checked={r.responses.autoClip} onChange={v => setResponses({ autoClip: v })} />
      </>}
      <SelectField label="Acionar um botão de ação" full value={r.responses.actionId ?? ''} options={actionOptions}
        onChange={e => setResponses({ actionId: e.target.value || null })}
        help={actionOptions.length > 1 ? 'Ex.: abrir portão, tocar sirene. Os botões são cadastrados na câmera.' : 'Esta câmera não tem botões de ação cadastrados.'} />
      <div className="rg-central">
        <Toggle label="Enviar para a central de monitoramento" disabled={!company?.monitoring}
          help={company?.monitoring ? `${central?.name ?? 'Central da empresa'} · conta ${company.monitoring.account} · partição padrão ${company.monitoring.partition || '—'}` : 'A empresa não tem central de monitoramento.'}
          checked={!!r.responses.central && !!company?.monitoring} onChange={setCentral} />
        {!company?.monitoring && companyId && (
          <p className="rg-muted">Para enviar disparos a uma central, vincule a empresa a uma central no <Link className="link" to={detailPath('/empresas', companyId)}>cadastro da empresa</Link>.</p>
        )}
        {company?.monitoring && r.responses.central && (
          <div className="form-grid rg-central-fields">
            <TextField label="Zona" required value={r.responses.central.zone} maxLength={8} inputMode="numeric" placeholder="Ex.: 03"
              onChange={e => setResponses({ central: { ...r.responses.central!, zone: e.target.value } })} />
            <TextField label="Partição" value={r.responses.central.partition} maxLength={8} placeholder={company.monitoring.partition || '01'}
              help={`Deixe vazio para usar a padrão (${company.monitoring.partition || '—'}).`}
              onChange={e => setResponses({ central: { ...r.responses.central!, partition: e.target.value } })} />
            <label className="rg-check full-width"><input type="checkbox" checked={r.responses.central.onlyAfterConfirm}
              onChange={e => setResponses({ central: { ...r.responses.central!, onlyAfterConfirm: e.target.checked } })} />
              <span><strong>Enviar só depois que o operador confirmar</strong><small>Evita mandar falso positivo para a central.</small></span></label>
          </div>
        )}
      </div>
    </div>
  );

  const panels: Record<TabKey, ReactNode> = { detect: detectTab, when: whenTab, notify: notifyTab, response: responseTab };
  const tabProblems = tried ? problemsBy(tab) : [];

  const settings = (
    <Card className="rg-settings">
      <div className="rg-head">
        <TextField label="Nome da regra" value={r.name} required maxLength={80} placeholder={isPanic ? 'Ex.: Pânico · Portaria' : 'Ex.: Jardim lateral'} onChange={e => set({ name: e.target.value })} />
        <label className="rg-active"><input type="checkbox" className="switch" checked={r.active} onChange={e => set({ active: e.target.checked })} /><span>{r.active ? 'Ligada' : 'Pausada'}</span></label>
      </div>
      <p className="rg-sentence" aria-live="polite"><Icon name="info" size={16} /><span>{ruleSentence(r)}</span></p>
      <div className="rg-tabs" role="tablist" aria-label="Partes da regra">
        {tabs.map(t => {
          const bad = tried && problemsBy(t.key).length > 0;
          return <button key={t.key} type="button" role="tab" id={`rg-tab-${t.key}`} aria-controls={`rg-panel-${t.key}`} aria-selected={tab === t.key}
            className={cx('rg-tab', tab === t.key && 'active', bad && 'has-error')} onClick={() => setTab(t.key)}>
            {t.label}{bad && <span className="rg-tab-dot" aria-label="(com problema)" />}</button>;
        })}
      </div>
      {tabProblems.length > 0 && <ul className="rg-problems" role="alert">{tabProblems.map(p => <li key={p}><Icon name="alert" size={14} />{p}</li>)}</ul>}
      <div role="tabpanel" id={`rg-panel-${tab}`} aria-labelledby={`rg-tab-${tab}`}>{panels[tab]}</div>
    </Card>
  );

  const backPath = rule ? detailPath('/perimetros', rule.id) : '/perimetros';
  const testButton = rule
    ? <Button icon="play" onClick={() => void runTest()} disabled={dirty} title={dirty ? 'Salve as mudanças antes de testar' : undefined}>Testar com a cena atual</Button>
    : null;

  return (
    <div className="section-stack an-page rg-page">
      <BackLink to={backPath} label={rule ? rule.name : 'Regras de alarme'} />
      <PageHeader title={rule ? `Editar · ${rule.name}` : isPanic ? 'Novo botão de pânico' : 'Nova regra de alarme'}
        description={isPanic ? 'Disparado pelo app, por botão físico ou pela API. Sempre crítico.' : 'Desenhe na cena, escolha o que dispara, quando vale, quem é avisado e a resposta.'}
        actions={<>{testButton}<Button type="submit" form="rg-form" icon="save" variant="primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar regra'}</Button></>} />
      {lastTest && <div className="callout rg-callout" role="status"><Icon name="checkCircle" size={17} /><span>Ocorrência de teste criada. <Link className="link" to={detailPath('/alertas', lastTest)}>Abrir a ocorrência {lastTest}</Link></span></div>}
      {rule && dirty && <p className="rg-muted">Há mudanças não salvas. Salve para testar com a nova configuração.</p>}
      <form id="rg-form" className={cx('rg-layout', mobile && 'rg-layout-mobile')} onSubmit={submit} noValidate>
        <div className="rg-col-scene">{sceneCard}</div>
        <div className="rg-col-settings">{settings}</div>
      </form>
      <div className="form-actions rg-bottom-actions">
        <Button to={backPath} variant="secondary">Cancelar</Button>
        {testButton}
        <Button type="submit" form="rg-form" icon="save" variant="primary" disabled={saving}>Salvar regra</Button>
      </div>
    </div>
  );
}

function Range({ label, min, max, value, onChange, display, help }: { label: string; min: number; max: number; value: number; onChange: (v: number) => void; display: string; help?: string }) {
  const id = `rg-range-${label.replace(/\W+/g, '-').toLowerCase()}`;
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="rg-range">
      <div className="rg-range-top"><label htmlFor={id}>{label}</label><output htmlFor={id}>{display}</output></div>
      <input id={id} type="range" min={min} max={max} step={1} value={value} onChange={e => onChange(Number(e.target.value))}
        style={{ '--rg-fill': `${fill}%` } as React.CSSProperties} aria-valuetext={display} />
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

function Toggle({ label, help, checked, onChange, disabled }: { label: string; help?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cx('rg-switch-row', disabled && 'disabled')}>
      <span><strong>{label}</strong>{help && <small>{help}</small>}</span>
      <input type="checkbox" className="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
    </label>
  );
}

function ObjectPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const groups: Array<[string, string]> = [['pessoas', 'Pessoas'], ['veiculos', 'Veículos'], ['objetos', 'Objetos']];
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  return (
    <div className="rg-objects">
      <div className="chips">
        {value.map(id => {
          const o = ruleObjects.find(x => x.id === id);
          return <button key={id} type="button" className="chip active rg-tag" onClick={() => toggle(id)} aria-label={`Tirar ${o?.label ?? id}`}>
            {o ? o.label.charAt(0).toUpperCase() + o.label.slice(1) : id}<Icon name="x" size={12} /></button>;
        })}
        {!value.length && <span className="rg-muted">Nenhum objeto escolhido.</span>}
      </div>
      <details className="rg-add-object">
        <summary><Icon name="plus" size={14} />adicionar objeto</summary>
        <div className="rg-object-groups">
          {groups.map(([key, title]) => (
            <div key={key}>
              <span className="rg-label">{title}</span>
              <div className="chips">
                {ruleObjects.filter(o => o.group === key).map(o => (
                  <button key={o.id} type="button" className={cx('chip', value.includes(o.id) && 'active')} aria-pressed={value.includes(o.id)} onClick={() => toggle(o.id)}>
                    {value.includes(o.id) && <Icon name="check" size={12} />}{o.label.charAt(0).toUpperCase() + o.label.slice(1)}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function WindowRow({ index, value, onChange, onRemove }: { index: number; value: TimeWindow; onChange: (w: TimeWindow) => void; onRemove: () => void }) {
  const toggleDay = (d: number) => onChange({ ...value, days: value.days.includes(d) ? value.days.filter(x => x !== d) : [...value.days, d].sort() });
  const night = /^\d{2}:\d{2}$/.test(value.from) && /^\d{2}:\d{2}$/.test(value.to) && crossesMidnight(value);
  return (
    <div className="rg-window">
      <div className="rg-window-top">
        <span className="rg-label">Horário {index + 1}</span>
        <button type="button" className="icon-button" aria-label={`Remover horário ${index + 1}`} onClick={onRemove}><Icon name="trash" size={15} /></button>
      </div>
      <div className="rg-days" role="group" aria-label={`Dias do horário ${index + 1}`}>
        {weekdayInitials.map((l, d) => <button key={d} type="button" className={cx('rg-day', value.days.includes(d) && 'active')} aria-pressed={value.days.includes(d)}
          aria-label={weekdayLong[d]} onClick={() => toggleDay(d)}>{l}</button>)}
      </div>
      <div className="rg-times">
        <label><span>Início</span><input type="time" className="field-control" value={value.from} onChange={e => onChange({ ...value, from: e.target.value })} /></label>
        <Icon name="chevronRight" size={16} />
        <label><span>Fim</span><input type="time" className="field-control" value={value.to} onChange={e => onChange({ ...value, to: e.target.value })} /></label>
      </div>
      <p className="rg-window-label">{windowLabel(value).replace(' (atravessa a meia-noite)', '')}{night && <Badge tone="info">atravessa a meia-noite</Badge>}</p>
    </div>
  );
}

function MomentCheck({ rule, businessHours }: { rule: Perimeter; businessHours: TimeWindow[] }) {
  const [day, setDay] = useState(2);
  const [time, setTime] = useState('02:00');
  const on = /^\d{2}:\d{2}$/.test(time) && ruleActiveAt(rule, day, time, businessHours);
  return (
    <details className="rg-moment">
      <summary>Conferir outro momento</summary>
      <div className="rg-moment-body">
        <select className="field-control" value={day} onChange={e => setDay(Number(e.target.value))} aria-label="Dia da semana">
          {weekdayLong.map((d, i) => <option key={i} value={i}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>)}
        </select>
        <input type="time" className="field-control" value={time} onChange={e => setTime(e.target.value)} aria-label="Hora" />
        <span className={cx('rg-now', on ? 'on' : 'off')}><span className="rg-now-dot" />{on ? 'Dispara neste momento' : 'Não dispara neste momento'}</span>
      </div>
    </details>
  );
}
