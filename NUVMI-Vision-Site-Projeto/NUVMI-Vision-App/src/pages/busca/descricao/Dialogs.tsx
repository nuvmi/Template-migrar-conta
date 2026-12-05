// Janelas da busca: motivo da busca de pessoas, ajuda "O que a busca entende", buscas salvas e "Salvar busca".
import { useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../../api';
import { useSearchActions, useSearchHistory } from '../../../api/hooks';
import type { SaveSearchInput, SearchRecord, SearchUnderstanding, WatchCategory } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon, Loading, SelectField, TextAreaField, TextField } from '../../../components/ui';
import { brDay, nowIso } from '../../../lib/dates';
import { readParams, searchHelp, vehicleTypeKeys } from '../../../lib/search';
import { categoriesFor, MAX_VALID_DAYS, validUntilIn, watchCategories } from '../../../lib/watchlists';
import { whenText } from './model';

/** Busca de pessoas (pela roupa): motivo na primeira busca da sessão. */
export function ReasonDialog({ onSubmit, onCancel }: { onSubmit: (reason: string) => Promise<void>; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (reason.trim().length < 5) { setError('Escreva o motivo (pelo menos 5 letras).'); return; }
    setBusy(true); setError(null);
    try { await onSubmit(reason.trim()); }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Não deu para buscar agora. Tente de novo.'); setBusy(false); }
  };
  return (
    <form className="bu-dialog" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p>A busca de pessoas é pela aparência (roupa, mochila, boné). Diga por que precisa: o motivo vale para esta sessão e vai para o registro de atividades.</p>
      <TextAreaField id="bu-reason" label="Motivo" required rows={3} value={reason} placeholder="Ex.: morador relatou objeto levado do jardim às 14h" onChange={e => setReason(e.target.value)} />
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="bu-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button variant="primary" type="submit" icon={busy ? 'loader' : 'search'} disabled={busy}>{busy ? 'Buscando…' : 'Buscar'}</Button>
      </div>
    </form>
  );
}

/** "O que a busca entende" (seção 3.2 do PDF). */
export function HelpBody() {
  return (
    <div className="bu-help">
      <div className="bu-help-table">
        <div className="bu-help-row head"><span>Assunto</span><span>Entende</span><span>Não entende</span></div>
        {searchHelp.map(h => (
          <div key={h.subject} className="bu-help-row">
            <strong>{h.subject}</strong>
            <span><small className="bu-help-k">Entende</small>{h.understands}</span>
            <span className="bu-muted"><small className="bu-help-k">Não entende</small>{h.not}</span>
          </div>
        ))}
      </div>
      <p className="callout callout-warning"><Icon name="alert" size={16} /><span>Termos sensíveis (arma, faca, briga) não aparecem nas sugestões. Se a empresa ligar esse tipo de busca, o resultado é sempre “possível” e serve para alguém conferir no vídeo. Nunca é prova sozinho.</span></p>
      <p className="bu-muted">Dica: diga o lugar e a hora no texto (“ontem à noite na garagem”) e os filtros se preenchem sozinhos.</p>
    </div>
  );
}

