// Centrais de monitoramento (Passo 3): cadastro no parceiro (/parceiros/:id?aba=centrais), com token só de escrita
// e "Testar envio"; na empresa, qual central a atende (conta e partição) e o horário comercial.
// O token nunca volta do servidor: a tela só sabe se ele existe (tokenSet). O valor digitado vive só no formulário
// aberto e vai direto para api.centrals.saveToken, nunca para o registro da coleção.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api';
import { useCentralActions, useCollection, useCollectionActions, useSession } from '../../api/hooks';
import type { Company, MonitoringCentral, Reseller, TimeWindow } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, SelectField, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { centralKinds, crossesMidnight, windowLabel } from '../../lib/alarmRules';
import { cx } from '../../lib/core';
import { Info, detailLink, isDemo, saved } from '../administracao/shared';
import { Facts } from './shared';
import { intWithin, isHostname } from './rules';

/* ---------- Regras puras ---------- */

export const centralKindLabel = (kind: string) => centralKinds.find(k => k.value === kind)?.label ?? kind;
export const centralAddress = (c: Pick<MonitoringCentral, 'host' | 'port'>) => `${c.host || '—'}${c.port ? ':' + c.port : ''}`;
export const centralUsers = (centralId: string, companies: Company[]) => companies.filter(c => c.monitoring?.centralId === centralId);

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** Problema do endereço da central (ou null): só o host, sem http://, sem caminho e sem porta. */
export function centralHostProblem(host: string) {
  const v = host.trim();
  if (!v) return 'Informe o endereço da central.';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return 'Escreva só o endereço, sem http:// ou https://.';
  if (/[/\s]/.test(v)) return 'Escreva só o endereço, sem caminho nem espaços.';
  if (v.includes(':')) return 'Coloque a porta no campo Porta.';
  if (!IPV4.test(v) && !isHostname(v)) return 'Endereço inválido. Use um domínio (central.exemplo.test) ou um IP.';
  return null;
}

/** Centrais que podem atender a empresa: ativas, do parceiro que vende ou do integrador (e a atual, mesmo desativada). */
export function centralsForCompany(company: Pick<Company, 'resellerId' | 'integratorId'>, centrals: MonitoringCentral[], currentId?: string | null) {
  const owners = [company.resellerId, company.integratorId].filter(Boolean);
  return centrals.filter(c => (owners.includes(c.partnerId) && c.active) || c.id === currentId);
}

const DAY_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DAY_NAME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Problema do horário comercial (ou null). */
export function businessHoursProblem(windows: TimeWindow[]) {
  for (const [i, w] of windows.entries()) {
    const n = windows.length > 1 ? ` (horário ${i + 1})` : '';
    if (!w.days.length) return `Escolha pelo menos um dia${n}.`;
    if (!HHMM.test(w.from) || !HHMM.test(w.to)) return `Informe o início e o fim no formato 00:00${n}.`;
    if (w.from === w.to) return `O início e o fim não podem ser iguais${n}.`;
  }
  return null;
}

/* ---------- Parceiro: lista e cadastro ---------- */

