// /pedir-acesso — pedido de conta nova, sem login (mesmo visual da tela de login).
// Quem pede informa o código da empresa ou do condomínio; o administrador aprova e o convite vai por e-mail.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { useRequestActions } from '../../api/hooks';
import { Button, Icon, Logo, TextAreaField, TextField } from '../../components/ui';
import { accountRequestProblem } from '../../lib/requests';

const demo = api.mode === 'mock';
const DEMO_CODES = ['AURORA-2026', 'CENTRO-2026', 'OLIVEIRAS-2026'];

/** Mesma moldura das telas de acesso (classes de AuthPages.tsx). */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="auth-layout">
      <section className="auth-intro">
        <Link className="auth-brand" to="/inicio" aria-label="NUVMI Vision, início"><Logo /></Link>
        <h2 className="auth-title">Peça seu acesso.<br />Mais <em>clareza.</em></h2>
        <p className="auth-description">A administração do seu condomínio ou da sua empresa confere o pedido e envia o convite.</p>
        <div className="auth-visual" aria-hidden="true">
          {[0, 1, 2, 3].map(scene => (
            <div key={scene} className="camera-tile compact"><div className="camera-frame"><div className={`camera-scene scene-${scene}`} /></div></div>
          ))}
          <div className="auth-cloud-center"><span className="brand-cloud" /></div>
        </div>
        <div className="auth-intro-foot"><span className="mono">ONLINE COMEÇA AQUI!</span><span>NUVMI · 2026</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-inner">
          <Link className="auth-mobile-brand" to="/inicio"><Logo /></Link>
          {children}
        </div>
        <div className="auth-bottom">NUVMI Vision{demo ? ' · Interface de demonstração' : ''}</div>
      </section>
    </div>
  );
}

const FIELDS = ['ar-name', 'ar-email', 'ar-phone', 'ar-code', 'ar-role'] as const;

export function AccountRequestPage() {
  const { requestAccount } = useRequestActions();
  const [form, setForm] = useState({ name: '', email: '', phone: '', accessCode: '', role: '', reason: '' });
  const [problem, setProblem] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const set = (k: keyof typeof form, id: string) => (e: { target: { value: string } }) => {
    setForm(f => ({ ...f, [k]: e.target.value }));
    if (problem?.[0] === id) setProblem(null);
  };
  const fieldProps = (id: string) => ({
    id, 'aria-invalid': problem?.[0] === id || undefined, 'aria-describedby': problem?.[0] === id ? 'ar-error' : undefined
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const p = accountRequestProblem({ ...form, unitId: null });
    if (p) { setProblem(p); document.getElementById(p[0])?.focus(); return; }
    setBusy(true); setProblem(null);
    try {
      const r = await requestAccount(form);
      setDone(r.number);
    } catch (err) {
      setProblem(['ar-code', err instanceof Error ? err.message : 'Não foi possível enviar o pedido. Tente de novo.']);
      document.getElementById('ar-code')?.focus();
    } finally { setBusy(false); }
  }

  if (done) return (
    <Frame>
      <div className="auth-greeting">PEDIDO ENVIADO</div>
      <h1>Pronto. Agora é<br />com a administração.</h1>
      <p className="auth-subtitle">Seu pedido é o <strong className="mono">{done}</strong>.</p>
      <div className="callout" role="status"><Icon name="mail" /><span>Você recebe o convite por e-mail quando o administrador aprovar.{demo ? ' Na demonstração nenhum e-mail é enviado.' : ''}</span></div>
      <div className="sl-auth-foot"><Link className="link" to="/login">Voltar para o login</Link></div>
    </Frame>
  );

  const error = problem && FIELDS.includes(problem[0] as typeof FIELDS[number]) ? problem : null;

  return (
    <Frame>
      <Link className="back-link" to="/login"><Icon name="chevronLeft" size={15} /> Voltar para o login</Link>
      <div className="auth-greeting">PEDIR ACESSO</div>
      <h1>Peça sua conta.</h1>
      <p className="auth-subtitle">Preencha seus dados. A administração confere e envia o convite.</p>
      <form className="auth-form sl-auth-form" onSubmit={submit} noValidate>
        <div id="ar-error" role="alert">{error && <div className="callout callout-warning"><Icon name="alert" /><span>{error[1]}</span></div>}</div>
        <TextField label="Nome completo" {...fieldProps('ar-name')} required autoComplete="name" value={form.name} onChange={set('name', 'ar-name')} />
        <TextField label="E-mail" {...fieldProps('ar-email')} type="email" required autoComplete="email" placeholder="voce@exemplo.com.br" value={form.email} onChange={set('email', 'ar-email')} />
        <TextField label="Telefone" {...fieldProps('ar-phone')} type="tel" required autoComplete="tel" placeholder="(62) 99999-0000" value={form.phone} onChange={set('phone', 'ar-phone')} />
        <TextField label="Código da empresa ou condomínio" {...fieldProps('ar-code')} required autoCapitalize="characters" value={form.accessCode} onChange={set('accessCode', 'ar-code')}
          help={<>A administração passa o código.{demo && <> Na demonstração: {DEMO_CODES.map((c, i) => <span key={c}>{i ? ', ' : ''}<code>{c}</code></span>)}.</>}</>} />
        <TextField label="Quem é você" {...fieldProps('ar-role')} required placeholder="Ex.: síndica do Bloco B" value={form.role} onChange={set('role', 'ar-role')} />
        <TextAreaField label="Motivo (opcional)" id="ar-reason" rows={2} maxLength={400} value={form.reason} onChange={set('reason', 'ar-reason')} />
        <Button type="submit" variant="primary" icon="send" disabled={busy}>{busy ? 'Enviando…' : 'Enviar pedido'}</Button>
      </form>
      {demo && <div className="auth-demo-note"><Icon name="info" size={16} /><span>Ambiente demonstrativo: o pedido fica só neste navegador e nenhum e-mail é enviado.</span></div>}
    </Frame>
  );
}
