// Janela "Buscar por foto": enviar uma foto, recortar numa imagem de câmera ou "Mais como este" (vem do detalhe).
// Sempre se marca o objeto com uma caixa. Opções: manter a cor (ligada por padrão para veículos) e mesmo tipo.
// A foto enviada só é mostrada aqui (URL local do navegador); para a busca vão só o nome e o tamanho (a demo não envia a imagem).
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { ApiError } from '../../../api';
import { useSearchActions } from '../../../api/hooks';
import type { BoxRect, DescriptionHit } from '../../../api/types';
import type { SearchContext } from '../../../api/client';
import { SceneShot } from '../../../components/SceneShot';
import { Button, Icon, SelectField } from '../../../components/ui';
import { nowIso } from '../../../lib/dates';
import { boxProblem, defaultKeepColor, objectInBox, UPLOAD_HOURS } from '../../../lib/search';
import { BoxDrawer } from './BoxDrawer';
import { hitLabel, isDemo, whenText, type PhotoSearch } from './model';

export type PhotoMode = 'upload' | 'crop' | 'result';
type Outcome = 'done' | 'reason';

const ACCEPT = 'image/jpeg,image/png,image/webp';

export function PhotoSearchModal({ initialMode, hit, cameras, companyId, initialCameraId, onSearch, onCancel }: {
  initialMode: PhotoMode; hit?: DescriptionHit | null; cameras: SearchContext['cameras']; companyId: string | null; initialCameraId?: string | null;
  /** Roda a busca. 'reason' = a tela abriu a janela do motivo (esta janela já foi trocada). Erros sobem como ApiError. */
  onSearch: (photo: PhotoSearch) => Promise<Outcome>;
  onCancel: () => void;
}) {
  const actions = useSearchActions();
  const [mode, setMode] = useState<PhotoMode>(initialMode);
  const [box, setBox] = useState<BoxRect | null>(initialMode === 'result' && hit ? hit.box : null);
  const [keepColor, setKeepColor] = useState<boolean | null>(null);
  const [sameType, setSameType] = useState(true);
  const [cameraId, setCameraId] = useState(initialCameraId && cameras.some(c => c.id === initialCameraId) ? initialCameraId : cameras[0]?.id ?? '');
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [uploaded, setUploaded] = useState<{ file: File; uploadId: string } | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handedOff = useRef<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const camera = cameras.find(c => c.id === cameraId) ?? null;

  // Libera a prévia local ao trocar de foto ou fechar (a não ser que a busca tenha ficado com ela).
  useEffect(() => () => { if (file && handedOff.current !== file.url) URL.revokeObjectURL(file.url); }, [file]);

  // O que a caixa pegou (para ligar "manter a cor" por padrão nos veículos).
  const target = mode === 'result' ? hit?.target ?? null : mode === 'crop' && camera && box ? objectInBox(camera.scene, box)?.target ?? null : mode === 'upload' ? 'vehicle' : null;
  const keep = keepColor ?? defaultKeepColor(target);

  const switchMode = (m: PhotoMode) => { setMode(m); setBox(null); setError(null); };
  const pick = (f: File | null | undefined) => {
    setError(null);
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name)) { setError('Envie uma foto JPG, PNG ou WebP.'); return; }
    if (f.size > 10 * 1024 * 1024) { setError('A foto precisa ter até 10 MB.'); return; }
    setFile({ file: f, url: URL.createObjectURL(f) });
    setBox(null);
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); };

  const ready = mode === 'upload' ? !!file : mode === 'crop' ? !!camera : !!hit;
  const submit = async () => {
    setError(null);
    const bp = boxProblem(box);
    if (bp || !box) { setError(bp ?? 'Marque o objeto com uma caixa.'); return; }
    setBusy(true);
    try {
      let photo: PhotoSearch;
      if (mode === 'upload' && file) {
        let uploadId = uploaded?.file === file.file ? uploaded.uploadId : '';
        if (!uploadId) {
          const up = await actions.uploadPhoto({ name: file.file.name, bytes: file.file.size }, companyId);
          uploadId = up.uploadId;
          setUploaded({ file: file.file, uploadId });
        }
        photo = { query: { source: 'upload', uploadId, box, keepColor: keep, sameType }, preview: { kind: 'image', url: file.url, box, caption: file.file.name } };
      } else if (mode === 'crop' && camera) {
        photo = { query: { source: 'crop', cameraId: camera.id, at: nowIso(), box, keepColor: keep, sameType }, preview: { kind: 'scene', scene: camera.scene, box, caption: `recorte de ${camera.name}` } };
      } else if (hit) {
        photo = { query: { source: 'result', hitId: hit.id, box, keepColor: keep, sameType }, preview: { kind: 'scene', scene: hit.scene, box, caption: `mais como este (${hit.cameraName}, ${whenText(hit.at)})` }, hit };
      } else return;
      if (photo.preview.kind === 'image') handedOff.current = photo.preview.url;
      const outcome = await onSearch(photo);
      if (outcome === 'reason') return;
    } catch (e) {
      handedOff.current = null;
      setError(e instanceof ApiError ? e.message : 'Não deu para buscar agora. Tente de novo.');
    } finally { setBusy(false); }
  };

  return (
    <div className="bu-photo">
      {mode !== 'result' && (
        <div className="bu-seg" role="tablist" aria-label="Como buscar por foto">
          <button type="button" role="tab" aria-selected={mode === 'upload'} className={mode === 'upload' ? 'on' : ''} onClick={() => switchMode('upload')}><Icon name="download" size={15} />Enviar uma foto</button>
          <button type="button" role="tab" aria-selected={mode === 'crop'} className={mode === 'crop' ? 'on' : ''} onClick={() => switchMode('crop')}><Icon name="camera" size={15} />Recortar numa câmera</button>
        </div>
      )}

      {mode === 'result' && hit && (
        <>
          <p className="bu-photo-lead">A caixa já marca o resultado escolhido ({hitLabel(hit)}). Ajuste se quiser e escolha as opções.</p>
          <SceneShot scene={hit.scene} dim={false} alt={`${hit.cameraName}, ${whenText(hit.at)}`}><BoxDrawer box={box} onChange={setBox} /></SceneShot>
        </>
      )}

      {mode === 'upload' && (
        !file ? (
          <div className={`bu-drop${drag ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
            <Icon name="camera" size={26} />
            <strong>Arraste a foto para cá</strong>
            <span>ou</span>
            <Button variant="secondary" onClick={() => input.current?.click()}>Escolher foto</Button>
            <small>JPG, PNG ou WebP, até 10 MB.</small>
            <input ref={input} type="file" accept={ACCEPT} hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        ) : (
          <>
            <p className="bu-photo-lead">Marque o veículo, a pessoa ou o objeto na foto.</p>
            <div className="bu-upload-stage">
              <div className="bu-upload-frame">
                <img src={file.url} alt={`Foto enviada: ${file.file.name}`} draggable={false} />
                <BoxDrawer box={box} onChange={setBox} />
              </div>
            </div>
            <div className="bu-upload-foot">
              <span className="bu-muted">{file.file.name}</span>
              <button type="button" className="bu-link" onClick={() => { setFile(null); setBox(null); setUploaded(null); }}>Trocar foto</button>
            </div>
          </>
        )
      )}

      {mode === 'crop' && (
        <>
          <SelectField label="Câmera" value={cameraId} onChange={e => { setCameraId(e.target.value); setBox(null); }} options={cameras.map(c => ({ value: c.id, label: c.name }))} />
          <p className="bu-photo-lead">Imagem de agora. Marque o que quer procurar.</p>
          {camera && <SceneShot scene={camera.scene} alt={`Imagem de ${camera.name}`}><BoxDrawer box={box} onChange={setBox} /></SceneShot>}
          {isDemo() && <p className="bu-demo-note">Imagem ilustrativa</p>}
        </>
      )}

      {ready && (
        <div className="bu-photo-opts">
          <label className="bu-switch"><input type="checkbox" className="switch" checked={keep} onChange={e => setKeepColor(e.target.checked)} /><span><strong>Manter a cor</strong><small>Um carro vermelho traz só carros vermelhos.</small></span></label>
          <label className="bu-switch"><input type="checkbox" className="switch" checked={sameType} onChange={e => setSameType(e.target.checked)} /><span><strong>Mesmo tipo</strong><small>SUV traz SUV, moto traz moto.</small></span></label>
        </div>
      )}

      <p className="bu-photo-rules"><Icon name="lock" size={14} /><span>
        Pessoa: a busca é pela aparência (roupa, mochila, boné).
        {mode === 'upload' && <> A foto enviada fica guardada só {UPLOAD_HOURS} h, para refazer a busca, e o envio entra no registro de atividades.{isDemo() && ' Na demonstração, a imagem não sai do seu navegador: só o nome e o tamanho.'}</>}
      </span></p>

      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="bu-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button variant="primary" icon={busy ? 'loader' : 'search'} disabled={busy || !ready} onClick={submit}>{busy ? 'Buscando…' : 'Buscar'}</Button>
      </div>
    </div>
  );
}
