import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { appRoutes } from '../../home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/routes';
import { exampleRoute } from '../../home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/pages/inicio/MapaDeTelas';
it('lista', () => { writeFileSync(process.env.OUT!, appRoutes.map(r => exampleRoute(r.path)).join('\n')); });
