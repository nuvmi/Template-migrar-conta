// Abas de /ocr-lpr: "Leituras" (lista de leituras) e "Busca de placas" (/ocr-lpr/busca). Só aparecem para quem pode buscar placas.
import { Tabs } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';

export function PlateTabs({ current }: { current: 'reads' | 'search' }) {
  const { can } = useMyPermissions();
  if (!can('plates.view')) return null;
  return <div className="bp-tabs"><Tabs items={[
    { label: 'Leituras', to: '/ocr-lpr', active: current === 'reads' },
    { label: 'Busca de placas', to: '/ocr-lpr/busca', active: current === 'search' }
  ]} /></div>;
}
