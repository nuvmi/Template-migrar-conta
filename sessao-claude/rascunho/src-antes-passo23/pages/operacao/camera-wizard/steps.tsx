// As 8 etapas do cadastro de câmera. Cada etapa só lê e altera o rascunho comum (WizardModel).
import { useState, type ReactNode } from 'react';
import type { CameraAction, CameraAlgorithm, CameraAlgorithmKey, CameraConnection, ConnectionType } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Icon, SelectField, TextAreaField, TextField } from '../../../components/ui';
import { cx } from '../../../lib/core';
import {
  algorithmCatalog, algorithmKeys, blankConnection, cameraModes, connectionSummary, connectionTypeKeys, connectionTypes, HTTP_METHODS, isHttpUrl,
  manufacturers, p2pVendors, publicSystemCatalog, recordingModes, sourceLabels, STEPS, timezones, WEEKDAYS, type StepKey
} from '../../../lib/cameraSetup';
import { formatBRL } from '../../plataforma/commercial';
import { visibilityLabels } from '../../administracao/groups/rules';
import { isDemo } from '../shared';
import { ChoiceCards, FieldError, NumberField, ScheduleEditor, SecretField, Switch } from './fields';
import { fieldProps, type WizardModel } from './model';

const qualityOptions = [
  { value: 'main', label: 'Principal (melhor imagem)' },
  { value: 'sub', label: 'Secundário (mais leve)' }
];

/** Campo de texto ligado a um campo do rascunho, com a mensagem de problema no lugar da ajuda. */
function Text({ m, field, label, value, onChange, help, ...rest }: {
  m: WizardModel; field: string; label: string; value: string; onChange: (value: string) => void; help?: ReactNode;
  full?: boolean; placeholder?: string; maxLength?: number; required?: boolean; inputMode?: 'text' | 'numeric' | 'url'; type?: string; disabled?: boolean;
}) {
  const p = fieldProps(m, field);
  return <TextField {...rest} id={p.id} aria-invalid={p['aria-invalid']} label={label} value={value} onChange={e => onChange(e.target.value)} autoComplete="off"
    help={p.message ? <FieldError>{p.message}</FieldError> : help} />;
}

function Num({ m, field, label, value, onValue, help, blank = null, decimal, full, placeholder, required }: {
  m: WizardModel; field: string; label: string; value: number | null; onValue: (value: number) => void; help?: ReactNode;
  blank?: number | null; decimal?: boolean; full?: boolean; placeholder?: string; required?: boolean;
}) {
  const p = fieldProps(m, field);
  return <NumberField id={p.id} aria-invalid={p['aria-invalid']} label={label} value={value} onValue={onValue} blank={blank} decimal={decimal} full={full}
    placeholder={placeholder} required={required} help={p.message ? <FieldError>{p.message}</FieldError> : help} />;
}

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="cw-section">
      <div className="cw-section-head"><h3>{title}</h3>{description && <p className="muted small">{description}</p>}</div>
      {children}
    </section>
  );
}

/* ---------- 1. Identificação ---------- */

export function IdentificationStep({ m }: { m: WizardModel }) {
  const { draft: d, update } = m;
  const company = m.company;
  const companyField = fieldProps(m, 'companyId');
  const unitField = fieldProps(m, 'unitId');
  return <>
    <div className="form-grid">
      <Text m={m} field="name" label="Nome da câmera" value={d.name} onChange={name => update({ name })} required maxLength={80} placeholder="Ex. Portaria norte" full />
      <SelectField label="Empresa" id={companyField.id} aria-invalid={companyField['aria-invalid']} required value={d.companyId ?? ''} disabled={m.lockedCompany}
        onChange={e => update({ companyId: e.target.value || null, unitId: null, publicSystems: {} })}
        options={[{ value: '', label: 'Escolha a empresa' }, ...m.companies.map(c => ({ value: c.id, label: c.name }))]}
        help={companyField.message ? <FieldError>{companyField.message}</FieldError> : m.lockedCompany ? 'Definida pelo seu usuário.' : undefined} />
      {company && company.units.length > 0
        ? <SelectField label="Unidade" id={unitField.id} aria-invalid={unitField['aria-invalid']} required value={d.unitId ?? ''}
            onChange={e => update({ unitId: e.target.value || null })}
            options={[{ value: '', label: 'Escolha a unidade' }, ...company.units.map(u => ({ value: u.id, label: u.name }))]}
            help={unitField.message ? <FieldError>{unitField.message}</FieldError> : undefined} />
        : <div className="field"><span className="field-label">Unidade</span><p className="cw-static muted small">{company ? 'Esta empresa não tem unidades cadastradas.' : 'Escolha a empresa primeiro.'}</p></div>}
      <Text m={m} field="location" label="Local ou ponto de instalação" value={d.location} onChange={location => update({ location })} required maxLength={100} placeholder="Ex. Entrada principal, garagem" full />
    </div>
    <ChoiceCards name="cw-mode" legend="Tipo de câmera" value={d.mode} columns={3} onChange={mode => update({ mode })}
      options={(Object.keys(cameraModes) as Array<keyof typeof cameraModes>).map(k => ({ value: k, ...cameraModes[k], icon: k === 'video' ? 'video' : k === 'captures' ? 'plate' : 'layers' }))} />
    <div className="form-grid">
      <Text m={m} field="reference" label="Referência interna" value={d.reference} onChange={reference => update({ reference })} maxLength={40} placeholder="Ex. REF-104" />
      <Text m={m} field="serialNumber" label="Número de série" value={d.serial} onChange={serial => update({ serial })} maxLength={40} placeholder="Ex. SN-EXEMPLO-0104" />
      <TextAreaField label="Observações" id="cw-notes" full rows={3} maxLength={500} value={d.notes} onChange={e => update({ notes: e.target.value })}
        placeholder="Ex. Fica atrás do portão; acesso pela guarita." />
    </div>
  </>;
}

