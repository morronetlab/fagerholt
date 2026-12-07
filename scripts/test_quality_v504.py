import unittest
import pymupdf as pdf
from quality_v50_layout import analyse
from quality_v50_activities import clock,date_scope,deduplicate,interpret_activities
from quality_v50_packing import interpret_packing
from quality_v50_activities_benchmark import compare

class Tests(unittest.TestCase):
    def layout(self,lines):
        with pdf.open() as doc:
            p=doc.new_page()
            for i,line in enumerate(lines):p.insert_text((40,50+25*i),line,fontsize=11)
            return analyse(doc.tobytes())
    def test_time_and_date(self):
        self.assertEqual(clock('kl. 09-11'),'09:00–11:00')
        self.assertEqual(clock('08:30-09:30'),'08:30–09:30')
        self.assertEqual(date_scope('Onsdag 16. desember',2026,50),('2026-12-16','Onsdag','future'))
        self.assertEqual(date_scope('Onsdag 9.desember',2026,50),('2026-12-09','Onsdag','current'))
    def test_recurring_and_future_events(self):
        l=self.layout(['Leksehjelp mandag og onsdag for de som er påmeldt.','Onsdag 16. desember er det julegudstjeneste.','Vi fortsetter med daglige adventsamlinger.'])
        fs=interpret_activities(l,2026,50)['facts']
        self.assertEqual({f['day'] for f in fs if f['text'].lower()=='leksehjelp'},{'Mandag','Onsdag'})
        self.assertTrue(all(f['condition']=='påmeldt' for f in fs if f['text'].lower()=='leksehjelp'))
        self.assertFalse(any('julegudstjeneste' in f['text'].lower() for f in fs))
        self.assertTrue(any(len(f.get('repeatDays',[]))==5 for f in fs))
    def test_equipment_requirements(self):
        l=self.layout(['På torsdag må alle ha gymtøy og gymsko.','På onsdag kan du gjerne ha med nisselue om du vil.','Husk postmappen i sekken hver dag.','Ikke ta med badetøy.'])
        fs=interpret_packing(l,2026,50)['facts'];by={f['text']:f for f in fs}
        self.assertEqual(by['gymtøy']['day'],'Torsdag')
        self.assertEqual(by['gymsko']['requirement'],'required')
        self.assertEqual(by['nisselue']['requirement'],'optional')
        self.assertEqual(by['postmappe']['repeatDays'],['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'])
        self.assertNotIn('badetøy',by)
    def test_dedup_preserves_groups_and_repetition(self):
        f={'category':'events','kind':'timetable','text':'Gym','day':'Mandag','group':'A','time':'09:00','sourceId':'a','page':1,'sourceRegion':[0,0,1,1]}
        self.assertEqual(len(deduplicate([f,{**f,'sourceId':'b'},{**f,'group':'B'},{**f,'time':'10:00'}])),3)
    def test_compare_separates_timetable_and_packing(self):
        r={'id':'a','page':1,'category':'events','kind':'timetable','text':'Gym','day':'Mandag','group':'A','time':'09:00'}
        p={'id':'b','page':1,'category':'packing','text':'Gymtøy','day':'Mandag','group':None,'requirement':'required'}
        report=compare({'sha256':'x','facts':[r,p]},{'sha256':'x','facts':[{**r,'group':'B'},{**p,'requirement':'optional'}],'pending':[]})
        self.assertEqual(report['summary']['timetable']['fieldDifferences'],{'group':1})
        self.assertEqual(report['summary']['packing']['fieldDifferences'],{'requirement':1})
        self.assertIsNone(report['accuracyClaim'])
    def test_future_and_group_equipment_not_broadcast(self):
        l=self.layout(['Onsdag 16. desember: ta med nisselue.','Gruppe A må ha med gymtøy.','Husk handlenett eller pose.'])
        fs=interpret_packing(l,2026,50)['facts']
        self.assertFalse(any(f['text'] in ('nisselue','gymtøy') for f in fs))
        self.assertTrue(any(f['text']=='handlenett eller pose' and f['alternative'] for f in fs))

if __name__=='__main__':unittest.main()
