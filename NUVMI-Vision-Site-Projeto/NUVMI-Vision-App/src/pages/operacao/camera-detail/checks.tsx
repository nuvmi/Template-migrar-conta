// Ficha da câmera, aba Inteligência: verificações automáticas de saúde. Todas vêm ligadas;
// desligar numa câmera é a exceção, pede motivo e fica no registro de atividades (só o administrador).
import { useState } from 'react';
import { useHealthActions } from '../../../api/hooks';
import type { Camera, HealthCheck } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, TextAreaField } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { brDateTime } from '../../../lib/dates';
import { checkCatalog, healthChecks, severityLabels } from '../../../lib/health';
import { severityTone, useHealthAbilities } from '../../saude/shared';

export function HealthChecksCard({ camera }: { camera: Camera }) {
  const { checks: canChange } = useHealthAbilities();
  const { setCheck } = useHealthActions();
  const { openModal, toast } = useFeedback();
  const [busy, setBusy] = useState<HealthCheck | null>(null);
  const offList = camera.checksOff ?? [];
  const offOf = (check: HealthCheck) => offList.find(x => x.check === check);
  const draft = camera.status === 'draft';

  const turnOn = async (check: HealthCheck) => {
    setBusy(check);
    try { await setCheck(camera.id, check, true, ''); toast(`"${checkCatalog[check].label}" ligada de novo.`, 'success'); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível ligar a verificação.', 'danger'); }
    finally { setBusy(null); }
  };
  const turnOff = (check: HealthCheck) => openModal({
    title: `Desligar "${checkCatalog[check].label}"`,
    body: <TurnOffForm camera={camera} check={check} />
  });

  return (
    <Card title="Verificações automáticas"
      action={offList.length ? <Badge tone="warning">{offList.length === 1 ? '1 desligada' : `${offList.length} desligadas`}</Badge> : <Badge tone="success">Todas ligadas</Badge>}>
      <p className="hc-checks-intro">
        O sistema confere estes pontos o tempo todo e avisa quando algo sai do normal. Todas vêm ligadas.
        {draft ? ' Começam a valer quando a câmera for ativada.' : ''}
        {canChange ? ' Desligar numa câmera pede motivo e fica no registro de atividades.' : ' Só o administrador desliga uma verificação.'}
      </p>
      <ul className="hc-checks">
        {healthChecks.map(check => {
          const info = checkCatalog[check];
          const off = offOf(check);
          return (
            <li key={check} className={cx('hc-check', off && 'is-off')}>
              <span className={cx('hc-dot', off ? 'is-off' : `is-${info.severity}`)} aria-hidden="true" />
              <div className="hc-check-text">
                <div className="hc-check-title">
                  <strong>{info.label}</strong>
                  <Badge tone={off ? 'neutral' : severityTone[info.severity]}>{severityLabels[info.severity]}</Badge>
                </div>
                <small>{info.how}</small>
                {off && <p className="hc-check-off">Desligada por <strong>{off.byName}</strong> em {brDateTime(off.at)}. Motivo: {off.reason}</p>}
              </div>
              <div className="hc-check-side">
                {off ? <Badge>Desligada</Badge> : <Badge tone="success">Ligada</Badge>}
                {canChange && (off
                  ? <Button variant="ghost" icon="power" disabled={busy === check} onClick={() => turnOn(check)}>{busy === check ? 'Ligando…' : 'Ligar'}</Button>
                  : <Button variant="ghost" icon="power" onClick={() => turnOff(check)}>Desligar</Button>)}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="muted small hc-checks-foot">Os limites (por exemplo, quantos segundos sem sinal) são da empresa, em Configurações da empresa.</p>
    </Card>
  );
}

function TurnOffForm({ camera, check }: { camera: Camera; check: HealthCheck }) {
  const { closeModal, toast } = useFeedback();
  const { setCheck } = useHealthActions();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (reason.trim().length < 5) { setError('Explique por que desligar (pelo menos 5 letras).'); document.getElementById('hc-off-reason')?.focus(); return; }
    setBusy(true);
    try {
      await setCheck(camera.id, check, false, reason.trim());
      toast(`"${checkCatalog[check].label}" desligada em ${camera.name}.`, 'success');
      closeModal();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível desligar.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="section-stack">
      <p className="muted">{camera.name} deixa de ser conferida neste ponto e não gera aviso dele. Use só quando o aviso não faz sentido para esta câmera.</p>
      <TextAreaField id="hc-off-reason" label="Motivo" required rows={3} maxLength={300} value={reason}
        onChange={e => { setReason(e.target.value); setError(''); }} aria-invalid={!!error} aria-describedby="hc-off-error"
        placeholder='Ex.: câmera sem luz à noite, a "imagem escura" é normal' />
      <p id="hc-off-error" className="hc-error" role="alert">{error}</p>
      <p className="muted small">O motivo aparece nesta tela e fica no registro de atividades.</p>
      <div className="pl-form-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="danger" icon="power" disabled={busy} onClick={save}>{busy ? 'Desligando…' : 'Desligar verificação'}</Button>
      </div>
    </div>
  );
}
