import { it } from 'vitest';
import { createMockApi } from '../../../../../../home/user/nuvmi-vision-site/NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/src/api/mock';
it('dbg', async () => {
  localStorage.clear();
  const api = createMockApi();
  const hit = await api.watch.simulateFace!('wl-05', 'cam-02', 0.87);
  await api.auth.impersonate('usr-02', 'Teste da galeria de pessoas');
  const s = await api.auth.session();
  console.log(s.user.id, s.user.permissions);
  console.log((await api.list('cameras')).map(c => c.id));
  console.log((await api.list('watchHits')).map(h => h.id + ' ' + h.cameraId), hit.id);
});