/** "Minhas buscas salvas": salvas (com apagar) e recentes. */
export function SavedSearches({ onRepeat }: { onRepeat: (rec: SearchRecord) => void }) {
  const { data, isLoading } = useSearchHistory();
  const actions = useSearchActions();
  const { toast } = useFeedback();
  const [confirming, setConfirming] = useState<string | null>(null);
  if (isLoading) return <Loading />;
  const list = data ?? [];
  const saved = list.filter(r => r.saved);
  // Recentes sem repetição (a mesma busca refeita aparece uma vez, a mais nova).
  const seen = new Set<string>();
  const recent = list.filter(r => !r.saved && !seen.has(`${r.kind}|${r.label}`) && seen.add(`${r.kind}|${r.label}`)).slice(0, 10);
  // Foto enviada e "Mais como este" não se repetem (a foto não fica guardada; o resultado de origem muda).
  const repeatable = (r: SearchRecord) => r.kind !== 'photo' || readParams<{ photo?: { source?: string } }>(r.params).photo?.source === 'crop';
  const kindLabel = (r: SearchRecord) => (r.kind === 'plates' ? 'Placas' : r.kind === 'photo' ? 'Foto' : 'Descrição');
  const remove = async (r: SearchRecord) => {
    try { await actions.removeSaved(r.id); toast(`Busca “${r.name}” apagada.`, 'success'); }
    catch (e) { toast(e instanceof ApiError ? e.message : 'Não deu para apagar.', 'danger'); }
    setConfirming(null);
  };
  return (
    <div className="bu-saved">
      <h3>Salvas</h3>
      {saved.length ? (
        <ul className="bu-saved-list">
          {saved.map(r => (
            <li key={r.id}>
              <div className="bu-saved-text">
                <strong>{r.name}</strong>
                <span>{kindLabel(r)} · {r.label} · {whenText(r.at)}</span>
                {r.watchEntryId && <Link className="bu-link" to={`/listas-alerta/${encodeURIComponent(r.watchEntryId)}`}><Icon name="bell" size={13} />Avisa quando aparecer</Link>}
              </div>
              <div className="bu-saved-actions">
                {confirming === r.id ? (
                  <>
                    <span className="bu-muted">Apagar?</span>
                    <Button variant="danger" className="btn-sm" onClick={() => remove(r)}>Apagar</Button>
                    <Button className="btn-sm" onClick={() => setConfirming(null)}>Não</Button>
                  </>
                ) : (
                  <>
                    <Button variant="secondary" className="btn-sm" icon="refresh" onClick={() => onRepeat(r)}>Repetir</Button>
                    <button type="button" className="icon-button" aria-label={`Apagar a busca salva ${r.name}`} onClick={() => setConfirming(r.id)}><Icon name="trash" size={16} /></button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="bu-muted">Nenhuma busca salva ainda. Depois de buscar, use “Salvar busca”.</p>}
      <h3>Recentes</h3>
      {recent.length ? (
        <ul className="bu-saved-list">
          {recent.map(r => (
            <li key={r.id}>
              <div className="bu-saved-text"><strong>{r.label}</strong><span>{kindLabel(r)} · {whenText(r.at)}</span></div>
              <div className="bu-saved-actions">{repeatable(r) ? <Button variant="ghost" className="btn-sm" icon="refresh" onClick={() => onRepeat(r)}>Repetir</Button> : <span className="bu-muted">faça a busca por foto de novo</span>}</div>
            </li>
          ))}
        </ul>
      ) : <p className="bu-muted">Suas buscas aparecem aqui.</p>}
      <p className="bu-muted bu-saved-note">Só você vê suas buscas. Toda busca também fica no registro de atividades.</p>
    </div>
  );
}

/** "Salvar busca": nome e, para veículos, "Avisar quando aparecer" (alerta de Características na lista de alerta). */
export function SaveSearchDialog({ text, label, params, companyId, understood, canNotify, onSaved, onCancel }: {
  text: string; label: string; params: string; companyId: string | null; understood: SearchUnderstanding; canNotify: boolean;
  onSaved: (rec: SearchRecord) => void; onCancel: () => void;
}) {
  const actions = useSearchActions();
  const vehicle = understood.target === 'vehicle';
  const [name, setName] = useState(text.slice(0, 60));
  const [notify, setNotify] = useState(false);
  const categories = categoriesFor('features');
  const [category, setCategory] = useState<WatchCategory>(categories.includes('suspect') ? 'suspect' : categories[0]);
  const [reason, setReason] = useState('');
  const today = brDay(nowIso());
  const maxDay = brDay(validUntilIn(MAX_VALID_DAYS, nowIso()));
  const [until, setUntil] = useState(brDay(validUntilIn(90, nowIso())));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<[string, string] | null>(null);
  const types = understood.types.filter(t => vehicleTypeKeys.includes(t));

  const submit = async () => {
    if (name.trim().length < 2) { setError(['bu-save-name', 'Dê um nome para a busca.']); return; }
    if (notify) {
      if (reason.trim().length < 5) { setError(['bu-save-reason', 'Escreva o motivo do alerta (pelo menos 5 letras).']); return; }
      if (!until || until <= today) { setError(['bu-save-until', 'A validade precisa ser no futuro.']); return; }
      if (until > maxDay) { setError(['bu-save-until', 'Validade de no máximo 1 ano.']); return; }
    }
    setBusy(true); setError(null);
    const input: SaveSearchInput = {
      kind: 'description', name: name.trim(), label, params, companyId,
      notify: notify ? { category, reason: reason.trim(), validUntil: new Date(`${until}T23:59:00-03:00`).toISOString(), types, colors: understood.colors } : null
    };
    try { onSaved(await actions.save(input)); }
    catch (e) { setError(['', e instanceof ApiError ? e.message : 'Não deu para salvar agora.']); setBusy(false); }
  };
  const err = (id: string) => (error && error[0] === id ? <p className="bu-err" role="alert">{error[1]}</p> : null);
  return (
    <form className="bu-dialog" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <TextField id="bu-save-name" label="Nome" required value={name} maxLength={60} onChange={e => setName(e.target.value)} help={`Busca: “${label}”`} />
      {err('bu-save-name')}
      {vehicle && canNotify && (
        <div className="bu-notify">
          <label className="bu-switch"><input type="checkbox" className="switch" checked={notify} onChange={e => setNotify(e.target.checked)} />
            <span><strong>Avisar quando aparecer</strong><small>Cria um alerta de Características na lista de alerta. Quando um veículo assim passar, você recebe o aviso.</small></span></label>
          {notify && (
            <div className="bu-notify-fields">
              <SelectField id="bu-save-category" label="Categoria" value={category} onChange={e => setCategory(e.target.value as WatchCategory)} options={categories.map(k => ({ value: k, label: watchCategories[k].label }))} />
              <TextField id="bu-save-until" label="Vale até" type="date" required value={until} min={today} max={maxDay} onChange={e => setUntil(e.target.value)} help="No máximo 1 ano." />
              {err('bu-save-until')}
              <TextAreaField id="bu-save-reason" label="Motivo" required rows={2} full value={reason} placeholder="Ex.: veículo visto rondando a portaria à noite" onChange={e => setReason(e.target.value)} />
              {err('bu-save-reason')}
            </div>
          )}
        </div>
      )}
      {vehicle && !canNotify && <p className="bu-muted">“Avisar quando aparecer” precisa da permissão de criar alertas de placa.</p>}
      {error && !error[0] && <p className="error-message" role="alert">{error[1]}</p>}
      <div className="bu-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button variant="primary" type="submit" icon={busy ? 'loader' : 'save'} disabled={busy}>{busy ? 'Salvando…' : 'Salvar busca'}</Button>
      </div>
    </form>
  );
}
