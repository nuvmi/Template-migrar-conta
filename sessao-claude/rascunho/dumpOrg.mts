import { seedCollections as s } from '/home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed.ts';
for (const p of s.points) console.log(p.id, p.companyId, p.unitId, p.name, '|', s.cameras.filter(c=>c.pointId===p.id).map(c=>`${c.id}${c.fineTune?'*':''}`).join(','), '| reg', p.regionId);
for (const r of s.regions) console.log(r.id, r.name, r.resellerId, r.companyIds.join(','), r.pointIds.join(','));
for (const c of s.cameras) console.log(c.id, c.name, c.companyId, c.unitId, c.status, c.pointId, c.sense, (c.tags||[]).join('/'));
