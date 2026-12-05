// Cobrança: o que a NUVMI cobra de cada parceiro que vende. Estimativa do mês (por câmera e por empresa),
// faturas e histórico. A tabela de preços é de exemplo (./commercial.ts).
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { useCollection, useSettings } from '../../api/hooks';
import type { Company, Invoice, Reseller } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, SelectField, Stat } from '../../components/ui';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useMyPermissions } from '../../hooks/usePermissions';
import { downloadText } from '../../lib/core';
import { todayIso } from '../../lib/dates';
import { analyticLabels } from '../../lib/permissions';
import { StatBlock, detailLink, isDemo } from '../administracao/shared';
import { AnalyticBadges, PStatus } from './shared';
import { RatesNotice } from './RatesEditor';
import {
  analyticOrder, applyBillingRates, billingRates, brDate, estimateCsv, formatBRL, invoiceCsv, invoiceStatus, monthLabel, partnerEstimate, retentionTier, sells,
  type PartnerEstimate
} from './commercial';

const number = new Intl.NumberFormat('pt-BR');
const invoiceStatuses: Record<string, [string, string]> = { paid: ['Paga', 'success'], open: ['Em aberto', 'info'], overdue: ['Atrasada', 'danger'] };
const kindLabels: Record<string, string> = { revenda: 'Revenda', integrador: 'Integrador', 'revenda-integrador': 'Revenda e integrador' };

/** Quem vê todos os parceiros (NUVMI) ou só o próprio (equipe do parceiro). */
function useScope() {
  const perms = useMyPermissions();
  const users = useCollection('users');
  const all = perms.can('billing.manage') || perms.tier === 'plataforma';
  const own = users.data.find(u => u.id === perms.userId)?.resellerId ?? null;
  const allowed = all || perms.can('billing.view');
  return { all, allowed, platform: perms.tier === 'plataforma', partnerId: all ? null : own, isLoading: users.isLoading };
}

export function BillingPage() {
  const scope = useScope();
  // Volta a calcular quando a tabela de preços muda (o AppLayout aplica, mas esta tela não renderiza de novo sozinha).
  applyBillingRates(useSettings().data?.billingRates);
  const resellers = useCollection('resellers');
  const companies = useCollection('companies');
  const cameras = useCollection('cameras');
  const plans = useCollection('plans');
  const invoices = useCollection('invoices');
  const param = useQueryParam('parceiro');
  const setQuery = useSetQuery();
  const loading = scope.isLoading || resellers.isLoading || companies.isLoading || cameras.isLoading || plans.isLoading || invoices.isLoading;

  const header = (actions?: ReactNode) => (
    <PageHeader title="Cobrança" description="Quanto a NUVMI cobra de cada parceiro que vende: estimativa do mês pelas câmeras e empresas da carteira, faturas e histórico." actions={actions} />
  );
  if (loading) return <Loading />;
  if (!scope.allowed) {
    return <div className="ad-page pl-page cm-page">{header()}<Card><EmptyState title="Sem permissão" description="Seu perfil não pode ver a cobrança. Peça a permissão “Ver cobrança e faturas do parceiro”." /></Card></div>;
  }
  const sellers = resellers.data.filter(sells);
  const partner: Reseller | null = scope.all
    ? resellers.data.find(r => r.id === param) ?? sellers[0] ?? null
    : resellers.data.find(r => r.id === scope.partnerId) ?? null;
  if (!partner) {
    return <div className="ad-page pl-page cm-page">{header()}<Card><EmptyState title="Nenhum parceiro para mostrar" description={scope.all ? 'Cadastre um parceiro que vende para ver a cobrança.' : 'Seu usuário não está ligado a um parceiro.'} /></Card></div>;
  }
  // A lista mostra quem vende; um integrador aberto pelo endereço também aparece, para a explicação.
  const options = (sells(partner) ? sellers : [...sellers, partner]).map(r => ({ value: r.id, label: sells(r) ? r.name : `${r.name} (só integrador)` }));
  const picker = scope.all ? (
    <SelectField label="Parceiro" name="parceiro" value={partner.id} onChange={e => setQuery({ parceiro: e.target.value })} options={options} className="cm-partner-select" />
  ) : null;

  return (
    <div className="ad-page pl-page cm-page">
      {header()}
      <div className="cm-toolbar">
        {picker ?? <p className="cm-partner-fixed"><Icon name="store" size={16} /><span>Parceiro: <strong>{partner.name}</strong></span></p>}
        <RatesNotice canEdit={scope.platform} demo={isDemo()} />
      </div>
      {sells(partner)
        ? <SellerBilling partner={partner} estimate={partnerEstimate(partner.id, companies.data, cameras.data, plans.data)} invoices={invoices.data.filter(i => i.partnerId === partner.id)} />
        : <IntegratorNote partner={partner} companies={companies.data} resellers={resellers.data} />}
    </div>
  );
}

