// Lista de todas as telas. Cada grupo fica numa pasta de src/pages.
import { routes as acesso } from '../pages/acesso';
import { routes as administracao } from '../pages/administracao';
import { routes as analiticos } from '../pages/analiticos';
import { routes as busca } from '../pages/busca';
import { routes as inicio } from '../pages/inicio';
import { routes as integracoes } from '../pages/integracoes';
import { routes as listas } from '../pages/listas';
import { routes as operacao } from '../pages/operacao';
import { routes as organizacao } from '../pages/organizacao';
import { routes as plataforma } from '../pages/plataforma';
import { routes as relatorios } from '../pages/relatorios';
import { routes as saude } from '../pages/saude';
import { routes as supervisao } from '../pages/supervisao';
import type { AppRoute } from './types';

export const appRoutes: AppRoute[] = [...inicio, ...acesso, ...operacao, ...busca, ...analiticos, ...listas, ...relatorios, ...administracao, ...integracoes, ...organizacao, ...saude, ...supervisao, ...plataforma];
export type { AppRoute } from './types';
