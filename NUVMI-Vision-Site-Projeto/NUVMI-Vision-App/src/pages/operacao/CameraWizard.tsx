// Cadastro de câmera em 8 etapas livres (/cameras/nova e /cameras/:id/editar).
// Um rascunho só para todas as etapas: dá para pular e voltar sem perder nada.
// Senhas, códigos e valores de cabeçalho ficam num estado à parte e só vão para saveSecrets ao salvar:
// nunca entram no registro da câmera, na URL, nos avisos ou no console.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useCameraActions, useCollection, useCollectionActions, useItem, useSession } from '../../api/hooks';
import type { Camera, CameraConnection, CameraSecrets, CameraStatus } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import {
  algorithmKeys, allProblems, blankAlgorithm, blankCamera, planImpact, STEPS, stepProblems, syncLegacy, type CameraDraft, type StepKey, type StepProblem
} from '../../lib/cameraSetup';
import { regionOfPoint } from '../../lib/organization';
import type { UserLike } from '../../lib/visibility';
import { Missing as NoPermission } from '../administracao/shared';
import { companiesInScope } from '../administracao/groups/rules';
import { emptySecrets, type LocalSecrets, type WizardModel } from './camera-wizard/model';
import { MobileStepper, PlanCard, StepList, TestCard } from './camera-wizard/side';
import {
  AccessStep, ConnectionStep, IdentificationStep, IntegrationsStep, IntelligenceStep, LocationStep, RecordingStep, ReviewStep
} from './camera-wizard/steps';
import { Back, cameraPath, isDemo, Missing, NoAccess } from './shared';

const NO_GROUPS: string[] = [];

/** Completa câmeras antigas com os campos novos (algoritmos, endereço, agenda…). */
function toDraft(camera: Camera): CameraDraft {
  const base = blankCamera(camera.companyId ?? null, camera.createdAt);
  return {
    ...base, ...camera,
    lan: { ...base.lan, ...camera.lan },
    address: { ...base.address, ...camera.address },
    recordingConfig: { ...base.recordingConfig, ...camera.recordingConfig },
    algorithms: algorithmKeys.map(k => camera.algorithms?.find(a => a.key === k) ?? blankAlgorithm(k)),
    actions: camera.actions ?? [],
    publicSystems: camera.publicSystems ?? {}
  };
}

export function CameraFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const me = useMyPermissions();
  const session = useSession();
  const { data: existing, isLoading } = useItem('cameras', id);
  const visible = useVisibleCameras({ includeDrafts: true });
  const companies = useCollection('companies');
  const groups = useCollection('groups');
  if (session.isLoading || isLoading || visible.isLoading || companies.isLoading || groups.isLoading) return <Loading />;
  if (!me.can('cameras.manage')) {
    return <NoPermission title="Sem permissão para cadastrar câmeras" description="Seu perfil de acesso não permite cadastrar ou editar câmeras. Peça a permissão “Cadastrar e editar câmeras” ao administrador da empresa."
      base={editing && id ? cameraPath(id) : '/cameras'} label={editing ? 'Detalhes da câmera' : 'Todas as câmeras'} />;
  }
  if (editing && visible.isHidden(id)) return <div className="section-stack"><NoAccess to="/cameras" /></div>;
  if (editing && !existing) return <div className="section-stack"><Missing kind="Câmera" to="/cameras" /></div>;
  const u = session.data?.user;
  const user: UserLike = { id: u?.id ?? '', tier: u?.tier ?? 'plataforma', role: u?.role ?? 'viewer', companyId: u?.companyId ?? null, resellerId: u?.resellerId ?? null, unitId: u?.unitId ?? null };
  // Usuário de empresa não escolhe a empresa: vem preenchida e travada.
  const lockedCompanyId = user.companyId && user.tier !== 'plataforma' && user.tier !== 'revenda' ? user.companyId : null;
  const initial = existing ? toDraft(existing) : blankCamera(lockedCompanyId);
  const initialGroups = existing ? groups.data.filter(g => g.cameraIds.includes(existing.id)).map(g => g.id) : NO_GROUPS;
  return <Wizard key={id ?? 'nova'} initial={initial} initialGroups={initialGroups} user={user} lockedCompanyId={lockedCompanyId} />;
}

