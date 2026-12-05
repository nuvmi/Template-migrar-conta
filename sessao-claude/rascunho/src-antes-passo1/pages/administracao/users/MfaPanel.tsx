// Aplicativo autenticador (verificação em duas etapas): ativar com chave + QR code, validar o código, desativar.
import { useMemo, useState, type FormEvent } from 'react';
import { useSecurityActions } from '../../../api/hooks';
import type { SecurityPolicy, User } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon } from '../../../components/ui';
import { isDemo } from '../shared';
import { Hint, MfaBadge } from './common';
import { formatSecret, mfaLabel, qrMatrix } from './model';

function QrPicture({ text }: { text: string }) {
  const grid = useMemo(() => qrMatrix(text), [text]);
  const size = grid.length, pad = 2, dim = size + pad * 2;
  const path = grid.flatMap((row, y) => row.map((on, x) => (on ? `M${x + pad} ${y + pad}h1v1h-1z` : ''))).join('');
  return (
    <svg className="us-qr" viewBox={`0 0 ${dim} ${dim}`} role="img" aria-label="QR code para o aplicativo autenticador" shapeRendering="crispEdges">
      <rect width={dim} height={dim} fill="#fff" /><path d={path} fill="#111" />
    </svg>
  );
}

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function MfaPanel({ user, policy, self = false }: { user: User; policy: { policy: SecurityPolicy; source: string }; self?: boolean }) {
  const security = useSecurityActions();
  const { toast, confirm } = useFeedback();
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const enabled = user.access.mfaEnabled;
  const rule = user.access.mfa ?? policy.policy.mfa;
  const ruleText = user.access.mfa === null ? `${mfaLabel(rule)} (padrão ${policy.source})` : `${mfaLabel(rule)} (definido para este usuário)`;
  const who = self ? 'você' : user.name;

  async function start() {
    setBusy(true);
    try { setSetup(await security.mfaSetup(user.id)); setCode(''); }
    catch (e) { toast(errorText(e, 'Não foi possível começar a ativação.'), 'danger'); }
    finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = code.replace(/\D/g, '');
    if (clean.length !== 6) { toast('Digite os 6 números que aparecem no aplicativo.', 'warning'); return; }
    setBusy(true);
    try { await security.mfaConfirm(user.id, clean); setSetup(null); setCode(''); toast('Autenticador ativado.', 'success'); }
    catch (e) { toast(errorText(e, 'Código não conferiu. Tente o código atual do aplicativo.'), 'danger'); }
    finally { setBusy(false); }
  }

  const disable = () => confirm({
    title: 'Desativar autenticador?', danger: true, label: 'Desativar',
    body: rule === 'required'
      ? `O autenticador é obrigatório: ${who === 'você' ? 'você precisará' : `${user.name} precisará`} ativar de novo no próximo login.`
      : `${who === 'você' ? 'Você deixará' : `${user.name} deixará`} de usar o código do aplicativo no login.`,
    async onConfirm() {
      try { await security.mfaReset(user.id); toast('Autenticador desativado.', 'success'); }
      catch (e) { toast(errorText(e, 'Não foi possível desativar.'), 'danger'); }
    }
  });

  return (
    <div className="us-mfa">
      <div className="us-mfa-status">
        <span className="ad-role-icon"><Icon name="key" size={20} /></span>
        <div>
          <strong>Aplicativo autenticador <MfaBadge enabled={enabled} /></strong>
          <small>Regra: {ruleText}</small>
        </div>
        {!setup && (enabled
          ? <Button variant="danger" icon="x" onClick={disable}>Desativar autenticador</Button>
          : <Button variant="primary" icon="key" onClick={start} disabled={busy}>Ativar</Button>)}
      </div>
      {!enabled && !setup && rule === 'required' && <Hint icon="alert" tone="warning">O autenticador é obrigatório e ainda não foi ativado: no próximo login, {who} será levado a ativá-lo.</Hint>}
      {!enabled && !setup && rule !== 'required' && <Hint>Com o autenticador, além da senha é pedido um código de 6 números que muda a cada 30 segundos.</Hint>}
      {setup && (
        <form className="us-mfa-setup" onSubmit={submit}>
          <ol className="us-steps">
            <li>Abra um aplicativo autenticador no celular (Google Authenticator, Microsoft Authenticator, Authy…).</li>
            <li>Leia o QR code ou digite a chave.</li>
            <li>Digite o código de 6 números que o aplicativo mostrar.</li>
          </ol>
          <div className="us-mfa-grid">
            <div className="us-qr-box">
              <QrPicture text={setup.otpauthUrl} />
              {isDemo() && <small className="muted">Ilustrativo: nos dados de exemplo o desenho não é um QR code real.</small>}
            </div>
            <div className="us-mfa-fields">
              <div className="field">
                <span className="field-label">Chave de configuração</span>
                <code className="us-secret" aria-label="Chave de configuração">{formatSecret(setup.secret)}</code>
                <p className="field-help">Se não conseguir ler o QR code, escolha “inserir chave” no aplicativo e digite a chave. Os espaços são só para facilitar a leitura.</p>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="mfa-code">Código do aplicativo</label>
                <input id="mfa-code" className="field-control us-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" placeholder="000000" required />
                {isDemo() && <p className="field-help">Nos dados de exemplo qualquer código de 6 números é aceito.</p>}
              </div>
              <div className="us-inline">
                <Button onClick={() => { setSetup(null); setCode(''); }}>Cancelar</Button>
                <Button type="submit" variant="primary" icon="check" disabled={busy}>Validar e salvar</Button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
