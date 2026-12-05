// Avisos e alertas (/preferencias/avisos): o que chega a mim e por onde. Vale só para a própria conta.
import { useEffect, useMemo, useState } from 'react';
import { useAlertActions, useCollection, useMyAlertPrefs, useSession } from '../../../api/hooks';
import type { AlertPrefs, AlertSound, Severity } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, Icon, Loading, PageHeader } from '../../../components/ui';
import { useIsMobile } from '../../../hooks/useQueryParams';
import { cellLocked, criticalLocked, deliveryChannels, dndActive, sounds } from '../../../lib/alertPrefs';
import { cx } from '../../../lib/core';
import { brClock, nowIso } from '../../../lib/dates';
import { playAlertSound, stopAlertSound } from '../../../lib/sound';
import { BackLink, Info, isDemo } from '../shared';
import { AlertMatrix, LOCK_TEXT, cleanMatrix, sameMatrix, setCell, useChannelsFor } from './common';

type Draft = Omit<AlertPrefs, 'id' | 'dndUntil'>;

const priorities: Array<{ id: Severity; label: string; tone: string }> = [
  { id: 'critical', label: 'Crítica', tone: 'danger' },
  { id: 'warning', label: 'Atenção', tone: 'warning' },
  { id: 'info', label: 'Informativa', tone: 'info' }
];

const digestOptions: Array<AlertPrefs['healthDigestHours']> = [6, 12, 24];

const toDraft = (p: AlertPrefs): Draft => ({
  matrix: cleanMatrix(p.matrix), unitIds: [...p.unitIds], sounds: { ...p.sounds }, repeatUntilOpened: p.repeatUntilOpened,
  volume: p.volume, quiet: { ...p.quiet }, healthDigestHours: p.healthDigestHours
});

function sameDraft(a: Draft, b: Draft) {
  const { matrix: ma, ...ra } = a, { matrix: mb, ...rb } = b;
  return sameMatrix(ma, mb) && JSON.stringify({ ...ra, unitIds: [...ra.unitIds].sort() }) === JSON.stringify({ ...rb, unitIds: [...rb.unitIds].sort() });
}

export function AlertPrefsPage() {
  const { data: prefs, isLoading, error } = useMyAlertPrefs();
  if (isLoading) return <Loading />;
  if (error || !prefs) return (
    <div className="ad-page av-page">
      <BackLink to="/preferencias" label="Preferências" />
      <PageHeader title="Avisos e alertas" />
      <Info tone="warning">Não foi possível carregar suas preferências de aviso. Recarregue a página.</Info>
    </div>
  );
  return <PrefsForm prefs={prefs} />;
}

