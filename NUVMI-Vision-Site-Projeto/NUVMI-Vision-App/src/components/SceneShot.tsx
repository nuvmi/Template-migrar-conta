// Imagem de uma câmera (na demonstração, a cena ilustrativa) com o objeto marcado por uma caixa.
// Usada pela busca (resultados e detalhe), pela busca de rosto e pelo mapa de calor da cena.
// A caixa vem em frações da imagem ([x, y, largura, altura], de 0 a 1); a imagem fica sempre em 3:2 para a caixa cair no lugar certo.
import type { ReactNode } from 'react';
import type { BoxRect } from '../api/types';

export function SceneShot({ scene, box, label, tone = 'primary', badge, dim, className, children, alt }: {
  scene: number;
  box?: BoxRect | null;
  /** Texto sobre a caixa ("SUV · cinza-escuro"). */
  label?: ReactNode;
  tone?: 'primary' | 'warning' | 'neutral';
  /** Selo no canto ("3 fotos"). */
  badge?: ReactNode;
  /** Escurece a imagem (noite). */
  dim?: boolean;
  className?: string;
  /** Camadas extras por cima (mapa de calor, caixa sendo desenhada). */
  children?: ReactNode;
  alt: string;
}) {
  const s = ((scene % 4) + 4) % 4;
  return (
    <div className={`scene-shot${dim ? ' is-dim' : ''}${className ? ` ${className}` : ''}`}>
      <div className={`scene-shot-img scene-${s}`} role="img" aria-label={alt} />
      {children}
      {box && (
        <div className={`scene-shot-box tone-${tone}`} style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }}>
          {label && <span>{label}</span>}
        </div>
      )}
      {badge && <span className="scene-shot-badge">{badge}</span>}
    </div>
  );
}
