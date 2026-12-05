/* ---------- 5. Localização ---------- */

/** "Goiânia · GO", "Goiânia/GO" ou "Goiânia - GO" → cidade e UF. */
function splitCity(text: string) {
  const m = /^(.*?)\s*(?:·|\/|-|,)\s*([A-Za-z]{2})$/.exec(text.trim());
  return m ? { city: m[1].trim(), uf: m[2].toUpperCase() } : { city: text.trim(), uf: '' };
}

/** "+ Criar ponto": nome + o endereço e a posição já digitados nesta etapa. */
function CreatePointForm({ m, onDone }: { m: WizardModel; onDone: (point: CameraPoint) => void }) {
  const { savePoint } = useOrganizationActions();
  const { closeModal, toast } = useFeedback();
  const d = m.draft;
  const [name, setName] = useState('');
  const [error, setError] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);
  const hasPos = !!(d.lat || d.lng);
  const { city, uf } = splitCity(d.address.city);
  const address = { cep: formatCep(d.address.cep), street: d.address.street.trim(), number: d.address.number.trim(), district: d.address.district.trim(), city, uf };
  const save = async () => {
    if (!d.companyId) return;
    const input: PointInput = { companyId: d.companyId, unitId: d.unitId ?? null, name: name.trim(), address, lat: hasPos ? d.lat : null, lng: hasPos ? d.lng : null, photoUrl: null, note: '', regionId: null, tags: [] };
    const problem = pointProblem(input, m.points.filter(p => p.companyId === d.companyId), undefined, d.unitId ?? null);
    if (problem) {
      setError(problem);
      window.setTimeout(() => document.getElementById(problem[0] === 'pt-name' ? 'pt-name' : 'pt-problem')?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      const point = await savePoint(input);
      closeModal();
      toast(isDemo() ? 'Ponto criado na demonstração.' : 'Ponto criado.', 'success');
      onDone(point);
    } catch (e) {
      setError(['pt-name', e instanceof Error ? e.message : 'Não foi possível criar o ponto.']);
    } finally { setBusy(false); }
  };
  return (
    <form className="nm-quick" onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
      <TextField id="pt-name" label="Nome do ponto" required value={name} maxLength={60} autoFocus placeholder="Ex.: Portão principal"
        aria-invalid={error?.[0] === 'pt-name' ? true : undefined} onChange={e => { setName(e.target.value); setError(null); }}
        help={error?.[0] === 'pt-name' ? <FieldError>{error[1]}</FieldError> : 'O lugar físico: portão, poste, cruzamento.'} />
      <div className="nm-quick-summary">
        <Icon name="map" size={16} />
        <div>
          <strong>Endereço e posição desta etapa</strong>
          <span>{addressLine(address) || 'Sem endereço'}</span>
          <span>{hasPos ? `${d.lat.toFixed(5).replace('.', ',')} · ${d.lng.toFixed(5).replace('.', ',')}` : 'Sem posição no mapa'}</span>
        </div>
      </div>
      {error && error[0] !== 'pt-name' && <p className="cw-warn small" id="pt-problem" tabIndex={-1}><Icon name="alert" size={14} />{error[1]}</p>}
      <p className="muted small">Outras câmeras do mesmo lugar podem usar este ponto. Foto, observação e região ficam em Organização.</p>
      <div className="nm-quick-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="plus" disabled={busy}>{busy ? 'Criando…' : 'Criar ponto'}</Button>
      </div>
    </form>
  );
}

