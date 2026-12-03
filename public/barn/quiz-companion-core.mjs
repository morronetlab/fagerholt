/** Quiz encouragement is cosmetic: never changes answers, points or progression. */
export const QUIZ_MESSAGES=Object.freeze({
 ready:['Klar for et nytt ord?','Vi tar ett ord om gangen!','Dette øver vi på sammen.','Jeg er med deg!','Hva tror du?','Bruk tiden du trenger.','Nå er det din tur!','Tenk litt, så prøver vi.','Du er godt i gang.','Klar for neste utfordring?'],
 correct:['Jaaa, det stemmer!','Så bra jobbet!','Der satt den!','Flott, du husket det!','Godt tenkt!','Hurra, riktig svar!','Du får det til!','Skikkelig bra innsats!','Se der, ja!','Et ord til på plass!'],
 retry:['Godt forsøk! Vi øver litt mer.','Det er slik vi lærer.','Nå kjenner vi ordet litt bedre.','Vi tar det i vårt tempo.','Bra at du prøvde!','Det går fint, vi øver videre.','Et nytt forsøk kommer.','Øving gjør oss tryggere.','Hvert forsøk teller.','Vi lærer noe nytt sammen.'],
 review:['Nå øver vi litt ekstra.','Vi tar noen ord en gang til.','Dette har vi sett før!','Klar for en liten repetisjon?','Vi bygger videre på det du kan.','Et ord om gangen.','Her får vi en ny sjanse.','Litt mer øving hjelper.','Nå blir ordene mer kjente.','Vi fortsetter sammen!'],
 done:['Vi klarte det! Flott innsats!','Hurra, du fullførte økten!','Takk for at vi øvde sammen!','Du jobbet deg gjennom alle oppgavene!','Så fint at du tok deg tid til å øve.','Nå har du lært litt mer!','Bra jobbet hele veien!','Du fullførte, hurra!','Dette var en god økt.','Nå kan vi være fornøyde!'],
 reward:['Belønningen er hentet!','Hurra, quizoppdraget er fullført!','Så bra at du gjennomførte!','Oppdraget er i mål!','Feiring for innsatsen!','Du fullførte oppdraget!','Flott, vi er i mål!','Takk for en fin økt!','Ordoppdraget er ferdig!','Vi feirer at du øvde!']
});
export function quizReaction(session,mission){
 if(!session)return 'ready';
 if(session.phase==='done')return mission?.claimed?'reward':'done';
 if(session.phase==='answered')return session.answers.at(-1)?.ok?'correct':'retry';
 return session.mode==='review'||session.index>=session.baseCount?'review':'ready';
}
export function quizMessage(kind,index=0){
 const list=QUIZ_MESSAGES[kind]||QUIZ_MESSAGES.ready;
 return list[Math.abs(Number.isSafeInteger(index)?index:0)%list.length];
}
