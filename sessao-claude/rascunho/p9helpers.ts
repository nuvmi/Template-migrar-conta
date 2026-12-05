
  /* ---------- Organização das câmeras e Integrações (Passo 9) ---------- */
  /** Empresas que a pessoa administra: equipe NUVMI todas; parceiro as dele; os outros a própria. */
  const orgCompanyIds = (): Set<string> => {
    const u = me(), all = state.collections.companies;
    if ((u.tier ?? 'plataforma') === 'plataforma') return new Set(all.map(c => c.id));
    if (u.tier === 'revenda') return new Set(all.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId).map(c => c.id));
    return new Set(u.companyId ? [u.companyId] : []);
  };
  const orgCompanyOf = (companyId?: string | null) => {
    const ids = orgCompanyIds();
    const id = companyId ?? me().companyId ?? [...ids][0];
    if (!id || !ids.has(id)) throw new ApiError('Você não tem acesso a esta empresa.', 403);
    return state.collections.companies.find(c => c.id === id)!;
  };
  const visibleOrg = <K extends 'points' | 'regions' | 'companyWebhooks' | 'hookDeliveries' | 'apiKeys' | 'integrationNotices'>(name: K): Collections[K] => {
    const c = state.collections, perms = myPermissions(), companies = orgCompanyIds();
    if (name === 'points' || name === 'regions') {
      if (!perms.includes('org.view')) return [] as unknown as Collections[K];
      const cams = myCameraIds();
      const pts = perms.includes('org.edit') ? c.points.filter(p => companies.has(p.companyId))
        : c.points.filter(p => c.cameras.some(x => x.pointId === p.id && cams.has(x.id)));
      if (name === 'points') return pts as Collections[K];
      const ptIds = new Set(pts.map(p => p.id)), u = me();
      return c.regions.filter(r => (u.tier === 'plataforma') || (u.tier === 'revenda' && r.resellerId === u.resellerId) || r.pointIds.some(id => ptIds.has(id))) as Collections[K];
    }
    if (name === 'integrationNotices') return c.integrationNotices.filter(n => n.recipients.includes(me().id ?? '') || (companies.has(n.companyId) && perms.includes('integrations.edit'))) as Collections[K];
    if (!perms.includes('integrations.view')) return [] as unknown as Collections[K];
    if (name === 'hookDeliveries') runHooks();
    return (c[name] as Array<{ companyId: string }>).filter(x => companies.has(x.companyId)) as Collections[K];
  };
  const pointById = (id: string) => {
    const p = state.collections.points.find(x => x.id === id);
    if (!p || !orgCompanyIds().has(p.companyId)) throw new ApiError('Ponto não encontrado.', 404);
    return p;
  };
  const pointName = (id: string | null | undefined) => (id ? state.collections.points.find(p => p.id === id)?.name ?? null : null);
  /** Câmera sem ajuste fino herda endereço e posição do ponto (a direção continua da câmera). */
  const syncFromPoint = (cam: Camera) => {
    const p = cam.pointId ? state.collections.points.find(x => x.id === cam.pointId) : null;
    if (!p || cam.fineTune) return;
    cam.address = { ...cam.address, cep: p.address.cep, street: p.address.street, number: p.address.number, district: p.address.district, city: p.address.city };
    if (p.lat != null && p.lng != null) { cam.lat = p.lat; cam.lng = p.lng; }
    cam.point = p.name;
    const region = p.regionId ? state.collections.regions.find(r => r.id === p.regionId) : null;
    if (region) cam.region = region.name;
  };
  /** Região guarda os pontos que apontam para ela e as empresas desses pontos. */
  const syncRegions = () => {
    for (const r of state.collections.regions) {
      const pts = state.collections.points.filter(p => p.regionId === r.id);
      r.pointIds = pts.map(p => p.id);
      r.companyIds = [...new Set([...r.companyIds, ...pts.map(p => p.companyId)])];
    }
  };
  const editableCamera = (id: string) => {
    const cam = camera(id);
    if (!myCameraIds().has(id) || !cam.companyId || !orgCompanyIds().has(cam.companyId)) throw new ApiError('Câmera não encontrada.', 404);
    return cam;
  };
  const cleanAddress = (a: Partial<PointAddress> | null | undefined): PointAddress => ({
    cep: formatCep(a?.cep ?? ''), street: (a?.street ?? '').trim(), number: (a?.number ?? '').trim(), district: (a?.district ?? '').trim(), city: (a?.city ?? '').trim(), uf: (a?.uf ?? '').trim().toUpperCase().slice(0, 2)
  });
  /** Endereços que a demonstração conhece (CEPs fictícios dos pontos e câmeras de exemplo). */
  const knownAddresses = (): GeoAddress[] => {
    const out: GeoAddress[] = [];
    for (const p of state.collections.points) if (p.address.cep) out.push({ address: { ...p.address, uf: p.address.uf || 'GO' }, lat: p.lat, lng: p.lng, approximate: false });
    for (const c of state.collections.cameras) if (c.address?.cep) out.push({ address: { cep: c.address.cep, street: c.address.street, number: c.address.number, district: c.address.district, city: c.address.city, uf: 'GO' }, lat: c.lat, lng: c.lng, approximate: false });
    return out;
  };
  const metersBetween = (aLat: number, aLng: number, bLat: number, bLng: number) => {
    const R = 6_371_000, rad = Math.PI / 180;
    const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };

  /* Webhooks: os segredos ficam só na memória do "servidor" (nunca no armazenamento do navegador). */
  const hookSecrets = new Map<string, string>();
  const headerValues = new Map<string, string>();
  const secretOf = (h: CompanyWebhook) => {
    let s = hookSecrets.get(h.id);
    if (!s) { s = `whsec_${randomToken(28)}${h.secretEnd}`; hookSecrets.set(h.id, s); }
    return s;
  };
  /** Na demonstração, estes destinos estão fora do ar (e qualquer endereço com "falha", "erro" ou ".invalid"). */
  const DOWN_HOSTS = ['portaria.aurora.exemplo.test', 'erp.centro.exemplo.test'];
  const simulateResponse = (url: string, seed: string): { status: number | null; ms: number | null; response: string | null; error: string | null } => {
    let host = '';
    try { host = new URL(url).hostname.toLowerCase(); } catch { /* inválido */ }
    const ms = 120 + (hash(seed) % 520);
    if (/lento|timeout/.test(host)) return { status: null, ms: null, response: null, error: `Sem resposta em ${TIMEOUT_SECONDS} s` };
    if (DOWN_HOSTS.includes(host) || /falha|erro/.test(host) || host.endsWith('.invalid')) return { status: 503, ms, response: '{"erro":"serviço indisponível"}', error: 'HTTP 503' };
    return { status: 200, ms, response: '{"ok":true}', error: null };
  };
  const hookBody = (h: Pick<CompanyWebhook, 'format' | 'template' | 'companyId'>, event: HookEvent, eventId: string, at: string, data: Record<string, unknown>) =>
    h.format === 'template' && h.template ? renderTemplate(h.template, { evento: event, id: eventId, quando: at, ...data }) : nuvmiV1(event, eventId, at, data, h.companyId);
  const cameraData = (cam: Camera | undefined) => cam ? {
    id: cam.id, nome: cam.name, ponto: pointName(cam.pointId) ?? '', empresa: companyName(cam.companyId), lat: cam.lat, lng: cam.lng, direcao: cam.address?.heading ?? null,
    sentido: cam.sense ? senseLabels[cam.sense] : null
  } : null;
  const imageLink = (at: string) => ({ url: `https://midia.nuvmi.exemplo.test/t/${randomToken(12)}.jpg`, expiraEm: new Date(Date.parse(at) + IMAGE_LINK_HOURS * 3_600_000).toISOString() });
  /** Faz uma tentativa de envio (simulada) e guarda no histórico. */
  const deliver = (h: CompanyWebhook, input: { event: HookEvent; eventId: string; body: string; at: string; attempt: number; kind: HookDelivery['kind'] }, store = true): HookDelivery => {
    const r = simulateResponse(h.url, `${input.eventId}:${input.attempt}:${input.kind}`);
    const t = Math.floor(Date.parse(input.at) / 1000);
    const d: HookDelivery = {
      id: newId('hd'), webhookId: h.id, companyId: h.companyId, eventId: input.eventId, event: input.event, at: input.at, attempt: input.attempt, kind: input.kind,
      status: r.status, ms: r.ms, error: r.error, body: input.body, response: r.response, nextRetryAt: null, signature: `t=${t},v1=…`
    };
    if (!h.id || !store) return d;
    void signBody(secretOf(h), input.body, input.at).then(sig => { d.signature = sig; save(); }).catch(() => { /* sem crypto: fica o resumo */ });
    state.collections.hookDeliveries.unshift(d);
    if (input.kind === 'test') return d;
    h.lastDeliveryAt = input.at; h.lastStatus = r.status;
    if (isSuccess(r.status)) h.failures = 0;
    else {
      h.failures += 1;
      if (input.kind === 'event') d.nextRetryAt = nextRetry(input.attempt, input.at);
      if (h.failures >= MAX_FAILURES && !h.pausedByFailure) pauseHook(h, input.at);
    }
    return d;
  };
  const pauseHook = (h: CompanyWebhook, at: string) => {
    h.pausedByFailure = true; h.active = false;
    for (const d of state.collections.hookDeliveries) if (d.webhookId === h.id) d.nextRetryAt = null;
    const admins = state.collections.users.filter(u => u.companyId === h.companyId && u.status !== 'disabled' && (u.permissions ?? effectivePermissions(u)).includes('integrations.edit')).map(u => u.id);
    const text = `O webhook "${h.name}" falhou ${MAX_FAILURES} vezes seguidas e foi pausado. Confira o endereço e ligue de novo.`;
    state.collections.integrationNotices.unshift({ id: newId('in'), at, companyId: h.companyId, webhookId: h.id, text, recipients: admins, readBy: [], emailed: admins.length > 0 });
    record({ action: 'integration.webhook.paused', text: `Webhook "${h.name}" pausado sozinho depois de ${MAX_FAILURES} falhas seguidas (aviso no sino e por e-mail)`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId, actor: SYSTEM, via: null, at });
    notify('integrationNotices', 'audit');
  };
  /** Dispara um evento real para os webhooks ligados da empresa que pediram este evento (com os filtros). */
  const fireHooks = (event: HookEvent, ctx: { companyId: string | null | undefined; cameraIds?: string[]; listId?: string; category?: string; data: Record<string, unknown>; faces?: Record<string, unknown> }) => {
    if (!ctx.companyId) return;
    const hooks = state.collections.companyWebhooks.filter(h => h.companyId === ctx.companyId && h.active && !h.pausedByFailure && h.events.includes(event));
    if (!hooks.length) return;
    const at = demoNow(), eventId = `evt_${randomToken(16)}`;
    const cams = ctx.cameraIds ?? [];
    for (const h of hooks) {
      const f = h.filters;
      if (f.cameraIds.length && !cams.some(id => f.cameraIds.includes(id))) continue;
      if (f.pointIds.length && !cams.some(id => f.pointIds.includes(state.collections.cameras.find(c => c.id === id)?.pointId ?? ''))) continue;
      if (f.listIds.length && !(ctx.listId && f.listIds.includes(ctx.listId))) continue;
      if (f.categories.length && !(ctx.category && f.categories.includes(ctx.category))) continue;
      const data = { ...ctx.data, ...(h.includeFaces && ctx.faces ? ctx.faces : {}) };
      if (!h.imagesAsLinks) delete (data as Record<string, unknown>).imagem;
      deliver(h, { event, eventId, body: hookBody(h, event, eventId, at, data), at, attempt: 1, kind: 'event' });
    }
    save(); notify('companyWebhooks', 'hookDeliveries');
  };
  /** Novas tentativas que já venceram (1 min, 5 min, 30 min, 2 h) e limpeza dos envios com mais de 30 dias. */
  const runHooks = () => {
    const nowIso = demoNow(), now = Date.parse(nowIso), c = state.collections;
    let changed = false;
    for (let guard = 0; guard < 50; guard++) {
      const due = c.hookDeliveries.filter(d => d.nextRetryAt && Date.parse(d.nextRetryAt) <= now);
      if (!due.length) break;
      for (const d of due) {
        const h = c.companyWebhooks.find(x => x.id === d.webhookId);
        const at = d.nextRetryAt!;
        d.nextRetryAt = null; changed = true;
        if (!h || !h.active || h.pausedByFailure) continue;
        deliver(h, { event: d.event, eventId: d.eventId, body: d.body, at, attempt: d.attempt + 1, kind: 'event' });
      }
    }
    const keep = now - DELIVERY_DAYS * 86_400_000;
    const before = c.hookDeliveries.length;
    c.hookDeliveries = c.hookDeliveries.filter(d => Date.parse(d.at) >= keep);
    if (changed || before !== c.hookDeliveries.length) { c.hookDeliveries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)); save(); }
  };
  const hookById = (id: string) => {
    const h = state.collections.companyWebhooks.find(x => x.id === id);
    if (!h || !orgCompanyIds().has(h.companyId)) throw new ApiError('Webhook não encontrado.', 404);
    return h;
  };
  const checkHook = (input: WebhookInput, prev: CompanyWebhook | null) => {
    const problem = hookProblem({ name: input.name, events: input.events, url: input.url, method: input.method, format: input.format, template: input.template ?? '', includeFaces: input.includeFaces,
      headers: input.headers }, myPermissions().includes('integrations.faces') || (!!prev && prev.includeFaces && input.includeFaces));
    if (problem) throw new ApiError(problem[1], 400);
  };
  const storeHeaders = (id: string, headers: WebhookInput['headers'], prev: CompanyWebhook | null) => headers.filter(x => x.name.trim()).map(x => {
    const name = x.name.trim(), key = `${id}:${name.toLowerCase()}`;
    if (x.keep && prev) { const old = prev.headers.find(p => p.name.toLowerCase() === name.toLowerCase()); if (old) return { name, valueEnd: old.valueEnd }; }
    headerValues.set(key, x.value);
    return { name, valueEnd: x.value.slice(-4) };
  });
  const hookSummary = (events: HookEvent[]) => events.map(hookEventLabel).join(', ');
  const keyById = (id: string) => {
    const k = state.collections.apiKeys.find(x => x.id === id);
    if (!k || !orgCompanyIds().has(k.companyId)) throw new ApiError('Chave não encontrada.', 404);
    return k;
  };
  const expiryIn = (days: number | null) => (days == null ? null : new Date(Date.parse(demoNow()) + days * 86_400_000).toISOString());
