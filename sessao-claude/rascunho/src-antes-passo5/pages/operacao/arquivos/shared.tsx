// Peças comuns de cortes e timelapses (Passo 2): situação, validade, ações (baixar, link, prorrogar,
// excluir, tentar de novo), cadeia de custódia, links e histórico de acessos.
// As regras (validade, limites do plano, quem pode baixar) vêm de src/lib/clips.ts; aqui só a tela.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../../api';
import type { FileKind } from '../../../api/client';
import { useClipActions, useCollection, useCollectionActions } from '../../../api/hooks';
import type { Camera, Clip, ShareLink, Timelapse } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, Icon, Tabs } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import {
  CLIP_STATUS, LINK_VALIDITY, TIMELAPSE_STATUS, canDownload, clipLimits, formatBytes, isExpired, linkActive, validUntilFrom, validityLabel
} from '../../../lib/clips';
import { cx, downloadText } from '../../../lib/core';
import { brClock, brDate, brDateTime, brDay, nowIso, todayIso } from '../../../lib/dates';
import { isDemo } from '../shared';

export type FileItem = Clip | Timelapse;
export const isClip = (item: FileItem): item is Clip => 'cameraIds' in item;
export const kindOf = (item: FileItem): FileKind => (isClip(item) ? 'clips' : 'timelapses');
export const filePath = (item: FileItem) => (isClip(item) ? '/gravacoes/cortes/' : '/gravacoes/timelapse/') + encodeURIComponent(item.id);
export const cameraIdsOf = (item: FileItem) => (isClip(item) ? item.cameraIds : [item.cameraId]);

/* ---------- Formatação ---------- */

/** "01/12" a partir de AAAA-MM-DD. */
export const brShort = (day: string) => brDate(day).slice(0, 5);

/** "01/12 13:20 → 13:24" ou "23/11 07:00 → 28/11 18:00". */
export function periodLabel(start: string, end: string) {
  const a = brDay(start), b = brDay(end);
  return a === b ? `${brShort(a)} ${brClock(start)} → ${brClock(end)}` : `${brShort(a)} ${brClock(start)} → ${brShort(b)} ${brClock(end)}`;
}

/** "Até 31/12", "Manter" ou "Expirado". */
export function validityText(item: FileItem, today = todayIso()) {
  if (item.status === 'expired' || isExpired(item.validUntil, today)) return 'Expirado';
  if (item.validUntil === null) return 'Manter';
  const year = item.validUntil.slice(0, 4) !== today.slice(0, 4);
  return `até ${year ? brDate(item.validUntil) : brShort(item.validUntil)}`;
}

export const expired = (item: FileItem, today = todayIso()) => item.status === 'expired' || isExpired(item.validUntil, today);

/** "uma foto a cada 44 s", "a cada 2,6 min". */
export function intervalText(seconds: number) {
  const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (seconds < 60) return `${fmt(seconds)} s`;
  if (seconds < 3600) return `${fmt(seconds / 60)} min`;
  return `${fmt(seconds / 3600)} h`;
}

export const number = (n: number) => n.toLocaleString('pt-BR');

export function cameraName(cameras: Camera[], id: string) {
  return cameras.find(c => c.id === id)?.name ?? 'Câmera sem acesso';
}

/* ---------- Plano ---------- */

/** Limites de cortes do plano da empresa dona do arquivo (ou da câmera). */
export function usePlanLimits(companyId: string | null | undefined) {
  const companies = useCollection('companies');
  const plans = useCollection('plans');
  const company = companies.data.find(c => c.id === companyId);
  const plan = plans.data.find(p => p.id === company?.planId) ?? null;
  return { limits: clipLimits(plan), plan };
}

/* ---------- Abas ---------- */

export function FileTabs({ active }: { active: 'clips' | 'timelapses' }) {
  return <Tabs items={[
    { label: 'Cortes', to: '/gravacoes/cortes', active: active === 'clips' },
    { label: 'Timelapses', to: '/gravacoes/timelapse', active: active === 'timelapses' }
  ]} />;
}