/* ---------- 2. Conexão ---------- */

/** Troca o caminho mantendo o que dá para aproveitar (endereço e usuário entre RTSP e ONVIF). */
function switchConnection(current: CameraConnection, type: ConnectionType): CameraConnection {
  if (current.type === type) return current;
  const next = blankConnection(type);
  if ((current.type === 'rtsp' || current.type === 'onvif') && (next.type === 'rtsp' || next.type === 'onvif')) {
    return { ...next, host: current.host, username: current.username, passwordSet: current.passwordSet };
  }
  return next;
}

export function ConnectionStep({ m }: { m: WizardModel }) {
  const { draft: d, update, updateConnection } = m;
  const c = d.connection;
  const advancedFields = ['lanHost', 'lanPort', 'customUrl'];
  const advancedError = advancedFields.some(f => m.error(f));
  const [advanced, setAdvanced] = useState(() => !!(d.lan.host || d.lan.port || d.lan.customUrl));
  const pwd = fieldProps(m, 'password');
  const code = fieldProps(m, 'verificationCode');
  const typeField = fieldProps(m, 'mode');
  return <>
    <ChoiceCards id={typeField.id} name="cw-connection" legend="Como o vídeo chega à NUVMI" value={c.type} onChange={type => m.setConnection(switchConnection(c, type))}
      options={connectionTypeKeys.map(k => ({ value: k, ...connectionTypes[k] }))} />
    {typeField.message && <FieldError>{typeField.message}</FieldError>}

    {(c.type === 'rtsp' || c.type === 'onvif') && (
      <Section title={c.type === 'rtsp' ? 'Endereço direto (RTSP)' : 'ONVIF'}
        description={c.type === 'onvif' ? 'O sistema descobre os canais e o PTZ automaticamente depois de conectar.' : 'Libere a porta no roteador do local para a nuvem buscar o vídeo.'}>
        <div className="form-grid">
          <Text m={m} field="host" label="Endereço (IP ou domínio)" value={c.host} onChange={host => updateConnection({ host })} required placeholder="Ex. 203.0.113.10 ou portaria.exemplo.test" />
          <Num m={m} field="port" label="Porta" value={c.port} onValue={port => updateConnection({ port })} blank={NaN} required placeholder={c.type === 'rtsp' ? '554' : '80'} />
          {c.type === 'rtsp' && <Num m={m} field="channel" label="Canal" value={c.channel} onValue={channel => updateConnection({ channel })} blank={NaN} required placeholder="1" />}
          <Text m={m} field="username" label="Usuário da câmera" value={c.username} onChange={username => updateConnection({ username })} required maxLength={60} placeholder="Ex. nuvmi" />
          <SecretField id={pwd.id} label="Senha da câmera" required={!c.passwordSet} stored={c.passwordSet} value={m.secrets.password}
            onChange={password => m.setSecrets(s => ({ ...s, password }))}
            help={pwd.message ? <FieldError>{pwd.message}</FieldError> : 'Fica guardada à parte, protegida. Não aparece no cadastro da câmera.'} />
          {c.type === 'rtsp' && <>
            <Text m={m} field="mainPath" label="Caminho do fluxo principal" value={c.mainPath} onChange={mainPath => updateConnection({ mainPath })} placeholder="Ex. cam/realmonitor?channel=1&subtype=0" />
            <Text m={m} field="subPath" label="Caminho do fluxo secundário" value={c.subPath} onChange={subPath => updateConnection({ subPath })} placeholder="Ex. cam/realmonitor?channel=1&subtype=1" />
          </>}
        </div>
      </Section>
    )}

    {c.type === 'p2p' && (
      <Section title="Nuvem do fabricante (P2P)" description="Não precisa abrir porta no roteador. Os dados ficam na etiqueta da câmera e na conta do fabricante.">
        <div className="form-grid">
          <SelectField label="Fabricante da nuvem" id="cw-vendor" value={c.vendor} onChange={e => updateConnection({ vendor: e.target.value })} options={[...p2pVendors]} />
          <Text m={m} field="accountKeyId" label="Chave da conta do fabricante" value={c.accountKeyId} onChange={accountKeyId => updateConnection({ accountKeyId })} required maxLength={80} placeholder="Ex. conta-exemplo-01" />
          <Text m={m} field="serial" label="Número de série da câmera" value={c.serial} onChange={serial => updateConnection({ serial })} required maxLength={40} placeholder="Ex. DS2CD0000EXEMPLO" />
          <SecretField id={code.id} label="Código de verificação" required={!c.verificationSet} stored={c.verificationSet} storedLabel="guardado" value={m.secrets.verificationCode}
            onChange={verificationCode => m.setSecrets(s => ({ ...s, verificationCode }))}
            help={code.message ? <FieldError>{code.message}</FieldError> : 'Fica guardado à parte, protegido.'} />
        </div>
      </Section>
    )}

    {c.type === 'push' && (
      <Section title="A câmera envia" description="Escolha como a câmera manda o vídeo ou as capturas.">
        <ChoiceCards name="cw-push" legend="Protocolo" value={c.protocol} onChange={protocol => updateConnection({ protocol })}
          options={[
            { value: 'rtmp', label: 'RTMP', description: 'Vídeo contínuo enviado pela câmera.', icon: 'send' },
            { value: 'ftp', label: 'FTP', description: 'Só capturas de placa (fotos).', icon: 'folder' }
          ]} />
        <p className="callout callout-info"><Icon name="info" size={18} /><span>Depois de salvar, a NUVMI gera o endereço e a chave de envio. Você configura esses dados na câmera; eles aparecem nos detalhes da câmera.</span></p>
      </Section>
    )}

    <Section title="Equipamento">
      <div className="form-grid">
        <SelectField label="Fabricante" id="cw-manufacturer" value={d.manufacturer} onChange={e => update({ manufacturer: e.target.value })}
          options={[...manufacturers, ...(manufacturers.includes(d.manufacturer as never) ? [] : [d.manufacturer])]} />
        <Text m={m} field="model" label="Modelo" value={d.model} onChange={model => update({ model })} maxLength={60} placeholder="Ex. VIP 3230 B" />
        <SelectField label="Fuso horário" id="cw-timezone" value={d.timezone} onChange={e => update({ timezone: e.target.value })} options={timezones} />
        <SelectField label="Qualidade do ao vivo" id="cw-liveQuality" value={d.liveQuality} onChange={e => update({ liveQuality: e.target.value as 'main' | 'sub' })} options={qualityOptions}
          help="O secundário carrega mais rápido em celulares e mosaicos." />
      </div>
      <div className="cw-switch-grid">
        <Switch label="Áudio" description="A câmera tem microfone." checked={d.audio} onChange={audio => update({ audio })} />
        <Switch label="PTZ" description="Movimento e zoom pelo sistema." checked={d.ptz} onChange={ptz => update({ ptz })} />
        <Switch label="Alarme" description="Entradas e saídas de alarme." checked={d.alarm} onChange={alarm => update({ alarm })} />
      </div>
    </Section>

    <details className="cw-advanced" open={advanced || advancedError} onToggle={e => setAdvanced((e.currentTarget as HTMLDetailsElement).open)}>
      <summary><Icon name="sliders" size={16} />Avançado</summary>
      <div className="form-grid">
        <Text m={m} field="lanHost" label="Endereço na rede local" value={d.lan.host} onChange={host => update({ lan: { ...d.lan, host } })} placeholder="Ex. 192.0.2.40" />
        <Num m={m} field="lanPort" label="Porta local" value={d.lan.port} onValue={port => update({ lan: { ...d.lan, port } })} placeholder="Ex. 554" />
        <Text m={m} field="customUrl" label="Link personalizado" value={d.lan.customUrl} onChange={customUrl => update({ lan: { ...d.lan, customUrl } })} full
          placeholder="Ex. rtsp://portaria.exemplo.test:554/stream1" help="Sem usuário e senha no link: use os campos próprios." />
      </div>
    </details>
  </>;
}

