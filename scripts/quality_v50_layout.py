"""Offline developer tooling, not imported by the production parser."""
import hashlib
import re
import unicodedata
import pymupdf as pdf

DAYS = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag"]
DAY = dict(zip("mandag tirsdag onsdag torsdag fredag monday tuesday wednesday thursday friday".split(), DAYS * 2))
HEAD = re.compile(r"^(lekser(?: til .+)?|ukelekse[r]?|lekseplan|hjemmearbeid|informasjon|beskjeder|dette skjer fremover|ukas (?:mål|tema|ord|øveord)|læringsmål|sosialt mål|norske øveord|engelske gloser|words to learn|kunnskapshjørnet|tema(?:periode)?|periode|vi jobber med|nytt på nygård|skolens trivselsregler|kontaktinformasjon)(?:\s*[:.]|$)", re.I)
DUE = re.compile(r"^(?:lekser?\s+til|innen|leveres\s+senest|frist\s*:?)\s+(\w+)", re.I)
def norm(s):
    return " ".join(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", str(s or "")).casefold()))
def identifier(sha, page, kind, index):
    return f"{sha[:20]}:{page}:{kind}:{index}"
def box(rect):
    return [round(float(x), 2) for x in rect]
def analyse(data):
    if len(data)>14*1024*1024 or not data.startswith(b"%PDF"):
        raise ValueError("invalid PDF")
    sha=hashlib.sha256(data).hexdigest()
    result={"schemaVersion":1,"sha256":sha,"coordinateSystem":"PDF points, top-left origin","pages":[]}
    with pdf.open(stream=data,filetype="pdf") as doc:
        if doc.is_encrypted or not 1<=len(doc)<=16:
            raise ValueError("unsupported PDF")
        for page in doc:
            n=page.number+1
            if page.rect.width>2500 or page.rect.height>2500:
                raise ValueError("page too large")
            words=[{"id":identifier(sha,n,"word",i),"box":box(w[:4]),"text":w[4]} for i,w in enumerate(page.get_text("words"))]
            pix=page.get_pixmap(matrix=pdf.Matrix(1.5,1.5),colorspace=pdf.csGRAY,alpha=False)
            # A visually white rendered page with no text or drawing/image objects.
            # No text alone NEVER proves a blank page.
            blank=not words and min(pix.samples,default=255)==255 and not page.get_images() and not page.get_drawings()
            state="blank" if blank else "text" if words else "visual_only"
            lines=[]
            for block in page.get_text("dict",flags=pdf.TEXTFLAGS_TEXT)["blocks"]:
                for line in block.get("lines",[]):
                    t="".join(span["text"] for span in line["spans"]).strip()
                    if t:
                        lines.append({"id":identifier(sha,n,"line",len(lines)),"box":box(line["bbox"]),"text":t})
            headings=[]
            for line in lines:
                t=line["text"]
                h=HEAD.match(t)
                d=DUE.match(t)
                if h or d:
                    headings.append({"lineId":line["id"],"box":line["box"],"text":t,"kind":"deadline" if d else "section","day":DAY.get(d[1].casefold()) if d else None})
            # Cell geometry from drawn borders/fills. Missing/oversegmented
            # tables are candidates only, never authoritative assignments.
            tables=[]
            for ti,table in enumerate(page.find_tables().tables):
                cells=[]
                rows=table.extract()
                for ri,row in enumerate(table.rows):
                    for ci,rect in enumerate(row.cells):
                        if rect is None:
                            continue
                        text=rows[ri][ci] or ""
                        cells.append({"id":identifier(sha,n,f"table{ti}cell",f"{ri}-{ci}"),"row":ri,"column":ci,"box":box(rect),"text":text,"rowSpan":None,"columnSpan":None})
                # Infer spans only from actual boundaries; never fill missing cells.
                xs=sorted({round(x,2) for cell in cells for x in (cell["box"][0],cell["box"][2])})
                ys=sorted({round(y,2) for cell in cells for y in (cell["box"][1],cell["box"][3])})
                for cell in cells:
                    x0,y0,x1,y1=cell["box"]
                    cell["columnSpan"]=sum(x0<=x<x1 for x in xs)
                    cell["rowSpan"]=sum(y0<=y<y1 for y in ys)
                tables.append({"id":identifier(sha,n,"table",ti),"box":box(table.bbox),"rows":table.row_count,"columns":table.col_count,"cells":cells,"status":"candidate"})
            # Geometric weekday header candidates even when colored borderless
            # timetable cells cannot be recovered by the table finder.
            weekdayWords=[w for w in words if norm(w["text"]) in DAY]
            weekdayBands=[]
            for w in weekdayWords:
                band=[x for x in weekdayWords if abs(x["box"][1]-w["box"][1])<=4]
                names=[DAY[norm(x["text"])] for x in sorted(band,key=lambda x:x["box"][0])]
                if len(names)>=4 and len(set(names))==len(names) and names==sorted(names,key=DAYS.index):
                    ids=[x["id"] for x in sorted(band,key=lambda x:x["box"][0])]
                    if not any(b["wordIds"]==ids for b in weekdayBands):
                        weekdayBands.append({"wordIds":ids,"days":names,"status":"candidate"})
            groupLegend=bool(re.search(r"venstre\s+kolonne\s*=\s*a",page.get_text(),re.I) and re.search(r"høyre\s+kolonne\s*=\s*b",page.get_text(),re.I))
            # Keep the original block bounding boxes for section routing;
            # don't extend a heading to unrelated neighboring columns.
            blocks=[{"id":identifier(sha,n,"block",i),"box":box(b[:4]),"text":b[4].strip(),"lineIds":[l["id"] for l in lines if pdf.Rect(b[:4]).contains(pdf.Rect(l["box"]))]} for i,b in enumerate(page.get_text("blocks")) if b[6]==0 and b[4].strip()]
            result["pages"].append({"page":n,"width":page.rect.width,"height":page.rect.height,"rotation":page.rotation,"state":state,"words":words,"lines":lines,"blocks":blocks,"headings":headings,"tables":tables,"weekdayBands":weekdayBands,"groupLegendAB":groupLegend,"requiresVisualReview":state=="visual_only"})
    return result
