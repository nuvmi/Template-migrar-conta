# Skills e plugins para criar e melhorar sites

Balanço do que está ativo na sua conta do claude.ai em 04/12/2026, separado pelo quanto ajuda no trabalho com sites como o da NUVMI Vision.

**Onde isso vive:** nada disso está instalado só neste computador. A pasta local do Claude (`.claude`) não tem plugins nem skills próprios: tudo vem da sua conta do claude.ai. Por isso, uma sessão na nuvem aberta com a mesma conta deve ter acesso ao mesmo conjunto. Para conferir, peça na sessão da nuvem: *"liste as skills e plugins que você tem"*. Se faltar algum desta lista, ative ou instale pela sua conta do claude.ai.

## 1. Essenciais para sites

| Nome | Tipo | Para que serve no site |
|---|---|---|
| `impeccable` | skill | Desenhar, redesenhar, criticar, revisar, polir e animar front-end: sites, landing pages, painéis e sistemas de design (DESIGN.md). É a principal para melhorias visuais. |
| `webapp-testing` | skill | Testar o site com Playwright: abrir páginas, clicar nos fluxos, ver erros no console e tirar capturas. Ideal na nuvem, onde não há o navegador do app. |
| `design` | plugin (6 skills) | Conjunto de design. Veja as skills abaixo. |
| `design:accessibility-review` | skill do plugin `design` | Auditoria de acessibilidade WCAG 2.1 AA: contraste, teclado, áreas de toque e leitores de tela. |
| `design:design-critique` | skill do plugin `design` | Crítica estruturada de usabilidade, hierarquia e consistência de uma tela. |
| `design:ux-copy` | skill do plugin `design` | Textos de interface: botões, chamadas, mensagens de erro e estados vazios. |
| `design:design-system` | skill do plugin `design` | Revisar e documentar cores, fontes e componentes, e achar valores soltos ou nomes inconsistentes. |
| `design:design-handoff` | skill do plugin `design` | Gerar especificação para desenvolvimento: tokens, pontos de quebra, estados e animações. |

## 2. Úteis em casos específicos

| Nome | Tipo | Quando usar |
|---|---|---|
| `artifact-emulator` | skill | Ver como fica um artefato do claude.ai, como o canvas de design da NUVMI. Só funciona em sessão na nuvem, então serve bem lá. |
| `skill-creator` | skill | Criar uma skill própria da NUVMI com as regras do projeto (cores, fontes, comandos, o que não desfazer), para toda sessão já começar sabendo. |
| `deep-research` | skill | Pesquisar concorrentes, referências de sites de videomonitoramento e tendências antes de um redesenho. |
| `web-artifacts-builder` | skill | Protótipos interativos com React, Tailwind e shadcn/ui como artefato do claude.ai. Serve para testar ideias, não para o site estático. |
| `theme-factory` | skill | Testar rapidamente variações de tema (cores e fontes) em protótipos e páginas de apresentação. |
| `canvas-design` | skill | Peças visuais estáticas em PNG ou PDF: banners, imagens para redes sociais, capas. |
| `higgsfield-motion-saas` | skill | Vídeo de lançamento ou demonstração do produto feito em código, por exemplo para substituir `apresentacao.mp4`. |
| `higgsfield-motion` | skill | Quadros, storyboard e identidade para vídeos de marca. |
| `remotion` | plugin (12 skills) | Vídeos programáticos em React, como outra forma de produzir o vídeo de apresentação. |
| `threejs-react-three-fiber`, `threejs-performance`, `threejs-postprocessing` | skills | Só se o site ganhar cenas 3D, como uma visualização de câmeras ou de um ambiente. |
| `fotos-para-ambiente-3d` | skill | Recriar um ambiente em 3D navegável a partir de fotos, como um condomínio ou portaria para demonstração. |

## 3. Já vêm com o Claude Code (nada a instalar)

| Comando | Para que serve |
|---|---|
| `/code-review` | Revisar mudanças procurando erros. |
| `/simplify` | Limpar e simplificar o código alterado. |
| `/security-review` | Revisão de segurança das mudanças. |
| `/run` | Iniciar o projeto e ver a mudança funcionando. |

## 4. Não precisam ir para o trabalho com sites

- `routeros-fundamentals`, `routeros-firewall` e `routeros-scripting`: são para roteadores MikroTik.
- `docx`, `xlsx`, `pptx`, `pdf`, `docs` e `google-workspace`: documentos e planilhas.
- `morning` e `import-memory`: uso pessoal.
- `cowork-plugin-management`: criar ou ajustar plugins.
- `computer-use`, `chrome-browser` e `built-in-browser`: dependem do seu computador ou do app desktop. Na nuvem, use `webapp-testing` no lugar delas.

## 5. Conectores que pedem autorização

O plugin `design` traz conectores para Figma, Notion, Linear, Slack, Asana, Atlassian e Intercom. Eles ainda não estão autorizados. Só autorize os que for usar; para sites, o mais útil é o **Figma**. Sem autorização, as skills do plugin funcionam normalmente, mas não leem nem escrevem nessas ferramentas.

## Sugestão para começar na nuvem

1. Confirme que `impeccable`, `webapp-testing` e o plugin `design` aparecem na sessão.
2. Envie o arquivo `CONTEXTO-NUVMI-VISION.md` para a sessão.
3. Se for trabalhar muito tempo no projeto, use `skill-creator` para transformar esse contexto numa skill da NUVMI.