function PrefsForm({ prefs }: { prefs: AlertPrefs }) {
  const mobile = useIsMobile();
  const { toast } = useFeedback();
  const { save, isSaving } = useMyAlertPrefs();
  const { simulate } = useAlertActions();
  const { data: session } = useSession();
  const { data: companies } = useCollection('companies');
  const { data: policies } = useCollection('alertPolicies');
  const user = session?.user;
  const role = user?.role ?? 'viewer';
  const company = companies.find(c => c.id === user?.companyId) ?? null;
  const policy = policies.find(p => p.id === user?.companyId) ?? null;
  const channels = useChannelsFor(company);
  const units = company?.units ?? [];

  const [saved, setSaved] = useState<Draft>(() => toDraft(prefs));
  const [draft, setDraft] = useState<Draft>(saved);
  const dirty = !sameDraft(draft, saved);
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const locked = criticalLocked(policy, role);

  // Avisa antes de fechar ou recarregar com alterações não salvas.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => () => stopAlertSound(), []);

  async function submit() {
    try {
      const next = await save(draft);
      const d = toDraft(next);
      setSaved(d); setDraft(d);
      toast('Preferências de aviso salvas.', 'success');
    } catch {
      toast('Não foi possível salvar. Tente novamente.', 'danger');
    }
  }

  function listen(sound: AlertSound, label: string) {
    if (sound === 'none') { toast(`A prioridade ${label.toLowerCase()} está sem som.`, 'info'); return; }
    if (draft.volume === 0) { toast('O volume está no zero.', 'info'); return; }
    if (!playAlertSound(sound, draft.volume)) toast('Este navegador não deixou tocar o som. Verifique se o áudio está liberado.', 'warning');
  }

  async function test() {
    const now = nowIso();
    const reach = deliveryChannels(prefs, 'critical', { hhmm: brClock(now), nowIso: now, locked });
    try {
      await simulate();
      if (!reach.includes('screen')) {
        toast(dndActive(prefs, now)
          ? 'Ocorrência de teste criada. O pop-up não abriu porque o "Não perturbe" está ligado.'
          : 'Ocorrência de teste criada. O pop-up não abriu porque o aviso em tela das críticas está desligado (salvo).', 'info');
      } else if (dirty) toast('O teste usa as preferências salvas. Salve para testar as mudanças.', 'info');
    } catch {
      toast('Não foi possível criar a ocorrência de teste.', 'danger');
    }
  }

  const toggleUnit = (id: string) => set({ unitIds: draft.unitIds.includes(id) ? draft.unitIds.filter(x => x !== id) : [...draft.unitIds, id] });
  const quietText = useMemo(() => `Das ${draft.quiet.from} às ${draft.quiet.to}`, [draft.quiet.from, draft.quiet.to]);

  return (
    <div className="ad-page av-page">
      <BackLink to="/preferencias" label="Preferências" />
      <PageHeader title="Avisos e alertas" description="Escolha o que chega até você e por onde. Vale só para a sua conta."
        actions={<Button icon="bell" onClick={test}>Testar com uma ocorrência crítica</Button>} />

      {locked && <Info>Sua empresa trava os avisos de ocorrências críticas na tela e no som para o seu perfil (operação 24 h). O resto você ajusta como quiser.</Info>}

      <div className="av-layout">
        <div className="av-main">
          <Card title="O que chega e por onde" className="av-card">
            <AlertMatrix value={draft.matrix} channels={channels} mobile={mobile} caption="Tipos de aviso e canais"
              locked={(k, c) => cellLocked(policy, role, k, c)} lockText={LOCK_TEXT}
              helpFor={(k, help) => (k === 'health' ? `${help.replace(/\.$/, '')} a cada ${draft.healthDigestHours} h.` : help)}
              onChange={(k, c, on) => set({ matrix: setCell(draft.matrix, k, c, on) })} />
            <p className="av-hint"><Icon name="info" size={14} />Celular é o aviso do aplicativo. E-mail e WhatsApp usam os contatos do seu perfil.</p>
          </Card>

          <Card title="Só destas unidades" className="av-card" action={<Badge>{draft.unitIds.length ? `${draft.unitIds.length} de ${units.length}` : 'Todas'}</Badge>}>
            <p className="av-text">Para avisos compartilhados (ocorrências do grupo e listas de alerta). Sem nenhuma marcada, você recebe de todas.</p>
            {units.length ? (
              <div className="chips av-units" role="group" aria-label="Unidades">
                <button type="button" className={cx('chip', !draft.unitIds.length && 'active')} aria-pressed={!draft.unitIds.length} onClick={() => set({ unitIds: [] })}>Todas as unidades</button>
                {units.map(u => (
                  <button key={u.id} type="button" className={cx('chip', draft.unitIds.includes(u.id) && 'active')} aria-pressed={draft.unitIds.includes(u.id)} onClick={() => toggleUnit(u.id)}>
                    {draft.unitIds.includes(u.id) && <Icon name="check" size={12} />}{u.name}
                  </button>
                ))}
              </div>
            ) : <p className="av-text muted">Sua conta não é ligada a uma empresa com unidades. Você recebe os avisos de tudo o que pode ver.</p>}
          </Card>
        </div>

        <aside className="av-side">
          <Card title="Sons por prioridade" className="av-card">
            <div className="av-sounds">
              {priorities.map(p => (
                <div key={p.id} className="av-sound-row">
                  <Badge tone={p.tone}>{p.label}</Badge>
                  <label className="sr-only" htmlFor={`av-sound-${p.id}`}>Som da prioridade {p.label.toLowerCase()}</label>
                  <select id={`av-sound-${p.id}`} className="field-control" value={draft.sounds[p.id]}
                    onChange={e => set({ sounds: { ...draft.sounds, [p.id]: e.target.value as AlertSound } })}>
                    {sounds.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                  <button type="button" className="icon-button av-play" aria-label={`Ouvir o som da prioridade ${p.label.toLowerCase()}`} title="Ouvir"
                    disabled={draft.sounds[p.id] === 'none'} onClick={() => listen(draft.sounds[p.id], p.label)}>
                    <Icon name="play" size={16} />
                  </button>
                </div>
              ))}
            </div>
            <label className="av-switch">
              <span><strong>Repetir o som até eu abrir o alerta</strong><small>Vale para o pop-up de ocorrência crítica.</small></span>
              <input type="checkbox" role="switch" className="switch" checked={draft.repeatUntilOpened} onChange={e => set({ repeatUntilOpened: e.target.checked })} />
            </label>
            <div className="av-volume">
              <label htmlFor="av-volume" className="field-label">Volume</label>
              <input id="av-volume" type="range" min={0} max={100} step={5} value={draft.volume}
                onChange={e => set({ volume: Number(e.target.value) })} aria-valuetext={`${draft.volume}%`} />
              <output htmlFor="av-volume">{draft.volume}%</output>
            </div>
          </Card>

          <Card title="Horário de silêncio" className="av-card">
            <label className="av-switch">
              <span><strong>Silenciar celular e WhatsApp</strong><small>Celular e WhatsApp ficam em silêncio; as críticas continuam.</small></span>
              <input type="checkbox" role="switch" className="switch" checked={draft.quiet.enabled} onChange={e => set({ quiet: { ...draft.quiet, enabled: e.target.checked } })} />
            </label>
            <div className={cx('av-quiet', !draft.quiet.enabled && 'is-off')}>
              <label className="field"><span className="field-label">Das</span>
                <input type="time" className="field-control" value={draft.quiet.from} disabled={!draft.quiet.enabled} required
                  onChange={e => e.target.value && set({ quiet: { ...draft.quiet, from: e.target.value } })} /></label>
              <label className="field"><span className="field-label">Às</span>
                <input type="time" className="field-control" value={draft.quiet.to} disabled={!draft.quiet.enabled} required
                  onChange={e => e.target.value && set({ quiet: { ...draft.quiet, to: e.target.value } })} /></label>
            </div>
            {draft.quiet.enabled && <p className="av-hint"><Icon name="moon" size={14} />{quietText}{draft.quiet.from > draft.quiet.to ? ' (atravessa a meia-noite)' : ''}. Críticas continuam chegando.</p>}
          </Card>

          <Card title="Resumo de saúde das câmeras" className="av-card">
            <p className="av-text">Câmeras sem sinal ou sem capturas chegam juntas, num resumo.</p>
            <div className="segmented av-digest" role="group" aria-label="Enviar o resumo a cada">
              {digestOptions.map(h => (
                <button key={h} type="button" className={cx(draft.healthDigestHours === h && 'active')} aria-pressed={draft.healthDigestHours === h} onClick={() => set({ healthDigestHours: h })}>A cada {h} h</button>
              ))}
            </div>
          </Card>
        </aside>
      </div>

      <div className={cx('av-savebar', dirty && 'is-dirty')} role="region" aria-label="Salvar preferências">
        <span className="av-savebar-text" aria-live="polite">
          {dirty ? <><Icon name="alert" size={15} />Você tem alterações não salvas.</> : <><Icon name="checkCircle" size={15} />Tudo salvo.{isDemo() ? ' Nesta demonstração, fica neste navegador.' : ''}</>}
        </span>
        <span className="av-savebar-actions">
          {dirty && <Button variant="ghost" onClick={() => setDraft(saved)}>Descartar</Button>}
          <Button variant="primary" icon="save" disabled={!dirty || isSaving} onClick={submit}>{isSaving ? 'Salvando…' : 'Salvar'}</Button>
        </span>
      </div>
    </div>
  );
}
