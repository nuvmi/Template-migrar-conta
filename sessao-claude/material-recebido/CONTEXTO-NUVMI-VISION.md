# Contexto do projeto NUVMI Vision

Resumo para continuar o trabalho em outra sessão. Estado em 04/12/2026.

## O que é

Site institucional da **NUVMI Vision** (videomonitoramento inteligente em nuvem), em português do Brasil, mais um sistema de demonstração separado.

A pasta do projeto tem duas partes independentes:

| Pasta | O que é | Endereço |
|---|---|---|
| `NUVMI-Vision-Site/` | O site (11 páginas estáticas) | domínio principal |
| `NUVMI-Vision-Demo/` | A demonstração do sistema: `index.html` (versão desktop) e `mobile.html` (versão celular) | https://demo.nuvmi.vision/ |

Nenhuma das duas pastas é um repositório git.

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

## Decisões já tomadas (não desfazer)

1. **A demo é separada do site.** Ela fica em `NUVMI-Vision-Demo/` e é publicada em `demo.nuvmi.vision`. O site só tem links para ela, que abrem em nova aba (`target="_blank" rel="noopener"`). Não copie a demo de volta para o site nem para o arquivo portátil. Os testes e o `check` falham se aparecer `data-demo=` ou um link para `demos/*.html`.
2. **"Ver demonstração" saiu do menu do topo** (04/12). O dono do projeto vai trabalhar na demo separadamente mais tarde. Os outros 9 links para a demo continuam no site, e ainda **falta decidir** se também saem:
   - rodapé: "Demonstração do sistema", em todas as páginas;
   - Início: botão "Explorar a plataforma";
   - Plataforma: "Abrir demonstração" e "Explorar demonstração";
   - Aplicativo: "Experimentar versão mobile" e "Abrir demonstração interativa";
   - Contato: "Demonstração do sistema" e o link ao lado.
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

## O que falta

- Decidir sobre os 9 links restantes para a demo (item 2 acima).
- Publicar de novo o site e a pasta `NUVMI-Vision-Demo`, para que as mudanças apareçam para o público.
- Trabalhar na demo em si, que é o próximo grande tema, separado do site.

## Regras de trabalho

- Responda em português do Brasil.
- Depois de qualquer mudança no site, rode `npm run build`, `npm test` e `npm run check`, e confira a página no navegador em 1440, 768 e 390 px.
- Mantenha nomes e dados de exemplo fictícios.
