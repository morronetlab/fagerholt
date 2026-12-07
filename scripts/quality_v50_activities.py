"""5.0.4 offline activities; no golden access or production imports."""
import re
from datetime import date, timedelta
from quality_v50_layout import norm, DAY, DAYS, identifier

DAY_RE = re.compile(r'\b(mandag|tirsdag|onsdag|torsdag|fredag)(?:er|en)?\b',re.I)
CLOCK = re.compile(r'\b([01]?\d|2[0-3])[:.]([0-5]\d)\b')
RANGE = re.compile(r'\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*[-–]\s*([01]?\d|2[0-3])[:.]([0-5]\d)\b')
SHORT_RANGE = re.compile(r'\bkl\.?\s*([01]?\d|2[0-3])\s*[-–]\s*([01]?\d|2[0-3])\b',re.I)
DATE_RE = re.compile(r'\b(\d{1,2})\.\s*(januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember|des)\b',re.I)
MONTHS={m:i for i,m in enumerate('januar februar mars april mai juni juli august september oktober november desember'.split(),1)}
MONTHS['des']=12
EVENT = re.compile(r'\b(?:juleverksted|nissefest|julefrokost|julegrøt|rød dag|tur til|markere lucia|luciamarkering|ukas test|leksehjelp|øve til julespill(?:et)?|adventsamlinger|glossary test|julefilm|juleavslutning|julegudstjeneste|fellessamling)\b',re.I)
PAST = re.compile(r'\b(?:forrige|gjennomført|hadde|var på|har hatt|god innsats)\b',re.I)
FOOTER = re.compile(r'^(?:slutt\b|ferdig\b|skolestart\b|kl\.?\s*\d|venstre kolonne|høyre kolonne|god helg|kontakt|lekser\b|ukelekse\b)',re.I)
def clean(s):return ' '.join(str(s or '').split())
def weekdays(s):return list(dict.fromkeys(DAY[m.lower()] for m in DAY_RE.findall(s)))
def clock(s):
    s=clean(s)
    r=RANGE.search(s)
    if r:return f'{int(r[1]):02}:{r[2]}–{int(r[3]):02}:{r[4]}'
    r=SHORT_RANGE.search(s)
    if r:return f'{int(r[1]):02}:00–{int(r[2]):02}:00'
    r=CLOCK.search(s)
    if r:return f'{int(r[1]):02}:{r[2]}'
    if re.fullmatch(r'\d{4}',s) and int(s[:2])<24 and int(s[2:])<60:return s[:2]+':'+s[2:]
    return None
def date_scope(text,year,week):
    m=DATE_RE.search(text)
    if not m:return None,None,None
    start=date.fromisocalendar(year,week,1)
    month=MONTHS[m[2].lower()]
    choices=[]
    for y in (start.year-1,start.year,start.year+1):
        try:choices.append(date(y,month,int(m[1])))
        except ValueError:pass
    if not choices:return None,None,'invalid_date'
    d=min(choices,key=lambda x:abs((x-start).days))
    if abs((d-start).days)>180:return None,None,'ambiguous_date'
    return d.isoformat(),DAYS[d.weekday()] if d.weekday()<5 else None,'current' if start<=d<=start+timedelta(days=6) else 'future' if d>start else 'past'
def make_fact(layout,page,category,text,source,region,**attrs):
    return {'id':identifier(layout['sha256'],page,category,source),'category':category,'page':page,'text':clean(text),'sourceQuote':clean(attrs.pop('sourceQuote',text)),'sourceId':source,'sourceRegion':region,'day':None,'group':None,**attrs}
def deduplicate(facts):
    # Only exact identity + identical scope; keep repeated lessons in separate
    # slots, unknown times and different group/requirement scopes distinct.
    seen={};out=[]
    for f in facts:
        key=(f['category'],f.get('kind'),norm(f['text']),f.get('day'),f.get('group'),f.get('date'),f.get('time'),f.get('requirement'),tuple(f.get('repeatDays',[])),f.get('condition'),f.get('order'),f.get('standing'),f.get('alternative'))
        # Timetable occurrences without a clock/order cannot be safely merged.
        if f.get('kind')=='timetable' and f.get('time') is None and f.get('order') is None:key+= (f['sourceId'],)
        if key in seen:
            seen[key].setdefault('additionalEvidence',[]).append({'page':f['page'],'sourceId':f['sourceId'],'region':f['sourceRegion']});continue
        seen[key]=f;out.append(f)
    return out
