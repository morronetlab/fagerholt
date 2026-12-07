import unittest
import pymupdf as pdf
from quality_v50_layout import analyse
from quality_v50_other import interpret_other,split_subject_lines
from quality_v50_other_benchmark import compare
class Tests(unittest.TestCase):
    def layout(self,lines):
        with pdf.open() as doc:
            p=doc.new_page()
            for i,s in enumerate(lines):p.insert_text((40,50+i*25),s,fontsize=11)
            return analyse(doc.tobytes())
    def test_goals_keep_subject_and_sentence(self):
        self.assertEqual(split_subject_lines('Ukas mål\nNorsk:\nJeg kan lese.\nJeg kan skrive.\nMatte:\nJeg kan telle.','learningGoals'),[('Norsk','Jeg kan lese. Jeg kan skrive.'),('Matte','Jeg kan telle.')])
    def test_future_notice_not_current_activity(self):
        f=interpret_other(self.layout(['Onsdag 16. desember kl 1800 er det juleavslutning.']),2026,50)['facts']
        self.assertTrue(any(x['category']=='notices' and x.get('scope')=='future' and x.get('date')=='2026-12-16' and x.get('time')=='18:00' for x in f))
    def test_absence_not_attendance_and_privacy(self):
        f=interpret_other(self.layout(['Meld det inn i Visma før kl. 08.15','Epost: teacher@example.com']),2026,50)['facts']
        self.assertTrue(any(x['category']=='notices' and x.get('kind')=='standing_rule' for x in f))
        self.assertFalse(any(x['category'] in ('attendance','dayNotes') or '@' in x['text'] for x in f))
    def test_homework_not_learning_goal(self):
        f=interpret_other(self.layout(['Lekser:','Norsk: Gjør oppgave 2.']),2026,50)['facts']
        self.assertFalse(any(x['category']=='learningGoals' for x in f))
    def test_empty_page(self):
        self.assertEqual(interpret_other(self.layout([]),2026,50)['facts'],[])
    def test_word_order_and_scope_comparison(self):
        f={'id':'x','category':'vocabulary','page':1,'text':'a – b; c – d','day':None,'group':None,'words':['a – b','c – d']}
        r=compare({'sha256':'x','facts':[f]},{'sha256':'x','facts':[{**f,'words':['c – d','a – b']}],'pending':[]})
        self.assertEqual(r['summary']['vocabulary']['fieldDifferences'],{'words':1})
        self.assertEqual(r['wordCounts']['exactMultisetOverlap'],2)
    def test_no_promotion_of_unmatched_reference(self):
        f={'id':'x','category':'notices','page':1,'text':'Møte kl 10','day':'Mandag','group':None}
        r=compare({'sha256':'x','facts':[f]},{'sha256':'x','facts':[],'pending':[]})
        self.assertEqual(r['summary']['notices']['counts'],{'reference_review':1})
        self.assertIsNone(r['accuracyClaim'])
if __name__=='__main__':unittest.main()
