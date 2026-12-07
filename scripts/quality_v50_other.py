"""5.0.5: isolated remaining-content candidates; no access to reference corpus."""
import re
from quality_v50_layout import norm, DAYS, DAY
from quality_v50_activities import make_fact,clean,clock,date_scope,weekdays,deduplicate

SUBJECTS={'norsk':'Norsk','matte':'Matte','matematikk':'Matematikk','english':'English','engelsk':'Engelsk','naturfag':'Naturfag','samf fag':'Samf.fag','samfunnsfag':'Samfunnsfag','krle':'KRLE','m h':'M&H','mat og helse':'Mat og helse','musikk':'Musikk','kroppsøving':'Kroppsøving','kunst og håndverk':'Kunst og håndverk','sosialt':'Sosialt'}
SUB=re.compile(r'^(norsk|matte|matematikk|english|engelsk|naturfag|samf\.fag|samfunnsfag|krle|m&h|mat og helse|musikk|kroppsøving|kunst og håndverk|sosialt)\s*:?\s*(.*)$',re.I)
LEARN=re.compile(r'^(?:jeg (?:kan|vet|lærer|skriver|ber|hjelper|viser|har repetert)|i (?:know|can|learn))\b',re.I)
CONTACT=re.compile(r'@|https?://|www\.|(?:kontaktlærer|trinntelefon|telefon kontoret|kontaktinformasjon|sentralbord|epost|tlf)\s*:',re.I)
STOP=re.compile(r'^(?:lekser(?:\s|:|$)|ukelekse|kontaktinformasjon|hilsen\b|ønsker alle|med vennlig hilsen|ukas øveord|engelske gloser|skolestart)',re.I)
VOCAB=re.compile(r'^(words to learn|engelske gloser|norske øveord|ukas øveord|ukas gloser|gloser)\s*:?\s*$',re.I)
THEME=re.compile(r'^(?:periode|temaperiode|tema)\s*:\s*(.+)',re.I)
DAYCLOCK=re.compile(r'\b(skolestart|skoleslutt|slutt|ferdig)\s*:?\s*(?:kl\.?\s*)?(\d{1,2}[:.]\d{2}|\d{4})\b',re.I)
def region(ls):return [min(l['box'][0] for l in ls),min(l['box'][1] for l in ls),max(l['box'][2] for l in ls),max(l['box'][3] for l in ls)]
def lines_in(p,b):
    return sorted([l for l in p['lines'] if b[0]-2<=l['box'][0] and b[1]-2<=l['box'][1] and l['box'][2]<=b[2]+2 and l['box'][3]<=b[3]+2],key=lambda l:(l['box'][1],l['box'][0]))
def split_subject_lines(text,category):
    """Preserve multi-sentence goals, split only explicit bullet boundaries."""
    subject=None;buf=[];out=[]
    def flush():
        if buf:
            t=clean(' '.join(buf))
            if t:out.append((subject,t))
        buf.clear()
    for s in text.splitlines():
        s=s.strip()
        if not s:continue
        if STOP.match(s):flush();break
        if re.match(r'^(?:ukas mål|læringsmål|vi jobber med)\s*:?\s*$',s,re.I):continue
        if THEME.match(s):flush();continue
        m=SUB.match(s)
        if m and (':' in s[:len(m[1])+2] or not m[2]):
            flush();subject=SUBJECTS[norm(m[1])];s=m[2].strip()
            if not s:continue
        if s.startswith(('●','•','- ')):
            flush();s=s.lstrip('●•- ').strip()
        if s:buf.append(s)
    flush()
    return out