/* ---------- Situação e validade ---------- */

export function StatusCell({ item, compact = false }: { item: FileItem; compact?: boolean }) {
  const info = isClip(item) ? CLIP_STATUS[item.status] : TIMELAPSE_STATUS[item.status];
  const working = item.status === 'processing' || item.status === 'generating';
  return (
    <div className="ar-status">
      <Badge tone={info?.tone ?? 'neutral'}>{info?.label ?? item.status}{working ? ` ${item.progress}%` : ''}</Badge>
      {working && <span className="progress ar-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progress} aria-label="Andamento"><span style={{ width: `${item.progress}%` }} /></span>}
      {item.status === 'failed' && item.failReason && !compact && <small className="ar-fail">{item.failReason}</small>}
      {item.status === 'scheduled' && !compact && <small className="muted">começa {brDateTime(item.start)}</small>}
    </div>
  );
}

export function ValidityCell({ item }: { item: FileItem }) {
  const text = validityText(item);
  return text === 'Expirado' ? <span className="ar-expired">Expirado</span> : <span>{text}</span>;
}

/* ---------- Utilidades ---------- */

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const area = document.createElement('textarea');
    area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.appendChild(area); area.select();
    const ok = document.execCommand('copy'); area.remove();
    return ok;
  }
}

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'Não foi possível concluir.');

/** Texto do arquivo de demonstração (não há vídeo nos dados de exemplo). */
function demoFileText(item: FileItem, cameras: Camera[], cameraId?: string) {
  const lines = [
    'NUVMI Vision · ARQUIVO DE DEMONSTRAÇÃO',
    'Este arquivo substitui o vídeo MP4: nos dados de exemplo não há gravação de verdade.',
    '',
    `Protocolo: ${item.protocol}`,
    `Nome: ${item.name}`,
    `Tipo: ${isClip(item) ? 'Corte' : 'Timelapse'}`,
    `Período: ${brDateTime(item.start)} até ${brDateTime(item.end)} (horário de Brasília)`
  ];
  if (isClip(item)) {
    const files = item.files.filter(f => !cameraId || f.cameraId === cameraId);
    files.forEach(f => lines.push('', `Câmera: ${cameraName(cameras, f.cameraId)}`, `Tamanho: ${formatBytes(f.bytes)}`, `SHA-256: ${f.sha256}`));
  } else {
    lines.push(`Câmera: ${cameraName(cameras, item.cameraId)}`);
    if (item.file) lines.push(`Tamanho: ${formatBytes(item.file.bytes)}`, `SHA-256: ${item.file.sha256}`);
  }
  lines.push('', `Baixado em: ${brDateTime(nowIso())}`, 'Aviso: arquivo de demonstração, sem valor de prova.');
  return lines.join('\r\n');
}

/* ---------- Ações ---------- */

