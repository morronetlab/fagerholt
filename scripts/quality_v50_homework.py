"""Offline homework candidates; geometry + explicit task/scope evidence only."""
import hashlib
import re
import unicodedata
import pymupdf as pdf

DAYS = dict(zip('mandag tirsdag onsdag torsdag fredag monday tuesday wednesday thursday friday'.split(), ['Mandag','Tirsdag','Onsdag','Torsdag','Fredag']*2))
SUB = r'engelsk leselekse|leselekse|matematikk|norsk|engelsk|english|matte|lesing|musikk|diverse|ukelekse'
SUBJECT = re.compile(r'^('+SUB+r')\s*:\s*(.*)$',re.I)
WEEK = re.compile(r'^ukelekse[r]?\s*:',re.I)
HEADER = re.compile(r'^(?:lekser?|hjemmearbeid|lekseplan)\s*:?$',re.I)
DUE = re.compile(r'^(?:lekser? til|innen|leveres senest)\s+(\w+)\s*:?$',re.I)
ACTION = re.compile(r'^(?:les\b|gjør\b|skriv\b|øv\b|øve\b|lær\b|prat\b|lag\b|regn\b|practice\b|practise\b|read\b|do\b|julebingo\b|sanghefte\b)',re.I)
NON_TASK = re.compile(r'^(?:husk å ta med|ta med|juleverksted\b|elevene får utdelt|kontakt|glossary test|ukas test)',re.I)
GROUP = re.compile(r'\b(?:gruppe|klasse)\s+[a-f]\b',re.I)
def clean(s):
    return ' '.join(unicodedata.normalize('NFKC',s or '').split())
def norm(s):
    return ' '.join(re.findall(r'[^\W_]+',clean(s).casefold()))
def bounds(r):
    return [round(float(v),2) for v in r]
def subject(s):
    return s.strip().capitalize() if s and s.casefold()!='ukelekse' else None