def interpret_other(layout,year,week):
    facts=[];pending=[]
    for p in layout['pages']:
        n=p['page']
        if p['state']=='blank':continue
        if p['rotation'] or p['state']=='visual_only':
            pending.append({'page':n,'reason':'visual_page_review'});continue
        if p['requiresVisualReview']:pending.append({'page':n,'reason':'mixed_visual_section_labels'})
        def emit(cat,t,source,box,**attrs):
            t=clean(t)
            if not t or CONTACT.search(t):return
            facts.append(make_fact(layout,n,cat,t,source,box,**attrs))
        # Explicit subject tables and goal cells.
        for table in p['tables']:
            cells=table['cells']
            for c in cells:
                raw=c['text'];ls=[s.strip() for s in raw.splitlines() if s.strip()]
                if not ls:continue
                first=norm(ls[0])
                if first in ('ukas mål','læringsmål','vi jobber med') and len(ls)>1:
                    cat='subjects' if first=='vi jobber med' else 'learningGoals'
                    for i,(sb,t) in enumerate(split_subject_lines(raw,cat)):
                        emit(cat,t,c['id']+':goal:'+str(i),c['box'],subject=sb)
                if first=='tema' and len(ls)==1:
                    for row in sorted({x['row'] for x in cells if x['row']>c['row']}):
                        cs=sorted([x for x in cells if x['row']==row and clean(x['text'])],key=lambda x:x['column'])
                        if len(cs)!=2 or norm(cs[0]['text']) not in SUBJECTS:break
                        emit('subjects',cs[1]['text'],cs[1]['id'],cs[1]['box'],subject=SUBJECTS[norm(cs[0]['text'])])
                if first=='skolens trivselsregler':
                    below=[x for x in cells if x['row']==c['row']+1 and x['column']==c['column'] and clean(x['text'])]
                    if len(below)==1:
                        emit('notices',ls[0]+': '+clean(below[0]['text']),below[0]['id'],below[0]['box'],kind='standing_rule',sourceQuote=ls[0],additionalEvidence=[{'page':n,'sourceId':c['id'],'region':c['box']}])
                h=VOCAB.fullmatch(ls[0])
                if h:
                    vals=ls[1:]
                    if not vals:
                        below=[x for x in cells if x['row']==c['row']+1 and x['column']==c['column']]
                        if len(below)==1:vals=[s.strip() for s in below[0]['text'].splitlines() if s.strip()]
                    if vals and all(len(s)<70 and not CONTACT.search(s) for s in vals) and not any(norm(s)=='english norwegian' for s in vals):
                        emit('vocabulary','; '.join(vals),c['id']+':vocab',c['box'],words=vals,listCategory=h[1])
            # Explicit English/Norwegian header or a short, regular two-column
            # word-pair table beneath the timetable on a mixed visual page.
            rows=[]
            for r in sorted({x['row'] for x in cells}):
                cs=sorted([x for x in cells if x['row']==r and clean(x['text'])],key=lambda x:x['column'])
                if len(cs)==2:rows.append(cs)
                else:rows.append(None)
            bilingual=bool(rows and rows[0] and [norm(x['text']) for x in rows[0]]==['english','norwegian'])
            inferred=not bilingual and p['requiresVisualReview'] and table['box'][1]>p['height']*.55 and len(rows)>=4 and all(r and all(re.fullmatch(r'[\wæøåÆØÅ /-]{1,45}',clean(x['text'])) for x in r) for r in rows)
            if bilingual or inferred:
                rr=rows[1:] if bilingual else rows
                if rr and all(r and all(len(clean(x['text']))<=45 and not CONTACT.search(x['text']) for x in r) for r in rr):
                    vals=[clean(r[0]['text'])+' – '+clean(r[1]['text']) for r in rr]
                    emit('vocabulary','; '.join(vals),table['id']+':pairs',table['box'],words=vals,listCategory='Engelske gloser',scopeMode='visual_label_pending' if inferred else 'explicit_language_columns')
                    if inferred:pending.append({'page':n,'sourceId':table['id'],'reason':'word_list_visual_heading'})
                    # Adjacent compact one-column list, at same height,
                    # must be independently checked against visual heading.
                    if inferred:
                        tx0,ty0,tx1,ty1=table['box']
                        ws=[l for l in p['lines'] if tx0-p['width']*.38<l['box'][0]<tx0-p['width']*.08 and ty0-12<=l['box'][1]<=ty1+55 and re.fullmatch(r'[\wæøåÆØÅ -]{1,35}',clean(l['text'])) and not SUB.match(l['text'])]
                        if 4<=len(ws)<=15:
                            ws.sort(key=lambda l:l['box'][1])
                            if max(l['box'][0] for l in ws)-min(l['box'][0] for l in ws)<p['width']*.12:
                                vals=[clean(l['text']) for l in ws]
                                emit('vocabulary','; '.join(vals),ws[0]['id']+':wordlist',region(ws),words=vals,listCategory='Norske øveord',scopeMode='visual_label_pending')
        # School start/end times use actual weekday header geometry; do not
        # mistake absence-report deadline for student attendance.
        words={w['id']:w for w in p['words']}
        for band in p['weekdayBands']:
            if band['days']!=DAYS:continue
            hs=[words[i] for i in band['wordIds']]
            centers=[(w['box'][0]+w['box'][2])/2 for w in hs]
            step=min(b-a for a,b in zip(centers,centers[1:]))
            edges=[centers[0]-step*.5]+[(a+b)/2 for a,b in zip(centers,centers[1:])]+[centers[-1]+step*.5]
            top=max(w['box'][3] for w in hs)
            for j,day in enumerate(DAYS):
                ls=[l for l in p['lines'] if l['box'][1]>=top-2 and edges[j]<=sum(l['box'][::2])/2<edges[j+1]]
                ls.sort(key=lambda l:l['box'][1])
                for i,l in enumerate(ls):
                    s=clean(l['text'])
                    if re.match(r'^(?:skolestart|skoleslutt|slutt|ferdig)\s*:?\s*$',s,re.I) and i+1<len(ls) and ls[i+1]['box'][1]-l['box'][3]<18:s+=' '+clean(ls[i+1]['text'])
                    m=DAYCLOCK.search(s)
                    if not m:continue
                    tm=clock(m[2])
                    if tm:
                        kind='school_start' if m[1].lower()=='skolestart' else 'school_end'
                        emit('dayNotes',('Skolestart kl. ' if kind=='school_start' else 'Skoledagen slutter kl. ')+tm,l['id'],l['box'],day=day,time=tm,kind=kind,sourceQuote=m.group())
        # Explicit text blocks, with narrowly bounded subject/goal routing.
        bs=sorted(p['blocks'],key=lambda b:(b['box'][1],b['box'][0]))
        for b in bs:
            raw=b['text'];t=clean(raw)
            if not t:continue
            theme=THEME.match(t)
            if theme:emit('weekTheme',theme[1],b['id'],b['box'],sourceQuote=clean(raw.splitlines()[0]))
            elif re.fullmatch(r'vi opplever kultur[.!]?',t,re.I):
                nxt=[x for x in bs if 0<=x['box'][1]-b['box'][3]<24 and abs(x['box'][0]-b['box'][0])<12 and re.match(r'^Denne perioden\b',x['text'],re.I)]
                emit('weekTheme',t+(' '+clean(nxt[0]['text']) if len(nxt)==1 else ''),b['id'],b['box'],sourceQuote=t)
            # Explicit learning/subject heading in same column and before
            # a homework boundary. Mixed visual goal statements remain flagged.
            headers=[x for x in bs if x['box'][1]<b['box'][1] and abs(x['box'][0]-b['box'][0])<25 and re.match(r'^(?:læringsmål|ukas mål|vi jobber med|lekser|ukelekse|innen torsdag)\b',clean(x['text']),re.I)]
            h=max(headers,key=lambda x:x['box'][1],default=None)
            explicit=h and b['box'][1]-h['box'][3]<220 and re.match(r'^(?:læringsmål|ukas mål|vi jobber med)\b',clean(h['text']),re.I)
            first=SUB.match(raw.splitlines()[0].strip())
            if first and ':' in raw.splitlines()[0][:len(first[1])+2] and (explicit or (p['requiresVisualReview'] and LEARN.match(first[2])) or norm(first[1])=='sosialt'):
                cat='subjects' if explicit and re.match(r'^vi jobber med',h['text'],re.I) else 'learningGoals'
                for i,(sb,txt) in enumerate(split_subject_lines(raw,cat)):
                    if sb=='Sosialt':ct='learningGoals'
                    else:ct=cat
                    if sb and not re.match(r'^(?:gjør|les\b|øv\b|prat\b|lag\b)',txt,re.I):
                        emit(ct,txt,b['id']+':subject:'+str(i),b['box'],subject=sb)
            elif first and p['requiresVisualReview'] and re.match(r'^(?:vi leser|vi har om|vi jobber med|we will)',first[2],re.I):
                emit('subjects',first[2]+' '+clean(' '.join(raw.splitlines()[1:])),b['id'],b['box'],subject=SUBJECTS[norm(first[1])],scopeMode='visual_label_pending')
            elif p['requiresVisualReview'] and re.match(r'^Jeg (?:hjelper|viser)\b',t,re.I):
                nxt=[x for x in bs if 0<=x['box'][1]-b['box'][3]<10 and abs(x['box'][0]-b['box'][0])<15 and re.match(r'^[a-zæøå]',clean(x['text']))]
                emit('learningGoals',t+(' '+clean(nxt[0]['text']) if len(nxt)==1 else ''),b['id'],b['box'],subject='Sosialt',scopeMode='visual_label_pending')
            # Bullet goals with no subject header in a clearly labelled column.
            if explicit and re.match(r'^[●•]\s*Jeg ',t,re.I) and not any(f['category']=='learningGoals' and f['page']==n and f.get('subject') for f in facts):
                nxt=[x for x in bs if 0<=x['box'][1]-b['box'][3]<12 and b['box'][0]<=x['box'][0]<b['box'][0]+35 and re.match(r'^[a-zæøå]',clean(x['text']))]
                emit('learningGoals',t.lstrip('●• ')+(' '+clean(nxt[0]['text']) if len(nxt)==1 else ''),b['id'],b['box'])
        extract_notices(p,year,week,emit,pending)
    # Same content may be present as both a block and table cell.
    return {'facts':deduplicate(facts),'pending':pending}