def table_events(layout,page):
    result=[];pending=[];n=page['page']
    for table in page['tables']:
        cells=table['cells'];headers=[]
        for c in cells:
            if norm(c['text']) in DAY:headers.append(c)
        for row in sorted({c['row'] for c in headers}):
            hs=sorted([c for c in headers if c['row']==row],key=lambda c:c['box'][0])
            if len(hs)!=5 or [DAY[norm(c['text'])] for c in hs]!=DAYS:continue
            left=hs[0]['box'][0];bottom=table['box'][3]
            # Stop at an explicit homework heading, never treat homework grid as timetable.
            ends=[c['box'][1] for c in cells if c['row']>row and re.match(r'^(?:lekser|ukelekse)\s*:',c['text'],re.I)]
            if ends:bottom=min(bottom,min(ends))
            timed=any(clock(c['text']) for c in cells if c['box'][2]<=left+2 and c['row']>row)
            # A compact daily overview with end-time labels in each column
            # is not the same as a full recurring timetable. Preserve its
            # explicit practical activities separately.
            compact=not timed and sum(any(c['row']>row and c['box'][0]>=h['box'][0]-2 and c['box'][2]<=h['box'][2]+2 and re.search(r'\bslutt\s*:?\s*\d',c['text'],re.I) and c['box'][1]<bottom for c in cells) for h in hs)>=4
            for h in hs:
                day=DAY[norm(h['text'])];x0,y0,x1,y1=h['box']
                cs=[c for c in cells if c['row']>row and c['box'][1]<bottom-1 and c['box'][0]>=x0-2 and c['box'][2]<=x1+2 and clean(c['text'])]
                order=0
                for c in sorted(cs,key=lambda c:(c['box'][1],c['box'][0])):
                    raw=c['text'];lines=[clean(x) for x in raw.splitlines() if clean(x)]
                    if not lines or FOOTER.match(lines[0]):continue
                    group=None
                    if page['groupLegendAB']:
                        pair=[p for p in cs if p['row']==c['row'] and p['id']!=c['id'] and abs(p['box'][1]-c['box'][1])<2 and abs(p['box'][3]-c['box'][3])<2]
                        if len(pair)==1:
                            a,b=sorted([c,pair[0]],key=lambda p:p['box'][0])
                            if abs(a['box'][0]-x0)<2 and abs(b['box'][2]-x1)<2 and abs(a['box'][2]-b['box'][0])<2:group='A' if a['id']==c['id'] else 'B'
                        if group is None and c['box'][2]-c['box'][0]<(x1-x0)*.75:
                            pending.append({'page':n,'sourceId':c['id'],'reason':'ambiguous_group_cell'});continue
                    if timed:
                        tc=[t for t in cells if t['box'][2]<=left+2 and t['box'][1]<=c['box'][1]+2 and t['box'][3]>c['box'][1]+1 and clock(t['text'])]
                        tm=clock(tc[0]['text']) if len(tc)==1 else None
                        prev=result[-1] if result else None
                        if prev and prev.get('kind')=='timetable' and prev['page']==n and prev['day']==day and prev.get('group')==group and prev.get('time') and (tm is None or tm==prev['time']):
                            pr=prev['sourceRegion'];cr=c['box']
                            same_column=abs(pr[0]-cr[0])<=2 and abs(pr[2]-cr[2])<=2 and abs(pr[3]-cr[1])<=2
                            continuation=re.search(r'\b(?:og|med|til|i|på|eller)\s*$',prev['text'],re.I) or (norm(prev['text'])=='spising' and norm(raw)=='friminutt')
                            if same_column and continuation:
                                # Adjacent fragments of one interval, not new
                                # activities or a new invented time.
                                prev['text']=clean(prev['text']+' '+raw)
                                prev['sourceQuote']=clean(prev['sourceQuote']+' '+raw)
                                prev['sourceRegion']=[min(pr[0],cr[0]),pr[1],max(pr[2],cr[2]),cr[3]]
                                prev.setdefault('additionalEvidence',[]).append({'page':n,'sourceId':c['id'],'region':cr,'sourceQuote':clean(raw)})
                                continue
                        if tm is None:pending.append({'page':n,'sourceId':c['id'],'reason':'unknown_slot_time'})
                        result.append(make_fact(layout,n,'events',raw,c['id'],c['box'],day=day,group=group,time=tm,kind='timetable'))
                    elif compact:
                        # Separate capitalized labels; preserve lower-case
                        # wrapped continuations. Strip only explicit gear cue
                        # from event label, retaining source quote intact.
                        labels=[]
                        for line in lines:
                            if FOOTER.match(line):break
                            if labels and (line[0].islower() or labels[-1].endswith((' og',' -','/'))):
                                labels[-1]+=' '+line
                            else:labels.append(line)
                        for i,label in enumerate(labels):
                            name=re.split(r'\s*[-–]\s*husk\b',label,maxsplit=1,flags=re.I)[0].strip()
                            if name:
                                result.append(make_fact(layout,n,'events',name,c['id']+':'+str(i),c['box'],sourceQuote=label,day=day,time=clock(label),kind='practical',scopeMode='compact_day_overview'))
                    else:
                        # Short un-timed columns can have one line per lesson or
                        # wrapped prose. Split only for compact label lists.
                        labels=lines if len(lines)>=5 and all(len(s)<32 for s in lines) else [clean(' '.join(s for s in lines if not FOOTER.match(s)))]
                        for i,label in enumerate(labels):
                            if not label:continue
                            order+=1
                            result.append(make_fact(layout,n,'events',label,c['id']+':'+str(i),c['box'],day=day,group=group,time=clock(label) if re.search(r'\bkl\b',label,re.I) else None,kind='timetable',order=order))
            if not result:pending.append({'page':n,'reason':'empty_timetable_candidates'})
    return result,pending
