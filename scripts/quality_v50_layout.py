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
def structural_hints(sha,n,headings,blocks,tables,group_legend):
    """Explicit geometric candidates, not semantic assignments."""
    sections=[]
    scopes=[]
    for h in headings:
        rect=pdf.Rect(h["box"])
        cells=[c for t in tables for c in t["cells"] if pdf.Rect(c["box"]).contains(rect)]
        containers=[b for b in blocks if pdf.Rect(b["box"]).contains(rect)]
        # A cell/physical block containing a heading can be a starting region,
        # but not a license to join unrelated content below it.
        host=min(cells or containers,key=lambda b:pdf.Rect(b["box"]).get_area(),default=None)
        sections.append({"id":identifier(sha,n,"section",len(sections)),"headingId":h["lineId"],"heading":h["text"],"box":host["box"] if host else h["box"],"containerId":host["id"] if host else None,"kind":h["kind"],"day":h["day"],"status":"candidate"})
    for t in tables:
        cells=t["cells"]
        for header in cells:
            first=norm(header["text"].split("\n")[0])
            match=DUE.match(first)
            day=DAY.get(first) or (DAY.get(match[1].casefold()) if match else None)
            if not day:
                continue
            x0,y0,x1,y1=header["box"]
            below=[c for c in cells if c["box"][1]>=y1-1 and c["box"][0]>=x0-1 and c["box"][2]<=x1+1]
            # Only headers sharing a row with at least three other weekday
            # headers define a column. A lone weekday in a task is not a header.
            peers=[c for c in cells if c["row"]==header["row"] and (norm(c["text"].split("\n")[0]) in DAY or DUE.match(norm(c["text"].split("\n")[0])))]
            if len(peers)<4:
                continue
            scoped={"kind":"deadline_column" if match else "weekday_column","day":day,"headerId":header["id"],"cellIds":[c["id"] for c in below],"status":"candidate","groupCells":[]}
            if group_legend and not match:
                for row in sorted({c["row"] for c in below}):
                    pair=sorted([c for c in below if c["row"]==row],key=lambda c:c["box"][0])
                    if len(pair)==2 and abs(pair[0]["box"][0]-x0)<=1 and abs(pair[1]["box"][2]-x1)<=1 and abs(pair[0]["box"][2]-pair[1]["box"][0])<=1:
                        scoped["groupCells"].extend({"cellId":c["id"],"group":g} for c,g in zip(pair,("A","B")))
            scopes.append(scoped)
        # Vertical homework deadline column: exact row relation only.
        for header in cells:
            if not norm(header["text"]).startswith("frist"):
                continue
            if not any(c["row"]==header["row"] and norm(c["text"]).startswith("lekser") for c in cells):
                continue
            for c in cells:
                day=DAY.get(norm(c["text"]))
                if c["column"]==header["column"] and c["row"]>header["row"] and day:
                    scopes.append({"kind":"deadline_row","day":day,"headerId":c["id"],"cellIds":[x["id"] for x in cells if x["row"]==c["row"] and x["column"]!=c["column"]],"status":"candidate","groupCells":[]})
    return sections,scopes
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
            sections,scopes=structural_hints(sha,n,headings,blocks,tables,groupLegend)
            # A large embedded raster may contain section labels absent from
            # the text layer, even on a page with abundant extractable text.
            visualRegions=[]
            seenRegions=set()
            for info in page.get_image_info():
                rect=pdf.Rect(info["bbox"]) & page.rect
                if rect.is_empty:
                    continue
                bounds=tuple(box(rect))
                if bounds in seenRegions:
                    continue
                seenRegions.add(bounds)
                coverage=rect.get_area()/max(1,page.rect.get_area())
                visualRegions.append({"id":identifier(sha,n,"visual",len(visualRegions)),"box":list(bounds),"pageCoverage":round(coverage,4),"kind":"embedded_image","requiresVisualReview":coverage>=.20})
            visualPending=state=="visual_only" or page.rotation!=0 or any(v["requiresVisualReview"] for v in visualRegions)
            filledRegions=[]
            for drawing in page.get_drawings():
                if not drawing.get('fill') or len(drawing.get('items',[]))!=1 or drawing['items'][0][0]!='re':continue
                r=drawing['rect']
                if r.width<20 or r.height<8:continue
                filledRegions.append({'id':identifier(sha,n,'fill',len(filledRegions)),'box':box(r),'color':[round(v,4) for v in drawing['fill']]})
            result["pages"].append({"filledRegions":filledRegions,"page":n,"width":page.rect.width,"height":page.rect.height,"rotation":page.rotation,"state":state,"words":words,"lines":lines,"blocks":blocks,"headings":headings,"tables":tables,"weekdayBands":weekdayBands,"groupLegendAB":groupLegend,"sectionCandidates":sections,"scopeCandidates":scopes,"visualRegions":visualRegions,"requiresVisualReview":visualPending})
    return result
