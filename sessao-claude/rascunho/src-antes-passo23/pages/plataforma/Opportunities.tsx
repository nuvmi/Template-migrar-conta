// Oportunidades: o parceiro reserva um cliente que está negociando, para evitar conflito com outros parceiros.
// A NUVMI aprova (a reserva vale 90 dias) ou recusa com motivo; depois a oportunidade pode virar cliente.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { AnalyticKey, Opportunity } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, DataTable, EmptyState, Loading, PageHeader, SelectField, Stat, TextAreaField, TextField } from '../../components/ui';
import { useIsMobile, useQueryParam } from '../../hooks/useQueryParams';
import { useMyPermissions } from '../../hooks/usePermissions';
import { filterRows } from '../../lib/core';
import { todayIso } from '../../lib/dates';
import { analyticLabels } from '../../lib/permissions';
import { BackLink, CountLabel, StatBlock, detailLink, saved, useValidation } from '../administracao/shared';
import { AnalyticBadges, FormActions, FormSection, PStatus, PlatformFilters } from './shared';
import {
  RESERVATION_DAYS, addDays, approve, brDate, documentKind, expiresWithin, normalizeDocument, opportunityConflict, opportunityStatus, sells
} from './commercial';

const BASE = '/oportunidades';
const number = new Intl.NumberFormat('pt-BR');
const analyticKeys = Object.keys(analyticLabels) as AnalyticKey[];

export const opportunityStatuses: Record<string, [string, string]> = {
  pending: ['Aguardando aprovação', 'warning'],
  approved: ['Reservada', 'success'],
  rejected: ['Recusada', 'danger'],
  won: ['Fechada (virou cliente)', 'info'],
  expired: ['Reserva vencida', 'neutral']
};
const statusKeys = Object.keys(opportunityStatuses);

/** Quem vê todos os parceiros (NUVMI) ou só o próprio (equipe do parceiro). */
function useScope() {
  const perms = useMyPermissions();
  const users = useCollection('users');
  const all = perms.can('opportunities.manage') || perms.tier === 'plataforma';
  const own = users.data.find(u => u.id === perms.userId)?.resellerId ?? null;
  return { all, partnerId: all ? null : own, can: perms.can, isLoading: users.isLoading };
}

function useData() {
  const opportunities = useCollection('opportunities');
  const resellers = useCollection('resellers');
  const companies = useCollection('companies');
  return {
    opportunities: opportunities.data, resellers: resellers.data, companies: companies.data,
    isLoading: opportunities.isLoading || resellers.isLoading || companies.isLoading
  };
}