/* ---------- 3. Gravação ---------- */

export function RecordingStep({ m }: { m: WizardModel }) {
  const { draft: d, update, impact } = m;
  const r = d.recordingConfig;
  const setRec = (patch: Partial<typeof r>) => update({ recordingConfig: { ...r, ...patch } });
  const scheduleError = m.error('schedule');
  return <>
    <ChoiceCards name="cw-recording" legend="Gravação" value={r.mode} columns={3} onChange={mode => setRec({ mode })}
      options={(Object.keys(recordingModes) as Array<keyof typeof recordingModes>).map(k => ({ value: k, ...recordingModes[k], icon: k === 'continuous' ? 'film' : k === 'event' ? 'target' : 'power' }))} />
    {r.mode === 'off'
      ? <p className="callout callout-info"><Icon name="info" size={18} /><span>Sem gravação: a câmera fica só no ao vivo.</span></p>
      : <>
        <div className="form-grid">
          <Num m={m} field="retention" label="Dias guardados" value={d.retention} onValue={retention => update({ retention })} blank={NaN} required
            help={m.plan ? `O plano ${m.plan.name} inclui ${m.plan.retentionDays} dias.` : 'De 1 a 366 dias.'} />
          <SelectField label="Qualidade gravada" id="cw-recQuality" value={r.quality} onChange={e => setRec({ quality: e.target.value as 'main' | 'sub' })} options={qualityOptions} />
        </div>
        {impact.overRetention && (
          <p className="callout callout-warning"><Icon name="alert" size={18} />
            <span><strong>Acima do plano.</strong> {impact.retentionDays} dias, o plano inclui {impact.planRetention}. Custo adicional estimado: {formatBRL(impact.extraRetention)} por mês (ou aprovação do parceiro).</span></p>
        )}
        <Section title="Agenda" description="Horários em que a câmera grava. Fora das faixas, fica só no ao vivo.">
          <ScheduleEditor id="cw-schedule" value={r.schedule} onChange={schedule => setRec({ schedule })} label="Agenda de gravação" />
          {scheduleError && <FieldError>{scheduleError}</FieldError>}
        </Section>
      </>}
  </>;
}

