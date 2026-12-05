import re,sys
p='src/pages/analiticos/EventPages.tsx'
s=open(p,encoding='utf8').read()
def rep(a,b,count=1):
    global s
    assert s.count(a)>=1, a
    s=s.replace(a,b,count)
rep("""import { useCollection, useCollectionActions } from '../../api/hooks';""","""import { useCollection, useCollectionActions } from '../../api/hooks';
import { useMyPermissions } from '../../hooks/usePermissions';
import { classificationLabels, ruleStats } from '../../lib/alarmRules';
import { todayIso } from '../../lib/dates';
import { ClassificationBadge, ClassificationCard, DispatchCard, useClassifyDialog } from './regras/EventTriage';""")
rep("""    return parameter === 'status' && value === 'open' ? event.status === 'new' || event.status === 'reviewing' : event[field] === value;
  }));""","""    return parameter === 'status' && value === 'open' ? event.status === 'new' || event.status === 'reviewing' : event[field] === value;
  })).filter(event => {
    const cls = query.get('cls');
    return !cls || (cls === 'none' ? !event.classification : event.classification === cls);
  });""")
# rows: classification under review badge
rep("""      <StateBadge labels={review} value={event.status} />,
      mobile ?""","""      event.classification ? <span className="rg-review-cell"><StateBadge labels={review} value={event.status} /><ClassificationBadge value={event.classification} /></span>
        : <StateBadge labels={review} value={event.status} />,
      mobile ?""")
# csv
rep("""      ['Identificador', 'Ocorrência', 'Tipo', 'Câmera', 'Data', 'Hora', 'Confiança', 'Prioridade', 'Revisão', 'Placa'],""","""      ['Identificador', 'Ocorrência', 'Tipo', 'Câmera', 'Data', 'Hora', 'Confiança', 'Prioridade', 'Revisão', 'Classificação', 'Motivo', 'Placa'],""")
rep("""        severity[event.severity]?.[0], review[event.status]?.[0], event.plate""","""        severity[event.severity]?.[0], review[event.status]?.[0],
        event.classification ? classificationLabels[event.classification] : '', event.falseReason ?? '', event.plate""")
rep("""          <MaybeFilterPanel mobile={mobile} keys={['camera', 'status', 'severity', 'type']}>""","""          <MaybeFilterPanel mobile={mobile} keys={['camera', 'status', 'severity', 'type', 'cls']}>""")
rep("""              <SelectFilter label="Tipo" queryKey="type" options={[{ value: '', label: 'Todos os tipos' }, ...optionEntries(eventKinds).filter(o => !config.types || config.types.includes(o.value))]} />}""","""              <SelectFilter label="Tipo" queryKey="type" options={[{ value: '', label: 'Todos os tipos' }, ...optionEntries(eventKinds).filter(o => !config.types || config.types.includes(o.value))]} />}
            {moduleKey === 'alerts' &&
              <SelectFilter label="Classificação" queryKey="cls" options={[{ value: '', label: 'Todas as classificações' }, { value: 'confirmed', label: 'Confirmados' },
                { value: 'false_positive', label: 'Falsos positivos' }, { value: 'test', label: 'Testes' }, { value: 'none', label: 'Não classificados' }]} />}""")
rep("""      <EventFeature config={config} event={matching[0]} cameras={cameras} />""","""      <EventFeature config={config} event={matching[0]} cameras={cameras} />
      {moduleKey === 'alerts' && <FalsePositiveCard events={allEvents} />}""")
open(p,'w',encoding='utf8').write(s)
