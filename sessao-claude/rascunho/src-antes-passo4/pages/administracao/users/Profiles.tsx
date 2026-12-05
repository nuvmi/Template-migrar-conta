// /usuarios/perfis — perfis de acesso prontos, matriz agrupada de permissões e papéis na hierarquia.
import { Fragment } from 'react';
import { useCollection } from '../../../api/hooks';
import type { Role, UserTier } from '../../../api/types';
import { Card, DataTable, Icon, PageHeader } from '../../../components/ui';
import { useIsMobile } from '../../../hooks/useQueryParams';
import { allPermissions, permissionGroups, rolePresets, tiers } from '../../../lib/permissions';
import { BackLink, Info, number } from '../shared';

const roleKeys = Object.keys(rolePresets) as Role[];

function Allowed({ on, mobile }: { on: boolean; mobile?: boolean }) {
  if (on) return <span className="ad-allowed"><Icon name="check" size={16} /><span className={mobile ? undefined : 'ad-visually-hidden'}>Permitido</span></span>;
  return <><span className="muted" aria-hidden="true">—</span><span className="ad-visually-hidden">Sem permissão</span></>;
}

function Matrix() {
  return (
    <div className="table-wrap us-matrix">
      <table className="data-table">
        <thead><tr><th scope="col">Permissão</th>{roleKeys.map(r => <th scope="col" key={r}>{rolePresets[r].label}</th>)}</tr></thead>
        <tbody>
          {permissionGroups.map(group => (
            <Fragment key={group.id}>
              <tr className="us-matrix-group"><th scope="rowgroup" colSpan={roleKeys.length + 1}><Icon name={group.icon} size={15} />{group.label}</th></tr>
              {group.items.map(p => (
                <tr key={p.id}>
                  <th scope="row"><span className="us-matrix-label">{p.label}</span>{p.help && <small className="muted">{p.help}</small>}</th>
                  {roleKeys.map(r => <td key={r}><Allowed on={rolePresets[r].permissions.includes(p.id)} /></td>)}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileMatrix() {
  return (
    <div className="us-groups">
      {roleKeys.map(r => (
        <details key={r} className="us-group">
          <summary className="us-group-toggle"><Icon name={rolePresets[r].icon} size={18} /><strong>{rolePresets[r].label}</strong>
            <span className="count">{rolePresets[r].permissions.length} de {allPermissions.length}</span><Icon name="chevron" size={16} /></summary>
          <div className="us-mobile-profile">
            {permissionGroups.map(group => {
              const on = group.items.filter(p => rolePresets[r].permissions.includes(p.id));
              return (
                <div key={group.id}>
                  <h4>{group.label} <span className="count">{on.length} de {group.items.length}</span></h4>
                  <ul className="us-perm-list us-perm-read">
                    {group.items.map(p => {
                      const has = rolePresets[r].permissions.includes(p.id);
                      return <li key={p.id} className={has ? undefined : 'off'}><span className={has ? 'ad-allowed' : 'muted'} aria-hidden="true">{has ? <Icon name="check" size={15} /> : '—'}</span>
                        <span><strong>{p.label}</strong><span className="ad-visually-hidden">{has ? ': permitido' : ': sem permissão'}</span></span></li>;
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </details>
      ))}
    </div>
  );
}

export function AccessProfiles() {
  const mobile = useIsMobile();
  const { data: users } = useCollection('users');
  return (
    <div className="ad-page">
      <BackLink to="/usuarios" label="Usuários" />
      <PageHeader title="Perfis de acesso" description="Cada usuário parte de um perfil pronto. Na ficha dá para personalizar, sem passar do acesso de quem edita e do plano da empresa." />
      <div className="us-role-grid">
        {roleKeys.map(key => {
          const linked = users.filter(u => u.role === key);
          const custom = linked.filter(u => u.permissions !== null).length;
          return (
            <Card key={key} title={rolePresets[key].label} className="ad-role-card">
              <div className="ad-role-icon"><Icon name={rolePresets[key].icon} size={23} /></div>
              <p>{rolePresets[key].description}</p>
              <span className="ad-role-count">{number.format(linked.length)} <span>{linked.length === 1 ? 'usuário' : 'usuários'}{custom ? ` (${custom} personalizado${custom === 1 ? '' : 's'})` : ''}</span></span>
              <small className="muted">{rolePresets[key].permissions.length} de {allPermissions.length} permissões</small>
            </Card>
          );
        })}
      </div>
      <Card title="Matriz de permissões">{mobile ? <MobileMatrix /> : <Matrix />}</Card>
      <Card title="Papéis na hierarquia">
        <p className="muted us-card-intro">O papel diz a quem a pessoa pertence e responde. Ao escolher o papel no cadastro, o perfil sugerido é aplicado (dá para trocar).</p>
        <DataTable headers={['Papel', 'Descrição', 'Perfil sugerido', 'Pertence a']} className="us-tier-table"
          rows={(Object.keys(tiers) as UserTier[]).map(t => [
            <strong>{tiers[t].label}</strong>, <span className="us-wrap">{tiers[t].description}</span>, rolePresets[tiers[t].defaultRole].label,
            tiers[t].scope === 'platform' ? 'Plataforma' : tiers[t].scope === 'reseller' ? 'Um parceiro' : 'Uma empresa'
          ])} rowKeys={Object.keys(tiers)} />
      </Card>
      <Info>Analíticos (reconhecimento facial, placas, perímetros…) só valem quando estão no plano da empresa, mesmo que o perfil inclua.</Info>
    </div>
  );
}
