// Permissões do usuário: escolher entre as do perfil ou personalizar, por grupo, com as travas
// "ninguém dá mais acesso do que tem" e "analítico fora do plano não pode ser liberado".
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { AnalyticKey, Role } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Icon } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { analyticLabels, effectivePermissions, lockReason, mergeGrant, permissionGroups, rolePresets, type GrantContext, type Permission } from '../../../lib/permissions';
import { cx } from '../../../lib/core';
import { diffLabel } from './model';
import { roleLabel } from './common';

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const matches = (p: Permission, term: string) => !term || normalize(`${p.label} ${p.help ?? ''}`).includes(term);

/** Caixa de seleção que aceita o estado "alguns marcados". */
function GroupCheck({ checked, partial, disabled, onChange, label }: { checked: boolean; partial: boolean; disabled: boolean; onChange: (v: boolean) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = partial; }, [partial]);
  return (
    <label className="us-group-check" title={disabled ? 'Nenhuma permissão deste grupo pode ser alterada por você.' : undefined}>
      <input ref={ref} type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} aria-label={label} />
      <span>Todas</span>
    </label>
  );
}

export function PermissionEditor({ role, permissions, baseline, planAnalytics, publicSecurity = false, onChange }: {
  role: string;
  /** Usuário editado é de segurança pública (libera as permissões restritas). */
  publicSecurity?: boolean;
  /** null = usar as do perfil. */
  permissions: string[] | null;
  /** Permissões que o usuário tem hoje (as travadas ficam como estão). */
  baseline: string[];
  planAnalytics: AnalyticKey[] | null;
  onChange: (next: string[] | null) => void;
}) {
  const me = useMyPermissions();
  const mine = me.list;
  const ctx: GrantContext = { targetPublicSecurity: publicSecurity, editorIsPlatform: me.tier === 'plataforma' };
  const { openModal, closeModal } = useFeedback();
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ [permissionGroups[0].id]: true });
  const searchId = useId();
  const custom = Array.isArray(permissions);
  const selected = useMemo(() => (custom ? permissions! : effectivePermissions({ role, publicSecurity })), [custom, permissions, role, publicSecurity]);
  const lock = (id: string) => lockReason(id, mine, planAnalytics, ctx);
  /** Toda mudança passa por mergeGrant: o que está travado não muda. */
  const grant = (requested: string[]) => onChange(mergeGrant(requested, baseline, mine, planAnalytics, ctx));
  const q = normalize(term.trim());
  const lockedCount = permissionGroups.flatMap(g => g.items).filter(p => lock(p.id)).length;

  const toggle = (id: string, on: boolean) => grant(on ? [...selected, id] : selected.filter(x => x !== id));
  const setMany = (ids: string[], on: boolean) => grant(on ? [...new Set([...selected, ...ids])] : selected.filter(x => !ids.includes(x)));

  function pickPreset() {
    openModal({
      title: 'Partir de um perfil',
      wide: true,
      body: (
        <div className="us-preset-list">
          <p className="muted">A seleção atual é trocada pelas permissões do perfil escolhido. Itens travados para você continuam como estão.</p>
          {(Object.keys(rolePresets) as Role[]).map(key => (
            <button key={key} type="button" className="us-preset" onClick={() => { grant(rolePresets[key].permissions); closeModal(); }}>
              <span className="ad-role-icon"><Icon name={rolePresets[key].icon} size={19} /></span>
              <span><strong>{rolePresets[key].label}</strong><small>{rolePresets[key].description}</small></span>
              <Badge>{rolePresets[key].permissions.length} permissões</Badge>
            </button>
          ))}
        </div>
      ),
      footer: <Button onClick={closeModal}>Cancelar</Button>
    });
  }

  return (
    <div className="us-perm-editor">
      <fieldset className="us-choice-group">
        <legend className="field-label">Como definir as permissões</legend>
        <label className={cx('us-choice', !custom && 'active')}>
          <input type="radio" name="perm-mode" checked={!custom} onChange={() => onChange(null)} />
          <span><strong>Usar as permissões do perfil {roleLabel(role)}</strong><small>Quando o perfil mudar, o usuário acompanha. É o mais fácil de manter.</small></span>
        </label>
        <label className={cx('us-choice', custom && 'active')}>
          <input type="radio" name="perm-mode" checked={custom} onChange={() => grant(effectivePermissions({ role, publicSecurity }))} />
          <span><strong>Personalizar</strong><small>Começa pelas permissões do perfil e você marca ou desmarca o que quiser.</small></span>
        </label>
      </fieldset>

      {!custom ? (
        <>
          <p className="us-diff"><Icon name="shield" size={16} />O perfil {roleLabel(role)} libera {selected.length} de {permissionGroups.flatMap(g => g.items).length} permissões.</p>
          <PermissionView permissions={selected} planAnalytics={planAnalytics} />
        </>
      ) : (
        <>
          <div className="us-perm-toolbar">
            <label className="search-field ad-search" htmlFor={searchId}><Icon name="search" size={18} /><span className="ad-visually-hidden">Buscar permissão</span>
              <input id={searchId} type="search" value={term} onChange={e => setTerm(e.target.value)} placeholder="Buscar permissão (ex.: gravações, PTZ)" autoComplete="off" />
            </label>
            <div className="us-perm-actions">
              <Button icon="layers" onClick={pickPreset}>Partir de um perfil</Button>
              <Button icon="check" onClick={() => setMany(permissionGroups.flatMap(g => g.items.map(p => p.id)), true)}>Selecionar tudo</Button>
              <Button icon="x" onClick={() => setMany(permissionGroups.flatMap(g => g.items.map(p => p.id)), false)}>Limpar</Button>
            </div>
          </div>
          <p className="us-diff" aria-live="polite" id="uf-permissions" tabIndex={-1}>
            <Icon name="sliders" size={16} /><span><strong>{selected.length} permissões marcadas</strong> · {diffLabel(selected, role)}</span>
          </p>
          {lockedCount > 0 && <p className="us-hint"><Icon name="lock" size={14} /><span>{lockedCount} {lockedCount === 1 ? 'item está travado' : 'itens estão travados'}: ninguém dá mais acesso do que tem, e analíticos fora do plano da empresa não podem ser liberados. Itens travados ficam como estão.</span></p>}
          <div className="us-groups">
            {permissionGroups.map(group => {
              const items = group.items.filter(p => matches(p, q));
              if (!items.length) return null;
              const ids = group.items.map(p => p.id);
              const editable = ids.filter(id => !lock(id));
              const count = ids.filter(id => selected.includes(id)).length;
              const allEditableOn = editable.length > 0 && editable.every(id => selected.includes(id));
              const someOn = editable.some(id => selected.includes(id));
              const isOpen = !!q || !!open[group.id];
              const panel = `grp-${group.id}`;
              return (
                <section key={group.id} className={cx('us-group', isOpen && 'open')}>
                  <div className="us-group-head">
                    <button type="button" className="us-group-toggle" aria-expanded={isOpen} aria-controls={panel} onClick={() => setOpen(o => ({ ...o, [group.id]: !isOpen }))}>
                      <Icon name={group.icon} size={18} /><strong>{group.label}</strong><span className="count">{count} de {ids.length}</span>
                      <Icon name="chevron" size={16} />
                    </button>
                    <GroupCheck checked={allEditableOn} partial={someOn && !allEditableOn} disabled={!editable.length} onChange={v => setMany(editable, v)} label={`Marcar todas de ${group.label}`} />
                  </div>
                  {isOpen && (
                    <ul className="us-perm-list" id={panel}>
                      {items.map(p => {
                        const reason = lock(p.id);
                        return (
                          <li key={p.id} className={cx(reason && 'locked')}>
                            <label title={reason ?? undefined}>
                              <input type="checkbox" checked={selected.includes(p.id)} disabled={!!reason} onChange={e => toggle(p.id, e.target.checked)} />
                              <span>
                                <strong>{p.label}</strong>
                                {p.help && <small>{p.help}</small>}
                                {reason && <small className="us-lock"><Icon name="lock" size={12} />{reason}</small>}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
            {permissionGroups.every(g => !g.items.some(p => matches(p, q))) && <p className="muted us-empty">Nenhuma permissão encontrada para “{term}”.</p>}
          </div>
        </>
      )}
    </div>
  );
}

/** Leitura: permissões que valem, agrupadas, com aviso de plano e de travas. */
export function PermissionView({ permissions, planAnalytics, showLocks = false }: { permissions: string[]; planAnalytics: AnalyticKey[] | null; showLocks?: boolean }) {
  const mine = useMyPermissions().list;
  return (
    <div className="us-groups us-groups-view">
      {permissionGroups.map(group => {
        const count = group.items.filter(p => permissions.includes(p.id)).length;
        return (
          <details key={group.id} className="us-group" open={count > 0 ? true : undefined}>
            <summary className="us-group-toggle"><Icon name={group.icon} size={18} /><strong>{group.label}</strong><span className="count">{count} de {group.items.length}</span><Icon name="chevron" size={16} /></summary>
            <ul className="us-perm-list us-perm-read">
              {group.items.map(p => {
                const on = permissions.includes(p.id);
                const outOfPlan = !!p.analytic && !!planAnalytics && !planAnalytics.includes(p.analytic);
                const locked = showLocks && !mine.includes(p.id);
                return (
                  <li key={p.id} className={cx(!on && 'off')}>
                    <span className={on ? 'ad-allowed' : 'muted'} aria-hidden="true">{on ? <Icon name="check" size={16} /> : '—'}</span>
                    <span>
                      <strong>{p.label}</strong><span className="ad-visually-hidden">{on ? ': liberada' : ': sem permissão'}</span>
                      {p.help && <small>{p.help}</small>}
                      {outOfPlan && <small className="us-lock"><Icon name="alert" size={12} />{analyticLabels[p.analytic!]} não está no plano da empresa{on ? ': a permissão não vale enquanto o plano não incluir' : ''}.</small>}
                      {locked && <small className="us-lock"><Icon name="lock" size={12} />Você não tem esta permissão, então não pode alterá-la.</small>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