/* ---------- 4. Inteligência ---------- */

export function IntelligenceStep({ m }: { m: WizardModel }) {
  const { draft: d, update } = m;
  const setAlg = (key: CameraAlgorithmKey, patch: Partial<CameraAlgorithm>) =>
    update({ algorithms: d.algorithms.map(a => (a.key === key ? { ...a, ...patch } : a)) });
  const allowed = m.plan?.analytics ?? [];
  return <div className="cw-alg-list">
    {!m.plan && <p className="callout callout-info"><Icon name="info" size={18} /><span>Escolha a empresa para ver o que o plano libera.</span></p>}
    {m.error('alg-plates') && d.mode !== 'video' && <FieldError>{m.error('alg-plates')}</FieldError>}
    {algorithmKeys.map(key => {
      const a = d.algorithms.find(x => x.key === key)!;
      const info = algorithmCatalog[key];
      const outOfPlan = !!m.plan && !allowed.includes(info.analytic);
      const err = m.error(`alg-${key}`);
      return (
        <section key={key} className={cx('cw-alg', a.enabled && 'active', err && 'has-error')} id={`cw-alg-${key}`} tabIndex={-1} aria-label={info.label}>
          <div className="cw-alg-head">
            <span className="cw-alg-icon"><Icon name={info.icon} size={19} /></span>
            <div className="cw-alg-title"><strong>{info.label}</strong>
              {outOfPlan && <Badge tone="warning"><Icon name="alert" size={12} />Fora do plano</Badge>}</div>
            <label className="cw-toggle">
              <input type="checkbox" role="switch" checked={a.enabled} onChange={e => setAlg(key, { enabled: e.target.checked })} aria-label={`Ligar ${info.label.toLowerCase()}`} />
              <span className="cw-switch-track" aria-hidden="true" />
            </label>
          </div>
          {outOfPlan && a.enabled && <p className="muted small">O plano atual não libera este algoritmo: ele não funciona nem é cobrado até o plano mudar.</p>}
          {a.enabled && (
            <div className="form-grid cw-alg-body">
              <SelectField label="Origem" id={`cw-alg-${key}-source`} value={a.source} onChange={e => setAlg(key, { source: e.target.value as CameraAlgorithm['source'] })}
                options={info.sources.map(s => ({ value: s, label: sourceLabels[s] }))} />
              {key === 'plates' && <TextField label="Sentido ou faixa" id="cw-alg-plates-lane" value={a.lane ?? ''} maxLength={60} onChange={e => setAlg(key, { lane: e.target.value })} placeholder="Ex. Entrada, faixa 1" />}
              <NumberField id={`cw-alg-${key}-records`} label="Dias de registros" value={a.recordsDays} blank={NaN} onValue={recordsDays => setAlg(key, { recordsDays })} />
              <NumberField id={`cw-alg-${key}-images`} label="Dias de imagens" value={a.imagesDays} blank={NaN} onValue={imagesDays => setAlg(key, { imagesDays })} help="Até os dias de registros." />
              <NumberField id={`cw-alg-${key}-health`} label="Aviso de saúde (minutos sem captura)" value={a.health.noCaptureMinutes} blank={0}
                onValue={noCaptureMinutes => setAlg(key, { health: { ...a.health, noCaptureMinutes } })} help="0 ou vazio = não avisar." full />
              {a.health.noCaptureMinutes > 0 && (
                <div className="full-width">
                  <span className="field-label">Avisar só nestes horários</span>
                  <ScheduleEditor id={`cw-alg-${key}-schedule`} value={a.health.schedule} onChange={schedule => setAlg(key, { health: { ...a.health, schedule } })} label={`Agenda do aviso de ${info.label.toLowerCase()}`} />
                </div>
              )}
            </div>
          )}
          {err && <FieldError>{err}</FieldError>}
        </section>
      );
    })}
  </div>;
}

