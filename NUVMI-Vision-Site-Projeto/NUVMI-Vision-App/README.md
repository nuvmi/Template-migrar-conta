# NUVMI Vision — App (React)

Versão em React da demonstração `../NUVMI-Vision-Demo`: as mesmas telas, o mesmo visual e um sistema só para computador e celular. A barra lateral aparece no computador; as abas embaixo aparecem no celular, até 767 px de largura.

O app funciona de dois jeitos:

| Modo | Para quê | Dados | Vídeo |
|---|---|---|---|
| `mock` (padrão) | apresentar e testar sem servidor | dados de exemplo da demonstração, salvos no navegador | imagem ilustrativa ("CENA ILUSTRATIVA") |
| `http` | uso real | API do servidor NUVMI | ao vivo e gravações vindos do servidor |

## Rodar

```bash
npm install
npm run dev        # http://127.0.0.1:5180
npm test           # testes (Vitest)
npm run build      # gera dist/ (abre em qualquer servidor estático; usa endereços #/rota)
npm run preview    # serve dist/ em http://127.0.0.1:5181
```

## Ligar ao servidor real

1. Copie `.env.example` para `.env` e preencha:
   ```
   VITE_DATA_SOURCE=http
   VITE_API_URL=https://endereco-da-api
   VITE_REALTIME_URL=wss://endereco-do-canal   # opcional
   ```
2. Ajuste **um arquivo só**: `src/api/http.ts`.
   - `ENDPOINTS`: os caminhos da API (login, sessão, câmeras, eventos, usuários etc.).
   - `fromServer` / `toServer`: converte os nomes dos campos do servidor para os tipos em `src/api/types.ts`. Por enquanto não há conversão.
   - Login: hoje o app espera `{ token, user }`, envia o token como `Authorization: Bearer` e guarda o token no `sessionStorage`. Se o servidor usar cookie, o app já envia `credentials: 'include'`.
   - Resposta 401: o app mostra a tela "Sessão expirada".
3. Vídeo: o servidor deve responder em `ENDPOINTS.live(câmera, qualidade)` e `ENDPOINTS.playback(câmera, início)` com um destes formatos:

   | `kind` | Formato | Uso típico |
   |---|---|---|
   | `webrtc` | URL WHEP (WebRTC-HTTP Egress) | ao vivo com baixa latência (MediaMTX, go2rtc, Janus…) |
   | `hls` | URL `.m3u8` | ao vivo ou gravação (hls.js, carregado só quando necessário) |
   | `mjpeg` | URL MJPEG | câmeras simples |
   | `file` | MP4/WebM | trechos de gravação |

   Exemplo: `{ "kind": "webrtc", "url": "https://media.exemplo/cam-01/whep" }`.
   A qualidade é `sub` nos mosaicos e miniaturas e `main` na câmera aberta em tela única.
   Se o servidor entregar outro formato, ajuste `video.live`/`video.playback` em `http.ts` e, se precisar, o player em `src/components/VideoPlayer.tsx`.
4. Tempo real (opcional): o WebSocket de `VITE_REALTIME_URL` recebe mensagens JSON `RealtimeMessage`, por exemplo `{"type":"event.created","event":{...}}`, `{"type":"camera.status","cameraId":"...","status":"offline"}` ou `{"type":"invalidate","collection":"cameras"}`. A tela se atualiza sozinha. Se a conexão cair, o app reconecta automaticamente.

As telas não precisam mudar: elas só usam os hooks de `src/api/hooks.ts`.

**Ainda sem endereço na API.** Por enquanto, estas telas usam dados fixos de exemplo, como na demonstração:
- a lista de trechos gravados por dia, na linha do tempo de Gravações (`src/pages/operacao/Gravacoes.tsx`);
- a foto ou o clipe do momento de cada evento (hoje aparece a câmera ao vivo);

**Contadores do topo:** o sino e o número de ocorrências do menu usam `GET /events/summary`, que deve responder `{ "open": 3, "hasNew": true }`. É um pedido pequeno, feito depois que a tela aparece. A lista completa de eventos (`/events`) só é pedida pelas telas que a mostram.

Quando a API tiver esses dados, inclua em `client.ts`, `mock.ts`, `http.ts` e `hooks.ts` e troque nessas telas.

## Abertura rápida

- **Primeira tela:** a Visão geral (`#/inicio`, `src/pages/inicio/VisaoGeral.tsx`). Ela é neutra: logo, saudação e a dica "Use o menu para começar". Não busca câmeras, eventos nem relatórios. O painel com números, câmeras e eventos fica no item **Painel** (`#/painel`). O endereço antigo `#/dashboard` leva ao Painel.
- **Código por tela:** cada tela é um arquivo separado, baixado só quando é aberta (`page()` em `src/routes/lazy.ts`, com `Suspense`). O pacote inicial tem cerca de 135 KB comprimidos; o hls.js só vem quando um vídeo HLS toca.
- **Imagens:** sempre arquivos WebP, nunca base64. A imagem das cenas de câmera (230 KB) só é baixada nas telas que mostram câmeras.
- **Fontes:** WOFF2 com `font-display: swap`. O `index.html` faz preload só da Manrope 400 e 800 (logo e título). As outras fontes são baixadas quando a tela usa.
- **Antes do JavaScript:** o `index.html` mostra uma abertura simples (fundo e "NUVMI · Carregando"), trocada pelo sistema assim que ele carrega.
- **Ao publicar:** ative gzip ou brotli no servidor. Os arquivos de `dist/assets/` têm hash no nome e podem ter cache longo; o `index.html` não deve ter cache. Exemplo para nginx:
  ```nginx
  gzip on; gzip_types text/css application/javascript image/svg+xml;
  location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
  location = /index.html { add_header Cache-Control "no-cache"; }
  ```
