// Colunas laterais do cadastro: lista de etapas, "Testar conexão" e "Impacto no plano".
import { useState } from 'react';
import { useCameraActions, useSession } from '../../../api/hooks';
import type { CameraSecrets, ConnectionTest } from '../../../api/types';
import { Badge, Button, Icon } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { algorithmCatalog, STEPS, syncLegacy, type CameraDraft, type PlanImpact, type StepKey, type StepProblem } from '../../../lib/cameraSetup';
import { formatBRL } from '../../plataforma/commercial';

type Problems = Record<StepKey, StepProblem[]>;

function StepMark({ index, problems }: { index: number; problems: number }) {
  return (
    <span className={cx('cw-step-mark', problems ? 'warn' : 'ok')}>
      {problems ? index + 1 : <Icon name="check" size={14} />}
      {problems > 0 && <i className="cw-step-dot" aria-hidden="true" />}
    </span>
  );
}

const stepState = (n: number) => (n ? `${n} ${n > 1 ? 'pendências' : 'pendência'}` : 'completa');

/** Lista vertical das etapas (computador). Todas livres: dá para pular para qualquer uma. */
export function StepList({ current, problems, onSelect }: { current: StepKey; problems: Problems; onSelect: (step: StepKey) => void }) {
  return (
    <nav className="cw-steps" aria-label="Etapas do cadastro">
      <ol>
        {STEPS.map((s, i) => {
          const n = s.key === 'revisao' ? 0 : problems[s.key].length;
          return (
            <li key={s.key}>
              <button type="button" className={cx('cw-step', current === s.key && 'active')} aria-current={current === s.key ? 'step' : undefined} onClick={() => onSelect(s.key)}>
                {s.key === 'revisao' ? <span className="cw-step-mark review"><Icon name="checkCircle" size={14} /></span> : <StepMark index={i} problems={n} />}
                <span className="cw-step-text"><strong>{s.label}</strong><small>{s.hint}</small></span>
                {s.key !== 'revisao' && <span className="sr-only">({stepState(n)})</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Versão compacta para celular: números na horizontal e o nome da etapa atual. */
export function MobileStepper({ current, problems, onSelect }: { current: StepKey; problems: Problems; onSelect: (step: StepKey) => void }) {
  const index = STEPS.findIndex(s => s.key === current);
  return (
    <nav className="cw-mobile-steps" aria-label="Etapas do cadastro">
      <ol>
        {STEPS.map((s, i) => {
          const n = s.key === 'revisao' ? 0 : problems[s.key].length;
          return (
            <li key={s.key}>
              <button type="button" className={cx('cw-dot-step', current === s.key && 'active', n > 0 && 'warn', n === 0 && s.key !== 'revisao' && 'ok')}
                aria-current={current === s.key ? 'step' : undefined} aria-label={`${i + 1}. ${s.label}${s.key !== 'revisao' ? ` (${stepState(n)})` : ''}`} onClick={() => onSelect(s.key)}>
                {n === 0 && s.key !== 'revisao' ? <Icon name="check" size={13} /> : i + 1}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="cw-mobile-current"><span className="muted">Etapa {index + 1} de {STEPS.length}</span><strong>{STEPS[index].label}</strong></p>
    </nav>
  );
}

/** "Testar conexão": o sistema tenta conectar e escolhe o servidor de vídeo. */
export function TestCard({ draft, secrets }: { draft: CameraDraft; secrets: () => CameraSecrets }) {
  const { testConnection } = useCameraActions();
  const [result, setResult] = useState<ConnectionTest | null>(null);
  const [testing, setTesting] = useState(false);
  const [testedKey, setTestedKey] = useState('');
  const key = JSON.stringify(draft.connection);
  const run = async () => {
    setTesting(true);
    try {
      setResult(await testConnection(syncLegacy(draft) as unknown as Record<string, unknown>, secrets()));
      setTestedKey(key);
    } catch (error) {
      setResult({ ok: false, message: error instanceof Error ? error.message : 'Não foi possível testar agora.' });
    } finally {
      setTesting(false);
    }
  };
  const stale = !!result && testedKey !== key;
  return (
    <section className="card cw-side-card" aria-labelledby="cw-test-title">
      <div className="card-header"><h2 className="card-title" id="cw-test-title">Testar conexão</h2>
        {result && !stale && <Badge tone={result.ok ? 'success' : 'danger'}>{result.ok ? 'Conectada' : 'Falhou'}</Badge>}</div>
      <div className="card-body">
        <div className={cx('cw-preview', result?.ok && !stale && result.resolution && 'live')}>
          {result?.ok && !stale && result.resolution
            ? <><span className="cw-preview-live"><i className="live-dot" />AO VIVO</span><span className="cw-preview-res mono">{result.resolution}</span><Icon name="video" size={28} /></>
            : <><Icon name="camera" size={28} /><small>{testing ? 'Conectando…' : 'A prévia aparece depois do teste.'}</small></>}
        </div>
        <div role="status" aria-live="polite">
          {result && (result.ok
            ? <dl className="cw-test-list">
              {result.codec && <div><dt>Codec</dt><dd>{result.codec}</dd></div>}
              {result.resolution && <div><dt>Resolução</dt><dd>{result.resolution}</dd></div>}
              {result.fps !== undefined && <div><dt>FPS</dt><dd>{result.fps}</dd></div>}
              {result.bitrateKbps !== undefined && <div><dt>Taxa</dt><dd>{(result.bitrateKbps / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} Mbps</dd></div>}
              {result.latencyMs !== undefined && <div><dt>Latência</dt><dd>{result.latencyMs} ms</dd></div>}
              {result.server && <div><dt>Servidor</dt><dd>{result.server.name} <span className="muted">· {result.server.region}</span></dd></div>}
              <div className="cw-test-msg"><dt className="sr-only">Mensagem</dt><dd>{result.message}</dd></div>
            </dl>
            : <p className="cw-warn small"><Icon name="alert" size={14} />{result.message}</p>)}
          {stale && <p className="muted small">A conexão mudou desde o último teste. Teste de novo.</p>}
        </div>
        <Button icon={testing ? 'loader' : 'activity'} className="btn-block" onClick={run} disabled={testing}>{testing ? 'Testando…' : result ? 'Testar de novo' : 'Testar conexão'}</Button>
        <p className="muted small cw-side-note">O servidor de vídeo é escolhido automaticamente: o menos ocupado e mais próximo.</p>
      </div>
    </section>
  );
}

/** "Impacto no plano": câmeras, dias guardados, algoritmos fora do plano e valor estimado. */
export function PlanCard({ impact, planName, isDraft }: { impact: PlanImpact; planName: string | null; isDraft: boolean }) {
  const tier = useSession().data?.user.tier;
  const partnerSide = tier === 'plataforma' || tier === 'revenda';
  return (
    <section className="card cw-side-card" aria-labelledby="cw-plan-title">
      <div className="card-header"><h2 className="card-title" id="cw-plan-title">Impacto no plano</h2>{planName && <Badge>{planName}</Badge>}</div>
      <div className="card-body">
        {isDraft && <p className="cw-draft-note small"><Icon name="info" size={14} />Rascunho não conta no plano. Os valores abaixo valem quando a câmera for ativada.</p>}
        {!planName && <p className="muted small">Escolha a empresa para ver o plano.</p>}
        <dl className="cw-plan-list">
          <div className={cx(impact.overCameras && 'over')}><dt>Câmeras</dt>
            <dd>{impact.cameras}{impact.maxCameras !== null && <> de {impact.maxCameras}</>}{impact.overCameras && <Badge tone="danger">acima do limite</Badge>}</dd></div>
          <div className={cx(impact.overRetention && 'over')}><dt>Dias guardados</dt>
            <dd>{impact.retentionDays ? `${impact.retentionDays} dias` : 'Sem gravação'}{impact.planRetention !== null && <span className="muted"> · plano {impact.planRetention}</span>}
              {impact.overRetention && <Badge tone="warning">acima do plano</Badge>}</dd></div>
          {impact.overRetention && <div><dt>Adicional de gravação</dt><dd>{formatBRL(impact.extraRetention)}/mês</dd></div>}
          <div className={cx(impact.outOfPlan.length > 0 && 'over')}><dt>Fora do plano</dt>
            <dd>{impact.outOfPlan.length ? impact.outOfPlan.map(k => algorithmCatalog[k].label).join(', ') : 'Nenhum algoritmo'}</dd></div>
        </dl>
        {impact.overRetention && !partnerSide && <p className="muted small cw-side-note">Dias acima do plano viram pedido ao parceiro. Até a aprovação, valem os {impact.planRetention} dias do plano.</p>}
        <div className="cw-plan-total"><span>Valor estimado por mês</span><strong>{formatBRL(impact.monthly)}</strong></div>
      </div>
    </section>
  );
}