def explicit_event_sequence(layout,p,edges,step,rows,facts):
    """Use an actual filled cell to distinguish explicitly timed events
    from following activities with no specified clock. Never fill gaps."""
    out=list(facts)
    used=set()
    for r in p.get('filledRegions',[]):
        x0,y0,x1,y1=r['box']
        if x1-x0<step*.75 or y0<rows[0][0]-40 or y1>rows[-1][1]+40:continue
        cols=[j for j in range(5) if edges[j]-12<=x0 and x1<=edges[j+1]+12 and edges[j]<(x0+x1)/2<edges[j+1]]
        if len(cols)!=1:continue
        day=DAYS[cols[0]]
        lines=[l for l in p['lines'] if x0-1<=l['box'][0] and l['box'][2]<=x1+1 and y0-1<=l['box'][1] and l['box'][3]<=y1+1]
        lines.sort(key=lambda l:(l['box'][1],l['box'][0]))
        groups=[]
        for l in lines:
            if not groups or l['box'][1]-groups[-1][-1]['box'][3]>.55*max(1,l['box'][3]-l['box'][1]):
                groups.append([l])
            else:groups[-1].append(l)
        labels=[clean(' '.join(l['text'] for l in g)) for g in groups]
        if len(labels)<2 or not re.search(r'\bkl\.?\s*\d',labels[0],re.I) or not clock(labels[0]):continue
        if not re.search(r'\b(?:grøt|julegrøt|julefilm|film|tur|verksted|samling|friminutt|test)\b',labels[0],re.I):continue
        if any(not s or len(s)>100 or FOOTER.match(s) for s in labels[1:]):continue
        if any(not re.search(r'\b(?:friminutt|film|julefilm|samling|verksted|tur|test)\b',s,re.I) for s in labels[1:]):continue
        if any(l['id'] in used for g in groups for l in g):continue
        affected=[f for f in out if f['day']==day and x0-2<=f['sourceRegion'][0] and f['sourceRegion'][2]<=x1+2 and y0-2<=f['sourceRegion'][1] and f['sourceRegion'][3]<=y1+2]
        if not affected:continue
        out=[f for f in out if f not in affected]
        for i,(g,label) in enumerate(zip(groups,labels)):
            name=re.sub(r'^\s*\+\s*','',label)
            region=[min(l['box'][0] for l in g),min(l['box'][1] for l in g),max(l['box'][2] for l in g),max(l['box'][3] for l in g)]
            tm=clock(name) if re.search(r'\bkl\.?\s*\d',name,re.I) else None
            out.append(make_fact(layout,p['page'],'events',name,r['id']+f':sequence:{i}',region,sourceQuote=label,day=day,time=tm,kind='timetable',scopeMode='explicit_event_sequence',additionalEvidence=[{'page':p['page'],'sourceId':r['id'],'region':r['box']}]))
            used.update(l['id'] for l in g)
    return out