function IntegratorNote({ partner, companies, resellers }: { partner: Reseller; companies: Company[]; resellers: Reseller[] }) {
  const installs = companies.filter(c => c.integratorId === partner.id);
  const seller = (id: string | null) => (id ? resellers.find(r => r.id === id)?.name ?? 'Revenda removida' : 'NUVMI (cliente direto)');
  return (
    <>
      <Card>
        <EmptyState title={`${partner.name} é ${kindLabels[partner.kind]?.toLowerCase() ?? 'integrador'}`}
          description="Integradores não são cobrados por aqui: eles instalam e mantêm as câmeras. A cobrança das câmeras e das empresas vai para a revenda de cada empresa (ou para o cliente direto da NUVMI)." />
      </Card>
      <Card title="Empresas que este parceiro instala" className="ad-table-card">
        <DataTable headers={['Empresa', 'Quem é cobrado']} rowKeys={installs.map(c => c.id)} className="ad-table pl-table"
          empty="Nenhuma empresa tem este parceiro como integrador."
          rows={installs.map(c => [
            <Link className="link" to={detailLink('/empresas', c.id)}>{c.name}</Link>,
            c.resellerId ? <Link className="link" to={`/cobranca?parceiro=${encodeURIComponent(c.resellerId)}`}>{seller(c.resellerId)}</Link> : seller(null)
          ])} />
      </Card>
    </>
  );
}

