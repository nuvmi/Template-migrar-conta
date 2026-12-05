# NUVMI Vision — Demonstração

Sistema demonstrativo da NUVMI Vision, separado do site institucional. Ele é publicado à parte, no subdomínio **https://demo.nuvmi.vision/**.

| Arquivo | Endereço publicado | Conteúdo |
| --- | --- | --- |
| `index.html` | `https://demo.nuvmi.vision/` | Demonstração do sistema (painel web) |
| `mobile.html` | `https://demo.nuvmi.vision/mobile.html` | Demonstração mobile |

Cada arquivo é autocontido: fontes, imagens e dados de exemplo estão embutidos. Não depende do site, nem o site depende dele, a não ser pelos links.

## Publicação

Publique o conteúdo desta pasta como site estático no subdomínio. A navegação interna usa `#/rota`, por isso não é preciso configurar reescrita de rotas no servidor.

## Ligação com o site

O site aponta para cá pelo arquivo `NUVMI-Vision-Site/site.config.cjs` (`demoUrls`). Se o endereço mudar, troque lá e rode `npm run build` no site. Não é preciso alterar mais nada.

## Dados

Os dados são fictícios. As preferências e os registros que o visitante cria ficam no armazenamento local do navegador dele, no domínio da demo, separados do site.
