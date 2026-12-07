"""5.0.7 consolidated benchmark using the unchanged specialist comparators."""
import argparse,json,time
from collections import Counter
from pathlib import Path
from quality_v50_unified import interpret
from quality_v50_homework_benchmark import compare_homework
from quality_v50_activities_benchmark import compare as compare_activities
from quality_v50_other_benchmark import compare as compare_other
from quality_v50_benchmark import ROOT,original,read_json

def summarize(ref,engine):
    if ref['sha256']!=engine['sha256']:raise ValueError('source hash mismatch')
    facts=engine['facts']
    base={'sha256':engine['sha256'],'pending':[]}
    hw=compare_homework(ref,{**base,'facts':[f for f in facts if f['category']=='homework']})
    ap=compare_activities(ref,{**base,'facts':[f for f in facts if f['category'] in ('events','packing')]})
    ot=compare_other(ref,{**base,'facts':[f for f in facts if f['category'] not in ('homework','events','packing')]})
    count=Counter()
    count.update({'references':hw['references'],'candidates':hw['candidates'],'exact':hw['summary']['exactTextAndFields'],'unlinked':hw['summary']['manualReview'],'extra':len(hw['unmatchedCandidates']),'fieldDifferences':hw['summary']['linkedWithFieldDifferences']})
    for table in (ap['summary'],ot['summary']):
        for x in table.values():
            c=x['counts']
            count.update({'references':x['references'],'candidates':x['candidates'],'exact':c.get('exact_text_and_fields',0),'unlinked':c.get('reference_review',0),'extra':c.get('candidate_review',0)})
    count['fieldDifferences']+=sum(bool(f.get('fields')) for f in ap['findings']+ot['findings'])
    count['linkedNonExact']=count['references']-count['exact']-count['unlinked']
    count['quarantined']=len(engine['quarantined'])
    count['merged']=len(engine['audit'])
    count['sharedSourceLinks']=len(engine['links'])
    count['fallbackPages']=len(engine['fallback']['jobs'])
    count['deferredIssues']=len(engine['fallback']['deferredIssueIds'])
    # Redacted diagnostics: identifiers, geometry and reasons only.
    return {'metrics':dict(count),'sourceStatus':dict(Counter(f['sourceStatus'] for f in facts)),'issues':dict(Counter(x['reason'] for x in engine['issues'])),'moduleCounts':engine['moduleCounts'],'accounting':engine['accounting'],'reviewQueue':engine['issues'],'fallback':engine['fallback'],'audit':engine['audit'],'links':engine['links'],'homework':hw,'activities':ap,'other':ot}
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--pdf-dir',type=Path)
    p.add_argument('--manifest',type=Path,default=ROOT/'tests/quality/w50-incident-sources.json')
    p.add_argument('--reference',type=Path,default=ROOT/'tests/quality/w50-golden-review.json')
    p.add_argument('--output',type=Path,default=Path('quality-v506-results/report.json'))
    p.add_argument('--check-regression',action='store_true')
    a=p.parse_args()
    manifest=read_json(a.manifest);golden=read_json(a.reference)
    keys=lambda xs:[(x['school'],x['grade'],x['sha256']) for x in xs]
    if sorted(keys(manifest['sources']))!=sorted(keys(golden['cases'])) or len(set(keys(manifest['sources'])))!=len(manifest['sources']):raise ValueError('manifest/reference mismatch')
    if golden['year']!=manifest['year'] or golden['week']!=manifest['week']:raise ValueError('week mismatch')
    report={'schemaVersion':1,'engineVersion':'5.0.6','referenceStatus':golden['status'],'dataset':'W50 development corpus' if a.manifest.name=='w50-incident-sources.json' else 'external corpus (independence not certified)','accuracyClaim':None,'modelCalls':0,'productionWrites':0,'publicationAllowed':False,'cases':[]}
    start=time.monotonic()
    for src in manifest['sources']:
        row={'case':src['school']+'-'+src['grade'],'status':'failed'}
        try:
            ref=next(r for r in golden['cases'] if r['school']==src['school'] and r['grade']==src['grade'])
            engine=interpret(original(src,a.pdf_dir),manifest['year'],manifest['week'])
            if engine['pages']!=src['pages']:raise ValueError('page count mismatch')
            row.update(summarize(ref,engine));row.update(status='completed',seconds=engine['seconds'])
        except Exception as e:row['errorType']=type(e).__name__
        report['cases'].append(row)
        print(row['case'],row['status'],json.dumps(row.get('metrics',{})),row.get('errorType',''),flush=True)
    metrics=Counter();states=Counter();issues=Counter()
    for r in report['cases']:
        metrics.update(r.get('metrics',{}));states.update(r.get('sourceStatus',{}));issues.update(r.get('issues',{}))
    report['summary']={'completed':sum(r['status']=='completed' for r in report['cases']),**dict(metrics),'sourceStatus':dict(states),'issues':dict(issues),'seconds':round(time.monotonic()-start,3)}
    # Regression gate uses previous measured development-corpus baseline;
    # it does not certify release or semantic accuracy.
    if a.check_regression:
        baseline={'references':292,'exact':249,'unlinked':0,'extra':4,'fieldDifferences':1}
        report['regression']={'baseline':baseline,'passed':metrics['references']==292 and metrics['exact']>=249 and metrics['unlinked']==0 and metrics['extra']<=4 and metrics['fieldDifferences']<=1}
    print('V506_SUMMARY '+json.dumps(report['summary'],ensure_ascii=False),flush=True)
    print('V506_REGRESSION '+json.dumps(report.get('regression')),flush=True)
    a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    return 0 if report['summary']['completed']==len(manifest['sources']) and report.get('regression',{}).get('passed',True) else 1
if __name__=='__main__':raise SystemExit(main())
