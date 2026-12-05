// /listas-alerta/novo e /listas-alerta/:id/editar — Cadastro de alerta de lista (Passo 6), um formulário só, em seções:
// O quê · Por quê · Onde e quando · Quem é avisado · Compartilhar. Sem categoria, motivo e validade não salva.
// Pessoa de interesse: só com a permissão, campos mínimos (LGPD), 1 a 5 fotos conferidas e validade de até 90 dias.
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from '../../api';
import type { WatchInput } from '../../api/client';
import { useCollection, useWatchActions } from '../../api/hooks';
import type { Severity, WatchCategory, WatchEntry, WatchKind, WatchShare } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, EmptyState, Icon, Loading, PageHeader, SelectField, TextAreaField, TextField } from '../../components/ui';
import { WherePicker } from '../../components/WherePicker';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { priorityLabels } from '../../lib/alarmRules';
import { cx } from '../../lib/core';
import { brDay } from '../../lib/dates';
import {
  DEFAULT_VALID_DAYS, canEditEntry, canPeople, categoriesFor, convertPlate, displayPlate, fragmentProblem, isCompanyAdmin, maxDaysFor, nextPersonReference,
  normalizePlate, plateFormat, validUntilIn, vehicleColors, vehicleTypes, watchCategories, watchKindLabels, watchProblem, watchShareLabels, watchStatusNow,
  type WatchDraft
} from '../../lib/watchlists';
import { PlateTag } from './shared';
import { NoAccess, brDayText, useNow, useWatchActor } from './lista/common';
import { ChipPick, FieldError, PhotoPicker, Section, SwitchRow, TagInput, WindowsEditor, type DraftPhoto } from './lista/formParts';

interface Draft {
  companyId: string;
  kind: WatchKind;
  category: WatchCategory | '';
  categoryNote: string;
  priority: Severity;
  reason: string;
  basis: string;
  attachments: string[];
  plateText: string;
  exactOnly: boolean;
  fragment: string;
  models: string[];
  colors: string[];
  types: string[];
  passes: string;
  minutes: string;
  reference: string;
  name: string;
  photos: DraftPhoto[];
  where: WatchEntry['where'];
  notify: WatchEntry['notify'];
  share: WatchShare;
  validDay: string;
}