- **Como conferir:** `npm run build` mostra o tamanho de cada pedaço. Na aba Rede do navegador, abrir a Visão geral não pode baixar `camera-scenes-*.webp` nem chamar `/events` (só `/events/summary`, depois que a tela aparece).

## Hierarquia, planos e permissões

```
NUVMI (plataforma) → Parceiro (revenda e/ou integrador) → Empresa (empresa, condomínio, grupo, residencial) → Unidades → Câmeras e usuários
                                                                         └→ Grupos (usuários + câmeras da empresa)
```

- **Parceiro:** um cadastro só, com o tipo `kind`: `revenda` (vende com marca própria, tem carteira, planos e limites contratados), `integrador` (instala e mantém as câmeras das empresas que atende) ou `revenda-integrador` (os dois). A coleção continua `resellers` e o campo `resellerId`. O parceiro tem domínio e aplicativos próprios, canais de aviso com contas próprias (SMS, WhatsApp, Telegram; a chave fica só no servidor), intervalo do aviso de câmera com problema, webhooks e token da API.
- **Empresa:** pertence a uma revenda ou é cliente direto da NUVMI (`resellerId: null`). Pode ter um integrador responsável (`integratorId`), que pode ser a própria revenda. Tem plano, unidades, política de segurança padrão e, se quiser, marca própria.
- **Grupo:** junta usuários e câmeras de uma empresa. Privado: só os membros (e gerente, parceiro e plataforma) veem as câmeras do grupo. Público: só organiza e avisa.
- **Oportunidade:** o parceiro reserva um cliente que está negociando; a NUVMI aprova (a reserva vale 90 dias) ou recusa. Um CNPJ não pode ser reservado por dois parceiros ao mesmo tempo.
- **Cobrança:** estimativa do mês por parceiro (por câmera: base + analíticos do plano + dias de gravação; mais um valor por empresa) e faturas. A tabela de preços do app é de exemplo; no sistema real, o cálculo deve vir do servidor.
- **Usuário:** tem dois controles separados: o **papel** (`tier`: equipe NUVMI, revenda, gerente, coordenador, operador, residencial) e o **perfil de acesso** (`role`: modelo de permissões). As permissões podem ser personalizadas (`permissions`); `null` usa as do perfil.
- **Regras** (em `src/lib/permissions.ts`; o servidor real precisa aplicar as mesmas):
  - ninguém libera uma permissão que não tem;
  - um analítico que não está no plano da empresa não pode ser liberado;
  - ao salvar, as permissões travadas ficam como estavam.
- **Segurança por usuário:** autenticador (MFA), sessões simultâneas, bloqueio por tentativas, tempo de inatividade, IPs permitidos, horários, validade do acesso e acesso pelo aplicativo. Quando o campo do usuário fica vazio, vale o padrão da empresa.
- **Quem vê quais câmeras** (`src/lib/visibility.ts`): equipe NUVMI vê tudo; equipe do parceiro, as empresas que vende ou atende; gerente ou administrador, a empresa inteira; os demais, a própria empresa menos as câmeras de grupos privados de que não são membros, e só a própria unidade se tiverem uma. As telas usam `useVisibleCameras()` e `useVisibleEvents()`; com o servidor real a lista já deve chegar filtrada.
- **Entrar como usuário (suporte):** `POST /auth/impersonate {userId, reason}` devolve a sessão da pessoa com `impersonator {id, name, reason, startedAt}`; `POST /auth/impersonate/stop` devolve a sessão original. O servidor registra início e fim em `/audit`. Regra em `src/lib/impersonation.ts`: precisa de `users.impersonate`, alvo ativo, abaixo na hierarquia e dentro do alcance (parceiro: empresas que vende ou atende; gerente e coordenador: a própria empresa); sem entrar de novo antes de voltar.
- **Segurança pública:** `User.publicSecurity`, só a equipe NUVMI marca. Permissões com `restricted: true` (hoje `plates.restricted`) só valem para esses usuários, mesmo se marcadas.
- **Condomínios:** `Company.housing` guarda a configuração e os blocos gerados (`src/lib/housing.ts`); o morador tem `User.apartment {blockId, number}`.
- **Câmeras (cadastro completo):** o registro tem conexão (`rtsp`, `p2p`, `onvif` ou `push`), gravação com agenda, algoritmos por câmera, endereço, região e ponto, botões de ação e sistemas públicos. Credenciais nunca vêm no registro:
  - `PUT /cameras/:id/secrets` grava senha, código de verificação e valores de cabeçalhos (só escrita);
  - `POST /cameras/:id/secrets/reveal` devolve as credenciais para quem tem `cameras.credentials` e registra em `/audit`;
  - `POST /cameras/test-connection` testa sem salvar e informa o servidor de vídeo escolhido;
  - `GET /cameras/:id/health` (disponibilidade, quedas, algoritmos, sinal, IPs do firewall) e `POST /cameras/:id/restart`.
  - O servidor escolhe o servidor de vídeo (menos ocupado e mais próximo) ao ativar; rascunho (`status: 'draft'`) não conta no plano nem na cobrança.