/** Ações de um corte ou timelapse, com as janelas de confirmação. */
export function useFileActions(cameras: Camera[]) {
  const actions = useClipActions();
  const { toast, openModal, closeModal, confirm } = useFeedback();
  const navigate = useNavigate();
  const { can } = useMyPermissions();
  const companies = useCollection('companies');
  const plans = useCollection('plans');
  const today = todayIso();

  const limitsFor = (item: FileItem) => {
    const company = companies.data.find(c => c.id === item.companyId);
    return clipLimits(plans.data.find(p => p.id === company?.planId) ?? null);
  };

  const download = async (item: FileItem, cameraId?: string) => {
    try {
      const r = await actions.download(kindOf(item), item.id, cameraId);
      if (r.url) {
        const a = document.createElement('a');
        a.href = r.url; a.download = r.filename; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      } else downloadText(r.filename.replace(/\.mp4$/, '') + '-demonstracao.txt', demoFileText(item, cameras, cameraId));
      toast(isDemo() ? 'Arquivo de demonstração baixado. O download ficou no histórico.' : 'Download iniciado. Ele ficou registrado no histórico.', 'success');
    } catch (error) { toast(errorText(error), 'danger'); }
  };

  const share = (item: FileItem) => openModal({
    title: 'Link de compartilhamento',
    body: <LinkDialog item={item} onClose={closeModal} create={options => actions.createLink(kindOf(item), item.id, options)} />
  });

  const extend = (item: FileItem) => {
    const limits = limitsFor(item);
    openModal({
      title: 'Prorrogar validade',
      body: <ExtendDialog item={item} validities={limits.validities} maxDays={limits.maxDays} today={today} onClose={closeModal}
        save={async until => {
          try { await actions.extend(kindOf(item), item.id, until); toast(until ? `Validade prorrogada até ${brDate(until)}.` : 'O arquivo será mantido até alguém excluir.', 'success'); closeModal(); }
          catch (error) { toast(errorText(error), 'danger'); }
        }} />
    });
  };

  const remove = (item: FileItem, after?: string) => confirm({
    title: `Excluir ${isClip(item) ? 'corte' : 'timelapse'}?`,
    body: `"${item.name}" (${item.protocol}) será apagado. Links de compartilhamento param de funcionar. O registro de quem baixou continua no log de auditoria.`,
    label: 'Excluir', danger: true,
    onConfirm: async () => {
      try { await actions.remove(kindOf(item), item.id); toast(`${item.protocol} excluído.`, 'success'); if (after) navigate(after); }
      catch (error) { toast(errorText(error), 'danger'); }
    }
  });

  const retry = async (item: FileItem) => {
    try { await actions.retry(kindOf(item), item.id); toast('Tentando de novo. Ele volta para a fila.', 'success'); }
    catch (error) { toast(errorText(error), 'danger'); }
  };

  const revoke = (item: FileItem, link: ShareLink) => confirm({
    title: 'Revogar link?', body: 'Quem tiver o endereço não consegue mais abrir o vídeo.', label: 'Revogar', danger: true,
    onConfirm: async () => {
      try { await actions.revokeLink(kindOf(item), item.id, link.id); toast('Link revogado.', 'success'); }
      catch (error) { toast(errorText(error), 'danger'); }
    }
  });

  return {
    download, share, extend, remove, retry, revoke, limitsFor,
    /** O que a pessoa pode fazer com o arquivo agora. */
    allowed(item: FileItem) {
      const ok = canDownload(item, today);
      const exp = expired(item, today);
      return {
        download: can('recordings.export') && ok,
        share: can('recordings.share') && ok,
        extend: can('recordings.export') && !exp && item.status !== 'failed',
        remove: can('recordings.export'),
        retry: can('recordings.export') && item.status === 'failed'
      };
    }
  };
}

