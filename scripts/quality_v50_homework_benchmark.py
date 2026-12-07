"""Independent homework-only source-reference benchmark (not a release gate)."""
import argparse
import json
import time
from pathlib import Path
from collections import Counter
from quality_v50_homework import interpret, norm
from quality_v50_benchmark import ROOT, original, read_json

FIELDS = ("day","group","repeatDays","requirement","selection","occurrences","timesPerOccurrence","submissionDay","durationMin","durationMax")
def text_relation(ref, candidate):
    expected=norm(ref.get("sourceQuote"))
    actual=norm(candidate.get("sourceQuote"))
    if not expected or not actual:
        return None
    if expected==actual:
        return "exact_source_text"
    # A containment match is only a link to the source. It is NOT proof
    # that the assignment retains all instructions or correct semantics.
    if (" "+expected+" ") in (" "+actual+" ") or (" "+actual+" ") in (" "+expected+" "):
        return "containment_review"
    return None
def compare_homework(ref, candidate):
    if ref["sha256"]!=candidate["sha256"]:
        raise ValueError("source hash mismatch")
    references=[f for f in ref["facts"] if f["category"]=="homework"]
    actual=candidate["facts"]
    matches=[]; used=set()
    for f in references:
        options=[]
        for i,c in enumerate(actual):
            if i in used or f["page"]!=c["page"]:
                continue
            relation=text_relation(f,c)
            if relation:
                options.append((i,relation))
        exact=[o for o in options if o[1]=="exact_source_text"]
        choice=exact if exact else options
        if len(choice)!=1:
            matches.append({"reference":f["id"],"state":"manual_review","reason":"ambiguous" if choice else "no_source_text_match"})
            continue
        i,relation=choice[0];used.add(i);c=actual[i]
        differences=[]
        for k in FIELDS:
            if k not in f and k not in ("day","group","repeatDays"):
                continue
            v,w=f.get(k),c.get(k)
            if k=="repeatDays":v,w=sorted(v or []),sorted(w or [])
            if v!=w:differences.append(k)
        if norm(f.get("subject"))!=norm(c.get("subject")):
            differences.append("subject")
        matches.append({"reference":f["id"],"candidate":i,"state":relation,"differentFields":differences,"scopeMode":c.get("scopeMode")})
    return {"references":len(references),"candidates":len(actual),"matches":matches,"unmatchedCandidates":[i for i in range(len(actual)) if i not in used],"pending":candidate["pending"],"summary":{"exactSourceText":sum(m["state"]=="exact_source_text" for m in matches),"containmentReview":sum(m["state"]=="containment_review" for m in matches),"manualReview":sum(m["state"]=="manual_review" for m in matches),"linkedWithFieldDifferences":sum(bool(m.get("differentFields")) for m in matches),"exactTextAndFields":sum(m["state"]=="exact_source_text" and not m.get("differentFields") for m in matches)}}
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--pdf-dir",type=Path)
    ap.add_argument("--output",type=Path,default=Path("quality-v503-results/report.json"))
    args=ap.parse_args()
    manifest=read_json(ROOT/"tests/quality/w50-incident-sources.json")
    golden=read_json(ROOT/"tests/quality/w50-golden-review.json")
    report={"schemaVersion":1,"referenceStatus":golden["status"],"accuracyClaim":None,"modelCalls":0,"productionWrites":0,"cases":[]}
    start=time.monotonic()
    for src in manifest["sources"]:
        row={"case":src["school"]+"-"+src["grade"],"status":"failed"}
        try:
            ref=next(r for r in golden["cases"] if r["school"]==src["school"] and r["grade"]==src["grade"])
            candidate=interpret(original(src,args.pdf_dir))
            row.update(compare_homework(ref,candidate));row["status"]="completed"
        except Exception as e:
            row["errorType"]=type(e).__name__
        report["cases"].append(row)
        print(row["case"],row["status"],row.get("summary",{}),flush=True)
    report["seconds"]=round(time.monotonic()-start,3)
    report["summary"]={"completed":sum(c["status"]=="completed" for c in report["cases"]),"references":sum(c.get("references",0) for c in report["cases"]),"candidates":sum(c.get("candidates",0) for c in report["cases"]),**dict(sum((Counter(c.get("summary",{})) for c in report["cases"]),Counter()))}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return 0 if report["summary"]["completed"]==len(manifest["sources"]) else 1
if __name__=="__main__":
    raise SystemExit(main())
