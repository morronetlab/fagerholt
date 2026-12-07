"""Independent, read-only benchmark. Downloads only fixed manifest originals.
Reports contain counts and reference IDs, not PDF text, contacts or credentials.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import time
from urllib.parse import urlsplit, unquote
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler
from quality_v50_layout import analyse, norm
from quality_v50_score import compare

ROOT=Path(__file__).resolve().parents[1]
MAX_BYTES=14*1024*1024
def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))
def trusted(url):
    p=urlsplit(url)
    return p.scheme=="https" and p.hostname=="www.minskole.no" and not p.username and not p.password and p.port in (None,443) and p.path.lower().endswith(".pdf")
class StrictRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not trusted(newurl):
            raise ValueError("untrusted redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def original(source,pdf_dir):
    url=source["pdf"]
    if not trusted(url):
        raise ValueError("untrusted manifest URL")
    if pdf_dir:
        path=pdf_dir/Path(unquote(urlsplit(url).path)).name
        if path.stat().st_size>MAX_BYTES:
            raise ValueError("source too large")
        data=path.read_bytes()
    else:
        opener=build_opener(StrictRedirect)
        with opener.open(Request(url,headers={"User-Agent":"Skoleuka offline reference benchmark"}),timeout=40) as resp:
            if not trusted(resp.geturl()):
                raise ValueError("untrusted final URL")
            data=resp.read(MAX_BYTES+1)
    if len(data)>MAX_BYTES or hashlib.sha256(data).hexdigest()!=source["sha256"]:
        raise ValueError("source hash mismatch")
    return data
def page_anchor(page,quote):
    q=norm(quote)
    if not q:
        return "not_found"
    def present(t):
        return (" "+q+" ") in (" "+norm(t)+" ")
    # Distinguish a single geometric source from a flattened page match.
    if any(present(l["text"]) for l in page["lines"]):
        return "line"
    if any(present(b["text"]) for b in page["blocks"]):
        return "block"
    if any(present(c["text"]) for t in page["tables"] for c in t["cells"]):
        return "cell"
    if present(" ".join(w["text"] for w in page["words"])):
        return "page_text_only"
    return "not_found"
def check_layout(layout,ref):
    pages=layout["pages"]
    if len(pages)!=len(ref["pages"]):
        raise ValueError("page count mismatch")
    checks=[]
    for p,r in zip(pages,ref["pages"]):
        checks.append({"page":p["page"],"expectedBlank":bool(r.get("blank")),"state":p["state"],"blankMatch":bool(r.get("blank"))==(p["state"]=="blank"),"words":len(p["words"]),"lines":len(p["lines"]),"blocks":len(p["blocks"]),"headingCandidates":len(p["headings"]),"tableCandidates":len(p["tables"]),"cells":sum(len(t["cells"]) for t in p["tables"]),"mergedCellCandidates":sum(c["rowSpan"]>1 or c["columnSpan"]>1 for t in p["tables"] for c in t["cells"]),"weekdayBands":len(p["weekdayBands"]),"groupLegendAB":p["groupLegendAB"],"requiresVisualReview":p["requiresVisualReview"],"visualRegions":len(p["visualRegions"]),"sectionCandidates":len(p["sectionCandidates"]),"scopeCandidates":len(p["scopeCandidates"]),"deadlineRowCandidates":sum(s["kind"]=="deadline_row" for s in p["scopeCandidates"]),"groupCellCandidates":sum(len(s["groupCells"]) for s in p["scopeCandidates"])})
    anchors=[{"id":f["id"],"page":f["page"],"category":f["category"],"anchor":page_anchor(pages[f["page"]-1],f["sourceQuote"])} for f in ref["facts"]]
    return {"pages":checks,"anchors":dict(Counter(a["anchor"] for a in anchors)),"anchorDetails":anchors}
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--pdf-dir",type=Path,help="Use local exact original filenames instead of downloading")
    ap.add_argument("--candidate-dir",type=Path,help="Optional standardized facts <school>-<grade>.json")
    ap.add_argument("--output",type=Path,default=Path("quality-v50-results/report.json"))
    ap.add_argument("--layout-dir",type=Path,help="Optional private local layout JSON output; never publish as CI artifact")
    args=ap.parse_args()
    manifest=read_json(ROOT/"tests/quality/w50-incident-sources.json")
    golden=read_json(ROOT/"tests/quality/w50-golden-review.json")
    report={"schemaVersion":1,"referenceStatus":golden["status"],"accuracyClaim":None,"modelCalls":0,"productionWrites":0,"cases":[]}
    start=time.monotonic()
    for src in manifest["sources"]:
        key=src["school"]+"-"+src["grade"]
        row={"case":key,"sha256":src["sha256"],"status":"failed"}
        t=time.monotonic()
        try:
            ref=next(r for r in golden["cases"] if r["school"]==src["school"] and r["grade"]==src["grade"])
            if ref["sha256"]!=src["sha256"]:
                raise ValueError("reference hash mismatch")
            layout=analyse(original(src,args.pdf_dir))
            if len(layout["pages"])!=src["pages"]:
                raise ValueError("manifest page count mismatch")
            row.update(check_layout(layout,ref))
            if args.layout_dir:
                args.layout_dir.mkdir(parents=True,exist_ok=True)
                (args.layout_dir/(key+".json")).write_text(json.dumps(layout,ensure_ascii=False,indent=2),encoding="utf-8")
            if args.candidate_dir:
                row["comparison"]=compare(ref,read_json(args.candidate_dir/(key+".json")))
            row["status"]="completed" if all(p["blankMatch"] for p in row["pages"]) else "blank_mismatch"
        except Exception as e:
            # Exception messages can include text or URLs; report class only.
            row["errorType"]=type(e).__name__
        row["seconds"]=round(time.monotonic()-t,3)
        report["cases"].append(row)
        print(key,row["status"],row.get("anchors",{}),flush=True)
    report["seconds"]=round(time.monotonic()-start,3)
    report["summary"]={"completed":sum(c["status"]=="completed" for c in report["cases"]),"pages":sum(len(c.get("pages",[])) for c in report["cases"]),"blankMatches":sum(p["blankMatch"] for c in report["cases"] for p in c.get("pages",[])),"anchors":dict(sum((Counter(c.get("anchors",{})) for c in report["cases"]),Counter()))}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return 0 if report["summary"]["completed"]==len(manifest["sources"]) else 1
if __name__=="__main__":
    raise SystemExit(main())
