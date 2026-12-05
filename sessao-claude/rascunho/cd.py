import sys
p='src/pages/operacao/CameraDetail.tsx'
s=open(p).read()
old_ta=s[s.index('interface Revealed {'):s.index('const guideOrder')]
new_ta='''interface Revealed { username: string; password: string; verificationCode: string }

/** Endereço com IP ou domínio (RTSP e ONVIF): fica oculto como a senha, até "Mostrar". */
const addressHidden = (c: Camera['connection']) => c.type === 'rtsp' || c.type === 'onvif';
const OCULTO = '•••• (oculto)';
/** Resumo da conexão sem o endereço da câmera: "rtsp://•••• (oculto) · canal 1". */
export function maskedSummary(c: Camera['connection']) {
  if (c.type === 'rtsp') return `rtsp://${OCULTO} · canal ${c.channel}`;
  if (c.type === 'onvif') return `ONVIF ${OCULTO}`;
  return connectionSummary(c);
}
const lanText = (camera: Camera) => (camera.lan.host ? `${camera.lan.host}${camera.lan.port ? ':' + camera.lan.port : ''}` : '');

/** Endereço, usuário e senha. Só aparecem com permissão, por 30 s, e cada vez fica no histórico. */
function TechnicalAccess({ camera, firewall }: { camera: Camera; firewall: string[] }) {
  const me = useMyPermissions();
  const canSee = me.can('cameras.credentials');
  const c = camera.connection;
  const hasUser = c.type === 'rtsp' || c.type === 'onvif';
  const hasCode = c.type === 'p2p';
  const lan = lanText(camera);
  return (
    <Card title="Acesso técnico">
      <dl className="op-definitions op-cd-access">
        {canSee && (hasUser || hasCode) ? <SecretFields key={camera.id} camera={camera} /> : <>
          <div><dt>Endereço</dt><dd className="mono">{maskedSummary(c)}</dd></div>
          <div><dt>Caminho</dt><dd>{connectionTypes[c.type].label}</dd></div>
          {lan && <div><dt>Rede local</dt><dd className="mono">{OCULTO}</dd></div>}
        </>}
      </dl>
      {!canSee && (hasUser || hasCode) && <p className="op-cd-note"><Icon name="lock" size={15} />Endereço, usuário e senha: só administradores e técnicos do integrador veem.</p>}
      {c.type === 'push' && <p className="op-cd-note"><Icon name="info" size={15} />A câmera envia o vídeo: o endereço e a chave de envio são gerados pela NUVMI no cadastro.</p>}
      <TechGuides type={c.type} firewall={firewall} />
    </Card>
  );
}

function SecretFields({ camera }: { camera: Camera }) {
  const { revealSecrets } = useCameraActions();
  const { toast } = useFeedback();
  // Os valores ficam só neste estado (nada de cache, nada de console) e somem sozinhos.
  const [shown, setShown] = useState<Revealed | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setInterval(() => setLeft(n => Math.max(0, n - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [shown]);
  // Passados os 30 s, os valores saem da tela (e da memória do componente).
  useEffect(() => { if (shown && left <= 0) setShown(null); }, [shown, left]);
  const c = camera.connection;
  const isP2p = c.type === 'p2p';
  const stored = c.type === 'p2p' ? c.verificationSet : c.type === 'rtsp' || c.type === 'onvif' ? c.passwordSet : false;
  const lan = lanText(camera);
  const hide = () => { setShown(null); setLeft(0); };
  async function reveal() {
    setBusy(true);
    try {
      const r = await revealSecrets(camera.id);
      if (!alive.current) return;
      setShown({ username: r.username, password: r.password, verificationCode: r.verificationCode });
      setLeft(REVEAL_SECONDS);
    } catch (error) {
      toast(error instanceof ApiError && error.status === 403 ? 'Você não tem permissão para ver as credenciais desta câmera.' : 'Não foi possível mostrar as credenciais. Tente novamente.', 'danger');
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  const mask = <span className="op-cd-mask" aria-label="Oculto">••••••</span>;
  const value = (text: string) => <span className="mono op-cd-secret">{text || '—'}</span>;
  // O endereço (com IP) só aparece junto com o usuário e a senha, depois de "Mostrar".
  const address = shown || !addressHidden(c) ? connectionSummary(c) : maskedSummary(c);
  return <>
    <div><dt>Endereço</dt><dd className={cx('mono', shown && addressHidden(c) && 'op-cd-secret')}>{address}</dd></div>
    <div><dt>Caminho</dt><dd>{connectionTypes[c.type].label}</dd></div>
    {lan && <div><dt>Rede local</dt><dd>{shown ? value(lan) : <span className="mono">{OCULTO}</span>}</dd></div>}
    {!isP2p && <div><dt>Usuário</dt><dd>{shown ? value(shown.username) : mask}</dd></div>}
    <div><dt>{isP2p ? 'Código de verificação' : 'Senha'}</dt><dd>{!stored ? <span className="muted">Não informada</span> : shown ? value(isP2p ? shown.verificationCode : shown.password) : mask}</dd></div>
    <div className="op-cd-reveal">
      <dt className="sr-only">Credenciais</dt>
      <dd>
        {shown ? <>
          <Button onClick={hide} icon="eyeoff">Ocultar</Button>
          <span className="op-cd-countdown" aria-live="polite">Some em {left} s</span>
        </> : <Button onClick={reveal} icon="eye" disabled={busy}>Mostrar (fica registrado no histórico)</Button>}
      </dd>
    </div>
  </>;
}

'''
s=s.replace(old_ta,new_ta)
s=s.replace("""  const lan = camera.lan.host ? `${camera.lan.host}${camera.lan.port ? ':' + camera.lan.port : ''}` : '';
  return (
    <div className="op-cd-config">""","""  const lan = lanText(camera);
  const hiddenNote = <small className="op-cd-hidden-note">Para ver, use "Mostrar" em Saúde › Acesso técnico.</small>;
  return (
    <div className="op-cd-config">""")
s=s.replace("""['Endereço', <span className="mono">{connectionSummary(c)}</span>],""","""['Endereço', addressHidden(c) ? <><span className="mono">{maskedSummary(c)}</span>{hiddenNote}</> : <span className="mono">{connectionSummary(c)}</span>],""")
s=s.replace("""['Rede local', lan ? <span className="mono">{lan}</span> : camera.lan.customUrl ? 'Link personalizado' : ''],""","""['Rede local', lan ? <><span className="mono">{OCULTO}</span>{hiddenNote}</> : camera.lan.customUrl ? 'Link personalizado' : ''],""")
open(p,'w').write(s)