/** Aba "Centrais de monitoramento" do parceiro. Sem `centrals.manage`, só leitura. */
export function PartnerCentrals({ partner, companies }: { partner: Reseller; companies: Company[] }) {
  const { data: all } = useCollection('centrals');
  const { data: session } = useSession();
  const me = useMyPermissions();
  const { openModal, closeModal, confirm, toast } = useFeedback();
  const actions = useCollectionActions('centrals');
  const { testSend } = useCentralActions();
  const [results, setResults] = useState<Record<string, { ok: boolean; message: string } | 'busy'>>({});
  const ownTeam = me.tier === 'plataforma' || !session?.user.resellerId || session.user.resellerId === partner.id;
  const canManage = me.can('centrals.manage') && ownTeam;
  const list = all.filter(c => c.partnerId === partner.id).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt-BR'));

  const openForm = (item: MonitoringCentral | null) => openModal({
    title: item ? `Editar ${item.name}` : 'Nova central de monitoramento',
    body: <CentralForm partnerId={partner.id} item={item} onDone={closeModal} />
  });

  async function test(c: MonitoringCentral) {
    setResults(r => ({ ...r, [c.id]: 'busy' }));
    try {
      const result = await testSend(c.id);
      setResults(r => ({ ...r, [c.id]: result }));
    } catch {
      setResults(r => ({ ...r, [c.id]: { ok: false, message: 'Não foi possível testar agora. Tente novamente.' } }));
    }
  }

  function remove(c: MonitoringCentral) {
    const using = centralUsers(c.id, companies);
    if (using.length) {
      openModal({
        title: 'Esta central está em uso',
        body: <div className="pl-modal-copy">
          <p>Não dá para excluir uma central que atende empresas. Troque a central destas empresas antes, ou apenas desative a central:</p>
          <ul>{using.map(x => <li key={x.id}><Link className="link" to={`${detailLink('/empresas', x.id)}?aba=monitoramento`} onClick={closeModal}>{x.name}</Link></li>)}</ul>
        </div>,
        footer: <Button variant="primary" onClick={closeModal}>Entendi</Button>
      });
      return;
    }
    confirm({
      title: `Excluir ${c.name}?`, body: 'Nenhuma empresa usa esta central. O token guardado no servidor também é apagado. Não dá para desfazer.',
      label: 'Excluir central', danger: true,
      async onConfirm() {
        try { await actions.remove(c.id); toast(saved('Central excluída na demonstração.', 'Central excluída.'), 'success'); }
        catch { toast('Não foi possível excluir a central. Tente novamente.', 'danger'); }
      }
    });
  }

  return (
    <Card title="Centrais de monitoramento" className="pl-ctr-card"
      action={canManage ? <Button icon="plus" variant="primary" onClick={() => openForm(null)}>Nova central</Button> : undefined}>
      <p className="pl-section-help">Para onde vão os disparos das regras de alarme das empresas deste parceiro (Sigma, SigmaWeb, Moni, Vigisoft ou Contact ID). Cada empresa escolhe a central, a conta e a partição na própria ficha.</p>
      {list.length ? (
        <ul className="pl-ctr-list">
          {list.map(c => {
            const using = centralUsers(c.id, companies);
            const result = results[c.id];
            return (
              <li key={c.id} className={cx('pl-ctr-item', !c.active && 'is-off')}>
                <div className="pl-ctr-main">
                  <span className="pl-ctr-icon" aria-hidden="true"><Icon name="server" size={18} /></span>
                  <div className="pl-ctr-text">
                    <div className="pl-ctr-title">
                      <strong>{c.name}</strong>
                      <Badge tone="info">{centralKindLabel(c.kind)}</Badge>
                      {c.active ? <Badge tone="success">Ativa</Badge> : <Badge>Desativada</Badge>}
                    </div>
                    <dl className="pl-ctr-facts">
                      <div><dt>Endereço</dt><dd className="mono">{centralAddress(c)}</dd></div>
                      <div><dt>Usuário</dt><dd>{c.username ? <span className="mono">{c.username}</span> : <span className="muted">Sem usuário</span>}</dd></div>
                      <div><dt>Token</dt><dd>{c.tokenSet
                        ? <span className="pl-key-status is-ok"><Icon name="lock" size={14} />Token definido</span>
                        : <span className={cx('pl-key-status', c.kind === 'contactid' ? 'is-neutral' : 'is-missing')}><Icon name={c.kind === 'contactid' ? 'info' : 'alert'} size={14} />Sem token</span>}</dd></div>
                      <div><dt>Empresas</dt><dd>{using.length
                        ? <span className="pl-ctr-users">{using.map((x, i) => <span key={x.id}>{i > 0 && ', '}<Link className="link" to={`${detailLink('/empresas', x.id)}?aba=monitoramento`}>{x.name}</Link></span>)}</span>
                        : <span className="muted">Nenhuma empresa usa</span>}</dd></div>
                    </dl>
                  </div>
                </div>
                <div className="pl-ctr-actions">
                  <Button icon="send" onClick={() => test(c)} disabled={result === 'busy'}>{result === 'busy' ? 'Testando…' : 'Testar envio'}</Button>
                  {canManage && <>
                    <Button icon="edit" variant="ghost" onClick={() => openForm(c)} aria-label={`Editar ${c.name}`}>Editar</Button>
                    <Button icon="trash" variant="ghost" onClick={() => remove(c)} aria-label={`Excluir ${c.name}`}>Excluir</Button>
                  </>}
                </div>
                <p className={cx('pl-ctr-result', result && result !== 'busy' && (result.ok ? 'is-ok' : 'is-fail'))} aria-live="polite">
                  {result && result !== 'busy' && <><Icon name={result.ok ? 'checkCircle' : 'alert'} size={15} />{result.message}</>}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="Nenhuma central cadastrada" description={canManage ? 'Cadastre a central que recebe os disparos das empresas deste parceiro.' : 'Este parceiro ainda não cadastrou centrais.'}
          action={canManage ? <Button icon="plus" onClick={() => openForm(null)}>Nova central</Button> : undefined} />
      )}
      <p className="pl-section-help pl-key-note"><Icon name="lock" size={14} /> O token ou a senha ficam só no servidor e nunca aparecem nesta tela, nem para quem cadastrou.</p>
      {!canManage && <p className="pl-section-help">Só a equipe NUVMI e a equipe deste parceiro com a permissão “Cadastrar centrais de monitoramento” podem alterar.</p>}
      {isDemo() && <p className="pl-section-help pl-ctr-demo"><Icon name="info" size={14} /> Na demonstração o envio é simulado. Um endereço com “falha” simula uma central fora do ar.</p>}
    </Card>
  );
}

interface CentralDraft { kind: MonitoringCentral['kind']; name: string; host: string; port: string; username: string; active: boolean }

function CentralForm({ partnerId, item, onDone }: { partnerId: string; item: MonitoringCentral | null; onDone: () => void }) {
  const actions = useCollectionActions('centrals');
  const { saveToken } = useCentralActions();
  const { toast } = useFeedback();
  const [draft, setDraft] = useState<CentralDraft>(() => ({
    kind: item?.kind ?? 'sigmaweb', name: item?.name ?? '', host: item?.host ?? '',
    port: item ? (item.port ? String(item.port) : '') : String(centralKinds.find(k => k.value === 'sigmaweb')?.defaultPort ?? ''),
    username: item?.username ?? '', active: item?.active ?? true
  }));
  // Só escrita: vazio = mantém o atual. Some junto com a janela.
  const [token, setToken] = useState('');
  const [clearToken, setClearToken] = useState(false);
  const [error, setError] = useState<{ field: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<CentralDraft>) => { setDraft(d => ({ ...d, ...patch })); setError(null); };
  const kind = centralKinds.find(k => k.value === draft.kind);

  function chooseKind(value: MonitoringCentral['kind']) {
    const before = centralKinds.find(k => k.value === draft.kind)?.defaultPort;
    const next = centralKinds.find(k => k.value === value)?.defaultPort;
    // A porta acompanha o tipo enquanto for a sugerida (ou estiver vazia).
    const keepPort = draft.port && draft.port !== String(before ?? '');
    set({ kind: value, ...(keepPort ? {} : { port: next ? String(next) : '' }) });
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const stop = (field: string, message: string) => { setError({ field, message }); (form.elements.namedItem(field) as HTMLElement | null)?.focus(); };
    if (!draft.name.trim()) return stop('ctrName', 'Dê um nome à central.');
    const hostProblem = centralHostProblem(draft.host);
    if (hostProblem) return stop('ctrHost', hostProblem);
    if (draft.port.trim() && !intWithin(draft.port, 1, 65535)) return stop('ctrPort', 'Porta: informe um número de 1 a 65535.');
    if (token && token.length > 512) return stop('ctrToken', 'O token é longo demais.');
    const record = {
      partnerId, kind: draft.kind, name: draft.name.trim(), host: draft.host.trim().toLowerCase(),
      port: draft.port.trim() ? Number(draft.port) : null, username: draft.username.trim(), active: draft.active
    };
    setBusy(true);
    try {
      // O registro nunca leva o token; ele vai só pela chamada própria.
      const id = item ? (await actions.update(item.id, record), item.id) : (await actions.create({ ...record, tokenSet: false })).id;
      if (token) await saveToken(id, token);
      else if (clearToken && item?.tokenSet) await saveToken(id, '');
      setToken('');
      onDone();
      toast(item ? saved('Central salva na demonstração.', 'Central salva.') : saved('Central cadastrada na demonstração.', 'Central cadastrada.'), 'success');
    } catch (err) {
      setError({ field: '', message: err instanceof ApiError && err.status === 403 ? 'Você não tem permissão para cadastrar centrais.' : 'Não foi possível salvar. Tente novamente.' });
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (field: string) => (error?.field === field ? error.message : undefined);
  const hadToken = !!item?.tokenSet;
  const tokenHelp = clearToken ? 'O token atual será apagado ao salvar.'
    : hadToken ? 'Já existe um token no servidor. Escreva outro só para trocar.'
      : draft.kind === 'contactid' ? 'Opcional no Contact ID.' : 'O token ou a senha que a central forneceu.';

  return (
    <form className="pl-ctr-form" onSubmit={submit} noValidate>
      <div className="form-grid ad-form-grid">
        <SelectField label="Tipo" name="ctrKind" value={draft.kind} onChange={e => chooseKind(e.target.value as MonitoringCentral['kind'])}
          options={centralKinds.map(k => ({ value: k.value, label: k.label }))} />
        <TextField label="Nome" name="ctrName" required maxLength={80} value={draft.name} onChange={e => set({ name: e.target.value })}
          placeholder="Ex.: Central Centro" aria-invalid={!!fieldError('ctrName')} help={fieldError('ctrName')} />
        <TextField label="Endereço" name="ctrHost" required maxLength={253} value={draft.host} onChange={e => set({ host: e.target.value })}
          placeholder="central.exemplo.test" autoCapitalize="none" spellCheck={false} inputMode="url" aria-invalid={!!fieldError('ctrHost')}
          help={fieldError('ctrHost') ?? 'Só o domínio ou o IP, sem http://.'} />
        <TextField label="Porta" name="ctrPort" type="number" min={1} max={65535} step={1} inputMode="numeric" value={draft.port} onChange={e => set({ port: e.target.value })}
          aria-invalid={!!fieldError('ctrPort')} help={fieldError('ctrPort') ?? (kind?.defaultPort ? `Sugerida para ${kind.label}: ${kind.defaultPort}.` : undefined)} />
        <TextField label="Usuário" name="ctrUser" maxLength={80} value={draft.username} onChange={e => set({ username: e.target.value })} autoCapitalize="none" spellCheck={false} autoComplete="off" />
        <div className="field">
          <label className="field-label" htmlFor="ctr-token">Token ou senha</label>
          <input id="ctr-token" name="ctrToken" className="field-control" type="password" autoComplete="new-password" spellCheck={false} maxLength={512}
            value={token} disabled={clearToken} placeholder={hadToken ? 'Deixe vazio para manter' : 'Cole o token aqui'}
            onChange={e => { setToken(e.target.value); setError(null); }} aria-describedby="ctr-token-help" />
          <p id="ctr-token-help" className="field-help">{fieldError('ctrToken') ?? tokenHelp}</p>
          {hadToken && (clearToken
            ? <div><Button onClick={() => setClearToken(false)} icon="refresh" variant="ghost">Manter o token</Button></div>
            : <div><Button onClick={() => { setClearToken(true); setToken(''); }} icon="trash" variant="ghost">Apagar token</Button></div>)}
        </div>
        <label className="ad-setting-switch pl-switch full-width">
          <span><strong>Central ativa</strong><small>Desativada, não aparece para as empresas e não recebe disparos.</small></span>
          <input type="checkbox" className="switch" checked={draft.active} onChange={e => set({ active: e.target.checked })} />
        </label>
      </div>
      {error && !error.field && <p className="error-message" role="alert">{error.message}</p>}
      {error?.field && <p className="sr-only" role="alert">{error.message}</p>}
      <p className="pl-section-help pl-key-note"><Icon name="lock" size={14} /> Depois de salvo, o token não aparece mais. Para conferir, use “Testar envio”.</p>
      <div className="form-actions">
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="save" disabled={busy}>{item ? 'Salvar central' : 'Cadastrar central'}</Button>
      </div>
    </form>
  );
}

/* ---------- Empresa: central e horário comercial ---------- */

export interface MonitoringDraft { centralId: string; account: string; partition: string; businessHours: TimeWindow[] }

export const monitoringDraft = (c: Company | null): MonitoringDraft => ({
  centralId: c?.monitoring?.centralId ?? '', account: c?.monitoring?.account ?? '', partition: c?.monitoring?.partition ?? '',
  businessHours: (c?.businessHours ?? []).map(w => ({ days: [...w.days], from: w.from, to: w.to }))
});

/** Problema da central e do horário (ou [campo, mensagem]). */
export function monitoringProblem(d: MonitoringDraft, options: MonitoringCentral[]): [string, string] | null {
  if (d.centralId) {
    if (!options.some(c => c.id === d.centralId)) return ['centralId', 'Escolha uma central do parceiro que vende ou do integrador.'];
    if (!d.account.trim()) return ['account', 'Informe o código da conta na central.'];
    if (!/^[0-9A-Za-z-]{1,16}$/.test(d.account.trim())) return ['account', 'Código da conta: só letras, números e hífen (até 16).'];
    if (d.partition.trim() && !/^[0-9A-Za-z]{1,8}$/.test(d.partition.trim())) return ['partition', 'Partição: só letras e números (até 8).'];
  }
  const hours = businessHoursProblem(d.businessHours);
  return hours ? ['businessHours', hours] : null;
}

export const monitoringRecord = (d: MonitoringDraft): Pick<Company, 'monitoring' | 'businessHours'> => ({
  monitoring: d.centralId ? { centralId: d.centralId, account: d.account.trim(), partition: d.partition.trim() } : null,
  businessHours: d.businessHours.map(w => ({ days: [...new Set(w.days)].sort((a, b) => a - b), from: w.from, to: w.to }))
});

/** Campos da central no formulário da empresa. */
export function MonitoringFields({ value, onChange, options, partnersNamed }: {
  value: MonitoringDraft; onChange: (patch: Partial<MonitoringDraft>) => void; options: MonitoringCentral[]; partnersNamed: string;
}) {
  const current = options.find(c => c.id === value.centralId);
  const missing = value.centralId && !current;
  return <>
    <div className="form-grid ad-form-grid pl-grid-3">
      <SelectField label="Central" name="centralId" value={missing ? '' : value.centralId} onChange={e => onChange({ centralId: e.target.value })}
        options={[{ value: '', label: 'Nenhuma' }, ...options.map(c => ({ value: c.id, label: `${c.name} · ${centralKindLabel(c.kind)}${c.active ? '' : ' (desativada)'}` }))]}
        help={options.length ? `Centrais ativas de ${partnersNamed}.` : `${partnersNamed} ainda não tem central ativa.`} />
      <TextField label="Código da conta" name="account" maxLength={16} value={value.account} disabled={!value.centralId} onChange={e => onChange({ account: e.target.value })}
        placeholder="Ex.: 0388" autoCapitalize="characters" spellCheck={false} help="Como o cliente está cadastrado na central." />
      <TextField label="Partição padrão" name="partition" maxLength={8} value={value.partition} disabled={!value.centralId} onChange={e => onChange({ partition: e.target.value })}
        placeholder="Ex.: 01" spellCheck={false} help="Cada regra pode usar outra." />
    </div>
    {missing && <Info tone="warning">A central escolhida antes não atende mais este vínculo. Escolha outra ou “Nenhuma”.</Info>}
    {current && !current.active && <Info tone="warning">{current.name} está desativada: os disparos não são enviados até reativá-la.</Info>}
  </>;
}

/** Editor do horário comercial: várias faixas, cada uma com dias e início/fim. */
export function BusinessHoursFields({ value, onChange }: { value: TimeWindow[]; onChange: (windows: TimeWindow[]) => void }) {
  const update = (i: number, patch: Partial<TimeWindow>) => onChange(value.map((w, j) => (j === i ? { ...w, ...patch } : w)));
  const toggleDay = (i: number, day: number) => {
    const days = value[i].days;
    update(i, { days: days.includes(day) ? days.filter(d => d !== day) : [...days, day].sort((a, b) => a - b) });
  };
  return (
    <div className="pl-bh" id="businessHours" tabIndex={-1}>
      {value.length ? (
        <ul className="pl-bh-list">
          {value.map((w, i) => (
            <li key={i} className="pl-bh-row">
              <div className="pl-bh-days" role="group" aria-label={`Dias do horário ${i + 1}`}>
                {DAY_SHORT.map((d, day) => (
                  <button key={day} type="button" className={cx('pl-bh-day', w.days.includes(day) && 'is-on')} aria-pressed={w.days.includes(day)}
                    aria-label={DAY_NAME[day]} title={DAY_NAME[day]} onClick={() => toggleDay(i, day)}>{d}</button>
                ))}
              </div>
              <div className="pl-bh-times">
                <label className="pl-bh-time"><span>Das</span>
                  <input type="time" className="field-control" value={w.from} onChange={e => update(i, { from: e.target.value })} aria-label={`Início do horário ${i + 1}`} />
                </label>
                <label className="pl-bh-time"><span>às</span>
                  <input type="time" className="field-control" value={w.to} onChange={e => update(i, { to: e.target.value })} aria-label={`Fim do horário ${i + 1}`} />
                </label>
                <button type="button" className="icon-button" aria-label={`Remover horário ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="trash" size={16} /></button>
              </div>
              <small className="pl-bh-summary">{w.days.length && HHMM.test(w.from) && HHMM.test(w.to) ? windowLabel(w) : 'Escolha os dias e o horário.'}</small>
            </li>
          ))}
        </ul>
      ) : <p className="pl-section-help">Sem horário comercial: as regras “fora do horário comercial” valem o tempo todo.</p>}
      <div><Button icon="plus" onClick={() => onChange([...value, { days: [1, 2, 3, 4, 5], from: '08:00', to: '18:00' }])}>Adicionar horário</Button></div>
    </div>
  );
}

/** Aba "Central de monitoramento" da ficha da empresa. */
export function CompanyMonitoring({ company, resellers, canEdit, editTo }: { company: Company; resellers: Reseller[]; canEdit: boolean; editTo: string }) {
  const { data: centrals } = useCollection('centrals');
  const central = company.monitoring ? centrals.find(c => c.id === company.monitoring!.centralId) ?? null : null;
  const owner = central ? resellers.find(r => r.id === central.partnerId) ?? null : null;
  const hours = company.businessHours ?? [];
  const edit = canEdit ? <Button to={editTo} icon="edit" variant="ghost">Editar</Button> : undefined;
  return (
    <div className="ad-split">
      <Card title="Central de monitoramento" action={edit}>
        {company.monitoring ? <>
          <Facts items={[
            ['Central', central
              ? <span className="ad-list-text"><strong>{central.name}</strong><small>{centralKindLabel(central.kind)}{owner ? <> · <Link className="link" to={`${detailLink('/parceiros', owner.id)}?aba=centrais`}>{owner.name}</Link></> : ''}</small></span>
              : 'Central removida'],
            ['Situação', central ? (central.active ? <Badge tone="success">Ativa</Badge> : <Badge tone="warning">Desativada</Badge>) : <Badge tone="danger">Não encontrada</Badge>],
            ['Código da conta', <span className="mono">{company.monitoring.account || '—'}</span>],
            ['Partição padrão', <span className="mono">{company.monitoring.partition || '—'}</span>]
          ]} />
          <p className="ad-aside-copy">As regras de alarme que avisam a central usam esta conta. Cada regra pode trocar a zona e a partição.</p>
        </> : <EmptyState title="Sem central" description="Os disparos desta empresa não vão para nenhuma central de monitoramento." action={edit && <Button to={editTo} icon="plus">Escolher central</Button>} />}
      </Card>
      <Card title="Horário comercial" className="ad-aside" action={edit}>
        {hours.length ? (
          <ul className="pl-bh-view">
            {hours.map((w, i) => <li key={i}><Icon name="clock" size={15} /><span>{windowLabel(w)}</span>{crossesMidnight(w) && <Badge tone="info">Noturno</Badge>}</li>)}
          </ul>
        ) : <p className="ad-aside-copy">Não definido.</p>}
        <p className="ad-aside-copy">Usado pelas regras de alarme marcadas “fora do horário comercial”{hours.length ? '' : ', que hoje valem o tempo todo'}.</p>
        {!canEdit && <p className="field-help">Só o administrador da empresa e a equipe do parceiro alteram.</p>}
      </Card>
    </div>
  );
}

