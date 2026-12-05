  /* ---------- Busca avançada e IA (Passo 8) ---------- */
  /** Quem já deu o motivo da busca de pessoas nesta sessão (recarregar a página pede de novo). */
  const personReason = new Map<string, string>();
  /** Fotos enviadas para buscar (só na memória; o servidor real apaga em 24 h). */
  const uploads = new Map<string, { name: string; userId: string; companyId: string; expiresAt: string }>();
  const myUid = () => me().id ?? OWNER_ID;
  const searchCompanies = () => {
    const cams = myCameraIds();
    return state.collections.companies.filter(co => state.collections.cameras.some(c => c.companyId === co.id && c.status !== 'draft' && cams.has(c.id)));
  };
  const searchCompany = (companyId?: string | null) => {
    const list = searchCompanies(), u = me();
    const id = companyId && list.some(c => c.id === companyId) ? companyId : u.companyId && list.some(c => c.id === u.companyId) ? u.companyId : list[0]?.id;
    const company = list.find(c => c.id === id);
    if (!company) throw new ApiError('Nenhuma câmera disponível para buscar.', 403);
    return company;
  };
  const searchCams = (companyId: string) => { const mine = myCameraIds(); return state.collections.cameras.filter(c => c.companyId === companyId && c.status !== 'draft' && mine.has(c.id)); };
  const indexCam = (c: Camera): IndexCamera => ({ id: c.id, companyId: c.companyId ?? '', name: c.name, scene: c.scene });
  const recordingDays = (companyId: string) => Math.max(1, ...searchCams(companyId).map(c => c.retention ?? 7));
  /** Tudo o que a IA viu nas câmeras entre `from` e `to` (cortado no agora): veículos das leituras de placa, pessoas, animais e cenas. */
  const sightingsIn = (companyId: string, from: string, to: string, cams: Camera[]): Sighting[] => {
    const nowIso = demoNow();
    const end = to < nowIso ? to : nowIso;
    if (end < from || !cams.length) return [];
    const byId = new Map(cams.map(c => [c.id, c]));
    const plateIds = new Set(cams.filter(isPlateCam).map(c => c.id));
    const out: Sighting[] = [];
    if (plateIds.size) for (const r of readsIn(companyId, from, end, plateIds)) out.push(vehicleSighting(r, indexCam(byId.get(r.cameraId)!)));
    for (const day of daysBetween(from, end)) for (const c of cams) for (const s of sightingsForDay(indexCam(c), day)) if (s.at >= from && s.at <= end) out.push(s);
    return out;
  };
  /** Acha um resultado pelo id (sempre igual: veículo pela leitura; pessoa e cena pela câmera e o dia). */
  const findSighting = (rawId: string): Sighting | null => {
    const id = rawId.split('#')[0];
    if (id.startsWith('v-')) {
      const read = findRead(id.slice(2));
      const cam = read && state.collections.cameras.find(c => c.id === read.cameraId);
      return read && cam ? vehicleSighting(read, indexCam(cam)) : null;
    }
    for (const c of state.collections.cameras) {
      const head = `${id.slice(0, 2)}${c.id}-`;
      if (!id.startsWith(head)) continue;
      const rest = id.slice(head.length);
      const day = /^\d{8}-/.test(rest) ? `${rest.slice(0, 4)}-${rest.slice(4, 6)}-${rest.slice(6, 8)}` : rest.slice(-10);
      const s = sightingsForDay(indexCam(c), day).find(x => x.id === id);
      if (s) return s;
    }
    return null;
  };
  const visibleSighting = (id: string) => {
    const s = findSighting(id);
    if (!s || !myCameraIds().has(s.cameraId)) throw new ApiError('Resultado não encontrado. Refaça a busca.', 404);
    return s;
  };
  const myRatings = () => {
    const uid = myUid(), map = new Map<string, SearchFeedback>();
    for (const f of state.collections.searchFeedback) if (f.byId === uid && !map.has(f.hitId)) map.set(f.hitId, f);
    return map;
  };
  const toHits = (s: Sighting, m: { likeness: Likeness; reasons: string[]; caveat: string | null }, sit: ReturnType<typeof situationFor> | null, group: boolean, ratings: Map<string, SearchFeedback>): DescriptionHit[] => {
    const full = !!s.plate && isFullPlate(s.plate);
    const si = full && sit ? sit(s.plate!) : null;
    const base: DescriptionHit = {
      id: s.id, groupId: s.id, cameraId: s.cameraId, cameraName: cameraName(s.cameraId), at: s.at, start: s.start, end: s.end, photos: s.photos, scene: s.scene, box: s.box,
      target: s.target, type: s.type, color: s.color, bottomColor: s.bottomColor, details: s.details, likeness: m.likeness, reasons: m.reasons, caveat: m.caveat,
      plate: s.plate ? { text: s.plate, full, situation: si?.situation ?? null, label: si?.label ?? 'Leitura incompleta' } : null, rating: null
    };
    const rate = (id: string) => { const f = ratings.get(id); return f ? { useful: f.useful, reason: f.reason } : null; };
    if (group || s.photos <= 1) return [{ ...base, rating: rate(s.id) }];
    return Array.from({ length: s.photos }, (_, k) => {
      const at = new Date(Date.parse(s.start) + k * 2000).toISOString(), id = `${s.id}#${k + 1}`;
      return { ...base, id, at, start: at, end: at, photos: 1, rating: rate(id) };
    });
  };
  /** Guarda a busca nas recentes da pessoa (as 20 últimas que não foram salvas). */
  const rememberSearch = (rec: SearchRecord) => {
    state.collections.searches.unshift(rec);
    const uid = rec.userId;
    let kept = 0;
    state.collections.searches = state.collections.searches.filter(x => x.userId !== uid || x.saved || ++kept <= 20);
  };
  /** O que a foto enviada "mostra" na demonstração (o servidor real analisa a imagem). */
  const DEMO_UPLOAD_OBJECT = { target: 'vehicle' as const, type: 'carro', color: 'vermelho', bottomColor: null, details: [] as string[] };
  const pointInArea = (lat: number, lng: number, area: Array<[number, number]>) => {
    let inside = false;
    for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
      const [yi, xi] = area[i], [yj, xj] = area[j];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi) inside = !inside;
    }
    return inside;
  };
  const describeText = (text: string, companyId: string): SearchDescribeResult => {
    const p = parseDescription(text);
    const cams = searchCams(companyId).map(c => ({ id: c.id, name: c.name, unit: c.unit, point: state.collections.points.find(x => x.id === c.pointId)?.name ?? '' }));
    return { text, understood: p.understood, place: p.place ? { word: p.place, cameraIds: camerasForPlace(p.place, cams) } : null, preset: p.preset, dayPart: p.dayPart, empty: isEmptyUnderstanding(p.understood) };
  };
  const runDescription = (input: DescriptionSearchInput): DescriptionSearchResult => {
    need('search.description', 'Você não tem permissão para buscar nas gravações.');
    periodOk(input.from, input.to);
    const co = searchCompany(input.companyId);
    const uid = myUid();
    let cams = searchCams(co.id);
    if (input.cameraIds?.length) cams = cams.filter(c => input.cameraIds.includes(c.id));
    else if (input.unitIds?.length) cams = cams.filter(c => !!c.unitId && input.unitIds.includes(c.unitId));
    if (input.area && input.area.length >= 3) cams = cams.filter(c => c.lat != null && c.lng != null && pointInArea(c.lat, c.lng, input.area!));
    const retentionDays = recordingDays(co.id);
    const { from, clamped } = clampToRetention(input.from, input.to, retentionDays, demoNow());
    const to = input.to;
    // Busca por foto: o que está na caixa vira o "entendido" (rosto nunca: pessoa = aparência).
    let understood = input.understood;
    let photo: DescriptionSearchResult['photo'] = null;
    let source: (Pick<Sighting, 'target' | 'type' | 'color' | 'bottomColor' | 'details'> & { id?: string }) | null = null;
    let photoLabel = '';
    if (input.photo) {
      const p = input.photo;
      let note: string | null = null;
      if (p.source === 'result') {
        const s = visibleSighting(p.hitId ?? '');
        source = { id: s.id, target: s.target, type: s.type, color: s.color, bottomColor: s.bottomColor, details: s.details };
        photoLabel = `Mais como este (${cameraName(s.cameraId)}, ${brShort(s.at)})`;
      } else if (p.source === 'crop') {
        const bp = boxProblem(p.box);
        if (bp) throw new ApiError(bp, 400);
        const cam = camera(p.cameraId ?? '');
        if (!myCameraIds().has(cam.id)) throw new ApiError('Câmera não encontrada.', 404);
        const o = objectInBox(cam.scene, p.box);
        if (!o) throw new ApiError('Não achamos um veículo, uma pessoa ou um objeto dentro da caixa. Marque o objeto mais de perto.', 422);
        source = o;
        photoLabel = `Recorte de ${cam.name}`;
      } else {
        const up = uploads.get(p.uploadId ?? '');
        if (!up || up.userId !== uid) throw new ApiError('Foto não encontrada. Envie de novo.', 404);
        if (up.expiresAt < demoNow()) throw new ApiError('A foto enviada já foi apagada (guardamos só 24 h). Envie de novo.', 410);
        const bp = boxProblem(p.box);
        if (bp) throw new ApiError(bp, 400);
        source = DEMO_UPLOAD_OBJECT;
        note = 'Na demonstração, a foto enviada é lida sempre como um carro vermelho.';
        photoLabel = `Foto enviada (${up.name})`;
      }
      if (source.target === 'person') note = 'Pessoa: a busca é pela aparência (roupa, mochila, boné), nunca pelo rosto.';
      understood = { ...emptyUnderstanding(), target: source.target, types: p.sameType && source.type ? [source.type] : [], colors: p.keepColor && source.color ? [source.color] : [] };
      photo = { target: source.target, type: source.type, color: source.color, details: source.details, note };
    }
    // Pessoa (pela roupa): motivo na primeira busca da sessão.
    let reason = '';
    if (understood.target === 'person') {
      reason = personReason.get(uid) ?? '';
      if (!reason) {
        const given = (input.reason ?? '').trim();
        if (given.length < 5) throw new ApiError('Busca de pessoas: diga o motivo. Ele vale para esta sessão e vai para o registro de atividades.', 428);
        personReason.set(uid, given);
        reason = given;
      }
    }
    let notice: string | null = null;
    const matches: Array<{ s: Sighting; m: { likeness: Likeness; reasons: string[]; caveat: string | null } }> = [];
    if (!source && isEmptyUnderstanding(understood)) notice = 'Na demonstração, experimente uma das sugestões.';
    else if (!source && understood.sensitive && !co.search?.sensitive) notice = 'Termos sensíveis (arma, faca, briga) estão desligados nesta empresa. O administrador pode ligar em Minha empresa.';
    else if (!source && understood.sensitive) notice = 'Termo sensível: o resultado é sempre "Talvez" e serve para alguém conferir no vídeo. Nunca é prova sozinho. Na demonstração não há imagens com esse tipo de cena.';
    else {
      for (const s of sightingsIn(co.id, from, to, cams)) {
        if (!inDayPart(s.at, input.dayPart)) continue;
        if (input.onlyWithPlate && !(s.plate && isFullPlate(s.plate))) continue;
        if (source?.id && s.id === source.id) continue;
        const m = source ? similarTo(source, s, { keepColor: !!input.photo?.keepColor, sameType: !!input.photo?.sameType }) : matchObject(s, understood);
        if (m) matches.push({ s, m });
      }
    }
    if (input.order === 'recent') matches.sort((a, b) => Date.parse(b.s.at) - Date.parse(a.s.at));
    else matches.sort((a, b) => likenessRank(a.m.likeness) - likenessRank(b.m.likeness) || Date.parse(b.s.at) - Date.parse(a.s.at));
    const sit = situationFor(co.id), ratings = myRatings();
    const all = matches.flatMap(({ s, m }) => toHits(s, m, sit, input.group, ratings));
    const cursor = Math.max(0, input.cursor ?? 0);
    const page = all.slice(cursor, cursor + PAGE_SIZE);
    const searchId = cursor > 0 && input.searchId ? input.searchId : newId('bs');
    const result: DescriptionSearchResult = {
      searchId, understood, photo, from, to, clamped, retentionDays, total: matches.length, images: matches.reduce((n, x) => n + x.s.photos, 0),
      cameras: new Set(matches.map(x => x.s.cameraId)).size, hits: page, nextCursor: cursor + PAGE_SIZE < all.length ? cursor + PAGE_SIZE : null, notice
    };
    if (cursor === 0 || !input.searchId) {
      const label = input.photo ? `Foto: ${understandingText(understood) || targetLabels[understood.target ?? 'object']}` : input.text.trim();
      record({ action: input.photo ? 'search.photo' : 'search.description', text: input.photo ? `Buscou por foto nas gravações: ${photoLabel} · ${matches.length} resultados` : `Buscou nas gravações: "${input.text.trim()}" (${understandingText(understood) || 'nada entendido'}) · ${matches.length} resultados`,
        target: { id: searchId, name: label, kind: 'search' }, companyId: co.id, reason: reason || undefined, rows: matches.length });
      const { cursor: _c, searchId: _s, reason: _r, photo: ph, ...params } = input;
      rememberSearch({ id: searchId, userId: uid, companyId: co.id, kind: input.photo ? 'photo' : 'description', label, params: JSON.stringify({ ...params, photo: ph ? { ...ph, uploadId: undefined } : undefined }), at: demoNow(), saved: false, name: '', watchEntryId: null });
      save(); notify('audit', 'searches');
    }
    return result;
  };
  /** Busca de placas: as passagens que combinam, já com por que apareceram (sem paginação). */
  const plateMatches = (q: PlateSearchQuery) => {
    need('plates.view', 'Você não tem permissão para buscar placas.');
    const problem = plateSearchProblem(q);
    if (problem) throw new ApiError(problem[1], 400);
    const co = reportCompany(q.companyId);
    const cams = filterCams(co.id, q);
    const retentionDays = retentionOf(co.id);
    const { from, clamped } = clampToRetention(q.from, q.to, retentionDays, demoNow());
    const terms = q.plates.map(normalizeTerm).filter(Boolean);
    const out = q.exclude.plates.map(normalizeTerm).filter(Boolean);
    const sit = situationFor(co.id);
    const groupOf = new Map(registryOf(co.id).map(v => [v.plate, excludeGroupOf(v)]));
    const senseById = new Map(cams.map(c => [c.id, senseOf(c.sense)]));
    const fold = (t: string) => foldText(t);
    const rows: PlateSearchRow[] = [];
    let excluded = 0;
    for (const r of readsIn(co.id, from, q.to, new Set(cams.map(c => c.id)))) {
      let m: (TermMatch & { term: string }) | null = null;
      if (terms.length) {
        for (const t of terms) { const x = matchTerm(t, r.plate, q.similar); if (x) { m = { ...x, term: t }; break; } }
        if (!m) continue;
      } else m = { matched: [], changed: [], why: 'Características do veículo', whyNote: null, term: '' };
      const full = isFullPlate(r.plate);
      if (q.onlyFull && !full) continue;
      const v = q.vehicle, type = typeFromVehicle(r.vehicle.model, r.vehicle.type);
      if (v.types.length && !v.types.includes(type) && !(v.types.includes('carro') && type === 'suv')) continue;
      if (v.colors.length && !v.colors.includes(colorFromVehicle(r.vehicle.color) ?? '')) continue;
      if (v.model.trim() && !fold(r.vehicle.model).includes(fold(v.model.trim()))) continue;
      if (v.plateKinds.length && !v.plateKinds.includes(plateKindOf(r.plate))) continue;
      const sense = senseById.get(r.cameraId) ?? null;
      if (q.sense !== 'all' && sense !== q.sense) continue;
      if (out.some(t => matchTerm(t, r.plate, false))) { excluded++; continue; }
      const g = full ? groupOf.get(r.plate) : null;
      if (g && q.exclude.groups.includes(g)) { excluded++; continue; }
      const s = full ? sit(r.plate) : { situation: 'unregistered' as const, label: 'Leitura incompleta' };
      rows.push({ id: r.id, cameraId: r.cameraId, cameraName: cameraName(r.cameraId), at: r.at, plate: r.plate, matched: m.matched, changed: m.changed, why: m.why, whyNote: m.whyNote, term: m.term,
        sense, vehicle: r.vehicle, confidence: r.confidence, weak: !isFullRead(r), situation: s.situation, situationLabel: s.label });
    }
    rows.reverse();
    return { co, from, clamped, retentionDays, rows, excluded, terms, senseAvailable: cams.some(c => !!senseOf(c.sense)) };
  };
  const PLATE_PAGE = 50;
  /** Fotos enviadas na busca de rosto: apagadas 24 h depois (o registro de atividades guarda que foram apagadas). */
  const expireFacePhotos = () => {
    const nowIso = demoNow();
    let changed = false;
    for (const f of state.collections.faceSearches) {
      if (f.photoExpiresAt && !f.photoDeletedAt && f.photoExpiresAt <= nowIso) {
        f.photoDeletedAt = nowIso; changed = true;
        record({ action: 'search.photo.delete', text: `Foto da busca de rosto apagada (24 h): ${f.origin.label}`, target: { id: f.id, name: f.origin.label, kind: 'search' }, companyId: f.companyId, actor: SYSTEM, via: null, at: nowIso });
      }
    }
    if (changed) { save(); notify('faceSearches', 'audit'); }
  };
  const visibleFaceSearches = () => {
    expireFacePhotos();
    if (!myPermissions().includes('search.faces')) return [];
    const companies = new Set(searchCompanies().map(c => c.id));
    return state.collections.faceSearches.filter(f => companies.has(f.companyId));
  };
  const visibleSearchCollection = <K extends 'searches' | 'faceSearches' | 'searchFeedback'>(name: K): Collections[K] => {
    if (name === 'searches') return state.collections.searches.filter(s => s.userId === myUid()) as Collections[K];
    if (name === 'faceSearches') return visibleFaceSearches() as Collections[K];
    return (me().tier === 'plataforma' ? state.collections.searchFeedback : []) as Collections[K];
  };
  /** Objetos de uma câmera num intervalo, para a contagem e o mapa de calor (veículos pelas leituras de placa). */
  const sceneObjects = (cam: Camera, object: CountObject | 'person' | 'vehicle', from: string, to: string) =>
    sightingsIn(cam.companyId ?? '', from, to, [cam]).filter(s => object === 'bicycle' ? s.details.includes('bicicleta') || s.type === 'bicicleta' : s.target === object);
  const sceneCam = (cameraId: string) => {
    const cam = camera(cameraId);
    if (!myCameraIds().has(cam.id) || cam.status === 'draft') throw new ApiError('Câmera não encontrada.', 404);
    return cam;
  };
  const cameraLines = (cameraId: string) => state.collections.perimeters.filter(p => p.cameraId === cameraId && p.shape?.kind === 'line').map(p => ({ id: p.id, name: p.name }));
  const runSceneCount = (q: SceneCountQuery): SceneCountResult => {
    periodOk(q.from, q.to);
    const cam = sceneCam(q.cameraId);
    const lines = cameraLines(cam.id);
    const line = q.lineId ? lines.find(l => l.id === q.lineId) : null;
    if (q.lineId && !line) throw new ApiError('Linha não encontrada nesta câmera.', 400);
    const scale = q.scale && q.scale !== 'auto' ? q.scale : autoScale(q.from, q.to);
    const compare = q.compare ?? 'weeks4';
    const countIn = (a: string, b: string) => {
      let count = 0, entered = 0, exited = 0;
      for (const s of sceneObjects(cam, q.object, a, b)) {
        const cross = crossesLine(s.id, line?.id ?? null);
        if (!cross) continue;
        count++;
        if (cross === 'in') entered++; else exited++;
      }
      return { count, entered, exited };
    };
    const r = sceneCountSeries({ from: q.from, to: q.to, scale, compare, nowIso: demoNow(), countIn, withLine: !!line });
    return { cameraId: cam.id, cameraName: cam.name, object: q.object, lineId: line?.id ?? null, lineName: line?.name ?? null, from: q.from, to: q.to, scale, compare, ...r, lines, generatedAt: demoNow() };
  };

  /** Arquivo exportado: PDF (na demo, página pronta para imprimir) ou planilha (CSV), com o rodapé de quem exportou. */
  const exportFile = (title: string, subtitle: string, header: string[], rows: unknown[][], footer: string, format: 'pdf' | 'csv', nowIso: string) => {
    const slug = title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    if (format === 'pdf') {
      const esc = (t: unknown) => String(t ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
      const body = rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
      const content = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:12px system-ui,sans-serif;margin:24px;color:#1d2b28}h1{font-size:18px;margin:0}p{color:#5b6b66}table{border-collapse:collapse;width:100%;margin-top:12px}td,th{border-bottom:1px solid #d5ddd9;padding:5px;text-align:left}footer{margin-top:16px;font-size:11px;color:#5b6b66}</style></head><body><h1>${esc(title)}</h1><p>${esc(subtitle)} · gerado em ${esc(brFull(nowIso))}</p><table><thead><tr>${header.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table><footer>${esc(footer)}<br>Demonstração: o servidor real entrega o PDF com a marca da empresa.</footer></body></html>`;
      return { filename: `${slug}-${reportDay(nowIso)}.html`, mime: 'text/html;charset=utf-8', content };
    }
    return { filename: `${slug}-${reportDay(nowIso)}.csv`, mime: 'text/csv;charset=utf-8', content: toCsv([[title], [subtitle], [], header, ...rows, [], [footer]]) };
  };