const kindIcons: Record<WatchKind, string> = { plate: 'plate', features: 'search', behavior: 'route', person: 'user' };
const kindHelp: Record<WatchKind, string> = {
  plate: 'Uma placa conhecida.', features: 'Parte da placa, modelo, cor ou tipo.', behavior: 'Qualquer veículo que passa muitas vezes.', person: 'Rosto de uma pessoa de interesse.'
};
const shareHelp: Record<WatchShare, string> = {
  me: 'Só você vê e edita na lista. Os avisos chegam a quem você escolheu.',
  groups: 'Quem é dos grupos avisados vê o alerta na lista.',
  company: 'Quem pode ver listas de alerta na empresa vê o alerta.',
  partners: 'Também vai para parceiros e órgãos públicos ligados à empresa. Só o administrador escolhe.'
};
const dayToIso = (day: string) => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T23:59:00-03:00`).toISOString() : '');

function draftFrom(e: WatchEntry): Draft {
  return {
    companyId: e.companyId, kind: e.kind, category: e.category, categoryNote: e.categoryNote, priority: e.priority, reason: e.reason, basis: e.basis, attachments: [...e.attachments],
    plateText: e.plate ? displayPlate(e.plate.text) : '', exactOnly: !!e.plate?.exactOnly,
    fragment: e.features?.fragment ?? '', models: [...(e.features?.models ?? [])], colors: [...(e.features?.colors ?? [])], types: [...(e.features?.types ?? [])],
    passes: String(e.behavior?.passes ?? 3), minutes: String(e.behavior?.minutes ?? 20),
    reference: e.person?.reference ?? '', name: e.person?.name ?? '',
    photos: (e.person?.photos ?? []).map(p => ({ key: p.id, src: p.src, quality: p.quality, saved: !p.src })),
    where: structuredClone(e.where), notify: structuredClone(e.notify), share: e.share, validDay: brDay(e.validUntil)
  };
}

export function WatchFormPage({ edit }: { edit: boolean }) {
  const { id } = useParams();
  const actor = useWatchActor();
  const now = useNow();
  const { data: entries, isLoading } = useCollection('watchEntries');
  const { data: groups } = useCollection('groups');
  const entry = edit ? entries.find(e => e.id === id) : undefined;

  if (!actor || isLoading) return <div className="section-stack"><PageHeader title={edit ? 'Editar alerta' : 'Novo alerta'} /><Loading /></div>;
  const vehicles = actor.tier === 'plataforma' || actor.permissions.includes('plates.lists');
  const people = canPeople(actor);
  if (!vehicles && !people) return <div className="section-stack"><PageHeader title={edit ? 'Editar alerta' : 'Novo alerta'} /><NoAccess /></div>;
  if (edit) {
    const back = <Button to="/listas-alerta" icon="chevronLeft">Voltar às listas</Button>;
    if (!entry) return <div className="section-stack"><PageHeader title="Editar alerta" /><EmptyState title="Alerta não encontrado" description="Ele pode ter sido apagado ou não estar visível para você." action={back} /></div>;
    if (!canEditEntry(actor, entry, groups)) {
      return <div className="section-stack"><PageHeader title={`Editar ${entry.number}`} />
        <EmptyState title="Você não pode editar este alerta" description={entry.origin ? `Foi enviado por ${entry.origin.name}: só quem enviou edita.` : 'O coordenador edita só os alertas dos grupos dele.'}
          action={<Button to={`/listas-alerta/${entry.id}`}>Abrir o alerta</Button>} /></div>;
    }
    const st = watchStatusNow(entry, now);
    if (st === 'expired' || st === 'closed') {
      return <div className="section-stack"><PageHeader title={`Editar ${entry.number}`} />
        <EmptyState title={st === 'expired' ? 'Alerta vencido' : 'Alerta encerrado'} description={st === 'expired' ? 'Renove o alerta antes de mudar o cadastro.' : 'Alerta encerrado não muda. Se precisar, crie outro.'}
          action={<Button to={`/listas-alerta/${entry.id}`}>Abrir o alerta</Button>} /></div>;
    }
  }
  return <WatchForm key={entry?.id ?? 'novo'} entry={entry ?? null} now={now} vehicles={vehicles} people={people} />;
}

function WatchForm({ entry, now, vehicles, people }: { entry: WatchEntry | null; now: string; vehicles: boolean; people: boolean }) {
  const actor = useWatchActor()!;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { toast } = useFeedback();
  const watch = useWatchActions();
  const { data: entries } = useCollection('watchEntries');
  const { data: companies } = useCollection('companies');
  const { data: groups } = useCollection('groups');
  const { data: users } = useCollection('users');
  const { data: allCameras } = useVisibleCameras();
  const chooseCompany = actor.tier === 'plataforma' || actor.tier === 'revenda';
  const admin = isCompanyAdmin(actor);

  const [d, setD] = useState<Draft>(() => {
    if (entry) return draftFrom(entry);
    // Vindo dos relatórios: ?placa=ABC1D23&motivo=... já abre como placa, com o texto e o motivo preenchidos.
    const askedPlate = (params.get('placa') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
    const asked = (askedPlate ? 'plate' : params.get('tipo')) as WatchKind | null;
    const kinds: WatchKind[] = [...(vehicles ? ['plate', 'features', 'behavior'] as WatchKind[] : []), ...(people ? ['person'] as WatchKind[] : [])];
    const kind = asked && kinds.includes(asked) ? asked : kinds[0];
    const companyId = chooseCompany ? (params.get('empresa') ?? companies[0]?.id ?? '') : actor.companyId ?? '';
    return {
      companyId, kind, category: kind === 'behavior' ? 'behavior' : '', categoryNote: '', priority: kind === 'behavior' ? 'warning' : 'warning', reason: (params.get('motivo') ?? '').slice(0, 400), basis: '', attachments: [],
      plateText: kind === 'plate' ? askedPlate : '', exactOnly: false, fragment: '', models: [], colors: [], types: [], passes: '3', minutes: '20',
      reference: kind === 'person' ? nextPersonReference(entries, companyId) : '', name: '', photos: [],
      where: { unitIds: [], cameraIds: [], windows: [] }, notify: { groupIds: [], userIds: [], central: false, clip: true }, share: 'company',
      validDay: brDay(validUntilIn(DEFAULT_VALID_DAYS, now))
    };
  });
  const [error, setError] = useState<[string, string] | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Draft>) => { setD(x => ({ ...x, ...patch })); setError(null); };

  const company = companies.find(c => c.id === d.companyId);
  const cameras = allCameras.filter(c => c.companyId === d.companyId);
  const companyGroups = groups.filter(g => g.companyId === d.companyId);
  const companyUsers = users.filter(u => u.companyId === d.companyId && u.status !== 'disabled');
  const maxDays = maxDaysFor(d.kind);
  const kinds: WatchKind[] = [...(vehicles ? ['plate', 'features', 'behavior'] as WatchKind[] : []), ...(people ? ['person'] as WatchKind[] : [])];
  const cats = categoriesFor(d.kind);
  const plateNorm = normalizePlate(d.plateText);
  const fmt = plateFormat(plateNorm);
  const converted = fmt ? convertPlate(plateNorm) : null;
  const fragProblem = d.fragment ? fragmentProblem(d.fragment) : null;

  const changeKind = (kind: WatchKind) => {
    if (kind === d.kind) return;
    const days = Math.min(Math.max(1, Math.round((Date.parse(dayToIso(d.validDay) || now) - Date.parse(now)) / 86_400_000)), maxDaysFor(kind));
    set({
      kind, category: kind === 'behavior' ? 'behavior' : (d.category && categoriesFor(kind).includes(d.category as WatchCategory) ? d.category : ''),
      reference: kind === 'person' && !d.reference ? nextPersonReference(entries, d.companyId) : d.reference,
      share: d.share === 'partners' && kind === 'person' ? 'company' : d.share,
      validDay: brDay(validUntilIn(kind === 'person' ? Math.min(days, maxDaysFor(kind)) : days, now))
    });
  };
  const changeCategory = (category: WatchCategory | '') => set({ category, priority: category ? watchCategories[category].priority : d.priority });
  const changeCompany = (companyId: string) => set({
    companyId, where: { ...d.where, unitIds: [], cameraIds: [] }, notify: { ...d.notify, groupIds: [], userIds: [] },
    reference: d.kind === 'person' && !entry ? nextPersonReference(entries, companyId) : d.reference
  });

  const input = (): WatchInput => ({
    companyId: chooseCompany ? d.companyId : undefined,
    kind: d.kind, category: d.category as WatchCategory, categoryNote: d.categoryNote, priority: d.priority, reason: d.reason, basis: d.basis, attachments: d.attachments,
    plate: d.kind === 'plate' ? { text: plateNorm, format: fmt ?? 'mercosul', exactOnly: d.exactOnly } : null,
    features: d.kind === 'features' ? { fragment: d.fragment.toUpperCase().replace(/[^A-Z0-9?]/g, ''), models: d.models, colors: d.colors, types: d.types } : null,
    behavior: d.kind === 'behavior' ? { passes: Number(d.passes), minutes: Number(d.minutes) } : null,
    person: d.kind === 'person' ? { reference: d.reference, name: d.name, photos: d.photos.map(p => ({ src: p.saved ? '' : p.src, quality: p.quality ?? { face: false, frontal: false, sharp: false } })) } : null,
    where: d.where, notify: d.notify, share: d.share, validUntil: dayToIso(d.validDay)
  });

  const findProblem = (): [string, string] | null => {
    if (chooseCompany && !company) return ['wl-company', 'Escolha a empresa do alerta.'];
    if (d.kind === 'person' && d.photos.some(p => !p.quality)) return ['wl-photos', 'Espere a conferência das fotos terminar.'];
    const data = input();
    const draft = { ...data, person: data.person ? { reference: data.person.reference, name: data.person.name, photos: data.person.photos.map(p => ({ quality: p.quality })) } : null } as unknown as WatchDraft;
    const problem = watchProblem(draft, now);
    if (problem) return problem;
    if (d.share === 'partners' && !admin) return ['wl-share', 'Só o administrador compartilha com parceiros.'];
    if (d.share === 'partners' && d.kind === 'person' && d.category !== 'missing') return ['wl-share', 'Pessoas só vão para parceiros na categoria Desaparecido.'];
    return null;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const problem = findProblem();
    if (problem) {
      setError(problem);
      const el = document.getElementById(problem[0]);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus({ preventScroll: true });
      toast(problem[1], 'warning');
      return;
    }
    setSaving(true);
    try {
      const saved = entry ? await watch.update(entry.id, input()) : await watch.create(input());
      toast(entry ? 'Alerta salvo.' : `Alerta ${saved.number} criado. Ele já está valendo.`, 'success');
      navigate(`/listas-alerta/${saved.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Não foi possível salvar.', 'danger');
      setSaving(false);
    }
  };

  const loadSavedPhotos = async () => {
    if (!entry) return;
    try {
      const list = await watch.photos(entry.id);
      setD(x => ({ ...x, photos: [...list.map(p => ({ key: p.id, src: p.src, quality: p.quality })), ...x.photos.filter(p => !p.saved)] }));
      toast('Fotos abertas. A abertura ficou no registro de atividades.', 'info');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível abrir as fotos.', 'danger'); }
  };
  const addAttachment = (ev: ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (f && d.attachments.length < 5) set({ attachments: [...d.attachments, f.name] });
    ev.target.value = '';
  };

  const back = entry ? `/listas-alerta/${entry.id}` : `/listas-alerta?aba=${{ plate: 'placas', features: 'caracteristicas', behavior: 'comportamento', person: 'pessoas' }[d.kind]}`;
  const hasSaved = d.photos.some(p => p.saved);
  const validIso = dayToIso(d.validDay);
  const validDays = validIso ? Math.floor((Date.parse(validIso) - Date.parse(now)) / 86_400_000) : 0;
  const quick = d.kind === 'person' ? [30, 60, 90] : [30, 90, 180, 365];

  return (
    <div className="section-stack wl-form-page">
      <Link to={back} className="back-link"><Icon name="chevronLeft" size={14} />{entry ? entry.number : 'Listas de alerta'}</Link>
      <PageHeader eyebrow={entry ? entry.number : undefined} title={entry ? 'Editar alerta' : 'Novo alerta'}
        description="Diga o que procurar, por quê, onde e até quando vale, e quem é avisado." />

      <form className="wl-form" onSubmit={submit} noValidate>
        <div className="wl-form-main">
          <Section n={1} title="O quê" help={entry ? `Tipo: ${watchKindLabels[d.kind]} (não muda depois de criado).` : 'Escolha o tipo de alerta.'}>
            {chooseCompany && (
              <SelectField id="wl-company" label="Empresa" required value={d.companyId} onChange={e => changeCompany(e.target.value)} disabled={!!entry}
                options={[{ value: '', label: 'Escolha a empresa' }, ...companies.map(c => ({ value: c.id, label: c.name }))]}
                help="Equipe NUVMI: o alerta fica na empresa escolhida." />
            )}
            {!entry && (
              <div className="wl-kinds" role="radiogroup" aria-label="Tipo de alerta">
                {kinds.map(k => (
                  <button key={k} type="button" role="radio" aria-checked={d.kind === k} className={cx('wl-kind', d.kind === k && 'active')} onClick={() => changeKind(k)}>
                    <Icon name={kindIcons[k]} size={20} /><strong>{watchKindLabels[k]}</strong><small>{kindHelp[k]}</small>
                  </button>
                ))}
              </div>
            )}

            {d.kind === 'plate' && (
              <div className="wl-plate-field">
                <div className="field">
                  <label className="field-label" htmlFor="wl-plate">Placa <span className="required">*</span></label>
                  <input id="wl-plate" className="field-control wl-plate-input" value={d.plateText} maxLength={8} autoComplete="off" placeholder="ABC1D23 ou ABC-1234"
                    aria-invalid={error?.[0] === 'wl-plate'} onChange={e => set({ plateText: e.target.value.toUpperCase() })} />
                  <p className="field-help">{fmt
                    ? <>{fmt === 'mercosul' ? 'Placa Mercosul' : 'Placa modelo antigo'}{converted && !d.exactOnly && <> · também vale <strong>{displayPlate(converted)}</strong></>}</>
                    : d.plateText ? 'Formato antigo (ABC-1234) ou Mercosul (ABC1D23).' : 'A conversão entre o modelo antigo e o Mercosul é automática.'}</p>
                  <FieldError id="wl-plate" error={error} />
                </div>
                {fmt && <div className="wl-plate-preview" aria-hidden="true"><PlateTag text={plateNorm} size="lg" /></div>}
                <label className="wl-check">
                  <input type="checkbox" checked={d.exactOnly} onChange={e => set({ exactOnly: e.target.checked })} />
                  <span><strong>Só placa exata</strong><small>Não avisa leituras parecidas (ex.: 8 lido no lugar de B) nem a conversão antigo ↔ Mercosul.</small></span>
                </label>
              </div>
            )}

            {d.kind === 'features' && (
              <div className="wl-grid">
                <div className="field">
                  <label className="field-label" htmlFor="wl-fragment">Pedaço da placa</label>
                  <input id="wl-fragment" className="field-control wl-plate-input" value={d.fragment} maxLength={7} placeholder="NUV?M4?" autoComplete="off"
                    aria-invalid={error?.[0] === 'wl-fragment'} onChange={e => set({ fragment: e.target.value.toUpperCase().replace(/[^A-Z0-9?]/g, '') })} />
                  <p className="field-help">Use <strong>?</strong> para o caractere que não sabe. Com menos de 7, vale qualquer trecho da placa.</p>
                  {fragProblem && error?.[0] !== 'wl-fragment' && <p className="wl-hint">{fragProblem}</p>}
                  <FieldError id="wl-fragment" error={error} />
                </div>
                <TagInput id="wl-models" label="Modelos" value={d.models} onChange={models => set({ models })} placeholder="Ex.: Hilux" />
                <div className="field full-width"><span className="field-label">Cores</span>
                  <ChipPick label="Cores" options={vehicleColors.map(c => ({ value: c, label: c }))} value={d.colors} onChange={colors => set({ colors })} /></div>
                <div className="field full-width"><span className="field-label">Tipos</span>
                  <ChipPick label="Tipos de veículo" options={vehicleTypes.map(c => ({ value: c, label: c }))} value={d.types} onChange={types => set({ types })} /></div>
                <p className="wl-muted full-width">Lista vazia = qualquer. Sem pedaço da placa, combine pelo menos dois critérios (ex.: modelo e cor).</p>
              </div>
            )}

            {d.kind === 'behavior' && (
              <div className="wl-behavior">
                <p className="wl-sentence">Avisar quando <strong>qualquer veículo</strong> passar</p>
                <div className="wl-behavior-inputs">
                  <label className="wl-inline-field"><input id="wl-passes" type="number" min={2} max={20} className="field-control" value={d.passes} aria-invalid={error?.[0] === 'wl-passes'}
                    onChange={e => set({ passes: e.target.value })} aria-label="Número de passagens" /><span>vezes em</span></label>
                  <label className="wl-inline-field"><input id="wl-minutes" type="number" min={1} max={1440} className="field-control" value={d.minutes} aria-invalid={error?.[0] === 'wl-minutes'}
                    onChange={e => set({ minutes: e.target.value })} aria-label="Intervalo em minutos" /><span>minutos</span></label>
                </div>
                <FieldError id="wl-passes" error={error} /><FieldError id="wl-minutes" error={error} />
                <p className="wl-muted">Conta as passagens da mesma placa nas câmeras escolhidas em "Onde e quando". Bom para quem fica rondando.</p>
              </div>
            )}

            {d.kind === 'person' && (
              <div className="wl-person">
                <div className="callout callout-info wl-lgpd-box"><Icon name="lock" size={17} />
                  <span><strong>Dado sensível (LGPD).</strong> Só o mínimo: referência interna, nome se quiser e as fotos. Não informe CPF, endereço, filiação nem antecedentes.
                    As fotos são apagadas quando o alerta vence ou é encerrado, e toda abertura fica no registro.</span></div>
                <div className="wl-grid">
                  <TextField id="wl-reference" label="Referência interna" required value={d.reference} maxLength={20} onChange={e => set({ reference: e.target.value.toUpperCase() })}
                    help="Sugerida pelo sistema. É como a pessoa aparece nos alertas." aria-invalid={error?.[0] === 'wl-reference'} />
                  <TextField id="wl-name" label="Nome (opcional)" value={d.name} maxLength={60} onChange={e => set({ name: e.target.value })} help="Pode ficar vazio ou só com as iniciais." />
                </div>
                <FieldError id="wl-reference" error={error} />
                <div className="field">
                  <span className="field-label">Fotos do rosto <span className="required">*</span></span>
                  <PhotoPicker value={d.photos} lockedSaved={hasSaved} onChange={fn => { setD(x => ({ ...x, photos: fn(x.photos) })); setError(null); }} check={watch.checkPhoto} />
                  {hasSaved && <button type="button" className="link wl-saved-link" onClick={() => void loadSavedPhotos()}>Abrir as fotos salvas para trocar ou tirar (fica no registro)</button>}
                  <FieldError id="wl-photos" error={error} />
                </div>
              </div>
            )}
          </Section>

          <Section n={2} title="Por quê" help="Categoria fixa e o motivo detalhado. Sem motivo não salva.">
            <div className="wl-grid">
              <SelectField id="wl-category" label="Categoria" required value={d.category} onChange={e => changeCategory(e.target.value as WatchCategory | '')}
                options={[{ value: '', label: 'Escolha a categoria' }, ...cats.map(k => ({ value: k, label: watchCategories[k].label }))]}
                help={d.category ? `Prioridade sugerida: ${priorityLabels[watchCategories[d.category].priority]}.` : 'Furto e Desaparecido sugerem prioridade crítica.'} />
              {d.category === 'other'
                ? <TextField id="wl-category-note" label="Qual categoria?" required value={d.categoryNote} maxLength={40} onChange={e => set({ categoryNote: e.target.value })} placeholder="Ex.: Dívida com o condomínio" />
                : <div aria-hidden="true" />}
            </div>
            <FieldError id="wl-category" error={error} /><FieldError id="wl-category-note" error={error} />
            <TextAreaField id="wl-reason" label="Motivo" required rows={3} value={d.reason} maxLength={300} onChange={e => set({ reason: e.target.value })}
              placeholder={d.kind === 'person' ? 'Ex.: Morador saiu e não voltou. Família pediu ajuda à administração.' : 'Ex.: B.O. 4821/2026 · furto na garagem em 28/11'}
              help="Aparece para quem recebe o aviso. Coloque o número do B.O. quando houver." />
            <FieldError id="wl-reason" error={error} />
            {d.kind === 'person' && <>
              <TextField id="wl-basis" label="Base do cadastro" required value={d.basis} maxLength={120} onChange={e => set({ basis: e.target.value })}
                placeholder="Ex.: Pedido da família · B.O. 5120/2026" help="B.O., pedido da família ou decisão da administração." />
              <FieldError id="wl-basis" error={error} />
            </>}
            <div className="wl-attach">
              <span className="field-label">Anexos (opcional)</span>
              <div className="chips">
                {d.attachments.map(a => <button key={a} type="button" className="chip active" aria-label={`Tirar ${a}`} onClick={() => set({ attachments: d.attachments.filter(x => x !== a) })}><Icon name="file" size={12} />{a}<Icon name="x" size={12} /></button>)}
                {d.attachments.length < 5 && <label className="chip wl-file"><Icon name="plus" size={12} />Anexar B.O. ou foto do veículo<input type="file" onChange={addAttachment} /></label>}
              </div>
              {api.mode === 'mock' && <small className="wl-muted">Demonstração: só o nome do arquivo é guardado.</small>}
            </div>
          </Section>

          <Section n={3} title="Onde e quando" help="Nada escolhido = todas as câmeras da empresa, o dia todo.">
            <div className="field"><span className="field-label">Unidades</span>
              <ChipPick label="Unidades" options={(company?.units ?? []).map(u => ({ value: u.id, label: u.name }))} value={d.where.unitIds}
                onChange={unitIds => set({ where: { ...d.where, unitIds } })} empty={company ? 'A empresa não tem unidades cadastradas.' : 'Escolha a empresa primeiro.'} /></div>
            <div className="field og-where-full"><span className="field-label">Câmeras</span>
              {cameras.length
                ? <WherePicker cameras={cameras} value={d.where.cameraIds} only={d.kind === 'plate' ? 'plates' : undefined} label="Câmeras"
                    onChange={cameraIds => set({ where: { ...d.where, cameraIds } })} />
                : <p className="wl-muted">{company ? 'Nenhuma câmera desta empresa visível para você.' : 'Escolha a empresa primeiro.'}</p>}</div>
            <p className="wl-muted">{!d.where.unitIds.length && !d.where.cameraIds.length ? 'Vale em todas as câmeras da empresa.' : 'Vale nas unidades e câmeras marcadas.'}</p>
            <div className="field"><span className="field-label">Horários</span>
              <WindowsEditor value={d.where.windows} onChange={windows => set({ where: { ...d.where, windows } })} /></div>
            <div className="wl-valid">
              <TextField id="wl-valid" label="Validade" type="date" required value={d.validDay} min={brDay(now)} max={brDay(validUntilIn(maxDays, now))}
                onChange={e => set({ validDay: e.target.value })} aria-invalid={error?.[0] === 'wl-valid'}
                help={d.kind === 'person' ? 'Pessoa: no máximo 90 dias, renovável com novo motivo.' : 'Padrão de 90 dias, no máximo 1 ano. Avisamos 7 dias antes de vencer.'} />
              <div className="chips" role="group" aria-label="Validade rápida">
                {quick.map(n => {
                  const day = brDay(validUntilIn(n, now));
                  return <button key={n} type="button" className={cx('chip', d.validDay === day && 'active')} onClick={() => set({ validDay: day })}>{n === 365 ? '1 ano' : `${n} dias`}</button>;
                })}
              </div>
              {validIso && validDays > 0 && <small className="wl-muted">Vale até {brDayText(validIso)} ({validDays} {validDays === 1 ? 'dia' : 'dias'}).</small>}
            </div>
            <FieldError id="wl-valid" error={error} />
          </Section>

          <Section n={4} title="Quem é avisado" help="O canal de cada pessoa segue as preferências de aviso dela.">
            <div className="field"><span className="field-label">Prioridade</span>
              <div className="segmented wl-priority" role="radiogroup" aria-label="Prioridade">
                {(['critical', 'warning', 'info'] as Severity[]).map(p => <button key={p} type="button" role="radio" aria-checked={d.priority === p}
                  className={cx(d.priority === p && 'active', `wl-prio-${p}`)} onClick={() => set({ priority: p })}>{priorityLabels[p]}</button>)}
              </div>
              {d.kind !== 'person' && d.kind === 'plate' && !d.exactOnly && <p className="field-help">Leitura parecida (uma letra trocada) chega sempre como Atenção.</p>}
            </div>
            <div className="wl-grid">
              <div className="field"><span className="field-label">Grupos</span>
                <ChipPick label="Grupos" options={companyGroups.map(g => ({ value: g.id, label: g.name }))} value={d.notify.groupIds}
                  onChange={groupIds => set({ notify: { ...d.notify, groupIds } })} empty="Esta empresa não tem grupos." /></div>
              <div className="field"><span className="field-label">Pessoas</span>
                <ChipPick label="Pessoas" options={companyUsers.map(u => ({ value: u.id, label: u.name }))} value={d.notify.userIds}
                  onChange={userIds => set({ notify: { ...d.notify, userIds } })} empty="Nenhuma pessoa nesta empresa." /></div>
            </div>
            {!d.notify.groupIds.length && !d.notify.userIds.length && <p className="wl-muted">Ninguém marcado: avisa quem cuida das câmeras onde o alerta vale.</p>}
            <div className="wl-switches">
              <SwitchRow label="Enviar à central de monitoramento" checked={d.notify.central && !!company?.monitoring} disabled={!company?.monitoring}
                help={company?.monitoring ? 'Vai quando alguém confirma o alerta ("É o veículo").' : 'A empresa não tem central de monitoramento.'}
                onChange={central => set({ notify: { ...d.notify, central } })} />
              <SwitchRow label="Gerar corte automático" checked={d.notify.clip} help="Ao confirmar, salva 30 s antes e 30 s depois da passagem."
                onChange={clip => set({ notify: { ...d.notify, clip } })} />
            </div>
            {d.kind === 'person' && <p className="wl-hint"><Icon name="info" size={14} />Alerta de rosto chega como "possível correspondência". Nada sai para fora (central, WhatsApp) antes de alguém confirmar.</p>}
          </Section>

          <Section n={5} title="Compartilhar" help="Quem vê este alerta na lista.">
            <div className="wl-share" role="radiogroup" aria-label="Compartilhar" id="wl-share" tabIndex={-1}>
              {(['me', 'groups', 'company', 'partners'] as WatchShare[]).map(s => {
                const blocked = s === 'partners' && (!admin || (d.kind === 'person' && d.category !== 'missing'));
                return (
                  <label key={s} className={cx('wl-share-opt', d.share === s && 'active', blocked && 'disabled')}>
                    <input type="radio" name="wl-share" checked={d.share === s} disabled={blocked} onChange={() => set({ share: s })} />
                    <span><strong>{watchShareLabels[s]}</strong><small>{blocked ? (!admin ? 'Só o administrador compartilha com parceiros.' : 'Pessoas só na categoria Desaparecido.') : shareHelp[s]}</small></span>
                  </label>
                );
              })}
            </div>
            <FieldError id="wl-share" error={error} />
          </Section>

          <div className="form-actions wl-form-actions">
            <Button to={back}>Cancelar</Button>
            <Button type="submit" variant="primary" icon="save" disabled={saving}>{saving ? 'Salvando…' : entry ? 'Salvar alterações' : 'Criar alerta'}</Button>
          </div>
        </div>

        <aside className="wl-form-aside" aria-label="Resumo">
          <div className="card wl-summary">
            <span className="wl-summary-title">Resumo</span>
            <div className="wl-summary-target">
              {d.kind === 'plate' && (fmt ? <PlateTag text={plateNorm} /> : <span className="wl-muted">Placa ainda não informada</span>)}
              {d.kind === 'features' && (d.fragment ? <PlateTag text={d.fragment} fragment /> : <span className="wl-muted">Sem pedaço da placa</span>)}
              {d.kind === 'behavior' && <strong>Qualquer veículo · {d.passes || '?'} passagens em {d.minutes || '?'} min</strong>}
              {d.kind === 'person' && <strong>{d.reference || 'Referência'} · {d.photos.length} {d.photos.length === 1 ? 'foto' : 'fotos'}</strong>}
              {d.kind === 'features' && [...d.models, ...d.colors, ...d.types].length > 0 && <small>{[...d.models, ...d.colors, ...d.types].join(' · ')}</small>}
            </div>
            <dl>
              <div><dt>Categoria</dt><dd>{d.category ? (d.category === 'other' && d.categoryNote ? d.categoryNote : watchCategories[d.category].label) : '—'}</dd></div>
              <div><dt>Prioridade</dt><dd><Badge tone={d.priority === 'critical' ? 'danger' : d.priority === 'warning' ? 'warning' : 'info'}>{priorityLabels[d.priority]}</Badge></dd></div>
              <div><dt>Onde</dt><dd>{!d.where.unitIds.length && !d.where.cameraIds.length ? 'Todas as câmeras' : `${d.where.unitIds.length + d.where.cameraIds.length} escolhidas`}{d.where.windows.length ? ` · ${d.where.windows.length} ${d.where.windows.length === 1 ? 'horário' : 'horários'}` : ' · o dia todo'}</dd></div>
              <div><dt>Validade</dt><dd>{validIso ? `até ${brDayText(validIso)}` : '—'}</dd></div>
              <div><dt>Avisa</dt><dd>{d.notify.groupIds.length + d.notify.userIds.length || 'Quem cuida das câmeras'}{d.notify.groupIds.length + d.notify.userIds.length ? ' grupos/pessoas' : ''}{d.notify.central && company?.monitoring ? ' + Central' : ''}</dd></div>
              <div><dt>Quem vê</dt><dd>{watchShareLabels[d.share]}</dd></div>
            </dl>
          </div>
        </aside>
      </form>
    </div>
  );
}