- **Cortes e timelapses (Passo 2):** coleções `clips` e `timelapses` (o servidor filtra: cada pessoa vê os próprios; com `recordings.team`, os da empresa). `POST /clips` e `POST /timelapses` criam (o servidor numera o protocolo por empresa, põe na fila e calcula o SHA-256 de cada arquivo); `POST /{clips|timelapses}/:id/download` devolve o endereço e registra quem baixou e de qual IP; `POST …/links {hours, password?}` cria link de compartilhamento (a senha fica só no servidor); `DELETE …/links/:linkId` revoga; `POST …/extend {validUntil}` prorroga até o limite do plano (`Plan.clips {maxHours, maxDays}`); `POST …/retry` tenta de novo. O corte é uma cópia: continua existindo depois que a gravação original vence. Regras em `src/lib/clips.ts`.
- **Avisos e alarmes (Passo 3):**
  - `GET/PATCH /me/alert-prefs`: preferências de quem está logado (matriz tipo de aviso × canal, unidades, sons por prioridade, volume, silêncio, "Não perturbe", resumo de saúde). `/alert-policies` (id = empresa): padrão por perfil e bloqueio das críticas; o servidor aplica o bloqueio.
  - Regras de alarme continuam em `/perimeters` (`Perimeter` ganhou `kind` detecção/pânico, `priority`, `shape` polígono ou linha em frações 0–1, `objects`, `trigger`, ajuste fino, `windows` que podem atravessar a meia-noite, `notify` e `responses`); os campos antigos (`mode`, `schedule`, `type`, `zone`) seguem preenchidos.
  - `POST /events/:id/classify {classification, reason?, note?}` resolve a ocorrência como confirmado, falso positivo (motivo obrigatório) ou teste; `POST /events/:id/dispatch` reenvia à central; `POST /alerts/simulate {ruleId?}` cria uma ocorrência de teste.
  - Centrais em `/monitoring-centrals` (do parceiro); `PUT /monitoring-centrals/:id/token` (só escrita) e `POST …/test`. A empresa guarda `monitoring {centralId, account, partition}` e `businessHours`. A ocorrência traz `dispatch` (aguardando confirmação, enviado, recebido, falhou, não enviado) com o histórico.
  - Regras em `src/lib/alarmRules.ts` e `src/lib/alertPrefs.ts`. A regra guarda `companyId` (no botão de pânico, que não tem câmera, é ele que diz de quem é; só quem vê a empresa vê o botão).
  - `/minha-empresa` ("Minha empresa", permissão `company.manage`): o administrador da empresa liga a central e define o horário comercial sem passar pelo cadastro de empresas do parceiro.
- **Supervisão (Passo 4):**
  - **Registro de atividades** (`/auditoria`, permissão `logs.view`; exportar com `logs.export`). A coleção `audit` vem filtrada pelo servidor: todos veem a própria atividade (Meu perfil); o administrador vê a empresa; o coordenador, o que envolve os grupos dele; o parceiro, as empresas que atende. Cada registro (`AuditEntry`) tem código fixo do catálogo (`src/lib/audit.ts`), frase, categoria (vídeo, alterações, downloads, login e segurança, suporte, dados sensíveis, páginas visitadas), objeto, "antes e depois" dos campos, sessão, IP, cidade aproximada e aparelho, resultado (ok, negado, falhou).
  - **Nunca editado nem apagado:** `POST/PATCH/DELETE /audit` é recusado e a tentativa entra no registro. Cada registro tem número sem buraco por empresa (`seq`) e o resumo do anterior (`prevHash` → `hash`): `GET /audit/verify?companyId=` confere a corrente. Na demonstração o resumo é simples (não criptográfico); o servidor real usa SHA-256.
  - Vídeo: a tela avisa começo, "continua" (30 s) e fim em `POST /audit/video`; o servidor junta em UM registro por sessão. `POST /audit/page` (só para quem tem "Registrar também as páginas visitadas" — a auditoria de ações não pode mais ser desligada), `POST /audit/sensitive` (ex.: "Mostrar" o RTSP), `POST /audit/:id/open` (abrir um registro também é registrado), `POST /audit/export` (CSV ou PDF assinado, com o resumo no rodapé), `POST /audit/:id/undo` (desfazer cria registro novo).
  - **Acessos fora do padrão** (`/security-alerts`, `PATCH` para visto/resolvido): login de local novo, senhas erradas (trava a conta; `POST /users/:id/unlock` registra quem destravou), muitos downloads, fora do horário, sessão dupla, muitas câmeras. Limites por empresa em "Minha empresa" (`Company.supervision`; padrão NUVMI 20 downloads/h, 30 câmeras/10 min, pedido expira em 6 h). Tipos de aviso novos na matriz do Passo 3: "Segurança da conta" e "Solicitações de acesso". O prazo de guarda vem do plano (`Plan.auditDays`).
  - **Solicitações de acesso** (`/solicitacoes`, coleção `accessRequests`, número `SOL-AAAA-NNNN`): pedido de câmera de outra empresa (`GET /access-requests/directory` lista nome e local, sem imagem), permissão extra (botão "Pedir permissão" onde a ação está bloqueada) e conta nova pela tela de login (`/pedir-acesso`, `POST /public/account-requests` com o código da empresa, `Company.accessCode`). Respostas em `POST /access-requests/:id/decision`: aprovar com condições (ao vivo, gravação do período, baixar; 24 h, 7 dias ou até revogar), enviar só um corte (Passo 2) ou recusar com motivo. Sem resposta, expira. `POST …/revoke` corta na hora. Quem pediu abre `/acesso-liberado/:id`, que só toca aquelas câmeras e aquele período (`grantAllows` em `src/lib/requests.ts`; o servidor confere de novo a cada pedido de vídeo). Decide: administrador da empresa dona ou coordenador do grupo das câmeras (`requests.decide`).
