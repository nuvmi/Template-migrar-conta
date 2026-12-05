// Peças das listas de alerta usadas pela lista, pelo cadastro e pela conferência (Passo 6).
// Placa desenhada em texto (sem imagem) e figura genérica no lugar de fotos de pessoas (a demo nunca usa fotos reais).
import type { ReactNode } from 'react';
import type { WatchCategory, WatchEntry } from '../../api/types';
import { Badge, Icon } from '../../components/ui';
import { displayPlate, normalizePlate, plateFormat, watchCategories } from '../../lib/watchlists';

/** Placa em letras grandes. `diffs` marca os caracteres que a câmera leu diferente. `fragment` = pedaço com "?", tracejada. */
export function PlateTag({ text, diffs = [], fragment, size = 'md', like }: { text: string; diffs?: number[]; fragment?: boolean; size?: 'sm' | 'md' | 'lg'; like?: string }) {
  // `like`: placa de comparação. Uma leitura parecida com uma Mercosul ("RTY2834" × "RTY2B34") aparece sem o hífen da antiga.
  const shown = fragment ? text.toUpperCase() : like && plateFormat(like) === 'mercosul' ? normalizePlate(text) : displayPlate(text);
  // Os índices de `diffs` são da placa sem hífen; o hífen da placa antiga entra na 4ª posição.
  const offset = !fragment && shown.includes('-') ? 1 : 0;
  return (
    <span className={`wl-plate wl-plate-${size}${fragment ? ' wl-plate-fragment' : ''}`} aria-label={`Placa ${fragment ? 'parcial ' : ''}${normalizePlate(text) || text}`}>
      {!fragment && <span className="wl-plate-band" aria-hidden="true">BRASIL</span>}
      <span className="wl-plate-text">
        {[...shown].map((ch, i) => {
          const idx = offset && i > 3 ? i - 1 : i;
          const diff = !(offset && i === 3) && diffs.includes(idx);
          return diff ? <mark key={i} className="wl-plate-diff" title="Caractere lido diferente">{ch}</mark> : <span key={i}>{ch}</span>;
        })}
      </span>
    </span>
  );
}

/** Figura genérica (nunca uma foto real). `src` "face:N" escolhe um tom; o rótulo é a referência. */
export function PersonFigure({ src, label, size = 'md' }: { src?: string | null; label?: string; size?: 'sm' | 'md' | 'lg' }) {
  const n = Number(String(src ?? '').split(':')[1]) || 0;
  return (
    <span className={`wl-figure wl-figure-${size} wl-figure-t${n % 4}`} role="img" aria-label={label ? `Figura ilustrativa de ${label}` : 'Figura ilustrativa'}>
      <Icon name="user" />
    </span>
  );
}

const categoryTone: Record<WatchCategory, 'danger' | 'warning' | 'info' | 'neutral'> = {
  theft: 'danger', missing: 'danger', cloned: 'danger', suspect: 'warning', banned: 'warning', behavior: 'info', other: 'neutral'
};
/** Selo da categoria ("Furto ou roubo"). */
export function CategoryBadge({ category, note }: { category: WatchCategory; note?: string }) {
  return <Badge tone={categoryTone[category]}>{category === 'other' && note ? note : watchCategories[category].label}</Badge>;
}

/** Selo "Recebido de Polícia Civil · 4º DP" (só leitura). */
export function OriginBadge({ origin }: { origin: WatchEntry['origin'] }): ReactNode {
  if (!origin) return null;
  return <Badge tone="info">{origin.kind === 'agency' ? 'Órgão público' : 'Parceiro'} · {origin.name}</Badge>;
}
