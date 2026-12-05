  // ---------- Listas de alerta de placas e faces (Passo 6) ----------
  const watchActor = (): WatchActor => { const u = me(); return { id: u.id ?? OWNER_ID, tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, permissions: myPermissions() }; };
  const myCameraIds = () => {
    const u = me();
    return new Set(scopeCameras({ id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null }, state.collections.cameras, state.collections.groups, state.collections.companies).map(c => c.id));
  };
  const watchCams = (e: WatchEntry) => entryCameraIds(e, state.collections.cameras);
  let lastWatchRun = 0;
  /** Vencimentos: avisa o dono 7 dias antes e no dia; vencido sai da lista e para de avisar; pessoa vencida apaga as fotos. */
  const runWatch = (force = false) => {
    if (!force && Date.now() - lastWatchRun < 4000) return;
    lastWatchRun = Date.now();
    const nowIso = demoNow();
    for (const e of state.collections.watchEntries) {
      const status = watchStatusNow(e, nowIso);
      if (status === 'expired' && e.status !== 'expired') {
        e.status = 'expired'; e.updatedAt = nowIso;
        record({ action: 'watch.expire', text: `O alerta ${e.number} venceu e parou de avisar`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, actor: SYSTEM, via: null, at: nowIso });
      }
      if (e.status === 'expired' || e.status === 'closed') {
        if (e.person && !e.person.photosDeletedAt && e.person.photos.length) {
          const n = e.person.photos.length;
          e.person.photos = []; e.person.photosDeletedAt = nowIso;
          record({ action: 'watch.photos.delete', text: `Fotos apagadas por ${e.status === 'expired' ? 'vencimento' : 'encerramento'} (${e.person.reference}, ${n} ${n === 1 ? 'foto' : 'fotos'})`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, actor: SYSTEM, via: null, at: nowIso });
        }
        continue;
      }
      const left = daysLeft(e.validUntil, nowIso);
      const remind = (which: 'week' | 'day', text: string) => {
        e.reminders = { ...e.reminders, [which]: true };
        record({ action: 'watch.remind', text: `${text}: aviso enviado a ${e.createdByName}`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, actor: SYSTEM, via: null, at: nowIso });
      };
      if (left <= 0 && !e.reminders.day) remind('day', `O alerta ${e.number} vence hoje`);
      else if (left <= REMIND_DAYS && !e.reminders.week) remind('week', `O alerta ${e.number} vence em ${left} ${left === 1 ? 'dia' : 'dias'}`);
    }
  };
  /** O que a pessoa vê de cada coleção das listas. Fotos de pessoas nunca vêm na lista: só por watch.photos (registrado). */
  const visibleWatch = <K extends 'watchEntries' | 'watchHits' | 'plateClones' | 'plateReads'>(name: K): Collections[K] => {
    const u = watchActor(), c = state.collections;
    if (name === 'watchEntries') return visibleEntries(u, c.watchEntries, c.groups).map(e => (e.person ? { ...e, person: { ...e.person, photos: e.person.photos.map(p => ({ ...p, src: '' })) } } : e)) as Collections[K];
    const cams = myCameraIds();
    if (name === 'watchHits') return c.watchHits.filter(h => cams.has(h.cameraId) && (u.tier === 'plataforma' || u.permissions.includes('events.view'))) as Collections[K];
    if (name === 'plateClones') return (canClones(u) ? c.plateClones.filter(x => u.tier === 'plataforma' || x.companyId === u.companyId) : []) as Collections[K];
    return (u.tier === 'plataforma' || u.permissions.includes('plates.view') ? c.plateReads.filter(r => cams.has(r.cameraId)) : []) as Collections[K];
  };
  const watchEntry = (id: string) => {
    const e = state.collections.watchEntries.find(x => x.id === id);
    if (!e) throw new ApiError('Alerta de lista não encontrado.', 404);
    return e;
  };
  const watchCompany = (draft: WatchInput) => {
    const u = me();
    const id = u.tier === 'plataforma' || u.tier === 'revenda' ? draft.companyId ?? '' : u.companyId ?? '';
    const company = state.collections.companies.find(x => x.id === id);
    if (!company) throw new ApiError('Escolha a empresa do alerta.', 400);
    if (u.tier === 'revenda' && company.resellerId !== u.resellerId && company.integratorId !== u.resellerId) throw new ApiError('Esta empresa não é atendida pelo seu parceiro.', 403);
    return company;
  };
  const checkWatchDraft = (draft: WatchInput) => {
    const u = watchActor();
    if (draft.kind === 'person') { if (!canPeople(u)) throw new ApiError('Só o administrador ou quem tem a permissão "Cadastrar e ver pessoas de interesse" cadastra pessoas.', 403); }
    else if (u.tier !== 'plataforma' && !u.permissions.includes('plates.lists')) throw new ApiError('Você não tem permissão para criar alertas de placa.', 403);
    if (draft.share === 'partners' && !isCompanyAdmin(u)) throw new ApiError('Só o administrador compartilha alertas com parceiros.', 403);
    if (draft.share === 'partners' && draft.kind === 'person' && draft.category !== 'missing') throw new ApiError('Pessoas só podem ser compartilhadas com parceiros na categoria Desaparecido.', 400);
    const problem = watchProblem(draft as unknown as WatchDraft, demoNow());
    if (problem) throw new ApiError(problem[1], 400);
  };
  const cleanDraft = (draft: WatchInput, prev?: WatchEntry): Pick<WatchEntry, 'kind' | 'category' | 'categoryNote' | 'priority' | 'reason' | 'basis' | 'attachments' | 'plate' | 'features' | 'behavior' | 'person' | 'where' | 'notify' | 'share' | 'validUntil'> => ({
    kind: draft.kind, category: draft.category, categoryNote: draft.category === 'other' ? draft.categoryNote.trim() : '', priority: draft.priority,
    reason: draft.reason.trim(), basis: draft.basis.trim(), attachments: draft.attachments.slice(0, 5),
    plate: draft.kind === 'plate' && draft.plate ? { text: normalizePlate(draft.plate.text), format: plateFormat(draft.plate.text) ?? 'mercosul', exactOnly: !!draft.plate.exactOnly } : null,
    features: draft.kind === 'features' && draft.features ? { fragment: draft.features.fragment.toUpperCase().replace(/[^A-Z0-9?]/g, ''), models: draft.features.models, colors: draft.features.colors, types: draft.features.types } : null,
    behavior: draft.kind === 'behavior' ? draft.behavior : null,
    person: draft.kind === 'person' && draft.person ? {
      reference: draft.person.reference.trim(), name: draft.person.name.trim(), photosDeletedAt: null,
      // Foto sem src (veio da lista, que não traz a imagem) = mantém a que já estava.
      photos: draft.person.photos.map((p, i) => ({ id: prev?.person?.photos[i]?.id ?? newId('ph'), src: p.src || prev?.person?.photos[i]?.src || '', quality: p.quality })).filter(p => p.src)
    } : null,
    where: { unitIds: [...draft.where.unitIds], cameraIds: [...draft.where.cameraIds], windows: draft.where.windows.map(w => ({ ...w, days: [...w.days] })) },
    notify: { ...draft.notify, groupIds: [...draft.notify.groupIds], userIds: [...draft.notify.userIds] }, share: draft.share, validUntil: draft.validUntil
  });
  /** Ocorrência + alerta de lista. Nada sai para fora (central, corte) antes de alguém confirmar. */
  const createHit = (e: WatchEntry, m: { match: WatchMatch; severity: Severity; diffs: number[]; listed: string; passes: PlateRead[] } | null, face: { cameraId: string; similarity: number } | null): WatchHit => {
    const nowIso = demoNow();
    const last = m ? m.passes[m.passes.length - 1] : null;
    const cameraId = last?.cameraId ?? face!.cameraId;
    const when = last?.at ?? nowIso;
    const match = m?.match ?? 'face';
    const hit: WatchHit = {
      id: newId('wh'), companyId: e.companyId, entryId: e.id, eventId: '', cameraId, at: when, match, severity: m?.severity ?? e.priority,
      read: last ? { text: last.plate, listed: m!.listed, confidence: last.confidence, diffs: m!.diffs } : null,
      similarity: face?.similarity ?? null, vehicle: last?.vehicle ?? null,
      passes: m ? m.passes.map(p => ({ cameraId: p.cameraId, at: p.at, plate: p.plate })) : [{ cameraId, at: when, plate: '' }],
      status: 'pending', answer: null, actions: null
    };
    const cam = state.collections.cameras.find(c => c.id === cameraId);
    const description = match === 'face'
      ? `Possível correspondência (${Math.round((face!.similarity) * 100)}%) com a pessoa de interesse ${e.person?.reference ?? ''}. Nada é enviado para fora antes da conferência.`
      : match === 'similar' ? `Leitura ${last!.plate} com um caractere diferente da placa da lista ${m!.listed}. Confira a imagem antes de agir.`
        : match === 'behavior' ? `${m!.passes.length} passagens da placa ${last!.plate} em ${e.behavior?.minutes} minutos (alerta ${e.number}).`
          : `Placa do alerta ${e.number} (${watchCategories[e.category].label}) passou por ${cam?.name ?? 'uma câmera'}.`;
    const ev: VmsEvent = {
      id: newId('evt'), type: match === 'face' ? 'face' : 'plate', title: hitTitle(e, match, last?.plate), cameraId, time: clockBr(when), date: dayBr(when),
      confidence: match === 'face' ? Math.round(face!.similarity * 100) : last!.confidence, severity: hit.severity, status: 'new', description,
      plate: last?.plate || undefined, area: cam?.name, watchHitId: hit.id
    };
    hit.eventId = ev.id;
    state.collections.events.unshift(ev);
    state.collections.watchHits.unshift(hit);
    listeners.forEach(fn => fn({ type: 'event.created', event: clone(ev) }));
    return hit;
  };
  /** Uma leitura nova: alertas (juntando passagens em até 10 min) e possível clone. */
  const processRead = (read: PlateRead, remoteOnly = false): { hits: WatchHit[]; clone: PlateClone | null } => {
    const c = state.collections, nowIso = demoNow();
    const out: WatchHit[] = [];
    if (!remoteOnly) {
      const recent = c.plateReads.filter(r => r.id !== read.id && Date.parse(r.at) >= Date.parse(read.at) - 24 * 3600_000);
      for (const m of evaluateRead(read, c.watchEntries, watchCams, recent, nowIso)) {
        const group = m.match === 'behavior'
          ? c.watchHits.find(h => h.entryId === m.entry.id && h.status === 'pending' && h.read?.text === read.plate && Date.parse(read.at) - Date.parse(h.at) <= m.entry.behavior!.minutes * 60_000)
          : groupTarget(c.watchHits, m.entry.id, read.plate, read.at);
        if (group) {
          if (!group.passes.some(p => p.at === read.at && p.cameraId === read.cameraId)) group.passes.push({ cameraId: read.cameraId, at: read.at, plate: read.plate });
          const ev = c.events.find(x => x.id === group.eventId);
          if (ev) {
            ev.history = [...(ev.history ?? []), { label: 'Nova passagem', date: nowIso, text: `${cameraName(read.cameraId)} às ${clockBr(read.at)}.` }];
            ev.description = `${group.passes.length} passagens da placa ${read.plate} desde ${clockBr(group.passes[0].at)} (alerta ${m.entry.number}).`;
            listeners.forEach(fn => fn({ type: 'event.updated', event: clone(ev) }));
          }
          out.push(group);
        } else out.push(createHit(m.entry, m, null));
      }
    }
    // Possível clone: a mesma placa lida longe demais para o tempo entre as passagens.
    let clone: PlateClone | null = null;
    const here = sightingOf(read);
    if (here) {
      const before = [...c.plateReads, ...remoteReads].filter(r => r.id !== read.id && r.plate === read.plate && Math.abs(Date.parse(read.at) - Date.parse(r.at)) <= 6 * 3600_000);
      for (const r of before) {
        const there = sightingOf(r);
        if (!there) continue;
        const chk = cloneCheck({ ...there, at: r.at }, { ...here, at: read.at });
        if (!chk.suspicious) continue;
        const companyId = read.companyId || r.companyId;
        if (c.plateClones.some(x => x.plate === read.plate && x.status === 'pending' && x.companyId === companyId)) break;
        const [a, b] = Date.parse(r.at) <= Date.parse(read.at) ? [{ s: there, r }, { s: here, r: read }] : [{ s: here, r: read }, { s: there, r }];
        clone = {
          id: newId('pc'), companyId, plate: read.plate, distanceKm: chk.distanceKm, minutes: chk.minutes, speedKmh: chk.speedKmh, status: 'pending', answer: null,
          a: { ...a.s, at: a.r.at, vehicle: a.r.vehicle }, b: { ...b.s, at: b.r.at, vehicle: b.r.vehicle }
        };
        c.plateClones.unshift(clone);
        break;
      }
    }
    if (remoteOnly) remoteReads.push(read);
    return { hits: out, clone };
  };
  /** Leituras simuladas em redes parceiras (só na memória: servem para o possível clone). */
  const remoteReads: PlateRead[] = [];
  const remotePlaces = new Map<string, { place: string; city: string; lat: number; lng: number }>();
  const sightingOf = (r: PlateRead): Omit<CloneSighting, 'at' | 'vehicle'> | null => {
    const remote = remotePlaces.get(r.id);
    if (remote) return { cameraId: null, ...remote };
    const cam = state.collections.cameras.find(x => x.id === r.cameraId);
    return cam ? { cameraId: cam.id, place: cam.name, city: cam.address?.city ?? '', lat: cam.lat, lng: cam.lng } : null;
  };
  const cameraName = (id: string) => state.collections.cameras.find(c => c.id === id)?.name ?? id;
  const canAnswerHit = (h: WatchHit) => {
    const u = watchActor();
    if (u.tier === 'plataforma') return true;
    return myCameraIds().has(h.cameraId) && u.permissions.includes('events.handle');
  };
