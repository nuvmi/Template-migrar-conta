// Ao vivo (/ao-vivo). Conversão de livePage em web/operacao.js e mobile/operacao.js.
import { Badge, Button, Card, EmptyState, Icon, PageHeader } from '../../components/ui';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { CameraChoice } from './Mapa';
import {
  CameraFilters, FeedPanel, NoAccess, SelectQuery, SimulationNote, ToggleButton, VideoGrid, isDemo, liveLayouts, useCameraMatches, validLayout,
  type LayoutOption
} from './shared';

function LayoutControls({ layout, options, onChange, mobile }: { layout: number; options: LayoutOption[]; onChange: (v: number) => void; mobile: boolean }) {
  const buttons = options.map(item => <ToggleButton key={item.value} label={String(item.value)} selected={item.value === layout} onClick={() => onChange(item.value)} />);
  return mobile
    ? <div className="op-layout-choice"><span className="op-layout-label">Câmeras no painel</span>
      <div className="segmented op-layout-settings" role="group" aria-label="Quantidade de câmeras no painel">{buttons}</div></div>
    : <div className="segmented op-layout-settings" aria-label="Layout de visualização">{buttons}</div>;
}

export function AoVivoPage() {
  const mobile = useIsMobile();
  const { cameras, matches, isHidden } = useCameraMatches();
  const setQuery = useSetQuery();
  const chosenId = useQueryParam('camera');
  const chosen = cameras.find(camera => camera.id === chosenId);
  const layout = validLayout(useQueryParam('layout'), liveLayouts, mobile ? 1 : 4);
  const detection = useQueryParam('detection') === '1';
  const ordered = chosen && matches.some(m => m.id === chosen.id) ? [chosen, ...matches.filter(camera => camera.id !== chosen.id)] : matches;
  const active = ordered[0];
  const select = (id: string) => setQuery({ camera: id });

  if (isHidden(chosenId)) return <div className="section-stack"><NoAccess to="/ao-vivo" label="Voltar ao vivo" /></div>;

  return (
    <div className="section-stack">
      <PageHeader title="Ao vivo" description="Organize as câmeras no painel de operação." actions={<Button to="/mosaicos" icon="layout" variant="secondary">Abrir mosaicos</Button>} />
      <div className="op-live-layout">
        <FeedPanel showLabel={mobile} toolbar={fullscreen => (
          <div className="op-live-toolbar">
            <div className="op-live-toolbar-title"><span><Icon name="video" size={18} /></span>
              <div><strong>Visualização de referência</strong><small>{Math.min(ordered.length, layout)} de {layout} posições ocupadas</small></div></div>
            <div className="op-view-tools">
              <LayoutControls layout={layout} options={liveLayouts} onChange={v => setQuery({ layout: v })} mobile={mobile} />
              <ToggleButton label="Detecções" icon="eye" selected={detection} onClick={() => setQuery({ detection: detection ? '0' : '1' })} />
              {fullscreen}
            </div>
          </div>
        )}>
          {mobile && (
            <div className="op-live-camera-picker">
              <SelectQuery queryKey="camera" label="Câmera em destaque"
                entries={matches.length ? matches.map(camera => ({ value: camera.id, label: camera.name + ' · ' + camera.unit })) : [{ value: '', label: 'Nenhuma câmera nos filtros' }]}
                value={active?.id || ''} />
            </div>
          )}
          <VideoGrid entries={ordered} layout={layout} activeId={active?.id} inspect detection={detection} />
          {isDemo() && <SimulationNote>Cenas estáticas de demonstração. As marcações analíticas são ilustrativas.</SimulationNote>}
        </FeedPanel>
        <Card title="Fontes de vídeo" action={<Badge>{String(matches.length)}</Badge>} className="op-sources-card">
          <CameraFilters cameras={cameras} />
          {matches.length
            ? <div className="op-source-list">{matches.map(camera => <CameraChoice key={camera.id} camera={camera} active={camera.id === active?.id} onSelect={select} />)}</div>
            : <EmptyState title="Nenhuma câmera encontrada" description="Ajuste os filtros para selecionar uma câmera." />}
        </Card>
      </div>
    </div>
  );
}
