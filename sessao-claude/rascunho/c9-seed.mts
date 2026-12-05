import { seedCollections } from '/home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed.ts';
for (const c of (seedCollections as any).cameras) console.log(c.id, c.name, c.status, c.companyId, c.lat, c.lng, c.pointId, c.fineTune, c.address?.heading, c.unit);
for (const p of (seedCollections as any).points ?? []) console.log(p.id, p.name, p.companyId, p.lat, p.lng);