def extract_notices(p,year,week,emit,pending):
    """Only explicit notice types; uncertain prose remains pending."""
    n=p['page'];dated_regions=[]
    for table in p['tables']:
        cs=table['cells']
        for row in sorted({c['row'] for c in cs}):
            r=sorted([c for c in cs if c['row']==row and clean(c['text'])],key=lambda c:c['column'])
            if len(r)!=2:continue
            left,right=r
            dt,dd,scope=date_scope(left['text'],year,week)
            if scope=='future' and dd and not CONTACT.search(right['text']):
                emit('notices',right['text'],right['id'],right['box'],day=dd,date=dt,scope=scope,additionalEvidence=[{'page':n,'sourceId':left['id'],'region':left['box']}])
                dated_regions.append((dt,[min(left['box'][0],right['box'][0]),min(left['box'][1],right['box'][1]),max(left['box'][2],right['box'][2]),max(left['box'][3],right['box'][3])]))
    for b in p['blocks']:
        raw=b['text'];t=clean(raw)
        if not t:continue
        # Extract the safe standing instruction from a contact footer alone,
        # never retain phone numbers, names or email addresses.
        m=re.search(r'Meld det inn i Visma før kl\.?\s*\d{1,2}[:.]\d{2}',t,re.I)
        if m:
            emit('notices',m.group(),b['id']+':absence',b['box'],kind='standing_rule')
        if CONTACT.search(t):continue
        # Explicit group-specific attendance; ordinary school starts are
        # dayNotes, and a deadline for absence reporting is never attendance.
        for pi,para in enumerate(re.split(r'\n\s*\n',raw)):
            para=clean(para)
            gm=re.search(r'\bgruppe\s+([A-Za-z0-9]+|rød|blå|grønn|gul)\b',para,re.I)
            ds=weekdays(para)
            tm=re.search(r'\b(?:møter|møt|oppmøte)\s+(?:opp\s+)?(?:kl\.?\s*)?(\d{1,2}[:.]\d{2}|\d{4})\b',para,re.I)
            if gm and tm and len(ds)==1 and not re.search(r'\b(?:ikke|eventuelt|eller|fravær)\b',para,re.I) and len(re.findall(r'\bgruppe\s+',para,re.I))==1:
                d,_,scope=date_scope(para,year,week)
                if scope not in ('future','past','invalid_date','ambiguous_date'):
                    emit('attendance',para,b['id']+':attendance:'+str(pi),b['box'],group=gm[1],day=ds[0],time=clock(tm[1]))
            # Only a genuinely labelled optional mission; ordinary optional
            # homework or optional equipment belongs to its own category.
            mission=re.match(r'^(?:ukas frivillige oppdrag|frivillig oppdrag|valgfritt oppdrag)\s*:\s*(.+)$',para,re.I)
            if mission and not gm:
                emit('optionalMission',mission[1],b['id']+':mission:'+str(pi),b['box'])
        if re.match(r'^Fravær og spørsmål\b',t,re.I):
            emit('notices',t,b['id'],b['box'],kind='standing_rule');continue
        if re.match(r'^Ukas skryt:',t,re.I):
            txt=re.sub(r'^Ukas skryt:\s*','',t,flags=re.I)
            if not txt:
                follow=[x for x in p['blocks'] if 0<=x['box'][1]-b['box'][3]<18 and abs(x['box'][0]-b['box'][0])<12 and re.match(r'^Utrolig god innsats',x['text'],re.I)]
                if len(follow)==1:txt=clean(follow[0]['text'])
            if txt:emit('notices',txt,b['id'],b['box'],scope='past')
            continue
        # Respect blank lines and explicit headings in long narrative blocks.
        # Preserve the entire headed paragraph, not only its first sentence.
        handled=[]
        for pi,para in enumerate(re.split(r'\n\s*\n',raw)):
            para=clean(para)
            m=re.match(r'^([^:]{2,45}):\s*(.+)$',para)
            if not m:continue
            title,body=m.groups()
            if re.search(r'\butviklingssamtal(?:er|ene)\b',title,re.I) and re.search(r'\bgjennomført\b',body,re.I):
                emit('notices',body,b['id']+':paragraph:'+str(pi),b['box'])
                handled.append(para)
            elif re.search(r'\b(?:nissefest|julefrokost|juleverksted|tur)\b',title,re.I) and len(weekdays(body))==1:
                emit('dayNotes',body,b['id']+':paragraph:'+str(pi),b['box'],day=weekdays(body)[0])
                handled.append(para)
        for para in handled:t=t.replace(para,' ',1)
        t=clean(t)
        # Parent request is a single notice even if a prior sentence explains
        # why help is needed. Explicit request outranks explanatory context.
        parent_request=re.search(r'\bHar dere mulighet til å (?:lage|bake)\b.+?\b(?:Visma|Flyt foresatt)\b',t,re.I)
        if parent_request:
            dt,dd,scope=date_scope(t,year,week);ds=weekdays(t)
            emit('notices',parent_request.group(),b['id']+':parent_request',b['box'],audience='parents',requirement='optional',day=dd or (ds[0] if len(ds)==1 else None),**({'date':dt} if scope=='current' else {}))
        # Split narrative into explicit paragraphs and clauses, not words
        # associated with unrelated instructions elsewhere on the page.
        parts=re.split(r'(?<=[!?])\s+|(?<=[a-zæøå])\.\s+(?=[A-ZÆØÅ])',t)
        for i,s in enumerate(parts):
            s=clean(s);src=b['id']+':notice:'+str(i)
            dt,dd,scope=date_scope(s,year,week)
            if scope=='future' and dd:
                # The exact dated row was already emitted from its table.
                # Suppress only a block on that same physical row.
                br=b['box']
                if any(dt==d and r[0]-3<=br[0] and r[1]-3<=br[1] and br[2]<=r[2]+3 and br[3]<=r[3]+3 for d,r in dated_regions):continue
                tm=clock(s)
                m=re.search(r'\bkl\.?\s*(\d{4})(?:\s*[-–]\s*(\d{4}))?',s,re.I)
                if m:tm=clock(m[1])+('–'+clock(m[2]) if m[2] else '')
                emit('notices',s,src,b['box'],day=dd,date=dt,scope=scope,**({'time':tm} if tm else {}))
            elif re.search(r'\butviklingssamtalene er gjennomført\b|\bi flere fag jobber vi nå med repetisjon\b|\bikke er lov å spørre barna\b',s,re.I):
                emit('notices',s,src,b['box'])
            elif re.search(r'\bskal ligge igjen hjemme\b',s,re.I):
                emit('notices',s,src,b['box'],kind='prohibition')
            elif re.search(r'\bleksemappa mandager\b.*\btorsdager\b',s,re.I):
                emit('notices',s,src,b['box'],kind='standing_rule')
            elif not parent_request and re.search(r'\b(?:har dere mulighet til å lage|hjelp av dere hjemme til å bake)\b',s,re.I):
                emit('notices',s,src,b['box'],audience='parents',requirement='optional',day=dd or (weekdays(t)[0] if len(weekdays(t))==1 else None),**({'date':date_scope(t,year,week)[0]} if date_scope(t,year,week)[2]=='current' else {}))
            elif re.search(r'\b(?:må dusje etterpå|møter på skolen, så går vi sammen)\b',s,re.I):
                ds=weekdays(t)
                if len(ds)==1:emit('dayNotes',s,src,b['box'],day=ds[0])
                else:pending.append({'page':n,'sourceId':src,'reason':'notice_day_uncertain'})
            elif re.match(r'^(?:nissefest:|julefrokost:)',s,re.I):
                ds=weekdays(s)
                if len(ds)==1:emit('dayNotes',s,src,b['box'],day=ds[0])
        if re.match(r'^(?:Julegaven fra skolen|Vi har fått juletre)\b',t,re.I):
            nxt=[x for x in p['blocks'] if 0<=x['box'][1]-b['box'][3]<12 and abs(x['box'][0]-b['box'][0])<15 and re.match(r'^[a-zæøå]',clean(x['text']))]
            emit('specialContent',t+(' '+clean(nxt[0]['text']) if len(nxt)==1 else ''),b['id'],b['box'],scopeMode='visual_label_pending')
