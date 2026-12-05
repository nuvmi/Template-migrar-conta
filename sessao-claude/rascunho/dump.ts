import { seedCollections as s } from '../../../../../home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed';
for (const c of s.cameras) console.log(c.id, c.name, '|', c.unit, c.unitId, c.companyId, c.status, c.recording, c.recordingConfig.mode, c.retention, c.videoServer?.id, c.point, c.region, c.algorithms.filter(a=>a.enabled).map(a=>a.key).join(','));
for (const c of s.companies) console.log(c.id, c.name, c.type, c.status, c.resellerId, c.integratorId, c.planId, c.units.map(u=>u.id+':'+u.name).join(','));
for (const r of s.resellers) console.log(r.id, r.name, r.kind);
for (const u of s.users) console.log(u.id, u.name, u.tier, u.role, u.companyId, u.resellerId, u.unitId);
for (const g of s.groups) console.log(g.id, g.name, g.companyId, g.coordinatorId, g.userIds.join(','), g.cameraIds.join(','));
for (const p of s.perimeters) console.log(p.id, p.name, p.cameraId, p.companyId, p.active, (p as any).priority, (p as any).severity);
console.log(s.events.length, 'events', s.events.slice(0,3).map(e=>e.date+' '+e.time));
