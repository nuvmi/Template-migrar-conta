// Aba "Blocos e apartamentos" da ficha do condomínio: configuração, prévia ao vivo, geração e lista dos blocos.
// Quem não tem "Gerenciar empresas clientes" só vê a configuração e os blocos.
import { useState } from 'react';
import { Link } from 'react-router';
import { useCollectionActions } from '../../api/hooks';
import type { Company, HousingConfig, User } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, Icon, TextField } from '../../components/ui';
import { cx } from '../../lib/core';
import { HOUSING_LIMITS, apartmentCount, blockNames, defaultHousingConfig, generateHousing, hasApartment, housingProblem } from '../../lib/housing';
import { Info, detailLink, saved } from '../administracao/shared';
import { Empty, Facts } from './shared';
import { number } from './rules';

interface HousingForm { naming: HousingConfig['naming']; start: string; end: string; prefixBlock: boolean; floors: string; perFloor: string }

const toForm = (c: HousingConfig): HousingForm => ({ ...c, floors: String(c.floors), perFloor: String(c.perFloor) });
/** Campo vazio vira NaN, e housingProblem explica o que falta. */
const toConfig = (f: HousingForm): HousingConfig => ({
  naming: f.naming, start: f.start.trim().toUpperCase(), end: f.end.trim().toUpperCase(), prefixBlock: f.prefixBlock,
  floors: f.floors.trim() === '' ? Number.NaN : Number(f.floors), perFloor: f.perFloor.trim() === '' ? Number.NaN : Number(f.perFloor)
});
const sameConfig = (a: HousingConfig, b: HousingConfig) =>
  a.naming === b.naming && a.start === b.start && a.end === b.end && a.prefixBlock === b.prefixBlock && a.floors === b.floors && a.perFloor === b.perFloor;

const plural = (n: number, one: string, many: string) => `${number.format(n)} ${n === 1 ? one : many}`;
const aptKey = (blockId: string, apt: string) => `${blockId}|${apt}`;

/** Lista curta de nomes: "Ana, Bia e mais 3". */
function shortNames(users: User[], max = 3) {
  const names = users.slice(0, max).map(u => u.name);
  return users.length > max ? `${names.join(', ')} e mais ${users.length - max}` : names.join(', ');
}

