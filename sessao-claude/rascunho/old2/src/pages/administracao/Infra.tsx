// Armazenamento e status do servidor.
// A capacidade e as amostras de uso são fixas, como na demonstração: o contrato da API ainda não tem
// leitura de capacidade nem de métricas do servidor. A política (retenção e limite de aviso) vai para useSettings().
import type { CSSProperties, FormEvent } from 'react';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, Icon, Loading, PageHeader, Sparkline, TextField } from '../../components/ui';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useSettings } from '../../api/hooks';
import { Info, decimal, formValues, integerWithin, saved, useValidation } from './shared';

const storageTotal = 8000;
const storageClasses = [
  { name: 'Gravações', size: 4800, tone: 'recordings' },
  { name: 'Índices de eventos', size: 760, tone: 'events' },
  { name: 'Reserva do sistema', size: 600, tone: 'reserved' }
];
const storageVolumes = [
  { name: 'Gravações principais', label: 'Volume A', used: 4160, total: 5000 },
  { name: 'Arquivo e serviços', label: 'Volume B', used: 2000, total: 3000 }
];

const terabytes = (gigabytes: number) => `${decimal.format(gigabytes / 1000)} TB`;

export function StoragePage() {
  const { toast } = useFeedback();
  const fail = useValidation();
  const { data: settings, update } = useSettings();
  if (!settings) return <Loading />;

  const storageThreshold = integerWithin(settings.storageThreshold, 1, 100) ? Number(settings.storageThreshold) : 80;
  const retention = integerWithin(settings.retention, 1, 365) ? Number(settings.retention) : 30;
  const used = storageClasses.reduce((sum, item) => sum + item.size, 0);
  const free = storageTotal - used;
  const percentage = Math.round((used / storageTotal) * 100);
  const reachedThreshold = percentage >= storageThreshold;
  const segments = [...storageClasses, { name: 'Disponível', size: free, tone: 'free' }];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = formValues(form);
    if (!integerWithin(values.retention, 1, 365)) return fail('Informe uma retenção entre 1 e 365 dias.', form, 'retention');
    if (!integerWithin(values.storageThreshold, 1, 100)) return fail('Informe um limite inteiro entre 1 e 100%.', form, 'storageThreshold');
    try {
      await update({ retention: Number(values.retention), storageThreshold: Number(values.storageThreshold) });
      toast(saved('Política salva na demonstração.', 'Política salva.'), 'success');
    } catch {
      toast('Não foi possível salvar. Tente novamente.', 'danger');
    }
  }

  return (
    <div className="ad-page">
      <PageHeader title="Armazenamento" description="Acompanhe a capacidade da amostra e ajuste os parâmetros de retenção e aviso."
        actions={<Button to="/servidor" icon="server">Status do servidor</Button>} />
      <div className="ad-split ad-storage-layout">
        <Card title="Capacidade em uso" action={reachedThreshold ? <Badge tone="warning">Limite atingido</Badge> : <Badge tone="success">Dentro do limite</Badge>}>
          <div className="ad-capacity-value"><strong>{percentage}%</strong><span>{terabytes(used)} usados de {terabytes(storageTotal)}</span></div>
          <div className="ad-storage-bar" aria-hidden="true">
            {segments.map(segment => <span key={segment.tone} className={`ad-segment-${segment.tone}`} style={{ '--ad-share': `${(segment.size / storageTotal) * 100}%` } as CSSProperties} />)}
            <span className="ad-storage-marker" style={{ '--ad-threshold': `${storageThreshold}%` } as CSSProperties} />
          </div>
          <div className="ad-storage-scale"><span>0 TB</span><span>Limite de aviso em {storageThreshold}%</span><span>{terabytes(storageTotal)}</span></div>
          <dl className="ad-storage-legend">
            {segments.map(segment => <div key={segment.tone}><dt><span className={`ad-dot ad-segment-${segment.tone}`} />{segment.name}</dt><dd>{terabytes(segment.size)}</dd></div>)}
          </dl>
        </Card>
        <Card title="Política de armazenamento" className="ad-storage-settings">
          <form onSubmit={submit} key={`${retention}-${storageThreshold}`}>
            <div className="form-grid ad-form-grid">
              <TextField label="Retenção padrão em dias" name="retention" defaultValue={retention} type="number" required min={1} max={365} step={1} full inputMode="numeric" />
              <TextField label="Limite de aviso em %" name="storageThreshold" defaultValue={storageThreshold} type="number" required min={1} max={100} step={1} full inputMode="numeric" />
            </div>
            <div className="form-actions ad-form-actions"><Button icon="save" type="submit" variant="primary">Salvar política</Button></div>
          </form>
        </Card>
      </div>
      {reachedThreshold && <Info tone="warning">A ocupação desta amostra atingiu o limite de {storageThreshold}% definido para o aviso.</Info>}
      <Card title="Volumes de armazenamento" action={<Badge tone="neutral">Amostra local</Badge>}>
        <DataTable headers={['Volume', 'Ocupação', 'Usado', 'Capacidade']} className="ad-volumes-table" rows={storageVolumes.map(volume => {
          const usage = Math.round((volume.used / volume.total) * 100);
          return [
            <span className="ad-list-text"><strong>{volume.name}</strong><small>{volume.label}</small></span>,
            <div className="ad-meter-cell"><progress value={usage} max={100} aria-label={`Ocupação de ${volume.name}`} /><span>{usage}%</span></div>,
            terabytes(volume.used), terabytes(volume.total)
          ];
        })} />
      </Card>
      <Info>A capacidade representa uma amostra fixa. A retenção salva é a política padrão da demonstração.</Info>
    </div>
  );
}

