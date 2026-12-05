import { seedCollections } from '/home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed.ts';
for (const c of seedCollections.cameras) console.log(c.id, c.companyId, c.unitId, '|', c.name, '| scene', c.scene, '| sense', c.sense, '| status', c.status, '| algs', (c.algorithms||[]).filter(a=>a.enabled).map(a=>a.key).join(','), '| point', c.pointId);
console.log(seedCollections.companies.map(c=>c.id+' '+c.name+' '+c.type).join('\n'));
