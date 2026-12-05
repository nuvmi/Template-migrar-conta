  /* ---------- Relatórios de placas (Passo 7) ---------- */
  const reportCompanies = () => {
    const cams = myCameraIds();
    return state.collections.companies.filter(co => state.collections.cameras.some(c => c.companyId === co.id && cams.has(c.id)));
  };
  const reportCompany = (companyId?: string | null) => {
    const list = reportCompanies(), u = me();
    const id = companyId && list.some(c => c.id === companyId) ? companyId : u.companyId && list.some(c => c.id === u.companyId) ? u.companyId : list[0]?.id;
    const company = list.find(c => c.id === id);
    if (!company) throw new ApiError('Nenhuma câmera de placa disponível para relatórios.', 403);
    return company;
  };
  const isPlateCam = (c: Camera) => c.status !== 'draft' && (c.algorithms ?? []).some(a => a.key === 'plates' && a.enabled);
  /** Câmeras de placa da empresa (todas, para gerar o tráfego sempre igual) e as que a pessoa vê. */
  const companyPlateCams = (companyId: string) => state.collections.cameras.filter(c => c.companyId === companyId && isPlateCam(c));
  const visiblePlateCams = (companyId: string) => { const mine = myCameraIds(); return companyPlateCams(companyId).filter(c => mine.has(c.id)); };
  const registryCache = new Map<string, RegisteredVehicle[]>();
  const registryOf = (companyId: string) => {
    const co = state.collections.companies.find(c => c.id === companyId);
    if (!co) return [];
    let gen = registryCache.get(companyId);
    if (!gen) { gen = generatedRegistry(co.id, co.type, co.units); registryCache.set(companyId, gen); }
    return gen.concat(state.collections.registeredVehicles.filter(v => v.companyId === companyId));
  };
  const trafficCtx = (companyId: string) => ({ companyId, cameras: companyPlateCams(companyId).map(c => ({ id: c.id, companyId, name: c.name })), registry: registryOf(companyId).filter(v => !v.id.startsWith('veh-') || v.id.startsWith(`veh-${companyId}-`)) });
  const correctionsMap = () => new Map(state.collections.plateCorrections.map(c => [c.readId, c]));
  /** Passagens da empresa entre `from` e `to` (cortadas no agora), nas câmeras pedidas, já com as correções. */
  const readsIn = (companyId: string, from: string, to: string, cameraIds: Set<string>) => {
    const nowIso = demoNow();
    const end = to < nowIso ? to : nowIso;
    if (end < from) return [] as PlateRead[];
    const ctx = trafficCtx(companyId);
    const fixes = correctionsMap();
    const out: PlateRead[] = [];
    const take = (r: PlateRead) => {
      if (r.at < from || r.at > end || !cameraIds.has(r.cameraId)) return;
      const fix = fixes.get(r.id);
      out.push(fix && fix.corrected !== 'illegible' ? { ...r, plate: fix.corrected, confidence: 99 } : r);
    };
    for (let day = reportDay(from); day <= reportDay(end); day = addDays(day, 1)) for (const r of trafficForDay(ctx, day)) take(r);
    if (companyId === 'emp-01') for (const r of scriptedFixReads(ctx.cameras)) take(r);
    for (const r of state.collections.plateReads) if (r.companyId === companyId) take(r);
    return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  };
  const retentionOf = (companyId: string) => Math.max(1, ...companyPlateCams(companyId).map(c => c.algorithms.find(a => a.key === 'plates')?.recordsDays ?? 30));
  const residentLabelOf = (companyId: string) => { const t = state.collections.companies.find(c => c.id === companyId)?.type; return t === 'empresa' || t === 'grupo' ? 'Funcionários' : 'Moradores'; };
  const situationFor = (companyId: string) => situationResolver(registryOf(companyId), state.collections.watchEntries.filter(e => e.companyId === companyId).map(e => ({ ...e, status: watchStatusNow(e, demoNow()) })));
  /** Câmeras do filtro: as escolhidas (que a pessoa vê) ou as das unidades, ou todas as de placa que ela vê. */
  const filterCams = (companyId: string, f: { unitIds?: string[]; cameraIds?: string[] }) => {
    const vis = visiblePlateCams(companyId);
    if (f.cameraIds?.length) return vis.filter(c => f.cameraIds!.includes(c.id));
    if (f.unitIds?.length) return vis.filter(c => !!c.unitId && f.unitIds!.includes(c.unitId));
    return vis;
  };
  const periodOk = (from: string, to: string) => {
    if (!from || !to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || to < from) throw new ApiError('Período inválido.', 400);
    if (Date.parse(to) - Date.parse(from) > 400 * 86_400_000) throw new ApiError('Período longo demais (máximo de 1 ano).', 400);
  };
  const searchReasonText = (r: SearchReason) => reasonText(r, r.eventId ? state.collections.events.find(e => e.id === r.eventId)?.title : undefined);
  const periodText = (from: string, to: string) => `${brFull(from).slice(0, 17)} a ${brFull(to < demoNow() ? to : demoNow()).slice(0, 17)}`;
  const reportMovement = (f: ReportFilter): MovementResult => {
    need('reports.view', 'Você não tem permissão para ver relatórios.');
    periodOk(f.from, f.to);
    const co = reportCompany(f.companyId);
    const cams = filterCams(co.id, f);
    const ids = new Set(cams.map(c => c.id));
    let scale: ReportScale = f.scale && f.scale !== 'auto' ? f.scale : autoScale(f.from, f.to);
    if (scale === '15m' && Date.parse(f.to) - Date.parse(f.from) > 2 * 86_400_000) scale = autoScale(f.from, f.to);
    const compare = f.compare ?? 'weeks4';
    const result = movementReport({
      reads: readsIn(co.id, f.from, f.to, ids), from: f.from, to: f.to, scale, compare, nowIso: demoNow(), cameras: cams.map(c => ({ id: c.id, name: c.name })),
      situationOf: situationFor(co.id), countIn: (a, b) => readsIn(co.id, a, b, ids).length, residentLabel: residentLabelOf(co.id)
    });
    return { companyId: co.id, from: f.from, to: f.to, scale, compare, cameraIds: [...ids], generatedAt: demoNow(), ...result };
  };
  const reportFrequent = (q: FrequentQuery): FrequentRow[] => {
    need('reports.frequent', 'Você não tem permissão para ver veículos frequentes.');
    periodOk(q.from, q.to);
    const co = reportCompany(q.companyId);
    const { from } = clampToRetention(q.from, q.to, retentionOf(co.id), demoNow());
    const ids = new Set(filterCams(co.id, q).map(c => c.id));
    return frequentReport(readsIn(co.id, from, q.to, ids), situationFor(co.id), { onlyUnregistered: q.onlyUnregistered, minDays: q.minDays, nightOnly: q.nightOnly });
  };
  const reportConvoy = (q: ConvoyQuery, audit = true): ConvoyResult => {
    need('reports.investigate', 'Você não tem permissão para esta pesquisa.');
    const problem = searchReasonProblem(q.reason);
    if (problem) throw new ApiError(problem, 400);
    const plate = normalizePlate(q.plate);
    if (!plateFormat(plate)) throw new ApiError('Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).', 400);
    if (!convoyWindows.includes(q.windowSec)) throw new ApiError('Diferença de tempo inválida.', 400);
    if (!Number.isInteger(q.minTimes) || q.minTimes < 2 || q.minTimes > 10) throw new ApiError('Vezes juntos: de 2 a 10.', 400);
    periodOk(q.from, q.to);
    const co = reportCompany(q.companyId);
    const clamp = clampToRetention(q.from, q.to, retentionOf(co.id), demoNow());
    const ids = new Set(filterCams(co.id, q).map(c => c.id));
    const reads = readsIn(co.id, clamp.from, q.to, ids);
    const sit = situationFor(co.id);
    const own = reads.filter(r => r.plate === plate);
    const searchId = newId('srch');
    if (audit) record({ action: 'report.search', text: `Pesquisou "Andaram juntos" com a placa ${plate} (${periodText(clamp.from, q.to)})`, target: { id: searchId, name: `Andaram juntos · ${plate}`, kind: 'report' }, companyId: co.id, reason: searchReasonText(q.reason) });
    return {
      searchId, plate, from: clamp.from, to: q.to, clamped: clamp.clamped, reason: q.reason,
      target: { vehicle: own[own.length - 1]?.vehicle ?? null, situationLabel: sit(plate).label, passages: own.length },
      rows: convoyReport(reads, plate, q.windowSec, q.minTimes, sit, !!q.hideResidents)
    };
  };
  const reportSamePoints = (q: SamePointsQuery, audit = true): SamePointsResult => {
    need('reports.investigate', 'Você não tem permissão para esta pesquisa.');
    const problem = searchReasonProblem(q.reason) ?? samePointsProblem(q.segments, q.minSegments);
    if (problem) throw new ApiError(problem, 400);
    const co = reportCompany(q.companyId);
    const minFrom = clampToRetention(q.segments[0].from, q.segments[0].to, retentionOf(co.id), demoNow()).from;
    const lists = q.segments.map(s => {
      const ids = new Set(filterCams(co.id, { cameraIds: s.cameraIds }).map(c => c.id));
      return s.from < minFrom ? [] : readsIn(co.id, s.from, s.to, ids);
    });
    const searchId = newId('srch');
    const desc = q.segments.map(s => `${s.cameraIds.map(id => cameraName(id)).join(' + ')} ${brFull(s.from).slice(0, 17)}–${clockBr(s.to)}`).join('; ');
    if (audit) record({ action: 'report.search', text: `Pesquisou "Passaram nos mesmos pontos" (${q.segments.length} trechos, pelo menos ${q.minSegments}): ${desc}`, target: { id: searchId, name: 'Passaram nos mesmos pontos', kind: 'report' }, companyId: co.id, reason: searchReasonText(q.reason) });
    return { searchId, segments: q.segments, minSegments: q.minSegments, rows: samePointsReport(lists, q.minSegments, situationFor(co.id)), reason: q.reason };
  };
  const reportHeatmap = (f: ReportFilter): HeatmapResult => {
    need('reports.view', 'Você não tem permissão para ver relatórios.');
    periodOk(f.from, f.to);
    const co = reportCompany(f.companyId);
    const cams = filterCams(co.id, f);
    const all = visiblePlateCams(co.id);
    const res = heatmapReport(readsIn(co.id, f.from, f.to, new Set(cams.map(c => c.id))), cams.map(c => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng })));
    return { companyId: co.id, ...res, eligible: heatmapReport([], all.map(c => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng }))).eligible };
  };
  const knownPlates = (companyId: string): KnownPlates => {
    const watch = new Map<string, string>();
    for (const e of state.collections.watchEntries) if (e.companyId === companyId && e.kind === 'plate' && e.plate && watchStatusNow(e, demoNow()) === 'active') watch.set(e.plate.text, watchCategories[e.category].label);
    const registry = new Map(registryOf(companyId).map(v => [v.plate, v.label]));
    const seen = new Map<string, number>();
    const nowIso = demoNow();
    for (const r of readsIn(companyId, new Date(Date.parse(nowIso) - 7 * 86_400_000).toISOString(), nowIso, new Set(companyPlateCams(companyId).map(c => c.id)))) if (isFullRead(r)) seen.set(r.plate, (seen.get(r.plate) ?? 0) + 1);
    return { watch, registry, seen };
  };
  /** Acha uma leitura pelo id (gerada, de exemplo ou simulada). */
  const findRead = (readId: string): PlateRead | null => {
    const saved = state.collections.plateReads.find(r => r.id === readId);
    if (saved) return saved;
    const fix = /^fix-(emp-\d+)-/.exec(readId);
    if (fix) return scriptedFixReads(trafficCtx(fix[1]).cameras).find(r => r.id === readId) ?? null;
    const m = /^syn-(emp-\d+)-(\d{4})(\d{2})(\d{2})-\d+$/.exec(readId);
    if (!m) return null;
    return trafficForDay(trafficCtx(m[1]), `${m[2]}-${m[3]}-${m[4]}`).find(r => r.id === readId) ?? null;
  };
  const visibleReports = <K extends 'registeredVehicles' | 'plateCorrections' | 'reportSchedules'>(name: K): Collections[K] => {
    const companies = new Set(reportCompanies().map(c => c.id));
    const u = me(), perms = myPermissions();
    if (name === 'registeredVehicles') return state.collections.registeredVehicles.filter(v => companies.has(v.companyId)) as Collections[K];
    if (name === 'plateCorrections') {
      const cams = myCameraIds();
      return (perms.includes('reads.fix') || perms.includes('plates.view') ? state.collections.plateCorrections.filter(c => cams.has(c.cameraId)) : []) as Collections[K];
    }
    const admin = isCompanyAdmin(watchActor());
    return state.collections.reportSchedules.filter(s => companies.has(s.companyId) && (admin || s.createdById === u.id || s.recipients.userIds.includes(u.id ?? ''))) as Collections[K];
  };
  const scheduleFor = (id: string) => {
    const s = (visibleReports('reportSchedules') as ReportSchedule[]).find(x => x.id === id);
    if (!s) throw new ApiError('Envio agendado não encontrado.', 404);
    if (s.createdById !== me().id && !isCompanyAdmin(watchActor())) throw new ApiError('Só quem criou ou o administrador altera este envio.', 403);
    return state.collections.reportSchedules.find(x => x.id === id)!;
  };
  /** Destinatários: usuários da empresa; e-mail de fora só aprovado (o administrador aprova ao incluir). */
  const checkRecipients = (companyId: string, r: ReportSchedule['recipients']) => {
    const co = state.collections.companies.find(c => c.id === companyId)!;
    const users = state.collections.users.filter(u => u.companyId === companyId);
    if (r.userIds.some(id => !users.some(u => u.id === id))) throw new ApiError('Só usuários da empresa podem receber pelo usuário.', 400);
    const approved = new Set((co.reportEmails ?? []).map(e => e.toLowerCase()));
    const outside = r.emails.map(e => e.trim().toLowerCase()).filter(e => !approved.has(e) && !users.some(u => u.email.toLowerCase() === e));
    if (outside.length) {
      if (!isCompanyAdmin(watchActor())) throw new ApiError(`E-mail de fora da empresa precisa ser aprovado pelo administrador: ${outside.join(', ')}.`, 403);
      co.reportEmails = [...(co.reportEmails ?? []), ...outside];
      record({ action: 'company.update', text: `Aprovou e-mail de fora para relatórios: ${outside.join(', ')}`, target: { id: co.id, name: co.name, kind: 'company' }, companyId: co.id });
    }
  };
  const reportPerm: Record<ReportSchedule['report'], string> = { movement: 'reports.view', heatmap: 'reports.view', availability: 'health.report', frequent: 'reports.frequent' };