/** Janela de criar link: validade e senha opcional. Depois de criado mostra o endereço uma única vez. */
function LinkDialog({ item, create, onClose }: { item: FileItem; create: (o: { hours: number; password?: string }) => Promise<ShareLink & { url: string }>; onClose: () => void }) {
  const { toast } = useFeedback();
  const [hours, setHours] = useState(LINK_VALIDITY[0].hours);
  const [withPassword, setWithPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ url: string; expiresAt: string; hasPassword: boolean } | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const password = withPassword ? passwordRef.current?.value ?? '' : '';
    if (withPassword && password.length < 6) { toast('A senha precisa ter pelo menos 6 caracteres.', 'warning'); return; }
    setBusy(true);
    try {
      const link = await create({ hours, password: password || undefined });
      // A senha não fica guardada na tela: o campo é limpo logo depois do envio.
      if (passwordRef.current) passwordRef.current.value = '';
      setCreated({ url: link.url, expiresAt: link.expiresAt, hasPassword: link.hasPassword });
    } catch (error) { toast(errorText(error), 'danger'); }
    finally { setBusy(false); }
  };

  if (created) {
    return (
      <div className="ar-dialog">
        <p>Link criado para <strong>{item.protocol}</strong>. Copie agora: por segurança, o endereço completo não aparece de novo.</p>
        <div className="ar-url">
          <code className="mono">{created.url}</code>
          <Button icon="copy" variant="primary" onClick={async () => toast(await copyText(created.url) ? 'Link copiado.' : 'Não foi possível copiar. Selecione e copie o texto.', 'success')}>Copiar</Button>
        </div>
        <p className="muted small">Vale até {brDateTime(created.expiresAt)}. {created.hasPassword ? 'Envie a senha por outro canal (telefone, por exemplo).' : 'Sem senha: quem tiver o link consegue abrir.'} Cada abertura fica no histórico.</p>
        {isDemo() && <p className="op-visual-note"><Icon name="info" size={16} /><span>Demonstração: o endereço é fictício. Use "Simular abertura" no detalhe para ver o registro.</span></p>}
        <div className="ar-dialog-foot"><Button variant="primary" onClick={onClose}>Concluir</Button></div>
      </div>
    );
  }

  return (
    <form className="ar-dialog" onSubmit={submit}>
      <p>Entregue o vídeo à polícia ou a um cliente sem criar usuário. O rodapé da página do link mostra o código de integridade (SHA-256).</p>
      <fieldset className="ar-fieldset">
        <legend className="field-label">Validade do link</legend>
        <div className="segmented ar-segmented">
          {LINK_VALIDITY.map(v => <button key={v.hours} type="button" className={cx(hours === v.hours && 'active')} aria-pressed={hours === v.hours} onClick={() => setHours(v.hours)}>{v.label}</button>)}
        </div>
      </fieldset>
      <label className="checkbox-field ar-check"><input type="checkbox" checked={withPassword} onChange={e => setWithPassword(e.target.checked)} />Pedir senha para abrir</label>
      {withPassword && (
        <div className="field">
          <label className="field-label" htmlFor="ar-link-password">Senha (mínimo 6 caracteres)</label>
          <input id="ar-link-password" ref={passwordRef} className="field-control" type="password" autoComplete="new-password" minLength={6} />
          <p className="field-help">A senha fica só no servidor e não aparece de novo, nem para você.</p>
        </div>
      )}
      <div className="ar-dialog-foot">
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="primary" icon="link" type="submit" disabled={busy}>{busy ? 'Criando…' : 'Criar link'}</Button>
      </div>
    </form>
  );
}

/** Janela de prorrogar: só as validades do plano que vão além da atual. */
function ExtendDialog({ item, validities, maxDays, today, save, onClose }: {
  item: FileItem; validities: Array<number | null>; maxDays: number | null; today: string; save: (until: string | null) => Promise<void>; onClose: () => void;
}) {
  const options = validities
    .map(days => ({ days, until: validUntilFrom(today, days) }))
    .filter(o => item.validUntil !== null && (o.until === null || o.until > item.validUntil));
  const [choice, setChoice] = useState<number | null | undefined>(options[0]?.days);
  const [busy, setBusy] = useState(false);
  const current = item.validUntil === null ? 'Manter (sem data para apagar)' : `até ${brDate(item.validUntil)}`;
  return (
    <div className="ar-dialog">
      <p>Validade atual: <strong>{current}</strong>. O plano permite {maxDays === null ? 'manter sem prazo' : `até ${maxDays} dias a partir de hoje`}.</p>
      {options.length ? (
        <div className="ar-choices" role="radiogroup" aria-label="Nova validade">
          {options.map(o => (
            <label key={String(o.days)} className={cx('ar-choice', choice === o.days && 'active')}>
              <input type="radio" name="ar-extend" checked={choice === o.days} onChange={() => setChoice(o.days)} />
              <span><strong>{validityLabel(o.days)}</strong><small>{o.until ? `até ${brDate(o.until)}` : 'até alguém excluir'}</small></span>
            </label>
          ))}
        </div>
      ) : <p className="callout callout-warning">Já está na maior validade que o plano permite.</p>}
      <div className="ar-dialog-foot">
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="primary" icon="clock" disabled={!options.length || choice === undefined || busy}
          onClick={async () => { setBusy(true); await save(validUntilFrom(today, choice ?? null)); setBusy(false); }}>Prorrogar</Button>
      </div>
    </div>
  );
}

