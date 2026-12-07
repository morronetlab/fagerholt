import hashlib
import unittest
import pymupdf as pdf
from quality_v50_layout import analyse
from quality_v50_score import compare
from quality_v50_benchmark import check_layout
class LayoutTests(unittest.TestCase):
    def test_blank_and_visual_only_differ(self):
        with pdf.open() as doc:
            doc.new_page()
            p=doc.new_page()
            p.draw_rect(pdf.Rect(20,20,100,100),fill=(0,0,0))
            p=doc.new_page()
            p.insert_text((40,40),"Lekser")
            p.insert_text((40,70),"Innen torsdag:")
            for i,d in enumerate(["Mandag","Tirsdag","Onsdag","Torsdag","Fredag"]):
                p.insert_text((30+110*i,100),d)
            data=doc.tobytes()
        result=analyse(data)
        self.assertEqual(result["sha256"],hashlib.sha256(data).hexdigest())
        self.assertEqual([p["state"] for p in result["pages"]],["blank","visual_only","text"])
        p=result["pages"][2]
        self.assertTrue(any(h["day"]=="Torsdag" for h in p["headings"]))
        self.assertTrue(p["weekdayBands"])
        self.assertEqual(result,analyse(data))
    def test_table_geometry(self):
        with pdf.open() as doc:
            p=doc.new_page()
            for x in (40,140,240):
                p.draw_line((x,40),(x,140))
            for y in (40,90,140):
                p.draw_line((40,y),(240,y))
            p.insert_text((50,65),"Norsk")
            p.insert_text((150,65),"Torsdag")
            data=doc.tobytes()
        result=analyse(data)
        self.assertTrue(result["pages"][0]["tables"])
        self.assertTrue(any("Norsk" in c["text"] for t in result["pages"][0]["tables"] for c in t["cells"]))
class ScoreTests(unittest.TestCase):
    def fact(self,id="a",**kw):
        return {"id":id,"category":"homework","text":"Les side 12","day":"Torsdag","group":None,**kw}
    def compare(self,ref,actual):
        return compare({"sha256":"x","facts":ref},{"sha256":"x","facts":actual})
    def test_exact_before_mismatch(self):
        r=self.fact()
        report=self.compare([r],[{**r,"day":"Mandag"},r,r])
        self.assertEqual(report["byKind"]["content"],{"exact_match":1,"candidate_review":1,"duplicate_candidate":1})
    def test_wrong_day_group_required_and_repetition(self):
        r=self.fact(requirement="required",repeatDays=["Mandag"])
        report=self.compare([r],[{**r,"day":"Onsdag","group":"A","requirement":"optional","repeatDays":[]}])
        self.assertEqual(set(report["findings"][0]["fields"]),{"day","group","requirement","repeatDays"})
    def test_paraphrase_needs_review(self):
        r=self.fact()
        report=self.compare([r],[{**r,"text":"Les den tolvte siden"}])
        self.assertEqual(report["byKind"]["content"],{"reference_review":1,"candidate_review":1})
        self.assertIsNone(report["accuracyClaim"])
    def test_hash_mismatch(self):
        with self.assertRaises(ValueError):
            compare({"sha256":"a","facts":[]},{"sha256":"b","facts":[]})
    def test_separate_timetable(self):
        r=self.fact(category="events",kind="timetable")
        report=self.compare([r],[{**r,"kind":"event"}])
        self.assertEqual(report["byKind"]["timetable"],{"reference_review":1})
        self.assertEqual(report["byKind"]["content"],{"candidate_review":1})
if __name__=="__main__":
    unittest.main()
