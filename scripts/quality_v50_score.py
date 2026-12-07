"""Conservative comparison of standardized candidate facts. No AI judge."""
from collections import Counter
from quality_v50_layout import norm

FIELDS=("day","group","date","time","requirement","repeatDays","selection","occurrences","timesPerOccurrence","submissionDay","scope","condition","every","standing","subject","audience","order")
def kind(f):
    return "timetable" if f.get("kind") in ("timetable","timetable_reference") else "content"
def identities(f):
    return {norm(f.get("text"))}-{""}
def compatible(a,b):
    return kind(a)==kind(b) and (a["category"]==b["category"] or a.get("allowedCategory")==b["category"])
def differences(a,b):
    out=[]
    for field in FIELDS:
        if field not in a and field not in ("day","group"):
            continue
        v,w=a.get(field),b.get(field)
        if field=="repeatDays":
            v,w=sorted(v or []),sorted(w or [])
        elif isinstance(v,str) and isinstance(w,str):
            v,w=norm(v),norm(w)
        if v!=w:
            out.append(field)
    if a["category"]=="vocabulary" and [norm(x) for x in a.get("words",[])]!=[norm(x) for x in b.get("words",[])]:
        out.append("words")
    return out
def compare(reference,candidate):
    """One-to-one exact text matches; never label an ambiguous paraphrase false.
    Unmatched records are review queues, not verified omissions/hallucinations.
    """
    if reference["sha256"]!=candidate["sha256"]:
        raise ValueError("source hash mismatch")
    refs=reference["facts"];actual=candidate["facts"]
    used=set();findings=[]
    # Match exact content AND expected attributes before examining differences.
    for ref in refs:
        hits=[i for i,b in enumerate(actual) if i not in used and compatible(ref,b) and identities(ref)&identities(b)]
        exact=[i for i in hits if not differences(ref,actual[i])]
        if exact:
            i=exact[0];used.add(i)
            findings.append({"reference":ref["id"],"candidate":i,"kind":kind(ref),"status":"exact_match"})
        else:
            findings.append({"reference":ref["id"],"kind":kind(ref),"status":"pending"})
    for ref,finding in zip(refs,findings):
        if finding["status"]!="pending":
            continue
        hits=[i for i,b in enumerate(actual) if i not in used and compatible(ref,b) and identities(ref)&identities(b)]
        if len(hits)==1:
            i=hits[0];used.add(i)
            finding.update(candidate=i,status="field_mismatch",fields=differences(ref,actual[i]))
        else:
            finding.update(status="reference_review",reason="ambiguous" if hits else "no_exact_text_match")
    for i,b in enumerate(actual):
        if i in used:
            continue
        duplicate=any(compatible(a,b) and identities(a)&identities(b) and not differences(a,b) for j,a in enumerate(actual) if j in used)
        findings.append({"candidate":i,"kind":kind(b),"status":"duplicate_candidate" if duplicate else "candidate_review"})
    return {"status":"provisional_exact_comparison","referenceCount":len(refs),"candidateCount":len(actual),"byKind":{k:dict(Counter(f["status"] for f in findings if f["kind"]==k)) for k in ("content","timetable")},"findings":findings,"accuracyClaim":None}
