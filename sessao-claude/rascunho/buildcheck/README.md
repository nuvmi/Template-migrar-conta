# NUVMI Vision — Site institucional

Site comercial responsivo da NUVMI Vision, alinhado à identidade do sistema e do aplicativo. Entrega preparada para revisão em 2 de dezembro de 2026. O domínio público não foi alterado.

## Abrir agora

Abra **NUVMI-Vision-Site.html** em um navegador moderno. O arquivo incorpora as páginas, fontes, imagens e vídeo. Não precisa de instalação para apresentar o site. As demonstrações não estão incorporadas: elas ficam no projeto separado `../NUVMI-Vision-Demo` (veja “Demonstração separada”).

Os links de WhatsApp, e-mail, Instagram e documentos institucionais usam canais externos e precisam de conexão. As interfaces demonstrativas usam dados de exemplo; não recebem imagens reais de câmeras.

## Páginas incluídas

| Arquivo estático | Página |
| --- | --- |
| `dist/index.html` | Início |
| `dist/plataforma.html` | Plataforma |
| `dist/solucoes.html` | Visão geral das soluções |
| `dist/solucoes/vms.html` | VMS em nuvem |
| `dist/solucoes/lpr-ocr.html` | Leitura de placas |
| `dist/solucoes/reconhecimento-facial.html` | Reconhecimento facial |
| `dist/solucoes/analytics.html` | Analytics |
| `dist/aplicativo.html` | Aplicativo / experiência mobile pela web |
| `dist/segmentos.html` | Seis cenários de aplicação |
| `dist/contato.html` | Contato comercial |
| `dist/404.html` | Página não encontrada |

## Demonstração separada

O sistema demonstrativo (“Ver demonstração”) e a demo mobile não fazem mais parte do site. Eles ficam no projeto `../NUVMI-Vision-Demo` e são publicados à parte, em `https://demo.nuvmi.vision/`.

- O site só aponta para a demo. Os botões abrem o endereço em nova aba, e nada da demo é carregado pelo site.
- Os endereços ficam em `site.config.cjs` (`demoUrls`). Se mudarem, edite esse arquivo e rode `npm run build`.
- A demo pode ser atualizada e publicada sem reconstruir o site, e o site sem mexer na demo.

## Comportamento do site

- Navegação responsiva e menu mobile com controle por teclado.
- Abas de ao vivo, eventos e gravações com associação acessível e navegação por setas.
- Vídeo de 25 segundos em diálogo, iniciado pelo visitante e pausado ao fechar.
- Perguntas frequentes expansíveis.
- Contato com revisão da mensagem antes de continuar no WhatsApp.
- Mensagem invalidada se o visitante altera o formulário depois de prepará-la.
- Links para as demonstrações do sistema e mobile, que abrem em nova aba no subdomínio da demo.
- Estado 404, títulos e descrições próprios por página e links relativos na versão estática.

O formulário prepara o texto no navegador. Não há servidor de leads, disparo de e-mail, CRM, pagamento ou envio automático. O visitante confirma o envio no WhatsApp. Os dados do formulário não são persistidos pelo site.

As demonstrações, publicadas à parte, preservam o funcionamento dos projetos anteriores, incluindo o armazenamento local de preferências e dados demonstrativos no domínio da demo. Esse comportamento é distinto do formulário comercial, que não grava os campos.

## Editar e reconstruir

Requer Node.js 18 ou superior. O projeto não tem dependências npm de execução ou build; não é necessário instalar pacotes.

```bash
npm run build
npm test
npm run check
npm run dev
```

O servidor de desenvolvimento informa o endereço local. Aceita `--port` e `--host`:

```bash
npm run dev -- --port 5173 --host 127.0.0.1
```

### Organização