def interpret(data):
    if not data.startswith(b'%PDF') or len(data)>14*1024*1024:
        raise ValueError('invalid PDF')
    sha=hashlib.sha256(data).hexdigest(); facts=[]; pending=[]; consumed=set()
    def add(page,rect,text,sub=None,day=None,header=None,mode='explicit_section',**extra):
        text=clean(text).strip(' -•'); original=text
        if not text or NON_TASK.match(text): return
        # Explicitly chosen days override the placement in a weekday column.
        if re.search(r'velg dag selv|selvvalgte dager',text,re.I):
            day=None; extra['selection']='self_selected_days'
            m=re.search(r'(\d+)\s*dager',text,re.I); t=re.search(r'(\d+)\s*ganger',text,re.I)
            if m: extra['occurrences']=int(m[1])
            if t: extra['timesPerOccurrence']=int(t[1])
        repeat=[]
        m=re.match(r'^((?:mandag|tirsdag|onsdag|torsdag|fredag)(?:\s*(?:,|og)\s*(?:mandag|tirsdag|onsdag|torsdag|fredag))+):\s*(.*)$',text,re.I)
        if m:
            repeat=[DAYS[d] for d in re.findall(r'mandag|tirsdag|onsdag|torsdag|fredag',m[1].lower())];text=m[2];day=None
        if GROUP.search(text):
            pending.append({'page':page,'reason':'group_scope_requires_review'});return
        if not ACTION.match(text) and mode!='deadline_row' and extra.get('requirement') is None:
            pending.append({'page':page,'reason':'unclassified_task'});return
        key=(page,norm(text),norm(sub),day,tuple(repeat),extra.get('requirement'))
        if key in consumed:return
        consumed.add(key)
        # Region identifies source evidence; it need not be an exact text box.
        r=bounds(rect); ident=hashlib.sha256(repr((sha,page,r,original,sub,day)).encode()).hexdigest()[:32]
        facts.append(dict(id='hw_'+ident,category='homework',page=page,text=text,sourceQuote=original,day=day,group=None,repeatDays=repeat,subject=sub,sourceRegion=r,sourceId='hw_'+ident,scopeMode=mode,deadlineHeader=header,**extra))
    def parse_lines(page,rect,body,day=None,header=None,mode='explicit_section'):
        current=[]; sub=None; weekly=False; requirement=None; parts=[]
        def flush():
            nonlocal current,requirement
            if current:
                parts.append((sub,None if weekly else day,clean(' '.join(current)),requirement,weekly))
            current=[];requirement=None
        for line in body.splitlines():
            s=line.strip()
            if not s:continue
            if HEADER.fullmatch(s):continue
            if WEEK.match(s):
                flush();weekly=True;sub=None;s=WEEK.sub('',s).strip()
                if not s:continue
            m=SUBJECT.match(s)
            if m:
                flush();sub=subject(m[1]);s=m[2].strip()
                if not s:continue
            if NON_TASK.match(s):
                flush();continue
            m=re.match(r'^(må|kan)\s*:\s*(.+)$',s,re.I)
            if m:
                flush();requirement='required' if m[1].lower()=='må' else 'optional';current=[m[2]];flush();continue
            if re.match(r'^[-•]\s+',s):
                flush();s=re.sub(r'^[-•]\s+','',s)
            # Ignore book labels and administrative follow-up, not task steps.
            if re.fullmatch(r'lekse i matematikkbok\.?',s,re.I):continue
            if re.match(r'^(?:og vi samler den inn|biblioteket\.$)',s,re.I) and not current:continue
            current.append(s)
        flush()
        for sb,d,t,req,w in parts:
            t=re.sub(r'\s*Glossary test today!\s*',' ',t,flags=re.I).strip()
            extra={}
            if req: extra['requirement']=req
            if w and re.search(r'leksemapp',t,re.I):
                m=re.search(r'samler den inn\s+(mandag|tirsdag|onsdag|torsdag|fredag)er\b',body,re.I)
                if m:extra['submissionDay']=DAYS[m[1].lower()]
            m=re.search(r'(\d+)\s*[-–]\s*(\d+)\s*minutter',t)
            if m:extra.update(durationMin=int(m[1]),durationMax=int(m[2]))
            add(page,rect,t,sb,d,header,mode,**extra)
    with pdf.open(stream=data,filetype='pdf') as doc:
        if doc.is_encrypted or not 1<=len(doc)<=16:raise ValueError('unsupported PDF')
        for p in doc:
            n=p.number+1
            if p.rect.width>2500 or p.rect.height>2500:raise ValueError('page too large')
            if p.rotation:
                pending.append({'page':n,'reason':'rotated_page'});continue
            found=False
            for tab in p.find_tables().tables:
                rows=tab.extract()
                for ri,row in enumerate(rows):
                    hdr=[clean(x) for x in row]
                    # Subject/task/deadline table. Only the deadline column supplies a due date.
                    fc=next((i for i,x in enumerate(hdr) if norm(x).startswith('frist')),None)
                    hc=next((i for i,x in enumerate(hdr) if norm(x).startswith('lekser')),None)
                    sc=next((i for i,x in enumerate(hdr) if norm(x)=='fag'),None)
                    if None not in (fc,hc,sc) and len({fc,hc,sc})==3:
                        found=True
                        for j,r in enumerate(rows[ri+1:],ri+1):
                            text=clean(r[hc]); sb=clean(r[sc]); raw=clean(r[fc]); d=DAYS.get(norm(raw))
                            if not text or not sb:continue
                            if raw and not d:pending.append({'page':n,'reason':'unknown_deadline'});continue
                            add(n,tab.rows[j].cells[hc],text,subject(sb),d,raw or None,'deadline_row')
                    # Weekday homework columns. Clip the actual column and stop at footer/spanning cells.
                    heads=[]
                    for ci,value in enumerate(row):
                        if not value:continue
                        first=value.splitlines()[0].strip();m=DUE.fullmatch(first)
                        if m and first.lower().startswith('lekser til') and m[1].lower() in DAYS:
                            heads.append((ci,DAYS[m[1].lower()],first,value))
                    if len(heads)>=3:
                        found=True
                        for ci,d,header,value in heads:
                            rect=pdf.Rect(tab.rows[ri].cells[ci]); x0,y0,x1,y1=rect
                            # A containing cell may already hold the entire homework column.
                            if len(value.splitlines())>1:
                                body='\n'.join(value.splitlines()[1:])
                            else:
                                bottom=y1
                                for j in range(ri+1,len(rows)):
                                    cells=[pdf.Rect(r) for r in tab.rows[j].cells if r is not None]
                                    if any(r.x0<x0-2 and r.x1>x1+2 or r.x0<=x0+2 and r.x1>x1+2 for r in cells):break
                                    contained=[r for r in cells if r.x0>=x0-2 and r.x1<=x1+2 and r.y0>=y1-2]
                                    if contained:bottom=max(bottom,max(r.y1 for r in contained))
                                rect=pdf.Rect(x0,y1,x1,bottom);body=p.get_text(clip=rect,sort=True)
                            parse_lines(n,rect,body,d,header,'weekday_column')
                    # Explicit homework heading followed by physically separate task cells.
                    if any(HEADER.fullmatch(x) for x in hdr if x):
                        found=True
                        for j,r in enumerate(rows[ri+1:],ri+1):
                            for k,v in enumerate(r):
                                if v and (SUBJECT.match(v.splitlines()[0].strip()) or WEEK.match(v.splitlines()[0].strip())):
                                    rect=tab.rows[j].cells[k]
                                    if rect:parse_lines(n,pdf.Rect(rect),v)
            if found:continue
            # Text-layer fallback: subject-labelled actionable blocks in one
            # aligned column. Background heading may be raster; flag scope.
            blocks=[(pdf.Rect(b[:4]),b[4].strip()) for b in p.get_text('blocks') if b[6]==0 and b[4].strip()]
            blocks.sort(key=lambda b:(b[0].y0,b[0].x0))
            candidates=[]
            for rect,t in blocks:
                m=SUBJECT.match(t.splitlines()[0].strip())
                if m and (ACTION.match(m[2]) or re.match(r'^(?:mandag|tirsdag|onsdag|torsdag|fredag)\b',m[2],re.I)):
                    candidates.append((rect,t,m))
            for rect,t,m in candidates:
                peers=[x for x in candidates if abs(x[0].x0-rect.x0)<10]
                if len({x[2][1].lower() for x in peers})<2:continue
                end=rect.y1; combined=t; rr=pdf.Rect(rect)
                # Join wrapped continuation blocks only in the same column.
                for br,bt in blocks:
                    if 0<=br.y0-end<14 and abs(br.x0-rect.x0)<10 and not SUBJECT.match(bt.splitlines()[0].strip()) and not DUE.fullmatch(bt):
                        if re.match(r'^[a-zæøå]',bt):combined+=' '+bt;rr|=br;end=br.y1
                first=min(x[0].y0 for x in peers)
                headers=[(br,bt) for br,bt in blocks if abs(br.x0-rect.x0)<15 and 0<first-br.y1<65 and DUE.fullmatch(bt)]
                h=headers[0][1] if len(headers)==1 else None
                day=DAYS.get(DUE.fullmatch(h)[1].lower()) if h else None
                sub=subject(m[1]); task=clean(SUBJECT.match(combined.replace('\n',' '))[2])
                # Separate independent practice instructions after a reading task,
                # while preserving multi-step worksheet instructions together.
                tasks=re.split(r'(?<=[.!?])\s+(?=(?:Øv|Lær)\b)',task) if re.match(r'^(?:mandag|tirsdag|onsdag|torsdag|fredag)\b',task,re.I) else [task]
                for part in tasks:add(n,rr,part,sub,day,h,'subject_cluster_pending_visual')
            if candidates:
                pending.append({'page':n,'reason':'subject_cluster_requires_visual_section_review'})
            for rect,t in blocks:
                if re.match(r'^Øv på sangtekstene\b',t,re.I):add(n,rect,t,'Musikk',mode='standalone_practice_pending_visual')
            if not candidates and p.get_text().strip() and not found:
                pending.append({'page':n,'reason':'no_explicit_homework_section'})
    return {'schemaVersion':1,'sha256':sha,'facts':facts,'pending':pending,'status':'candidate_only','productionWrites':0}
