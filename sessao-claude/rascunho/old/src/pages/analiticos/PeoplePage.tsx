// Pessoas de referência (/facial/pessoas). Conversão de peoplePage() em web/analiticos.js e mobile/analiticos.js.
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { FacialPerson } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, TextAreaField, TextField } from '../../components/ui';
import { useIsMobile } from '../../hooks/useQueryParams';
import { filterRows, normalize } from '../../lib/core';
import { BackLink, ClearFilters, DemoNotice, SearchFilter } from './shared';

export function PeoplePage() {
  const mobile = useIsMobile();
  const [query] = useSearchParams();
  const { data: records, isLoading } = useCollection('facialPeople');
  const { create, update, remove } = useCollectionActions('facialPeople');
  const { toast, openModal, closeModal, confirm } = useFeedback();
  const matches = filterRows(records, query.get('q') || '', ['name', 'reference', 'category', 'notes']);

  const openDialog = (person?: FacialPerson) => {
    const submit = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const values = new FormData(e.currentTarget);
      const record = {
        name: String(values.get('name') || '').trim(),
        reference: String(values.get('reference') || '').trim(),
        category: String(values.get('category') || '').trim(),
        notes: String(values.get('notes') || '').trim()
      };
      if (!record.name || !record.reference || !record.category || record.name.length > 80 || record.reference.length > 32 ||
        record.category.length > 60 || record.notes.length > 240) {
        toast('Preencha nome fictício, referência e grupo dentro dos limites dos campos.', 'warning');
        return;
      }
      if (records.some(p => p.id !== person?.id && normalize(p.reference) === normalize(record.reference))) {
        toast('Esta referência já está cadastrada.', 'warning');
        return;
      }
      closeModal();
      if (person) await update(person.id, record); else await create(record);
      toast('Referência fictícia salva.', 'success');
    };
    openModal({
      title: person ? 'Editar referência fictícia' : 'Nova referência fictícia',
      body: (
        <form className={mobile ? 'form-grid an-person-form' : 'form-grid'} id="an-person-form" onSubmit={submit}>
          <TextField label="Nome fictício" name="name" defaultValue={person?.name} placeholder="Ex. Pessoa exemplo 03" required maxLength={80} />
          <TextField label="Referência" name="reference" defaultValue={person?.reference} placeholder="Ex. DEMO-03" required maxLength={32} />
          <TextField label="Grupo" name="category" defaultValue={person?.category} placeholder="Ex. Visitantes fictícios" required full maxLength={60} />
          <TextAreaField label="Observação" name="notes" defaultValue={person?.notes} full maxLength={240} />
        </form>
      ),
      footer: <>
        <Button variant="secondary" onClick={closeModal}>Cancelar</Button>
        <Button type="submit" icon="save" variant="primary" form="an-person-form">Salvar referência</Button>
      </>
    });
  };

  const removePerson = (person: FacialPerson) => confirm({
    title: 'Remover referência',
    body: 'Remover ' + person.name + ' do cadastro fictício?',
    label: 'Remover',
    danger: true,
    async onConfirm() {
      await remove(person.id);
      toast('Referência removida.', 'success');
    }
  });

  const rows = matches.map(person => [
    <span className="an-person-name"><span className="an-row-icon" aria-hidden="true"><Icon name="user" size={16} /></span><strong>{person.name}</strong></span>,
    <span className="mono">{person.reference}</span>,
    person.category,
    <span className="an-person-notes">{person.notes || '—'}</span>,
    <span className="an-table-actions">
      <Button icon="edit" variant="ghost" onClick={() => openDialog(person)}>Editar</Button>
      {' '}
      <Button icon="trash" variant="ghost" onClick={() => removePerson(person)}>Remover</Button>
    </span>
  ]);

  return (
    <div className="section-stack an-page">
      <BackLink to="/facial" label="Reconhecimento facial" />
      <PageHeader title="Pessoas de referência" description="Organize o cadastro fictício usado nas jornadas de revisão facial."
        actions={<Button icon="plus" variant="primary" onClick={() => openDialog()}>Nova referência</Button>} />
      <DemoNotice>Use nomes e identificadores fictícios. Este cadastro tem somente campos de texto.</DemoNotice>
      <Card title="Cadastro de demonstração" action={<span className="an-result-count">{matches.length} de {records.length}</span>}>
        <div className="an-filterbar"><SearchFilter placeholder="Buscar nome ou referência" /><ClearFilters path="/facial/pessoas" /></div>
        {isLoading ? <Loading /> : matches.length
          ? <DataTable headers={['Pessoa fictícia', 'Referência', 'Grupo', 'Observação', mobile ? '' : 'Ações']} rows={rows} rowKeys={matches.map(x => x.id)} className="an-table" />
          : <EmptyState title="Nenhuma referência encontrada" description="Cadastre uma referência fictícia ou ajuste a busca." />}
      </Card>
    </div>
  );
}
