# Telas (src/pages)

Cada pasta é um grupo de telas, convertido de um arquivo da demonstração (`../NUVMI-Vision-Demo/src`):

| Pasta | Origem web | Origem celular |
|---|---|---|
| `inicio/` | `web/inicio.js` (dashboard, design-system, mapa-de-telas) | `mobile/inicio.js`, `mobile/referencias.js`, `mobile/navegacao.js` (página Mais) |
| `acesso/` | `shared/acesso.js` (login, recuperar/redefinir senha, sessão expirada, 403, indisponível, 404) | o mesmo arquivo |
| `operacao/` | `web/operacao.js` (mapa, ao vivo, gravações, câmeras, mosaicos) | `mobile/operacao.js` |
| `analiticos/` | `web/analiticos.js` (alertas, facial, objetos, prevenção de perdas, OCR/LPR, machine learning, perímetros) | `mobile/analiticos.js` |
| `administracao/` | `web/administracao.js` (usuários, empresas, revendas, IA telefônica, armazenamento, servidor, e-mail, perfil, preferências) | `mobile/administracao.js` |

`index.tsx` de cada pasta lista as rotas do grupo (caminho, título, seção e componente). As telas entram com `page(() => import('./Arquivo'), 'NomeDaTela')` (`src/routes/lazy.ts`), para cada uma ser baixada só quando é aberta. Não importe as telas diretamente no `index.tsx`. Bibliotecas pesadas (mapas, gráficos, player, 3D) só podem ser importadas dentro das telas que as usam.

A primeira tela é `inicio/VisaoGeral.tsx` (`/inicio`). Ela é leve e não usa hooks de dados além da sessão. O antigo dashboard é o Painel (`/painel`).

## Regras de conversão

1. **Mesma marcação e mesmas classes CSS da demonstração.** O CSS foi copiado sem mudança (`src/styles`). Troque `class` por `className`, `style="a:b"` por `style={{ a: 'b' }}`, `href="#/x"` por `<Link to="/x">`.
2. **Componentes prontos** em `src/components/ui.tsx`, equivalentes a `N.ui` da demonstração:
   `Icon`, `Button` (`to` = link, sem `to` = botão), `Badge`, `PageHeader` (= `header()`), `Card`, `Stat`, `DataTable` (= `table()`), `TextField`/`SelectField`/`TextAreaField` (= `field()`), `EmptyState` (= `empty()`), `Tabs`, `Sparkline`, `Logo`, `Loading`.
   Câmera: `CameraTile` (= `camera()`), em `src/components/CameraTile.tsx`. Vídeo avulso: `VideoSurface` em `VideoPlayer.tsx`.
3. **Dados sempre pelos hooks** de `src/api/hooks.ts`, nunca direto do `seed.ts`:
   - `useCollection('cameras')` → `{ data, isLoading }` (`data` nunca é undefined);
   - `useItem('cameras', id)` → `{ data: item | null, isLoading }`;
   - `useCollectionActions('cameras')` → `create(item)`, `update(id, patch)`, `remove(id)` (Promises);
   - `useSettings()`, `useProfile()` → `{ data, update(patch) }`;
   - `useLiveSource(cameraId, 'main' | 'sub')`, `usePlaybackSource(cameraId, isoInicio)` para vídeo.
   Em telas de detalhe, enquanto `isLoading`, mostre `<Loading />`; depois, se o item não existir, o estado vazio da demonstração.
4. **Ações da demonstração** (`data-action`, `N.forms`) viram funções nos componentes:
   - aviso: `const { toast, openModal, closeModal, confirm } = useFeedback()` (`src/components/feedback.tsx`);
   - formulário: `<form onSubmit>` com `new FormData(e.currentTarget)` ou campos controlados; validação com `required`/`reportValidity()` como na demonstração;
   - navegar: `const navigate = useNavigate()`.
5. **Filtros no endereço** (`data-query`, `N.query`, `N.setQuery`): `useQueryParam(key)`, `useSetQuery()`, `useDebouncedQuery(key)` em `src/hooks/useQueryParams.ts`. Parâmetros da rota (`:id`): `useParams()`.
6. **Celular:** quando a versão de `mobile/*.js` tiver marcação diferente da web, a tela escolhe com `useIsMobile()` (até 767 px) e mostra a variante de celular (exemplo: `inicio/Dashboard.tsx`). Quando for igual, uma versão só.
7. **Dados de exemplo x servidor real:** textos que só fazem sentido na demonstração ("Evento demonstrativo", "CENA ILUSTRATIVA", "Nenhuma chamada real foi realizada"…) ficam condicionados a `api.mode === 'mock'` quando forem avisos sobre a demonstração. Rótulos normais da interface ficam como estão. Datas de "hoje": `todayIso()`, `longDate()` em `src/lib/dates.ts`.
8. **Funções puras** da demonstração (`N.core`) estão em `src/lib/core.ts` (`filterRows`, `stats`, `latestEvents`, `eventsForDay`, `validateEmail`, `initials`, `cx`, `downloadText`, `nextMoment`). Rótulos de evento: `src/pages/shared/events.ts`.
9. Escreva textos em português do Brasil e mantenha os dados fictícios.