/** Menu "…" com ações secundárias. */
export function MoreMenu({ label, items }: { label: string; items: Array<{ label: string; icon: string; onClick?: () => void; to?: string; danger?: boolean }> }) {
  // Posição fixa calculada do botão: a tabela rola na horizontal e cortaria um menu posicionado dentro dela.
  const [open, setOpen] = useState<{ top: number; right: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : e.type !== 'mousedown' || !ref.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    window.addEventListener('scroll', close, true); window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close);
      window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close);
    };
  }, [open]);
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (open) { setOpen(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    setOpen({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) });
  };
  if (!items.length) return null;
  return (
    <div className="ar-menu" ref={ref}>
      <button type="button" className="icon-button ar-icon-btn" aria-label={label} title="Mais ações" aria-expanded={!!open} aria-haspopup="menu" onClick={toggle}><Icon name="more" size={18} /></button>
      {open && (
        <div className="ar-menu-pop" role="menu" style={{ top: open.top, right: open.right }}>
          {items.map(x => x.to
            ? <Link key={x.label} role="menuitem" className="ar-menu-item" to={x.to}><Icon name={x.icon} size={16} />{x.label}</Link>
            : <button key={x.label} type="button" role="menuitem" className={cx('ar-menu-item', x.danger && 'danger')} onClick={() => { setOpen(null); x.onClick?.(); }}><Icon name={x.icon} size={16} />{x.label}</button>)}
        </div>
      )}
    </div>
  );
}

/** Ações na linha da lista: Baixar e Link visíveis; o resto no "…". */
export function RowActions({ item, actions }: { item: FileItem; actions: ReturnType<typeof useFileActions> }) {
  const allowed = actions.allowed(item);
  const more = [
    { label: 'Abrir detalhe', icon: 'eye', to: filePath(item) },
    ...(allowed.extend ? [{ label: 'Prorrogar validade', icon: 'clock', onClick: () => actions.extend(item) }] : []),
    ...(allowed.remove ? [{ label: 'Excluir', icon: 'trash', danger: true, onClick: () => actions.remove(item) }] : [])
  ];
  return (
    <div className="ar-row-actions">
      {allowed.retry && <Button variant="secondary" icon="refresh" className="btn-sm" onClick={() => actions.retry(item)}>Tentar de novo</Button>}
      {allowed.download && <Button variant="ghost" icon="download" className="btn-sm ar-compact" title="Baixar MP4" aria-label={`Baixar ${item.protocol}`} onClick={() => actions.download(item)}><span className="ar-btn-label">Baixar</span></Button>}
      {allowed.share && <Button variant="ghost" icon="link" className="btn-sm ar-compact" title="Link de compartilhamento" aria-label={`Criar link de ${item.protocol}`} onClick={() => actions.share(item)}><span className="ar-btn-label">Link</span></Button>}
      <MoreMenu label={`Mais ações de ${item.protocol}`} items={more} />
    </div>
  );
}

