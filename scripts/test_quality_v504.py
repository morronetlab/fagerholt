import unittest
import pymupdf as pdf
from quality_v50_layout import analyse
from quality_v50_activities import clock,date_scope,deduplicate,interpret_activities,timed_band_fallback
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

    def test_equipment_heading_separate_evidence(self):
        with pdf.open() as doc:
            p=doc.new_page()
            p.insert_text((40,50),'Det er viktig at alle elevene har med:',fontsize=11)
            p.insert_text((58,75),'- Gymtøy på mandager',fontsize=11)
            p.insert_text((58,100),'- Innesko på skolen',fontsize=11)
            l=analyse(doc.tobytes())
        fs=interpret_packing(l,2026,50)['facts'];by={f['text']:f for f in fs}
        self.assertEqual(by['gymtøy']['day'],'Mandag')
        self.assertTrue(by['innesko']['standing'])
        self.assertEqual(by['gymtøy']['requirement'],'required')
        self.assertIn('viktig at',by['gymtøy']['instructionEvidence']['sourceQuote'])
        self.assertNotIn('Husk å ta med',by['gymtøy']['sourceQuote'])
    def test_timed_band_without_table(self):
        with pdf.open() as doc:
            p=doc.new_page()
            for j,d in enumerate(['Mandag','Tirsdag','Onsdag','Torsdag','Fredag']):
                p.insert_text((100+j*90,40),d,fontsize=10)
            for i,(start,end) in enumerate([('08:30','09:30'),('09:45','10:45'),('11:00','12:00')]):
                y=80+i*65
                p.insert_text((32,y),start+'-',fontsize=10)
                p.insert_text((32,y+15),end,fontsize=10)
                for j in range(5):p.insert_text((105+j*90,y+5),'Gym' if j==3 else 'Norsk',fontsize=10)
            l=analyse(doc.tobytes())
        l['pages'][0]['tables']=[]
        fs,pending=timed_band_fallback(l,l['pages'][0])
        self.assertEqual(len(fs),15)
        self.assertTrue(any(f['day']=='Torsdag' and f['text']=='Gym' and f['time']=='09:45–10:45' for f in fs))
        self.assertTrue(any(q['reason']=='timed_band_merged_cells_review' for q in pending))

    def test_activity_time_in_continuation(self):
        l=self.layout(['Onsdag er det rød dag på skolen. Det blir ulike aktiviteter fra kl. 09-11.'])
        facts=interpret_activities(l,2026,50)['facts']
        self.assertTrue(any(f['time']=='09:00–11:00' and f['day']=='Onsdag' for f in facts))
    def test_cross_source_dates_and_conflicting_times(self):
        from quality_v50_reconcile import reconcile_activities
        a={'page':1,'category':'events','kind':'practical','text':'Nissefest med grøt','sourceQuote':'Nissefest med grøt','day':'Onsdag','group':None,'time':None,'sourceId':'a','sourceRegion':[0,0,10,10],'scopeMode':'compact_day_overview'}
        b={**a,'page':2,'text':'Nissefest','sourceQuote':'Nissefest','sourceId':'b','date':'2026-12-09','scopeMode':'dated_row'}
        facts=reconcile_activities([a.copy(),b.copy()],[])
        self.assertEqual(len(facts),1)
        self.assertEqual(facts[0]['date'],'2026-12-09')
        self.assertEqual(facts[0]['additionalEvidence'][0]['sourceId'],'b')
        p=[]
        facts=reconcile_activities([{**a,'time':'09:00'},{**b,'time':'10:00'}],p)
        self.assertEqual(len(facts),2)
        self.assertTrue(p)
    def test_identical_ab_pair_not_broadcast_without_geometry(self):
        from quality_v50_reconcile import reconcile_activities
        a={'page':1,'category':'events','kind':'timetable','text':'FYSAK','sourceQuote':'FYSAK','day':'Tirsdag','group':'A','time':'13:00','sourceId':'a','sourceRegion':[10,20,30,40]}
        b={**a,'group':'B','sourceId':'b','sourceRegion':[30,20,50,40]}
        fs=reconcile_activities([a.copy(),b.copy()],[])
        self.assertEqual(len(fs),1)
        self.assertEqual(fs[0]['groupCoverage'],['A','B'])
        self.assertEqual(len(reconcile_activities([a.copy(),{**b,'sourceRegion':[100,20,120,40]}],[])),2)
    def test_same_named_events_different_groups_preserved(self):
        from quality_v50_reconcile import reconcile_activities
        a={'page':1,'category':'events','kind':'practical','text':'Juleverksted','sourceQuote':'Juleverksted','day':'Onsdag','group':'A','time':'09:00','sourceId':'a','sourceRegion':[0,0,10,10],'scopeMode':'compact_day_overview'}
        b={**a,'group':'B','page':2,'sourceId':'b','scopeMode':'explicit_narrative'}
        self.assertEqual(len(reconcile_activities([a,b],[])),2)

    def test_explicit_sequence_does_not_invent_later_times(self):
        from quality_v50_activities import explicit_event_sequence
        p={'page':1,'filledRegions':[{'id':'fill','box':[100,100,190,220]}],
           'lines':[{'id':'a','text':'Grøt kl.11.30','box':[110,110,175,123]},
                    {'id':'b','text':'+utvidet','box':[110,139,175,152]},
                    {'id':'c','text':'friminutt','box':[110,154,175,167]},
                    {'id':'d','text':'Julefilm','box':[110,190,175,203]}]}
        old=[{'day':'Tirsdag','sourceRegion':[110,154,175,167]}]
        fs=explicit_event_sequence({'sha256':'x'},p,[10,100,190,280,370,460],90,[(100,140,'11:00–12:00','a'),(180,220,'12:00–13:00','b')],old)
        self.assertEqual([(f['text'],f['time']) for f in fs],[('Grøt kl.11.30','11:30'),('utvidet friminutt',None),('Julefilm',None)])
        self.assertTrue(all(f['additionalEvidence'][0]['sourceId']=='fill' for f in fs))
    def test_packing_block_across_cells_not_reread(self):
        from quality_v50_packing import packing_units
        cells=[]
        for i,day in enumerate(['Mandag','Tirsdag','Onsdag','Torsdag','Fredag']):
            cells.append({'id':'h'+str(i),'text':day,'box':[i*100,0,(i+1)*100,20],'row':0,'column':i})
        cells.append({'id':'c','text':'Ta med gymsko.','box':[400,20,500,100],'row':1,'column':4})
        p={'tables':[{'cells':cells,'box':[0,0,500,100]}],'groupLegendAB':False,'blocks':[{'id':'b','box':[301,30,480,60],'text':'Ta med gymsko.','lineIds':['l']}],'lines':[{'id':'l','text':'Ta med gymsko.','box':[410,30,480,45]}]}
        units=packing_units(p)
        self.assertEqual(len(units),1)
        self.assertEqual(units[0][3],'Fredag')

if __name__=='__main__':unittest.main()



