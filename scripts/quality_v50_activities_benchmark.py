"""Independent comparison. No golden data enters either extractor."""
import argparse
import json
import time
from collections import Counter
from pathlib import Path
from quality_v50_layout import analyse,norm
from quality_v50_activities import interpret_activities, deduplicate
from quality_v50_packing import interpret_packing
from quality_v50_benchmark import ROOT,original,read_json

FIELDS=('day','group','time','date','requirement','condition','repeatDays','every','standing','alternative','order')
def partition(f):
    if f['category']=='packing':return 'packing'
    return 'timetable' if f.get('kind') in ('timetable','timetable_reference') else 'practical'
def field_differences(r,c):
    changes=[]
    for k in FIELDS:
        # Missing reference attributes are unknown, except day and group;
        # dates/times/conditions must not be invented when explicitly null.
        if k not in r and k not in ('day','group','repeatDays'):continue
        a,b=r.get(k),c.get(k)
        if k=='repeatDays':a,b=sorted(a or []),sorted(b or [])
        if isinstance(a,str) and isinstance(b,str):a,b=norm(a),norm(b)
        if a!=b:changes.append(k)
    return changes
def relation(r,c):
    a,b=norm(r['text']),norm(c['text'])
    if not a or not b:return None
    if a==b:return 'exact_text'
    # Use item identity before source quotes: several distinct items can
    # share the same source sentence. Containment is only a review link.
    if (' '+a+' ') in (' '+b+' ') or (' '+b+' ') in (' '+a+' '):
        return 'containment_review'
    if partition(r)=='practical' and norm(r.get('sourceQuote'))==norm(c.get('sourceQuote')) and norm(r.get('sourceQuote')):
        return 'same_quote_review'
    return None
def compare(ref,candidate):
    if ref['sha256']!=candidate['sha256']:raise ValueError('source hash mismatch')
    refs=[f for f in ref['facts'] if f['category'] in ('events','packing')]
    actual=candidate['facts'];used=set();findings=[]
    # Exact matching with correct scope first; repeated lessons are
    # disambiguated by day, time, group and source page.
    def options(r):
        return [(i,relation(r,c),field_differences(r,c)) for i,c in enumerate(actual) if i not in used and r['page']==c['page'] and partition(r)==partition(c) and relation(r,c)]
    for r in refs:
        hits=[o for o in options(r) if o[1]=='exact_text' and not o[2]]
        if hits:
            i,_,_=hits[0];used.add(i);findings.append({'reference':r['id'],'partition':partition(r),'status':'exact_text_and_fields','candidate':i})
        else:findings.append({'reference':r['id'],'partition':partition(r),'status':'pending'})
    for r,f in zip(refs,findings):
        if f['status']!='pending':continue
        hits=options(r)
        exact=[o for o in hits if o[1]=='exact_text']
        pool=exact or hits
        if pool:
            # Prefer matching scope before assigning any field differences.
            best=min(len(o[2]) for o in pool)
            pool=[o for o in pool if len(o[2])==best]
        if len(pool)==1:
            i,rel,diff=pool[0];used.add(i)
            f.update(status='field_mismatch' if rel=='exact_text' else rel,candidate=i,fields=diff)
        else:f.update(status='reference_review',reason='ambiguous' if pool else 'no_text_link')
    for i,c in enumerate(actual):
        if i not in used:findings.append({'candidate':i,'partition':partition(c),'status':'candidate_review'})
    summary={}
    for p in ('practical','timetable','packing'):
        fs=[f for f in findings if f['partition']==p]
        summary[p]={'references':sum('reference' in f for f in fs),'candidates':sum(partition(c)==p for c in actual),'counts':dict(Counter(f['status'] for f in fs)),'linkedWithFieldDifferences':sum(bool(f.get('fields')) for f in fs),'fieldDifferences':dict(Counter(k for f in fs for k in f.get('fields',[])))}
    # Expose source coordinates and structured scope for every unmatched or
    # discrepant candidate, without publishing raw PDF text or contacts.
    diagnostics=[]
    for finding in findings:
        if 'candidate' not in finding or finding['status']=='exact_text_and_fields':continue
        i=finding['candidate'];a=actual[i]
        diagnostics.append({'candidate':i,'partition':partition(a),'status':finding['status'],'reference':finding.get('reference'),'page':a['page'],'sourceId':a.get('sourceId'),'sourceRegion':a.get('sourceRegion'),'scopeMode':a.get('scopeMode'),'fields':{k:a.get(k) for k in FIELDS if k in a},'expectedFields':{k:next((r.get(k) for r in refs if r['id']==finding.get('reference')),None) for k in finding.get('fields',[])},'additionalEvidence':[{'page':e.get('page'),'sourceId':e.get('sourceId'),'region':e.get('region')} for e in a.get('additionalEvidence',[])]})
    return {'summary':summary,'findings':findings,'diagnostics':diagnostics,'pending':candidate['pending'],'accuracyClaim':None}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--pdf-dir',type=Path);ap.add_argument('--output',type=Path,default=Path('quality-v504-results/report.json'));args=ap.parse_args()
    manifest=read_json(ROOT/'tests/quality/w50-incident-sources.json');golden=read_json(ROOT/'tests/quality/w50-golden-review.json')
    report={'schemaVersion':1,'referenceStatus':golden['status'],'modelCalls':0,'productionWrites':0,'accuracyClaim':None,'cases':[]};start=time.monotonic()
    for src in manifest['sources']:
        row={'case':src['school']+'-'+src['grade'],'status':'failed'}
        try:
            ref=next(r for r in golden['cases'] if r['school']==src['school'] and r['grade']==src['grade'])
            layout=analyse(original(src,args.pdf_dir))
            if len(layout['pages'])!=src['pages']:raise ValueError('page count mismatch')
            a=interpret_activities(layout,manifest['year'],manifest['week']);b=interpret_packing(layout,manifest['year'],manifest['week'])
            row.update(compare(ref,{'sha256':layout['sha256'],'facts':a['facts']+b['facts'],'pending':a['pending']+b['pending']}));row['status']='completed'
        except Exception as e:row['errorType']=type(e).__name__
        report['cases'].append(row);print(row['case'],row['status'],json.dumps(row.get('summary',{}),ensure_ascii=False),flush=True)
    report['seconds']=round(time.monotonic()-start,3)
    totals={}
    for p in ('practical','timetable','packing'):
        rows=[c['summary'][p] for c in report['cases'] if c['status']=='completed']
        totals[p]={'references':sum(r['references'] for r in rows),'candidates':sum(r['candidates'] for r in rows),'counts':dict(sum((Counter(r['counts']) for r in rows),Counter())),'linkedWithFieldDifferences':sum(r['linkedWithFieldDifferences'] for r in rows),'fieldDifferences':dict(sum((Counter(r['fieldDifferences']) for r in rows),Counter()))}
    report['summary']={'completed':sum(c['status']=='completed' for c in report['cases']),'partitions':totals}
    print('V504_SUMMARY '+json.dumps(report['summary'],ensure_ascii=False),flush=True)
    args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    return 0 if report['summary']['completed']==len(manifest['sources']) else 1
if __name__=='__main__':raise SystemExit(main())
