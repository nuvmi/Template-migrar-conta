import { seedCollections as s } from '../../../../../home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed';
console.log(s.plans.map(p=>[p.id,p.name,p.resellerId,p.retentionDays,p.maxCameras,p.analytics.join('/')].join(' ')).join('\n'));
console.log(s.companies.map(c=>[c.id,c.name,c.type,c.planId,c.resellerId,c.integratorId,c.units.map(u=>u.id+':'+u.name).join('|')].join(' ')).join('\n'));
console.log(s.resellers.map(c=>[c.id,c.name,c.kind].join(' ')).join('\n'));
console.log(s.users.map(u=>[u.id,u.name,u.tier,u.role,u.companyId,u.resellerId].join(' ')).join('\n'));
console.log(s.cameras.map(c=>[c.id,c.name,c.companyId,c.unitId,c.status].join(' ')).join('\n'));
console.log(s.groups.map(g=>[g.id,g.name,g.companyId,g.cameraIds.join('/'),g.userIds.join('/')].join(' ')).join('\n'));
console.log(s.events.map(e=>[e.id,e.cameraId,e.date,e.time,e.severity,e.status,e.type].join(' ')).join('\n'));
