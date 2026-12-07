"""5.0.6 offline unified engine. Never publishes or reads reference answers."""
import copy
import hashlib
import json
import math
import re
import time
from collections import defaultdict
from datetime import date,timedelta
from quality_v50_layout import analyse,norm,DAYS
from quality_v50_homework import interpret as homework
from quality_v50_activities import interpret_activities
from quality_v50_packing import interpret_packing
from quality_v50_other import interpret_other

CATEGORIES={'homework','events','packing','notices','dayNotes','attendance','vocabulary','learningGoals','subjects','weekTheme','specialContent','optionalMission'}
SCOPE=('day','group','date','time','repeatDays','requirement','condition','subject','kind','scope','order','selection','occurrences','timesPerOccurrence','submissionDay','durationMin','durationMax','audience','standing','every','alternative','groupCoverage','listCategory','words')
def stable(value):return json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':'))
def digest(value):return hashlib.sha256(stable(value).encode()).hexdigest()
def identity(f):return stable([f['category'],norm(f['text']),{k:f.get(k) for k in SCOPE}])
def area(r):return max(0,r[2]-r[0])*max(0,r[3]-r[1])
def overlap(a,b):
    return max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))/max(1,min(area(a),area(b)))
def valid_region(r,p):
    return isinstance(r,list) and len(r)==4 and all(isinstance(v,(float,int)) and math.isfinite(v) for v in r) and area(r)>0 and -2<=r[0]<r[2]<=p['width']+2 and -2<=r[1]<r[3]<=p['height']+2
def source_index(layout):
    index={}
    for p in layout['pages']:
        n=p['page']
        for kind in ('words','lines','blocks','filledRegions','tables','visualRegions'):
            for x in p.get(kind,[]):
                if x.get('id'):index[(n,x['id'])]=x.get('box')
                if kind=='tables':
                    for cell in x['cells']:index[(n,cell['id'])]=cell['box']
    return index
def quote_status(f,p,index):
    q=norm(f.get('sourceQuote'))
    if not q:return 'unverified'
    # The module source IDs have suffixes describing subfacts. Resolve
    # longest exact source prefix, never an arbitrary substring.
    sid=f.get('sourceId','')
    matching=[(k,r) for (n,k),r in index.items() if n==p['page'] and (sid==k or sid.startswith(k+':'))]
    matching.sort(key=lambda x:len(x[0]),reverse=True)
    r=f['sourceRegion']
    # Homework IDs are hash-derived instead of layout IDs. Its bounding
    # region is checked directly against original lines, not against golden.
    ls=[l for l in p['lines'] if overlap(r,l['box'])>=.75]
    local=norm(' '.join(l['text'] for l in sorted(ls,key=lambda l:(round(l['box'][1]/3),l['box'][0]))))
    corpus=norm(' '.join(w['text'] for w in p['words']))
    contains=lambda t: (' '+q+' ') in (' '+t+' ')
    if contains(local):return 'region_text'
    if contains(corpus):return 'page_text_only'
    if matching:return 'geometry_only'
    return 'unverified'
def check_fields(f,p,year,week):
    errors=[]
    if f.get('category') not in CATEGORIES or not isinstance(f.get('text'),str) or not f['text'].strip():errors.append('invalid_category_or_text')
    if f.get('day') is not None and f['day'] not in DAYS:errors.append('invalid_day')
    if not isinstance(f.get('repeatDays',[]),list) or any(d not in DAYS for d in f.get('repeatDays',[])):errors.append('invalid_repeat_days')
    if f.get('group') is not None and (not isinstance(f['group'],str) or not f['group'].strip()):errors.append('invalid_group')
    if f.get('requirement') not in (None,'required','optional','recommended','requested'):errors.append('invalid_requirement')
    if f.get('selection')=='self_selected_days' and (f.get('day') is not None or f.get('repeatDays')):errors.append('self_selected_day_conflict')
    if f.get('date'):
        try:
            d=date.fromisoformat(f['date']);start=date.fromisocalendar(year,week,1)
            if f.get('day') and d.weekday()<5 and DAYS[d.weekday()]!=f['day']:errors.append('date_day_conflict')
            if f['category'] in ('events','homework','packing','attendance','dayNotes') and not start<=d<=start+timedelta(days=6):errors.append('outside_week_action')
        except (ValueError,TypeError):errors.append('invalid_date')
    if f.get('time') is not None:
        if not isinstance(f['time'],str) or not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d(?:[–-](?:[01]\d|2[0-3]):[0-5]\d)?',f['time']):errors.append('invalid_time')
        elif len(f['time'])>5 and f['time'][:5]>=f['time'][-5:]:errors.append('non_increasing_time')
    if f['category']=='attendance' and (not f.get('group') or not f.get('day') or not f.get('time')):errors.append('attendance_scope_missing')
    if f['category'] in ('homework','packing') and f.get('audience')=='parents':errors.append('parent_instruction_in_child_action')
    if p is None or p['state']=='blank':errors.append('invalid_source_page')
    elif not valid_region(f.get('sourceRegion'),p):errors.append('invalid_source_region')
    return errors
