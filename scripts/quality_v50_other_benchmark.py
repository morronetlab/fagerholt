"""Independent 5.0.5 comparison; no semantic correctness claim."""
import argparse,json,time
from collections import Counter
from pathlib import Path
from quality_v50_layout import analyse,norm
from quality_v50_other import interpret_other
from quality_v50_benchmark import ROOT,original,read_json

CATEGORIES=('notices','dayNotes','attendance','vocabulary','learningGoals','subjects','weekTheme','specialContent','optionalMission')
FIELDS=('day','group','subject','kind','time','date','scope','audience','requirement','listCategory','words')
def diffs(r,c):
    out=[]
    for k in FIELDS:
        if k not in r and k not in ('day','group'):continue
        a,b=r.get(k),c.get(k)
        if k=='words':a,b=[norm(x) for x in a or []],[norm(x) for x in b or []]
        elif isinstance(a,str) and isinstance(b,str):a,b=norm(a),norm(b)
        if a!=b:out.append(k)
    return out
def relation(r,c):
    a,b=norm(r['text']),norm(c['text'])
    q,z=norm(r.get('sourceQuote')),norm(c.get('sourceQuote'))
    if a and a==b:return 'exact'
    if q and q==z:return 'source_quote'
    if a and b and ((' '+a+' ') in (' '+b+' ') or (' '+b+' ') in (' '+a+' ')):return 'containment'
    if q and z and ((' '+q+' ') in (' '+z+' ') or (' '+z+' ') in (' '+q+' ')):return 'containment'
    return None
def compare(ref,candidate):
    if ref['sha256']!=candidate['sha256']:raise ValueError('source hash mismatch')
    refs=[f for f in ref['facts'] if f['category'] in CATEGORIES]
    actual=candidate['facts'];used=set();findings=[]
    def options(r):
        return [(i,relation(r,c),diffs(r,c)) for i,c in enumerate(actual) if i not in used and r['page']==c['page'] and (r['category']==c['category'] or r.get('allowedCategory')==c['category']) and relation(r,c)]
    for r in refs:
        hits=[o for o in options(r) if o[1]=='exact' and not o[2]]
        if hits:
            i=hits[0][0];used.add(i);findings.append({'reference':r['id'],'category':r['category'],'status':'exact_text_and_fields','candidate':i})
        else:findings.append({'reference':r['id'],'category':r['category'],'status':'pending'})
    for r,f in zip(refs,findings):
        if f['status']!='pending':continue
        hits=options(r)
        if hits:
            priority={'exact':0,'source_quote':1,'containment':2}
            score=min((priority[o[1]],len(o[2])) for o in hits);hits=[o for o in hits if (priority[o[1]],len(o[2]))==score]
        if len(hits)==1:
            i,rel,d=hits[0];used.add(i);f.update(candidate=i,status='field_mismatch' if rel=='exact' else rel+'_review',fields=d)
        else:f.update(status='reference_review',reason='ambiguous' if hits else 'no_text_link')
    for i,c in enumerate(actual):
        if i not in used:findings.append({'candidate':i,'category':c['category'],'status':'candidate_review'})
    summary={}
    for k in CATEGORIES:
        fs=[f for f in findings if f['category']==k]
        summary[k]={'references':sum('reference' in f for f in fs),'candidates':sum(c['category']==k for c in actual),'counts':dict(Counter(f['status'] for f in fs)),'fieldDifferences':dict(Counter(k for f in fs for k in f.get('fields',[])))}
    # Word counts separately; exact ordered list equality is not inferred
    # merely from the number of words. No raw school text in CI artifacts.
    expected=Counter(norm(w) for r in refs if r['category']=='vocabulary' for w in r.get('words',[]))
    observed=Counter(norm(w) for c in actual if c['category']=='vocabulary' for w in c.get('words',[]))
    diagnostics=[]
    for f in findings:
        if 'candidate' not in f or f['status']=='exact_text_and_fields':continue
        c=actual[f['candidate']]
        diagnostics.append({**f,'page':c['page'],'sourceId':c.get('sourceId'),'sourceRegion':c.get('sourceRegion'),'scopeMode':c.get('scopeMode')})
    return {'summary':summary,'findings':findings,'diagnostics':diagnostics,'pending':candidate['pending'],'wordCounts':{'expected':sum(expected.values()),'observed':sum(observed.values()),'exactMultisetOverlap':sum((expected&observed).values())},'accuracyClaim':None}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--pdf-dir',type=Path);ap.add_argument('--output',type=Path,default=Path('quality-v505-results/report.json'));args=ap.parse_args()
    manifest=read_json(ROOT/'tests/quality/w50-incident-sources.json');golden=read_json(ROOT/'tests/quality/w50-golden-review.json')
    report={'schemaVersion':1,'referenceStatus':golden['status'],'accuracyClaim':None,'modelCalls':0,'productionWrites':0,'cases':[]};start=time.monotonic()
    for src in manifest['sources']:
        row={'case':src['school']+'-'+src['grade'],'status':'failed'}
        try:
            ref=next(r for r in golden['cases'] if r['school']==src['school'] and r['grade']==src['grade'])
            layout=analyse(original(src,args.pdf_dir))
            if len(layout['pages'])!=src['pages']:raise ValueError('page count mismatch')
            candidate=interpret_other(layout,manifest['year'],manifest['week'])
            row.update(compare(ref,{'sha256':layout['sha256'],**candidate}));row['status']='completed'
        except Exception as e:row['errorType']=type(e).__name__
        report['cases'].append(row);print(row['case'],row['status'],json.dumps(row.get('summary',{}),ensure_ascii=False),row.get('wordCounts',{}),row.get('errorType',''),flush=True)
    totals={}
    for k in CATEGORIES:
        rs=[c['summary'][k] for c in report['cases'] if c['status']=='completed']
        totals[k]={'references':sum(r['references'] for r in rs),'candidates':sum(r['candidates'] for r in rs),'counts':dict(sum((Counter(r['counts']) for r in rs),Counter())),'fieldDifferences':dict(sum((Counter(r['fieldDifferences']) for r in rs),Counter()))}
    report['seconds']=round(time.monotonic()-start,3)
    report['summary']={'completed':sum(c['status']=='completed' for c in report['cases']),'categories':totals,'wordCounts':dict(sum((Counter(c.get('wordCounts',{})) for c in report['cases']),Counter()))}
    print('V505_SUMMARY '+json.dumps(report['summary'],ensure_ascii=False),flush=True)
    args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    return 0 if report['summary']['completed']==len(manifest['sources']) else 1
if __name__=='__main__':raise SystemExit(main())
