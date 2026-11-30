import {schoolCalendar,dayDate} from '../shared/calendar.mjs';
// Fixed, versioned first year. Never recycle identifiers to represent new objects.
export const ROOM_CATALOG=Object.freeze([
 {
  "id": "2026-w49-a",
  "year": 2026,
  "week": 49,
  "name": "Magisk lykt",
  "slot": "light",
  "threshold": 50
 },
 {
  "id": "2026-w49-b",
  "year": 2026,
  "week": 49,
  "name": "Eventyrkrystall",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2026-w50-a",
  "year": 2026,
  "week": 50,
  "name": "Vinterpute",
  "slot": "furniture",
  "threshold": 50
 },
 {
  "id": "2026-w50-b",
  "year": 2026,
  "week": 50,
  "name": "Snøkule",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2026-w51-a",
  "year": 2026,
  "week": 51,
  "name": "Julekrans",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2026-w51-b",
  "year": 2026,
  "week": 51,
  "name": "Magisk juletre",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2026-w52-a",
  "year": 2026,
  "week": 52,
  "name": "Julegave",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2026-w52-b",
  "year": 2026,
  "week": 52,
  "name": "Lysende julestjerne",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2026-w53-a",
  "year": 2026,
  "week": 53,
  "name": "Nyttårslykt",
  "slot": "light",
  "threshold": 50
 },
 {
  "id": "2026-w53-b",
  "year": 2026,
  "week": 53,
  "name": "Fyrverkerikule",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w01-a",
  "year": 2027,
  "week": 1,
  "name": "Varmt teppe",
  "slot": "furniture",
  "threshold": 50
 },
 {
  "id": "2027-w01-b",
  "year": 2027,
  "week": 1,
  "name": "Iskrystall",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w02-a",
  "year": 2027,
  "week": 2,
  "name": "Liten bokhylle",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w02-b",
  "year": 2027,
  "week": 2,
  "name": "Magisk eventyrbok",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w03-a",
  "year": 2027,
  "week": 3,
  "name": "Kosebamse",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w03-b",
  "year": 2027,
  "week": 3,
  "name": "Levende lekefigur",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w04-a",
  "year": 2027,
  "week": 4,
  "name": "Vinterplante",
  "slot": "plant",
  "threshold": 50
 },
 {
  "id": "2027-w04-b",
  "year": 2027,
  "week": 4,
  "name": "Glødende vintertre",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w05-a",
  "year": 2027,
  "week": 5,
  "name": "Liten lampe",
  "slot": "light",
  "threshold": 50
 },
 {
  "id": "2027-w05-b",
  "year": 2027,
  "week": 5,
  "name": "Nordlyslampe",
  "slot": "light",
  "threshold": 100
 },
 {
  "id": "2027-w06-a",
  "year": 2027,
  "week": 6,
  "name": "Hjertepute",
  "slot": "furniture",
  "threshold": 50
 },
 {
  "id": "2027-w06-b",
  "year": 2027,
  "week": 6,
  "name": "Magisk hjertekrystall",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w07-a",
  "year": 2027,
  "week": 7,
  "name": "Vinterpynt",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w07-b",
  "year": 2027,
  "week": 7,
  "name": "Svevende snøfnugg",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w08-a",
  "year": 2027,
  "week": 8,
  "name": "Skattekiste",
  "slot": "treasure",
  "threshold": 50
 },
 {
  "id": "2027-w08-b",
  "year": 2027,
  "week": 8,
  "name": "Fortryllet skatt",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w09-a",
  "year": 2027,
  "week": 9,
  "name": "Lite frø",
  "slot": "plant",
  "threshold": 50
 },
 {
  "id": "2027-w09-b",
  "year": 2027,
  "week": 9,
  "name": "Magisk blomsterplante",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w10-a",
  "year": 2027,
  "week": 10,
  "name": "Blomsterpotte",
  "slot": "plant",
  "threshold": 50
 },
 {
  "id": "2027-w10-b",
  "year": 2027,
  "week": 10,
  "name": "Lysende vårtre",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w11-a",
  "year": 2027,
  "week": 11,
  "name": "Fuglefigur",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w11-b",
  "year": 2027,
  "week": 11,
  "name": "Magisk musikkspiller",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w12-a",
  "year": 2027,
  "week": 12,
  "name": "Fargerik dekorasjon",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w12-b",
  "year": 2027,
  "week": 12,
  "name": "Regnbuekrystall",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w13-a",
  "year": 2027,
  "week": 13,
  "name": "Lite påskeegg",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w13-b",
  "year": 2027,
  "week": 13,
  "name": "Magisk påskeegg",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w14-a",
  "year": 2027,
  "week": 14,
  "name": "Sommerfuglpynt",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w14-b",
  "year": 2027,
  "week": 14,
  "name": "Levende sommerfugl",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w15-a",
  "year": 2027,
  "week": 15,
  "name": "Lite akvarium",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w15-b",
  "year": 2027,
  "week": 15,
  "name": "Magisk vannverden",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w16-a",
  "year": 2027,
  "week": 16,
  "name": "Vårlykt",
  "slot": "light",
  "threshold": 50
 },
 {
  "id": "2027-w16-b",
  "year": 2027,
  "week": 16,
  "name": "Svevende lys",
  "slot": "light",
  "threshold": 100
 },
 {
  "id": "2027-w17-a",
  "year": 2027,
  "week": 17,
  "name": "Lite bord",
  "slot": "furniture",
  "threshold": 50
 },
 {
  "id": "2027-w17-b",
  "year": 2027,
  "week": 17,
  "name": "Fortryllet møbel",
  "slot": "furniture",
  "threshold": 100
 },
 {
  "id": "2027-w18-a",
  "year": 2027,
  "week": 18,
  "name": "Flaggpynt",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w18-b",
  "year": 2027,
  "week": 18,
  "name": "Festlig lyslenke",
  "slot": "light",
  "threshold": 100
 },
 {
  "id": "2027-w19-a",
  "year": 2027,
  "week": 19,
  "name": "Blomsterkrans",
  "slot": "plant",
  "threshold": 50
 },
 {
  "id": "2027-w19-b",
  "year": 2027,
  "week": 19,
  "name": "Magisk blomsterportal",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w20-a",
  "year": 2027,
  "week": 20,
  "name": "Festdekorasjon",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w20-b",
  "year": 2027,
  "week": 20,
  "name": "Festfyrverkeri",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w21-a",
  "year": 2027,
  "week": 21,
  "name": "Liten fontene",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w21-b",
  "year": 2027,
  "week": 21,
  "name": "Magisk vannfontene",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w22-a",
  "year": 2027,
  "week": 22,
  "name": "Sommerpute",
  "slot": "furniture",
  "threshold": 50
 },
 {
  "id": "2027-w22-b",
  "year": 2027,
  "week": 22,
  "name": "Eventyrhuske",
  "slot": "furniture",
  "threshold": 100
 },
 {
  "id": "2027-w23-a",
  "year": 2027,
  "week": 23,
  "name": "Skjellsamling",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w23-b",
  "year": 2027,
  "week": 23,
  "name": "Magisk perle",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w24-a",
  "year": 2027,
  "week": 24,
  "name": "Solpynt",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w24-b",
  "year": 2027,
  "week": 24,
  "name": "Lysende solkrystall",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w25-a",
  "year": 2027,
  "week": 25,
  "name": "Sommerlanterne",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w25-b",
  "year": 2027,
  "week": 25,
  "name": "Magisk feriekiste",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w26-a",
  "year": 2027,
  "week": 26,
  "name": "Stranddekorasjon",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w26-b",
  "year": 2027,
  "week": 26,
  "name": "Tropisk plante",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w27-a",
  "year": 2027,
  "week": 27,
  "name": "Reiseveske",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w27-b",
  "year": 2027,
  "week": 27,
  "name": "Magisk verdenskart",
  "slot": "wall",
  "threshold": 100
 },
 {
  "id": "2027-w28-a",
  "year": 2027,
  "week": 28,
  "name": "Sommerfugl",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w28-b",
  "year": 2027,
  "week": 28,
  "name": "Glødende blomstereng",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w29-a",
  "year": 2027,
  "week": 29,
  "name": "Liten seilbåt",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w29-b",
  "year": 2027,
  "week": 29,
  "name": "Magisk skip i flaske",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w30-a",
  "year": 2027,
  "week": 30,
  "name": "Sommerstein",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w30-b",
  "year": 2027,
  "week": 30,
  "name": "Regnbuefontene",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w31-a",
  "year": 2027,
  "week": 31,
  "name": "Stjernekart",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w31-b",
  "year": 2027,
  "week": 31,
  "name": "Svevende planet",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w32-a",
  "year": 2027,
  "week": 32,
  "name": "Eventyrminne",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w32-b",
  "year": 2027,
  "week": 32,
  "name": "Magisk feriealbum",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w33-a",
  "year": 2027,
  "week": 33,
  "name": "Velkomstskilt",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w33-b",
  "year": 2027,
  "week": 33,
  "name": "Skolestartskiste",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w34-a",
  "year": 2027,
  "week": 34,
  "name": "Blyantholder",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w34-b",
  "year": 2027,
  "week": 34,
  "name": "Magisk skrivebord",
  "slot": "furniture",
  "threshold": 100
 },
 {
  "id": "2027-w35-a",
  "year": 2027,
  "week": 35,
  "name": "Boksamling",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w35-b",
  "year": 2027,
  "week": 35,
  "name": "Levende bokhylle",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w36-a",
  "year": 2027,
  "week": 36,
  "name": "Liten globus",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w36-b",
  "year": 2027,
  "week": 36,
  "name": "Svevende jordklode",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w37-a",
  "year": 2027,
  "week": 37,
  "name": "Høstblader",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w37-b",
  "year": 2027,
  "week": 37,
  "name": "Magisk høsttre",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w38-a",
  "year": 2027,
  "week": 38,
  "name": "Soppdekorasjon",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w38-b",
  "year": 2027,
  "week": 38,
  "name": "Lysende sopphage",
  "slot": "plant",
  "threshold": 100
 },
 {
  "id": "2027-w39-a",
  "year": 2027,
  "week": 39,
  "name": "Eikenøttskatt",
  "slot": "treasure",
  "threshold": 50
 },
 {
  "id": "2027-w39-b",
  "year": 2027,
  "week": 39,
  "name": "Skogens krystall",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w40-a",
  "year": 2027,
  "week": 40,
  "name": "Høstpute",
  "slot": "furniture",
  "threshold": 50
 },
 {
  "id": "2027-w40-b",
  "year": 2027,
  "week": 40,
  "name": "Magisk ildsted",
  "slot": "light",
  "threshold": 100
 },
 {
  "id": "2027-w41-a",
  "year": 2027,
  "week": 41,
  "name": "Eventyrlykt",
  "slot": "light",
  "threshold": 50
 },
 {
  "id": "2027-w41-b",
  "year": 2027,
  "week": 41,
  "name": "Mystisk portal",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w42-a",
  "year": 2027,
  "week": 42,
  "name": "Gresskar",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w42-b",
  "year": 2027,
  "week": 42,
  "name": "Magisk gresskarlykt",
  "slot": "light",
  "threshold": 100
 },
 {
  "id": "2027-w43-a",
  "year": 2027,
  "week": 43,
  "name": "Mystisk kiste",
  "slot": "treasure",
  "threshold": 50
 },
 {
  "id": "2027-w43-b",
  "year": 2027,
  "week": 43,
  "name": "Svevende spøkelseslys",
  "slot": "display",
  "threshold": 100
 },
 {
  "id": "2027-w44-a",
  "year": 2027,
  "week": 44,
  "name": "Stjernedekorasjon",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w44-b",
  "year": 2027,
  "week": 44,
  "name": "Magisk månekule",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w45-a",
  "year": 2027,
  "week": 45,
  "name": "Trofé",
  "slot": "treasure",
  "threshold": 50
 },
 {
  "id": "2027-w45-b",
  "year": 2027,
  "week": 45,
  "name": "Eventyrmesterens trofé",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w46-a",
  "year": 2027,
  "week": 46,
  "name": "Gullpynt",
  "slot": "wall",
  "threshold": 50
 },
 {
  "id": "2027-w46-b",
  "year": 2027,
  "week": 46,
  "name": "Legendarisk krystall",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "2027-w47-a",
  "year": 2027,
  "week": 47,
  "name": "Jubileumsdekorasjon",
  "slot": "display",
  "threshold": 50
 },
 {
  "id": "2027-w47-b",
  "year": 2027,
  "week": 47,
  "name": "Årets magiske skatt",
  "slot": "treasure",
  "threshold": 100
 },
 {
  "id": "legacy-scarf",
  "name": "Min første eventyrdekorasjon",
  "slot": "wall"
 },
 {
  "id": "legacy-leaf",
  "name": "Skogens blad",
  "slot": "plant"
 },
 {
  "id": "legacy-star",
  "name": "Eventyrstjernen",
  "slot": "treasure"
 }
].map(Object.freeze));
export const roomWeek=(date=new Date())=>schoolCalendar(date,'Europe/Oslo');
export const weeklyRoomItems=(year,week)=>ROOM_CATALOG.filter(x=>x.year===year&&x.week===week);
export function earnedRoomItems(year,week,{done,total,verified=false}={}){
 if(!verified||!Number.isSafeInteger(done)||!Number.isSafeInteger(total)||done<0||total<0||done>total)return [];
 return weeklyRoomItems(year,week).filter(i=>total===0||done*100>=total*i.threshold);
}
export function confirmedFreeCalendar(calendar,school,year,week,dates){
 return calendar?.schoolId===school&&calendar.year===year&&calendar.week===week&&['live','snapshot'].includes(calendar.sourceStatus)&&Array.isArray(calendar.events)&&dates.every(date=>calendar.events.some(e=>e.date===date&&e.schoolFree===true));
}
export function roomScopeUsable(scope){
 // A failed or partial parse must not be treated as a complete list.
 return Boolean(scope&&['ok','ready'].includes(scope.plan?.status)&&scope.plan.parsedFromPdf===true&&['ready','disabled'].includes(scope.plan.aiStatus)&&Array.isArray(scope.homework)&&Array.isArray(scope.packing));
}

export function roomWeekOffset(year,week){return Math.round((Date.parse(dayDate(year,week,0)+'T00:00:00Z')-Date.UTC(2026,10,30))/604800000);}
export const isReturnWeek=(year,week)=>weeklyRoomItems(year,week).length>0&&roomWeekOffset(year,week)%4===3;
export function nextRoomWeek(year,week){const date=new Date(dayDate(year,week,0)+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+7);return roomWeek(date);}
export function returningRoomItem(room){if(!isReturnWeek(room.year,room.week))return null;const owned=new Set(room.items.map(i=>i.item_id));return ROOM_CATALOG.find(i=>i.year!==undefined&&(i.year<room.year||i.year===room.year&&i.week<room.week)&&!owned.has(i.id))||null;}
