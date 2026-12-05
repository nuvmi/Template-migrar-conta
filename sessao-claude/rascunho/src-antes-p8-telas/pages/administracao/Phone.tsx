// IA telefônica: histórico de chamadas, configuração da assistente e detalhes da chamada.
import type { FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions, useSettings } from '../../api/hooks';
import type { Call } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, Icon, Loading, PageHeader, Stat, TextAreaField, TextField } from '../../components/ui';
import { useIsMobile } from '../../hooks/useQueryParams';
import {
  BackLink, CountLabel, LinkedName, ListFilters, Missing, RowAction, StatBlock, StatusBadge, SwitchField,
  detailLink, formValues, isDemo, number, saved, useSubset, useValidation
} from './shared';

/** `reviewed` é guardado junto da chamada (a demonstração marca chamadas como revisadas). */
type ReviewedCall = Call & { reviewed?: boolean };
const callStatuses = ['completed', 'missed', 'ongoing'];

export function PhoneOverview() {
  const mobile = useIsMobile();
  const { data } = useCollection('calls');
  const calls = data as ReviewedCall[];
  const { data: settings } = useSettings();
  const recent = useSubset(calls, ['contact', 'number', 'summary'], callStatuses);
  const completed = calls.filter(call => call.status === 'completed').length;
  const missed = calls.filter(call => call.status === 'missed').length;
  const displayAgent = settings?.phoneAgent || 'Aurora';
  const rows = recent.map(call => {
    const path = detailLink('/ia-telefonica/chamadas', call.id);
    return [
      <LinkedName name={call.contact} to={path} subtitle={call.number} icon="phone" />,
      call.time || '—', call.duration || '—',
      <span className="ad-call-status"><StatusBadge status={call.status} />{call.reviewed && <span className="ad-reviewed"><Icon name="check" size={14} /> Revisada</span>}</span>,
      <RowAction to={path} name={call.contact} />
    ];
  });
  const stats = <>
    <Stat label="Chamadas registradas" value={number.format(calls.length)} meta={isDemo() ? 'Histórico da demonstração' : 'Histórico de atendimento'} icon="phone" />
    <Stat label="Concluídas" value={number.format(completed)} icon="checkCircle" tone="success" />
    <Stat label="Perdidas" value={number.format(missed)} icon="alert" tone="warning" />
  </>;
  return (
    <div className="ad-page">
      <PageHeader title="IA telefônica" description="Consulte o histórico de atendimento e ajuste o cenário da assistente virtual."
        actions={<Button to="/ia-telefonica/configuracao" icon="settings" variant="primary">Configurar assistente</Button>} />
      <div className="ad-service-banner">
        <span className="ad-service-icon"><Icon name="phone" size={23} /></span>
        <div>
          <small>{isDemo() ? 'Assistente virtual · Simulação' : 'Assistente virtual'}</small>
          <strong>{displayAgent}</strong>
          <p>{settings?.phoneGreeting
            ? <><span className="ad-visually-hidden">Saudação</span>“{settings.phoneGreeting}”</>
            : (isDemo() ? 'Chamadas fictícias e configuração local.' : 'Nenhuma saudação configurada.')}</p>
        </div>
        {settings?.phoneEnabled ? <Badge tone="success">Cenário habilitado</Badge> : <Badge tone="neutral">Cenário desabilitado</Badge>}
      </div>
      {mobile
        ? <StatBlock summary={`${number.format(calls.length)} ${calls.length === 1 ? 'chamada' : 'chamadas'} · ${number.format(missed)} ${missed === 1 ? 'perdida' : 'perdidas'}`}>{stats}</StatBlock>
        : <div className="stats-grid ad-stats ad-stats-three">{stats}</div>}
      <Card title="Histórico de chamadas" action={<CountLabel filtered={recent.length} total={calls.length} />} className="ad-table-card">
        <ListFilters placeholder="Buscar contato, número ou resumo" validStatuses={callStatuses} queryLabel="Buscar chamadas" />
        <DataTable headers={['Contato', 'Horário', 'Duração', 'Status', '']} rows={rows} rowKeys={recent.map(x => x.id)}
          className="ad-table" empty="Nenhuma chamada encontrada com estes filtros." />
      </Card>
    </div>
  );
}