function SellerBilling({ partner, estimate, invoices }: { partner: Reseller; estimate: PartnerEstimate; invoices: Invoice[] }) {
  const mobile = useIsMobile();
  const { toast } = useFeedback();
  const today = todayIso();
  const month = today.slice(0, 7);
  const c = estimate.counts;
  const sorted = [...invoices].sort((a, b) => b.month.localeCompare(a.month));
  const history = sorted.slice(0, 6).reverse();
  const usedAnalytics = analyticOrder.filter(k => c.byAnalytic[k] > 0);

  const stats = <>
    <Stat label={`Estimativa de ${monthLabel(month)}`} value={formatBRL(estimate.total)}
      meta={`Câmeras ${formatBRL(estimate.camerasTotal)} + empresas ${formatBRL(estimate.companiesTotal)}`} icon="receipt" tone="highlight" />
    <Stat label="Câmeras cobradas" value={<>{number.format(c.billed)}<span className="stat-ratio"> de {number.format(c.registered)}</span></>}
      meta={c.registered > c.billed ? 'Câmeras de empresas suspensas ou inativas não entram' : 'Offline ou com erro também são cobradas'} icon="camera" />
    <Stat label="Câmeras com gravação" value={number.format(c.recording)} meta={`${number.format(c.billed - c.recording)} sem gravação ligada`} icon="harddrive" />
    <Stat label="Empresas ativas" value={number.format(c.companies)} meta={`${formatBRL(billingRates.company)} por empresa`} icon="building" />
  </>;

  function exportEstimate() {
    downloadText(`estimativa-${partner.id}-${month}.csv`, estimateCsv(estimate, partner.name, month, analyticLabels), 'text/csv');
    toast('Estimativa exportada em CSV.', 'success');
  }
  function downloadInvoice(invoice: Invoice) {
    downloadText(`fatura-${invoice.id}-${invoice.month}.csv`, invoiceCsv(invoice, partner.name, today), 'text/csv');
    toast(`Fatura de ${monthLabel(invoice.month)} baixada em CSV.`, 'success');
  }

  const max = Math.max(estimate.total, ...history.map(i => i.amount), 1);
  const bars = [
    ...history.map(i => ({ key: i.id, label: monthLabel(i.month), value: i.amount, estimate: false })),
    { key: 'estimate', label: monthLabel(month), value: estimate.total, estimate: true }
  ];

  return (
    <>
      {mobile ? <StatBlock summary={`Estimativa ${formatBRL(estimate.total)} · ${number.format(c.billed)} câmeras`}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}

      <div className="cm-grid">
        <Card title="Câmeras por analítico">
          {usedAnalytics.length ? (
            <ul className="cm-analytic-list">
              {usedAnalytics.map(k => (
                <li key={k}>
                  <span>{analyticLabels[k]}</span>
                  <span className="cm-analytic-value"><strong>{number.format(c.byAnalytic[k])}</strong> {c.byAnalytic[k] === 1 ? 'câmera' : 'câmeras'} · {formatBRL(billingRates.analytics[k])}/câmera</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Nenhuma câmera cobrada tem analítico liberado pelo plano.</p>}
        </Card>
        <Card title="Histórico" action={<span className="muted cm-small">Últimos meses</span>}>
          {history.length ? (
            <div className="cm-bars" role="img" aria-label={`Valores por mês: ${bars.map(b => `${b.label}${b.estimate ? ' (estimativa)' : ''} ${formatBRL(b.value)}`).join('; ')}`}>
              {bars.map(b => (
                <div key={b.key} className={b.estimate ? 'cm-bar is-estimate' : 'cm-bar'}>
                  <span className="cm-bar-value">{formatBRL(b.value)}</span>
                  <span className="cm-bar-track"><span className="cm-bar-fill" style={{ '--cm-size': `${Math.max(4, Math.round((b.value / max) * 100))}%` } as CSSProperties} /></span>
                  <span className="cm-bar-label">{b.label}{b.estimate && <small>estimativa</small>}</span>
                </div>
              ))}
            </div>
          ) : <p className="muted">Ainda não há faturas para este parceiro. A primeira sai no fim do mês com o valor estimado ao lado.</p>}
        </Card>
      </div>

      <Card title="Faturas" className="ad-table-card">
        <DataTable headers={['Mês', 'Câmeras', 'Valor', 'Vencimento', 'Status', '']} rowKeys={sorted.map(i => i.id)} className="ad-table pl-table cm-table"
          empty="Nenhuma fatura emitida para este parceiro."
          rows={sorted.map(i => [
            <strong>{monthLabel(i.month)}</strong>,
            <span className="cm-num">{number.format(i.cameras)}</span>,
            <span className="cm-num">{formatBRL(i.amount)}</span>,
            brDate(i.dueDate),
            <PStatus map={invoiceStatuses} status={invoiceStatus(i, today)} />,
            <Button className="btn-sm" icon="download" onClick={() => downloadInvoice(i)} aria-label={`Baixar fatura de ${monthLabel(i.month)}`}>Baixar</Button>
          ])} />
      </Card>

      <Card title={`Estimativa de ${monthLabel(month)} por câmera`} className="ad-table-card"
        action={<Button icon="download" onClick={exportEstimate}>Exportar estimativa (CSV)</Button>}>
        <p className="cm-rates">
          Por câmera: {formatBRL(billingRates.cameraBase)} de base + analíticos do plano da empresa + gravação
          ({billingRates.retention.filter(t => t.days > 0).map(t => `até ${t.days} dias ${formatBRL(t.price)}`).join(', ')}).
        </p>
        <DataTable headers={['Câmera', 'Empresa', 'Analíticos', 'Dias de gravação', 'Valor']} rowKeys={estimate.cameras.map(l => l.camera.id)} className="ad-table pl-table cm-table"
          empty="Nenhuma câmera nas empresas deste parceiro."
          rows={estimate.cameras.map(l => [
            <span className="cm-client"><strong>{l.camera.name}</strong><small className="muted">{l.camera.status === 'online' ? 'Online' : l.camera.status === 'offline' ? 'Offline' : 'Com erro'}</small></span>,
            <Link className="link" to={detailLink('/empresas', l.company.id)}>{l.company.name}</Link>,
            <AnalyticBadges keys={l.charge.analyticKeys} empty="Nenhum" />,
            l.charge.retentionDays ? `${number.format(l.charge.retentionDays)} dias (faixa até ${retentionTier(l.charge.retentionDays).days})` : <span className="muted">Sem gravação</span>,
            l.charge.billed
              ? <span className="cm-value"><strong>{formatBRL(l.charge.total)}</strong><small className="muted">{formatBRL(l.charge.base)} + {formatBRL(l.charge.analytics)} + {formatBRL(l.charge.retention)}</small></span>
              : <span className="cm-value"><strong>{formatBRL(0)}</strong><small className="muted">Empresa não cobrada</small></span>
          ])} />
      </Card>

      <Card title="Por empresa" className="ad-table-card">
        <DataTable headers={['Empresa', 'Plano', 'Câmeras', 'Valor']} rowKeys={estimate.companies.map(l => l.company.id)} className="ad-table pl-table cm-table"
          empty="Este parceiro ainda não tem empresas."
          rows={estimate.companies.map(l => [
            <Link className="link" to={detailLink('/empresas', l.company.id)}>{l.company.name}</Link>,
            l.plan?.name ?? <span className="muted">Sem plano</span>,
            <span className="cm-num">{number.format(l.cameras)}</span>,
            l.billed
              ? <span className="cm-value"><strong>{formatBRL(l.total)}</strong><small className="muted">câmeras {formatBRL(l.camerasTotal)} + empresa {formatBRL(l.fee)}</small></span>
              : <span className="cm-value"><strong>{formatBRL(0)}</strong><small className="muted">Não cobrada ({l.company.status === 'suspended' ? 'suspensa' : 'inativa'})</small></span>
          ])} />
        <p className="cm-total"><span>Total estimado do mês</span><strong>{formatBRL(estimate.total)}</strong></p>
      </Card>
    </>
  );
}
