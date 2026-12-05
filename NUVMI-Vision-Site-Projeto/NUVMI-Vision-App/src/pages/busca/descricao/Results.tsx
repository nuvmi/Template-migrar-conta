// Resultados agrupados em grade de cartões: imagem com a caixa, câmera, hora, placa, motivo do "Talvez" e semelhança em palavras.
import { useEffect, useRef } from 'react';
import type { DescriptionHit, DescriptionSearchResult } from '../../../api/types';
import { SceneShot } from '../../../components/SceneShot';
import { Badge, Button, Icon } from '../../../components/ui';
import { isNight, likenessLabels, likenessTone } from '../../../lib/search';
import { cardWhen, hitLabel, plural, targetPlural } from './model';

export function ResultsHeader({ result, group, order }: { result: DescriptionSearchResult; group: boolean; order: 'best' | 'recent' }) {
  const target = result.photo?.target ?? result.understood.target;
  const main = group
    ? <><strong>{plural(result.total, targetPlural(target, 1), targetPlural(target, 2))}</strong> em {plural(result.images, 'imagem', 'imagens')}</>
    : <><strong>{plural(result.images, 'imagem', 'imagens')}</strong> de {plural(result.total, targetPlural(target, 1), targetPlural(target, 2))}</>;
  return (
    <p className="bu-results-head">
      {main}<span> · {plural(result.cameras, 'câmera', 'câmeras')} · {order === 'best' ? 'mais parecidos primeiro' : 'mais recentes primeiro'}</span>
    </p>
  );
}

export function ResultGrid({ hits, selectedId, onSelect, canLoadMore, loadingMore, onLoadMore }: {
  hits: DescriptionHit[]; selectedId: string | null; onSelect: (hit: DescriptionHit) => void;
  canLoadMore: boolean; loadingMore: boolean; onLoadMore: () => void;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const more = useRef(onLoadMore);
  more.current = onLoadMore;
  // Carrega mais ao rolar até o fim da lista (o botão fica de reserva).
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !canLoadMore || loadingMore || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) more.current(); }, { rootMargin: '240px' });
    io.observe(el);
    return () => io.disconnect();
  }, [canLoadMore, loadingMore, hits.length]);
  return (
    <>
      <ul className="bu-grid">
        {hits.map(hit => <li key={hit.id}><ResultCard hit={hit} selected={hit.id === selectedId} onSelect={() => onSelect(hit)} /></li>)}
      </ul>
      {canLoadMore && (
        <div className="bu-more" ref={sentinel}>
          <Button variant="secondary" icon={loadingMore ? 'loader' : 'chevron'} disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? 'Carregando…' : 'Carregar mais'}</Button>
        </div>
      )}
    </>
  );
}

function ResultCard({ hit, selected, onSelect }: { hit: DescriptionHit; selected: boolean; onSelect: () => void }) {
  const night = isNight(hit.at);
  const plate = hit.target === 'vehicle' ? (hit.plate ? `placa ${hit.plate.text}` : 'placa não lida') : null;
  return (
    <button type="button" className={`bu-card${selected ? ' selected' : ''}`} aria-pressed={selected} onClick={onSelect}
      aria-label={`${hit.cameraName}, ${cardWhen(hit.at)}, ${hitLabel(hit)}, ${likenessLabels[hit.likeness]}`}>
      <SceneShot scene={hit.scene} box={hit.box} dim={night} tone={hit.likeness === 'low' ? 'neutral' : 'primary'} badge={hit.photos > 1 ? `${hit.photos} fotos` : undefined} alt="" />
      <span className="bu-card-body">
        <strong className="bu-card-cam">{hit.cameraName}</strong>
        <span className="bu-card-meta">{cardWhen(hit.at)}{plate && <> · {plate}</>}</span>
        {hit.caveat && <span className="bu-card-caveat"><Icon name="info" size={12} />{hit.caveat}</span>}
        <span className="bu-card-foot">
          <Badge tone={likenessTone[hit.likeness]}>{likenessLabels[hit.likeness]}</Badge>
          {hit.rating && <span className="bu-card-rated" title="Você avaliou este resultado">{hit.rating.useful ? 'certo' : 'errado'}</span>}
        </span>
      </span>
    </button>
  );
}
