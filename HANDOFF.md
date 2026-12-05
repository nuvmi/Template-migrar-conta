# HANDOFF — NUVMI Vision

Passagem do projeto para continuar em outra conta. Estado em 04/12/2026.
O documento mais detalhado continua sendo `NUVMI-Vision-Site-Projeto/CONTEXTO-NUVMI-VISION.md`; este arquivo é o resumo para começar.

## 1. Objetivo do projeto

A **NUVMI Vision** é uma empresa de videomonitoramento inteligente em nuvem (câmeras, gravações, leitura de placas, reconhecimento facial, alarmes). O projeto tem três partes, todas em português do Brasil:

| Pasta | O que é | Estado |
|---|---|---|
| `NUVMI-Vision-Site-Projeto/NUVMI-Vision-Site/` | Site institucional (11 páginas estáticas) | Pronto; falta publicar a última versão |
| `NUVMI-Vision-Site-Projeto/NUVMI-Vision-Demo/` | Demonstração antiga do sistema (HTML único, desktop e celular), publicada em demo.nuvmi.vision | Congelada; serviu de base para o app |
| `NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/` | **O sistema em React**: todas as telas, para computador e celular, pronto para ligar ao servidor real | Em desenvolvimento, passo a passo (roteiro de 10 passos) |

O objetivo atual é construir o app React seguindo o roteiro `ROTEIRO-PROXIMOS-PASSOS.pdf` (um PDF por passo), com dados de exemplo até a API real ficar pronta.

## 2. O que tem neste repositório

| Caminho | Conteúdo |
|---|---|
| `NUVMI-Vision-Site-Projeto/` | O projeto (site, demo, app) e o `CONTEXTO-NUVMI-VISION.md` |
| `NUVMI-Vision-Site-Projeto.rar` | O arquivo original enviado no início (igual ao upload) |
| `project/`, `canvas/`, `assets/` | Cópia do site importada para o canvas de design (Claude Design). **Não é a fonte**: a fonte é `NUVMI-Vision-Site/src/` |
| `sessao-claude/material-recebido/` | Todos os PDFs e textos enviados pelo dono (especificação de cada passo, referências) |
| `CONVERSA-PEDIDOS-DO-DONO.md` | **Todas as mensagens do dono na sessão, na íntegra e em ordem** (pedidos, respostas às perguntas, decisões). Leia junto com o `CONTEXTO-NUVMI-VISION.md` |
| `sessao-claude/rascunho/` | Pasta de trabalho da sessão: briefs dos agentes (`brief-*.md`), texto e figuras extraídos dos PDFs (`p5`, `p6`, `p7`, `p8`, `p9`, `p91`), scripts de verificação (`sweep4.cjs`, `sweep8.txt`, `me.cjs`, `shots9.cjs`…), capturas de tela das revisões, cópias de segurança do código antes de cada passo (`src-antes-*`) e logs |
| `HANDOFF.md` | Este arquivo |

O `.gitignore` deixa de fora só `node_modules/` e arquivos de segredo (`.env`, chaves, tokens, credenciais). Builds (`dist/`) e imagens vão para o repositório de propósito.

## 3. Como rodar

Requisito: Node.js 18 ou mais novo (usado: Node 22).

### App React (`NUVMI-Vision-Site-Projeto/NUVMI-Vision-App/`)

```bash
cd NUVMI-Vision-Site-Projeto/NUVMI-Vision-App
npm install
cp .env.example .env          # opcional: sem .env roda com dados de exemplo
npm run dev                   # http://127.0.0.1:5180
npm test                      # testes (Vitest) — 310 passando
npm run typecheck             # TypeScript estrito
npm run build                 # gera dist/
npm run preview               # serve dist/ em http://127.0.0.1:5181
```

Verificação completa usada a cada passo (abre todas as 147 rotas e confere erros):

```bash
npm run build
npx vite preview --port 4180 --strictPort &
node ../../sessao-claude/rascunho/sweep4.cjs ../../sessao-claude/rascunho/sweep8.txt
pkill -f "vite preview"
```

O script usa Playwright (`require('playwright')`). Pode ser preciso ajustar caminhos dentro dele, que apontavam para a pasta de rascunho da sessão antiga.

### Site (`NUVMI-Vision-Site-Projeto/NUVMI-Vision-Site/`)

