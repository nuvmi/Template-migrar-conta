import { seedCollections as s } from '/home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/seed.ts';
for (const k of ['videoServers','plateClones','clips','timelapses','accessRequests','perimeters'] as const) console.log(k, (s[k] as any[]).map(x=>x.id+(x.status?':'+x.status:'')+(x.shape?':'+x.shape.kind+':'+x.cameraId:'')).join(' '));
