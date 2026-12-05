// Mapa de telas (/mapa-de-telas). Conversão de web/inicio.js e mobile/referencias.js (mesma marcação).
// A lista vem das rotas do aplicativo (appRoutes), como a demonstração lia o seu registro de telas.
import { Link } from 'react-router';
import { Button, EmptyState, Icon, PageHeader } from '../../components/ui';
import { useDebouncedQuery, useIsMobile, useQueryParam } from '../../hooks/useQueryParams';
import { filterRows } from '../../lib/core';
import { appRoutes } from '../../routes';

/** Identificador de exemplo para abrir rotas com ":id". */
const exampleIds: Record<string, string> = {
  cameras: 'cam-01', alertas: 'evt-001', facial: 'evt-003', objetos: 'evt-006', 'prevencao-de-perdas': 'evt-005', 'ocr-lpr': 'evt-002',
  'machine-learning': 'mod-01', perimetros: 'per-01', mosaicos: 'mos-01', usuarios: 'usr-02', empresas: 'emp-01', parceiros: 'rev-01', planos: 'pl-01', grupos: 'grp-01', 'ia-telefonica': 'call-01', organizacao: 'pt-01', integracoes: 'wh-n8n-placa'
};
/** Caminhos que precisam de um registro de outro tipo que o do primeiro trecho (todo link do mapa abre uma tela com conteúdo). */
const examplePaths: Record<string, string> = {
  '/listas-alerta/:id': '/listas-alerta/wl-01', '/listas-alerta/:id/editar': '/listas-alerta/wl-01/editar', '/listas-alerta/clones/:id': '/listas-alerta/clones/pc-01',
  '/servidores/:id': '/servidores/srv-go-01', '/acesso-liberado/:id': '/acesso-liberado/req-04',
  '/gravacoes/cortes/:id': '/gravacoes/cortes/crt-01', '/gravacoes/timelapse/:id': '/gravacoes/timelapse/tlp-01'
};
export const exampleRoute = (path: string) => examplePaths[path] ?? path.replace(':id', exampleIds[path.split('/')[1]] || 'demo');

export function MapaDeTelasPage() {
  const mobile = useIsMobile();
  const q = useQueryParam('q');
  const [text, setText] = useDebouncedQuery('q');
  // A página "Mais" só existe na navegação de celular.
  const pages = appRoutes.filter(p => p.path !== '/404' && (mobile || p.path !== '/mais'));
  const filtered = filterRows(pages, q, ['title', 'section', 'path']);
  const groups = [...new Set(filtered.map(p => p.section))];

  return <>
    <PageHeader title="O projeto, tela por tela" eyebrow="MAPA DO PROJETO"
      description={`${pages.length} rotas navegáveis · módulos observados e desdobramentos propostos.`}
      actions={<Button to="/design-system" icon="layout">Sistema de design</Button>} />
    <div className="callout callout-info" style={{ marginBottom: 22 }}>
      <Icon name="info" />
      <p>Os módulos partem da captura fornecida. Detalhes, formulários e subpáginas são propostas de UX. As integrações reais dependem dos contratos de API do sistema.</p>
    </div>
    <div className="search-field coverage-search">
      <Icon name="search" />
      <input aria-label="Buscar tela" value={text} onChange={e => setText(e.target.value)} placeholder="Buscar uma tela ou módulo…" />
    </div>
    {groups.map(g => (
      <section key={g} className="coverage-group">
        <h2 className="section-title" style={{ marginBottom: 13 }}>{g}</h2>
        <div className="coverage-grid">
          {filtered.filter(p => p.section === g).map(p => (
            <Link key={p.path} className="coverage-link" to={exampleRoute(p.path)}>
              <Icon name="layout" size={17} />
              <span>{p.title}<small className="mono muted" style={{ display: 'block', fontSize: 9, marginTop: 3 }}>{p.path}</small></span>
              <Icon name="chevronRight" size={15} />
            </Link>
          ))}
        </div>
      </section>
    ))}
    {!filtered.length && <EmptyState title="Nenhuma tela encontrada" description="Tente outro termo de busca." />}
  </>;
}