```bash
npm run build   # gera dist/ e o arquivo portátil NUVMI-Vision-Site.html
npm run dev     # servidor local (porta 5173; aceita --port/--host ou PORT/HOST)
npm test
npm run check
```

### Demo (`NUVMI-Vision-Site-Projeto/NUVMI-Vision-Demo/`)

```bash
npm run build   # gera index.html (desktop) e mobile.html (celular)
npm test
npm run check
npm run capturas
```

## 4. Variáveis e segredos (nomes, sem valores)

Todas do app React. O modelo está em `NUVMI-Vision-App/.env.example`. **Atenção:** toda variável `VITE_*` vai para dentro do JavaScript entregue ao navegador, ou seja, é pública. Nunca ponha nela senha, token de servidor ou segredo de webhook.

| Variável | Para quê | Segredo? |
|---|---|---|
| `VITE_DATA_SOURCE` | `mock` (dados de exemplo no navegador) ou `http` (servidor real) | Não |
| `VITE_API_URL` | Endereço da API NUVMI (só com `http`) | Não |
| `VITE_REALTIME_URL` | WebSocket de eventos e status das câmeras (opcional) | Não |
| `VITE_N8N_BASE_URL` | Base dos webhooks do n8n usada pela predefinição "n8n" | Não |
| `VITE_MAP_TILE_URL` | Endereço dos azulejos do mapa, com `{z}/{x}/{y}` (sem ela, aparece o "Mapa simplificado"). O OpenStreetMap público serve só para teste | Não |
| `VITE_MAP_TILE_URL_DARK` | Azulejos do tema escuro (opcional) | Não |
| `VITE_MAP_ATTRIBUTION` | Crédito do mapa (opcional; padrão: colaboradores do OpenStreetMap) | Não |
| `VITE_MAP_KEY` | Chave do provedor, se o endereço tiver `{key}` (opcional) | Sim, mas fica visível no navegador: use uma chave **restrita ao domínio** |

Segredos que ficam **só no servidor** (ainda não existem, a API real não está pronta): segredos de assinatura dos webhooks, tokens das centrais de alarme (Sigma, Moni…), chaves de API dos clientes e senhas das câmeras. O app foi feito para nunca guardá-los: são só de escrita e não voltam da API.

## 5. Decisões tomadas (não desfazer sem falar com o dono)

- **Visual próprio da NUVMI**, claro: os PDFs trazem telas de um sistema de referência. Use-as só como guia de funções e estrutura, nunca como modelo visual. Não use fundo escuro, medidores, cartões em degradê ou gráficos de pizza.
- **Dados sempre fictícios**: perfil "Carlos Mendes" (`carlos@exemplo.test`), domínios `exemplo.test`, IPs de documentação (203.0.113.x, 192.0.2.x, 198.51.100.x). Não reutilize o nome "Marina" (já é um contato na demo). Nada de fotos reais de pessoas.
- **Demo separada do site**: o site não tem links para a demo, e os testes garantem isso.
- **Canvas de design é cópia**: a fonte é `NUVMI-Vision-Site/src/`. Nunca reenvie `project/canvas.json`, que guarda a arrumação das pranchetas feita pelo dono.
- **App**: as telas só falam com `src/api/client.ts` pelos hooks. Para ligar ao servidor real, mude apenas `src/api/http.ts`. Não edite `src/components/icon-paths.ts`.
- **Hierarquia**: NUVMI → Parceiro (revenda e/ou integrador) → Empresa → Unidades → câmeras e usuários. Ninguém libera o que não tem.
- **Passo 9**: o lugar físico vira "Ponto" (endereço, posição, região, etiquetas). A câmera herda do ponto e pode ter ajuste fino. Há um único seletor "Onde" em todas as telas. Webhooks: segredo mostrado uma vez só, pausa depois de 20 falhas, novas tentativas em 1, 5, 30 e 120 min. A predefinição n8n usa um caminho por evento e envia JSON, sem HTML.
- **Passo 9.2** (substitui o motor do 9.1): mapa com Leaflet + react-leaflet + markercluster, igual ao do VMS antigo (classes `nuvmi-marker` e `nuvmi-cluster`, `GET /map/cameras` pela área visível, `?camera=`). Carregado só quando a tela usa mapa. Sem `VITE_MAP_TILE_URL`, ou se os azulejos falharem, aparece o "Mapa simplificado" desenhado no navegador. O MapLibre saiu do projeto.
- As demais decisões, passo a passo, estão em `CONTEXTO-NUVMI-VISION.md`, seção "Como o app React funciona".