export function LocationStep({ m }: { m: WizardModel }) {
  const { draft: d, update } = m;
  const { can } = useMyPermissions();
  const { openModal } = useFeedback();
  const { lookupCep } = useOrganizationActions();
  const [cepMsg, setCepMsg] = useState<null | { tone: 'ok' | 'warn' | 'busy'; text: string }>(null);
  const setAddr = (patch: Partial<typeof d.address>) => update({ address: { ...d.address, ...patch } });
  const choices = m.points.filter(p => p.companyId === d.companyId && (!d.unitId || !p.unitId || p.unitId === d.unitId))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const point = d.pointId ? m.points.find(p => p.id === d.pointId) ?? null : null;
  const region = point ? regionOfPoint(point, m.regions) : null;
  const bound = !!point;
  const ownPosition = !point || !!d.fineTune;
  const hasPos = !!(d.lat || d.lng) && Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180;
  const unitName = (id: string | null) => m.company?.units.find(u => u.id === id)?.name;
  const others = camerasToGeo(m.companyCameras.filter(c => c.id !== d.id && (point ? c.pointId === point.id : false)), m.points);

  const fromPoint = (p: CameraPoint) => ({
    address: { ...d.address, cep: p.address.cep, street: p.address.street, number: p.address.number, district: p.address.district, city: p.address.city },
    ...(p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : {})
  });
  const choosePoint = (id: string) => {
    setCepMsg(null);
    if (!id) { update({ pointId: null, fineTune: false, point: '', region: '' }); return; }
    const p = m.points.find(x => x.id === id);
    if (!p) return;
    update({ pointId: p.id, fineTune: false, point: p.name, region: regionOfPoint(p, m.regions)?.name ?? '', ...fromPoint(p) });
  };
  const setFineTune = (on: boolean) => {
    if (!point) return;
    if (on) update({ fineTune: true });
    else update({ fineTune: false, ...(point.lat != null && point.lng != null ? { lat: point.lat, lng: point.lng } : {}) });
  };
  const createPoint = () => openModal({
    title: 'Criar ponto',
    body: <CreatePointForm m={m} onDone={p => update({ pointId: p.id, fineTune: false, point: p.name, region: '', ...fromPoint(p) })} />
  });
  const searchCep = async () => {
    if (cepDigits(d.address.cep).length !== 8) { setCepMsg({ tone: 'warn', text: 'O CEP tem 8 números.' }); document.getElementById('cw-cep')?.focus(); return; }
    setCepMsg({ tone: 'busy', text: 'Buscando o endereço…' });
    try {
      const geo = await lookupCep(d.address.cep);
      if (!geo) { setCepMsg({ tone: 'warn', text: isDemo() ? 'CEP não encontrado. Na demonstração, use 74000-101, 74000-202 ou 74900-303.' : 'CEP não encontrado. Preencha o endereço à mão.' }); return; }
      const movePin = !hasPos && geo.lat != null && geo.lng != null;
      update({
        address: { ...d.address, cep: formatCep(geo.address.cep || d.address.cep), street: geo.address.street, district: geo.address.district, city: geo.address.city || d.address.city },
        ...(movePin ? { lat: geo.lat!, lng: geo.lng! } : {})
      });
      setCepMsg({ tone: 'ok', text: movePin ? 'Endereço preenchido pelo CEP e pino colocado na rua. Confira o número e arraste o pino.' : 'Endereço preenchido pelo CEP. Confira o número.' });
    } catch (e) {
      setCepMsg({ tone: 'warn', text: e instanceof Error ? e.message : 'Não foi possível buscar o CEP agora.' });
    }
  };
  /** Endereço pela posição do pino (só ao soltar). Com ponto, o endereço é o do ponto: não muda. */
  const addressFound = (geo: GeoAddress) => {
    if (bound) return;
    const a = geo.address;
    const keep = (current: string, found: string) => (geo.approximate ? current || found : found || current);
    setAddr({ cep: keep(d.address.cep, formatCep(a.cep)), street: keep(d.address.street, a.street), number: keep(d.address.number, a.number), district: keep(d.address.district, a.district), city: keep(d.address.city, a.city) });
  };

  const pointField = fieldProps(m, 'pointId');
  const readOnlyHelp = bound ? 'Vem do ponto.' : undefined;
  return <>
    <div className="nm-loc-point">
      <SelectField id={pointField.id} label="Ponto" value={d.pointId ?? ''} disabled={!d.companyId} onChange={e => choosePoint(e.target.value)}
        options={[{ value: '', label: d.companyId ? 'Sem ponto' : 'Escolha a empresa na etapa 1' },
          ...choices.map(p => ({ value: p.id, label: !d.unitId && p.unitId && unitName(p.unitId) ? `${p.name} · ${unitName(p.unitId)}` : p.name }))]}
        help={point ? `Endereço e posição vêm do ponto${region ? ` · Região ${region.name}` : ''}.` : 'Escolher um ponto preenche endereço e posição.'} />
      <div className="nm-loc-point-actions">
        {d.companyId && (can('org.edit')
          ? <Button icon="plus" onClick={createPoint}>Criar ponto</Button>
          : <RequestPermissionButton permission="org.edit" label="Pedir permissão para criar pontos" variant="secondary" />)}
      </div>
    </div>
    {point
      ? <Switch label="Ajuste fino" checked={!!d.fineTune} onChange={setFineTune}
          description="Esta câmera tem posição própria (ex.: mesmo poste, olhando para outro lado). O endereço continua o do ponto." />
      : d.companyId && <p className="nm-loc-note"><Icon name="info" size={14} />Sem ponto, a câmera fica em “Câmeras sem ponto” na Organização. Dá para colocar num ponto depois.</p>}
    <div className="nm-loc-grid">
      <div className="form-grid nm-loc-fields">
        <div className="nm-loc-cep">
          <Text m={m} field="cep" label="CEP" value={d.address.cep} onChange={cep => { setAddr({ cep }); setCepMsg(null); }} maxLength={9} inputMode="numeric" placeholder="00000-000"
            readOnly={bound} help={readOnlyHelp} />
          {!bound && <Button icon={cepMsg?.tone === 'busy' ? 'loader' : 'search'} onClick={() => void searchCep()} disabled={cepMsg?.tone === 'busy'}>Buscar endereço</Button>}
        </div>
        {cepMsg && cepMsg.tone !== 'busy' && <p className={cx('nm-loc-cepmsg full-width', cepMsg.tone === 'ok' ? 'ok' : 'warn')} role="status"><Icon name={cepMsg.tone === 'ok' ? 'check' : 'alert'} size={14} />{cepMsg.text}</p>}
        <Text m={m} field="city" label="Cidade" value={d.address.city} onChange={city => setAddr({ city })} maxLength={80} placeholder="Ex. Goiânia" readOnly={bound} />
        <Text m={m} field="district" label="Bairro" value={d.address.district} onChange={district => setAddr({ district })} maxLength={80} placeholder="Ex. Setor Exemplo" readOnly={bound} />
        <Text m={m} field="street" label="Rua" value={d.address.street} onChange={street => setAddr({ street })} maxLength={120} placeholder="Ex. Rua Exemplo" readOnly={bound} />
        <Text m={m} field="number" label="Número" value={d.address.number} onChange={number => setAddr({ number })} maxLength={12} placeholder="Ex. 100" readOnly={bound} />
        <Num m={m} field="lat" label="Latitude" value={d.lat} onValue={lat => update({ lat })} blank={0} decimal placeholder="-16,68000" readOnly={!ownPosition}
          help={ownPosition ? undefined : 'Do ponto. Ligue o ajuste fino para mudar.'} />
        <Num m={m} field="lng" label="Longitude" value={d.lng} onValue={lng => update({ lng })} blank={0} decimal placeholder="-49,27000" readOnly={!ownPosition}
          help={ownPosition ? 'Arraste o pino no mapa ou digite aqui.' : undefined} />
      </div>
      <PinPicker value={hasPos ? { lat: d.lat, lng: d.lng } : null} heading={d.address.heading} disabled={!ownPosition} others={others} height={380}
        label={`Posição da câmera${d.name ? ` ${d.name}` : ''} no mapa`}
        onChange={ll => update({ lat: ll.lat, lng: ll.lng })} onHeadingChange={heading => setAddr({ heading })} onAddressFound={addressFound} />
    </div>
    <Section title="Direção e sentido" description="Para onde a câmera olha e quem ela vê passar. A busca de placas e o Movimento usam o sentido.">
      <div className="form-grid">
        <Num m={m} field="heading" label="Direção (graus)" value={d.address.heading} onValue={heading => setAddr({ heading: Number.isNaN(heading) ? heading : heading })} placeholder="0 = norte, 90 = leste"
          help={d.address.heading !== null && Number.isFinite(d.address.heading) && d.address.heading >= 0 && d.address.heading < 360
            ? `${Math.round(d.address.heading)}° · ${compass(d.address.heading)} · gire o cone no mapa`
            : 'De 0 a 359. Ou gire o cone no mapa.'} />
        <fieldset className="nm-loc-sense" id="cw-sense" tabIndex={-1}>
          <legend className="field-label">Sentido de quem passa</legend>
          <div className="chips">
            {[...senseOptions.map(o => ({ value: o.value as CameraSense | null, label: o.label })), { value: null, label: 'Não informar' }].map(o => (
              <button key={String(o.value)} type="button" className={cx('chip', (d.sense ?? null) === o.value && 'active')} aria-pressed={(d.sense ?? null) === o.value}
                onClick={() => update({ sense: o.value })}>{o.label}</button>
            ))}
          </div>
        </fieldset>
      </div>
    </Section>
  </>;
}

