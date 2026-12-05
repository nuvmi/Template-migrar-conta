// Telas de acesso (login, recuperar e redefinir senha, sessão expirada). Conversão de shared/acesso.js da demonstração.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, ApiError } from '../../api';
import { useAuthActions } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Button, Icon, Logo, TextField } from '../../components/ui';
import { usePrefs } from '../../hooks/prefs';
import { useQueryParam } from '../../hooks/useQueryParams';
import { validateEmail } from '../../lib/core';

const demo = api.mode === 'mock';

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiError || error instanceof Error ? error.message || fallback : fallback;

/** Moldura das telas de acesso: apresentação à esquerda e formulário à direita. */
function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth-layout">
      <section className="auth-intro">
        <Link className="auth-brand" to="/inicio" aria-label="NUVMI Vision, início"><Logo /></Link>
        <h2 className="auth-title">Sua câmera.<br />Mais <em>inteligência.</em></h2>
        <p className="auth-description">Uma visão clara de tudo o que importa. Câmeras, eventos e decisões, no mesmo lugar.</p>
        <div className="auth-visual" aria-hidden="true">
          {/* Cenas ilustrativas: a tela de login não consulta câmeras (o usuário ainda não entrou). */}
          {[0, 1, 2, 3].map(scene => (
            <div key={scene} className="camera-tile compact">
              <div className="camera-frame"><div className={`camera-scene scene-${scene}`} /></div>
            </div>
          ))}
          <div className="auth-cloud-center"><span className="brand-cloud" /></div>
        </div>
        <div className="auth-intro-foot"><span className="mono">ONLINE COMEÇA AQUI!</span><span>NUVMI · 2026</span></div>
      </section>
      <section className="auth-panel">
        {demo && <Link className="auth-back" to="/inicio">Explorar demonstração <Icon name="external" size={14} /></Link>}
        <div className="auth-panel-inner">
          <Link className="auth-mobile-brand" to="/inicio"><Logo /></Link>
          {children}
        </div>
        <div className="auth-bottom">NUVMI Vision · {demo ? 'Interface de demonstração · ' : ''}<Link to="/design-system">Clareza conectada</Link></div>
      </section>
    </div>
  );
}

function DemoNote({ children }: { children: ReactNode }) {
  return <div className="auth-demo-note"><Icon name="info" size={16} /><span>{children}</span></div>;
}

export function LoginPage() {
  const { prefs, setPrefs } = usePrefs();
  const { login } = useAuthActions();
  const { toast } = useFeedback();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim(), password = String(form.get('password') || '');
    if (!validateEmail(email)) { toast('Informe um e-mail válido.', 'warning'); return; }
    const remember = !!form.get('remember');
    setError(''); setBusy(true);
    try {
      await login(email, password);
      setPrefs({ rememberEmail: remember, loginEmail: remember ? email : '' });
      navigate('/inicio');
      toast(demo ? 'Bem-vindo à demonstração da NUVMI Vision.' : 'Bem-vindo à NUVMI Vision.', 'success');
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível entrar. Confira o e-mail e a senha.'));
    } finally { setBusy(false); }
  }

  return (
    <AuthFrame>
      <div className="auth-greeting">BEM-VINDO À NUVMI VISION</div>
      <h1>Seu próximo olhar<br />começa aqui.</h1>
      <p className="auth-subtitle">Acesse seu ambiente e acompanhe sua operação.</p>
      <form className="auth-form" onSubmit={submit}>
        <div id="login-error" role="alert">{error && <div className="callout callout-warning"><Icon name="alert" /><span>{error}</span></div>}</div>
        <TextField label="E-mail" name="email" type="email" required placeholder="voce@empresa.com.br" autoComplete="username"
          defaultValue={prefs.loginEmail || (demo ? 'carlos@exemplo.test' : '')} />
        <div className="auth-password">
          <TextField label="Senha" name="password" type={showPassword ? 'text' : 'password'} required placeholder="Sua senha"
            autoComplete="current-password" minLength={4} defaultValue={demo ? 'demonstracao' : ''} />
          <button className="icon-button" type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
            <Icon name={showPassword ? 'eyeoff' : 'eye'} size={18} />
          </button>
        </div>
        <div className="auth-options">
          <label className="checkbox-field"><input type="checkbox" name="remember" defaultChecked={prefs.rememberEmail} /> Lembrar e-mail</label>
          <Link to="/recuperar-senha" className="link">Esqueci minha senha</Link>
        </div>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Entrando…' : demo ? 'Entrar na demonstração' : 'Entrar'}</Button>
      </form>
      <p className="sl-login-ask">Ainda não tem conta? <Link to="/pedir-acesso" className="link">Pedir acesso</Link></p>
      {demo && <DemoNote>Este é um ambiente demonstrativo. Use os dados preenchidos. Nenhuma senha é enviada ou armazenada. Na demonstração, a senha "errada" simula uma senha errada.</DemoNote>}
    </AuthFrame>
  );
}

