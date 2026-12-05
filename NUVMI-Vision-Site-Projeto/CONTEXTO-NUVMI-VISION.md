# Contexto do projeto NUVMI Vision

Resumo para continuar o trabalho em outra sessão. Estado em 04/12/2026.

## O que é

Site institucional da **NUVMI Vision** (videomonitoramento inteligente em nuvem), em português do Brasil, mais um sistema de demonstração separado.

A pasta do projeto tem duas partes independentes:

| Pasta | O que é | Endereço |
|---|---|---|
| `NUVMI-Vision-Site/` | O site (11 páginas estáticas) | domínio principal |
| `NUVMI-Vision-Demo/` | A demonstração do sistema. O build gera `index.html` (versão desktop) e `mobile.html` (versão celular), na raiz da pasta | https://demo.nuvmi.vision/ |
| `NUVMI-Vision-App/` | O sistema em React (desde 04/12): as mesmas telas da demo, num app só para computador e celular, pronto para ligar ao servidor real de câmeras | ainda não publicado |

Nenhuma das pastas é um repositório git.

## Como o site funciona

O site é gerado por um script em Node (CommonJS), **sem dependências npm**.

Comandos, rodados dentro de `NUVMI-Vision-Site/`:

```
npm run build    # gera dist/ e o arquivo único NUVMI-Vision-Site.html
npm test         # 20 testes (node --test), todos devem passar
npm run check    # confere links, âncoras, assets e formulários (espera 11 páginas e 23 arquivos de suporte)
npm run dev      # servidor local: node scripts/serve.cjs --port 5179 --host 127.0.0.1
```

Arquivos principais:

- `src/pages.cjs`: conteúdo de todas as páginas.
- `src/components.cjs`: cabeçalho, menu, rodapé e blocos reutilizados.
- `src/styles.css`: todo o CSS, minificado (cerca de 10 linhas longas). Edite com substituições exatas de texto.
- `src/interactions.js`: menu, abas, vídeo e outros comportamentos.
- `src/portable.js`: comportamento da versão de arquivo único.
- `scripts/build.cjs`, `scripts/check.cjs` e `scripts/serve.cjs`.
- `tests/site.test.cjs` e `tests/interactions.test.cjs`.
- `site.config.cjs`: endereços da demo (`demoUrls.sistema` e `demoUrls.mobile`).
- `assets/`: imagens, vídeo e fontes.

Marcadores usados nas páginas:

- `@page:x@` aponta para outra página.
- `@asset:x@` aponta para um arquivo de `assets/`.
- `@demo:sistema@` e `@demo:mobile@` viram os endereços de `site.config.cjs`.

**Nunca edite `dist/` à mão.** Ele é recriado a cada build.

Fontes: Manrope (texto), Lora itálico (destaques) e IBM Plex Mono (rótulos). Ficam todas em `assets/`.

Cores (`:root`): papel `#f4f1e8`, tinta `#14201f`, verde-azulado `#00776b`, verde `#00d6a0`, sálvia `#e7ece4`, texto secundário `#58655f`.

Pontos de quebra do CSS: 1200, 959, 767, 639 e 359 px. O menu completo aparece a partir de 768 px; abaixo disso ele vira o botão "Abrir menu".

## Como a demo funciona

Desde 04/12 a demo tem a mesma organização do site: código em `src/`, imagens e fontes em `assets/`, e um build em Node, sem dependências. Comandos, rodados dentro de `NUVMI-Vision-Demo/`:

```
npm run build     # gera index.html e mobile.html na raiz da pasta (autocontidos, ~5 MB cada)
npm test          # 6 testes (node --test)
npm run check     # confere os dois arquivos gerados
npm run capturas  # captura as 119 telas com o Playwright (para o canvas)
```

