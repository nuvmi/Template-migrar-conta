import { seedCollections as s } from '/home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed';
for (const c of s.cameras) console.log(c.id, c.name, c.companyId, c.unitId, c.status, c.lat, c.lng, c.algorithms.filter(a=>a.enabled).map(a=>a.key).join(','));
for (const co of s.companies) console.log(co.id, co.name, co.planId, co.units.map(u=>u.id+':'+u.name).join(' | '), 'integrator', co.integratorId, 'res', co.resellerId);
for (const p of s.plans) console.log(p.id, p.name, p.analytics.join(','));
for (const u of s.users) console.log(u.id, u.name, u.role, u.tier, u.companyId, u.resellerId, u.publicSecurity);
for (const g of s.groups) console.log(g.id, g.name, g.companyId, (g as any).coordinatorIds ?? (g as any).coordinatorId, g.userIds?.length, g.cameraIds?.join(','));
console.log(s.events.filter(e=>e.type==='plate'||e.type==='face').map(e=>`${e.id} ${e.type} ${e.cameraId} ${e.plate??''} ${e.title}`).join('\n'));