export function OpportunityList() {
  const mobile = useIsMobile();
  const scope = useScope();
  const data = useData();
  const { toast, confirm, openModal, closeModal } = useFeedback();
  const actions = useCollectionActions('opportunities');
  const q = useQueryParam('q'), status = useQueryParam('status'), partnerParam = useQueryParam('parceiro');
  const today = todayIso();
  const canManage = scope.can('opportunities.manage');
  const canCreate = scope.can('opportunities.create') || canManage;

  if (data.isLoading || scope.isLoading) return <Loading />;
  if (!scope.all && !scope.partnerId) {
    return (
      <div className="ad-page pl-page">
        <PageHeader title="Oportunidades" />
        <Card><EmptyState title="Sem parceiro vinculado" description="Seu usuário não está ligado a um parceiro. Peça à NUVMI para revisar o seu cadastro." /></Card>
      </div>
    );
  }

  const partnerName = (id: string) => data.resellers.find(r => r.id === id)?.name ?? 'Parceiro removido';
  const visible = scope.all ? data.opportunities : data.opportunities.filter(o => o.partnerId === scope.partnerId);
  const partnerFilter = scope.all && data.resellers.some(r => r.id === partnerParam) ? partnerParam : '';
  const statusFilter = statusKeys.includes(status) ? status : '';
  // A busca também acha o CNPJ/CPF digitado sem pontuação.
  const byText = new Set(filterRows(visible, q, ['name', 'document', 'city', 'notes']).map(o => o.id));
  const docQuery = normalizeDocument(q);
  const found = visible
    .filter(o => byText.has(o.id) || (docQuery.length >= 3 && normalizeDocument(o.document).includes(docQuery)))
    .filter(o => !partnerFilter || o.partnerId === partnerFilter)
    .filter(o => !statusFilter || opportunityStatus(o, today) === statusFilter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const pending = visible.filter(o => opportunityStatus(o, today) === 'pending').length;
  const valid = visible.filter(o => opportunityStatus(o, today) === 'approved').length;
  const won = visible.filter(o => o.status === 'won').length;
  const soon = visible.filter(o => expiresWithin(o, today, 15)).length;
  const stats = <>
    <Stat label="Aguardando aprovação" value={number.format(pending)} meta="Pedidos para a NUVMI analisar" icon="clock" tone={pending ? 'warning' : undefined} />
    <Stat label="Reservas válidas" value={number.format(valid)} meta={`Valem ${RESERVATION_DAYS} dias após a aprovação`} icon="shield" />
    <Stat label="Fechadas" value={number.format(won)} meta="Viraram clientes" icon="checkCircle" />
    <Stat label="Vencendo em 15 dias" value={number.format(soon)} meta="Reservas perto do fim" icon="alert" tone={soon ? 'warning' : undefined} />
  </>;

  const filters = [
    ...(scope.all ? [{ key: 'parceiro', label: 'Parceiro', all: 'Todos os parceiros', options: data.resellers.filter(sells).map(r => ({ value: r.id, label: r.name })) }] : []),
    { key: 'status', label: 'Status', all: 'Todos os status', options: statusKeys.map(k => ({ value: k, label: opportunityStatuses[k][0] })) }
  ];

  async function patch(o: Opportunity, change: Partial<Opportunity>, message: [string, string]) {
    try {
      await actions.update(o.id, change);
      toast(saved(...message), 'success');
    } catch {
      toast('Não foi possível salvar a decisão. Tente novamente.', 'danger');
    }
  }

  function askApprove(o: Opportunity) {
    const conflict = opportunityConflict(o.document, o.partnerId, data.opportunities, data.companies, today, o.id);
    if (conflict) {
      openModal({
        title: 'Não é possível aprovar',
        body: <div className="cm-modal-copy"><p>{conflict}</p><p className="muted">Resolva o conflito (recuse um dos registros ou espere a reserva vencer) e tente de novo.</p></div>,
        footer: <Button variant="primary" onClick={closeModal}>Entendi</Button>
      });
      return;
    }
    const next = approve(o, today);
    confirm({
      title: `Aprovar a reserva de ${o.name}?`,
      body: `${partnerName(o.partnerId)} fica com a reserva deste cliente até ${brDate(next.validUntil)} (${RESERVATION_DAYS} dias). Outros parceiros não conseguem registrar o mesmo CNPJ/CPF nesse período.`,
      label: 'Aprovar reserva',
      onConfirm: () => patch(o, { status: next.status, validUntil: next.validUntil, decisionNote: '' },
        ['Reserva aprovada na demonstração.', 'Reserva aprovada.'])
    });
  }

  function askReject(o: Opportunity) {
    openModal({
      title: `Recusar a oportunidade de ${o.name}?`,
      body: <RejectForm onSubmit={note => { closeModal(); void patch(o, { status: 'rejected', validUntil: null, decisionNote: note }, ['Oportunidade recusada na demonstração.', 'Oportunidade recusada.']); }} />,
      footer: <>
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="danger" type="submit" form="cm-reject-form">Recusar</Button>
      </>
    });
  }

  function askWon(o: Opportunity) {
    confirm({
      title: `Marcar ${o.name} como fechada?`,
      body: 'A oportunidade passa a constar como cliente conquistado e a reserva deixa de valer. Cadastre a empresa em Empresas para começar a operação.',
      label: 'Marcar como fechada',
      onConfirm: () => patch(o, { status: 'won' }, ['Oportunidade fechada na demonstração.', 'Oportunidade marcada como fechada.'])
    });
  }

  const rows = found.map(o => {
    const s = opportunityStatus(o, today);
    const kind = documentKind(o.document);
    return [
      <span className="cm-client"><strong>{o.name}</strong><small className="muted">{kind ? kind.toUpperCase() : 'Documento'} <span className="mono">{o.document}</span></small><small className="muted">{o.city || 'Cidade não informada'}</small></span>,
      <Link className="link" to={detailLink('/parceiros', o.partnerId)}>{partnerName(o.partnerId)}</Link>,
      <span className="cm-num">{number.format(o.cameras)}</span>,
      <AnalyticBadges keys={o.analytics} />,
      brDate(o.createdAt),
      o.validUntil && (s === 'approved' || s === 'expired') ? brDate(o.validUntil) : <span className="muted">—</span>,
      <span className="cm-status">
        <PStatus map={opportunityStatuses} status={s} />
        {s === 'rejected' && o.decisionNote && <small className="cm-reason">Motivo: {o.decisionNote}</small>}
      </span>,
      canManage && (s === 'pending' || s === 'approved') ? (
        <span className="cm-actions">
          {s === 'pending' && <Button className="btn-sm" variant="primary" icon="check" onClick={() => askApprove(o)} aria-label={`Aprovar ${o.name}`}>Aprovar</Button>}
          {s === 'pending' && <Button className="btn-sm" variant="danger" icon="x" onClick={() => askReject(o)} aria-label={`Recusar ${o.name}`}>Recusar</Button>}
          {s === 'approved' && <Button className="btn-sm" icon="checkCircle" onClick={() => askWon(o)} aria-label={`Marcar ${o.name} como fechada`}>Marcar como fechada</Button>}
        </span>
      ) : <span className="muted">—</span>
    ];
  });

  return (
    <div className="ad-page pl-page cm-page">
      <PageHeader title="Oportunidades"
        description="O parceiro registra aqui o cliente que está negociando. Com a aprovação da NUVMI, o cliente fica reservado para ele por 90 dias e nenhum outro parceiro consegue registrar o mesmo CNPJ/CPF."
        actions={canCreate ? <Button to={`${BASE}/nova${partnerFilter ? `?parceiro=${encodeURIComponent(partnerFilter)}` : ''}`} icon="plus" variant="primary">Nova oportunidade</Button> : undefined} />
      {mobile ? <StatBlock summary={`${number.format(pending)} aguardando · ${number.format(valid)} reservas válidas`}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}
      <Card title="Oportunidades registradas" action={<CountLabel filtered={found.length} total={visible.length} />} className="ad-table-card">
        <PlatformFilters placeholder="Buscar cliente ou CNPJ" searchLabel="Buscar oportunidades" filters={filters} />
        {visible.length ? (
          <DataTable headers={['Cliente', 'Parceiro', 'Câmeras', 'Analíticos', 'Registrada em', 'Válida até', 'Status', 'Ações']} rows={rows} rowKeys={found.map(o => o.id)}
            className="ad-table pl-table cm-table cm-opp-table" empty="Nenhuma oportunidade encontrada com estes filtros." />
        ) : (
          <EmptyState title="Nenhuma oportunidade registrada" description="Registre um cliente em negociação para reservá-lo."
            action={canCreate ? <Button to={`${BASE}/nova`} icon="plus">Nova oportunidade</Button> : undefined} />
        )}
      </Card>
    </div>
  );
}

function RejectForm({ onSubmit }: { onSubmit: (note: string) => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  return (
    <form id="cm-reject-form" className="cm-modal-copy" noValidate onSubmit={e => {
      e.preventDefault();
      const text = note.trim();
      if (text.length < 5) { setError('Escreva o motivo da recusa (pelo menos 5 caracteres). O parceiro vai ver este texto.'); (e.currentTarget.elements.namedItem('decisionNote') as HTMLElement | null)?.focus(); return; }
      onSubmit(text);
    }}>
      <p>O parceiro vê o motivo na lista de oportunidades.</p>
      <TextAreaField label="Motivo da recusa" name="decisionNote" required rows={3} maxLength={300} value={note}
        onChange={e => { setNote(e.target.value); if (error) setError(''); }} placeholder="Ex.: Já existe uma reserva de outro parceiro para este cliente."
        aria-invalid={error ? true : undefined} aria-describedby={error ? 'cm-reject-error' : undefined} />
      {error && <p id="cm-reject-error" className="cm-error" role="alert">{error}</p>}
    </form>
  );
}

interface Draft { partnerId: string; document: string; name: string; city: string; cameras: string; analytics: AnalyticKey[]; notes: string }

export function OpportunityForm() {
  const scope = useScope();
  const data = useData();
  const prefill = useQueryParam('parceiro');
  if (data.isLoading || scope.isLoading) return <Loading />;
  const choices = data.resellers.filter(r => sells(r) && r.status === 'active');
  if (!scope.can('opportunities.create') && !scope.can('opportunities.manage')) {
    return (
      <div className="ad-page pl-page">
        <BackLink to={BASE} label="Oportunidades" />
        <PageHeader title="Nova oportunidade" />
        <Card><EmptyState title="Sem permissão" description="Seu perfil não pode registrar oportunidades. Peça a permissão “Registrar oportunidades de venda”." /></Card>
      </div>
    );
  }
  const fixed = scope.all ? null : data.resellers.find(r => r.id === scope.partnerId) ?? null;
  if (!scope.all && !fixed) {
    return (
      <div className="ad-page pl-page">
        <BackLink to={BASE} label="Oportunidades" />
        <PageHeader title="Nova oportunidade" />
        <Card><EmptyState title="Sem parceiro vinculado" description="Seu usuário não está ligado a um parceiro." /></Card>
      </div>
    );
  }
  const initial = fixed?.id ?? (choices.some(r => r.id === prefill) ? prefill : choices[0]?.id ?? '');
  return <OpportunityFormBody key={initial} initial={initial} fixedName={fixed?.name ?? null} choices={choices} data={data} />;
}

function OpportunityFormBody({ initial, fixedName, choices, data }: {
  initial: string; fixedName: string | null; choices: ReturnType<typeof useData>['resellers']; data: ReturnType<typeof useData>
}) {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const fail = useValidation();
  const actions = useCollectionActions('opportunities');
  const today = todayIso();
  const [draft, setDraft] = useState<Draft>({ partnerId: initial, document: '', name: '', city: '', cameras: '', analytics: [], notes: '' });
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const docKey = normalizeDocument(draft.document);
  const kind = documentKind(draft.document);
  const conflict = draft.partnerId && kind ? opportunityConflict(draft.document, draft.partnerId, data.opportunities, data.companies, today) : null;
  const toggle = (key: AnalyticKey) => set({ analytics: draft.analytics.includes(key) ? draft.analytics.filter(k => k !== key) : analyticKeys.filter(k => k === key || draft.analytics.includes(k)) });

  let docHelp = 'Digite o CNPJ (14 caracteres) ou o CPF (11 dígitos). A pontuação é opcional.';
  if (docKey && !kind) docHelp = `${docKey.length} caracteres. O CNPJ tem 14 e o CPF tem 11.`;
  else if (kind && !conflict) docHelp = `${kind.toUpperCase()} livre: nenhum cliente ou reserva aberta com este documento.`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!choices.some(r => r.id === draft.partnerId)) return fail('Escolha o parceiro que está negociando.', form, 'partnerId');
    if (!kind) return fail('Informe um CNPJ (14 caracteres) ou CPF (11 dígitos) válido.', form, 'document');
    if (conflict) return fail(conflict, form, 'document');
    if (draft.name.trim().length < 3) return fail('Informe o nome do cliente.', form, 'name');
    if (!draft.city.trim()) return fail('Informe a cidade do cliente.', form, 'city');
    const cameras = Number(draft.cameras);
    if (!draft.cameras.trim() || !Number.isInteger(cameras) || cameras < 1 || cameras > 100_000) return fail('Câmeras previstas: informe um número inteiro de 1 a 100.000.', form, 'cameras');
    if (draft.notes.trim().length < 20) return fail('Descreva a negociação nas observações (pelo menos 20 caracteres).', form, 'notes');
    const record: Omit<Opportunity, 'id'> = {
      partnerId: draft.partnerId, document: draft.document.trim(), name: draft.name.trim(), city: draft.city.trim(), cameras,
      analytics: analyticKeys.filter(k => draft.analytics.includes(k)), notes: draft.notes.trim(), status: 'pending', createdAt: today, validUntil: null
    };
    try {
      await actions.create(record);
      navigate(BASE);
      toast(saved('Oportunidade registrada na demonstração. A NUVMI vai analisar o pedido.', 'Oportunidade registrada. A NUVMI vai analisar o pedido.'), 'success');
    } catch {
      toast('Não foi possível registrar a oportunidade. Tente novamente.', 'danger');
    }
  }

  return (
    <div className="ad-page pl-page cm-page">
      <BackLink to={BASE} label="Oportunidades" />
      <PageHeader title="Nova oportunidade" description="Registre o cliente que está negociando. Depois da aprovação da NUVMI, ele fica reservado para o parceiro." />
      <form className="pl-form" onSubmit={submit} noValidate>
        <div className="pl-form-main">
          <FormSection title="Cliente" icon="building" description="O CNPJ/CPF é verificado enquanto você digita: cliente já cadastrado ou reservado por outro parceiro não pode ser registrado.">
            <div className="form-grid ad-form-grid">
              {fixedName
                ? <TextField label="Parceiro" name="partnerName" value={fixedName} readOnly help="Oportunidades ficam no nome do seu parceiro." />
                : <SelectField label="Parceiro" name="partnerId" required value={draft.partnerId} onChange={e => set({ partnerId: e.target.value })}
                    options={choices.length ? choices.map(r => ({ value: r.id, label: r.name })) : [{ value: '', label: 'Nenhum parceiro que vende está ativo' }]}
                    help="Só parceiros ativos que vendem (revendas)." />}
              <div className="field">
                <TextField label="CNPJ ou CPF" name="document" required value={draft.document} maxLength={20} autoComplete="off" spellCheck={false}
                  onChange={e => set({ document: e.target.value })} placeholder="00.000.000/0000-00"
                  aria-invalid={conflict ? true : undefined} aria-describedby="cm-doc-check" className="mono" />
                <p id="cm-doc-check" aria-live="polite" className={conflict ? 'cm-doc-check is-conflict' : kind ? 'cm-doc-check is-ok' : 'field-help'}>
                  {conflict ?? docHelp}
                </p>
              </div>
              <TextField label="Nome do cliente" name="name" required maxLength={120} value={draft.name} onChange={e => set({ name: e.target.value })} placeholder="Ex.: Condomínio Exemplo" />
              <TextField label="Cidade" name="city" required maxLength={80} value={draft.city} onChange={e => set({ city: e.target.value })} placeholder="Ex.: Goiânia · GO" />
              <TextField label="Câmeras previstas" name="cameras" required type="number" min={1} max={100000} step={1} inputMode="numeric" value={draft.cameras}
                onChange={e => set({ cameras: e.target.value })} placeholder="Ex.: 24" />
            </div>
          </FormSection>
          <FormSection title="Analíticos de interesse" icon="brain" description="O que o cliente quer usar. Ajuda a NUVMI a preparar a proposta e o plano.">
            <fieldset className="pl-checks">
              <legend className="ad-visually-hidden">Analíticos de interesse</legend>
              {analyticKeys.map(k => (
                <label key={k} className={`pl-check ${draft.analytics.includes(k) ? 'is-on' : ''}`}>
                  <input type="checkbox" name="analytics" value={k} checked={draft.analytics.includes(k)} onChange={() => toggle(k)} />
                  <span>{analyticLabels[k]}</span>
                </label>
              ))}
            </fieldset>
          </FormSection>
          <FormSection title="Negociação" icon="file" description="Conte em poucas linhas: quantas câmeras, que tipo de instalação e o contrato previsto.">
            <TextAreaField full label="Observações" name="notes" required rows={4} maxLength={1000} value={draft.notes} onChange={e => set({ notes: e.target.value })}
              placeholder="Ex.: 24 câmeras em portaria remota e garagem, leitura de placas nas duas entradas. Contrato de 24 meses."
              help={`${draft.notes.trim().length} de no mínimo 20 caracteres.`} />
          </FormSection>
          <FormActions cancel={BASE} submit="Registrar oportunidade" />
        </div>
        <aside className="pl-form-aside">
          <Card title="Como funciona">
            <ol className="cm-steps">
              <li><strong>Registro.</strong> O parceiro informa o cliente e a negociação.</li>
              <li><strong>Análise.</strong> A NUVMI confere se ninguém mais reservou o cliente e aprova ou recusa com motivo.</li>
              <li><strong>Reserva.</strong> Aprovada, vale {RESERVATION_DAYS} dias (até {brDate(addDays(today, RESERVATION_DAYS))}, se aprovada hoje).</li>
              <li><strong>Fechamento.</strong> Quando o cliente assina, a oportunidade é marcada como fechada.</li>
            </ol>
          </Card>
        </aside>
      </form>
    </div>
  );
}
