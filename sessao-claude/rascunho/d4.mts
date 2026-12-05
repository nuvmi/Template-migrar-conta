import { seedCollections as s } from '/home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed.ts';
console.log(s.users.map(u => [u.id,u.name,u.email,u.tier,u.role,u.companyId,u.resellerId,u.unitId,u.access.logs, u.access.lockAfter, JSON.stringify(u.access.schedule)].join(' | ')).join('\n'));
console.log(s.companies.map(c => [c.id,c.name,c.type,c.resellerId,c.integratorId,c.planId,c.units.map(u=>u.id+':'+u.name).join(',')].join(' | ')).join('\n'));
console.log(s.groups.map(g => [g.id,g.name,g.companyId,g.coordinatorId,g.userIds.join(','),g.cameraIds.join(',')].join(' | ')).join('\n'));
console.log(s.cameras.map(c => [c.id,c.name,c.companyId,c.unitId,c.status].join(' | ')).join('\n'));
console.log(s.sessions.map(x=>JSON.stringify(x)).join('\n'));
console.log(s.resellers.map(r=>[r.id,r.name,r.kind].join(' | ')).join('\n'));
console.log(s.perimeters.map(r=>[r.id,r.name,r.companyId,r.cameraId].join(' | ')).join('\n'));
console.log(s.plans.map(r=>[r.id,r.name,r.retentionDays].join(' | ')).join('\n'));
