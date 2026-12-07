import unittest
from quality_v50_unified import merge_candidates,interpret
import pymupdf as pdf
class Tests(unittest.TestCase):
    def layout(self):
        return {'sha256':'test','pages':[{'page':1,'state':'text','width':600,'height':800,'words':[{'id':'w','text':'Gymtøy','box':[10,10,60,20]}],'lines':[{'id':'l','text':'Gymtøy','box':[10,10,60,20]}],'blocks':[],'tables':[]},{'page':2,'state':'blank','width':600,'height':800,'words':[],'lines':[]}]}
    def f(self,**kw):
        return {'id':'a','category':'packing','page':1,'text':'Gymtøy','sourceQuote':'Gymtøy','sourceId':'l','sourceRegion':[10,10,60,20],'day':'Torsdag','group':None,'requirement':'required',**kw}
    def merge(self,fs,pending=None):
        return merge_candidates(self.layout(),{'packing':{'facts':fs,'pending':pending or []}},2026,50)
    def test_exact_duplicate_only(self):
        a=self.f();b={**a,'id':'b'}
        r=self.merge([a,b])
        self.assertEqual(len(r['facts']),1)
        self.assertEqual(len(r['audit']),1)
        self.assertEqual(r['facts'][0]['sourceStatus'],'region_text')
        self.assertFalse(r['publicationAllowed'])
    def test_group_and_requirement_preserved(self):
        a=self.f()
        r=self.merge([a,{**a,'id':'b','group':'A'},{**a,'id':'c','requirement':'optional'}])
        self.assertEqual(len(r['facts']),3)
        self.assertTrue(any(q['reason']=='conflicting_requirement' for q in r['issues']))
    def test_wrong_date_and_blank_page_quarantined(self):
        a=self.f()
        r=self.merge([{**a,'date':'2026-12-16'},{**a,'page':2}])
        self.assertEqual(len(r['quarantined']),2)
        self.assertFalse(r['facts'])
        self.assertTrue(any(q['reason']=='outside_week_action' for q in r['issues']))
    def test_cross_category_keeps_distinct_purpose(self):
        a=self.f()
        r=self.merge([a,{**a,'id':'b','category':'dayNotes'}])
        self.assertEqual(len(r['facts']),2)
        self.assertEqual(len(r['links']),1)
    def test_unknown_quote_not_verified(self):
        r=self.merge([{**self.f(),'sourceQuote':'fabricated phrase'}])
        self.assertNotEqual(r['facts'][0]['sourceStatus'],'region_text')
        self.assertTrue(r['fallback']['jobs'])
        self.assertEqual(r['fallback']['modelCalls'],0)
    def test_self_selected_days(self):
        a={**self.f(),'category':'homework','selection':'self_selected_days'}
        self.assertEqual(len(self.merge([a])['quarantined']),1)
        self.assertEqual(len(self.merge([{**a,'day':None}])['facts']),1)
    def test_empty_document_deterministic_no_publish(self):
        with pdf.open() as d:
            d.new_page();data=d.tobytes()
        a=interpret(data,2026,50);b=interpret(data,2026,50)
        a.pop('seconds');b.pop('seconds')
        self.assertEqual(a,b);self.assertFalse(a['facts']);self.assertFalse(a['publicationAllowed'])
if __name__=='__main__':unittest.main()
