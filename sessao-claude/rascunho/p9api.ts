    organization: {
      async savePoint(input, id) {
        need('org.edit', 'Você não tem permissão para editar pontos.');
        const prev = id ? pointById(id) : null;
        const co = orgCompanyOf(prev?.companyId ?? input.companyId);
        const others = state.collections.points.filter(p => p.companyId === co.id);
        const address = cleanAddress(input.address);
        const problem = pointProblem({ name: input.name, address, lat: input.lat, lng: input.lng }, others, prev?.id, input.unitId ?? undefined);
        if (problem) throw new ApiError(problem[1], 400);
        if (input.unitId && !co.units.some(u => u.id === input.unitId)) throw new ApiError('Unidade não encontrada nesta empresa.', 400);
        if (input.regionId && !visibleOrg('regions').some(r => r.id === input.regionId)) throw new ApiError('Região não encontrada.', 400);
        const nowIso = demoNow();
        const fields = { unitId: input.unitId ?? null, name: input.name.trim(), address, lat: input.lat, lng: input.lng, photoUrl: input.photoUrl ?? null, note: (input.note ?? '').trim(),
          regionId: input.regionId ?? null, tags: [...new Set((input.tags ?? []).map(normalizeTag).filter(Boolean))] };
        let p: CameraPoint;
        if (prev) {
          const before = { ...prev, address: { ...prev.address } };
          Object.assign(prev, fields);
          p = prev;
          const changes = diffRecords(before as unknown as Record<string, unknown>, p as unknown as Record<string, unknown>);
          record({ action: 'org.point.update', text: `Alterou o ponto ${p.name}`, target: { id: p.id, name: p.name, kind: 'point' }, companyId: p.companyId, changes });
        } else {
          p = { id: newId('pt'), companyId: co.id, ...fields, createdAt: nowIso, createdByName: myName() };
          state.collections.points.push(p);
          record({ action: 'org.point.create', text: `Criou o ponto ${p.name}${p.address.street ? ` (${addressLine(p.address)})` : ''}`, target: { id: p.id, name: p.name, kind: 'point' }, companyId: p.companyId });
        }
        for (const cam of state.collections.cameras) if (cam.pointId === p.id) syncFromPoint(cam);
        syncRegions();
        save(); notify('points', 'regions', 'cameras', 'audit');
        return clone(p);
      },
      async removePoint(id) {
        need('org.edit', 'Você não tem permissão para editar pontos.');
        const p = pointById(id);
        if (state.collections.cameras.some(c => c.pointId === id)) throw new ApiError('Este ponto ainda tem câmeras. Mova as câmeras antes de apagar.', 409);
        state.collections.points = state.collections.points.filter(x => x.id !== id);
        syncRegions();
        record({ action: 'org.point.delete', text: `Apagou o ponto ${p.name}`, target: { id: p.id, name: p.name, kind: 'point' }, companyId: p.companyId });
        save(); notify('points', 'regions', 'audit');
      },
      async moveCameras(cameraIds, pointId) {
        need('org.edit', 'Você não tem permissão para mover câmeras.');
        if (!cameraIds.length) throw new ApiError('Escolha pelo menos uma câmera.', 400);
        const target = pointId ? pointById(pointId) : null;
        const cams = cameraIds.map(editableCamera);
        if (target && cams.some(c => c.companyId !== target.companyId)) throw new ApiError('A câmera e o ponto precisam ser da mesma empresa.', 400);
        const moved: Camera[] = [];
        for (const cam of cams) {
          if ((cam.pointId ?? null) === (target?.id ?? null)) continue;
          const from = pointName(cam.pointId);
          cam.pointId = target?.id ?? null;
          cam.fineTune = false;
          if (target) syncFromPoint(cam); else cam.point = '';
          record({ action: 'org.camera.move', text: moveText(cam.name, from, target?.name ?? null), target: { id: cam.id, name: cam.name, kind: 'camera' }, companyId: cam.companyId ?? null,
            changes: [{ field: 'Ponto', before: from ?? 'sem ponto', after: target?.name ?? 'sem ponto' }] });
          moved.push(cam);
        }
        save(); notify('cameras', 'points', 'audit');
        return clone(moved);
      },
      async tagCameras(cameraIds, add, remove) {
        need('org.edit', 'Você não tem permissão para mudar etiquetas.');
        const plus = [...new Set(add.map(normalizeTag).filter(Boolean))], minus = new Set(remove.map(normalizeTag));
        if (!plus.length && !minus.size) throw new ApiError('Escolha a etiqueta.', 400);
        const cams = cameraIds.map(editableCamera);
        for (const cam of cams) cam.tags = [...new Set([...(cam.tags ?? []).filter(t => !minus.has(t)), ...plus])];
        const what = [plus.length ? `+ ${plus.join(', ')}` : '', minus.size ? `− ${[...minus].join(', ')}` : ''].filter(Boolean).join(' · ');
        record({ action: 'org.tags', text: `Etiquetas em ${cams.length} ${cams.length === 1 ? 'câmera' : 'câmeras'} (${what})`, target: cams.length === 1 ? { id: cams[0].id, name: cams[0].name, kind: 'camera' } : undefined,
          companyId: cams[0]?.companyId ?? null });
        save(); notify('cameras', 'audit');
        return clone(cams);
      },
      async placeCamera(cameraId, placement) {
        if (!myPermissions().includes('org.edit') && !myPermissions().includes('cameras.manage')) throw new ApiError('Você não tem permissão para mudar a posição da câmera.', 403);
        const cam = editableCamera(cameraId);
        const before = { fineTune: !!cam.fineTune, lat: cam.lat, lng: cam.lng, heading: cam.address?.heading ?? null, sense: cam.sense ?? null };
        if (placement.heading != null && !(placement.heading >= 0 && placement.heading < 360)) throw new ApiError('A direção vai de 0 a 359 graus.', 400);
        cam.fineTune = placement.fineTune && !!cam.pointId;
        if (placement.fineTune || !cam.pointId) {
          if (placement.lat == null || placement.lng == null || !Number.isFinite(placement.lat) || !Number.isFinite(placement.lng)) throw new ApiError('Informe a posição da câmera.', 400);
          cam.lat = placement.lat; cam.lng = placement.lng;
        }
        cam.address = { ...cam.address, heading: placement.heading == null ? null : normalizeHeading(placement.heading) };
        cam.sense = placement.sense ?? null;
        syncFromPoint(cam);
        const changes: AuditChange[] = [];
        if (before.fineTune !== !!cam.fineTune) changes.push({ field: 'Ajuste fino', before: before.fineTune ? 'sim' : 'não', after: cam.fineTune ? 'sim' : 'não' });
        if (before.lat !== cam.lat || before.lng !== cam.lng) changes.push({ field: 'Posição', before: `${before.lat.toFixed(5)}, ${before.lng.toFixed(5)}`, after: `${cam.lat.toFixed(5)}, ${cam.lng.toFixed(5)}` });
        if (before.heading !== (cam.address.heading ?? null)) changes.push({ field: 'Direção', before: before.heading == null ? '—' : `${before.heading}°`, after: cam.address.heading == null ? '—' : `${cam.address.heading}°` });
        if (before.sense !== cam.sense) changes.push({ field: 'Sentido', before: before.sense ? senseLabels[before.sense] : '—', after: cam.sense ? senseLabels[cam.sense] : '—' });
        if (changes.length) record({ action: 'org.camera.place', text: `Ajustou a posição de ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, companyId: cam.companyId ?? null, changes });
        save(); notify('cameras', 'audit');
        return clone(cam);
      },
      async saveRegion(input, id) {
        need('regions.edit', 'Só o parceiro cria e muda regiões.');
        const u = me();
        if (u.tier !== 'plataforma' && u.tier !== 'revenda') throw new ApiError('Só o parceiro cria e muda regiões.', 403);
        const name = input.name.trim();
        if (name.length < 2) throw new ApiError('Dê um nome à região (ex.: Goiânia · Sul).', 400);
        const companies = orgCompanyIds();
        if (input.companyIds.some(c => !companies.has(c))) throw new ApiError('Empresa fora da sua carteira.', 403);
        const pts = input.pointIds.map(pointById);
        const prev = id ? state.collections.regions.find(r => r.id === id) : null;
        if (id && !prev) throw new ApiError('Região não encontrada.', 404);
        const resellerId = prev?.resellerId ?? (u.tier === 'revenda' ? u.resellerId ?? null : state.collections.companies.find(c => c.id === (input.companyIds[0] ?? pts[0]?.companyId))?.resellerId ?? null);
        if (state.collections.regions.some(r => r.id !== id && r.resellerId === resellerId && foldText(r.name) === foldText(name))) throw new ApiError('Já existe uma região com este nome.', 409);
        const r: Region = prev ?? { id: newId('rg'), resellerId, name, companyIds: [], pointIds: [], createdAt: demoNow() };
        r.name = name;
        r.companyIds = [...new Set([...input.companyIds, ...pts.map(p => p.companyId)])];
        for (const p of state.collections.points) if (p.regionId === r.id && !input.pointIds.includes(p.id)) p.regionId = null;
        for (const p of pts) p.regionId = r.id;
        if (!prev) state.collections.regions.push(r);
        syncRegions();
        for (const cam of state.collections.cameras) if (cam.pointId && input.pointIds.includes(cam.pointId)) syncFromPoint(cam);
        record({ action: prev ? 'org.region.update' : 'org.region.create', text: `${prev ? 'Alterou' : 'Criou'} a região ${r.name} (${r.pointIds.length} ${r.pointIds.length === 1 ? 'ponto' : 'pontos'})`, target: { id: r.id, name: r.name, kind: 'region' }, companyId: null });
        save(); notify('regions', 'points', 'cameras', 'audit');
        return clone(r);
      },
      async removeRegion(id) {
        need('regions.edit', 'Só o parceiro cria e muda regiões.');
        const r = visibleOrg('regions').find(x => x.id === id);
        if (!r) throw new ApiError('Região não encontrada.', 404);
        for (const p of state.collections.points) if (p.regionId === id) p.regionId = null;
        state.collections.regions = state.collections.regions.filter(x => x.id !== id);
        record({ action: 'org.region.delete', text: `Apagou a região ${r.name}`, target: { id: r.id, name: r.name, kind: 'region' }, companyId: null });
        save(); notify('regions', 'points', 'audit');
      },
      async lookupCep(cep) {
        const digits = cepDigits(cep);
        if (digits.length !== 8) throw new ApiError('O CEP tem 8 números.', 400);
        const found = knownAddresses().find(a => cepDigits(a.address.cep) === digits);
        // Na demonstração só os CEPs fictícios de exemplo respondem; o servidor real consulta o ViaCEP.
        return found ? clone({ ...found, address: { ...found.address, number: '' } }) : null;
      },
      async reverseGeocode(lat, lng) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new ApiError('Posição inválida.', 400);
        let best: GeoAddress | null = null, dist = Infinity;
        for (const a of knownAddresses()) {
          if (a.lat == null || a.lng == null) continue;
          const d = metersBetween(lat, lng, a.lat, a.lng);
          if (d < dist) { dist = d; best = a; }
        }
        if (best && dist <= 400) return clone({ address: { ...best.address }, lat, lng, approximate: dist > 40 });
        const city = lat < -16.76 ? 'Aparecida de Goiânia' : 'Goiânia';
        return { address: { ...EMPTY_ADDRESS, city, uf: 'GO' }, lat, lng, approximate: true };
      }
    },
    integrations: {
      async createWebhook(input) {
        need('integrations.edit', 'Você não tem permissão para criar webhooks.');
        const co = orgCompanyOf(input.companyId);
        checkHook(input, null);
        const nowIso = demoNow(), u = me(), id = newId('wh');
        const secret = newHookSecret();
        hookSecrets.set(id, secret);
        const h: CompanyWebhook = {
          id, companyId: co.id, name: input.name.trim(), active: true, pausedByFailure: false, events: [...input.events],
          filters: { pointIds: [...(input.filters?.pointIds ?? [])], cameraIds: [...(input.filters?.cameraIds ?? [])], listIds: [...(input.filters?.listIds ?? [])], categories: [...(input.filters?.categories ?? [])] },
          method: input.method, url: input.url.trim(), headers: storeHeaders(id, input.headers, null), format: input.format, template: input.format === 'template' ? input.template : null,
          preset: input.preset ?? null, secretEnd: secret.slice(-4), imagesAsLinks: input.imagesAsLinks !== false, includeFaces: !!input.includeFaces, failures: 0,
          lastDeliveryAt: null, lastStatus: null, createdById: u.id ?? OWNER_ID, createdByName: u.name, createdAt: nowIso, updatedAt: nowIso
        };
        state.collections.companyWebhooks.unshift(h);
        record({ action: 'integration.webhook.create', text: `Criou o webhook "${h.name}" (${hookSummary(h.events)})${h.includeFaces ? ' com dados de rosto' : ''}`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('companyWebhooks', 'audit');
        return { webhook: clone(h), secret };
      },
      async updateWebhook(id, input) {
        need('integrations.edit', 'Você não tem permissão para mudar webhooks.');
        const h = hookById(id);
        const before = clone(h);
        const merged: WebhookInput = {
          name: input.name ?? h.name, events: input.events ?? h.events, filters: input.filters ?? h.filters, method: input.method ?? h.method, url: input.url ?? h.url,
          headers: input.headers ?? h.headers.map(x => ({ name: x.name, value: '', keep: true })), format: input.format ?? h.format, template: input.template !== undefined ? input.template : h.template,
          preset: input.preset !== undefined ? input.preset : h.preset, imagesAsLinks: input.imagesAsLinks ?? h.imagesAsLinks, includeFaces: input.includeFaces ?? h.includeFaces
        };
        checkHook(merged, h);
        Object.assign(h, { name: merged.name.trim(), events: [...merged.events], filters: clone(merged.filters), method: merged.method, url: merged.url.trim(),
          headers: storeHeaders(h.id, merged.headers, h), format: merged.format, template: merged.format === 'template' ? merged.template : null, preset: merged.preset,
          imagesAsLinks: merged.imagesAsLinks, includeFaces: merged.includeFaces, updatedAt: demoNow() });
        if (input.active === true) { h.active = true; h.pausedByFailure = false; h.failures = 0; }
        if (input.active === false) h.active = false;
        const changes = diffRecords({ ...before, headers: before.headers.map(x => x.name) } as unknown as Record<string, unknown>, { ...h, headers: h.headers.map(x => x.name) } as unknown as Record<string, unknown>)
          .filter(c => !['updatedAt', 'failures', 'lastDeliveryAt', 'lastStatus'].includes(c.field));
        const toggled = before.active !== h.active || before.pausedByFailure !== h.pausedByFailure;
        record({ action: 'integration.webhook.update', text: toggled ? `${h.active ? 'Ligou' : 'Desligou'} o webhook "${h.name}"` : `Alterou o webhook "${h.name}"`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId, changes });
        save(); notify('companyWebhooks', 'audit');
        return clone(h);
      },
      async removeWebhook(id) {
        need('integrations.edit', 'Você não tem permissão para apagar webhooks.');
        const h = hookById(id);
        state.collections.companyWebhooks = state.collections.companyWebhooks.filter(x => x.id !== id);
        state.collections.hookDeliveries = state.collections.hookDeliveries.filter(d => d.webhookId !== id);
        hookSecrets.delete(id);
        record({ action: 'integration.webhook.delete', text: `Apagou o webhook "${h.name}"`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('companyWebhooks', 'hookDeliveries', 'audit');
      },
      async newSecret(id) {
        need('integrations.edit', 'Você não tem permissão para mudar webhooks.');
        const h = hookById(id);
        const secret = newHookSecret();
        hookSecrets.set(id, secret);
        h.secretEnd = secret.slice(-4); h.updatedAt = demoNow();
        record({ action: 'integration.webhook.secret', text: `Gerou novo segredo para o webhook "${h.name}" (o anterior deixou de valer)`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('companyWebhooks', 'audit');
        return { webhook: clone(h), secret };
      },
      async sendSample({ webhookId, draft, event }) {
        need('integrations.edit', 'Você não tem permissão para testar webhooks.');
        const saved = webhookId ? hookById(webhookId) : null;
        let h: CompanyWebhook;
        if (saved) h = saved;
        else {
          if (!draft) throw new ApiError('Informe o webhook.', 400);
          const co = orgCompanyOf(draft.companyId);
          const url = hookUrlProblem(draft.url);
          if (url) throw new ApiError(url, 400);
          if (draft.format === 'template') { const t = templateProblem(draft.template); if (t) throw new ApiError(t, 400); }
          h = { id: '', companyId: co.id, name: draft.name, format: draft.format, template: draft.template, url: draft.url.trim(), includeFaces: !!draft.includeFaces, imagesAsLinks: draft.imagesAsLinks !== false } as CompanyWebhook;
        }
        const at = demoNow(), eventId = `evt_teste_${randomToken(10)}`;
        const data = sampleData(event, at, h.includeFaces && myPermissions().includes('integrations.faces'));
        if (!h.imagesAsLinks) delete data.imagem;
        const d = deliver(h, { event, eventId, body: hookBody(h, event, eventId, at, data), at, attempt: 1, kind: 'test' }, !!saved);
        if (!saved) d.signature = await signBody(newHookSecret(), d.body, at);
        record({ action: 'integration.webhook.test', text: `Enviou exemplo "${hookEventLabel(event)}" para ${saved ? `o webhook "${h.name}"` : 'um webhook ainda não salvo'} · resposta ${d.status ?? 'sem resposta'}`,
          target: saved ? { id: h.id, name: h.name, kind: 'webhook' } : undefined, companyId: h.companyId });
        save(); notify('hookDeliveries', 'audit');
        return clone(d);
      },
      async resend(deliveryId) {
        need('integrations.edit', 'Você não tem permissão para reenviar.');
        const old = state.collections.hookDeliveries.find(d => d.id === deliveryId);
        if (!old) throw new ApiError('Envio não encontrado.', 404);
        const h = hookById(old.webhookId);
        const d = deliver(h, { event: old.event, eventId: old.eventId, body: old.body, at: demoNow(), attempt: 1, kind: 'resend' });
        old.nextRetryAt = null;
        record({ action: 'integration.webhook.resend', text: `Reenviou "${hookEventLabel(old.event)}" pelo webhook "${h.name}" · resposta ${d.status ?? 'sem resposta'}`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('hookDeliveries', 'companyWebhooks', 'audit');
        return clone(d);
      },
      async createKey(input) {
        need('integrations.edit', 'Você não tem permissão para criar chaves.');
        const co = orgCompanyOf(input.companyId);
        const problem = apiKeyProblem(input);
        if (problem) throw new ApiError(problem[1], 400);
        if (input.days != null && ![30, 90, 365].includes(input.days)) throw new ApiError('Validade: 30, 90 ou 365 dias, ou sem validade.', 400);
        const token = newApiKey(), nowIso = demoNow();
        const key: ApiKey = { id: newId('ak'), companyId: co.id, name: input.name.trim(), prefix: token.slice(0, 13), end: token.slice(-4), scopes: [...new Set(input.scopes)],
          expiresAt: expiryIn(input.days), lastUse: null, revokedAt: null, createdAt: nowIso, createdByName: myName() };
        state.collections.apiKeys.unshift(key);
        record({ action: 'integration.key.create', text: `Criou a chave de API "${key.name}" (${key.scopes.map(s => apiScopes[s].label.toLowerCase()).join(', ')}; ${input.days ? `${input.days} dias` : 'sem validade'})`,
          target: { id: key.id, name: key.name, kind: 'apikey' }, companyId: key.companyId });
        save(); notify('apiKeys', 'audit');
        return { key: clone(key), token };
      },
      async revokeKey(id) {
        need('integrations.edit', 'Você não tem permissão para revogar chaves.');
        const k = keyById(id);
        if (k.revokedAt) throw new ApiError('Esta chave já foi revogada.', 409);
        k.revokedAt = demoNow();
        record({ action: 'integration.key.revoke', text: `Revogou a chave de API "${k.name}"`, target: { id: k.id, name: k.name, kind: 'apikey' }, companyId: k.companyId });
        save(); notify('apiKeys', 'audit');
        return clone(k);
      },
      async renewKey(id, days) {
        need('integrations.edit', 'Você não tem permissão para renovar chaves.');
        const k = keyById(id);
        if (days != null && ![30, 90, 365].includes(days)) throw new ApiError('Validade: 30, 90 ou 365 dias, ou sem validade.', 400);
        const token = newApiKey();
        Object.assign(k, { prefix: token.slice(0, 13), end: token.slice(-4), expiresAt: expiryIn(days), revokedAt: null, lastUse: null });
        record({ action: 'integration.key.renew', text: `Renovou a chave de API "${k.name}" (a anterior deixou de valer; ${days ? `${days} dias` : 'sem validade'})`, target: { id: k.id, name: k.name, kind: 'apikey' }, companyId: k.companyId });
        save(); notify('apiKeys', 'audit');
        return { key: clone(k), token };
      },
      async readNotice(id) {
        const n = visibleOrg('integrationNotices').find(x => x.id === id);
        if (!n) throw new ApiError('Aviso não encontrado.', 404);
        const real = state.collections.integrationNotices.find(x => x.id === id)!;
        if (!real.readBy.includes(me().id ?? '')) real.readBy.push(me().id ?? '');
        save(); notify('integrationNotices');
      },
      async simulateEvents(webhookId, count) {
        need('integrations.edit', 'Você não tem permissão para testar webhooks.');
        const h = hookById(webhookId);
        if (h.pausedByFailure || !h.active) throw new ApiError('O webhook está desligado.', 409);
        const out: HookDelivery[] = [];
        const event = h.events[0];
        for (let i = 0; i < Math.max(1, Math.min(count, 25)) && h.active; i++) {
          const at = demoNow(), eventId = `evt_${randomToken(16)}`;
          out.push(deliver(h, { event, eventId, body: hookBody(h, event, eventId, at, sampleData(event, at, h.includeFaces)), at, attempt: 1, kind: 'event' }));
        }
        save(); notify('companyWebhooks', 'hookDeliveries', 'integrationNotices');
        return clone(out);
      },
      async simulateKeyCall(keyId) {
        const k = keyById(keyId);
        const nowIso = demoNow();
        if (keyStatus(k, nowIso) !== 'active') throw new ApiError('Chave revogada ou vencida: a chamada foi recusada (401).', 401);
        k.lastUse = { at: nowIso, ip: '198.51.100.' + (20 + (hash(k.id) % 60)) };
        const integ: ActorLike = { id: `apikey:${k.id}`, name: `Integração: ${k.name}`, companyId: k.companyId, label: 'Chave de API' };
        record({ action: 'integration.call', text: `Consultou ${k.scopes.includes('cameras.read') ? 'a lista de câmeras' : k.scopes.includes('plates.read') ? 'leituras de placa' : k.scopes.includes('events.read') ? 'ocorrências' : 'a API'} (GET, 200)`,
          target: { id: k.id, name: k.name, kind: 'apikey' }, companyId: k.companyId, actor: integ, via: null, at: nowIso, origin: { ip: k.lastUse.ip, city: 'Goiânia', device: 'Integração (API)', app: 'web', sessionId: `key-${k.id}` } });
        save(); notify('apiKeys', 'audit');
        return clone(k);
      }
    },