/** Bloco de ações do detalhe. */
export function ActionsCard({ item, actions, backTo }: { item: FileItem; actions: ReturnType<typeof useFileActions>; backTo: string }) {
  const allowed = actions.allowed(item);
  const exp = expired(item);
  const { can } = useMyPermissions();
  return (
    <Card title="Ações">
      <div className="ar-actions">
        {allowed.download && <Button variant="primary" icon="download" onClick={() => actions.download(item)}>{isClip(item) && item.files.length > 1 ? 'Baixar todas as câmeras' : 'Baixar MP4'}</Button>}
        {allowed.share && <Button icon="link" onClick={() => actions.share(item)}>Criar link de compartilhamento</Button>}
        {allowed.retry && <Button variant="primary" icon="refresh" onClick={() => actions.retry(item)}>Tentar de novo</Button>}
        {allowed.extend && <Button icon="clock" onClick={() => actions.extend(item)}>Prorrogar validade</Button>}
        {allowed.remove && <Button variant="danger" icon="trash" onClick={() => actions.remove(item, backTo)}>Excluir</Button>}
      </div>
      {exp && <p className="ar-note"><Icon name="lock" size={16} /><span>Expirado: não dá mais para baixar nem compartilhar. A gravação original pode já ter sido apagada.</span></p>}
      {!exp && !canDownload(item, todayIso()) && item.status !== 'failed' && <p className="ar-note"><Icon name="clock" size={16} /><span>Baixar e compartilhar ficam liberados quando estiver pronto.</span></p>}
      {!can('recordings.export') && <p className="ar-note"><Icon name="lock" size={16} /><span>Seu perfil não tem a permissão "Baixar trechos de vídeo".</span></p>}
      {can('recordings.export') && !can('recordings.share') && !exp && <p className="ar-note"><Icon name="info" size={16} /><span>Link externo: só administrador e coordenador.</span></p>}
    </Card>
  );
}

/* ---------- Cadeia de custódia ---------- */

