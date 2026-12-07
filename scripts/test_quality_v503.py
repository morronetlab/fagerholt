import unittest
import pymupdf as pdf
from quality_v50_homework import interpret
from quality_v50_homework_benchmark import compare_homework

class HomeworkTests(unittest.TestCase):
    def table(self,rows):
        with pdf.open() as doc:
            p=doc.new_page()
            xs=[30,130,450,550]
            ys=[40+45*i for i in range(len(rows)+1)]
            for x in xs:p.draw_line((x,ys[0]),(x,ys[-1]))
            for y in ys:p.draw_line((xs[0],y),(xs[-1],y))
            for i,row in enumerate(rows):
                for j,text in enumerate(row):
                    p.insert_text((xs[j]+5,ys[i]+20),text,fontsize=10)
            return doc.tobytes()
    def test_deadline_column_not_handout_day(self):
        data=self.table([["Fag","Lekser","Frist"],["Norsk","Gjør arket fra mandag.","Torsdag"],["English","Read pages 10-12.","Wednesday"],["Matte","Gjør side 9.",""]])
        f=interpret(data)["facts"]
        self.assertEqual(len(f),3)
        self.assertEqual([(x["subject"],x["day"]) for x in f],[("Norsk","Torsdag"),("English","Onsdag"),("Matte",None)])
        self.assertTrue(all(x["sourceId"] and x["sourceRegion"] for x in f))
        self.assertEqual(interpret(data),interpret(data))
    def test_book_title_is_not_group(self):
        data=self.table([["Fag","Lekser","Frist"],["Matte","Gjør side 99 i Matemagisk 5a.","Fredag"]])
        self.assertEqual(len(interpret(data)["facts"]),1)
    def test_explicit_group_is_not_broadcast(self):
        data=self.table([["Fag","Lekser","Frist"],["Matte","Gruppe A gjør side 5.","Fredag"]])
        r=interpret(data)
        self.assertFalse(r["facts"])
        self.assertIn("group_scope_requires_review",[x["reason"] for x in r["pending"]])
    def test_empty_page_has_no_tasks(self):
        with pdf.open() as doc:
            doc.new_page()
            self.assertEqual(interpret(doc.tobytes())["facts"],[])
    def test_comparator_flags_wrong_scope_even_with_exact_text(self):
        f={"id":"a","category":"homework","page":1,"sourceQuote":"Les side 12","day":"Torsdag","group":None,"repeatDays":[],"subject":"Norsk"}
        c={"sha256":"abc","facts":[{**f,"day":"Mandag"}],"pending":[]}
        result=compare_homework({"sha256":"abc","facts":[f]},c)
        self.assertEqual(result["summary"]["exactSourceText"],1)
        self.assertEqual(result["summary"]["linkedWithFieldDifferences"],1)
        self.assertEqual(result["summary"]["exactTextAndFields"],0)
    def test_containment_is_review_not_accuracy(self):
        f={"id":"a","category":"homework","page":1,"sourceQuote":"Les side 12 og skriv svar","day":None,"group":None,"repeatDays":[]}
        c={"sha256":"abc","facts":[{**f,"sourceQuote":"Les side 12"}],"pending":[]}
        r=compare_homework({"sha256":"abc","facts":[f]},c)
        self.assertEqual(r["summary"]["containmentReview"],1)
        self.assertEqual(r["summary"]["exactTextAndFields"],0)

if __name__=="__main__":
    unittest.main()
