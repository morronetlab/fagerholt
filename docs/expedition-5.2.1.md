# Lekseeventyret 5.2.1 – drift og regenerering

Uke 51 feilet etter akseptert bakgrunnskall i produksjon 11.12.2026. Den gamle koden lagret ikke feilsteg eller forbruk; rotårsaken kan ikke rekonstrueres fra raden. Ny tekstmodell er gpt-5.4-mini (reasoning none), med eksplisitte lengde- og antallsgrenser i schema. Endringen er ikke en påstand om at den gamle modellen var årsaken.

## Release

1. Verifiser PR CI, inkludert faktisk PostgreSQL-migrering.
2. Installer supabase/weekly_expedition_content_v2.sql før merge. Migreringen er additiv og beholder tidligere krav, status og publisert innhold. Første gamle forsøk merkes legacy; kostnad og konkret feilsteg er ukjent.
3. Verifiser qa_weekly_expedition_v2() med service_role. Produksjonsbygget krever dette når SKOLEUKA_EXPEDITION_AI_ENABLED=true.
4. Merge og kontroller deploy. I /drift/, logg inn med eksisterende OPS_DASHBOARD_TOKEN. Velg Regenerer eventyr og bekreft betalt forsøk. Oppdater status og inspiser fortelling og bilde for riktig uke.
5. API-ruter for barna er fortsatt kun lesing og lokal fallback; ingen endring i XP.

## Begrensninger

Ett automatisk forsøk per uke. Kun ett ekstra eksplisitt godkjent forsøk med atomisk PATCH på status og attempt_count=1. Godkjent tekst beholdes hvis bare illustrasjonen feiler, og da kan kun illustrasjon regenereres. En krasjet jobb blir ikke automatisk gjenåpnet. UI viser mulig fastlåst jobb etter 15 min. Ikke slett lås eller nullstill forsøk. Jobbstart HTTP 202 betyr ikke fullført generering.

Drift viser status for schedulerens måluke, per-forsøkshistorikk og registrerte API-kall. HTTP-status, feilkategori, feilkode og request-ID lagres uten rå feilmeldinger, prompt, modelloutput eller nøkler. Tokenbruk og delestimat er basert på providerens rapporterte usage; eldre forsøk, feil og timeout har ukjent kostnad. Estimat bruker modellpriser fra OpenAI dokumentasjon: gpt-5.4-mini $0.75/M input, $0.075/M cached input, $4.50/M output; GPT Image 1 mini medium landscape $0.015 + estimert input. Moderering er gratis. Ikke fakturaverifisert og ikke en hard USD-grense.

Prisreferanse: https://developers.openai.com/api/docs/models/gpt-5.4-mini og https://developers.openai.com/api/docs/models/gpt-image-1-mini .