def evidence(f):
    return {'page':f['page'],'sourceId':f['sourceId'],'region':f['sourceRegion'],'sourceQuote':f.get('sourceQuote')}
def merge_candidates(layout,parts,year,week):
    pages={p['page']:p for p in layout['pages']};index=source_index(layout)
    out=[];quarantine=[];issues=[];audit=[];buckets=defaultdict(list)
    def issue(reason,facts=(),page=None,source=None,module=None,route='review'):
        ids=sorted(set(f['id'] for f in facts))
        k=digest([reason,ids,page,source,module])[:24]
        issues.append({'id':k,'reason':reason,'factIds':ids,'page':page,'sourceId':source,'module':module,'route':route})
    for module,part in parts.items():
        for q in part.get('pending',[]):
            reason=q.get('reason','module_pending')
            # Absence of a homework heading is not a verified omission,
            # but it remains a coverage question, not an automatic AI call.
            route='visual_review' if 'visual' in reason or 'rotated' in reason else 'coverage_review' if reason=='no_explicit_homework_section' else 'scope_review'
            issue(reason,page=q.get('page'),source=q.get('sourceId'),module=module,route=route)
        for raw in part['facts']:
            f=copy.deepcopy(raw);f['module']=module
            original_id=f.get('id')
            f['id']='v50_'+digest([layout['sha256'],module,original_id,f.get('page'),f.get('sourceRegion'),f.get('text'),{k:f.get(k) for k in SCOPE}])[:32]
            f['moduleFactId']=original_id
            p=pages.get(f.get('page'))
            errors=check_fields(f,p,year,week)
            if errors:
                quarantine.append(f)
                for e in errors:issue(e,[f],page=f.get('page'),source=f.get('sourceId'),module=module,route='blocked')
                continue
            f['sourceStatus']=quote_status(f,p,index)
            if f['sourceStatus']!='region_text':
                issue('source_'+f['sourceStatus'],[f],page=f['page'],source=f.get('sourceId'),module=module,route='source_review')
            if 'pending' in str(f.get('scopeMode','')):issue('candidate_visual_scope',[f],page=f['page'],source=f.get('sourceId'),module=module,route='visual_review')
            # Exact scope and exact text plus the same source region are
            # required to remove duplicates. Different times/conditions/
            # groups, unknown slots and different source occurrences survive.
            key=identity(f)
            same=next((a for a in buckets[key] if a['page']==f['page'] and overlap(a['sourceRegion'],f['sourceRegion'])>=.85 and norm(a.get('sourceQuote'))==norm(f.get('sourceQuote'))),None)
            if same:
                same.setdefault('additionalEvidence',[]).append(evidence(f))
                audit.append({'action':'merge_exact_same_source','retained':same['id'],'removed':f['id'],'reason':'identical_content_scope_and_source'})
                continue
            buckets[key].append(f);out.append(f)
    # Cross-category overlaps are not automatically duplicates: an activity,
    # its equipment instruction and a detailed notice can all be necessary.
    # Record only identical or contained source phrases with actual overlap.
    links=[]
    for i,a in enumerate(out):
        for b in out[i+1:]:
            if a['page']!=b['page'] or overlap(a['sourceRegion'],b['sourceRegion'])<.6:continue
            if a['category']==b['category']:
                if norm(a['text'])==norm(b['text']) and a.get('day')==b.get('day') and a.get('group')==b.get('group') and identity(a)!=identity(b):
                    issue('same_source_scope_conflict',[a,b],page=a['page'],route='scope_review')
                continue
            if a.get('day') and b.get('day') and a['day']!=b['day']:continue
            if a.get('group')!=b.get('group'):continue
            x,y=norm(a['sourceQuote']),norm(b['sourceQuote'])
            if not x or not y:continue
            if x==y or (len(min(x,y,key=len))>=18 and ((' '+x+' ') in (' '+y+' ') or (' '+y+' ') in (' '+x+' '))):
                links.append({'factIds':[a['id'],b['id']],'type':'shared_source','presentation':'review_before_collapsing'})
                if norm(a['text'])==norm(b['text']):
                    issue('cross_category_identity',[a,b],page=a['page'],route='classification_review')
    # Conflicting school times and requirement statuses remain visible
    # in candidates and are never silently resolved by priority.
    scoped=defaultdict(list)
    for f in out:
        if f.get('kind') in ('school_start','school_end'):
            scoped[('school_time',f['kind'],f.get('day'),f.get('group'))].append(f)
        if f['category']=='packing':
            scoped[('packing',norm(f['text']),f.get('day'),f.get('group'),tuple(f.get('repeatDays',[])))].append(f)
    for k,fs in scoped.items():
        field='time' if k[0]=='school_time' else 'requirement'
        if len(set(f.get(field) for f in fs))>1:issue('conflicting_'+field,fs,page=fs[0]['page'],route='scope_review')
    issues=list({x['id']:x for x in issues}.values())
    # AI routing is only a bounded proposal. No network, credentials or
    # model calls. Questions grouped by source page; blocked records never
    # become automatic corrections. All unprocessed issues remain visible.
    routes=defaultdict(list)
    for q in issues:
        if q['route'] in ('visual_review','scope_review','source_review','classification_review'):
            routes[q['page']].append(q['id'])
    eligible=[{'page':page,'issueIds':ids,'mode':'review_original_page','status':'not_executed'} for page,ids in sorted(routes.items(),key=lambda x:x[0] or 0) if page in pages and pages[page]['state']!='blank']
    return {'facts':out,'quarantined':quarantine,'issues':issues,'links':links,'audit':audit,'fallback':{'status':'proposal_only','maxPages':4,'maxModelCalls':4,'maxOutputTokensPerCall':2000,'jobs':eligible[:4],'deferredIssueIds':[i for j in eligible[4:] for i in j['issueIds']],'modelCalls':0},'publicationAllowed':False}