- **Saúde das câmeras e servidores (Passo 5):**
  - **Painel** `/saude` (Equipamentos, permissão `health.view`): cards (funcionando, sem sinal, sem gravar, imagem com problema, em manutenção) que filtram a lista "Precisa de atenção" em ordem de urgência (regra crítica ativa agora e sem gravar primeiro; manutenção no fim, em cinza), agrupamento por local ("Rede do local caiu: 3 câmeras"), quem cuida ou "Abrir chamado"/"Ver ao vivo", barras de 30 dias e disponibilidade por unidade, "Atualizado há…" e faixa amarela se os dados atrasarem mais de 2 min. Cliente vê "Gravação garantida: N dias" e aviso se alguma câmera grava menos que o plano.
  - **Verificações automáticas** (o servidor roda; a demonstração usa as mesmas regras de `src/lib/health.ts`): sem sinal, conexão instável, sem gravar, gravação picotada, tampada, posição alterada, desfocada, escura, relógio errado e inteligência parada. Ligadas por padrão; desligar numa câmera pede motivo e fica no registro (`PUT/DELETE /cameras/:id/checks/:check`). Limites por empresa em `Company.healthLimits` (padrão NUVMI: 60 s sem sinal, 2 min sem gravar, 5 falhas/h, 35% de mudança, 90% escura, 2 min de relógio). `POST /cameras/:id/reference` grava a imagem de referência.
  - Coleções `GET /health/problems`, `/health/maintenances`, `/health/tickets`, `/health/notices` e `/video-servers` (o servidor filtra pelo que a pessoa vê).
  - **Manutenção** `POST /cameras/:id/maintenance {reason, note, until}` e `POST /health/maintenances/:id/end`: os avisos pausam até o prazo; vencido o prazo com o problema ainda lá, o aviso volta com "manutenção vencida".
  - **Chamados** `POST /health/tickets` (câmeras, problemas, integrador ou técnico, nota; o servidor anexa a última imagem boa) e `PATCH /health/tickets/:id` (aberto → a caminho → resolvido; "resolvido" fica "verificando" até a verificação passar).
  - `POST /cameras/:id/restart` (stream) e `POST /cameras/:id/reboot` (câmera, se ONVIF).
  - **Servidores** `/servidores` e `/servidores/:id` (Plataforma, `server.view`; o parceiro vê só o servidor dele): CPU, memória, disco de vídeo, rede, dias garantidos, GB por câmera, previsão de disco cheio abaixo de 30 dias. Sem dado recente: "Sem dados há N min", nunca 0%. `GET /video-servers/:id/cameras` (dias realmente gravados) e `POST /cameras/:id/move {serverId}` (só equipe NUVMI). `/servidor` e `/armazenamento` redirecionam.
  - **Relatório de disponibilidade** `/saude/relatorio` → `POST /health/report {month, unitKeys}`: por unidade e câmera, % no ar, % gravando, quedas e maior queda; manutenção à parte. Envio mensal por e-mail em `Company.healthReport`.
  - **Retenção acima do plano:** usuário da empresa que pede mais dias que o plano gera uma solicitação `retention` (vale o do plano até a aprovação do parceiro ou da NUVMI).
  - Permissões novas: `health.view`, `health.maintenance`, `health.tickets`, `health.checks` (só administrador), `health.report`; também `facial.restricted` (alertas de pessoas procuradas). Dados de exemplo em `src/api/seedHealth.ts`.
- **Respostas do dono (04/12, depois do Passo 5):**
  - **Tabela de preços editável:** começa com valores de exemplo (`DEFAULT_BILLING_RATES` em `src/pages/plataforma/commercial.ts`). A equipe NUVMI muda em Cobrança › "Editar tabela de preços" (por câmera, por empresa, por analítico e por faixa de dias de gravação) ou volta ao exemplo. Fica em `Settings.billingRates` (`PATCH /settings`); o servidor deve aceitar só da equipe NUVMI e registrar a troca (`billing.rates`). Faturas já emitidas não mudam.
  - **Convênios públicos:** dois de exemplo, Córtex (Ministério da Justiça e Segurança Pública) e Detecta (SSP de São Paulo), em `publicSystemCatalog` (`src/lib/cameraSetup.ts`). Dados salvos com os ids antigos são convertidos ao abrir.
  - **Órgãos verificados:** lista de exemplo em `verifiedAgencies` (`src/lib/requests.ts`): Polícia Militar, Polícia Civil, Guarda Civil Municipal, Polícia Federal, Polícia Rodoviária Federal, Corpo de Bombeiros, Ministério Público, Poder Judiciário e Defesa Civil. O pedido ganha o selo quando o e-mail é do domínio oficial do órgão (na demo, domínios `*.exemplo.test`) ou a pessoa é usuária de segurança pública. A lista aparece no fim de Solicitações.
