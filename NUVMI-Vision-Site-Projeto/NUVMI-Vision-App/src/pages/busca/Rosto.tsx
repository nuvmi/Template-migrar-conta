// /busca/rosto — "Onde esta pessoa apareceu" (Passo 8, seção 6). Busca de rosto com regras fortes:
// só com search.faces, só a partir de uma pessoa da lista de alerta (?pessoa=) ou de um pedido de autoridade
// aprovado com documento (?pedido=), sempre com motivo e registro. Mostra "possíveis correspondências" (foto de
// referência ao lado da imagem da câmera, % de semelhança, onde e quando) e nunca nome, CPF ou endereço.
import { useCollection } from '../../api/hooks';
import { Button, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam } from '../../hooks/useQueryParams';
import { faceRequestEligible, FACE_DAYS } from '../../lib/search';
import { watchStatusNow } from '../../lib/watchlists';
import { nowIso } from '../../lib/dates';
import { FaceSearchWorkspace } from './rosto/Workspace';

const TITLE = 'Onde esta pessoa apareceu';

function Shell({ children, description }: { children: React.ReactNode; description?: string }) {
  return (
    <div className="section-stack br-page">
      <PageHeader eyebrow="Busca de rosto" title={TITLE}
        description={description ?? `Possíveis correspondências nas câmeras da empresa, nos últimos ${FACE_DAYS} dias.`} />
      {children}
    </div>
  );
}

export function FaceSearchPage() {
  const { can } = useMyPermissions();
  const personId = useQueryParam('pessoa');
  const requestId = useQueryParam('pedido');
  const allowed = can('search.faces');
  const entries = useCollection('watchEntries');
  const requests = useCollection('accessRequests');

  if (!allowed) {
    return (
      <Shell description="Busca de pessoa por foto, com regras fortes de uso.">
        <EmptyState title="Busca de rosto: só o Administrador ou quem recebeu a permissão"
          description="Rosto é dado biométrico. Se o seu trabalho precisa desta busca, peça a permissão “Buscar pessoa por foto” ao administrador da sua empresa."
          action={<Button to="/busca" icon="search">Buscar nas gravações</Button>} />
      </Shell>
    );
  }

  if (!personId && !requestId) {
    return (
      <Shell>
        <div className="card br-start">
          <EmptyState title="A busca de rosto começa num destes dois lugares"
            description="Não dá para buscar com uma foto qualquer. Só a partir de uma pessoa cadastrada na lista de alerta ou de um pedido de autoridade aprovado, com o documento anexado." />
          <ul className="br-start-cases">
            <li>
              <span className="br-start-icon"><Icon name="user" size={20} /></span>
              <div>
                <strong>Uma pessoa da lista de alerta</strong>
                <p>Abra a pessoa em Listas de alerta → Pessoas e use “Onde esta pessoa apareceu”. A busca usa as fotos do cadastro.</p>
              </div>
              <Button to="/listas-alerta?aba=pessoas" icon="arrowUpRight">Listas de alerta</Button>
            </li>
            <li>
              <span className="br-start-icon"><Icon name="handshake" size={20} /></span>
              <div>
                <strong>Um pedido de autoridade aprovado</strong>
                <p>Abra o pedido em Solicitações e use “Buscar pessoa por foto”. Você envia a foto que veio com o pedido.</p>
              </div>
              <Button to="/solicitacoes" icon="arrowUpRight">Solicitações</Button>
            </li>
          </ul>
        </div>
      </Shell>
    );
  }

  if (entries.isLoading || requests.isLoading) return <Shell><Loading /></Shell>;

  if (personId) {
    const e = entries.data.find(x => x.id === personId);
    if (!e || e.kind !== 'person' || !e.person) {
      return <Shell><EmptyState title="Pessoa não encontrada" description="A busca de rosto só abre a partir de uma pessoa da lista de alerta que você pode ver."
        action={<Button to="/listas-alerta?aba=pessoas" icon="chevronLeft">Listas de alerta</Button>} /></Shell>;
    }
    const status = watchStatusNow(e, nowIso());
    if (status !== 'active' || e.person.photosDeletedAt || !e.person.photos.length) {
      const why = e.person.photosDeletedAt || !e.person.photos.length ? 'As fotos desta pessoa já foram apagadas.'
        : status === 'expired' ? 'O cadastro desta pessoa venceu.' : status === 'paused' ? 'O cadastro desta pessoa está pausado.' : 'O cadastro desta pessoa foi encerrado.';
      return <Shell><EmptyState title="Não dá para buscar esta pessoa" description={`${why} A busca de rosto só vale para uma pessoa ativa na lista, com fotos.`}
        action={<Button to={`/listas-alerta/${e.id}`} icon="chevronLeft">Abrir o cadastro</Button>} /></Shell>;
    }
    return <Shell><FaceSearchWorkspace key={e.id} source={{ kind: 'watch', entry: e }} /></Shell>;
  }

  const r = requests.data.find(x => x.id === requestId);
  if (!r) {
    return <Shell><EmptyState title="Pedido não encontrado" description="Ele pode não existir ou não ser visível para você."
      action={<Button to="/solicitacoes" icon="chevronLeft">Solicitações</Button>} /></Shell>;
  }
  if (!faceRequestEligible(r)) {
    return <Shell><EmptyState title="Este pedido não permite busca de rosto"
      description="Só um pedido de câmera aprovado, de quem pediu verificado e com o documento anexado. Pedidos recusados, expirados ou revogados não valem."
      action={<Button to={`/solicitacoes?pedido=${encodeURIComponent(r.id)}`} icon="chevronLeft">Abrir o pedido</Button>} /></Shell>;
  }
  return <Shell><FaceSearchWorkspace key={r.id} source={{ kind: 'request', request: r }} /></Shell>;
}
