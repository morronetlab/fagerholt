"""Read only local PDFs or fixed official originals; publish aggregate metrics, not raw text."""
import argparse
import hashlib
import json
import time
import urllib.request
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit, unquote
from document_layout import layout_bytes
from evaluate import norm, score_corpus

ROOT=Path(__file__).resolve().parents[2]
LIMIT=14*1024*1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def get_bytes(source,directory):
    u=urlsplit(source['pdf'])
    if u.scheme!='https' or u.netloc!='www.minskole.no' or not u.path.lower().endswith('.pdf') or u.query or u.fragment:
        raise ValueError('untrusted_source')
    if directory:
        path=directory/Path(unquote(u.path)).name
        if path.stat().st_size>LIMIT: raise ValueError('pdf_too_large')
        data=path.read_bytes()
    else:
        request=urllib.request.Request(source['pdf'],headers={'User-Agent':'Skoleuka/reference-benchmark'})
        with urllib.request.build_opener(NoRedirect).open(request,timeout=30) as response:
            data=response.read(LIMIT+1)
    if len(data)>LIMIT or hashlib.sha256(data).hexdigest()!=source['sha256']: raise ValueError('source_hash_mismatch')
    return data

def layout_metrics(layout,reference):
    pages=layout['pages']; counts=Counter()
    cases=[]
    for p,r in zip(pages,reference['pages']):
        expected_blank=r.get('blank',False)
        # Exact normalized phrase on page, within extracted line/cell or
        # document order. This measures literal accessibility, not semantic truth.
        texts=[norm(x['text']) for x in p['lines']]
        cells=[norm(c['text']) for t in p['tables'] for c in t['cells']]
        corpus=[' '+x+' ' for x in [*texts,*cells,' '.join(texts)] if x]
        refs=[f for f in reference['facts'] if f['page']==p['page']]
        anchors=[f for f in refs if norm(f.get('sourceQuote')) and any(' '+norm(f['sourceQuote'])+' ' in text for text in corpus)]
        counts.update({'pages':1,'blankExpected':int(expected_blank),'blankDetected':int(p['state']=='blank'),'blankClassificationCorrect':int(expected_blank==(p['state']=='blank')),'lines':len(p['lines']),'headingSections':len(p['sections']),'weekdayBands':sum(b['kind']=='weekday' for b in p['weekdayBands']),'homeworkBands':sum(b['kind']=='homework' for b in p['weekdayBands']),'tables':len(p['tables']),'cells':sum(len(t['cells']) for t in p['tables']),'visualBands':len(p['visualBands']),'referenceFacts':len(refs),'literalAnchors':len(anchors),'tableDetectionErrors':int(p['tableDetectionFailed']),'visualReviewPages':int(p['requiresVisualReview'])})
        cases.append({'page':p['page'],'state':p['state'],'expectedBlank':expected_blank,'referenceFacts':len(refs),'literalAnchors':len(anchors),'sectionKinds':sorted({s['kind'] for s in p['sections']}),'weekdayBands':sum(b['kind']=='weekday' for b in p['weekdayBands']),'homeworkBands':sum(b['kind']=='homework' for b in p['weekdayBands']),'visualBands':len(p['visualBands']),'tables':len(p['tables']),'tableDetectionFailed':p['tableDetectionFailed'],'requiresVisualReview':p['requiresVisualReview'],'explicitDeadlines':sorted({h['day'] for h in p['headings'] if h['kind']=='deadline'}),'groupLegendDetected':any(h['kind']=='group_legend' for h in p['headings'])})
    return {'counts':dict(counts),'pages':cases}

def anchors_for(c):
    p=c['layout']['pages']
    key=(c['school'],c['grade'])
    if key==('sjostrand','2'):return {'blankSecondPage':p[1]['state']=='blank','homeworkColumns':p[0]['homeworkBands']>0}
    if key==('sjostrand','5A'):return {'homeworkColumns':p[0]['homeworkBands']>0}
    if key==('justvik','6'):return {'weekdayColumns':p[1]['weekdayBands']>0,'groupLegend':p[1]['groupLegendDetected']}
    if key==('nygaard','6'):return {'sharedThursdayDeadline':'Torsdag' in p[0]['explicitDeadlines'],'weekdayColumns':p[1]['weekdayBands']>0,'visualRegions':p[0]['visualBands']>0}
    if key==('nygaard','5'):return {'weekdayColumns':p[1]['weekdayBands']>0,'visualRegions':p[0]['visualBands']>0}
    return {'weekdayColumns':p[0]['weekdayBands']>0}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--pdf-dir',type=Path,help='Use local originals instead of network')
    parser.add_argument('--candidate-file',type=Path,help='Optional canonical candidate JSON with cases, not the golden itself')
    parser.add_argument('--output',type=Path,default=Path('quality-v50-report.json'))
    args=parser.parse_args()
    manifest=json.loads((ROOT/'tests/quality/w50-incident-sources.json').read_text())
    golden=json.loads((ROOT/'tests/quality/w50-golden-review.json').read_text())
    report={'version':1,'goldenStatus':golden['status'],'directProductionWrites':0,'modelCalls':0,'accuracyClaim':'none; literal anchors and layout checks are not semantic accuracy','cases':[]}
    totals=Counter(); started=time.perf_counter()
    for s in manifest['sources']:
        c={'school':s['school'],'grade':s['grade'],'sha256':s['sha256'],'state':'started'}
        start=time.perf_counter()
        try:
            ref=next(r for r in golden['cases'] if r['school']==s['school'] and r['grade']==s['grade'])
            if ref['sha256']!=s['sha256']:raise ValueError('reference_hash_mismatch')
            layout=layout_bytes(get_bytes(s,args.pdf_dir))
            if len(layout['pages'])!=s['pages'] or len(ref['pages'])!=s['pages']:raise ValueError('page_count_mismatch')
            c['layout']=layout_metrics(layout,ref);c['anchors']=anchors_for(c)
            totals.update(c['layout']['counts'])
            c['state']='completed'
        except Exception as e:
            c['state']='not_verified'
            c['error']=str(e) if isinstance(e,ValueError) and str(e) in ('untrusted_source','source_hash_mismatch','reference_hash_mismatch','page_count_mismatch','pdf_too_large','invalid_pdf','unsupported_pdf','page_size') else type(e).__name__
        c['elapsedMs']=round((time.perf_counter()-start)*1000)
        report['cases'].append(c)
    report['summary']={'completed':sum(c['state']=='completed' for c in report['cases']),'expected':len(manifest['sources']),'anchorsPassed':sum(v for c in report['cases'] for v in c.get('anchors',{}).values()),'anchorsTotal':sum(len(c.get('anchors',{})) for c in report['cases']),'elapsedMs':round((time.perf_counter()-started)*1000),**totals}
    report['state']='completed' if report['summary']['completed']==len(manifest['sources']) else 'incomplete'
    if args.candidate_file:
        candidate=json.loads(args.candidate_file.read_text())
        report['candidateEvaluation']=score_corpus(golden,candidate['cases'])
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'state':report['state'],'summary':report['summary'],'cases':[{'school':c['school'],'grade':c['grade'],'state':c['state'],'anchors':c.get('anchors',{}),'error':c.get('error')} for c in report['cases']]},ensure_ascii=False))
    return 0 if report['state']=='completed' and report['summary']['anchorsPassed']==report['summary']['anchorsTotal'] and totals['blankClassificationCorrect']==totals['pages'] and totals['tableDetectionErrors']==0 else 1

if __name__=='__main__':raise SystemExit(main())