- **Listas de alerta (Passo 6):**
  - **Tela** `/listas-alerta` (Inteligência; substitui "Pessoas de referência", e `/facial/pessoas` leva à aba Pessoas): abas Placas, Características, Comportamento, Pessoas e Possíveis clones. Cada linha mostra alvo, categoria e motivo, prioridade, onde vale, quem é avisado, validade ("vence em 3 dias · Renovar") e os últimos 30 dias (avisos, confirmados, falsos). Aviso "N vencem nesta semana". Importar planilha com prévia dos erros. Alertas recebidos de parceiros ou órgãos têm selo e são só leitura.
  - **Cadastro** (`/listas-alerta/novo`, `/:id/editar`): o quê (placa antiga ou Mercosul, com a conversão; pedaço da placa com "?", como `NUV?M4?`, mais modelo, cor e tipo; N passagens em M minutos; pessoa), por quê (categoria fixa, motivo obrigatório, anexo), onde e quando (unidades ou câmeras, vazio = todas; janelas que atravessam a meia-noite; validade obrigatória: padrão 90 dias, máx. 1 ano, pessoa máx. 90 dias), quem é avisado (prioridade, grupos e pessoas, central, corte automático) e compartilhar (só eu, grupos, empresa, parceiros — parceiros só o administrador). Categorias: Furto ou roubo, Suspeito no local, Proibido de entrar, Desaparecido, Clonado ou adulterado, Comportamento, Outro (pede descrição); Furto e Desaparecido nascem críticos.
  - **Leitura parecida:** trocas comuns 0↔O↔D, 1↔I, 8↔B, 5↔S, 2↔Z. Um caractere trocado vira "possível" (aviso amarelo) com o caractere marcado; "Só placa exata" desliga isso.
  - **Conferência:** o alerta é uma ocorrência em `/alertas` com a etiqueta "Lista" (`VmsEvent.watchHitId`) e abre em `/alertas/:id`: imagem, lido × na lista, por que avisou, por onde passou nas últimas 24 h e "É o veículo / Não é / Não sei". "É o veículo" envia à central (se a empresa tiver), gera o corte de 30 s antes e depois e avisa os grupos. "Não é" pede o motivo; "Veículo já recuperado" sugere encerrar o cadastro. Passagens da mesma placa em 10 min viram um alerta só; comportamento mostra as N passagens.
  - **Possível clone:** a mesma placa lida em dois lugares longe demais para o tempo (velocidade acima de 150 km/h e distância de pelo menos 5 km) gera um par para avaliar com as duas passagens, distância, tempo e velocidade. "É clone" cria um alerta "Clonado ou adulterado"; "Não é" pede o motivo. Diferenças só de leitura (0↔A, 8↔I, 1↔B) não contam.
  - **Pessoas (LGPD):** só administrador ou quem tem `faces.manage` ("Cadastrar e ver pessoas de interesse"). Campos mínimos: referência (PES-0007), nome opcional, categoria (desaparecido, proibido, suspeito), motivo e base, 1 a 5 fotos com checagem de qualidade; sem CPF, endereço, filiação ou antecedentes. Validade até 90 dias; ao vencer, as fotos são apagadas e o registro mostra "fotos apagadas por vencimento". O alerta de rosto é sempre "possível correspondência (87%)" lado a lado, e nada sai para fora antes da confirmação. O operador vê a comparação, mas não a galeria; cada abertura da galeria entra no registro. "Pessoa localizada" encerra e apaga as fotos. Na demonstração as fotos são figuras genéricas.
  - **Vencimento:** o servidor avisa quem cadastrou 7 dias antes e no dia (registro `watch.remind`); vencido sai da lista principal e para de avisar.
  - **API:** coleções `GET /watchlists` (pessoas sem as fotos), `/watchlists/hits`, `/plates/clones`, `/plates/reads`; ações `POST /watchlists`, `PUT /watchlists/:id`, `POST /watchlists/:id/renew {validUntil, reason}`, `POST /watchlists/:id/status {status, reason}`, `POST /watchlists/import {rows}`, `POST /watchlists/photos/check {src}`, `GET /watchlists/:id/photos` (registrado), `GET /watchlists/hits/:id` (dados da conferência), `POST /watchlists/hits/:id/answer`, `POST /plates/clones/:id/answer`. O servidor real compara as leituras com as listas, agrupa, detecta clones e faz os vencimentos; a demonstração usa as mesmas regras de `src/lib/watchlists.ts`.
  - **Permissões:** `lists.view` (ver listas; administrador e coordenador), `plates.lists` (criar e editar; coordenador só nos grupos dele), `faces.manage` (pessoas; o coordenador não recebe por padrão), `clones.review` (administrador, coordenador e central), `events.handle` (conferir o alerta: quem o recebe). Importar e compartilhar com parceiros: administrador. Dados de exemplo em `src/api/seedWatch.ts`.