def timed_band_fallback(layout,p):
    """Recover explicit timed rows even if table finder splits the header
    and body. Strict five-day band + left time column; never infer groups."""
    if p['groupLegendAB']:return [],[]
    words={w['id']:w for w in p['words']}
    bands=[b for b in p['weekdayBands'] if b['days']==DAYS]
    candidates=[]
    for band in bands:
        hs=[words[x] for x in band['wordIds']]
        centers=[(w['box'][0]+w['box'][2])/2 for w in hs]
        step=min(b-a for a,b in zip(centers,centers[1:]))
        if step<30:continue
        left=centers[0]-step*.5;edges=[left]+[(a+b)/2 for a,b in zip(centers,centers[1:])]+[centers[-1]+step*.5]
        top=max(w['box'][3] for w in hs)
        ls=sorted([l for l in p['lines'] if l['box'][0]<left-5 and l['box'][1]>top and l['box'][2]<=left+2 and clock(l['text'])],key=lambda l:l['box'][1])
        rows=[];i=0
        while i<len(ls):
            a=ls[i];t=clean(a['text']);tm=clock(t);end=a['box'][3]
            if '–' not in tm and re.search(r'[-–]\s*$',t) and i+1<len(ls):
                b=ls[i+1];bt=clean(b['text']);gap=b['box'][1]-a['box'][3]
                if re.fullmatch(r'\d{1,2}[:.]\d{2}',bt) and -2<=gap<=30:
                    tm+='–'+clock(bt);end=b['box'][3];i+=1
            if '–' in tm:rows.append((a['box'][1],end,tm,a['id']))
            i+=1
        if len(rows)<3:continue
        facts=[]
        for y0,y1,tm,rowid in rows:
            for j,d in enumerate(DAYS):
                # Use line centers; require actual geometry near time labels.
                # A broad prose region or inferred blank/merged cell is not an event.
                ls=[l for l in p['lines'] if y0-5<=(l['box'][1]+l['box'][3])/2<=y1+5 and edges[j]<=(l['box'][0]+l['box'][2])/2<edges[j+1] and max(0,min(l['box'][2],edges[j+1])-max(l['box'][0],edges[j]))>=.60*(l['box'][2]-l['box'][0])]
                ls.sort(key=lambda l:(l['box'][1],l['box'][0]))
                if not ls:continue
                label=clean(' '.join(l['text'] for l in ls))
                if not label or FOOTER.match(label):continue
                # Special events stay reviewable separately; a physical cell
                # still records only its explicit row, not an inferred merged span.
                region=[min(l['box'][0] for l in ls),min(l['box'][1] for l in ls),max(l['box'][2] for l in ls),max(l['box'][3] for l in ls)]
                facts.append(make_fact(layout,p['page'],'events',label,rowid+':'+str(j),region,day=d,time=tm,kind='timetable',scopeMode='timed_band_candidate'))
        if facts:candidates.append(explicit_event_sequence(layout,p,edges,step,rows,facts))
    if len(candidates)!=1:return [],[{'page':p['page'],'reason':'ambiguous_timed_band'}] if candidates else []
    return candidates[0],[{'page':p['page'],'reason':'timed_band_merged_cells_review'}]