function Wizard({ initial, initialGroups, user, lockedCompanyId }: { initial: CameraDraft; initialGroups: string[]; user: UserLike; lockedCompanyId: string | null }) {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const me = useMyPermissions();
  const isMobile = useIsMobile();
  const demo = isDemo();
  const cameraActions = useCollectionActions('cameras');
  const groupActions = useCollectionActions('groups');
  const { saveSecrets } = useCameraActions();
  const companiesQ = useCollection('companies');
  const plans = useCollection('plans');
  const groupsQ = useCollection('groups');
  const resellers = useCollection('resellers');
  const cameras = useCollection('cameras');
  const pointsQ = useCollection('points');
  const regionsQ = useCollection('regions');

  const existingId = initial.id ?? null;
  const [draft, setDraft] = useState<CameraDraft>(initial);
  const [secrets, setSecretsState] = useState<LocalSecrets>(emptySecrets);
  const [selectedGroups, setSelectedGroups] = useState<string[]>(initialGroups);
  const [dirty, setDirty] = useState(false);
  const [touched, setTouched] = useState<Set<StepKey>>(() => new Set());
  const [saving, setSaving] = useState<null | 'draft' | 'activate'>(null);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const step: StepKey = STEPS.find(s => s.key === params.get('etapa'))?.key ?? 'identificacao';
  const stepIndex = STEPS.findIndex(s => s.key === step);
  const cardRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const storedActions = useMemo(() => Object.fromEntries(initial.actions.map(a => [a.id, a.headerNames])), [initial.actions]);
  const companies = useMemo(() => {
    const scoped = companiesInScope(user, companiesQ.data).filter(c => !lockedCompanyId || c.id === lockedCompanyId);
    // Câmera de empresa fora do escopo (caso raro): mantém a empresa atual na lista.
    const current = companiesQ.data.find(c => c.id === initial.companyId);
    return current && !scoped.includes(current) ? [...scoped, current] : scoped;
  }, [user, companiesQ.data, lockedCompanyId, initial.companyId]);
  const company = companiesQ.data.find(c => c.id === draft.companyId) ?? null;
  const plan = plans.data.find(p => p.id === company?.planId) ?? null;
  const agreements = resellers.data.find(r => r.id === company?.resellerId)?.publicAgreements ?? NO_GROUPS;
  const companyGroups = useMemo(() => groupsQ.data.filter(g => g.companyId === draft.companyId), [groupsQ.data, draft.companyId]);
  const companyCameras = useMemo(() => cameras.data.filter(c => c.companyId === draft.companyId), [cameras.data, draft.companyId]);

  const ctx = useMemo(() => ({
    secrets: { password: !!secrets.password, verificationCode: !!secrets.verificationCode },
    plan, companyHasUnits: !!company?.units.length
  }), [secrets.password, secrets.verificationCode, plan, company]);
  const problems = useMemo(() => Object.fromEntries(STEPS.map(s => [s.key, stepProblems(s.key, draft, ctx)])) as Record<StepKey, StepProblem[]>, [draft, ctx]);
  const impact = useMemo(() => planImpact(draft, plan, companyCameras, { activating: true }), [draft, plan, companyCameras]);
  const isDraft = draft.status === 'draft';
  const typedSecret = !!(secrets.password || secrets.verificationCode || Object.values(secrets.headerValues).some(v => v.some(Boolean)));

  // Avisa antes de sair da página (fechar, recarregar) com alterações não salvas.
  useEffect(() => {
    if (!dirty && !typedSecret) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, typedSecret]);

  // Troca de etapa: volta ao topo do formulário (ou vai até o campo pedido na Revisão).
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (focusTarget) {
      const el = document.getElementById(`cw-${focusTarget}`);
      setFocusTarget(null);
      if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }); return; }
    }
    cardRef.current?.scrollIntoView({ block: 'start' });
  }, [step, focusTarget]);

  const update = (patch: Partial<CameraDraft>) => {
    if ('companyId' in patch && patch.companyId !== draft.companyId) setSelectedGroups([]);
    setDraft(d => ({ ...d, ...patch }));
    setDirty(true);
  };
  const setConnection = (connection: CameraConnection) => { setDraft(d => ({ ...d, connection })); setDirty(true); };
  const updateConnection = (patch: Partial<Record<string, unknown>>) => { setDraft(d => ({ ...d, connection: { ...d.connection, ...patch } as CameraConnection })); setDirty(true); };
  const setSecrets = (fn: (s: LocalSecrets) => LocalSecrets) => setSecretsState(fn);

  const go = (next: StepKey, field?: string) => {
    setTouched(t => { const n = new Set(t).add(step); if (field) n.add(next); return n; });
    if (field) setFocusTarget(field);
    if (next !== step) setParams(p => { const n = new URLSearchParams(p); n.set('etapa', next); return n; }, { replace: true });
  };

  const model: WizardModel = {
    draft, update, updateConnection, setConnection, secrets, setSecrets,
    error: field => (touched.has(step) || step === 'revisao' ? problems[step].find(p => p.field === field)?.message : undefined),
    problems, goTo: go, companies, company, lockedCompany: !!lockedCompanyId, plan, impact,
    groups: companyGroups, selectedGroups,
    toggleGroup: gid => { setSelectedGroups(s => (s.includes(gid) ? s.filter(x => x !== gid) : [...s, gid])); setDirty(true); },
    agreements, canPublic: me.can('cameras.public'), existingId, storedActions,
    points: pointsQ.data, regions: regionsQ.data, companyCameras
  };

  /** Só o que foi digitado agora, e só do caminho escolhido. */
  const secretPayload = (d: CameraDraft): CameraSecrets => {
    const out: CameraSecrets = {};
    const c = d.connection;
    if ((c.type === 'rtsp' || c.type === 'onvif') && secrets.password) out.password = secrets.password;
    if (c.type === 'p2p' && secrets.verificationCode) out.verificationCode = secrets.verificationCode;
    const headers: Record<string, Record<string, string>> = {};
    for (const a of d.actions) {
      const values = secrets.headerValues[a.id] ?? [];
      a.headerNames.forEach((name, i) => { if (name.trim() && values[i]) (headers[a.id] ??= {})[name.trim()] = values[i]; });
    }
    if (Object.keys(headers).length) out.actionHeaders = headers;
    return out;
  };

  const persist = async (status: CameraStatus) => {
    const payload = secretPayload(draft);
    const unitName = company?.units.find(u => u.id === draft.unitId)?.name ?? company?.name ?? draft.unit;
    // Ponto (Passo 9): sem ajuste fino, endereço e posição são os do ponto. Os textos antigos "ponto" e "região"
    // ficam iguais aos nomes do ponto e da região, para as telas que ainda os leem.
    const point = draft.pointId ? pointsQ.data.find(p => p.id === draft.pointId) ?? null : null;
    const region = point ? regionOfPoint(point, regionsQ.data) : null;
    const fineTune = !!point && !!draft.fineTune;
    const fromPoint = point && !fineTune ? {
      address: { ...draft.address, cep: point.address.cep, street: point.address.street, number: point.address.number, district: point.address.district, city: point.address.city },
      ...(point.lat != null && point.lng != null ? { lat: point.lat, lng: point.lng } : {})
    } : {};
    const clean = syncLegacy({
      ...draft, ...fromPoint, pointId: point?.id ?? null, fineTune, sense: draft.sense ?? null, point: point?.name ?? '', region: region?.name ?? '',
      status, unit: unitName, name: draft.name.trim(), location: draft.location.trim(),
      actions: draft.actions.map(a => ({ ...a, name: a.name.trim(), url: a.url.trim(), headerNames: a.headerNames.map(n => n.trim()).filter(Boolean) }))
    });
    const { id: _id, ...record } = clean;
    const saved = existingId ? await cameraActions.update(existingId, record) : await cameraActions.create(record);
    if (Object.keys(payload).length) await saveSecrets(saved.id, payload);
    for (const g of groupsQ.data) {
      const has = g.cameraIds.includes(saved.id);
      const want = selectedGroups.includes(g.id) && g.companyId === clean.companyId;
      if (has !== want) await groupActions.update(g.id, { cameraIds: want ? [...g.cameraIds, saved.id] : g.cameraIds.filter(x => x !== saved.id) });
    }
    // O registro só sabe SE há senha/código guardado.
    const c = clean.connection;
    const connection: CameraConnection = (c.type === 'rtsp' || c.type === 'onvif') && payload.password ? { ...c, passwordSet: true }
      : c.type === 'p2p' && payload.verificationCode ? { ...c, verificationSet: true } : c;
    setDraft({ ...clean, id: saved.id, connection, videoServer: saved.videoServer });
    setSecretsState(emptySecrets());
    setDirty(false);
    return saved;
  };

  const failed = (error: unknown) => toast(error instanceof Error ? error.message : 'Não foi possível salvar. Tente novamente.', 'danger');

  /** Salvar rascunho (câmera nova ou em rascunho) ou salvar alterações (câmera já ativa). */
  const saveDraft = async () => {
    if (!draft.name.trim()) { toast('Dê um nome à câmera para salvar.', 'warning'); go('identificacao', 'name'); return; }
    if (!isDraft) {
      const all = allProblems(draft, ctx);
      if (all.length) { toast(`Resolva ${all.length > 1 ? `as ${all.length} pendências` : 'a pendência'} para salvar a câmera ativa.`, 'warning'); setTouched(new Set(STEPS.map(s => s.key))); go('revisao'); return; }
    }
    setSaving('draft');
    try {
      const saved = await persist(isDraft ? 'draft' : draft.status);
      toast(isDraft ? (demo ? 'Rascunho salvo na demonstração.' : 'Rascunho salvo.') : (demo ? 'Câmera salva na demonstração.' : 'Câmera salva.'), 'success');
      if (!existingId) navigate(`${cameraPath(saved.id)}/editar?etapa=${step}`, { replace: true });
    } catch (error) { failed(error); } finally { setSaving(null); }
  };

  const activate = async () => {
    setTouched(new Set(STEPS.map(s => s.key)));
    const all = allProblems(draft, ctx);
    if (all.length) {
      toast(`Falta${all.length > 1 ? 'm' : ''} ${all.length} ${all.length > 1 ? 'itens' : 'item'} para ativar. Veja a Revisão.`, 'warning');
      go('revisao');
      return;
    }
    setSaving('activate');
    try {
      const saved = await persist(isDraft ? 'online' : draft.status);
      toast(isDraft ? (demo ? 'Câmera ativada na demonstração.' : 'Câmera ativada.') : (demo ? 'Câmera salva na demonstração.' : 'Câmera salva.'), 'success');
      navigate(cameraPath(saved.id));
    } catch (error) { failed(error); } finally { setSaving(null); }
  };

  const blockers = allProblems(draft, ctx).length;
  const next = STEPS[stepIndex + 1];
  const prev = STEPS[stepIndex - 1];
  const returnPath = existingId ? cameraPath(existingId) : '/cameras';
  const activateLabel = isDraft ? 'Ativar câmera' : 'Salvar alterações';
  const activation: ReactNode = (
    <Button variant="primary" icon={isDraft ? 'power' : 'save'} onClick={activate} disabled={!!saving || blockers > 0}
      aria-describedby={blockers ? 'cw-blockers' : undefined}>{saving === 'activate' ? 'Salvando…' : activateLabel}</Button>
  );

  const body: Record<StepKey, ReactNode> = {
    identificacao: <IdentificationStep m={model} />,
    conexao: <ConnectionStep m={model} />,
    gravacao: <RecordingStep m={model} />,
    inteligencia: <IntelligenceStep m={model} />,
    localizacao: <LocationStep m={model} />,
    acesso: <AccessStep m={model} />,
    integracoes: <IntegrationsStep m={model} />,
    revisao: <ReviewStep m={model} activation={activation} />
  };
  const title = existingId ? (isDraft ? 'Continuar cadastro da câmera' : 'Editar câmera') : 'Nova câmera';

  return (
    <div className="section-stack cw-page">
      <Back to={returnPath} label={existingId ? 'Detalhes da câmera' : 'Todas as câmeras'} />
      <PageHeader title={title} eyebrow={isDraft ? <Badge tone="warning">Rascunho</Badge> : undefined}
        description={existingId && draft.name ? draft.name : 'Preencha as etapas na ordem que preferir. Dá para salvar como rascunho a qualquer momento.'} />
      {isMobile && <MobileStepper current={step} problems={problems} onSelect={s => go(s)} />}
      <form className="cw-layout" onSubmit={e => e.preventDefault()} noValidate autoComplete="off">
        {!isMobile && <aside className="cw-aside"><StepList current={step} problems={problems} onSelect={s => go(s)} /></aside>}
        <div className="cw-main">
          <section className="card cw-step-card" ref={cardRef} aria-labelledby="cw-step-title">
            <div className="card-header">
              <div><h2 className="card-title" id="cw-step-title">{stepIndex + 1}. {STEPS[stepIndex].label}</h2><p className="card-subtitle">{STEPS[stepIndex].hint}</p></div>
              {step !== 'revisao' && (problems[step].length
                ? <Badge tone="warning">{problems[step].length} {problems[step].length > 1 ? 'pendências' : 'pendência'}</Badge>
                : <Badge tone="success">Completa</Badge>)}
            </div>
            <div className="card-body cw-step-body">{body[step]}</div>
          </section>
          {blockers > 0 && step === 'revisao' && <p id="cw-blockers" className="sr-only">A ativação fica bloqueada enquanto houver pendências.</p>}
          <div className="cw-nav">
            {prev ? <Button icon="chevronLeft" onClick={() => go(prev.key)}>Voltar</Button> : <Button to={returnPath} icon="chevronLeft">Voltar</Button>}
            <Button icon="save" onClick={saveDraft} disabled={!!saving}>{saving === 'draft' ? 'Salvando…' : isDraft ? 'Salvar rascunho' : 'Salvar alterações'}</Button>
            {next && <Button variant="primary" onClick={() => go(next.key)} className="cw-next">Próximo: {next.label}</Button>}
          </div>
        </div>
        <aside className="cw-side" aria-label="Teste e plano">
          <TestCard draft={draft} secrets={() => secretPayload(draft)} />
          <PlanCard impact={impact} planName={plan?.name ?? null} isDraft={isDraft} />
        </aside>
      </form>
    </div>
  );
}