export function CompanyHousing({ company, team, canEdit }: { company: Company; team: User[]; canEdit: boolean }) {
  const { toast, confirm } = useFeedback();
  const companies = useCollectionActions('companies');
  const users = useCollectionActions('users');
  const current = company.housing;
  const [form, setForm] = useState<HousingForm>(() => toForm(current?.config ?? defaultHousingConfig()));
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<HousingForm>) => setForm(f => ({ ...f, ...patch }));

  const config = toConfig(form);
  const problem = housingProblem(config);
  const preview = problem ? null : generateHousing(config);
  const residents = team.filter(u => u.apartment);
  // Moradores cujo apartamento deixa de existir com os blocos novos.
  const lost = preview ? residents.filter(u => !hasApartment(preview, u.apartment)) : [];
  const unchanged = !!(current && preview && sameConfig(current.config, preview.config));
  const examples = preview ? exampleLabels(preview.blocks) : [];

  function changeNaming(naming: HousingConfig['naming']) {
    if (naming === form.naming) return;
    // Mantém a quantidade de blocos ao trocar letras por números (e vice-versa).
    const count = Math.max(1, blockNames(toConfig(form)).length || 2);
    set(naming === 'letters'
      ? { naming, start: 'A', end: String.fromCharCode(64 + Math.min(count, 26)) }
      : { naming, start: '1', end: String(Math.min(count, HOUSING_LIMITS.blocks)) });
  }

  async function save(housing: NonNullable<Company['housing']>, unlink: User[]) {
    setBusy(true);
    try {
      await companies.update(company.id, { housing });
      for (const u of unlink) await users.update(u.id, { apartment: null });
      const extra = unlink.length ? ` ${plural(unlink.length, 'morador ficou', 'moradores ficaram')} sem apartamento.` : '';
      toast(saved(`Blocos e apartamentos gerados na demonstração.${extra}`, `Blocos e apartamentos gerados.${extra}`), 'success');
    } catch {
      toast('Não foi possível gerar os blocos. Tente novamente.', 'danger');
    } finally { setBusy(false); }
  }

  function generate() {
    if (problem || !preview) { toast(problem ?? 'Revise a configuração.', 'warning'); return; }
    if (!lost.length) { void save(preview, []); return; }
    confirm({
      title: 'Gerar blocos e apartamentos?',
      body: `${plural(lost.length, 'morador perde', 'moradores perdem')} o vínculo com o apartamento, porque ele deixa de existir: ${shortNames(lost)}. Depois é possível escolher outro apartamento na ficha de cada um.`,
      label: 'Gerar e desvincular', danger: true,
      onConfirm: () => save(preview, lost)
    });
  }

  return (
    <div className="pl-housing">
      <div className="ad-split">
        {canEdit ? (
          <Card title="Configuração">
            <div className="field">
              <span className="field-label" id="housing-naming">Nome dos blocos</span>
              <div className="segmented pl-segmented" role="radiogroup" aria-labelledby="housing-naming">
                <button type="button" role="radio" aria-checked={form.naming === 'letters'} className={form.naming === 'letters' ? 'active' : ''} onClick={() => changeNaming('letters')}>Letras (A, B, C…)</button>
                <button type="button" role="radio" aria-checked={form.naming === 'numbers'} className={form.naming === 'numbers' ? 'active' : ''} onClick={() => changeNaming('numbers')}>Números (1, 2, 3…)</button>
              </div>
            </div>
            <div className="form-grid ad-form-grid">
              <TextField label="Primeiro bloco" name="housingStart" value={form.start} onChange={e => set({ start: e.target.value })}
                maxLength={form.naming === 'letters' ? 1 : 3} inputMode={form.naming === 'letters' ? 'text' : 'numeric'} autoCapitalize="characters"
                placeholder={form.naming === 'letters' ? 'A' : '1'} />
              <TextField label="Último bloco" name="housingEnd" value={form.end} onChange={e => set({ end: e.target.value })}
                maxLength={form.naming === 'letters' ? 1 : 3} inputMode={form.naming === 'letters' ? 'text' : 'numeric'} autoCapitalize="characters"
                placeholder={form.naming === 'letters' ? 'D' : '4'} />
              <TextField label="Andares" name="housingFloors" type="number" min={1} max={HOUSING_LIMITS.floors} step={1} inputMode="numeric"
                value={form.floors} onChange={e => set({ floors: e.target.value })} help={`De 1 a ${HOUSING_LIMITS.floors}.`} />
              <TextField label="Apartamentos por andar" name="housingPerFloor" type="number" min={1} max={HOUSING_LIMITS.perFloor} step={1} inputMode="numeric"
                value={form.perFloor} onChange={e => set({ perFloor: e.target.value })} help={`De 1 a ${HOUSING_LIMITS.perFloor}.`} />
            </div>
            <label className={cx('pl-check', 'pl-housing-prefix', form.prefixBlock && 'is-on')}>
              <input type="checkbox" checked={form.prefixBlock} onChange={e => set({ prefixBlock: e.target.checked })} />
              <span>Começar o número com o nome do bloco (ex.: {form.naming === 'letters' ? 'A-101' : '1-101'})</span>
            </label>
            {problem && <Info tone="warning">{problem}</Info>}
            <div className="pl-housing-actions">
              <Button variant="primary" icon="refresh" onClick={generate} disabled={!!problem || busy}>Gerar blocos e apartamentos</Button>
              {unchanged && <span className="muted">Igual aos blocos atuais.</span>}
            </div>
          </Card>
        ) : (
          <Card title="Configuração">
            {current ? <Facts items={[
              ['Nome dos blocos', current.config.naming === 'letters' ? 'Letras' : 'Números'],
              ['Blocos', `${current.config.start} a ${current.config.end}`],
              ['Andares', number.format(current.config.floors)],
              ['Apartamentos por andar', number.format(current.config.perFloor)],
              ['Número com o bloco', current.config.prefixBlock ? 'Sim' : 'Não']
            ]} /> : <Empty>Os blocos ainda não foram gerados.</Empty>}
            <p className="pl-section-help">Só quem gerencia empresas clientes pode gerar os blocos.</p>
          </Card>
        )}

        {canEdit && (
          <Card title="Prévia" className="ad-aside">
            {preview ? <>
              <div className="pl-housing-stats">
                <div><strong>{number.format(preview.blocks.length)}</strong><span>{preview.blocks.length === 1 ? 'bloco' : 'blocos'}</span></div>
                <div><strong>{number.format(apartmentCount(preview))}</strong><span>apartamentos</span></div>
                <div><strong>{number.format(preview.blocks[0]?.apartments.length ?? 0)}</strong><span>por bloco</span></div>
              </div>
              <span className="field-label">Exemplos</span>
              <ul className="pl-housing-examples">{examples.map(x => <li key={x}>{x}</li>)}</ul>
              {lost.length > 0
                ? <Info tone="warning">{plural(lost.length, 'morador perde', 'moradores perdem')} o apartamento ao gerar: {shortNames(lost)}.</Info>
                : residents.length > 0 && <p className="pl-section-help">Os {plural(residents.length, 'morador ligado', 'moradores ligados')} a um apartamento continuam com ele.</p>}
            </> : <Empty>Corrija a configuração para ver a prévia.</Empty>}
          </Card>
        )}
      </div>

      <Card title={current ? `Blocos atuais (${number.format(current.blocks.length)})` : 'Blocos atuais'}
        action={current ? <span className="muted">{plural(apartmentCount(current), 'apartamento', 'apartamentos')} · {plural(residents.length, 'morador', 'moradores')}</span> : undefined}>
        {current?.blocks.length ? <BlockList company={company} team={residents} /> : <Empty>{canEdit ? 'Nenhum bloco ainda. Configure acima e clique em “Gerar blocos e apartamentos”.' : 'Nenhum bloco ainda.'}</Empty>}
      </Card>
    </div>
  );
}