export function PhoneConfig() {
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const fail = useValidation();
  const { data: settings, update } = useSettings();
  if (!settings) return <Loading />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = formValues(form);
    const phoneAgent = String(values.phoneAgent || '').trim();
    if (!phoneAgent) return fail('Informe o nome da assistente.', form, 'phoneAgent');
    try {
      await update({ phoneAgent, phoneEnabled: values.phoneEnabled === 'on', phoneGreeting: String(values.phoneGreeting || '').trim() });
      navigate('/ia-telefonica');
      toast(saved('Configuração da assistente salva na demonstração.', 'Configuração da assistente salva.'), 'success');
    } catch {
      toast('Não foi possível salvar. Tente novamente.', 'danger');
    }
  }

  const cancel = <Button to="/ia-telefonica">Cancelar</Button>;
  const save = <Button icon="save" type="submit" variant="primary">Salvar configuração</Button>;
  return (
    <div className="ad-page">
      <BackLink to="/ia-telefonica" label="IA telefônica" />
      <PageHeader title="Configuração da assistente" description={isDemo() ? 'Defina o nome e a saudação usados no cenário de demonstração.' : 'Defina o nome e a saudação usados no atendimento.'} />
      <div className="ad-split">
        <Card title="Atendimento">
          <form onSubmit={submit}>
            <SwitchField name="phoneEnabled" title="Habilitar cenário de atendimento" description="Controla a indicação de disponibilidade no painel da simulação." defaultChecked={settings.phoneEnabled} />
            <div className="form-grid ad-form-grid">
              <TextField label="Nome da assistente" name="phoneAgent" defaultValue={settings.phoneAgent} required maxLength={60} full />
              <TextAreaField label="Mensagem de saudação" name="phoneGreeting" defaultValue={settings.phoneGreeting || ''} placeholder="Olá! Como posso ajudar?"
                help="Roteiro local do cenário de atendimento." maxLength={500} full />
            </div>
            <div className="form-actions ad-form-actions">{mobile ? <>{save}{cancel}</> : <>{cancel}{save}</>}</div>
          </form>
        </Card>
        {isDemo() && (
          <Card title="Telefonia demonstrativa" className="ad-aside">
            <div className="ad-aside-icon"><Icon name="mic" size={21} /></div>
            <p className="ad-aside-copy">A configuração fica neste navegador. O histórico usa chamadas fictícias e o cenário é exibido sem conexão telefônica.</p>
          </Card>
        )}
      </div>
    </div>
  );
}

export function CallDetail() {
  const { id } = useParams();
  const { toast } = useFeedback();
  const { data, isLoading } = useCollection('calls');
  const { update } = useCollectionActions('calls');
  const call = (data as ReviewedCall[]).find(item => item.id === id);
  if (isLoading) return <Loading />;
  if (!call) return <Missing title="Chamada não encontrada" description="Volte ao histórico para consultar outra chamada." base="/ia-telefonica" label="IA telefônica" />;

  const toggleReview = async () => {
    const reviewed = !call.reviewed;
    try {
      await update(call.id, { reviewed } as Partial<Call>);
      toast(reviewed ? 'Chamada marcada como revisada.' : 'Marcação de revisão removida.', 'success');
    } catch {
      toast('Não foi possível atualizar a chamada. Tente novamente.', 'danger');
    }
  };

  return (
    <div className="ad-page">
      <BackLink to="/ia-telefonica" label="Histórico de chamadas" />
      <PageHeader title={call.contact || 'Detalhes da chamada'} description="Registro do cenário de atendimento telefônico."
        actions={<Button onClick={toggleReview} icon={call.reviewed ? 'refresh' : 'check'} variant={call.reviewed ? 'secondary' : 'primary'}>{call.reviewed ? 'Remover revisão' : 'Marcar como revisada'}</Button>} />
      <div className="ad-split">
        <Card title="Resumo da chamada" action={call.reviewed ? <Badge tone="success">Revisada</Badge> : <Badge>Revisão pendente</Badge>}>
          <div className="ad-summary">
            <span className="ad-aside-icon"><Icon name="phone" size={21} /></span>
            <p>{call.summary || 'Ainda não há um resumo para esta chamada.'}</p>
          </div>
        </Card>
        <Card title="Dados da chamada">
          <dl className="ad-facts ad-facts-single">
            <div><dt>Número</dt><dd className="mono">{call.number || '—'}</dd></div>
            <div><dt>Horário</dt><dd>{call.time || '—'}</dd></div>
            <div><dt>Duração</dt><dd>{call.duration || '—'}</dd></div>
            <div><dt>Status</dt><dd><StatusBadge status={call.status} /></dd></div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
