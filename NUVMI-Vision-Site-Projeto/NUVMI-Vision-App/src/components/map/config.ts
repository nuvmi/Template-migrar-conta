// Configuração do mapa real (Passo 9.1). Tudo vem de variáveis de ambiente do build:
//   VITE_MAP_STYLE_LIGHT  URL do estilo claro (obrigatória para ligar o mapa real)
//   VITE_MAP_STYLE_DARK   URL do estilo escuro (opcional; sem ela, usa o claro)
//   VITE_MAP_KEY          chave do provedor; entra no lugar de "{key}" na URL do estilo
//   VITE_MAP_ATTRIBUTION  nome do provedor no crédito (opcional; sem ele, vem do endereço do estilo)
// Sem estilo, ou com "{key}" na URL e sem chave, fica o mapa simplificado (desenhado no navegador).

export interface MapConfig {
  /** URL do estilo já com a chave (ou o próprio estilo, quando veio em data:). */
  style: string | Record<string, unknown>;
  /** Identifica o estilo (troca de tema remonta o mapa). */
  styleKey: string;
  key: string;
  /** Nome do provedor para o crédito. */
  provider: string;
}

const env = import.meta.env as Record<string, string | undefined>;

function providerName(url: string) {
  const custom = (env.VITE_MAP_ATTRIBUTION || '').trim();
  if (custom) return custom;
  if (url.startsWith('data:')) return 'estilo local';
  try {
    const host = new URL(url, window.location.href).hostname;
    if (/maptiler/i.test(host)) return 'MapTiler';
    if (/stadiamaps/i.test(host)) return 'Stadia Maps';
    if (/protomaps/i.test(host)) return 'Protomaps';
    if (host === window.location.hostname) return 'NUVMI';
    return host;
  } catch { return 'provedor do mapa'; }
}

/** Estilo em data:application/json vira objeto (não depende de fetch em data:). */
function parseStyle(url: string): string | Record<string, unknown> {
  const m = /^data:application\/json(;charset=[^,;]+)?(;base64)?,(.*)$/is.exec(url);
  if (!m) return url;
  try {
    const text = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    return JSON.parse(text) as Record<string, unknown>;
  } catch { return url; }
}

export function mapConfig(theme: 'light' | 'dark'): MapConfig | null {
  const light = (env.VITE_MAP_STYLE_LIGHT || '').trim();
  const dark = (env.VITE_MAP_STYLE_DARK || '').trim();
  const key = (env.VITE_MAP_KEY || '').trim();
  const raw = theme === 'dark' && dark ? dark : light;
  if (!raw) return null;
  if (raw.includes('{key}') && !key) return null;
  const url = raw.split('{key}').join(encodeURIComponent(key));
  return { style: parseStyle(url), styleKey: `${theme}|${raw}`, key, provider: providerName(raw) };
}

let webgl: boolean | null = null;
/** O navegador desenha WebGL? (testado uma vez; o contexto de teste é liberado em seguida). */
export function webglOk() {
  if (webgl !== null) return webgl;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    webgl = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { webgl = false; }
  return webgl;
}

/** Tempo máximo para o estilo abrir antes de voltar ao mapa simplificado. */
export const STYLE_TIMEOUT_MS = 8000;