export function RecoverPasswordPage() {
  const sent = useQueryParam('enviado');
  const { requestPasswordReset } = useAuthActions();
  const { toast } = useFeedback();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') || '').trim();
    if (!validateEmail(email)) { toast('Informe um e-mail válido.', 'warning'); return; }
    setBusy(true);
    try {
      await requestPasswordReset(email);
      navigate('/recuperar-senha?enviado=1');
    } catch (err) {
      toast(errorMessage(err, 'Não foi possível enviar as instruções. Tente novamente.'), 'danger');
    } finally { setBusy(false); }
  }

  if (sent) return (
    <AuthFrame>
      <div className="auth-greeting">RECUPERAÇÃO DE ACESSO</div>
      <h1>Confira o próximo passo.</h1>
      {demo ? <>
        <p className="auth-subtitle">Na versão integrada, as instruções seriam enviadas ao e-mail informado. Aqui você pode explorar a tela de redefinição.</p>
        <div className="callout callout-info" style={{ marginBottom: 25 }}><Icon name="info" /><span>Simulação concluída. Nenhum e-mail foi enviado.</span></div>
        <Button to="/redefinir-senha" variant="primary">Continuar demonstração</Button>
      </> : <>
        <p className="auth-subtitle">Se houver uma conta com esse e-mail, você receberá em instantes as instruções para criar uma nova senha.</p>
        <div className="callout callout-info" style={{ marginBottom: 25 }}><Icon name="info" /><span>Confira também a caixa de spam. O link do e-mail leva à tela de redefinição.</span></div>
      </>}
      <div style={{ marginTop: 20 }}><Link className="link" to="/login">Voltar para o login</Link></div>
    </AuthFrame>
  );

  return (
    <AuthFrame>
      <Link className="back-link" to="/login"><Icon name="chevronLeft" size={15} /> Voltar para o login</Link>
      <div className="auth-greeting">RECUPERAÇÃO DE ACESSO</div>
      <h1>Vamos recuperar<br />seu acesso.</h1>
      <p className="auth-subtitle">Informe o e-mail associado à sua conta.</p>
      <form className="auth-form" onSubmit={submit}>
        <TextField label="E-mail" name="email" type="email" required placeholder="voce@empresa.com.br" />
        <Button type="submit" variant="primary" icon="mail" disabled={busy}>{demo ? 'Simular envio de instruções' : 'Enviar instruções'}</Button>
      </form>
      {demo && <DemoNote>Demonstração do fluxo. Esta ação não envia e-mail.</DemoNote>}
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const token = useQueryParam('token');
  const { resetPassword } = useAuthActions();
  const { toast } = useFeedback();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || ''), confirmPassword = String(form.get('confirmPassword') || '');
    if (password.length < 8 || password !== confirmPassword) { toast('Use ao menos 8 caracteres e confirme a mesma senha.', 'warning'); return; }
    if (!demo && !token) { toast('Abra esta tela pelo link enviado ao seu e-mail.', 'warning'); return; }
    setBusy(true);
    try {
      await resetPassword(token, password);
      navigate('/login');
      toast(demo ? 'Fluxo de redefinição demonstrado. Nenhuma senha real foi alterada.' : 'Senha redefinida. Acesse com a nova senha.', 'success');
    } catch (err) {
      toast(errorMessage(err, 'Não foi possível redefinir a senha. Solicite um novo link.'), 'danger');
    } finally { setBusy(false); }
  }

  return (
    <AuthFrame>
      <div className="auth-greeting">NOVO ACESSO</div>
      <h1>Uma nova senha.<br />O mesmo cuidado.</h1>
      <p className="auth-subtitle">Escolha uma senha com pelo menos 8 caracteres.</p>
      <form className="auth-form" onSubmit={submit}>
        <TextField label="Nova senha" name="password" type="password" required minLength={8} autoComplete="new-password" />
        <TextField label="Confirmar nova senha" name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" />
        <Button type="submit" variant="primary" icon="lock" disabled={busy}>{demo ? 'Simular redefinição' : 'Redefinir senha'}</Button>
      </form>
      {demo && <DemoNote>Nenhuma credencial é alterada ou armazenada neste protótipo.</DemoNote>}
    </AuthFrame>
  );
}

export function SessionExpiredPage() {
  return (
    <AuthFrame>
      <div className="auth-greeting">SEGURANÇA DO ACESSO</div>
      <h1>Vamos continuar?</h1>
      <p className="auth-subtitle">{demo ? 'Sua sessão de exemplo expirou.' : 'Sua sessão expirou.'} Acesse novamente para retomar o monitoramento.</p>
      <Button to="/login" variant="primary" icon="lock">Acessar novamente</Button>
      {demo && <DemoNote>Exemplo visual de sessão expirada. O protótipo não usa autenticação real.</DemoNote>}
    </AuthFrame>
  );
}
