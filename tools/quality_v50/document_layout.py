"""Offline PDF geometry, raster and source-scope candidates. No publication."""
import hashlib
import re
import unicodedata
import pymupdf as pdf

DAYS = 'mandag tirsdag onsdag torsdag fredag lørdag søndag monday tuesday wednesday thursday friday'.split()
DAY_MAP = dict(zip(DAYS, ['Mandag','Tirsdag','Onsdag','Torsdag','Fredag','Lørdag','Søndag','Mandag','Tirsdag','Onsdag','Torsdag','Fredag']))
DAY_PATTERN = '|'.join(DAYS)
DEADLINE = re.compile(r'^(?:(?:lekser?\s+til|innen|leveres\s+senest|frist\s*:?)\s*)(' + DAY_PATTERN + r')\s*[:.]?$', re.I)
HEADINGS = [('homework', r'lekser?|ukelekse[r]?|lekseplan|hjemmearbeid'), ('notices', r'informasjon|beskjeder|dette skjer fremover|nytt på .+'), ('learningGoals', r'ukas mål|ukens mål|læringsmål|sosialt mål'), ('vocabulary', r'(?:ukas |ukens |norske |engelske )?(?:øveord|gloser)|words to learn'), ('subjects', r'vi jobber med|fag|tema|ukas tema|temaperiode'), ('contacts', r'kontaktinformasjon(?: til lærerne på trinnet)?'), ('timetable', r'timeplan|dagsprogram')]

def clean(s):
    return ' '.join(unicodedata.normalize('NFKC', str(s or '')).split())

def classify(s):
    s = clean(s).rstrip(':').lower()
    m = DEADLINE.fullmatch(s)
    if m: return 'deadline', DAY_MAP[m[1].lower()]
    if s in DAY_MAP: return 'weekday', DAY_MAP[s]
    if re.fullmatch(r'venstre kolonne\s*=\s*a|høyre kolonne\s*=\s*b', s): return 'group_legend', None
    for kind, pat in HEADINGS:
        if re.fullmatch(pat,s): return kind,None
    return None,None

def layout_bytes(data):
    if len(data)>14*1024*1024 or not data.startswith(b'%PDF'): raise ValueError('invalid_pdf')
    digest=hashlib.sha256(data).hexdigest()
    with pdf.open(stream=data,filetype='pdf') as doc:
        if doc.needs_pass or not 1<=len(doc)<=16: raise ValueError('unsupported_pdf')
        return {'version':1,'sha256':digest,'pages':[layout_page(p,digest) for p in doc]}

def raster_bands(p):
    """Horizontal saturated color runs are visual candidates, never headings by themselves."""
    pix=p.get_pixmap(matrix=pdf.Matrix(.75,.75),colorspace=pdf.csRGB,alpha=False)
    data=pix.samples; w,h=pix.width,pix.height; active=[]; found=[]
    for y in range(0,h,3):
        runs=[]; start=None
        for x in range(0,w,3):
            at=(y*w+x)*3; r,g,b=data[at:at+3]
            colored=max(r,g,b)-min(r,g,b)>55 and min(r,g,b)<190
            if colored and start is None: start=x
            if not colored and start is not None:
                if x-start>=w*.16: runs.append((start,x))
                start=None
        if start is not None and w-start>=w*.16: runs.append((start,w))
        new=[]
        for a,b in runs:
            match=next((z for z in active if abs(z[0]-a)<w*.035 and abs(z[2]-b)<w*.035),None)
            if match: new.append([match[0],match[1],match[2],y+3]);active.remove(match)
            else:new.append([a,y,b,y+3])
        found.extend(active);active=new
    found.extend(active)
    # Convert rotated raster coordinates to unrotated page coordinates.
    return [(pdf.Rect(a/w*p.rect.width,y/h*p.rect.height,b/w*p.rect.width,min(1,z/h)*p.rect.height)*p.derotation_matrix)
            for a,y,b,z in found if 5<=z-y<=h*.12][:150]