def interpret(data,year,week):
    date.fromisocalendar(year,week,1)
    start=time.monotonic();layout=analyse(data)
    hw=homework(data)
    if hw['sha256']!=layout['sha256']:raise ValueError('extractor source mismatch')
    parts={'homework':hw,'activities':interpret_activities(layout,year,week),'packing':interpret_packing(layout,year,week),'other':interpret_other(layout,year,week)}
    merged=merge_candidates(layout,parts,year,week)
    # Track every input candidate, including a merged or quarantined record.
    # This is an invariant, independent of the W50 reference corpus.
    input_count=sum(len(v['facts']) for v in parts.values())
    accounted=len(merged['facts'])+len(merged['quarantined'])+len(merged['audit'])
    if input_count!=accounted:raise ValueError('unaccounted candidate')
    if len({f['id'] for f in merged['facts']})!=len(merged['facts']):raise ValueError('duplicate unified fact id')
    merged['accounting']={'input':input_count,'retained':len(merged['facts']),'quarantined':len(merged['quarantined']),'merged':len(merged['audit']),'complete':True}
    return {'schemaVersion':1,'engineVersion':'5.0.6','sha256':layout['sha256'],'year':year,'week':week,'status':'candidate_only','pages':len(layout['pages']),'moduleCounts':{k:len(v['facts']) for k,v in parts.items()},'productionWrites':0,'modelCalls':0,'seconds':round(time.monotonic()-start,3),**merged}
