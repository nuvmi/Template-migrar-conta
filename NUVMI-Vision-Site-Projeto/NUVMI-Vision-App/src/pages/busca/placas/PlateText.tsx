// Placa em fonte mono com os caracteres que combinaram destacados e os trocados (leitura parecida) com outro destaque.
// Placa inteira igual à pedida não ganha destaque (tudo combinou); no pedaço, só as posições conhecidas acendem.
export function PlateText({ plate, matched = [], changed = [], size = 'md' }: { plate: string; matched?: number[]; changed?: number[]; size?: 'md' | 'lg' }) {
  const partial = matched.length > 0 && matched.length + changed.length < plate.length;
  const label = changed.length ? `Placa ${plate}, ${changed.length === 1 ? 'um caractere trocado' : `${changed.length} caracteres trocados`}` : `Placa ${plate}`;
  return (
    <span className={`bp-plate bp-plate-${size}`} aria-label={label}>
      {[...plate].map((ch, i) => {
        const cls = changed.includes(i) ? 'is-changed' : partial && matched.includes(i) ? 'is-match' : undefined;
        return <span key={i} className={cls} aria-hidden="true">{ch}</span>;
      })}
    </span>
  );
}