export function IntegrityCard({ files, cameras, onDownload }: {
  files: Array<{ cameraId?: string; bytes: number; sha256: string }>; cameras: Camera[]; onDownload?: (cameraId?: string) => void;
}) {
  const { toast } = useFeedback();
  return (
    <Card title="Cadeia de custódia">
      <p className="ar-lead">Cada arquivo pronto recebe um código de integridade (SHA-256). Se alguém alterar um único quadro do vídeo, o código muda. Quem recebe o arquivo pode conferir o código e comprovar que é o mesmo que saiu daqui.</p>
      {files.length ? (
        <ul className="ar-hashes">
          {files.map((f, i) => (
            <li key={f.cameraId ?? i}>
              <div className="ar-hash-head">
                <strong>{f.cameraId ? cameraName(cameras, f.cameraId) : 'Arquivo do timelapse'}</strong>
                <span className="muted">{formatBytes(f.bytes)}</span>
              </div>
              <code className="mono ar-hash">{f.sha256}</code>
              <div className="ar-hash-actions">
                <Button variant="ghost" icon="copy" className="btn-sm" onClick={async () => toast(await copyText(f.sha256) ? 'Código copiado.' : 'Não foi possível copiar.', 'success')}>Copiar</Button>
                {onDownload && files.length > 1 && <Button variant="ghost" icon="download" className="btn-sm" onClick={() => onDownload(f.cameraId)}>Baixar só esta</Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="muted">O código aparece quando o arquivo ficar pronto.</p>}
    </Card>
  );
}

/* ---------- Links ---------- */

export function LinksCard({ item, actions }: { item: FileItem; actions: ReturnType<typeof useFileActions> }) {
  const { can } = useMyPermissions();
  const { toast } = useFeedback();
  const update = useCollectionActions(kindOf(item));
  const now = nowIso();
  /** Só na demonstração: registra uma abertura como se alguém de fora tivesse aberto o link. */
  const simulateOpen = async (link: ShareLink) => {
    const at = nowIso();
    const ip = `198.51.100.${20 + (link.id.length * 7 + item.links.length * 13) % 60}`;
    try {
      await update.update(item.id, {
        links: item.links.map(l => (l.id === link.id ? { ...l, opens: l.opens + 1 } : l)),
        accessLog: [{ at, who: 'Link de compartilhamento', ip, kind: 'link-open' as const }, ...item.accessLog]
      } as never);
      toast('Abertura simulada. Veja no histórico de acessos.', 'success');
    } catch (error) { toast(errorText(error), 'danger'); }
  };
  const allowed = actions.allowed(item);
  return (
    <Card title="Links de compartilhamento" action={allowed.share ? <Button variant="ghost" icon="plus" className="btn-sm" onClick={() => actions.share(item)}>Novo link</Button> : undefined}>
      {item.links.length ? (
        <ul className="ar-links">
          {item.links.map(link => {
            const active = linkActive(link, now);
            return (
              <li key={link.id}>
                <div className="ar-link-main">
                  <Badge tone={active ? 'success' : 'neutral'}>{link.revoked ? 'Revogado' : active ? 'Ativo' : 'Vencido'}</Badge>
                  <span className="ar-link-meta">
                    <span>Criado {brDateTime(link.createdAt)} · vale até {brDateTime(link.expiresAt)}</span>
                    <small className="muted"><Icon name={link.hasPassword ? 'lock' : 'link'} size={13} /> {link.hasPassword ? 'Com senha' : 'Sem senha'} · {link.opens} {link.opens === 1 ? 'abertura' : 'aberturas'}</small>
                  </span>
                </div>
                <div className="ar-link-actions">
                  {active && isDemo() && <Button variant="ghost" icon="eye" className="btn-sm" onClick={() => simulateOpen(link)}>Simular abertura</Button>}
                  {active && can('recordings.share') && <Button variant="ghost" icon="x" className="btn-sm" onClick={() => actions.revoke(item, link)}>Revogar</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="muted">Nenhum link criado. {allowed.share ? 'Crie um para entregar o vídeo sem criar usuário.' : ''}</p>}
    </Card>
  );
}

/* ---------- Histórico de acessos ---------- */

const ACCESS_KIND: Record<Clip['accessLog'][number]['kind'], { label: string; icon: string }> = {
  download: { label: 'Baixou o arquivo', icon: 'download' },
  'link-open': { label: 'Abriu o link', icon: 'eye' },
  'link-created': { label: 'Criou um link', icon: 'link' },
  'link-revoked': { label: 'Revogou um link', icon: 'x' },
  extended: { label: 'Prorrogou a validade', icon: 'clock' }
};

export function AccessLogCard({ item }: { item: FileItem }) {
  const rows = item.accessLog.slice().sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Card title="Histórico de acessos" action={<Badge>{String(rows.length)}</Badge>}>
      {rows.length ? (
        <ol className="ar-log">
          {rows.map((entry, i) => {
            const info = ACCESS_KIND[entry.kind] ?? { label: entry.kind, icon: 'activity' };
            return (
              <li key={`${entry.at}-${i}`}>
                <span className="ar-log-icon"><Icon name={info.icon} size={15} /></span>
                <div>
                  <strong>{info.label}</strong>
                  <span className="ar-log-meta">{entry.who} · <time dateTime={entry.at}>{brDateTime(entry.at)}</time> · IP <span className="mono">{entry.ip}</span></span>
                </div>
              </li>
            );
          })}
        </ol>
      ) : <p className="muted">Ninguém baixou nem abriu ainda. Cada download e cada abertura de link ficam registrados aqui.</p>}
    </Card>
  );
}

/** Rótulo e valor em linha (lista de dados). */
export function Facts({ fields }: { fields: Array<[string, ReactNode]> }) {
  return (
    <dl className="ar-facts">
      {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === undefined || value === null || value === '' ? '—' : value}</dd></div>)}
    </dl>
  );
}

/** Não encontrado (ou sem acesso: o servidor não devolve arquivos de outras pessoas). */
export function FileMissing({ kind }: { kind: FileKind }) {
  const clip = kind === 'clips';
  return (
    <div className="section-stack">
      <div className="page-header"><div><h1 className="page-title">{clip ? 'Corte não encontrado' : 'Timelapse não encontrado'}</h1><p className="page-subtitle">Ele pode ter sido excluído ou ser de outra pessoa.</p></div></div>
      <div className="empty-state">
        <span className="empty-icon"><Icon name="film" size={28} /></span>
        <h3>Nada por aqui</h3>
        <p>Sem a permissão "Ver cortes de toda a equipe", você vê só os seus.</p>
        <Button to={clip ? '/gravacoes/cortes' : '/gravacoes/timelapse'} icon="chevronLeft">Voltar à lista</Button>
      </div>
    </div>
  );
}