def layout_page(p,digest):
    bounds=p.rect*p.derotation_matrix
    if bounds.width<=0 or bounds.height<=0 or bounds.width*bounds.height>4_000_000: raise ValueError('page_size')
    def box(rect):
        r=pdf.Rect(rect)&bounds
        return [round(max(0,min(1,v)),5) for v in ((r.x0-bounds.x0)/bounds.width,(r.y0-bounds.y0)/bounds.height,(r.x1-bounds.x0)/bounds.width,(r.y1-bounds.y0)/bounds.height)]
    page=p.number+1
    def entry(kind,rect,**kw):
        b=box(rect); key=f'{digest}|{page}|{kind}|{b}|{kw}'
        return {'id':hashlib.sha256(key.encode()).hexdigest()[:24],'kind':kind,'bbox':b,**kw}
    pix=p.get_pixmap(colorspace=pdf.csGRAY,alpha=False)
    ink=sum(v<250 for v in pix.samples)
    lines=[]; headings=[]
    for block in p.get_text('dict',flags=pdf.TEXTFLAGS_DICT & ~pdf.TEXT_PRESERVE_IMAGES)['blocks']:
        for line in block.get('lines',[]):
            spans=line['spans']; text=clean(' '.join(s['text'] for s in spans))
            if not text: continue
            lines.append(entry('line',line['bbox'],text=text))
            for text2,rect in [(text,line['bbox'])]+[(clean(s['text']),s['bbox']) for s in spans]:
                kind,day=classify(text2)
                if kind:
                    e=entry(kind,rect,text=text2,day=day)
                    if not any(x['kind']==kind and x['text']==text2 and x['bbox']==e['bbox'] for x in headings): headings.append(e)
    for x0,y0,x1,y1,word,*_ in p.get_text('words'):
        kind,day=classify(word)
        if kind=='weekday' and not any(h['kind']=='weekday' and h['day']==day and abs(h['bbox'][1]-box((x0,y0,x1,y1))[1])<.006 and abs(h['bbox'][0]-box((x0,y0,x1,y1))[0])<.025 for h in headings):
            headings.append(entry('weekday',(x0,y0,x1,y1),text=word,day=day))
    # Keep only aligned bands with at least four distinct days; deadline columns
    # are separate from timetable columns when the heading says Lekser til.
    bands=[]
    for h in headings:
        if h['kind'] not in ('weekday','deadline'): continue
        row=[x for x in headings if x['kind']==h['kind'] and abs(x['bbox'][1]-h['bbox'][1])<.012]
        unique={x['day']:x for x in row}
        if len(unique)<4: continue
        row=sorted(unique.values(),key=lambda x:x['bbox'][0]); ids=[x['id'] for x in row]
        if any(set(ids)==set(b['headers']) for b in bands): continue
        centers=[(x['bbox'][0]+x['bbox'][2])/2 for x in row]
        boundaries=[max(0,centers[0]-(centers[1]-centers[0])/2)]+[(a+b)/2 for a,b in zip(centers,centers[1:])]+[min(1,centers[-1]+(centers[-1]-centers[-2])/2)]
        bands.append({'kind':'homework' if h['kind']=='deadline' else 'weekday','headers':ids,'y':min(x['bbox'][1] for x in row),'columns':[{'day':x['day'],'x0':round(boundaries[i],5),'x1':round(boundaries[i+1],5)} for i,x in enumerate(row)],'status':'candidate'})
    tables=[]; table_error=False
    if lines:
        try:
            for t in p.find_tables().tables:
                cells=[]
                for r,row in enumerate(t.rows):
                    for col,cell in enumerate(row.cells):
                        if cell is None: continue
                        e=entry('cell',cell,row=r,column=col,text=clean(p.get_textbox(pdf.Rect(cell))))
                        if not any(x['bbox']==e['bbox'] for x in cells): cells.append(e)
                tables.append(entry('table',t.bbox,rows=t.row_count,columns=t.col_count,cells=cells,emptyGridPositions=sum(c is None for row in t.rows for c in row.cells),status='candidate'))
        except Exception: table_error=True
    images=[entry('image_region',i['bbox']) for i in p.get_image_info() if pdf.Rect(i['bbox']).intersects(bounds)]
    visual=[entry('visual_band',r,status='unclassified') for r in raster_bands(p)] if ink else []
    sections=[]
    for h in headings:
        if h['kind'] in ('weekday','deadline','group_legend'): continue
        x0,y0,x1,y1=h['bbox']; next_y=min([a['bbox'][1] for a in headings if a['id']!=h['id'] and a['bbox'][1]>y1 and abs(a['bbox'][0]-x0)<.09 and a['kind'] not in ('weekday','deadline','group_legend')]+[1])
        sections.append({'headingId':h['id'],'kind':h['kind'],'candidateYRange':[y0,next_y],'status':'candidate'})
    return {'page':page,'width':bounds.width,'height':bounds.height,'rotation':p.rotation,'state':'text' if lines else 'blank' if ink==0 else 'visual_only','inkPixels':ink,'lines':lines,'headings':headings,'sections':sections,'weekdayBands':bands,'tables':tables,'imageRegions':images,'visualBands':visual,'tableDetectionFailed':table_error,'requiresVisualReview':bool(ink and not lines) or bool(visual) or table_error}
