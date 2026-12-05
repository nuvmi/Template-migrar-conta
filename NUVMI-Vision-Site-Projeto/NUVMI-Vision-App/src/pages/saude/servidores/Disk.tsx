// Aba "Disco": volumes do servidor e a política de armazenamento (antes em /armazenamento).
// A política (retenção padrão e limite de aviso) é a mesma de useSettings(); só a equipe NUVMI altera.
import type { FormEvent } from 'react';
import type { VideoServerInfo } from '../../../api/types';
import { useSettings } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, Loading, TextField } from '../../../components/ui';
import { formValues, integerWithin, saved, useValidation } from '../../administracao/shared';
import { DASH, Meter, decimal, serverFacts } from './parts';

type Facts = ReturnType<typeof serverFacts>;

export const policyOf = (settings: { retention: number; storageThreshold: number } | undefined) => ({
  retention: settings && integerWithin(settings.retention, 1, 365) ? Number(settings.retention) : 30,
  threshold: settings && integerWithin(settings.storageThreshold, 1, 100) ? Number(settings.storageThreshold) : 80
});

export function DiskTab({ server, facts, canEditPolicy }: { server: VideoServerInfo; facts: Facts; canEditPolicy: boolean }) {
  const { data: settings } = useSettings();
  const { threshold } = policyOf(settings);
  const s = facts.stale;
  const usedTb = server.diskPct === null ? null : (server.diskTb * server.diskPct) / 100;
  const over = !s && server.diskPct !== null && server.diskPct >= threshold;

  return (
    <div className="sv-disk-layout">
      <Card title="Volumes" action={s ? <Badge tone="danger">Último dado às {facts.lastClock}</Badge> : over ? <Badge tone="warning">Acima do limite de aviso</Badge> : <Badge tone="success">Dentro do limite</Badge>}>
        <div className="sv-disk-total">
          <strong>{s || usedTb === null ? DASH : `${decimal.format(usedTb)} TB`}</strong>
          <span>usados de {decimal.format(server.diskTb)} TB de vídeo{!s && server.growthGbDay > 0 ? ` · cresce ${decimal.format(server.growthGbDay)} GB por dia` : ''}</span>
        </div>
        <ul className="sv-volumes">
          {server.volumes.map(v => {
            const pct = Math.round((v.usedTb / v.totalTb) * 100);
            return (
              <li key={v.name}>
                <Meter label={v.name} pct={s ? null : pct} warnAt={threshold} marker={threshold} note={s ? 'sem dados' : `${decimal.format(v.usedTb)} de ${decimal.format(v.totalTb)} TB`} />
              </li>
            );
          })}
        </ul>
        <p className="sv-legend"><span className="sv-legend-mark" aria-hidden="true" />Traço: limite de aviso em {threshold}%.</p>
      </Card>
      <PolicyCard canEdit={canEditPolicy} />
    </div>
  );
}

function PolicyCard({ canEdit }: { canEdit: boolean }) {
  const { toast } = useFeedback();
  const fail = useValidation();
  const { data: settings, update, isSaving } = useSettings();
  if (!settings) return <Card title="Política de armazenamento"><Loading /></Card>;
  const { retention, threshold } = policyOf(settings);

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
    <Card title="Política de armazenamento" className="sv-policy">
      <p className="sv-muted">Vale para todos os servidores. A retenção é o padrão das câmeras novas; o limite de aviso pinta o disco de amarelo.</p>
      {canEdit ? (
        <form onSubmit={submit} key={`${retention}-${threshold}`}>
          <div className="form-grid">
            <TextField label="Retenção padrão em dias" name="retention" defaultValue={retention} type="number" required min={1} max={365} step={1} full inputMode="numeric" />
            <TextField label="Limite de aviso em %" name="storageThreshold" defaultValue={threshold} type="number" required min={1} max={100} step={1} full inputMode="numeric" />
          </div>
          <div className="sv-form-actions"><Button icon="save" type="submit" variant="primary" disabled={isSaving}>{isSaving ? 'Salvando…' : 'Salvar política'}</Button></div>
        </form>
      ) : (
        <>
          <dl className="sv-policy-read">
            <div><dt>Retenção padrão</dt><dd>{retention} dias</dd></div>
            <div><dt>Limite de aviso</dt><dd>{threshold}%</dd></div>
          </dl>
          <p className="sv-muted">Só a equipe NUVMI altera a política.</p>
        </>
      )}
    </Card>
  );
}