- **Relatórios de placas (Passo 7):**
  - **Menu** "Relatórios" (`/relatorios`): lista lateral só com os relatórios que a pessoa pode abrir, cada um com uma linha de explicação, e "Seus envios" (agendados, com pausar, enviar agora na demo, excluir e histórico). A Disponibilidade das câmeras (Passo 5) entra na lista.
  - **Movimento** (`/relatorios/movimento`): pílulas de unidade, câmeras, período (hoje, ontem, 7 e 30 dias, personalizado), escala automática (até 2 dias por hora, até 31 por dia, depois por semana) e "Comparar com" (padrão: média do mesmo dia da semana nas últimas 4 semanas). Quatro números (passagens com % sobre o normal, veículos diferentes, hora mais cheia, não cadastrados), gráfico hoje × dia normal (hora em andamento tracejada, futuro não desenhado; clicar numa hora abre `/ocr-lpr` filtrado), barras por câmera, tipo e "quem passou", e "Placas lidas inteiras". Nenhuma placa nesta página.
  - **Veículos frequentes** (`/relatorios/frequentes`): placa, veículo, passagens, dias, primeira e última vez, horário típico ("dias úteis, 07h–08h") e situação; filtros só não cadastrados, N dias e só à noite (22h–05h); ações Cadastrar na portaria, Pôr em lista (abre o cadastro do Passo 6 já preenchido por `?placa=&motivo=`) e Ver passagens.
  - **Investigação** (`/relatorios/andaram-juntos` e `/relatorios/mesmos-pontos`, permissão `reports.investigate`, que o operador não tem): motivo obrigatório (ocorrência aberta, autoridade, cliente ou outro), faixa amarela avisando que a pesquisa é registrada, registro com placa, período e motivo, rodapé "Exportado por … · motivo: …" e sem agendamento. Andaram juntos: diferença de 30 s a 10 min (padrão 2 min), mínimo de vezes (padrão 3), período limitado à guarda das leituras, "esconder moradores", detalhe do par com linha do tempo e "Ver os N vídeos" (cortes do Passo 2). Mesmos pontos: 2 a 5 trechos (câmera, data, início e fim; padrão 10 min) e "pelo menos N de M".
  - **Mapa de calor** (`/relatorios/mapa-de-calor`): só com 5 ou mais câmeras de placa com localização (na demo, o Residencial Aurora tem 5: Portaria · Entrada, Saída e Visitantes, Garagem · Bloco A e B; câmeras internas como Hall · Elevadores e as Recepções não leem placa); círculos por câmera, controle de hora 00h→23h e lista de câmeras sem localização com "Definir no mapa".
  - **Leituras para corrigir** (`/relatorios/leituras-para-corrigir`, `reads.fix`): leituras abaixo de 80% ou pela metade, com sugestão pelas trocas 0↔O↔D, 1↔I, 8↔B, 5↔S, 2↔Z, preferindo placas conhecidas. Confirmar, Digitar ou Ilegível; a original fica guardada. Se a placa corrigida está numa lista, nasce o alerta tardio ("lida errado às 14:40, corrigida às 15:45"). A "Qualidade por câmera" (últimas 24 h × 7 dias anteriores, a mesma conta da Saúde) fica liberada para quem corrige leituras (`/reports/quality`, para quem tem `reads.fix` ou `reports.view`). A queda de leituras inteiras de uma câmera vira o aviso "Verificar foco e ângulo da câmera de placa" na Saúde (`plate_reads`).
  - **Exportar e agendar:** PDF e planilha (na demo, o PDF é uma página pronta para imprimir e a planilha é CSV). Agendamento diário, semanal ou mensal, com dia, hora, destinatários (usuários da empresa ou e-mails aprovados pelo administrador) e formato; os números vão como anexo, a lista de frequentes vai como link que pede login.
  - **Permissões novas** (grupo "Relatórios"): `reports.view`, `reports.frequent`, `reports.investigate`, `reads.fix`, `reports.schedule`. Regras em `src/lib/reports.ts`; tráfego de exemplo gerado sempre igual em `src/lib/plateTraffic.ts` (cerca de 1.080 passagens por dia no Residencial Aurora, com os casos do PDF: ABC1D23 seguido por RTA4B21, PRS3T45 todo dia útil às 7h, leitura ABC1O23 para corrigir); envios em `src/api/seedReports.ts`. Novos endereços na API: `/reports/context`, `/reports/:tipo`, `/plates/passages`, `/plates/corrections`, `/vehicles`, `/reports/export`, `/reports/schedules`.
