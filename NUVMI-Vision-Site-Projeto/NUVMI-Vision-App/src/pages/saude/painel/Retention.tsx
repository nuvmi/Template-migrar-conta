// Para o cliente (empresa): sem servidores. Só "Gravação garantida: 30 dias" do plano e o aviso das câmeras
// que estão gravando menos que o plano.
import { Link } from 'react-router';
import { Icon } from '../../../components/ui';
import { recordedDays } from '../../../lib/health';
import type { HealthData } from './useHealthData';

export function RetentionCard({ data, companyId }: { data: HealthData; companyId: string }) {
  const company = data.company(companyId);
  const plan = data.plans.find(p => p.id === company?.planId);
  if (!company || !plan) return null;
  const planDays = plan.retentionDays;
  const ageDays = (createdAt: string | null | undefined) => (createdAt ? Math.floor((Date.parse(data.now) - Date.parse(`${createdAt}T00:00:00-03:00`)) / 86_400_000) : Infinity);
  const short = data.cameras.filter(c => c.companyId === companyId && c.recordingConfig?.mode !== 'off').map(c => {
    const days = recordedDays(c, data.problems, c.id, data.now);
    if (c.retention < planDays) return { c, text: `guarda ${c.retention} ${c.retention === 1 ? 'dia' : 'dias'} (ajustada abaixo do plano)` };
    if (days < planDays && ageDays(c.createdAt) >= planDays) return { c, text: `tem só ${days} ${days === 1 ? 'dia' : 'dias'} gravados` };
    return null;
  }).filter((x): x is { c: (typeof data.cameras)[number]; text: string } => !!x);
  const off = data.cameras.filter(c => c.companyId === companyId && c.recordingConfig?.mode === 'off').length;
  const pending = data.cameras.filter(c => c.companyId === companyId && c.retentionRequested);

  return (
    <section className="card hl-side" aria-labelledby="hl-ret-title">
      <div className="card-header"><h2 className="card-title" id="hl-ret-title">Gravação garantida</h2></div>
      <div className="card-body">
        <p className="hl-ret"><strong>{planDays} dias</strong><span>de vídeo guardado por câmera no plano {plan.name}</span></p>
        {short.length ? (
          <div className="callout callout-warning">
            <Icon name="alert" size={16} />
            <div>
              <p><strong>{short.length === 1 ? '1 câmera grava menos que o plano' : `${short.length} câmeras gravam menos que o plano`}</strong></p>
              <ul className="hl-ret-list">{short.map(({ c, text }) => <li key={c.id}><Link to={`/cameras/${c.id}?aba=saude`}>{c.name}</Link>: {text}</li>)}</ul>
            </div>
          </div>
        ) : <p className="hl-small muted"><Icon name="checkCircle" size={14} /> Todas as câmeras que gravam cumprem os {planDays} dias.</p>}
        {off > 0 && <p className="hl-small muted">{off} {off === 1 ? 'câmera está' : 'câmeras estão'} com a gravação desligada.</p>}
        {pending.length > 0 && <p className="hl-small muted">{pending.length === 1 ? '1 pedido' : `${pending.length} pedidos`} de mais dias aguardando o parceiro.</p>}
      </div>
    </section>
  );
}