const serverSamples = [
  { time: '10:40', cpu: [21, 22, 27, 30, 24, 29, 26, 28, 32, 28, 31], memory: [53, 54, 53, 56, 56, 54, 57, 56, 56, 57, 58], disk: [18, 20, 16, 22, 25, 24, 21, 19, 24, 22, 24], warning: '' },
  { time: '10:45', cpu: [31, 30, 28, 26, 30, 32, 29, 28, 33, 35, 34], memory: [58, 57, 58, 59, 60, 58, 61, 62, 60, 60, 61], disk: [24, 25, 34, 29, 31, 28, 45, 51, 57, 55, 53], warning: 'index' },
  { time: '10:50', cpu: [34, 31, 33, 27, 32, 34, 37, 36, 33, 32, 33], memory: [61, 60, 60, 59, 58, 60, 60, 61, 60, 60, 60], disk: [53, 50, 52, 47, 41, 34, 32, 29, 25, 27, 28], warning: '' }
];
const services = [
  { id: 'portal', name: 'Painel de operação', icon: 'layout', description: 'Interface e serviços do aplicativo' },
  { id: 'recording', name: 'Processamento de gravações', icon: 'film', description: 'Processamento e disponibilidade de arquivos' },
  { id: 'events', name: 'Fila de eventos', icon: 'bell', description: 'Recepção de ocorrências analíticas' },
  { id: 'index', name: 'Indexação de eventos', icon: 'folder', description: 'Índices para pesquisa e recuperação' }
];

function ServerMetric({ label, points, icon, tone }: { label: string; points: number[]; icon: string; tone: string }) {
  return (
    <div className="ad-server-metric">
      <div className="ad-metric-heading"><Icon name={icon} size={17} /><span>{label}</span></div>
      <strong>{points[points.length - 1]}%</strong>
      <div aria-hidden="true"><Sparkline values={points} color={tone} height={60} /></div>
      <span className="ad-metric-range">{Math.min(...points)}–{Math.max(...points)}% no intervalo</span>
    </div>
  );
}

export function ServerPage() {
  const requested = Number(useQueryParam('amostra'));
  const setQuery = useSetQuery();
  const position = Number.isInteger(requested) && requested >= 0 && requested < serverSamples.length ? requested : 0;
  const sample = serverSamples[position];
  return (
    <div className="ad-page">
      <PageHeader title="Status do servidor" description="Consulte os indicadores e a disponibilidade dos serviços em uma série de amostras."
        actions={<Button icon="refresh" onClick={() => setQuery({ amostra: String((position + 1) % serverSamples.length) })}>Próxima amostra</Button>} />
      <div className="ad-service-banner">
        <span className="ad-service-icon"><Icon name="server" size={23} /></span>
        <div><small>Monitoramento demonstrativo</small><strong>Servidor de operação</strong><p>Amostra {position + 1} de {serverSamples.length} · 01/12/2026 às {sample.time} (São Paulo)</p></div>
        {sample.warning ? <Badge tone="warning">Um serviço em atenção</Badge> : <Badge tone="success">Serviços operacionais</Badge>}
      </div>
      <Card title="Indicadores de utilização" action={<Badge tone="neutral">Amostra histórica</Badge>} className="ad-server-card">
        <div className="ad-server-metrics">
          <ServerMetric label="CPU" points={sample.cpu} icon="activity" tone="var(--primary)" />
          <ServerMetric label="Memória" points={sample.memory} icon="box" tone="var(--blue)" />
          <ServerMetric label="Atividade de disco" points={sample.disk} icon="harddrive" tone="var(--warning)" />
        </div>
      </Card>
      <Card title="Disponibilidade dos serviços" action={<Button to="/armazenamento" variant="ghost" icon="harddrive">Ver armazenamento</Button>}>
        <div className="ad-service-list">
          {services.map(service => {
            const warning = sample.warning === service.id;
            return (
              <div key={service.id} className="ad-service-row"><span className="ad-service-row-icon"><Icon name={service.icon} size={16} /></span>
                <div><strong>{service.name}</strong><small>{warning ? 'Tempo de processamento acima da referência.' : service.description}</small></div>
                {warning ? <Badge tone="warning">Em atenção</Badge> : <Badge tone="success">Operacional</Badge>}
              </div>
            );
          })}
        </div>
      </Card>
      <Info>As amostras são locais e apresentam horários fixos. O botão Próxima amostra percorre a série de demonstração.</Info>
    </div>
  );
}
