# NUVMI Vision — Demonstração

Sistema demonstrativo da NUVMI Vision, separado do site institucional (`../NUVMI-Vision-Site`). Ele é publicado à parte, no subdomínio **https://demo.nuvmi.vision/**.

| Arquivo gerado | Endereço publicado | Conteúdo |
| --- | --- | --- |
| `index.html` | `https://demo.nuvmi.vision/` | Sistema web (59 telas) |
| `mobile.html` | `https://demo.nuvmi.vision/mobile.html` | Versão para celular (60 telas) |

Cada arquivo gerado é autocontido: CSS, JavaScript, fontes, imagens e dados de exemplo vão embutidos. A navegação interna usa `#/rota`.

## Comandos

Precisa só do Node 18 ou mais novo, sem dependências.

```bash
npm run build   # gera index.html e mobile.html na raiz da pasta
npm test        # testes da estrutura (node --test)
npm run check   # confere os dois arquivos gerados
npm run capturas  # opcional: captura todas as telas (precisa do Playwright)
```

Depois de qualquer mudança: `npm run build`, `npm test` e `npm run check`. Nunca edite `index.html` nem `mobile.html` à mão: as mudanças vão em `src/`, e o build gera os dois de novo.

## Estrutura

```
NUVMI-Vision-Demo/
├── src/
│   ├── pages/          modelos HTML: index.html (web) e mobile.html (celular)
│   ├── shared/         usado pelos dois: fontes, base visual, CSS de operação,
│   │                   analíticos e administração, core.js e acesso.js (login e estados)
│   ├── web/            JS do sistema web: app, ui, inicio, operacao,
│   │                   analiticos, administracao, roteador
│   └── mobile/         CSS e JS próprios do celular, incluindo navegacao.js (abas)
├── assets/             logo, imagem das câmeras e 8 fontes (uma cópia só)
├── scripts/
│   ├── build.cjs       monta os dois arquivos finais
│   ├── check.cjs       confere os arquivos gerados
│   └── capturar-telas.cjs
├── tests/demo.test.cjs
├── index.html          gerado pelo build: abre o sistema web
└── mobile.html         gerado pelo build: abre a versão celular
```

Os modelos em `src/pages/` usam dois marcadores:

- `@include:caminho@` insere um arquivo de `src/` (por exemplo `@include:shared/base.css@`);
- `@asset:caminho@` insere um arquivo de `assets/` como data URI (por exemplo `@asset:fonts/manrope-400.ttf@`).

Os arquivos de `src/` também podem usar `@asset:…@`. Os testes falham se um arquivo de `src/` ou de `assets/` ficar sem uso, ou se um marcador apontar para um arquivo que não existe.

Quando web e celular precisam do mesmo comportamento, a mudança vai em `src/shared/`. Os arquivos de `src/web/` e `src/mobile/` com o mesmo nome têm diferenças entre si; altere os dois quando a mudança valer para ambos.

## Publicação

Rode `npm run build` e publique `index.html` e `mobile.html` como site estático no subdomínio (as outras pastas não precisam ir). Não é preciso configurar reescrita de rotas no servidor.

Para ver no computador, basta abrir `index.html` (ou `mobile.html`) no navegador.

## Ligação com o site

O site não tem links para a demo (decisão de 04/12/2026). Os endereços continuam guardados em `../NUVMI-Vision-Site/site.config.cjs` (`demoUrls`), caso os links voltem.

## Mapa de telas

O canvas “NUVMI Vision Demo — Mapa de telas” mostra todas as telas, uma prancheta por tela, separadas nas páginas Sistema web e Celular e agrupadas por seção (Operação, Analíticos, Gestão, Administração, IA Telefônica, Infraestrutura, Acesso, Estados e Projeto). Para atualizar, rode `npm run build` e `npm run capturas`, e troque as imagens no canvas.

## Dados

Os dados são fictícios. O perfil de exemplo é Carlos Mendes (carlos@exemplo.test). As preferências e os registros que o visitante cria ficam no armazenamento local do navegador (`nuvmi-vision-demo-v1` e `nuvmi-vision-mobile-v1`), no domínio da demo, separados do site.
