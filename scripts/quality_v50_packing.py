"""Conservative packing candidates from explicit instructions, not generic nouns."""
import re
from quality_v50_activities import clean, weekdays, date_scope, make_fact, deduplicate
from quality_v50_layout import DAYS, DAY, DUE, norm

# Generic equipment vocabulary; an item alone is not an instruction.
ITEMS=[
 ('handlenett eller pose',r'\bhandlenett\s+eller\s+pose\b',True),
 ('vinterbukse/jakke/dress',r'\bvinterbukse\s*/\s*jakke\s*/\s*dress\b',True),
 ('lesebøker som skal leveres på biblioteket',r'\blesebøker\s+som\s+skal\s+leveres\s+på\s+biblioteket\b',False),
 ('hvit overdel',r'\bhvit\s+overdel\b',False),
 ('én matvare per elev',r'\b(?:én|en|1)\s+matvare\s+hver\b',False),
 ('godt med tøy',r'\bgodt\s+med\s+tøy\b',False),
 ('vanlig niste',r'\bvanlig\s+niste\b',False),
 ('gymtøy',r'\bgymtøy\b',False),('gymsko',r'\bgymsko\b',False),
 ('innesko',r'\binnesko\b',False),('skiftetøy',r'\bskiftetøy\b',False),
 ('regntøy',r'\bregntøy\b',False),('nisselue',r'\bnisselue\b',False),
 ('kakao',r'\bkakao\b',False),('kjeks',r'\bkjeks\b',False),
 ('refleks',r'\brefleks\b',False),('postmappe',r'\bpostmapp(?:e|en|a)\b',False),
 ('rekvisitter',r'\brekvisitter\b',False),
 ('matpakke',r'\bmatpakke\b',False),('drikkeflaske',r'\bdrikkeflaske\b',False),
 ('badetøy',r'\bbadetøy\b',False),('håndkle',r'\bhåndkle\b',False),
 ('sykkelhjelm',r'\bsykkelhjelm\b',False),
]
CUE=re.compile(r'\b(?:ta med|tar med|ha med|ha gjerne med|ha på|ha\s+(?:skiftetøy|gymtøy|gymsko|innesko|hvit overdel|vinterbukse)|husk|lurt å bruke|fint om|gøy hvis|tar den på|skal ligge i sekken)\b',re.I)
NEG=re.compile(r'\b(?:ikke ta med|ikke ha med|skal ligge igjen hjemme|trenger ikke|ikke nødvendig|skal ikke ha med|unngå)\b',re.I)
PARENT=re.compile(r'\b(?:foreldre|foresatte|dere hjemme)\b.{0,120}\b(?:bake|lage|kjøpe|betale)\b',re.I)
def requirement(s):
    if re.search(r'\b(?:gøy hvis|om du vil|kan gjerne|hvis du har|kan ha med)\b',s,re.I):return 'optional'
    if re.search(r'\b(?:fint om|lurt å|ha gjerne med)\b',s,re.I):return 'recommended'
    if re.search(r'\b(?:rekvisitter|vi trenger)\b',s,re.I):return 'requested'
    return 'required'