- `content/`: conteúdos das soluções e segmentos.
- `src/components.cjs`: cabeçalho, rodapé, ícones, marca e componentes comuns.
- `src/pages.cjs`: estrutura e conteúdo de cada página.
- `src/styles.css`: identidade visual e regras responsivas.
- `src/interactions.js`: menu, abas, vídeo e formulário.
- `src/portable.js`: navegação da versão em arquivo único.
- `site.config.cjs`: endereços da demonstração separada.
- `assets/`: marca existente, fontes locais, imagens e vídeo.
- `scripts/build.cjs`: geração das páginas e do HTML portátil.
- `scripts/check.cjs`: checagem de links, âncoras, ativos e estrutura.
- `tests/`: testes significativos do contato e da navegação.
- `dist/`: saída estática pronta para um serviço de hospedagem.
- `docs/`: inventário, fontes e registro de validação.

O script opcional `node scripts/review.cjs` cria duas páginas temporárias em `dist`: `__review.html` (viewports de 390 e 320 px) e `__portable.html`. Use apenas para revisão local. Um novo `npm run build` remove esses dois arquivos antes de reconstruir a saída publicável. Eles não estão incluídos na saída final empacotada.

## Publicação

Publique **o conteúdo de `dist/`** como um site estático. Configure o provedor para usar `404.html` nas rotas inexistentes. Não é necessário redirecionar todas as rotas para a home: a saída possui documentos HTML independentes.

O arquivo portátil é destinado à apresentação e revisão. Para produção, use os arquivos separados de `dist/`, que evitam carregar o vídeo na primeira visita.

O projeto não adiciona URLs canônicas ou sitemap com um domínio presumido. Depois de definir o endereço final e a política de rotas com ou sem `.html`, configure esses itens na hospedagem. Preserve redirecionamentos das rotas públicas antigas ao substituir um site existente.

### Conteúdo que depende da operação real

- Compatibilidade de câmeras, retenção, integrações e escopo comercial são definidos por projeto/contrato; não foram inventados planos, preços, números de clientes, certificações ou garantias.
- A página de aplicativo apresenta a experiência mobile pela web e não afirma disponibilidade nas lojas de aplicativos.
- Os links jurídicos remetem às páginas já públicas da NUVMI. Na consulta de 02/12/2026, a página pública de privacidade continha campos como data de vigência, razão social e CNPJ ainda pendentes. Este projeto não apresenta esses textos como revisados juridicamente. Antes de substituir o site público, a NUVMI deve definir o conteúdo institucional final dessas páginas.
- Não foi adicionada uma URL presumida de login de clientes. “Ver demonstração” abre a interface demonstrativa em `demo.nuvmi.vision`; esse rótulo não equivale ao ambiente de produção.

## Identidade e ativos

Papel `#F4F1E8`, grafite `#14201F`, turquesa `#00776B`, verde `#00D6A0`, azul `#168BCB` e grade `#D8DED7`. Manrope, Lora Italic e IBM Plex Mono incorporadas localmente, com licenças em `assets/licenses/`.

O símbolo da nuvem usa o ativo original fornecido no projeto anterior, inclusive no favicon. Não é apresentado como novo arquivo mestre vetorial. Os ícones técnicos são SVGs editáveis no código. As cenas de câmeras e telas são exemplos visuais; não documentam instalações reais.

“Clareza conectada” permanece conceito interno. O slogan institucional preservado é **ONLINE COMEÇA AQUI!**. Os títulos comerciais das páginas são aplicações de copy para revisão, não novos slogans oficiais aprovados.

O vídeo e sua trilha instrumental são os entregues na etapa anterior. Sem narração.

## Validação

Consulte `docs/validation.json` para o registro final. A revisão verificou páginas estáticas, navegação no HTML portátil, menu em viewport mobile, abas e teclado, vídeo, preparo do contato e rotas internas das duas demos (estas antes da separação para `../NUVMI-Vision-Demo`). Os dados usados no teste do formulário eram fictícios e a mensagem não foi enviada.
