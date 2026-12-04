/** Exercise retained local family functionality via its existing saved route,
 * not via the retired public acquisition path. Only used by browser tests. */
export async function openLegacyFamily(page,{add=false}={}){
 await page.evaluate(()=>history.replaceState({skoleukaRouteV1:true,view:'family',explicit:true},'',location.href));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#family-view').waitFor({state:'visible'});
 if(add)await page.locator('#family-empty-add').click();
}
