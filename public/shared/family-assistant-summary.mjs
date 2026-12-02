/** Finite, non-personal vocabulary. AI may choose wording, never add facts. */
export const assistantPhrases=Object.freeze({
 conflict:['Se på kalenderkonflikten først.','Start med å avklare overlappende avtaler.'],
 school:['Prioriter beskjeden fra skolen.','Sjekk skolebeskjeden før dere planlegger videre.'],
 homework:['Sett av tid til leksene som nærmer seg fristen.','Ta en titt på leksene med nærmeste frist.'],
 packing:['Det kan være lurt å gjøre utstyret klart.','Start med å sjekke hva som må pakkes.'],
 weather:['Ta høyde for værmeldingen når dere pakker.','Sjekk værmeldingen før dere gjør sekken klar.'],
 activity:['Se over familiens kommende avtaler.','Ta en titt på aktivitetene de neste dagene.']
});
export function assistantFocus(model){const type=model?.insights?.[0]?.type;return !model?.missing&&Object.hasOwn(assistantPhrases,type)?type:null;}
export function assistantSummary(model,phrase){
 const focus=assistantFocus(model);
 return focus&&assistantPhrases[focus].includes(phrase)?phrase:model.summary;
}
