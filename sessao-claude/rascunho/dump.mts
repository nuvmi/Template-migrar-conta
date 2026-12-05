import { seedCollections as s } from '../../../../../home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed.ts';
console.log(s.cameras.map(c=>[c.id,c.name,c.companyId,c.status,c.scene,c.actions.map(a=>a.id+':'+a.name).join('|')].join(' ')).join('\n'));
console.log(s.companies.map(c=>[c.id,c.name,JSON.stringify(c.monitoring),JSON.stringify(c.businessHours)].join(' ')).join('\n'));
console.log(s.groups.map(g=>[g.id,g.companyId,g.name,g.userIds.join(',')].join(' ')).join('\n'));
console.log(s.users.map(u=>[u.id,u.name,u.companyId,u.role].join(' ')).join('\n'));
console.log(s.perimeters.map(p=>[p.id,p.name,p.cameraId,p.kind,p.trigger,p.shape?.kind,JSON.stringify(p.windows)].join(' ')).join('\n'));
console.log(s.centrals.map(c=>c.id+' '+c.name).join('\n'));
