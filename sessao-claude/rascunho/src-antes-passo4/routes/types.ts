import type { ReactNode } from 'react';

/** Uma tela do sistema. Cada grupo de telas (src/pages/<grupo>/index.tsx) exporta uma lista destas. */
export interface AppRoute {
  /** Caminho no estilo da demonstração, com parâmetros ":id". */
  path: string;
  /** Título da aba do navegador e da busca. */
  title: string;
  /** Grupo no mapa de telas (Operação, Analíticos, Gestão…). */
  section: string;
  element: ReactNode;
  /** Telas de acesso (login, recuperar senha…): sem menu e abertas sem login. */
  auth?: boolean;
  /** Abertas sem login, mas com o layout de estado (404, indisponível…). */
  public?: boolean;
}