def practical_events(layout,page,year,week):
    facts=[];pending=[];n=page['page']
    for block in page['blocks']:
        # Paragraph line wrapping is preserved by layout, not page-wide joins.
        raw=clean(block['text'])
        if not raw or PAST.search(raw) and not re.search(r'\bskal\b',raw,re.I):continue
        # Sentence boundaries after lowercase/word punctuation; avoid dates,
        # abbreviations and decimals. Only explicit day or daily recurrence.
        sentences=re.split(r'(?<=[!?])\s+|(?<=[a-zæøå])\.\s+(?=[A-ZÆØÅ])',raw)
        for i,s in enumerate(sentences):
            s=clean(s);m=EVENT.search(s)
            if not m or PAST.search(s):continue
            ds=weekdays(s);dt,dd,scope=date_scope(s,year,week)
            if scope in ('future','past','invalid_date','ambiguous_date'):continue
            if dd and ds and dd not in ds:
                pending.append({'page':n,'sourceId':block['id'],'reason':'date_day_conflict'});continue
            if dd:ds=[dd]
            if not ds and not re.search(r'\b(?:daglige|hver dag)\b',s,re.I):continue
            if len(ds)>1 and not re.search(r'\bleksehjelp\b',s,re.I):
                pending.append({'page':n,'sourceId':block['id'],'reason':'multiple_days_in_event'});continue
            if re.search(r'\b(?:gruppe|klasse)\s+[a-z0-9]+\b',s,re.I):
                pending.append({'page':n,'sourceId':block['id'],'reason':'group_event_requires_review'});continue
            # A time in the next sentence can describe the same activity,
            # but only when explicitly introduced as its continuation.
            evidence=s
            tm=clock(s)
            if tm is None and i+1<len(sentences):
                follow=clean(sentences[i+1])
                if re.match(r'^(?:Det blir|Vi skal ha|Aktivitetene (?:varer|foregår))\b',follow,re.I) and not EVENT.search(follow) and not weekdays(follow) and not DATE_RE.search(follow) and re.search(r'\bkl\.?\s*\d',follow,re.I):
                    tm=clock(follow);evidence+=' '+follow
            name=clean(m.group())
            # Keep the source expression of an event, including its destination
            # when it is an explicit "tur til" or rehearsal instruction.
            if re.match(r'^(?:tur til|øve til julespill)',name,re.I):
                name=clean(s[m.start():].rstrip('.!'))
            if name.casefold()=='markere lucia':
                name='Luciamarkering'
            for j,d in enumerate(ds or [None]):
                extra={'repeatDays':DAYS.copy()} if d is None else {}
                if dt:extra['date']=dt
                if re.search(r'\bpåmeldt\b',s,re.I):extra['condition']='påmeldt'
                facts.append(make_fact(layout,n,'events',name,block['id']+f':event:{i}:{j}',block['box'],sourceQuote=evidence,day=d,time=tm,kind='practical',scopeMode='explicit_narrative',**extra))
    # Dated rows in a future-events table can supply the exact date
    # for a current-week activity. Never emit events in a different week.
    for table in page['tables']:
        cells=table['cells']
        for row in sorted({c['row'] for c in cells}):
            line=sorted([c for c in cells if c['row']==row and clean(c['text'])],key=lambda c:c['column'])
            if len(line)!=2:continue
            left,right=line
            if not DATE_RE.search(left['text']) or not re.fullmatch(r'(?:\w+\s+)?\d{1,2}\.\s*(?:januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember|des)\.?',clean(left['text']),re.I):continue
            dt,dd,scope=date_scope(left['text'],year,week)
            m=EVENT.search(right['text'])
            if scope!='current' or not dd or not m:continue
            facts.append(make_fact(layout,n,'events',m.group(),right['id']+':dated_event',right['box'],sourceQuote=right['text'],day=dd,date=dt,time=None,kind='practical',scopeMode='dated_row',additionalEvidence=[{'page':n,'sourceId':left['id'],'region':left['box'],'sourceQuote':clean(left['text'])}]))
    # A test explicitly written in a homework day column is an activity,
    # not itself a homework assignment. Only use the physical day header.
    for table in page['tables']:
        cells=table['cells']
        for h in cells:
            first=clean(h['text'].splitlines()[0]) if h['text'].strip() else ''
            dm=re.match(r'^lekser til\s+(\w+)\b',first,re.I)
            if not dm or dm[1].lower() not in DAY:continue
            peers=[c for c in cells if c['row']==h['row'] and re.match(r'^lekser til\s+\w+',clean(c['text']),re.I)]
            if len(peers)<4:continue
            day=DAY[dm[1].lower()]
            x0,y0,x1,y1=h['box']
            below=[c for c in cells if c['row']>h['row'] and c['box'][0]>=x0-2 and c['box'][2]<=x1+2]
            for cell in [h]+below:
                mt=re.search(r'\bGlossary test today!',clean(cell['text']),re.I)
                if mt:facts.append(make_fact(layout,n,'events','Glossary test',cell['id']+':test',cell['box'],sourceQuote=mt.group(),day=day,time=None,kind='practical',scopeMode='explicit_day_test'))
    return facts,pending
def interpret_activities(layout,year,week):
    facts=[];pending=[]
    for p in layout['pages']:
        if p['state']=='blank':continue
        if p['requiresVisualReview']:pending.append({'page':p['page'],'reason':'visual_section_review'})
        if p['rotation']:continue
        f,q=table_events(layout,p);facts.extend(f);pending.extend(q)
        if not f:
            f,q=timed_band_fallback(layout,p);facts.extend(f);pending.extend(q)
        f,q=practical_events(layout,p,year,week);facts.extend(f);pending.extend(q)
    from quality_v50_reconcile import reconcile_activities
    return {'facts':reconcile_activities(deduplicate(facts),pending),'pending':pending}
