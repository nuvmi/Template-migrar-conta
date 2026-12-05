import { lazy, type ComponentType } from 'react';

/**
 * Carrega uma tela só quando ela é aberta (divisão do código por rota).
 * Uso: `const Painel = page(() => import('./Dashboard'), 'DashboardPage')`.
 * Telas do mesmo arquivo compartilham o mesmo pedaço de código, baixado uma vez.
 */
export function page<M, K extends keyof M>(load: () => Promise<M>, name: K): M[K] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return lazy(async () => ({ default: (await load())[name] as ComponentType<any> })) as M[K];
}
