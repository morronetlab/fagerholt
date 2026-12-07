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
