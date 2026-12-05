// Área de trabalho da busca de rosto: de onde vem a busca, aviso LGPD, motivo (e a foto, no pedido de autoridade),
// o resultado ("possíveis correspondências") e o histórico das buscas desta mesma origem.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, api } from '../../../api';
import { useCollection, useSearchActions } from '../../../api/hooks';
import type { AccessRequest, FaceSearch, FaceSearchOrigin, WatchEntry } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon } from '../../../components/ui';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { brDateTime } from '../../../lib/dates';
import { FACE_DAYS, UPLOAD_HOURS, faceSearchProblem } from '../../../lib/search';
import { validityText } from '../../../lib/watchlists';
import { nowIso } from '../../../lib/dates';
import { CategoryBadge, PersonFigure } from '../../listas/shared';
import { FaceResults, type RefPhoto } from './Results';

export type FaceSource = { kind: 'watch'; entry: WatchEntry } | { kind: 'request'; request: AccessRequest };

const MAX_BYTES = 10 * 1024 * 1024;
const bytesText = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const isDemo = () => api.mode === 'mock';

export function FaceSearchWorkspace({ source }: { source: FaceSource }) {
  const actions = useSearchActions();
  const { toast } = useFeedback();
  const { data: all } = useCollection('faceSearches');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<{ name: string; bytes: number } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  // Pré-visualização local das fotos enviadas nesta sessão (nunca sai do navegador; só nome e tamanho vão para a API).
  const previews = useRef(new Map<string, string>());
  const fileInput = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const map = previews.current;
    return () => { for (const url of map.values()) URL.revokeObjectURL(url); };
  }, []);
  useEffect(() => () => { if (preview && ![...previews.current.values()].includes(preview)) URL.revokeObjectURL(preview); }, [preview]);

  const originKey = source.kind === 'watch' ? source.entry.id : source.request.id;
  const history = useMemo(() => all.filter(f => (f.origin.kind === 'watch' ? f.origin.entryId : f.origin.requestId) === originKey)
    .sort((a, b) => b.at.localeCompare(a.at)), [all, originKey]);
  const shown = selected ? history.find(f => f.id === selected) ?? null : null;

  const pickFile = (f: File | undefined) => {
    setError(e => (e?.[0] === 'fs-photo' ? null : e));
    if (!f) return;
    if (!/\.(jpe?g|png|webp)$/i.test(f.name)) { setError(['fs-photo', 'Envie uma foto JPG, PNG ou WebP.']); return; }
    if (f.size <= 0 || f.size > MAX_BYTES) { setError(['fs-photo', 'A foto precisa ter até 10 MB.']); return; }
    setFile({ name: f.name, bytes: f.size });
    setPreview(URL.createObjectURL(f));
  };
  const clearFile = () => {
    setFile(null); setPreview(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const search = async () => {
    const problem = faceSearchProblem({ reason, needsPhoto: source.kind === 'request', hasPhoto: !!file });
    if (problem) { setError(problem); document.getElementById(problem[0])?.focus(); return; }
    setError(null);
    const origin: FaceSearchOrigin = source.kind === 'watch'
      ? { kind: 'watch', entryId: source.entry.id }
      : { kind: 'request', requestId: source.request.id, upload: file! };
    const companyId = source.kind === 'watch' ? source.entry.companyId : source.request.companyId;
    setBusy(true);
    try {
      const fs = await actions.faces({ origin, reason: reason.trim(), companyId });
      if (source.kind === 'request' && preview) { previews.current.set(fs.id, preview); setFile(null); setPreview(null); if (fileInput.current) fileInput.current.value = ''; }
      setSelected(fs.id);
      toast(fs.results.length ? `${fs.results.length} possíveis correspondências. A busca ficou no registro de atividades.` : 'Nenhuma correspondência. A busca ficou no registro de atividades.', 'success');
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível buscar.';
      if (err instanceof ApiError && err.status === 400) setError([/foto/i.test(msg) ? 'fs-photo' : 'fs-reason', msg]);
      else toast(msg, 'danger');
    } finally { setBusy(false); }
  };

  const refFor = (fs: FaceSearch): RefPhoto => {
    if (source.kind === 'watch') return { kind: 'figure', photos: source.entry.person!.photos.map((p, i) => p.src || `face:${i + 1}`), label: source.entry.person!.reference };
    if (fs.photoDeletedAt) return { kind: 'deleted' };
    const url = previews.current.get(fs.id);
    return url ? { kind: 'upload', url } : { kind: 'kept' };
  };

  const reasonError = error?.[0] === 'fs-reason' ? error[1] : null;
  const photoError = error?.[0] === 'fs-photo' ? error[1] : null;

  return (
    <div className="br-layout">
      <div className="br-side">
        <OriginCard source={source} />
        <div className="br-lgpd" role="note">
          <Icon name="shield" size={18} />
          <div>
            <strong>Rosto é dado biométrico (dado sensível na LGPD).</strong>
            <ul>
              <li>Toda busca pede um motivo e fica no registro de atividades.</li>
              <li>O resultado mostra só onde e quando: nunca nome, CPF ou endereço.</li>
              <li>Semelhança não é prova: confira sempre no vídeo.</li>
            </ul>
          </div>
        </div>
        <Card title="Buscar" className="br-form">
          <div className={`field${reasonError ? ' br-invalid' : ''}`}>
            <label className="field-label" htmlFor="fs-reason">Motivo <span className="required">*</span></label>
            <textarea id="fs-reason" className="field-control" rows={3} value={reason} maxLength={500}
              placeholder={source.kind === 'watch' ? 'Ex.: família pediu ajuda para saber por onde a pessoa passou' : 'Ex.: pedido da GCM, registro 0815/2026'}
              aria-invalid={!!reasonError} aria-describedby={reasonError ? 'fs-reason-error' : 'fs-reason-help'}
              onChange={e => { setReason(e.target.value); if (reasonError) setError(null); }} />
            {reasonError
              ? <p className="br-field-error" id="fs-reason-error" role="alert"><Icon name="alert" size={14} />{reasonError}</p>
              : <p className="field-help" id="fs-reason-help">Vai para o registro de atividades e para o arquivo exportado.</p>}
          </div>

          {source.kind === 'request' && (
            <div className={`field${photoError ? ' br-invalid' : ''}`}>
              <span className="field-label" id="fs-photo-label">Foto da pessoa que está no pedido <span className="required">*</span></span>
              {file && preview ? (
                <div className="br-upload-preview">
                  <img src={preview} alt="Foto enviada (pré-visualização)" />
                  <div>
                    <strong>{file.name}</strong>
                    <span>{bytesText(file.bytes)} · apagada {UPLOAD_HOURS} h depois da busca</span>
                    <button type="button" className="link br-link-btn" onClick={clearFile}>Trocar foto</button>
                  </div>
                </div>
              ) : (
                <label className="br-drop" htmlFor="fs-photo">
                  <Icon name="face" size={22} />
                  <span><strong>Escolher a foto</strong> JPG, PNG ou WebP, até 10 MB</span>
                </label>
              )}
              <input ref={fileInput} id="fs-photo" type="file" accept="image/jpeg,image/png,image/webp" className="br-file"
                aria-labelledby="fs-photo-label" aria-invalid={!!photoError} aria-describedby={photoError ? 'fs-photo-error' : 'fs-photo-help'}
                onChange={e => pickFile(e.target.files?.[0])} />
              {photoError
                ? <p className="br-field-error" id="fs-photo-error" role="alert"><Icon name="alert" size={14} />{photoError}</p>
                : <p className="field-help" id="fs-photo-help">Use só a foto que veio com o pedido. Ela fica guardada {UPLOAD_HOURS} h, para refazer a busca, e depois é apagada.</p>}
            </div>
          )}

          <Button variant="primary" icon="search" className="br-go" disabled={busy} onClick={search}>{busy ? 'Buscando…' : `Buscar nos últimos ${FACE_DAYS} dias`}</Button>
          {isDemo() && <p className="br-demo">Demonstração: as correspondências são simuladas e as imagens são ilustrativas.</p>}
        </Card>
      </div>

      <div className="br-main" ref={resultsRef}>
        {shown ? <FaceResults search={shown} reference={refFor(shown)} />
          : (
            <Card title="Possíveis correspondências">
              <EmptyState title={history.length ? 'Escolha uma busca no histórico' : 'Nenhuma busca ainda'}
                description={history.length ? 'Ou faça uma nova busca com o motivo de agora.' : `Escreva o motivo${source.kind === 'request' ? ', envie a foto' : ''} e busque. O resultado mostra onde e quando a pessoa pode ter aparecido.`} />
            </Card>
          )}
        <History items={history} selected={shown?.id ?? null} onOpen={id => { setSelected(id); requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }} />
      </div>
    </div>
  );
}

/* ---------- De onde vem a busca ---------- */

function OriginCard({ source }: { source: FaceSource }) {
  const { data: cameras } = useVisibleCameras();
  if (source.kind === 'watch') {
    const e = source.entry, p = e.person!;
    return (
      <Card title="Pessoa da lista de alerta" action={<Badge tone="success">Ativa</Badge>} className="br-origin">
        <div className="br-origin-head">
          <div className="br-origin-photos" aria-label={`${p.photos.length} ${p.photos.length === 1 ? 'foto' : 'fotos'} do cadastro`}>
            {p.photos.map((ph, i) => <PersonFigure key={ph.id} src={ph.src || `face:${i + 1}`} label={`${p.reference}, foto ${i + 1}`} size="lg" />)}
          </div>
          <div className="br-origin-id">
            <strong className="mono">{p.reference}</strong>
            <span>{e.number}</span>
            <CategoryBadge category={e.category} note={e.categoryNote} />
          </div>
        </div>
        <dl className="br-facts">
          <div><dt>Fotos</dt><dd>{p.photos.length} do cadastro (nenhuma foto nova é enviada)</dd></div>
          <div><dt>Validade</dt><dd>{validityText(e.validUntil, nowIso())}</dd></div>
          {e.basis && <div><dt>Base</dt><dd>{e.basis}</dd></div>}
        </dl>
        <Link className="link br-origin-link" to={`/listas-alerta/${e.id}`}>Abrir o cadastro <Icon name="arrowUpRight" size={13} /></Link>
      </Card>
    );
  }
  const r = source.request;
  const names = r.cameraIds.map(id => cameras.find(c => c.id === id)?.name ?? id);
  return (
    <Card title="Pedido de autoridade aprovado" action={<Badge tone="success">Aprovado</Badge>} className="br-origin">
      <div className="br-origin-head">
        <span className="br-origin-icon"><Icon name="handshake" size={24} /></span>
        <div className="br-origin-id">
          <strong className="mono">{r.number}</strong>
          <span>{r.requester.organization}</span>
          {r.requester.verified && <Badge tone="info">Quem pediu foi verificado</Badge>}
        </div>
      </div>
      <dl className="br-facts">
        <div><dt>Motivo do pedido</dt><dd>{r.reason}</dd></div>
        <div><dt>Documento</dt><dd><ul className="br-files">{r.attachments.map(a => <li key={a.name}><Icon name="file" size={14} />{a.name} <small>{bytesText(a.bytes)}</small></li>)}</ul></dd></div>
        {names.length > 0 && <div><dt>Câmeras do pedido</dt><dd>{names.join(', ')}</dd></div>}
        {r.decision && <div><dt>Aprovado por</dt><dd>{r.decision.byName} · {brDateTime(r.decision.at)}</dd></div>}
      </dl>
      <p className="br-muted">A busca de rosto olha todas as câmeras da empresa, não só as do pedido.</p>
      <Link className="link br-origin-link" to={`/solicitacoes?pedido=${encodeURIComponent(r.id)}`}>Abrir o pedido <Icon name="arrowUpRight" size={13} /></Link>
    </Card>
  );
}

/* ---------- Histórico ---------- */

function History({ items, selected, onOpen }: { items: FaceSearch[]; selected: string | null; onOpen: (id: string) => void }) {
  return (
    <Card title="Buscas desta origem" action={items.length ? <span className="count">{items.length}</span> : undefined} className="br-history">
      {items.length ? (
        <ul className="br-history-list">
          {items.map(f => (
            <li key={f.id} className={f.id === selected ? 'active' : undefined}>
              <div className="br-history-text">
                <strong>{brDateTime(f.at)} · {f.byName}</strong>
                <span className="br-history-reason">“{f.reason}”</span>
                <span className="br-muted">
                  {f.results.length} {f.results.length === 1 ? 'possível correspondência' : 'possíveis correspondências'}
                  {f.photoExpiresAt && (f.photoDeletedAt ? ` · foto apagada em ${brDateTime(f.photoDeletedAt)}` : ` · foto guardada até ${brDateTime(f.photoExpiresAt)}`)}
                </span>
              </div>
              {f.id === selected ? <Badge tone="info">Aberta</Badge> : <Button variant="ghost" icon="eye" onClick={() => onOpen(f.id)}>Ver resultado</Button>}
            </li>
          ))}
        </ul>
      ) : <p className="br-muted">Nenhuma busca feita a partir desta origem.</p>}
    </Card>
  );
}