- `src/pages/` tem os dois modelos HTML, com os marcadores `@include:arquivo@` e `@asset:arquivo@`.
- `src/shared/` é usado pelos dois arquivos; `src/web/` e `src/mobile/` têm as versões que diferem.
- Publicam-se `index.html` e `mobile.html`, que continuam na raiz da pasta, como antes. O build gera arquivos idênticos byte a byte aos antigos. Não edite os dois à mão.
- Canvas "NUVMI Vision Demo — Mapa de telas": https://claude.ai/artifact/YYeiMCGd9sTcTHtFnmd51z. Uma prancheta por tela (59 web e 60 celular), com uma página para cada versão e as telas agrupadas por seção. As imagens são capturas de 04/12: depois de mudar a demo, é preciso capturar e trocar de novo.

## Como o app React funciona

`NUVMI-Vision-App/` é a conversão da demo para React (Vite, React 19, TypeScript, React Router, TanStack Query). Detalhes em `NUVMI-Vision-App/README.md` e `NUVMI-Vision-App/src/pages/README.md`.

- **Um sistema só:** até 767 px mostra a moldura e as variantes de celular da demo; acima disso, a de computador. O CSS da demo foi copiado sem mudança.
- **Duas fontes de dados**, escolhidas por `VITE_DATA_SOURCE`: `mock` (dados da demo no navegador, chave `nuvmi-vision-app-v3`; dados salvos de versões antigas são completados ao abrir, sem apagar o que a pessoa fez, "hoje" = 01/12/2026) e `http` (servidor real). As telas só usam o contrato `src/api/client.ts` pelos hooks.
- **Ligar ao servidor:** ajustar apenas `src/api/http.ts` (caminhos, nomes dos campos, formato do vídeo) quando chegar a documentação da API. Vídeo aceito: WebRTC/WHEP, HLS, MJPEG e MP4. Mosaicos pedem a qualidade `sub`; uma câmera aberta sozinha pede `main`.
- **Ainda faltam na API** (hoje usam dados fixos de exemplo, como na demo): lista de trechos gravados por dia (linha do tempo de Gravações), foto ou clipe do momento de cada evento (hoje mostra a câmera ao vivo), capacidade e métricas do servidor agora vêm de `/video-servers` (Passo 5).
- **Menu lateral reorganizado (04/12, aprovado):** Visão geral solta no topo e grupos que abrem e fecham: Monitoramento, Ocorrências, Inteligência, Equipamentos, Administração e Plataforma (Integradores, Revendas, Empresas). Plataforma só aparece para quem tem `platformAccess` na sessão. Meu perfil e Preferências ficam no menu do avatar. A estrutura fica em `src/layout/navigation.ts`; a página Mais do celular usa os mesmos grupos. Integradores é uma tela nova, com os mesmos campos de Revendas, a confirmar.
- **Abertura rápida (04/12, pedido em ABERTURA-RAPIDA-VISAO-GERAL.pdf):** a primeira tela é a Visão geral neutra (`#/inicio`: logo, "Olá, {primeiro nome}.", frase e "Use o menu para começar"). O antigo dashboard virou o item **Painel** (`#/painel`), logo abaixo. Cada tela é baixada só quando é aberta, as imagens são WebP, as fontes WOFF2, e os contadores do topo usam um pedido pequeno (`/events/summary`) feito depois que a tela aparece. JS inicial: cerca de 135 KB comprimidos. Detalhes no README do app, seção "Abertura rápida".
- **Revendas, empresas, planos e usuários (04/12).** A referência foi o PDF `REFERENCIA-GESTAO-USUARIOS` (tela de usuários de um sistema de terceiros); o que veio de lá foram as funções e as regras, não a tela. Hierarquia: NUVMI → Revenda → Empresa → Unidades → câmeras e usuários.
  - Os números são contados a partir dos cadastros, não digitados.
  - Planos são da revenda (ou da NUVMI, para os clientes diretos).
  - O usuário tem papel e perfil de acesso separados, permissões personalizáveis, regras de segurança por usuário (MFA, sessões, IPs, horários, validade), sessões abertas e o autenticador.
  - Regra principal: ninguém libera o que não tem, nem um analítico que não está no plano.
  - Em Preferências, só no modo demonstração, "Ver o sistema como" simula outro perfil.
  - Decisões tomadas sem confirmação do dono: empresa pode ser direta da NUVMI; planos criados pela revenda.
  - **Parceiros (04/12, a partir de INTEGRADORES-USUARIOS-GRUPOS.pdf):** revenda e integrador viraram um cadastro só, "Parceiro", com tipo revenda, integrador ou os dois (a decisão anterior "revenda ≠ integrador" foi revista). Empresa ganhou "integrador responsável". Novos: Grupos (Administração), Oportunidades e Cobrança (Plataforma). Menu Plataforma: Parceiros, Empresas, Oportunidades, Cobrança.
  - **Pendências do PDF implantadas (04/12):**
    - **Grupo privado nas telas:** Ao vivo, Mosaicos, Mapa, Gravações, Câmeras, Painel, Ocorrências, Perímetros, busca e contadores mostram só as câmeras que a pessoa pode ver (`src/lib/visibility.ts`, hook `useVisibleCameras`). Câmera escondida aberta pelo endereço mostra "Sem acesso".
    - **Entrar como usuário (suporte):** botão na ficha do usuário, com motivo obrigatório; faixa "Você está vendo o sistema como…" com "Voltar para minha conta"; início e fim ficam na aba Suporte da ficha (`audit`). Só para quem está abaixo na hierarquia e dentro do alcance de quem entra (`src/lib/impersonation.ts`).
    - **Segurança pública:** marcação no usuário, só a equipe NUVMI liga. Libera as permissões restritas (hoje: alertas de placas com restrição, `plates.restricted`).
    - **Condomínios:** blocos e apartamentos gerados a partir de letras ou números, andares e apartamentos por andar (`src/lib/housing.ts`); morador ligado a um apartamento.
  - **Roteiro (ROTEIRO-PROXIMOS-PASSOS.pdf, 04/12):** 10 passos, um PDF por passo: 1 cadastro de câmera, 2 gravações (cortes, timelapse, agenda), 3 avisos (preferências, sons, regras de alarme), 4 supervisão (auditoria, pedidos de acesso), 5 saúde da operação, 6 listas de alerta (placas e faces), 7 relatórios de placas, 8 busca avançada e IA, 9 organização de câmeras e integrações, 10 ajuda e conforto. Fora por enquanto: escolar, abordagens policiais e consultas a bases públicas (só os campos ficam prontos).
  - **Passo 1, cadastro completo de câmera (04/12):** assistente em 8 etapas livres (`/cameras/nova`, `/cameras/:id/editar`), com "Salvar rascunho", teste de conexão e impacto no plano ao lado. Detalhe da câmera com abas Saúde, Configuração, Inteligência e Histórico. Senhas e códigos só são enviados ao salvar; a API nunca os devolve (só `passwordSet`), e "Mostrar" exige a permissão `cameras.credentials` e fica no histórico. O servidor de vídeo é escolhido pelo sistema. Rascunho não aparece no ao vivo nem conta no plano. A cobrança passou a somar só os algoritmos ligados em cada câmera. Sistemas públicos só aparecem se o parceiro tiver o convênio (`publicAgreements`). Regras em `src/lib/cameraSetup.ts`.
  - **Passo 2, cortes e timelapse (04/12):** corte direto em `/gravacoes` (alças na linha do tempo, zoom 24 h/1 h/30 min/5 min, nome, ocorrência, velocidade, validade do plano, data e hora, marca d'água, câmeras do mesmo ponto). `/gravacoes/cortes` com Lista e Calendário (substitui a "agenda de gravações"), detalhe com SHA-256 e histórico de acessos, link de compartilhamento com validade e senha (a senha nunca volta). `/gravacoes/timelapse` (gravações já feitas ou agendado). Protocolo `CRT-2026-000142`/`TLP-…` por empresa. Limites no plano (`Plan.clips`). Permissões novas: `recordings.share`, `recordings.team`, `recordings.schedule`. Regras em `src/lib/clips.ts`.
  - **Passo 3, avisos e alarmes (04/12):** `/preferencias/avisos` (matriz tipo de aviso × canal, sons por prioridade com ▶, silêncio, "Não perturbe" no sino), `/avisos/padroes` (padrão por perfil e bloqueio das críticas, permissão `alerts.policy`). "Perímetros" virou "Regras de alarme" (`/perimetros`): várias por câmera, polígono ou linha com sentido, objetos, ajuste fino, várias janelas (atravessam a meia-noite), quem é avisado, respostas (corte automático, botão de ação, central) e botão de pânico. Classificação ao resolver (confirmado, falso positivo com motivo, teste) e envio à central (Sigma, SigmaWeb, Moni, Vigisoft, Contact ID) cadastrada no parceiro, com conta e partição na empresa; o token é só escrita. Regras em `src/lib/alarmRules.ts` e `src/lib/alertPrefs.ts`. Sons gerados no navegador (`src/lib/sound.ts`).
  - **Decisões do dono (04/12):** tela "Minha empresa" (`/minha-empresa`) para o administrador da empresa ligar a central e o horário comercial; a regra de alarme guarda `companyId`; limites de corte por plano aprovados (Essencial 2 h/7 dias, Profissional 12 h/90 dias, Condomínio 2 h/30 dias, Completo e Corporativo 12 h/manter); operador baixa cortes, mas não cria link externo nem agenda timelapse (o dono vai reavaliar).
  - **Passo 4, supervisão (04/12):** grupo de menu "Supervisão" com `/auditoria` (registro de atividades: resumo do dia, busca com autocompletar, período, empresa, categorias, detalhe com antes e depois, sessão, aparelho e selo de integridade, desfazer, exportar CSV/PDF, avisos de acesso fora do padrão) e `/solicitacoes` (pedidos de câmera, permissão extra e conta nova, com condições, prazo e revogação). Também: `/acesso-liberado/:id`, `/pedir-acesso` (link no login), aba Atividade no usuário, "Acessos concedidos" no histórico da câmera, "Minha atividade" no perfil, limites e código da empresa em "Minha empresa", dias de registro no plano. Registros só são acrescentados (corrente de resumos por empresa). A opção do usuário virou "Registrar também as páginas visitadas". Regras em `src/lib/audit.ts` e `src/lib/requests.ts`; dados de exemplo em `src/api/seedAudit.ts`. Na demo, a senha "errada" simula senha errada.
  - **Passo 5, saúde da operação (04/12):** `/saude` (painel com cards, lista "Precisa de atenção" em ordem de urgência, agrupamento por local, chamados, manutenção com prazo, barras de 30 dias, disponibilidade por unidade), `/saude/relatorio` (relatório mensal de disponibilidade), `/servidores` e `/servidores/:id` (capacidade, previsão de disco cheio, "Sem dados", nunca 0%; `/servidor` e `/armazenamento` redirecionam). Ficha da câmera: problema aberto com ações, histórico de quedas, manutenções e chamados, verificações ligáveis com motivo, imagem de referência, "Ver no mapa" e "Eventos recentes" de volta. Limites por empresa em "Minha empresa". Visual próprio da NUVMI (claro), sem copiar o painel escuro da referência. Regras em `src/lib/health.ts`; dados em `src/api/seedHealth.ts`.
  - **Respostas do dono no Passo 4 (04/12):** prazos do registro e limites mantidos; coordenador também aprova permissão extra do grupo dele; empresa em avaliação é cobrada; técnico vê ao vivo, não gravações; residencial tem blocos; nova permissão restrita `facial.restricted`; retenção acima do plano precisa de aprovação do parceiro (pedido `retention`). Depois (04/12): preços da Cobrança ficaram editáveis pela equipe NUVMI, começando com a tabela de exemplo; convênios públicos de exemplo: Córtex e Detecta; órgãos verificados com uma lista de exemplo (PM, PC, GCM, PF, PRF, Bombeiros, MP, Judiciário, Defesa Civil), que o dono ainda vai revisar.
  - **Passo 6, listas de alerta (04/12):** `/listas-alerta` (Inteligência) com abas Placas, Características, Comportamento, Pessoas (antiga "Pessoas de referência"; `/facial/pessoas` redireciona) e Possíveis clones; cadastro em seções (o quê, por quê, onde e quando, quem é avisado, compartilhar) com categoria, motivo e validade obrigatórios; importar planilha com prévia; leitura parecida (0↔O↔D, 1↔I, 8↔B, 5↔S, 2↔Z) como "possível"; conferência em `/alertas/:id` com "É o veículo / Não é / Não sei" (central, corte de ±30 s, aviso aos grupos); agrupamento de 10 min; possível clone acima de 150 km/h; pessoas com campos mínimos (LGPD), validade de até 90 dias, fotos apagadas ao vencer e "possível correspondência" sempre conferida por alguém. Na demo, as fotos são figuras genéricas. Novas permissões `lists.view` e `clones.review`; "listas.pessoas" do PDF é a `faces.manage`. Regras em `src/lib/watchlists.ts`; dados em `src/api/seedWatch.ts`. Visual da NUVMI, sem copiar as telas escuras da referência.
  - **Respostas do dono no Passo 6 (04/12):** aprovado como está: (1) a importação de planilha feita pela equipe NUVMI entra na primeira empresa da lista, com aviso na janela, sem escolha; (2) ao editar uma pessoa, as fotos salvas ficam travadas, e trocar exige abrir as fotos salvas (abertura registrada); (3) o aviso global de ocorrência crítica pode aparecer por cima da janela do simulador.
  - **Passo 7, relatórios de placas (04/12):** menu "Relatórios" (`/relatorios`) com lista lateral por permissão e "Seus envios"; Movimento de veículos (só números, gráfico hoje × dia normal, clique abre `/ocr-lpr` filtrado); Veículos frequentes (cadastrar na portaria, pôr em lista, ver passagens); Andaram juntos e Passaram nos mesmos pontos com motivo obrigatório, registro e rodapé na exportação, sem agendamento (permissão `reports.investigate`); Mapa de calor (5+ câmeras com localização); Leituras para corrigir com sugestão, original guardada, alerta tardio e aviso de foco na Saúde; exportar PDF/planilha e agendar envio (anexo para números, link com login para listas de placas). Permissões novas `reports.view`, `reports.frequent`, `reports.investigate`, `reads.fix`, `reports.schedule`. Tráfego de exemplo determinístico em `src/lib/plateTraffic.ts`; regras em `src/lib/reports.ts`. Visual da NUVMI, sem copiar as telas escuras da referência.
  - **Respostas do dono no Passo 7 (04/12):** (1) Veículos frequentes do coordenador: basta o limite das câmeras que ele já vê. (2) Coerência das câmeras de placa (decidido pelo Claude, como pedido): câmeras internas (Hall · Elevadores, Recepção · Torre 1 e 2) não leem placa; o Residencial Aurora ganhou a câmera "Portaria · Visitantes" (cam-13, unidade Portaria, grupo Portaria e garagem) e segue com 5 câmeras de placa, então o mapa de calor aparece. Por isso a estimativa de dezembro do parceiro Centro-Oeste passou para R$ 602,80 (a fatura de novembro segue R$ 578,80). (3) A qualidade por câmera (24 h × 7 dias) fica liberada para quem corrige leituras. (4) O aviso rápido continua sem link; o "Abrir a ocorrência" do alerta tardio fica na página e pode ser revisto depois.
  - **Passo 9 e 9.1, organização das câmeras, integrações e mapa real (04/12):** ponto de câmeras (lugar físico com endereço, posição, região e etiquetas; câmera herda e pode ter ajuste fino; direção e sentido por câmera), passagem dos textos livres para pontos e regiões, tela `/organizacao` (arrastar, mover em lote, sem ponto, regiões) e cadastro do ponto com CEP e pino, seletor "Onde" único, Central de Integrações (`/integracoes`: centrais, webhooks com teste, histórico, assinatura, novas tentativas e pausa após 20 falhas, chaves de API) e mapas que voltam ao "Mapa simplificado" sem provedor (o motor MapLibre do 9.1 foi trocado por Leaflet no 9.2). Ajustes da seção 0 do PDF: base das porcentagens escrita ("dos veículos", "das passagens"), Hall · Elevadores fora dos filtros de placa, texto do ABC1D23 com o número da lista e frequentes com 2 a 6 passagens por dia.
  - **Passo 8, busca avançada e IA (05/12):** `/busca` "Buscar nas gravações" (Monitoramento): frase em português ("SUV escuro", "moto na calçada à noite") vira pílulas que se podem trocar, ou foto enviada (apagada em 24 h) com caixa sobre o objeto; resultados agrupados (3 fotos por grupo, 10 s), semelhança em palavras ("muito parecido", nunca nota técnica), "Ver o vídeo" 30 s antes, "Cortar este trecho", "Mais como este" (mantém a cor), trilha de 15 min, "Útil / Não é isso" e buscas salvas que viram aviso. Pessoa só por roupa e com motivo; nunca busca de rosto aqui. `/ocr-lpr/busca` (placas): várias placas, pedaços com `?` (`NUV?M4?`, até 7 dias), leituras parecidas marcadas como "possível", excluir moradores e grupos, exportar. Lupa do topo entende placa, câmera, pessoa ou frase e leva para a busca certa. `/busca/rosto` (permissão `search.faces`): só com motivo e origem (lista, pedido de autoridade), foto apagada ao fim, tudo registrado. `/relatorios/contagem` (contagem de pessoas e veículos por linha) e aba "Movimento" na ficha da câmera (mapa de calor). Toda busca entra no registro; ações automáticas aparecem como "Servidor NUVMI", sem IP. Ajustes da seção 0: links do mapa de telas, estatísticas da lista só com 3+ passagens. Regras em `src/lib/search.ts`; índice de exemplo em `src/lib/sceneIndex.ts`; buscas de exemplo em `src/api/seedSearch.ts`. Visual claro da NUVMI, sem copiar as telas da referência.
  - **Passo 9.2, mapa igual ao do VMS antigo (05/12):** Leaflet 1.9 + react-leaflet + leaflet.markercluster no lugar do MapLibre, em todas as telas com mapa. Pino `nuvmi-marker nuvmi-marker--<estado>` (28 px; escolhido 15% maior com anel azul), grupo `nuvmi-cluster` com a cor do pior estado, leque no zoom máximo. `MAP_CONFIG` com os números do VMS antigo. Dados por área visível: `GET /map/cameras?north&south&east&west` (tipo `MapCamera`, `useMapCameras`, espera de 400 ms, atualização a cada 15 s). `/mapa`: cartões de estado que filtram, "Sem localização" leva a `/cameras?location=missing`, busca, "N pontos carregados", "Ver todas", `?camera=` aproxima (zoom 16) e abre o painel (prévia, endereço, posição, última comunicação, dias de gravação, Gravações, Saúde, Ao vivo, Editar). Melhorias sobre o VMS antigo: abre enquadrado nas câmeras, link com `?camera=` aproxima, o aviso de sem posição não cobre o zoom, opção de azulejos escuros. Variáveis: `VITE_MAP_TILE_URL`, `VITE_MAP_TILE_URL_DARK`, `VITE_MAP_ATTRIBUTION` (o OpenStreetMap público só para teste). Sem provedor, o "Mapa simplificado" agora são azulejos desenhados no navegador. Lacunas: pinos de eventos, `leaflet-draw` e câmeras provisionando/desabilitadas na demo.
- Comandos dentro de `NUVMI-Vision-App/`: `npm run dev`, `npm test`, `npm run build` (gera `dist/`).

## Decisões já tomadas (não desfazer)

1. **A demo é separada do site.** Ela fica em `NUVMI-Vision-Demo/` e é publicada em `demo.nuvmi.vision`. Hoje o site não tem links para ela (item 2). Não copie a demo de volta para o site nem para o arquivo portátil. Os testes e o `check` falham se aparecer `data-demo=` ou um link para `demos/*.html`.
2. **O site não tem mais nenhum link para a demo** (04/12). Primeiro saiu "Ver demonstração" do menu do topo; depois os outros 9 links também foram removidos, porque levavam ao mesmo lugar. Os botões que existiam viraram "Solicitar demonstração" (vai para Contato) ou "Conhecer a plataforma" (vai para Plataforma); a faixa "Quer explorar primeiro?" do Contato saiu; textos que convidavam a "explorar a demonstração" foram ajustados. O teste `o site não tem links para a demonstração` garante isso. `site.config.cjs` continua com os endereços, sem uso, para quando a demo voltar.
3. **Nomes nas telas de exemplo são fictícios.** O perfil da demo passou a ser "Carlos Mendes" (`carlos@exemplo.test`, avatar "CM"), nos dois arquivos da demo. A demo guarda dados no navegador (`localStorage`, chaves `nuvmi-vision-demo-v1` e `nuvmi-vision-mobile-v1`) e, ao abrir, troca o nome antigo pelo novo também nesses dados salvos. "Marina" já é um contato na demo; não reutilize.
4. **Canvas de design é uma cópia, não a fonte.** O site foi importado para um canvas do Claude Design (uma prancheta por página): https://claude.ai/artifact/PmgRavbfFuySyJtExRtcZi. Qualquer ajuste combinado no canvas precisa ser feito em `src/` e reconstruído. O canvas não acompanha `src/` sozinho: depois de mudar o site, é preciso reenviar o CSS e as pranchetas. Nunca reenvie `project/canvas.json`, que guarda a posição das pranchetas arrumadas pelo dono.

## O que já foi corrigido (revisão de 03 e 04/12)

- Menu completo a partir de 768 px, com uma versão mais compacta entre 768 e 959 px.
- Palavras grudadas no celular: espaço antes de `<br>` em 5 títulos.
- Topo das páginas internas alinhado com o logo.
- Contraste: faixa verde "Vamos conectar", rótulo de duração do vídeo, legenda do perímetro e título da faixa do aplicativo.
- Texto real com pelo menos 12 px, e legendas em fonte mono com pelo menos 11 px.
- Áreas de toque maiores no rodapé, no caminho de navegação, na tabela de soluções e nos contatos.
- Ordem dos títulos: Soluções ganhou um `h2` só para leitores de tela, e a ilustração do celular tem `aria-hidden`.
- Celular ilustrado da página inicial igual ao da página Aplicativo. A regra `.mobile-promo>div>p` agora não atinge os textos de dentro do celular.
- Captura nova `assets/mobile-previa.webp` (1320×1100), gerada a partir da demo mobile. Ela não tem cursor, barras de rolagem ou texto de rascunho, e mostra o nome fictício.

Textos menores que 11 px dentro das ilustrações (painéis de exemplo, diagrama, barra de título da captura) ficaram assim **de propósito**.

## Revisão de 04/12 (sessão na nuvem)

- `assets/sistema.webp` (página Plataforma) refeita a partir da demo: mostra "Carlos Mendes", sem seta do mouse. Mesmo tamanho, 1348×1496.
- Pendências menores anotadas, ainda não feitas: "Conhecer aplicações" com 11 px em 768 px (Início); "CONECTADA À SUA ROTINA" com 8–9 px (Aplicativo); `assets/mobile-screen.webp` sem uso; rodapé diz "Leitura de placas" e o resto "LPR / OCR"; na demo, "1 de 1 posições ocupadas".

## O que falta

- Publicar de novo o site e a demo (os arquivos `index.html` e `mobile.html` de `NUVMI-Vision-Demo/`), para que as mudanças apareçam para o público.
- Trabalhar na demo em si, que é o próximo grande tema, separado do site. A estrutura e o mapa de telas já estão prontos.
- App React: ligar ao servidor real quando chegar a documentação da API (veja "Como o app React funciona").
- Otimização possível na demo: a imagem `assets/camera-scenes.png` (2,9 MB) vai embutida nos dois arquivos; o site usa uma versão WebP de 352 KB.

## Regras de trabalho

- Responda em português do Brasil.
- Depois de qualquer mudança na demo, rode `npm run build`, `npm test` e `npm run check` dentro de `NUVMI-Vision-Demo/`.
- Depois de qualquer mudança no site, rode `npm run build`, `npm test` e `npm run check`, e confira a página no navegador em 1440, 768 e 390 px.
- Mantenha nomes e dados de exemplo fictícios.