/* ---------- 5. Localização ---------- */

function PinPreview({ lat, lng, heading }: { lat: number; lng: number; heading: number | null }) {
  const has = !!(lat || lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return (
    <figure className="cw-pin">
      <svg viewBox="0 0 240 140" role="img" aria-label={has ? `Prévia da posição: latitude ${lat}, longitude ${lng}` : 'Sem coordenadas'}>
        <defs><pattern id="cw-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="currentColor" strokeOpacity=".12" /></pattern></defs>
        <rect width="240" height="140" fill="url(#cw-grid)" />
        <path d="M0 95 C60 80 90 110 140 92 S210 70 240 78" fill="none" stroke="currentColor" strokeOpacity=".22" strokeWidth="7" />
        <path d="M70 0 L95 140" fill="none" stroke="currentColor" strokeOpacity=".16" strokeWidth="5" />
        {has && <g transform="translate(120 70)">
          {heading !== null && Number.isFinite(heading) && <path d="M0 0 L-16 -46 A48 48 0 0 1 16 -46 Z" className="cw-pin-cone" transform={`rotate(${heading})`} />}
          <circle r="7" className="cw-pin-dot" />
        </g>}
      </svg>
      <figcaption className="muted small">{has ? `${lat.toFixed(5).replace('.', ',')} · ${lng.toFixed(5).replace('.', ',')}${heading !== null && Number.isFinite(heading) ? ` · direção ${heading}°` : ''}` : 'Preencha latitude e longitude para ver o pino.'}</figcaption>
    </figure>
  );
}

export function LocationStep({ m }: { m: WizardModel }) {
  const { draft: d, update } = m;
  const setAddr = (patch: Partial<typeof d.address>) => update({ address: { ...d.address, ...patch } });
  return <>
    <div className="cw-location">
      <div className="form-grid">
        <Text m={m} field="cep" label="CEP" value={d.address.cep} onChange={cep => setAddr({ cep })} maxLength={9} inputMode="numeric" placeholder="00000-000" />
        <Text m={m} field="city" label="Cidade" value={d.address.city} onChange={city => setAddr({ city })} maxLength={80} placeholder="Ex. Goiânia · GO" />
        <Text m={m} field="district" label="Bairro" value={d.address.district} onChange={district => setAddr({ district })} maxLength={80} placeholder="Ex. Setor Exemplo" />
        <Text m={m} field="street" label="Rua" value={d.address.street} onChange={street => setAddr({ street })} maxLength={120} placeholder="Ex. Rua Exemplo" />
        <Text m={m} field="number" label="Número" value={d.address.number} onChange={number => setAddr({ number })} maxLength={12} placeholder="Ex. 100" />
        <Num m={m} field="heading" label="Direção (graus)" value={d.address.heading} onValue={heading => setAddr({ heading })} placeholder="0 = norte, 90 = leste" />
        <Num m={m} field="lat" label="Latitude" value={d.lat} onValue={lat => update({ lat })} blank={0} decimal placeholder="-16,68000" />
        <Num m={m} field="lng" label="Longitude" value={d.lng} onValue={lng => update({ lng })} blank={0} decimal placeholder="-49,27000" />
      </div>
      <PinPreview lat={d.lat} lng={d.lng} heading={d.address.heading} />
    </div>
    <Section title="Agrupamento" description="Use a região e o ponto para juntar câmeras do mesmo local (ex.: um cruzamento com quatro câmeras).">
      <div className="form-grid">
        <Text m={m} field="region" label="Região ou município" value={d.region} onChange={region => update({ region })} maxLength={80} placeholder="Ex. Região Sul" />
        <Text m={m} field="point" label="Ponto de câmeras" value={d.point} onChange={point => update({ point })} maxLength={80} placeholder="Ex. Cruzamento A" />
      </div>
    </Section>
  </>;
}

/* ---------- 6. Acesso ---------- */

export function AccessStep({ m }: { m: WizardModel }) {
  const { draft: d, update } = m;
  return <>
    <p className="callout callout-info"><Icon name="info" size={18} />
      <span>Câmera fora de grupos privados é vista por todos os usuários da empresa (conforme as permissões de cada um). Em um grupo privado, só os membros veem.</span></p>
    {!d.companyId
      ? <p className="muted small">Escolha a empresa na etapa Identificação para ver os grupos.</p>
      : m.groups.length === 0
        ? <p className="muted small">Esta empresa ainda não tem grupos. A câmera será vista por todos os usuários da empresa.</p>
        : <fieldset className="cw-groups">
          <legend className="field-label">Grupos que veem esta câmera</legend>
          {m.groups.map(g => {
            const v = visibilityLabels[g.visibility];
            return (
              <label key={g.id} className={cx('cw-group', m.selectedGroups.includes(g.id) && 'active')}>
                <input type="checkbox" checked={m.selectedGroups.includes(g.id)} onChange={() => m.toggleGroup(g.id)} />
                <span className="cw-group-text"><strong>{g.name}</strong>{g.description && <small>{g.description}</small>}</span>
                <Badge tone={v.tone}><Icon name={v.icon} size={12} />{v.label}</Badge>
              </label>
            );
          })}
        </fieldset>}
    <Switch label="Entra no mosaico padrão" description="Aparece no mosaico padrão da empresa no ao vivo." checked={d.defaultMosaic} onChange={defaultMosaic => update({ defaultMosaic })} />
  </>;
}

/* ---------- 7. Integrações ---------- */

const newActionId = () => `act-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function ActionEditor({ m, action, index }: { m: WizardModel; action: CameraAction; index: number }) {
  const { toast } = useFeedback();
  const { draft: d, update } = m;
  const values = m.secrets.headerValues[action.id] ?? [];
  const stored = m.storedActions[action.id] ?? [];
  const set = (patch: Partial<CameraAction>) => update({ actions: d.actions.map(a => (a.id === action.id ? { ...a, ...patch } : a)) });
  const setValues = (next: string[]) => m.setSecrets(s => ({ ...s, headerValues: { ...s.headerValues, [action.id]: next } }));
  const remove = () => {
    update({ actions: d.actions.filter(a => a.id !== action.id) });
    m.setSecrets(s => { const headerValues = { ...s.headerValues }; delete headerValues[action.id]; return { ...s, headerValues }; });
  };
  const err = m.error(`action-${index}`);
  const test = () => {
    if (!action.name.trim()) return toast('Dê um nome ao botão antes de testar.', 'warning');
    if (!isHttpUrl(action.url)) return toast('Informe uma URL começando com https://.', 'warning');
    if (action.method === 'GET' && action.body.trim()) return toast('GET não envia corpo. Apague o corpo ou troque o método.', 'warning');
    if (action.body.trim()) { try { JSON.parse(action.body); } catch { return toast('O corpo precisa ser JSON válido.', 'warning'); } }
    const host = new URL(action.url.trim()).host;
    toast(isDemo() ? `Demonstração: “${action.name.trim()}” enviaria ${action.method} para ${host}. Nada foi enviado.` : `Configuração de “${action.name.trim()}” conferida (${action.method} para ${host}).`, 'success');
  };
  return (
    <section className={cx('cw-action', err && 'has-error')} id={`cw-action-${index}`} tabIndex={-1} aria-label={`Botão ${index + 1}`}>
      <div className="cw-action-head">
        <strong>Botão {index + 1}</strong>
        <div className="cw-action-tools">
          <Button icon="play" className="btn-sm" onClick={test}>Testar</Button>
          <button type="button" className="btn btn-ghost btn-sm cw-icon-btn" onClick={remove} aria-label={`Remover botão ${index + 1}`}><Icon name="trash" size={16} /></button>
        </div>
      </div>
      <div className="form-grid">
        <TextField label="Nome do botão" id={`cw-action-${index}-name`} value={action.name} maxLength={40} onChange={e => set({ name: e.target.value })} placeholder="Ex. Abrir portão" />
        <SelectField label="Método" id={`cw-action-${index}-method`} value={action.method} onChange={e => set({ method: e.target.value as CameraAction['method'] })} options={HTTP_METHODS} />
        <TextField label="URL" id={`cw-action-${index}-url`} full value={action.url} inputMode="url" autoComplete="off" onChange={e => set({ url: e.target.value })} placeholder="https://portao.exemplo.test/abrir" />
      </div>
      <div className="cw-headers">
        <span className="field-label">Cabeçalhos</span>
        {action.headerNames.length === 0 && <p className="muted small">Nenhum cabeçalho. Use para enviar uma chave de acesso, por exemplo.</p>}
        {action.headerNames.map((name, i) => (
          <div className="cw-header-row" key={i}>
            <input className="field-control" aria-label={`Nome do cabeçalho ${i + 1}`} value={name} placeholder="Ex. Authorization" autoComplete="off" spellCheck={false}
              onChange={e => set({ headerNames: action.headerNames.map((n, x) => (x === i ? e.target.value : n)) })} />
            <input className="field-control" type="password" aria-label={`Valor do cabeçalho ${i + 1}`} value={values[i] ?? ''} autoComplete="new-password" spellCheck={false}
              placeholder={stored.includes(name) && name ? '•••••• (guardado — deixe em branco para manter)' : 'Valor (fica protegido)'}
              onChange={e => { const next = [...values]; next[i] = e.target.value; setValues(next); }} />
            <button type="button" className="btn btn-ghost btn-sm cw-icon-btn" aria-label={`Remover cabeçalho ${i + 1}`}
              onClick={() => { set({ headerNames: action.headerNames.filter((_, x) => x !== i) }); setValues(values.filter((_, x) => x !== i)); }}>
              <Icon name="x" size={16} />
            </button>
          </div>
        ))}
        <Button icon="plus" variant="ghost" className="btn-sm" onClick={() => set({ headerNames: [...action.headerNames, ''] })}>Adicionar cabeçalho</Button>
      </div>
      {action.method !== 'GET' && (
        <TextAreaField label="Corpo (JSON)" id={`cw-action-${index}-body`} rows={3} className="mono" value={action.body} onChange={e => set({ body: e.target.value })} placeholder='{"porta": 1}' />
      )}
      {err && <FieldError>{err}</FieldError>}
    </section>
  );
}

export function IntegrationsStep({ m }: { m: WizardModel }) {
  const { draft: d, update } = m;
  const systems = publicSystemCatalog.filter(s => m.agreements.includes(s.id));
  return <>
    <Section title="Botões de ação" description="Aparecem junto da câmera no ao vivo (abrir portão, acionar sirene…). Os valores dos cabeçalhos ficam protegidos e não voltam para a tela.">
      <div className="cw-action-list">
        {d.actions.map((a, i) => <ActionEditor key={a.id} m={m} action={a} index={i} />)}
      </div>
      <Button icon="plus" className="btn-sm" onClick={() => update({ actions: [...d.actions, { id: newActionId(), name: '', method: 'POST', url: '', headerNames: [], body: '' }] })}>Adicionar botão</Button>
    </Section>
    <Section title="Sistemas públicos" description="Envio de imagens a órgãos públicos com convênio ativo do parceiro.">
      {!d.companyId
        ? <p className="muted small">Escolha a empresa na etapa Identificação.</p>
        : systems.length === 0
          ? <p className="callout callout-info"><Icon name="info" size={18} /><span>O parceiro desta empresa não tem convênio ativo com sistemas públicos. Quando houver, eles aparecem aqui.</span></p>
          : <>
            {!m.canPublic && <p className="muted small">Só quem tem a permissão “Enviar imagens a sistemas públicos” pode mudar estas chaves.</p>}
            <div className="cw-switch-grid">
              {systems.map(s => (
                <Switch key={s.id} label={s.label} description={s.description} disabled={!m.canPublic} checked={!!d.publicSystems[s.id]}
                  onChange={on => update({ publicSystems: { ...d.publicSystems, [s.id]: on } })} />
              ))}
            </div>
          </>}
    </Section>
  </>;
}

/* ---------- 8. Revisão ---------- */

const daysText = (days: number[]) => (days.length === 7 ? 'todos os dias' : days.map(x => WEEKDAYS[x]).join(', '));

export function ReviewStep({ m, activation }: { m: WizardModel; activation: ReactNode }) {
  const { draft: d, impact } = m;
  const unit = m.company?.units.find(u => u.id === d.unitId)?.name;
  const enabled = d.algorithms.filter(a => a.enabled);
  const summary: Record<StepKey, Array<[string, ReactNode]>> = {
    identificacao: [['Nome', d.name], ['Empresa', m.company?.name], ['Unidade', unit], ['Local', d.location], ['Tipo', cameraModes[d.mode].label], ['Referência', d.reference]],
    conexao: [['Caminho', connectionTypes[d.connection.type].label], ['Conexão', <span className="mono">{connectionSummary(d.connection)}</span>],
      ['Equipamento', [d.manufacturer, d.model].filter(Boolean).join(' · ')], ['Ao vivo', d.liveQuality === 'main' ? 'Principal' : 'Secundário']],
    gravacao: [['Modo', recordingModes[d.recordingConfig.mode].label],
      ...(d.recordingConfig.mode === 'off' ? [] : [['Dias guardados', `${d.retention} dias`], ['Agenda', d.recordingConfig.schedule.map(w => `${daysText(w.days)} ${w.from}–${w.to}`).join('; ')]] as Array<[string, ReactNode]>)],
    inteligencia: [['Algoritmos', enabled.length ? enabled.map(a => algorithmCatalog[a.key].label).join(', ') : 'Nenhum']],
    localizacao: [['Endereço', [d.address.street, d.address.number, d.address.district, d.address.city].filter(Boolean).join(', ')],
      ['Coordenadas', d.lat || d.lng ? `${d.lat}, ${d.lng}` : ''], ['Região / ponto', [d.region, d.point].filter(Boolean).join(' · ')]],
    acesso: [['Grupos', m.groups.filter(g => m.selectedGroups.includes(g.id)).map(g => g.name).join(', ') || 'Nenhum (todos da empresa veem)'], ['Mosaico padrão', d.defaultMosaic ? 'Sim' : 'Não']],
    integracoes: [['Botões', d.actions.length ? d.actions.map(a => a.name || 'Sem nome').join(', ') : 'Nenhum'],
      ['Sistemas públicos', publicSystemCatalog.filter(s => d.publicSystems[s.id] && m.agreements.includes(s.id)).map(s => s.label).join(', ') || 'Nenhum']],
    revisao: []
  };
  const total = STEPS.reduce((n, s) => n + m.problems[s.key].length, 0);
  return <>
    <div className={cx('callout', total ? 'callout-warning' : '')}>
      <Icon name={total ? 'alert' : 'checkCircle'} size={18} />
      <span>{total ? `Falta${total > 1 ? 'm' : ''} ${total} ${total > 1 ? 'itens' : 'item'} para ativar a câmera. Você pode salvar como rascunho e continuar depois.` : 'Tudo certo. A câmera pode ser ativada.'}</span>
    </div>
    <div className="cw-review">
      {STEPS.filter(s => s.key !== 'revisao').map(s => (
        <section key={s.key} className={cx('cw-review-item', m.problems[s.key].length > 0 && 'has-error')}>
          <div className="cw-review-head">
            <h3>{s.label}</h3>
            <button type="button" className="link" onClick={() => m.goTo(s.key)}>Editar<span className="sr-only"> {s.label}</span></button>
          </div>
          <dl className="cw-review-list">
            {summary[s.key].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === undefined || value === null || value === '' ? '—' : value}</dd></div>)}
          </dl>
          {m.problems[s.key].length > 0 && (
            <ul className="cw-problems">
              {m.problems[s.key].map((p, i) => (
                <li key={i}><button type="button" className="cw-problem-link" onClick={() => m.goTo(p.step, p.field)}><Icon name="alert" size={14} />{p.message}</button></li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
    <div className="cw-review-total">
      <div><span className="muted small">Valor estimado por mês</span><strong>{formatBRL(impact.monthly)}</strong>
        {impact.overCameras && <p className="cw-warn small"><Icon name="alert" size={14} />A empresa passa do limite de {impact.maxCameras} câmeras do plano.</p>}
      </div>
      {activation}
    </div>
  </>;
}