/** Primeiros apartamentos do primeiro bloco e o último do último bloco: "Bloco A · A-101". */
function exampleLabels(blocks: Array<{ name: string; apartments: string[] }>) {
  const first = blocks[0], last = blocks[blocks.length - 1];
  if (!first) return [];
  const list = first.apartments.slice(0, 3).map(n => `${first.name} · ${n}`);
  const tail = last.apartments[last.apartments.length - 1];
  if (tail) list.push(`${last.name} · ${tail}`);
  return [...new Set(list)];
}

function BlockList({ company, team }: { company: Company; team: User[] }) {
  const counts = new Map<string, number>();
  for (const u of team) if (u.apartment) counts.set(aptKey(u.apartment.blockId, u.apartment.number), (counts.get(aptKey(u.apartment.blockId, u.apartment.number)) ?? 0) + 1);
  const blocks = company.housing?.blocks ?? [];
  return (
    <div className="pl-blocks">
      {blocks.map(b => {
        const inBlock = team.filter(u => u.apartment?.blockId === b.id).length;
        return (
          <details key={b.id} className="pl-block">
            <summary>
              <Icon name="chevronRight" size={14} />
              <strong>{b.name}</strong>
              <span className="muted">{plural(b.apartments.length, 'apartamento', 'apartamentos')}</span>
              {inBlock > 0 && <Badge tone="info">{plural(inBlock, 'morador', 'moradores')}</Badge>}
            </summary>
            <ul className="pl-apts">
              {b.apartments.map(n => {
                const count = counts.get(aptKey(b.id, n)) ?? 0;
                return (
                  <li key={n} className={cx('pl-apt', count > 0 && 'has-residents')} title={count ? plural(count, 'morador', 'moradores') : 'Sem moradores'}>
                    {n}{count > 0 && <small aria-label={plural(count, 'morador', 'moradores')}>{count}</small>}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
      <p className="pl-section-help">Para ligar um morador a um apartamento, edite o usuário (papel Residencial). <Link className="link" to={`${detailLink('/empresas', company.id)}?aba=usuarios`}>Ver usuários</Link></p>
    </div>
  );
}