- **Organização das câmeras e integrações (Passo 9 e 9.1):**
  - **Ponto de câmeras:** o lugar físico (portão, poste) com nome, unidade, endereço (o CEP preenche rua, bairro e cidade), posição, foto, observação, região e etiquetas. A câmera herda endereço e posição do ponto; com "Ajuste fino" guarda a própria posição. Direção (0–359°) e sentido (entrando, saindo, os dois) são de cada câmera. Regiões são do parceiro; etiquetas são livres; nenhuma das duas muda quem vê o quê.
  - **Passagem dos dados:** textos iguais de "Ponto de câmeras" na mesma unidade (sem acento e sem maiúscula) viraram um ponto, os de "Região ou município" viraram regiões, o endereço do ponto veio da primeira câmera e as diferenças ficaram como ajuste fino (`migrateFreeText` em `src/lib/organization.ts`; vale também para quem já tinha a demonstração aberta). Na demo, Acesso · Serviço e Garagem · Visitantes ficam sem ponto.
  - **`/organizacao`:** árvore Empresa › Ponto › Câmera com visões por empresa, região ou etiqueta; arrastar câmera para outro ponto (no celular e pelo teclado, "Mover para…"), marcar várias e mover ou pôr etiqueta de uma vez, "Desfazer", caixa "Câmeras sem ponto" (também na Saúde como pendência de cadastro) e regiões. Cada mudança entra no registro ("Portaria · Saída movida de Acesso de veículos para Portão principal"). `/organizacao/pontos/:id` (e `/novo`) é o cadastro do ponto com CEP e pino no mapa.
  - **Wizard da câmera, etapa 5:** seletor "Ponto" com "+ Criar ponto" no lugar dos textos livres; escolher o ponto preenche endereço e posição; pino e cone da direção no mapa.
  - **Seletor "Onde"** (`src/components/WherePicker.tsx`): o mesmo em Relatórios, Leituras para corrigir, Mapa de calor, Gravações, Mapa e Listas de alerta. Árvore Empresa › Unidade › Ponto › Câmera com busca, abas Região e Etiqueta, resumo no botão; nos relatórios de placa só aparecem câmeras que leem placa.
  - **`/integracoes`:** cartões de Centrais de monitoramento (saiu de Minha empresa, que ficou só com um link), Webhooks, Chaves de API e Botões e órgãos públicos (só a contagem). Webhooks com 8 eventos, filtros, modelos prontos "n8n da NUVMI" (um caminho por evento: `/placa-alerta`, `/face-alerta`, `/alarme`) e "Genérico (JSON)", formato "Padrão NUVMI (v1)" ou modelo próprio (valores escapados; HTML e JSON quebrado não salvam), "Enviar exemplo" antes de salvar, só https e nunca rede interna, assinatura `X-Nuvmi-Signature: t=…,v1=HMAC-SHA256` e `X-Nuvmi-Event-Id`, segredo mostrado uma vez, novas tentativas em 1 min, 5 min, 30 min e 2 h, envios guardados 30 dias com "Reenviar", pausa sozinha depois de 20 falhas seguidas com aviso no sino e por e-mail. Imagens só como link de 24 h; dados de rosto só com a opção ligada e a permissão `integrations.faces`; nunca CPF. Chaves de API `nvm_live_…` mostradas uma vez, com escopos, validade, último uso (data e IP), revogar e renovar; cada chamada entra no registro como "Integração: <nome>".
  - **Mapa (9.1 e 9.2, Leaflet como no VMS antigo):** componentes em `src/components/map/` (CameraMap, PinPicker, RouteMap, HeatMap), usados em `/mapa`, no wizard, no cadastro do ponto, na Organização, no Possível clone, no Mapa de calor e na Saúde. Motor: Leaflet 1.9 + react-leaflet + leaflet.markercluster, carregados só nas telas com mapa (pedaço `map-*.js`). Pino `nuvmi-marker nuvmi-marker--<online|offline|degraded|provisioning|disabled>` de 28 px (escolhido: `--selected`, 15% maior e anel azul); grupo `nuvmi-cluster` de 40 px com a cor do pior estado de dentro, leque no zoom máximo e aproximar ao clicar. Ajustes em `MAP_CONFIG` (`config.ts`): centro do Brasil e zoom 4 só sem câmeras, uma câmera no 15, escolhida no 16, espera de 400 ms na área e atualização a cada 15 s. Azulejos: `VITE_MAP_TILE_URL`, `VITE_MAP_TILE_URL_DARK`, `VITE_MAP_ATTRIBUTION` e `VITE_MAP_KEY` (opcional, troca `{key}`). Sem endereço, ou se os azulejos falharem, aparece o "Mapa simplificado" (ruas genéricas desenhadas no navegador, posições reais). O servidor público do OpenStreetMap só serve para teste; em produção, provedor com contrato ou azulejos próprios. O crédito fica sempre visível.
  - **`/mapa` (9.2):** cartões de estado que filtram (Total, Online, Offline, Com falha; Provisionando e Desabilitadas quando houver; "Sem localização" leva a `/cameras?location=missing`), busca, "N pontos carregados" da área visível (`GET /map/cameras?north&south&east&west`, `useMapCameras`), "Ver todas" e `?camera=` (aproxima e abre o painel com prévia, endereço, posição, última comunicação, dias de gravação e os botões Gravações, Saúde, Ao vivo e Editar). O link antigo `?cameraId=` continua valendo. O aviso de câmeras sem posição fica à esquerda e não cobre os botões de zoom.
  - **Permissões novas:** `org.view`, `org.edit`, `regions.edit` (só equipe NUVMI e parceiro), `integrations.view`, `integrations.edit`, `integrations.faces`. Regras em `src/lib/organization.ts` e `src/lib/integrations.ts`; exemplos em `src/api/seedOrg.ts`. Novos endereços na API: `/points`, `/points/move`, `/cameras/tags`, `/cameras/:id/placement`, `/regions`, `/geo/cep/:cep`, `/geo/reverse`, `/integrations/webhooks` (+ `/:id/secret`, `/sample`), `/integrations/deliveries/:id/resend`, `/integrations/keys` (+ `/:id/revoke`, `/:id/renew`), `/integrations/notices`. O endereço do n8n vem de `VITE_N8N_BASE_URL`.
