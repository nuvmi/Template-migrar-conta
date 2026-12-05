    health: {
      async setMaintenance(cameraId, draft) {
        const cam = camera(cameraId), nowIso = demoNow();
        if (!canMaintain(cam)) throw new ApiError('Você não pode pôr esta câmera em manutenção.', 403);
        const problem = maintenanceProblem(draft, nowIso);
        if (problem) throw new ApiError(problem[1], 400);
        const { user } = actorNow();
        for (const m of state.collections.maintenances) if (m.cameraId === cam.id && !m.endedAt && Date.parse(m.until) > Date.parse(nowIso)) m.endedAt = nowIso;
        const m: Maintenance = { id: newId('mt'), cameraId: cam.id, companyId: cam.companyId ?? null, reason: draft.reason, note: draft.note.trim(), start: nowIso, until: draft.until, byId: user.id, byName: user.name, endedAt: null, overdueNotified: false };
        state.collections.maintenances.unshift(m);
        record({ action: 'health.maintenance.start', text: `Pôs a câmera ${cam.name} em manutenção até ${brShort(draft.until)}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: `${maintenanceReasons[draft.reason]}${m.note ? ` · ${m.note}` : ''}` });
        save(); notify('maintenances', 'cameraProblems');
        return clone(m);
      },
      async endMaintenance(id) {
        const m = state.collections.maintenances.find(x => x.id === id);
        if (!m) throw new ApiError('Manutenção não encontrada.', 404);
        const cam = camera(m.cameraId);
        if (!canMaintain(cam)) throw new ApiError('Você não pode tirar esta câmera da manutenção.', 403);
        if (m.endedAt) return;
        m.endedAt = demoNow();
        record({ action: 'health.maintenance.end', text: `Tirou a câmera ${cam.name} da manutenção`, target: { id: cam.id, name: cam.name, kind: 'camera' } });
        runChecks(true); save(); notify('maintenances', 'cameraProblems');
      },
      async openTicket(draft) {
        const u = me(), nowIso = demoNow();
        const cams = draft.cameraIds.map(camera);
        if (!cams.length) throw new ApiError('Escolha a câmera.', 400);
        if (!(u.tier === 'plataforma' || (myPermissions().includes('health.tickets') && cams.every(c => healthCameraIds().has(c.id))) || cams.every(canMaintain))) throw new ApiError('Você não pode abrir chamado para esta câmera.', 403);
        const company = state.collections.companies.find(c => c.id === cams[0].companyId);
        let assignee: Ticket['assignee'] | null = null;
        if (draft.assignee.kind === 'partner') { const r = state.collections.resellers.find(x => x.id === draft.assignee.id); if (r) assignee = { kind: 'partner', id: r.id, name: r.name }; }
        else { const t = state.collections.users.find(x => x.id === draft.assignee.id); if (t) assignee = { kind: 'tech', id: t.id, name: t.name }; }
        if (!assignee) throw new ApiError('Escolha para quem vai o chamado.', 400);
        const problems = state.collections.cameraProblems.filter(p => draft.problemIds.includes(p.id));
        const first = problems.reduce<CameraProblem | null>((a, p) => (!a || Date.parse(p.since) < Date.parse(a.since) ? p : a), null);
        const { user } = actorNow();
        const title = cams.length > 1 ? `${first?.check === 'no_signal' ? 'Rede do local caiu' : checkCatalog[first?.check ?? 'no_signal'].short} · ${company?.name ?? ''}`
          : `${first ? checkCatalog[first.check].short : 'Manutenção'} · ${cams[0].name}`;
        const t: Ticket = {
          id: newId('tk'), number: nextTicketNumber(state.collections.tickets), companyId: cams[0].companyId ?? null, cameraIds: cams.map(c => c.id), problemIds: problems.map(p => p.id), title, assignee,
          status: 'open', lastGoodAt: first ? new Date(Date.parse(first.since) - 60_000).toISOString() : null, openedAt: nowIso, openedById: user.id, openedByName: user.name, resolvedAt: null,
          notes: [{ at: nowIso, byName: user.name, text: draft.note.trim() || `${first ? `${checkCatalog[first.check].label} desde ${brShort(first.since)}. ${first.detail}.` : 'Chamado aberto.'}`, status: 'open' }]
        };
        for (const p of problems) p.ticketId = t.id;
        state.collections.tickets.unshift(t);
        record({ action: 'health.ticket.open', text: `Abriu o chamado #${t.number} para ${assignee.name}`, target: { id: t.id, name: `#${t.number}`, kind: 'ticket' }, companyId: t.companyId, reason: title });
        save(); notify('tickets', 'cameraProblems');
        return clone(t);
      },
      async updateTicket(id, patch) {
        const t = state.collections.tickets.find(x => x.id === id);
        if (!t) throw new ApiError('Chamado não encontrado.', 404);
        const u = me(), nowIso = demoNow();
        const allowed = u.tier === 'plataforma' || ticketIsMine(t, u) || (myPermissions().includes('health.tickets') && t.cameraIds.some(cid => healthCameraIds().has(cid)));
        if (!allowed) throw new ApiError('Você não pode atualizar este chamado.', 403);
        if (t.status === 'resolved') throw new ApiError('Este chamado já foi resolvido.', 409);
        const { user } = actorNow();
        let status = patch.status ?? null;
        let text = (patch.note ?? '').trim();
        if (status === 'resolved') {
          status = resolveOutcome(t, state.collections.cameraProblems);
          if (status === 'verifying') text = `${text ? text + ' ' : ''}A verificação ainda não passou: o chamado fecha sozinho quando a câmera voltar ao normal.`;
        }
        if (!status && !text) throw new ApiError('Escreva uma observação ou mude a situação.', 400);
        if (status) { t.status = status; if (status === 'resolved') t.resolvedAt = nowIso; }
        t.notes.push({ at: nowIso, byName: user.name, text: text || ticketStatusLabels[t.status], status });
        record({ action: 'health.ticket.update', text: `Atualizou o chamado #${t.number}: ${ticketStatusLabels[t.status].toLowerCase()}`, target: { id: t.id, name: `#${t.number}`, kind: 'ticket' }, companyId: t.companyId, reason: text });
        save(); notify('tickets');
        return clone(t);
      },
      async setCheck(cameraId, check, enabled, reason) {
        const cam = camera(cameraId), u = me();
        if (!(u.tier === 'plataforma' || (myPermissions().includes('health.checks') && u.role === 'admin' && healthCameraIds().has(cam.id)))) throw new ApiError('Só o administrador pode desligar verificações.', 403);
        const { user } = actorNow();
        const label = checkCatalog[check].label;
        if (!enabled) {
          if (reason.trim().length < 5) throw new ApiError('Explique por que desligar (fica no registro de atividades).', 400);
          cam.checksOff = [...(cam.checksOff ?? []).filter(x => x.check !== check), { check, reason: reason.trim(), byId: user.id, byName: user.name, at: demoNow() }];
          record({ action: 'health.check.off', text: `Desligou a verificação "${label}" da câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: reason.trim() });
        } else {
          cam.checksOff = (cam.checksOff ?? []).filter(x => x.check !== check);
          record({ action: 'health.check.on', text: `Religou a verificação "${label}" da câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: reason.trim() });
        }
        runChecks(true); save(); notify('cameras', 'cameraProblems');
      },
      async useAsReference(cameraId) {
        const cam = camera(cameraId);
        if (!(myPermissions().includes('cameras.manage') || canMaintain(cam))) throw new ApiError('Você não pode trocar a foto de referência.', 403);
        cam.referenceAt = demoNow();
        const o = state.readings[cam.id] ?? (state.readings[cam.id] = {});
        o.sceneDiffPct = 0; o.sceneSince = null;
        record({ action: 'health.reference', text: `Usou a cena atual como referência da câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' } });
        runChecks(true); save(); notify('cameras', 'cameraProblems');
      },
      async restartCamera(cameraId) {
        const cam = camera(cameraId);
        if (!(myPermissions().includes('cameras.manage') || canMaintain(cam))) throw new ApiError('Você não pode reiniciar esta câmera.', 403);
        if (cam.connection.type !== 'onvif') throw new ApiError('Esta câmera não aceita reinício remoto. Use "Reiniciar stream" ou peça ao técnico.', 400);
        record({ action: 'health.camera.restart', text: `Reiniciou a câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' } });
        const o = state.readings[cam.id];
        if (o && o.fixable !== false) { delete o.lastSeenAt; delete o.dropsLastHour; delete o.clockSkewSec; delete o.fpsRatio; delete o.lowFpsSince; runChecks(true); }
        save();
      },
      async report(month, unitKeys) {
        need('health.report', 'Você não tem permissão para gerar o relatório de disponibilidade.');
        if (!/^\d{4}-\d\d$/.test(month)) throw new ApiError('Escolha o mês.', 400);
        if (!unitKeys.length) throw new ApiError('Escolha pelo menos uma unidade.', 400);
        runChecks();
        const ids = healthCameraIds();
        const keys = new Set(unitKeys);
        const cams = state.collections.cameras.filter(c => ids.has(c.id) && keys.has(`${c.companyId ?? ''}|${c.unitId ?? ''}`));
        const nowIso = demoNow();
        const data = availabilityReport(month, cams, state.collections.companies, state.collections.cameraProblems, state.collections.maintenances, nowIso);
        const { user } = actorNow();
        const [y, m] = month.split('-');
        record({ action: 'health.report', text: `Gerou o relatório de disponibilidade de ${m}/${y} (${data.units.length} ${data.units.length === 1 ? 'unidade' : 'unidades'})`, rows: cams.length,
          companyId: cams[0]?.companyId ?? null, reason: data.units.map(u => `${u.companyName} · ${u.unit}`).join('; ') });
        save();
        return clone({ month, from: data.from, to: data.to, generatedAt: nowIso, generatedBy: user.name, units: data.units });
      },
      async serverCameras(serverId) {
        const server = (visibleHealth('videoServers') as VideoServerInfo[]).find(s => s.id === serverId);
        if (!server) throw new ApiError('Servidor não encontrado.', 404);
        runChecks();
        const nowIso = demoNow();
        return state.collections.cameras.filter(c => c.videoServer?.id === serverId && c.status !== 'draft').map(c => {
          const open = state.collections.cameraProblems.filter(p => p.cameraId === c.id && !p.until).sort((a, b) => ({ critical: 0, warning: 1, info: 2 })[a.severity] - ({ critical: 0, warning: 1, info: 2 })[b.severity]);
          const days = recordedDays(c, state.collections.cameraProblems, c.id, nowIso);
          const recording = c.recordingConfig?.mode !== 'off' && !open.some(p => p.check === 'no_signal' || p.check === 'not_recording');
          return {
            cameraId: c.id, name: c.name, companyName: companyName(c.companyId), status: c.status, problem: open[0] ? checkCatalog[open[0].check].short : '',
            retention: c.retention, recordedDays: days, oldestAt: days ? new Date(Date.parse(nowIso) - days * 86_400_000).toISOString() : null,
            gbDay: recording ? Math.round((server.medianGbDay * (0.8 + (hash(c.id) % 40) / 100)) * 10) / 10 : 0
          };
        });
      },
      async moveCamera(cameraId, serverId) {
        if (me().tier !== 'plataforma') throw new ApiError('Só a equipe NUVMI muda câmeras de servidor.', 403);
        const cam = camera(cameraId);
        const target = state.collections.videoServers.find(s => s.id === serverId);
        if (!target) throw new ApiError('Servidor não encontrado.', 404);
        if (cam.videoServer?.id === serverId) return;
        if (isStale(liveServer(target), demoNow())) throw new ApiError(`${target.name} está sem dados. Escolha outro servidor.`, 409);
        if (serverCameraCount(target, state.collections.cameras) >= target.cameraLimit) throw new ApiError(`${target.name} está no limite de câmeras.`, 409);
        const from = cam.videoServer?.name ?? 'nenhum';
        cam.videoServer = serverRef(target);
        record({ action: 'server.move', text: `Moveu a câmera ${cam.name} de ${from} para ${target.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: 'A gravação antiga continua disponível no servidor anterior até vencer.' });
        save(); notify('cameras', 'videoServers');
      },
      async simulate(kind, targetId) {
        const nowIso = demoNow(), now = Date.parse(nowIso);
        const ago = (min: number) => new Date(now - min * 60_000).toISOString();
        if (kind === 'server_silent' || kind === 'server_back') {
          const srv = state.collections.videoServers.find(s => s.id === targetId);
          if (!srv) throw new ApiError('Servidor não encontrado.', 404);
          if (kind === 'server_silent') { srv.lastDataAt = ago(3); if (!state.silentServers.includes(srv.id)) state.silentServers.push(srv.id); }
          else state.silentServers = state.silentServers.filter(id => id !== srv.id);
          save(); notify('videoServers');
          return;
        }
        const cam = camera(targetId);
        const o = state.readings[cam.id] ?? (state.readings[cam.id] = {});
        switch (kind) {
          case 'cover': o.darkPct = 95; o.darkSince = nowIso; o.night = false; break;
          case 'rotate': o.sceneDiffPct = 40; o.sceneSince = nowIso; break;
          case 'stop_recording': o.lastFileAt = ago(3); break;
          case 'no_signal': o.lastSeenAt = ago(2); o.fixable = true; break;
          case 'site_down':
            for (const c of state.collections.cameras.filter(x => x.companyId === cam.companyId && x.status !== 'draft')) {
              const r = state.readings[c.id] ?? (state.readings[c.id] = {});
              r.lastSeenAt = ago(2); r.fixable = false;
            }
            break;
          case 'recover': {
            const same = o.fixable === false && state.collections.cameras.filter(x => x.companyId === cam.companyId).filter(x => state.readings[x.id]?.fixable === false);
            for (const c of same || [cam]) delete state.readings[c.id];
            break;
          }
        }
        runChecks(true); save();
      }
    },
