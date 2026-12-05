    search: {
      async context(companyId) {
        const co = searchCompany(companyId);
        const u = me(), cams = searchCams(co.id);
        const unitIds = u.unitId && co.units.some(x => x.id === u.unitId) ? [u.unitId] : [];
        const plateDays = companyPlateCams(co.id).length ? retentionOf(co.id) : 0;
        return clone({
          companies: searchCompanies().map(c => ({ id: c.id, name: c.name })), companyId: co.id, companyType: co.type,
          cameras: cams.map(c => ({ id: c.id, name: c.name, unitId: c.unitId ?? null, unit: c.unit, scene: c.scene, sense: c.sense ?? null, plates: isPlateCam(c), lat: c.lat ?? null, lng: c.lng ?? null })),
          units: co.units.filter(x => cams.some(c => c.unitId === x.id)), unitIds,
          retentionDays: recordingDays(co.id), plateRetentionDays: plateDays,
          sensitive: co.search ? { on: co.search.sensitive, changedByName: co.search.changedByName, changedAt: co.search.changedAt } : null,
          personReasonGiven: personReason.has(myUid()), residentLabel: residentLabelOf(co.id)
        });
      },
      async describe(text, companyId) {
        need('search.description', 'Você não tem permissão para buscar nas gravações.');
        return clone(describeText(String(text ?? ''), searchCompany(companyId).id));
      },
      async description(input) { return clone(runDescription(input)); },
      async uploadPhoto(file, companyId) {
        need('search.description', 'Você não tem permissão para buscar nas gravações.');
        const co = searchCompany(companyId);
        if (!/\.(jpe?g|png|webp)$/i.test(file.name ?? '')) throw new ApiError('Envie uma foto JPG, PNG ou WebP.', 400);
        if (!(file.bytes > 0) || file.bytes > 10 * 1024 * 1024) throw new ApiError('A foto precisa ter até 10 MB.', 400);
        const nowIso = demoNow();
        const up: SearchUpload = { uploadId: newId('up'), name: file.name, expiresAt: new Date(Date.parse(nowIso) + UPLOAD_HOURS * 3600_000).toISOString() };
        uploads.set(up.uploadId, { name: up.name, userId: myUid(), companyId: co.id, expiresAt: up.expiresAt });
        record({ action: 'search.upload', text: `Enviou a foto "${file.name}" para buscar nas gravações (apagada em ${UPLOAD_HOURS} h)`, target: { id: up.uploadId, name: file.name, kind: 'search' }, companyId: co.id });
        save(); notify('audit');
        return clone(up);
      },
      async trail(_searchId, hitId) {
        need('search.description', 'Você não tem permissão para buscar nas gravações.');
        const s = visibleSighting(hitId);
        if (s.plate && isFullPlate(s.plate) && myPermissions().includes('plates.view')) return { kind: 'plate', plate: s.plate } as SearchTrail;
        const around = TRAIL_MINUTES * 60_000;
        const from = new Date(Date.parse(s.at) - around).toISOString(), to = new Date(Date.parse(s.at) + around).toISOString();
        const cams = searchCams(s.companyId).filter(c => c.id !== s.cameraId);
        const sit = situationFor(s.companyId), ratings = myRatings();
        const hits = sightingsIn(s.companyId, from, to, cams)
          .map(x => ({ x, m: similarTo(s, x, { keepColor: true, sameType: true }) }))
          .filter((y): y is { x: Sighting; m: NonNullable<ReturnType<typeof similarTo>> } => !!y.m && y.m.likeness !== 'low')
          .sort((a, b) => Date.parse(a.x.at) - Date.parse(b.x.at))
          .slice(0, 30)
          .flatMap(({ x, m }) => toHits(x, m, sit, true, ratings));
        return clone({ kind: 'nearby', hits, minutes: TRAIL_MINUTES } as SearchTrail);
      },
      async rate(searchId, hitId, useful, reason) {
        need('search.description', 'Você não tem permissão para avaliar a busca.');
        if (!useful && !reason) throw new ApiError('Diga o que está errado: outra cor, outro tipo ou não tem nada.', 400);
        const s = visibleSighting(hitId);
        const uid = myUid();
        const query = state.collections.searches.find(x => x.id === searchId)?.label ?? '';
        const hitText = [targetLabels[s.target], s.type ? typeInfo[s.type]?.label ?? s.type : null, s.color].filter(Boolean).join(' · ');
        state.collections.searchFeedback = state.collections.searchFeedback.filter(f => !(f.byId === uid && f.hitId === hitId));
        const fb: SearchFeedback = { id: newId('fb'), searchId, hitId, companyId: s.companyId, useful, reason: useful ? null : reason ?? null, query, hitText, byId: uid, at: demoNow() };
        state.collections.searchFeedback.unshift(fb);
        save(); notify('searchFeedback');
        return clone(fb);
      },
      async history() { return clone(visibleSearchCollection('searches').slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at))); },
      async save(input) {
        need(input.kind === 'plates' ? 'plates.view' : 'search.description', 'Você não tem permissão para salvar esta busca.');
        const name = input.name.trim();
        if (name.length < 2) throw new ApiError('Dê um nome para a busca salva.', 400);
        const co = input.kind === 'plates' ? reportCompany(input.companyId) : searchCompany(input.companyId);
        const uid = myUid(), nowIso = demoNow();
        const rec: SearchRecord = { id: newId('bs'), userId: uid, companyId: co.id, kind: input.kind, label: input.label.trim() || name, params: input.params, at: nowIso, saved: true, name, watchEntryId: null };
        let number = '';
        if (input.notify) {
          const n = input.notify;
          if (!n.types.length && !n.colors.length) throw new ApiError('"Avisar quando aparecer" vale para veículos: escolha o tipo ou a cor.', 400);
          if (n.types.some(t => !vehicleTypeKeys.includes(t))) throw new ApiError('"Avisar quando aparecer" vale só para veículos.', 400);
          const types = [...new Set(n.types.map(vehicleTypeName).filter((t): t is string => !!t))];
          const colors = [...new Set(n.colors.map(vehicleColorName))];
          const models = n.types.length === 1 && n.types[0] === 'suv' ? SUV_MODELS : [];
          const draft: WatchInput = {
            kind: 'features', category: n.category, categoryNote: '', priority: watchCategories[n.category]?.priority ?? 'warning', reason: n.reason, basis: `Busca salva: ${rec.label}`, attachments: [], plate: null,
            features: { fragment: '', models, colors, types }, behavior: null, where: { unitIds: [], cameraIds: [], windows: [] },
            notify: { groupIds: [], userIds: [uid], central: false, clip: true }, share: 'company', validUntil: n.validUntil
          } as WatchInput;
          const entry = await api.watch.create({ ...draft, companyId: co.id } as WatchInput);
          rec.watchEntryId = entry.id; number = entry.number;
        }
        state.collections.searches.unshift(rec);
        record({ action: 'search.save', text: `Salvou a busca "${name}"${number ? ` e criou o alerta ${number} (avisar quando aparecer)` : ''}`, target: { id: rec.id, name, kind: 'search' }, companyId: co.id });
        save(); notify('searches', 'audit');
        return clone(rec);
      },
      async removeSaved(id) {
        const rec = state.collections.searches.find(x => x.id === id && x.userId === myUid());
        if (!rec) throw new ApiError('Busca não encontrada.', 404);
        state.collections.searches = state.collections.searches.filter(x => x.id !== id);
        save(); notify('searches');
      },
      async plates(query) {
        const r = plateMatches(query);
        const cursor = Math.max(0, query.cursor ?? 0);
        const searchId = cursor > 0 && query.searchId ? query.searchId : newId('bs');
        if (cursor === 0 || !query.searchId) {
          const label = r.terms.join(', ') || 'Só características do veículo';
          record({ action: 'search.plates', text: `Buscou placas: ${label}${query.exclude.plates.length || query.exclude.groups.length ? ' (com itens deixados de fora)' : ''} · ${r.rows.length} passagens`, target: { id: searchId, name: label, kind: 'search' }, companyId: r.co.id, rows: r.rows.length });
          const { cursor: _c, searchId: _s, ...params } = query;
          rememberSearch({ id: searchId, userId: myUid(), companyId: r.co.id, kind: 'plates', label, params: JSON.stringify(params), at: demoNow(), saved: false, name: '', watchEntryId: null });
          save(); notify('audit', 'searches');
        }
        return clone({
          searchId, from: r.from, to: query.to, clamped: r.clamped, retentionDays: r.retentionDays, total: r.rows.length, plates: new Set(r.rows.map(x => x.plate)).size,
          rows: r.rows.slice(cursor, cursor + PLATE_PAGE), nextCursor: cursor + PLATE_PAGE < r.rows.length ? cursor + PLATE_PAGE : null, excluded: r.excluded, senseAvailable: r.senseAvailable
        } as PlateSearchResult);
      },
      async exportPlates(query, format) {
        const r = plateMatches(query);
        const u = me(), nowIso = demoNow();
        const footer = exportFooter(u.name, brFull(nowIso));
        const header = ['Placa', 'Por que apareceu', 'Câmera', 'Quando', 'Sentido', 'Veículo', 'Confiança', 'Situação'];
        const senseText = (s: 'in' | 'out' | null) => (s === 'in' ? 'Entrando' : s === 'out' ? 'Saindo' : '');
        const rows = r.rows.slice(0, 5000).map(x => [x.plate, [x.why, x.whyNote].filter(Boolean).join(' · '), x.cameraName, brFull(x.at), senseText(x.sense), `${x.vehicle.model} ${x.vehicle.color}`, `${x.confidence}%`, x.situationLabel]);
        const title = `Busca de placas: ${r.terms.join(', ') || 'características do veículo'}`;
        const file = exportFile(title, `${r.co.name} · ${periodText(r.from, query.to)}`, header, rows, footer, format, nowIso);
        record({ action: 'report.export', text: `Exportou a busca de placas "${r.terms.join(', ') || 'características'}" (${format === 'pdf' ? 'PDF' : 'planilha'}, ${rows.length} linhas)`, target: { id: 'plate_search', name: title, kind: 'search' }, companyId: r.co.id, rows: rows.length });
        save(); notify('audit');
        return { ...file, footer };
      },
      async faces(input) {
        need('search.faces', 'Busca de rosto: só o Administrador ou quem recebeu a permissão "Buscar pessoa por foto".');
        const o = input.origin;
        const problem = faceSearchProblem({ reason: input.reason ?? '', needsPhoto: o.kind === 'request', hasPhoto: o.kind === 'request' && !!o.upload?.name });
        if (problem) throw new ApiError(problem[1], 400);
        let companyId: string, origin: FaceSearch['origin'];
        if (o.kind === 'watch') {
          const e = (visibleWatch('watchEntries') as WatchEntry[]).find(x => x.id === o.entryId);
          if (!e || e.kind !== 'person') throw new ApiError('Busca de rosto só a partir de uma pessoa da lista de alerta.', 403);
          if (!e.person?.photos.length || e.person.photosDeletedAt) throw new ApiError('As fotos desta pessoa já foram apagadas.', 409);
          companyId = e.companyId; origin = { kind: 'watch', entryId: e.id, label: `${e.number} · ${e.person.reference}` };
        } else {
          const r = visibleRequests().find(x => x.id === o.requestId);
          if (!r || !faceRequestEligible(r)) throw new ApiError('Busca de rosto só a partir de um pedido de autoridade aprovado, com o documento anexado.', 403);
          if (!/\.(jpe?g|png|webp)$/i.test(o.upload.name) || !(o.upload.bytes > 0) || o.upload.bytes > 10 * 1024 * 1024) throw new ApiError('Envie uma foto JPG, PNG ou WebP de até 10 MB.', 400);
          companyId = r.companyId; origin = { kind: 'request', requestId: r.id, label: `Pedido ${r.number} · ${r.requester.organization}` };
        }
        const nowIso = demoNow(), u = me();
        const from = new Date(Date.parse(nowIso) - FACE_DAYS * 86_400_000).toISOString();
        const cams = searchCams(companyId);
        const results = faceMatches(o.kind === 'watch' ? o.entryId : o.requestId, cams.map(indexCam), from, nowIso).map(x => ({ ...x, cameraName: cameraName(x.cameraId) }));
        const fs: FaceSearch = {
          id: newId('fs'), companyId, origin, reason: input.reason.trim(), photoExpiresAt: o.kind === 'request' ? new Date(Date.parse(nowIso) + UPLOAD_HOURS * 3600_000).toISOString() : null, photoDeletedAt: null,
          from, to: nowIso, results, byId: myUid(), byName: u.name, at: nowIso
        };
        state.collections.faceSearches.unshift(fs);
        record({ action: 'search.face', text: `Buscou pessoa por foto (rosto): ${origin.label} · ${results.length} possíveis correspondências em ${FACE_DAYS} dias`, target: { id: fs.id, name: origin.label, kind: 'search' }, companyId, reason: fs.reason, rows: results.length });
        save(); notify('faceSearches', 'audit');
        return clone(fs);
      },
      async exportFaces(id) {
        need('search.faces', 'Busca de rosto: só o Administrador ou quem recebeu a permissão.');
        const fs = visibleFaceSearches().find(x => x.id === id);
        if (!fs) throw new ApiError('Busca não encontrada.', 404);
        const u = me(), nowIso = demoNow();
        const footer = exportFooter(u.name, brFull(nowIso), fs.reason);
        const rows = fs.results.map(x => [x.cameraName, brFull(x.at), faceSimilarityText(x.similarity)]);
        const file = exportFile(`Possíveis correspondências · ${fs.origin.label}`, `Busca feita por ${fs.byName} em ${brFull(fs.at)} · últimos ${FACE_DAYS} dias · sem nome, CPF ou endereço`, ['Câmera', 'Quando', 'Semelhança'], rows, footer, 'pdf', nowIso);
        record({ action: 'report.export', text: `Exportou o resultado da busca de rosto (${fs.origin.label}, ${rows.length} linhas)`, target: { id: fs.id, name: fs.origin.label, kind: 'search' }, companyId: fs.companyId, rows: rows.length, reason: fs.reason });
        save(); notify('audit');
        return { ...file, footer };
      },
      async setSensitive(companyId, on) {
        need('search.sensitive', 'Só o administrador da empresa liga termos sensíveis.');
        const co = state.collections.companies.find(c => c.id === companyId);
        const u = me();
        if (!co || (u.tier !== 'plataforma' && u.tier !== 'revenda' && u.companyId !== co.id)) throw new ApiError('Empresa não encontrada.', 404);
        const before = !!co.search?.sensitive;
        co.search = { sensitive: on, changedByName: u.name, changedAt: demoNow() };
        record({ action: 'search.sensitive', text: `${on ? 'Ligou' : 'Desligou'} os termos sensíveis (arma, faca, briga) na busca`, target: { id: co.id, name: co.name, kind: 'company' }, companyId: co.id,
          changes: [{ field: 'Termos sensíveis na busca', key: 'search.sensitive', before: before ? 'ligados' : 'desligados', after: on ? 'ligados' : 'desligados' }] });
        save(); notify('companies', 'audit');
        return clone(co);
      },
      async sceneCount(query) { return clone(runSceneCount(query)); },
      async sceneHeat(query) {
        periodOk(query.from, query.to);
        const cam = sceneCam(query.cameraId);
        const objs = heatAvailable(cam.scene, query.object) ? sceneObjects(cam, query.object, query.from, query.to) : [];
        const total = query.mode === 'dwell' ? objs.filter(s => s.states.includes('parado')).length * 4 + Math.round(objs.length * 0.3) : objs.length;
        return clone({ cameraId: cam.id, scene: ((cam.scene % 4) + 4) % 4, object: query.object, mode: query.mode, from: query.from, to: query.to, cols: HEAT_COLS, rows: HEAT_ROWS,
          cells: heatCells(cam.id, cam.scene, query.object, query.mode, total), total, generatedAt: demoNow() } as SceneHeatResult);
      }
    },