def packing_units(page):
    # Explicit weekday headers scope following physical cells (including
    # homework columns). Exclude long prose cells that contain other columns.
    claimed=set();units=[]
    for table in page['tables']:
        cells=table['cells']
        for h in cells:
            first=h['text'].splitlines()[0].strip() if h['text'].strip() else ''
            m=DUE.match(first)
            day=DAY.get(norm(first)) or (DAY.get(m[1].casefold()) if m else None)
            if not day:continue
            peers=[c for c in cells if c['row']==h['row'] and (norm(c['text'].split('\n')[0]) in DAY or DUE.match(c['text'].split('\n')[0]))]
            if len(peers)<4:continue
            x0,y0,x1,y1=h['box']
            if '\n' in h['text']:
                units.append((h['id'],h['box'],h['text'].split('\n',1)[1],day,None,False));claimed.add(h['id'])
            bottom=table['box'][3]
            stop=[c['box'][1] for c in cells if c['row']>h['row'] and c['box'][1]>=y1-1 and c['box'][0]<=x0+2 and c['box'][2]>x1+4 and c['text'].strip()]
            if stop:bottom=min(bottom,min(stop))
            for c in cells:
                if c['row']<=h['row'] or not c['text'].strip() or c['box'][1]>=bottom-1 or c['box'][0]<x0-2 or c['box'][2]>x1+2:continue
                if c['id'] in claimed:continue
                group=None
                if page['groupLegendAB'] and c['box'][2]-c['box'][0]<(x1-x0)*.75:
                    # No safe group assignment for a bare half-cell instruction.
                    units.append((c['id'],c['box'],c['text'],day,None,True));claimed.add(c['id']);continue
                units.append((c['id'],c['box'],c['text'],day,group,False));claimed.add(c['id'])
    # Narrative paragraphs only when not physically inside a claimed cell.
    regions=[b for _,b,_,_,_,_ in units]
    # A clearly labelled equipment list may distribute the instruction over
    # a heading and several separately positioned bullet blocks.
    list_headers=[b for b in page['blocks'] if re.search(r'\b(?:viktig at .+ har med|må ha med|husk å ta med)\s*:\s*
        x0,y0,x1,y1=b['box']
        if any(r[0]-2<=x0 and r[1]-2<=y0 and r[2]+2>=x1 and r[3]+2>=y1 for r in regions):continue
        raw=b['text']
        if re.match(r'^\s*[•\-]\s*',raw) and any(0<=y0-h['box'][3]<=65 and h['box'][0]<=x0<=h['box'][0]+65 for h in list_headers):
            raw='Husk å ta med '+re.sub(r'^\s*[•\-]\s*','',raw)
        units.append((b['id'],b['box'],raw,None,None,False))
    return units
def interpret_packing(layout,year,week):
    facts=[];pending=[]
    for p in layout['pages']:
        if p['state']=='blank' or p['rotation']:continue
        for source,region,raw,inherited,group,ambiguous in packing_units(p):
            raw=clean(raw)
            if not raw:continue
            sentences=re.split(r'(?<=[!?])\s+|(?<=[a-zæøå])\.\s+(?=[A-ZÆØÅ])',raw)
            context=inherited
            for i,s in enumerate(sentences):
                ds=weekdays(s);dt,dd,scope=date_scope(s,year,week)
                if scope in ('future','past','invalid_date','ambiguous_date'):
                    context=None;continue
                if dd and ds and dd not in ds:
                    pending.append({'page':p['page'],'sourceId':source,'reason':'date_day_conflict'});context=None;continue
                if dd:ds=[dd]
                if len(ds)==1:context=ds[0]
                elif len(ds)>1:context=None
                if NEG.search(s) or PARENT.search(s):continue
                matches=[(label,m,alt) for label,pattern,alt in ITEMS if (m:=re.search(pattern,s,re.I))]
                if not matches:continue
                # A bare noun may be equipment but is not sufficient evidence.
                if not CUE.search(s):
                    pending.append({'page':p['page'],'sourceId':source,'reason':'equipment_without_instruction'});continue
                if ambiguous or re.search(r'\b(?:gruppe|klasse)\s+[a-z0-9]+\b',s,re.I):
                    pending.append({'page':p['page'],'sourceId':source,'reason':'packing_group_scope_review'});continue
                # Do not inherit a day from a distant paragraph or force a
                # standing instruction onto the closest day in the narrative.
                every=bool(re.search(r'\b(?:hver dag|daglig)\b',s,re.I))
                standing=bool(re.search(r'\b(?:på skolen|skiftetøy|vinterbukse|regntøy)\b',s,re.I) and not ds and not inherited and not every)
                days=[None] if every or standing else ds or [context]
                req=requirement(s)
                for j,(label,m,alt) in enumerate(matches):
                    extra={}
                    if every:extra.update(every=True,repeatDays=DAYS.copy())
                    if standing:extra['standing']=True
                    if alt or label=='nisselue' and re.search(r'\be\.l\b|\beller\b|\bgøy hvis\b',s,re.I) or label=='hvit overdel' and re.search(r'\be\.l\b|\beller\b',s,re.I):extra['alternative']=True
                    if label.startswith('lesebøker'):extra['condition']='bøker som skal leveres'
                    if label=='rekvisitter':
                        # Keep request as one instruction, not mandatory items
                        # for every pupil. Follow-up details require review.
                        extra['detailsPending']=True
                        pending.append({'page':p['page'],'sourceId':source,'reason':'props_details_review'})
                    for k,d in enumerate(days):
                        facts.append(make_fact(layout,p['page'],'packing',label,source+f':packing:{i}:{j}:{k}',region,sourceQuote=s,day=d,group=group,requirement=req,**extra))
    return {'facts':deduplicate(facts),'pending':pending}
,clean(b['text']),re.I)]
    for b in page['blocks']:
        x0,y0,x1,y1=b['box']
        if any(r[0]-2<=x0 and r[1]-2<=y0 and r[2]+2>=x1 and r[3]+2>=y1 for r in regions):continue
        units.append((b['id'],b['box'],b['text'],None,None,False))
    return units
