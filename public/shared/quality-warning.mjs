/** Human-facing quality message, not a diagnosis of a child's work. */
export function qualityWarning(plan){
 const q=plan?.qualityReview;if(q?.status!=='partial')return null;
 if(q.reason==='review_failed')return 'Kvalitetskontrollen kunne ikke fullføres';
 const categories=new Set((q.finalIssues||[]).map(i=>i.category));
 if(plan.packingAudit?.status==='attention')categories.add('packing');
 if(categories.size===1){
  const type=[...categories][0];
  return ({packing:'Pakkelisten kan være ufullstendig',homework:'Lekser eller frister må kontrolleres',vocabulary:'Gloselisten kan være ufullstendig',events:'Dagsprogrammet må kontrolleres',attendance:'Oppmøteinformasjonen må kontrolleres',notices:'Beskjeder må kontrolleres'})[type]||'Ukeplanen er ikke fullt verifisert';
 }
 return q.reason==='source_unverified'?'Original-PDF kunne ikke verifiseres fullt ut':'Deler av ukeplanen må kontrolleres';
}
