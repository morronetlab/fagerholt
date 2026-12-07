"""Held-out technical and source audit. No reference answers; no publication."""
import argparse,hashlib,json,time,statistics
from collections import Counter
from pathlib import Path
from quality_v50_unified import interpret
from quality_v50_layout import analyse,norm

def stable(x):
    return json.dumps(x,sort_keys=True,ensure_ascii=False)
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--input',type=Path,default=Path('quality-v508-private'));ap.add_argument('--output',type=Path,default=Path('quality-v508-results/report.json'));args=ap.parse_args()
    manifest=json.loads((args.input/'manifest.json').read_text());start=time.monotonic()
    report={'dataset':'held-out relative to W50 seven-document development set','referenceStatus':'not_reviewed','accuracyClaim':None,'modelCalls':0,'productionWrites':0,'publicationAllowed':False,'selection':manifest,'cases':[]}
    for src in manifest['selected']:
        row={'school':src['school'],'grade':src['grade'],'sha256':src['sha256'],'pdf':src['pdf'],'status':'failed'}
        try:
            data=(args.input/src['file']).read_bytes()
            if hashlib.sha256(data).hexdigest()!=src['sha256']:raise ValueError('hash_mismatch')
            result=interpret(data,manifest['year'],manifest['week'])
            layout=analyse(data)
            # Independent coverage alarms: visible headings and table regions
            # with no candidate of the corresponding category. These are
            # potential gaps, not a verified count of missing information.
            fs=result['facts'];counts=Counter(f['category'] for f in fs)
            alarms=[]
            categories={'lekser':'homework','ukelekse':'homework','læringsmål':'learningGoals','ukas mål':'learningGoals','ukas øveord':'vocabulary','norske øveord':'vocabulary','engelske gloser':'vocabulary','words to learn':'vocabulary','beskjeder':'notices','informasjon':'notices','tema':'weekTheme'}
            for p in layout['pages']:
                if p['state']=='blank':continue
                for h in p['headings']:
                    t=norm(h['text'])
                    cat=next((v for k,v in categories.items() if t==k or t.startswith(k+' ')),None)
                    if cat and not any(f['category']==cat and f['page']==p['page'] for f in fs):
                        alarms.append({'page':p['page'],'headingId':h['lineId'],'category':cat})
                if p['weekdayBands'] and not any(f['category'] in ('events','homework','dayNotes') and f['page']==p['page'] for f in fs):
                    alarms.append({'page':p['page'],'category':'weekday_band_no_day_facts'})
            # Determinism checked independently on exactly the same bytes.
            again=interpret(data,manifest['year'],manifest['week'])
            elapsed=result.pop('seconds');again.pop('seconds')
            deterministic=stable(result)==stable(again)
            row.update(status='completed',pages=result['pages'],seconds=elapsed,deterministic=deterministic,accounting=result['accounting'],categories=dict(counts),sourceStatus=dict(Counter(f['sourceStatus'] for f in fs)),issueCounts=dict(Counter(q['reason'] for q in result['issues'])),fallbackPages=len(result['fallback']['jobs']),deferredIssues=len(result['fallback']['deferredIssueIds']),coverageAlarms=alarms,blankPages=sum(p['state']=='blank' for p in layout['pages']),visualOnlyPages=sum(p['state']=='visual_only' for p in layout['pages']),visualReviewPages=sum(p['requiresVisualReview'] for p in layout['pages']),zeroFacts=not fs)
        except Exception as e:row['errorType']=type(e).__name__
        report['cases'].append(row)
        print('V508_CASE '+json.dumps({k:v for k,v in row.items() if k not in ('pdf','sha256','coverageAlarms')},ensure_ascii=False),flush=True)
    rows=[r for r in report['cases'] if r['status']=='completed']
    sumdict=lambda key:dict(sum((Counter(r.get(key,{})) for r in rows),Counter()))
    durations=[r['seconds'] for r in rows]
    report['summary']={'selected':len(manifest['selected']),'completed':len(rows),'failed':len(report['cases'])-len(rows),'schools':len({r['school'] for r in rows}),'pages':sum(r['pages'] for r in rows),'deterministic':sum(r['deterministic'] for r in rows),'accounting':{k:sum(r['accounting'][k] for r in rows) for k in ('input','retained','quarantined','merged')},'categories':sumdict('categories'),'sourceStatus':sumdict('sourceStatus'),'issueCounts':sumdict('issueCounts'),'fallbackPages':sum(r['fallbackPages'] for r in rows),'fallbackDocuments':sum(r['fallbackPages']>0 for r in rows),'deferredIssues':sum(r['deferredIssues'] for r in rows),'coverageAlarms':sum(len(r['coverageAlarms']) for r in rows),'documentsWithCoverageAlarms':sum(bool(r['coverageAlarms']) for r in rows),'blankPages':sum(r['blankPages'] for r in rows),'visualOnlyPages':sum(r['visualOnlyPages'] for r in rows),'visualReviewPages':sum(r['visualReviewPages'] for r in rows),'zeroFactDocuments':sum(r['zeroFacts'] for r in rows),'meanEngineSeconds':round(statistics.mean(durations),3) if durations else None,'medianEngineSeconds':round(statistics.median(durations),3) if durations else None,'totalSeconds':round(time.monotonic()-start,3)}
    print('V508_SUMMARY '+json.dumps(report['summary'],ensure_ascii=False),flush=True)
    args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    return 0 if len(rows)==30 and all(r['deterministic'] and r['accounting']['complete'] for r in rows) else 1
if __name__=='__main__':raise SystemExit(main())