## 6. Estado atual

- App React com os **Passos 1 a 9, 9.1 e 9.2 prontos**: cadastro de câmera, gravações e cortes, avisos e alarmes, supervisão e auditoria, saúde da operação, listas de alerta, relatórios de placas, busca avançada e IA, organização das câmeras, integrações e mapa real.
- Última verificação (05/12, Passo 9.2): TypeScript sem erros, 310 testes passando, build ok, 147 rotas abertas sem erro no computador e no celular.
- Versão publicada como artifact do Claude: https://claude.ai/artifact/X3VuSCWDUC19MLk6yYBXLZ (versão `1796440193-b933`, Passo 9.2). O artifact e o canvas (https://claude.ai/artifact/PmgRavbfFuySyJtExRtcZi) continuam nesta conta; para atualizar, publique de novo a partir de `NUVMI-Vision-App/dist/`.

## 7. Pendências

1. **Passo 8 (busca avançada e IA), lacunas da demo:**
   - a foto enviada é sempre lida como "carro vermelho" (não há IA de verdade no navegador);
   - as imagens das cenas são as 4 fotos ilustrativas, com a caixa desenhada por cima;
   - o limite de câmeras indexadas por plano ainda não é aplicado;
   - o grupo "Frota da empresa" não tem placas de exemplo;
   - a foto enviada e o motivo da busca de pessoas ficam só na memória da aba;
   - o relatório de Contagem não pode ser agendado;
   - as fotos do cadastro aparecem como figuras na busca de rosto (pegar as fotos reais pediria `faces.manage`).
2. **Passo 10 (ajuda e conforto):** não começou.
3. **n8n:** os modelos de Facial, Placa e Alarme do n8n atual enviam tudo para `/webhook/face-alerta`, em HTML, e o de Placa não tem campo de placa. Ajustar no n8n para um caminho por evento e corpo em JSON, como a nova predefinição.
4. **Mapa real:** escolher o provedor de azulejos (MapTiler, Stadia ou azulejos no servidor da NUVMI), conferir os termos (limite mensal, uso comercial) e preencher `VITE_MAP_TILE_URL` (e `VITE_MAP_KEY`, se precisar). O servidor público do OpenStreetMap não pode ser usado em produção.
   - Lacunas do Passo 9.2: pinos de eventos no mapa ainda não; o mapa de calor é desenhado no próprio app (sem `leaflet.heat`); desenhar área no mapa (`leaflet-draw`) ainda não; a demo não tem câmeras provisionando ou desabilitadas (os cartões aparecem só quando houver); no artifact do Claude os azulejos externos são bloqueados, então lá aparece sempre o "Mapa simplificado".
5. **API real:** quando chegar a documentação, ajustar `src/api/http.ts` e trocar `VITE_DATA_SOURCE` para `http`.
6. **Lacunas conhecidas no app:**
   - A tela de Saúde ainda usa só o filtro de unidade, sem o seletor "Onde".
   - O mapa não tem camada de satélite.
   - O aviso que aparece na tela não tem botão de ação (o "Desfazer" fica na página).
   - O endereço da câmera não tem UF.
   - Na demo, o preenchimento por CEP só funciona com 74000-101, 74000-202 e 74900-303.
   - O `/mapa` mostra 13 câmeras (o PDF fala em 12; a cam-13 foi criada no Passo 7).
7. **Site:** publicar a última versão. Pendências pequenas estão em `CONTEXTO-NUVMI-VISION.md` ("Revisão de 04/12").
8. **Demo:** publicar `index.html` e `mobile.html`. Dá para trocar `camera-scenes.png` (2,9 MB) pela versão WebP.

## 8. Regras de trabalho

- Responder em português do Brasil, com frases curtas.
- Depois de mudar o app: `npm run typecheck`, `npm test`, `npm run build` e a varredura de rotas.
- Depois de mudar o site ou a demo: `npm run build`, `npm test` e `npm run check`. No site, conferir também em 1440, 768 e 390 px.
- Nunca pedir nem guardar segredos no navegador. Segredos são só de escrita e não aparecem no registro de atividades nem nas exportações.
