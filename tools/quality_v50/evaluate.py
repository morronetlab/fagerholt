"""Conservative exact fact evaluation, not an AI judge or certified semantic scorer."""
import re
import unicodedata
from collections import Counter

def norm(text):
    return ' '.join(re.findall(r'[\w]+',unicodedata.normalize('NFKC',str(text or '')).casefold()))

def bucket(f):
    return 'timetable' if f.get('kind') in ('timetable','timetable_reference','school_start','school_end') else 'practical'

def key(f):
    if f.get('category')=='vocabulary' and isinstance(f.get('words'),list):
        # Keep each translation pair together.
        return tuple(sorted(norm(x) for x in f['words']))
    return norm(f.get('text'))

def category_match(ref,pred):
    return pred.get('category') in (ref.get('category'),ref.get('allowedCategory')) and bool(pred.get('category'))

def scope_errors(ref,pred):
    fields=('day','group','time','date','subject','requirement','scope','condition','audience','selection','occurrences','timesPerOccurrence','submissionDay','order','every','durationMin','durationMax','standing')
    mismatches=[]
    for f in fields:
        a,b=ref.get(f),pred.get(f)
        if a is None and b is None: continue
        if norm(a)!=norm(b): mismatches.append(f)
    if sorted(ref.get('repeatDays') or [])!=sorted(pred.get('repeatDays') or []): mismatches.append('repeatDays')
    if ref.get('page')!=pred.get('page'): mismatches.append('page')
    return mismatches

def score_case(reference,candidate):
    if any(reference.get(k)!=candidate.get(k) for k in ('school','grade','sha256')):
        raise ValueError('candidate_source_mismatch')
    refs=reference.get('facts',[]); preds=candidate.get('facts',[])
    if not isinstance(preds,list) or len(preds)>2000: raise ValueError('invalid_candidate')
    if any(not isinstance(p,dict) or not p.get('category') or not p.get('text') or not isinstance(p.get('id'),str) for p in preds): raise ValueError('invalid_fact')
    if len(set(p['id'] for p in preds))!=len(preds): raise ValueError('duplicate_candidate_ids')
    # No gold labels used by parser. One-to-one exact matches only.
    used=set(); results=[]; unmatched=[]
    for ref in refs:
        options=[(i,p) for i,p in enumerate(preds) if i not in used and bucket(ref)==bucket(p) and category_match(ref,p) and key(ref)==key(p)]
        exact=next(((i,p) for i,p in options if not scope_errors(ref,p)),None)
        if exact:
            used.add(exact[0]); results.append({'referenceId':ref['id'],'candidateId':exact[1]['id'],'bucket':bucket(ref),'status':'exact'})
        else: unmatched.append(ref)
    for ref in unmatched:
        options=[(i,p) for i,p in enumerate(preds) if i not in used and bucket(ref)==bucket(p) and category_match(ref,p) and key(ref)==key(p)]
        if len(options)==1:
            i,p=options[0];used.add(i)
            results.append({'referenceId':ref['id'],'candidateId':p['id'],'bucket':bucket(ref),'status':'scope_mismatch','fields':scope_errors(ref,p)})
        else:
            # Paraphrases, split/merged rows and ambiguous identities require adjudication.
            results.append({'referenceId':ref['id'],'bucket':bucket(ref),'status':'unmatched_reference_review'})
    extras=[]
    for i,p in enumerate(preds):
        if i in used: continue
        duplicate=any(bucket(p)==bucket(q) and p.get('category')==q.get('category') and key(p)==key(q) and not scope_errors(q,p) for j,q in enumerate(preds) if j in used)
        extras.append({'candidateId':p['id'],'bucket':bucket(p),'status':'duplicate_candidate' if duplicate else 'unmatched_candidate_review'})
    summary={}
    for b in ('practical','timetable'):
        rows=[r for r in results if r['bucket']==b]; extra=[r for r in extras if r['bucket']==b]
        counts=Counter(r['status'] for r in rows+extra)
        summary[b]={'expected':len(rows),'candidate':sum(bucket(p)==b for p in preds),'exact':counts['exact'],'scopeMismatch':counts['scope_mismatch'],'unmatchedReferenceReview':counts['unmatched_reference_review'],'duplicateCandidate':counts['duplicate_candidate'],'unmatchedCandidateReview':counts['unmatched_candidate_review'],'exactMatchRate':round(counts['exact']/len(rows),4) if rows else None}
    return {'school':reference['school'],'grade':reference['grade'],'sha256':reference['sha256'],'summary':summary,'referenceResults':results,'candidateExtras':extras,'semanticAccuracyVerified':False}

def score_corpus(golden,candidates):
    if not isinstance(candidates,list):raise ValueError('candidate_cases_required')
    ids=[(c.get('school'),c.get('grade')) for c in candidates]
    if len(set(ids))!=len(ids):raise ValueError('duplicate_candidate_cases')
    expected={(r['school'],r['grade']) for r in golden['cases']}
    if set(ids)!=expected:raise ValueError('candidate_case_coverage_mismatch')
    results=[score_case(r,next(c for c in candidates if (c['school'],c['grade'])==(r['school'],r['grade']))) for r in golden['cases']]
    return {'goldenStatus':golden['status'],'semanticAccuracyVerified':False,'cases':results}
