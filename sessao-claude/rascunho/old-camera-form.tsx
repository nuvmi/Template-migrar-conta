function validRetention(days: number) {
  return Number.isInteger(days) && days >= MIN_RETENTION && days <= MAX_RETENTION;
}

function validIP(value: string) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value) && value.split('.').every(part => Number(part) <= 255);
}

export function CameraFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { data: existing, isLoading } = useItem('cameras', id);
  const { isLoading: loadingVisible, isHidden } = useVisibleCameras();
  const { data: settings, isLoading: loadingSettings } = useSettings();
  if (editing ? isLoading || loadingVisible : loadingSettings) return <Loading />;
  if (editing && isHidden(id)) return <div className="section-stack"><NoAccess to="/cameras" /></div>;
  if (editing && !existing) return <div className="section-stack"><Missing kind="Câmera" to="/cameras" /></div>;
  const configured = Number(settings?.retention);
  const camera: Camera = existing ?? {
    id: '', name: '', unit: '', location: '', ip: '', model: '', status: 'offline', resolution: '1920 × 1080',
    retention: validRetention(configured) ? configured : 30, scene: 0, lat: '' as unknown as number, lng: '' as unknown as number, recording: true
  };
  return <CameraForm key={camera.id || 'nova'} camera={camera} editing={editing} />;
}

function CameraForm({ camera, editing }: { camera: Camera; editing: boolean }) {
  const { toast, openModal, closeModal } = useFeedback();
  const navigate = useNavigate();
  const actions = useCollectionActions('cameras');
  const returnPath = editing ? cameraPath(camera.id) : '/cameras';
  const demo = isDemo();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const fields = ['name', 'unit', 'location', 'ip', 'model', 'resolution'] as const;
    const text = Object.fromEntries(fields.map(name => [name, String(values[name] || '').trim()])) as Record<(typeof fields)[number], string>;
    const blank = fields.find(name => !text[name]);
    const retention = Number(values.retention);
    const lat = values.lat === '' || values.lat === undefined ? null : Number(values.lat);
    const lng = values.lng === '' || values.lng === undefined ? null : Number(values.lng);
    const status = (statusKeys.includes(values.status) ? values.status : 'offline') as CameraStatus;
    const scene = sceneOptions.some(item => item.value === values.scene) ? Number(values.scene) : 0;
    if (blank) return formMessage(form, blank, 'Preencha este campo.', toast);
    if (!validIP(text.ip)) return formMessage(form, 'ip', 'Informe um endereço IPv4 válido, como 192.0.2.10.', toast);
    if (!validRetention(retention)) return formMessage(form, 'retention', 'Informe de 1 a 365 dias.', toast);
    if ((lat === null) !== (lng === null)) return formMessage(form, lat === null ? 'lat' : 'lng', 'Preencha as duas coordenadas.', toast);
    if (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) return formMessage(form, 'lat', 'Informe um valor entre −90 e 90.', toast);
    if (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180)) return formMessage(form, 'lng', 'Informe um valor entre −180 e 180.', toast);
    const data = { ...text, status, retention, scene, recording: Boolean(values.recording), lat: lat as number, lng: lng as number };
    try {
      const saved = editing ? await actions.update(camera.id, data) : await actions.create(data);
      navigate(cameraPath(saved.id));
      toast(demo ? 'Câmera salva na demonstração.' : 'Câmera salva.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Revise os dados e tente novamente.', 'danger');
    }
  };

  const testConfig = (button: HTMLButtonElement) => {
    const form = button.closest('form');
    const input = form?.elements.namedItem('ip') as HTMLInputElement | null;
    if (!form || !input || !validIP(input.value.trim())) {
      if (form && input) formMessage(form, 'ip', 'Informe um endereço IPv4 válido para testar a configuração.', toast);
      return;
    }
    openModal({
      title: 'Teste de configuração',
      body: <div className="op-test-result"><Icon name="checkCircle" size={24} /><div><strong>Formato IPv4 validado</strong>
        <p>{input.value.trim()} é um endereço IPv4 válido. {demo ? 'A demonstração verifica o formato localmente.' : 'O formato foi verificado neste navegador.'}</p></div></div>,
      footer: <Button onClick={closeModal}>Concluir</Button>
    });
  };

  const required = { required: true, maxLength: 100 };
  return (
    <div className="section-stack">
      <Back to={returnPath} label={editing ? 'Detalhes da câmera' : 'Todas as câmeras'} />
      <PageHeader title={editing ? 'Editar câmera' : 'Nova câmera'} description="Configure os dados de referência e a posição de instalação." />
      <form className="section-stack op-form" onSubmit={submit}>
        <Card title="Identificação">
          <div className="form-grid">
            <TextField label="Nome da câmera" name="name" defaultValue={camera.name} {...required} placeholder="Ex. Portaria Norte" />
            <TextField label="Unidade" name="unit" defaultValue={camera.unit} {...required} placeholder="Ex. Unidade Centro" />
            <TextField label="Local ou ponto de instalação" name="location" defaultValue={camera.location} {...required} full placeholder="Ex. Entrada principal" />
          </div>
        </Card>
        <Card title="Vídeo e conexão" action={<Button icon="activity" variant="secondary" onClick={e => testConfig(e.currentTarget)}>Testar configuração</Button>}>
          <div className="form-grid">
            <TextField label="Endereço IPv4" name="ip" defaultValue={camera.ip} required placeholder="192.0.2.10" maxLength={15} autoComplete="off" inputMode="decimal" />
            <TextField label="Modelo" name="model" defaultValue={camera.model} {...required} placeholder="Ex. Vision D4" />
            <TextField label="Resolução" name="resolution" defaultValue={camera.resolution} required placeholder="1920 × 1080" maxLength={30} />
            <SelectField label={demo ? 'Estado demonstrativo' : 'Estado'} name="status" defaultValue={camera.status} required options={statusOptions().slice(1)} />
            <SelectField label="Cena de referência" name="scene" defaultValue={String(camera.scene)} required options={sceneOptions} />
            <TextField label="Retenção em dias" name="retention" type="number" defaultValue={camera.retention} required min={MIN_RETENTION} max={MAX_RETENTION} step={1} />
            <label className="op-check-row"><input type="checkbox" name="recording" defaultChecked={camera.recording} />
              <span><strong>{demo ? 'Gravação de demonstração' : 'Gravação'}</strong><small>{demo ? 'Exibe períodos de exemplo na tela de gravações.' : 'Mantém os períodos gravados disponíveis na tela de gravações.'}</small></span></label>
          </div>
        </Card>
        <Card title="Localização no mapa">
          <div className="form-grid">
            <TextField label="Latitude" name="lat" type="number" defaultValue={camera.lat ?? ''} min={-90} max={90} step="any" placeholder="-23,55000" />
            <TextField label="Longitude" name="lng" type="number" defaultValue={camera.lng ?? ''} min={-180} max={180} step="any" placeholder="-46,63000" />
          </div>
          <p className="muted small op-form-note">Preencha as duas coordenadas para exibir a câmera no mapa.</p>
        </Card>
        <div className="form-actions op-form-actions">
          <Button to={returnPath} variant="secondary">Cancelar</Button>
          <Button variant="primary" type="submit" icon="save" disabled={actions.isSaving}>Salvar câmera</Button>
        </div>
      </form>
    </div>
  );
}
