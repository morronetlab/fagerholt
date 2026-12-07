"""Offline source-evidence reconciliation. No reference corpus access."""
import re
from collections import defaultdict
from quality_v50_layout import norm

def key(f):
    s=norm(f['text'])
    # Deliberately limited named-event identities. Do not use fuzzy word
    # overlap, because distinct trips, tests or rehearsals must not merge.
    for pattern,identity in (
        (r'^nissefest\b','nissefest'),(r'^julefrokost\b','julefrokost'),
        (r'^(?:julegrøt|grøt kl)\b','julegrøt'),
        (r'^(?:årets siste )?ukas test\b','ukas test'),
        (r'^juleverksted\b','juleverksted'),
        (r'^(?:lucia|luciamarkering|markere lucia)\b','lucia'),
        (r'^rød dag\b','rød dag'),(r'^glossary test\b','glossary test')):
        if re.search(pattern,s):return identity
    return s
def evidence(f):
    return {'page':f['page'],'sourceId':f['sourceId'],'region':f['sourceRegion'],'sourceQuote':f['sourceQuote']}
def absorb(a,b):
    for e in [evidence(b)]+b.get('additionalEvidence',[]):
        if e.get('sourceId')!=a['sourceId'] and e not in a.setdefault('additionalEvidence',[]):a['additionalEvidence'].append(e)
def conflict(a,b):
    for field in ('day','group','date','time','condition'):
        x,y=a.get(field),b.get(field)
        if x is not None and y is not None and x!=y:return True
    # Never propagate a group-specific/conditional activity to all pupils.
    return a.get('group')!=b.get('group') or a.get('condition')!=b.get('condition') or tuple(a.get('repeatDays',[]))!=tuple(b.get('repeatDays',[]))
def reconcile_activities(facts,pending):
    buckets=defaultdict(list);out=[]
    for f in facts:
        if f.get('kind')=='practical' and f.get('day') and not f.get('repeatDays'):
            buckets[(key(f),f['day'],f.get('group'),f.get('condition'))].append(f)
        else:out.append(f)
    for (name,day,_,_),fs in buckets.items():
        # Cross-source reconciliation only if all observations agree on
        # explicit dates/times, and no same-source distinct occurrences.
        modes=[f.get('scopeMode') for f in fs]
        compatible=all(not conflict(a,b) for a in fs for b in fs)
        cross_source=len(set((f['page'],f.get('scopeMode')) for f in fs))>1
        if len(fs)>1 and compatible and cross_source and name in ('nissefest','julefrokost','julegrøt','ukas test','juleverksted','lucia','rød dag','glossary test'):
            # Prefer daily overview as primary when present. Maintain its
            # original page and exact quote, keep narrative/date separately.
            primary=min(fs,key=lambda f:(f.get('scopeMode')!='compact_day_overview',f['page']))
            for f in fs:
                if f is primary:continue
                for field in ('date','time'):
                    if primary.get(field) is None and f.get(field) is not None:primary[field]=f[field]
                absorb(primary,f)
            out.append(primary)
        else:
            out.extend(fs)
            if len(fs)>1 and not compatible:pending.append({'page':fs[0]['page'],'sourceId':fs[0]['sourceId'],'reason':'conflicting_event_scope_review'})
    # A/B legend and two physically adjacent identical half-cells prove
    # both groups have the same activity. Keep coverage and both citations.
    paired=set()
    for i,a in enumerate(out):
        if a.get('kind')!='timetable' or a.get('group')!='A' or not a.get('time'):continue
        candidates=[]
        for j,b in enumerate(out):
            if b.get('kind')!='timetable' or b.get('group')!='B' or a['page']!=b['page'] or a['day']!=b['day'] or a['time']!=b.get('time') or norm(a['text'])!=norm(b['text']):continue
            ar,br=a['sourceRegion'],b['sourceRegion']
            if abs(ar[2]-br[0])<=2 and abs(ar[1]-br[1])<=2 and abs(ar[3]-br[3])<=2:candidates.append(j)
        if len(candidates)==1 and candidates[0] not in paired:
            j=candidates[0];b=out[j]
            a['group']=None;a['groupCoverage']=['A','B'];absorb(a,b);paired.add(j)
    out=[f for i,f in enumerate(out) if i not in paired]
    # Transfer an explicit time from a unique matching schedule label.
    # No merging lesson cells into events, no inferred continuous spans.
    slots=[f for f in out if f.get('kind')=='timetable']
    for f in out:
        if f.get('kind')!='practical' or f.get('time') is not None or f.get('group') or f.get('condition'):continue
        name=key(f)
        if name not in ('ukas test','julegrøt','glossary test'):continue
        matches=[s for s in slots if s['day']==f['day'] and s.get('group')==f.get('group') and key(s)==name and s.get('time')]
        if len(matches)==1:
            s=matches[0]
            # Grøt kl. 11.30 is a start time inside a larger merged cell,
            # not the interval of the whole row.
            if name=='julegrøt':
                from quality_v50_activities import clock
                explicit=clock(s['text'])
                if not explicit:continue
                f['time']=explicit
            else:f['time']=s['time']
            absorb(f,s)
    return out


def reconcile_packing(facts,layout,year,week,pending):
    from quality_v50_activities import date_scope,clean
    out=[];buckets=defaultdict(list)
    for f in facts:
        # Do not collapse alternatives into mandatory individual items.
        # Only identical equipment and requirement/scope are mergeable.
        buckets[(norm(f['text']),f.get('day'),f.get('group'),f.get('requirement'),tuple(f.get('repeatDays',[])),f.get('standing'),f.get('condition'),f.get('alternative'))].append(f)
    for fs in buckets.values():
        primary=fs[0]
        for f in fs[1:]:absorb(primary,f)
        out.append(primary)
    # A dated event row may explicitly offer festive clothing as an
    # alternative to an optional Santa hat mentioned in a separate paragraph.
    for f in out:
        if norm(f['text'])!='nisselue' or f.get('requirement')!='optional' or not f.get('day') or f.get('group'):continue
        rows=[]
        for page in layout['pages']:
            for table in page['tables']:
                cells=table['cells']
                for row in sorted({c['row'] for c in cells}):
                    cs=sorted([c for c in cells if c['row']==row and clean(c['text'])],key=lambda c:c['column'])
                    if len(cs)!=2:continue
                    left,right=cs
                    _,day,scope=date_scope(left['text'],year,week)
                    if scope=='current' and day==f['day'] and re.search(r'\b(?:nissefest|juleverksted)\b',right['text'],re.I) and re.search(r'\bkle deg i noe julete hvis du har\b',right['text'],re.I):
                        rows.append((page,left,right))
        if len(rows)==1:
            page,left,right=rows[0];f['alternative']=True;f['text']='Nisselue eller noe julete'
            f.setdefault('additionalEvidence',[]).extend([{'page':page['page'],'sourceId':c['id'],'region':c['box'],'sourceQuote':clean(c['text'])} for c in (left,right)])
    return out
