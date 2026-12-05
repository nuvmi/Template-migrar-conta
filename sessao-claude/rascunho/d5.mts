import { seedCollections as s } from '/home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed.ts';
console.log(s.clips.map(c=>[c.id,c.protocol,c.companyId,c.cameraIds.join(','),c.name,c.createdBy,c.createdAt,c.status].join(' | ')).join('\n'));
console.log(s.timelapses.map(c=>[c.id,c.protocol,c.companyId,c.cameraId,c.name,c.createdBy,c.createdAt,c.status].join(' | ')).join('\n'));
const p=s.perimeters.find(x=>x.id==='per-02')!; console.log(p.sensitivity, JSON.stringify(p.windows), p.priority);
console.log(JSON.stringify(s.companies.map(c=>[c.id,c.security, !!c.housing])));
console.log(s.mosaics.map(m=>m.id+' '+m.name).join('\n'));