def interpret_packing(layout,year,week):
    facts=[];pending=[]
    for p in layout['pages']:
        if p['state']=='blank' or p['rotation']:continue
        for source,region,raw,inherited,group,ambiguous in packing_units(p):
            raw=clean(raw)
            if not raw:continue
            sentences=re.split(r'(?<=[!?])\s+|(?<=[a-zæøå])\.\s+(?=[A-ZÆØÅ])',raw)
            context=inherited
            for i,s in enumerate(sentences):
                ds=weekdays(s);dt,dd,scope=date_scope(s,year,week)
                if scope in ('future','past','invalid_date','ambiguous_date'):
                    context=None;continue
                if dd and ds and dd not in ds:
                    pending.append({'page':p['page'],'sourceId':source,'reason':'date_day_conflict'});context=None;continue
                if dd:ds=[dd]
                if len(ds)==1:context=ds[0]
                elif len(ds)>1:context=None
                if NEG.search(s) or PARENT.search(s):continue
                matches=[(label,m,alt) for label,pattern,alt in ITEMS if (m:=re.search(pattern,s,re.I))]
                if not matches:continue
                # A bare noun may be equipment but is not sufficient evidence.
                if not CUE.search(s):
                    pending.append({'page':p['page'],'sourceId':source,'reason':'equipment_without_instruction'});continue
                if ambiguous or re.search(r'\b(?:gruppe|klasse)\s+[a-z0-9]+\b',s,re.I):
                    pending.append({'page':p['page'],'sourceId':source,'reason':'packing_group_scope_review'});continue
                # Do not inherit a day from a distant paragraph or force a
                # standing instruction onto the closest day in the narrative.
                every=bool(re.search(r'\b(?:hver dag|daglig)\b',s,re.I))
                standing=bool(re.search(r'\b(?:på skolen|skiftetøy|vinterbukse|regntøy)\b',s,re.I) and not ds and not inherited and not every)
                days=[None] if every or standing else ds or [context]
                req=requirement(s)
                for j,(label,m,alt) in enumerate(matches):
                    extra={}
                    if every:extra.update(every=True,repeatDays=DAYS.copy())
                    if standing:extra['standing']=True
                    if alt or label=='hvit overdel' and re.search(r'\be\.l\b|\beller\b',s,re.I):extra['alternative']=True
                    if label.startswith('lesebøker'):extra['condition']='bøker som skal leveres'
                    if label=='rekvisitter':
                        # Keep request as one instruction, not mandatory items
                        # for every pupil. Follow-up details require review.
                        extra['detailsPending']=True
                        pending.append({'page':p['page'],'sourceId':source,'reason':'props_details_review'})
                    for k,d in enumerate(days):
                        facts.append(make_fact(layout,p['page'],'packing',label,source+f':packing:{i}:{j}:{k}',region,sourceQuote=s,day=d,group=group,requirement=req,**extra))
    return {'facts':deduplicate(facts),'pending':pending}
