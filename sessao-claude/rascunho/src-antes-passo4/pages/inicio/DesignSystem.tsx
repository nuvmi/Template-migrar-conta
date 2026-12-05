// Sistema de design (/design-system). Conversão de web/inicio.js e mobile/referencias.js (mesma marcação).
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Logo, PageHeader } from '../../components/ui';
import { useTheme } from '../../hooks/prefs';

const colors: Array<[string, string]> = [['Papel', '#F4F1E8'], ['Grafite', '#14201F'], ['Turquesa', '#00776B'], ['Verde', '#00D6A0'], ['Azul', '#168BCB'], ['Grade', '#D8DED7']];
const icons = ['camera', 'cloud', 'face', 'plate', 'shield', 'video', 'bell', 'route', 'server', 'brain', 'users', 'phone'];

export function DesignSystemPage() {
  const { theme, toggle } = useTheme();
  const { toast } = useFeedback();
  const feedback = () => toast('Exemplo de feedback: ação concluída na demonstração.', 'success');
  const dark = theme === 'dark';

  return <>
    <PageHeader title="Clareza conectada" eyebrow="SISTEMA DE DESIGN" description="Os fundamentos visuais que dão unidade à NUVMI Vision."
      actions={<Button icon={dark ? 'sun' : 'moon'} onClick={toggle}>{dark ? 'Ver tema claro' : 'Ver tema escuro'}</Button>} />
    <div className="section-stack">
      <Card title="Uma identidade. Todo o sistema.">
        <div className="inline" style={{ gap: 40, padding: '20px 0' }}>
          <div className="auth-brand"><Logo /></div>
          <p className="muted small" style={{ maxWidth: 440 }}>Nuvem original da NUVMI, assinatura tipográfica de interface e uma linguagem construída para clareza operacional. A composição é uma proposta para revisão.</p>
        </div>
      </Card>
      <Card title="Paleta">
        <div className="design-swatches">
          {colors.map(([name, color]) => (
            <div key={name} className="design-swatch"><div className="design-swatch-color" style={{ background: color }} /><strong>{name}</strong><small>{color}</small></div>
          ))}
        </div>
      </Card>
      <div className="grid-2">
        <Card title="Tipografia">
          <div className="stack">
            <div><div className="eyebrow">MANROPE · INTERFACE</div><h2 style={{ fontSize: 29 }}>Tudo sob o seu olhar.</h2><p className="muted small">Clareza para monitorar. Precisão para agir.</p></div>
            <div><div className="eyebrow">LORA ITALIC · DESTAQUE EDITORIAL</div><p style={{ font: 'italic 27px Lora,serif', color: 'var(--primary)' }}>Mais inteligência.</p></div>
            <div><div className="eyebrow">IBM PLEX MONO · CONTEXTO TÉCNICO</div><p className="mono">CAM-01 / 1920 × 1080 / 15:42:08</p></div>
          </div>
        </Card>
        <Card title="Ações e estados">
          <div className="stack">
            <div className="inline" style={{ flexWrap: 'wrap' }}>
              <Button variant="primary" icon="plus" onClick={feedback}>Ação principal</Button>
              <Button onClick={feedback}>Secundária</Button>
              <Button disabled>Indisponível</Button>
            </div>
            <div className="chips">
              <Badge tone="success">Online</Badge><Badge tone="warning">Atenção</Badge><Badge tone="danger">Crítico</Badge><Badge tone="info">Informação</Badge><Badge tone="neutral">Offline</Badge>
            </div>
            <div className="design-icons">{icons.map(i => <span key={i}><Icon name={i} size={22} /></span>)}</div>
            <p className="muted small">Estados identificados por texto, com foco visível e navegação por teclado.</p>
          </div>
        </Card>
      </div>
      <Card title="Padrões de estado">
        <div className="grid-3">
          <div><EmptyState title="Nenhum evento recente" description="Os registros aparecerão aqui quando estiverem disponíveis." /></div>
          <div className="stack" style={{ padding: '25px 15px' }}>
            <span className="skeleton" style={{ width: '60%' }} /><span className="skeleton" style={{ height: 90 }} /><span className="muted small">Carregamento</span>
          </div>
          <div><EmptyState title="Não foi possível carregar" description="Tente novamente para atualizar a visualização." action={<Button icon="refresh" onClick={feedback}>Tentar novamente</Button>} /></div>
        </div>
      </Card>
      <Card title="Explorar situações de interface">
        <div className="inline" style={{ flexWrap: 'wrap' }}>
          <Button to="/acesso-negado">Acesso negado</Button>
          <Button to="/indisponivel">Indisponibilidade</Button>
          <Button to="/sessao-expirada">Sessão expirada</Button>
          <Button to="/pagina-de-exemplo-inexistente">Página não encontrada</Button>
        </div>
      </Card>
    </div>
  </>;
}