- **Busca avançada e IA (Passo 8):**
  - **`/busca` "Buscar nas gravações"** (Monitoramento, permissão `search.description`): por frase ("SUV escuro", "moto na calçada à noite", "caminhão de mudança") ou por foto. A frase vira pílulas ("Tipo: SUV", "Cor: escura", "Lugar: calçada") que se trocam ou tiram; termos sensíveis (cor de pele, religião etc.) são ignorados com aviso. A foto é apagada em 24 h; a pessoa marca a caixa sobre o objeto. Período, câmeras pelo seletor "Onde" e parte do dia.
  - **Resultados:** agrupados (10 s na mesma câmera, até 3 fotos por grupo), 24 por página, semelhança em palavras ("muito parecido", "parecido", "pode ser"), nunca nota técnica. Cada resultado: "Ver o vídeo" (abre Gravações 30 s antes), "Cortar este trecho" (Gravações com `ate=` e `corte=1`), "Mais como este" (mesmo tipo, mantém a cor se pedido), trilha nas outras câmeras em 15 min, "Útil" / "Não é isso" com motivo (fica para melhorar a busca).
  - **Pessoas:** só por roupa e objetos, com motivo obrigatório na sessão; a busca por descrição nunca procura rosto. Buscas recentes (as 20 últimas) e salvas; uma busca salva pode virar aviso (Listas de alerta, Características).
  - **Placas (`/ocr-lpr/busca`):** várias placas de uma vez, pedaços com `?` (`NUV?M4?`, no máximo 7 dias), leituras parecidas (0↔O↔D, 1↔I, 8↔B, 5↔S, 2↔Z) marcadas como "possível" com o motivo, excluir moradores, funcionários e frota (uma placa pedida inteira nunca é escondida), exportar planilha. Abas em `/ocr-lpr`: Leituras e Buscar.
  - **Lupa do topo:** entende placa inteira ou com `?`, nome de câmera, pessoa ou frase e leva para a tela certa; guarda as 5 últimas buscas.
  - **Rosto (`/busca/rosto`, permissão `search.faces`, só administração/inteligência):** só com motivo e origem (pessoa de uma lista de alerta, pedido de autoridade aprovado, ocorrência); a foto enviada é apagada ao fim; até 30 dias; resultados como "possível correspondência", sempre conferidos. Botões nas listas de alerta e nos pedidos de autoridade.
  - **Contagem (`/relatorios/contagem`)** de pessoas e veículos que cruzam as linhas das regras de alarme, por hora ou dia, com exportação; **aba "Movimento"** na ficha da câmera com mapa de calor de onde as pessoas e os veículos passam.
  - **Dados sensíveis:** "Permitir buscas sensíveis" fica em Minha empresa (permissão `search.sensitive`). Toda busca entra no registro de atividades (`search.description`, `search.photo`, `search.plates`, `search.face`); a foto apagada sozinha aparece como ação do "Servidor NUVMI", sem IP.
  - **Na demo:** o índice de objetos é gerado sempre igual (`src/lib/sceneIndex.ts`), com casos do PDF: SUV escuro, moto na calçada, caminhão de mudança, portão aberto de madrugada, ABC1D23. As imagens das cenas são ilustrativas; a foto enviada é sempre lida como "carro vermelho". Regras em `src/lib/search.ts`; buscas de exemplo em `src/api/seedSearch.ts`. Novos endereços na API: `/search/context`, `/search/describe`, `/search/description`, `/search/uploads`, `/search/trail`, `/search/rate`, `/search/history`, `/search/saved`, `/search/plates` (+ `/export`), `/search/faces` (+ `/:id/export`), `/search/feedback`, `/search/scene-count`, `/search/scene-heat` e `/companies/:id/search-sensitive`.
- **Endereços novos na API** (em `http.ts`): `/audit`, `/groups`, `/opportunities`, `/invoices`, `/plans`, `/sessions`, `/users/:id/mfa` (POST começa, DELETE desativa), `/users/:id/mfa/confirm` e `/users/:id/password`. A sessão (`/auth/session`) deve trazer `id`, `tier`, `platformAccess`, `companyId`, `resellerId`, `unitId`, `publicSecurity` e as `permissions` efetivas de quem entrou.

## Estrutura

```
src/
  api/          contrato (client.ts), tipos, dados de exemplo (mock.ts, seed.ts), servidor real (http.ts), hooks
  components/   peças de interface (ui.tsx), câmera (CameraTile), player de vídeo (VideoPlayer), avisos e janelas (feedback)
  layout/       moldura do computador e do celular, menu, busca, notificações
  pages/        telas por grupo (veja src/pages/README.md)
  styles/       CSS da demonstração, sem alteração (o de celular vale até 767 px) + app.css
  lib/          funções puras e datas
```

## Observações

- No modo `mock`, "hoje" é 01/12/2026, a data da demonstração. No modo `http`, é a data atual.
- `seed.ts` veio dos dados da demonstração; parceiros integradores, grupos, oportunidades e faturas de exemplo foram acrescentados depois.
- O grupo **Plataforma** do menu (Parceiros, Empresas, Oportunidades, Cobrança) só aparece quando a sessão traz `platformAccess: true`. O servidor real deve mandar esse campo para o dono da plataforma e as revendas.
- Os dados de exemplo são fictícios.
