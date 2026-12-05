
  // ---------- Saúde das câmeras e servidores (Passo 5) ----------
  const HOUR_MS = 3_600_000;
  /** Leituras de agora: saudáveis, com as diferenças simuladas por cima. */
  const readingFor = (cam: Camera, nowIso: string): CameraReadings => {
    const now = Date.parse(nowIso);
    const o = state.readings[cam.id] ?? {};
    const hour = new Date(now - 3 * HOUR_MS).getUTCHours();
    const night = hour >= 19 || hour < 6;
    const ai = (cam.algorithms ?? []).filter(a => a.enabled).map(a => {
      const own = o.ai?.find(x => x.key === a.key);
      return own ?? { key: a.key, lastResultAt: new Date(now - 90_000).toISOString(), busy: !night, queueDelayMin: 0 };
    });
    return {
      lastSeenAt: o.lastSeenAt !== undefined ? o.lastSeenAt : new Date(now - 5_000).toISOString(), dropsLastHour: o.dropsLastHour ?? 0,
      lastFileAt: o.lastFileAt !== undefined ? o.lastFileAt : new Date(now - 20_000).toISOString(), shortGapsLastHour: o.shortGapsLastHour ?? 0,
      darkPct: o.darkPct ?? 3, darkSince: o.darkSince ?? null, night: o.night ?? night, sceneDiffPct: o.sceneDiffPct ?? 4, sceneSince: o.sceneSince ?? null,
      sharpnessPct: o.sharpnessPct ?? 100, brightnessPct: o.brightnessPct ?? 100, lowImageSince: o.lowImageSince ?? null,
      fpsRatio: o.fpsRatio ?? 1, lowFpsSince: o.lowFpsSince ?? null, clockSkewSec: o.clockSkewSec ?? 0, ai
    };
  };
  /** Servidor com o "último dado" de agora (os que não pararam mandam dado a cada poucos segundos). */
  const liveServer = (s: VideoServerInfo): VideoServerInfo =>
    state.silentServers.includes(s.id) ? s : { ...s, lastDataAt: new Date(Date.parse(demoNow()) - 15_000).toISOString() };
  const cameraName = (id: string) => state.collections.cameras.find(c => c.id === id)?.name ?? id;
  const companyName = (id: string | null | undefined) => state.collections.companies.find(c => c.id === id)?.name ?? '';
  /** Quem recebe avisos de saúde de uma câmera: pessoas da empresa que veem a câmera e têm "Saúde das câmeras" ligado. */
  const healthRecipients = (cameraIds: string[]): string[] => {
    const c = state.collections;
    const companyId = c.cameras.find(x => x.id === cameraIds[0])?.companyId;
    return c.users.filter(u => u.status !== 'disabled' && u.companyId === companyId).filter(u => {
      const prefs = c.alertPrefs.find(p => p.id === u.id) ?? defaultPrefs(u.id, u.role, policyFor(u.companyId));
      if (!Object.values(prefs.matrix.health ?? {}).some(Boolean)) return false;
      const seen = new Set(scopeCameras(u, c.cameras, c.groups, c.companies).map(x => x.id));
      return cameraIds.some(id => seen.has(id));
    }).map(u => u.id);
  };
  const notice = (n: Omit<HealthNotice, 'id' | 'recipients'> & { recipients?: string[] }) => {
    const full: HealthNotice = { ...n, id: newId('hn'), recipients: n.recipients ?? healthRecipients(n.cameraIds) };
    state.collections.healthNotices.unshift(full);
    return full;
  };
  /** Ocorrência de atenção aberta junto com "imagem tampada". */
  const coverEvent = (cam: Camera, d: Detection): string => {
    const nowIso = demoNow();
    const ev: VmsEvent = {
      id: newId('evt'), type: 'object', title: 'Câmera tampada', cameraId: cam.id, time: clockBr(d.since), date: dayBr(d.since), confidence: Math.round(Number(d.detail.match(/\d+/)?.[0] ?? 90)),
      severity: 'warning', status: 'new', area: cam.name,
      description: `${d.detail}, fora do horário noturno. Pode ser sabotagem: confira a câmera no local. Ocorrência aberta pela verificação de saúde às ${clockBr(nowIso)}.`
    };
    state.collections.events.unshift(ev);
    listeners.forEach(fn => fn({ type: 'event.created', event: clone(ev) }));
    return ev.id;
  };
  let lastCheck = 0;
  /**
   * Verificação automática: compara as leituras com os limites, abre e fecha problemas, junta quedas do mesmo
   * local, manda os avisos (críticos na hora, os outros no resumo) e fecha chamados quando a verificação passa.
   */
  const runChecks = (force = false) => {
    if (!force && Date.now() - lastCheck < 4_000) return;
    lastCheck = Date.now();
    const nowIso = demoNow(), c = state.collections;
    const opened: CameraProblem[] = [];
    const closed: CameraProblem[] = [];
    for (const cam of c.cameras) {
      if (cam.status === 'draft') continue;
      const company = c.companies.find(x => x.id === cam.companyId);
      const found = detectChecks(cam, readingFor(cam, nowIso), healthLimitsOf(company), nowIso);
      const open = c.cameraProblems.filter(p => p.cameraId === cam.id && !p.until);
      for (const p of open) {
        const d = found.find(x => sameProblem(p, cam.id, x));
        if (!d) { p.until = nowIso; closed.push(p); continue; }
        p.detail = d.detail;
        if (p.check === 'no_signal') p.severity = noSignalSeverity(p.since, nowIso);
      }
      for (const d of found) {
        if (open.some(p => sameProblem(p, cam.id, d))) continue;
        const p: CameraProblem = {
          id: newId('hp'), cameraId: cam.id, companyId: cam.companyId ?? null, unitId: cam.unitId ?? null, check: d.check, severity: d.severity, since: d.since, until: null,
          detail: d.detail, algorithm: d.algorithm, siteGroupId: null, ticketId: null, eventId: null
        };
        if (d.check === 'no_signal') {
          const g = siteGroupFor(cam.id, d.since, c.cameraProblems.concat(opened), c.cameras, () => newId('site'));
          if (g) { p.siteGroupId = g.groupId; for (const other of c.cameraProblems.concat(opened)) if (g.members.includes(other.id)) other.siteGroupId = g.groupId; }
        }
        if (d.check === 'covered') p.eventId = coverEvent(cam, d);
        c.cameraProblems.unshift(p);
        opened.push(p);
      }
      // Câmera sem sinal aparece como offline; quando volta, online.
      const down = c.cameraProblems.some(p => p.cameraId === cam.id && !p.until && p.check === 'no_signal');
      const status = down ? (cam.status === 'error' ? 'error' : 'offline') : 'online';
      if (status !== cam.status) { cam.status = status; listeners.forEach(fn => fn({ type: 'camera.status', cameraId: cam.id, status })); }
    }
    // Avisos das quedas novas (pausados em manutenção). Quedas do mesmo local saem como UM aviso.
    const live = opened.filter(p => !activeMaintenance(c.maintenances, p.cameraId, nowIso));
    const sites = new Map<string, CameraProblem[]>();
    for (const p of live) if (p.siteGroupId) sites.set(p.siteGroupId, [...(sites.get(p.siteGroupId) ?? []), p]);
    for (const [groupId, list] of sites) {
      const all = c.cameraProblems.filter(p => p.siteGroupId === groupId && !p.until);
      const prev = c.healthNotices.find(n => n.kind === 'site_down' && n.problemIds.some(id => all.some(p => p.id === id)));
      const text = `${all.length} câmeras ${companyName(all[0].companyId) ? `do ${companyName(all[0].companyId)} ` : ''}sem sinal, provável rede do local`;
      if (prev) { prev.text = text; prev.cameraIds = [...new Set(all.map(p => p.cameraId))]; prev.problemIds = all.map(p => p.id); prev.recipients = healthRecipients(prev.cameraIds); }
      else notice({ at: nowIso, companyId: all[0].companyId, kind: 'site_down', severity: 'critical', text, cameraIds: [...new Set(all.map(p => p.cameraId))], problemIds: all.map(p => p.id), delivery: 'now' });
    }
    for (const p of live) {
      if (p.siteGroupId && (sites.get(p.siteGroupId)?.length ?? 0) + c.cameraProblems.filter(x => x.siteGroupId === p.siteGroupId && !x.until && !opened.includes(x)).length >= 2) continue;
      const rule = p.check === 'no_signal' || p.check === 'not_recording';
      const critical = p.severity === 'critical' || (rule && !!c.perimeters.find(r => r.cameraId === p.cameraId && r.priority === 'critical' && r.active));
      notice({ at: nowIso, companyId: p.companyId, kind: 'down', severity: critical ? 'critical' : p.severity, text: `${checkCatalog[p.check].short}: ${cameraName(p.cameraId)}${companyName(p.companyId) ? ` (${companyName(p.companyId)})` : ''}`,
        cameraIds: [p.cameraId], problemIds: [p.id], delivery: critical ? 'now' : 'digest' });
    }
    // "Voltou depois de X": só para quem recebeu o aviso da queda.
    const backDone = new Set<string>();
    for (const p of closed) {
      if (backDone.has(p.id)) continue;
      const sent = c.healthNotices.find(n => (n.kind === 'down' || n.kind === 'site_down') && n.problemIds.includes(p.id));
      if (!sent) continue;
      const together = sent.kind === 'site_down' ? closed.filter(x => sent.problemIds.includes(x.id)) : [p];
      together.forEach(x => backDone.add(x.id));
      const span = durationText(Date.parse(nowIso) - Date.parse(p.since));
      const text = together.length > 1 ? `${together.length} câmeras ${companyName(p.companyId) ? `do ${companyName(p.companyId)} ` : ''}voltaram depois de ${span}` : `${cameraName(p.cameraId)} voltou depois de ${span}`;
      notice({ at: nowIso, companyId: p.companyId, kind: 'back', severity: 'info', text, cameraIds: together.map(x => x.cameraId), problemIds: together.map(x => x.id), recipients: sent.recipients, delivery: 'now' });
    }
    // Manutenção vencida com a câmera ainda com problema: o aviso volta.
    for (const m of c.maintenances) {
      if (m.endedAt || m.overdueNotified || Date.parse(m.until) > Date.parse(nowIso)) continue;
      const still = c.cameraProblems.filter(p => p.cameraId === m.cameraId && !p.until);
      if (!still.length) continue;
      m.overdueNotified = true;
      notice({ at: nowIso, companyId: m.companyId, kind: 'maintenance_over', severity: 'critical', text: `Manutenção vencida: ${cameraName(m.cameraId)} continua com ${checkCatalog[still[0].check].short.toLowerCase()}`,
        cameraIds: [m.cameraId], problemIds: still.map(p => p.id), delivery: 'now' });
    }
    // Chamado "aguardando verificação" fecha quando a verificação passa.
    for (const t of c.tickets) {
      if (t.status !== 'verifying') continue;
      if (resolveOutcome(t, c.cameraProblems) === 'resolved') {
        t.status = 'resolved'; t.resolvedAt = nowIso;
        t.notes.push({ at: nowIso, byName: 'Sistema NUVMI', text: 'Verificação passou: o chamado foi fechado.', status: 'resolved' });
      }
    }
    if (opened.length || closed.length) notify('cameraProblems', 'healthNotices', 'tickets', 'cameras', 'events');
  };
  /** O que a pessoa vê da saúde: as câmeras do painel dela; o integrador, também os chamados que recebeu. */
  const healthCameraIds = () => {
    const u = me(), c = state.collections;
    return new Set(healthCameras({ id: u.id ?? OWNER_ID, tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null }, c.cameras, c.groups, c.companies).map(x => x.id));
  };
  const visibleHealth = <K extends 'cameraProblems' | 'maintenances' | 'tickets' | 'healthNotices' | 'videoServers'>(name: K): Collections[K] => {
    const u = me(), c = state.collections;
    if (name === 'videoServers') {
      if (u.tier === 'plataforma') return c.videoServers.map(liveServer) as Collections[K];
      if (u.tier === 'revenda' && u.resellerId && myPermissions().includes('server.view')) return c.videoServers.filter(s => s.ownerResellerId === u.resellerId).map(liveServer) as Collections[K];
      return [] as unknown as Collections[K];
    }
    if (!myPermissions().includes('health.view') && name !== 'tickets') return [] as unknown as Collections[K];
    const ids = healthCameraIds();
    if (name === 'tickets') return c.tickets.filter(t => t.cameraIds.some(id => ids.has(id)) || ticketIsMine(t, u)) as Collections[K];
    if (name === 'healthNotices') return c.healthNotices.filter(n => n.cameraIds.some(id => ids.has(id))) as Collections[K];
    return (c[name] as Array<{ cameraId: string }>).filter(x => ids.has(x.cameraId)) as Collections[K];
  };
  const canMaintain = (cam: Camera) => {
    const u = me();
    if (u.tier === 'plataforma') return true;
    if (u.tier === 'revenda') return !!u.resellerId && state.collections.companies.find(c => c.id === cam.companyId)?.integratorId === u.resellerId;
    return myPermissions().includes('health.maintenance') && healthCameraIds().has(cam.id);
  };
  /** Pedido de dias acima do plano (quem é da empresa não aprova sozinho). */
  const retentionGate = (cam: Camera, before: Camera | null) => {
    const u = me();
    if (u.tier === 'plataforma' || u.tier === 'revenda') { cam.retentionRequested = null; return; }
    const planDays = companyPlan(cam.companyId ?? null)?.retentionDays ?? null;
    if (planDays === null || cam.recordingConfig?.mode === 'off' || cam.retention <= planDays) {
      if (before && before.retention !== cam.retention) cam.retentionRequested = null;
      return;
    }
    const wanted = cam.retention;
    if (before && wanted === before.retention) return; // não mudou (já aprovado antes)
    cam.retention = before ? Math.min(before.retention, Math.max(planDays, before.retention)) : planDays;
    cam.recordingConfig = cam.recordingConfig;
    cam.retentionRequested = wanted;
    const { user } = actorNow(), now = demoNow();
    const pending = state.collections.accessRequests.find(r => r.kind === 'retention' && r.status === 'pending' && r.cameraIds[0] === cam.id);
    if (pending) { pending.retention = { days: wanted, planDays }; pending.createdAt = now; return; }
    const company = state.collections.companies.find(x => x.id === cam.companyId);
    const r: AccessRequest = {
      id: newId('req'), number: nextRequestNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.accessRequests), kind: 'retention',
      requester: { userId: user.id, name: user.name, organization: company?.name ?? '', verified: false, email: user.email ?? '', phone: user.phone ?? '' },
      companyId: cam.companyId ?? '', cameraIds: [cam.id], wants: [], period: null, permission: null, account: null, retention: { days: wanted, planDays },
      reason: `Guardar ${wanted} dias de gravação da câmera ${cam.name} (o plano inclui ${planDays}).`, attachments: [], desiredHours: null,
      status: 'pending', createdAt: now, expiresAt: expiryFrom(now, 72), seenAt: null, decision: null, revoked: null
    };
    state.collections.accessRequests.unshift(r);
    record({ action: 'retention.request', text: `Pediu ${wanted} dias de gravação para ${cam.name} (plano: ${planDays})`, target: { id: cam.id, name: cam.name, kind: 'camera' }, companyId: cam.companyId ?? null });
    notify('accessRequests');
  };
