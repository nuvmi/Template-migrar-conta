// Aviso provisório para telas ainda não convertidas da demonstração.
import { EmptyState, PageHeader } from '../../components/ui';

export function Pending({ path }: { path: string }) {
  return <>
    <PageHeader title="Tela em conversão" description={`A tela ${path} ainda está sendo convertida para React.`} />
    <EmptyState title="Em breve" description="Esta tela usa a mesma estrutura das demais e será concluída na próxima etapa." />
  </>;
}
