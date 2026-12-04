# Analytics beheren

Laadheld telt bij een geconfigureerde D1-binding openbare HTML-paginaweergaven, API-opvragingen en API-fouten voor kaart, adreszoeken en laadpunttarieven. De tabel bevat uitsluitend UTC-uur, een vaste metriek, een vaste routecategorie en een teller. Er worden geen zoektermen, GPS-coördinaten, referrers, IP-adressen, browseridentifiers of cookies aan deze tabel toegevoegd. User-Agent wordt tijdens het verzoek gebruikt om herkenbare bots te negeren. Detectie is indicatief. Omdat er geen identifiers zijn, rapporteert het dashboard geen bezoeken, bezoekduur, actieve, unieke of terugkerende personen. Een tariefopvraging meet het openen van een prijsgegevensverzoek en staat los van een wijziging die alleen in de browser wordt herberekend.

De dagelijkse scheduled handler verwijdert uuraggregaten ouder dan de retentiedrempel van 89 dagen afgerond op het uur. Dit houdt de normale retentie onder 90 dagen. De teller gebruikt één D1-schrijfoperatie per gemeten request. Storingen in de teller veranderen de bezoekersrespons niet. D1 Free omvat volgens de [Cloudflare-prijspagina](https://developers.cloudflare.com/d1/platform/pricing/) onder meer 100.000 geschreven en 5 miljoen gelezen rijen per dag. Deze limieten gelden op accountniveau. Verwachte extra kosten zijn € 0 per maand zolang de gekoppelde omgeving op het gratis plan en binnen de toepasselijke limieten blijft; bestaand accountverbruik is nog niet gemeten.

## Activeren na beoordeling

1. Gebruik voor preview een geïsoleerde Worker zonder productieroutes en een eigen D1-database. Schakel Cloudflare Access in vóór het delen van een extern bereikbare preview. Bevestig dat bezoekers zonder toegang nergens doorheen komen, ook via een workers.dev-alias.
2. Voer de migratie in de gekozen database uit met `wrangler d1 migrations apply <databasenaam> --remote`. Bind de database als `LAADHELD_ANALYTICS` en behoud de bestaande `TARIFFS`-binding.
3. Maak één Access-applicatie die `/admin/analytics` en alle onderliggende paden afschermt. Geef alleen aangewezen beheerders toegang. Stel `ANALYTICS_ACCESS_TEAM` in op de accountprefix van het Access-team en `ANALYTICS_ACCESS_AUD` op de audience van deze toepassing. De Worker controleert handtekening, issuer, audience en geldigheid van het door Access verstrekte JWT. Zonder configuratie of geldig token geeft de Worker 403.
4. Controleer het privacybeleid en de Cloudflare-verwerkingsinstellingen vóór het inschakelen van de binding. Werk de verklaring bij met de werkelijke verwerkingsverantwoordelijke, verwerkers, contactgegevens en retentie. Cloudflare-requestlogs, Web Analytics en browseropslag van de calculator staan los van deze D1-teller. Zie [Autoriteit Persoonsgegevens over cookies en informatie](https://autoriteitpersoonsgegevens.nl/nl/onderwerpen/internet-telefoon-en-tv/cookies).
5. Controleer dashboard, JSON en CSV ingelogd én uitgelogd. Open enkele normale laadpuntverzoeken en controleer de telling. De productiebeheerroute wordt na expliciete releasegoedkeuring `https://laadheld.nl/admin/analytics`.

## Dagelijkse rapportage

Een eigen rapportageproces kan `GET /admin/analytics/data?days=7&interval=day` uitlezen. Gebruik een Cloudflare Access-service token dat uitsluitend voor de analytics-applicatie is toegestaan, met de headers `CF-Access-Client-Id` en `CF-Access-Client-Secret`. Bewaar deze in de geheime opslag van de rapportagedienst en controleer met de ingestelde Access-policy dat het afgeleide JWT bij deze toepassing hoort. De JSON-API is read-only. CSV is beschikbaar onder `/admin/analytics/csv`. Voeg [dekkingsrapport](https://laadheld.nl/api/coverage) en [bronstatus](https://laadheld.nl/api/data-status) afzonderlijk toe. Een bestaande ChatGPT-rapportage krijgt alleen rechtstreeks toegang als de daarvoor gebruikte connector de geheime headers veilig kan instellen.

## Rollback

Verwijder bij een storing de analyticsbinding in de betreffende omgeving of activeer via Cloudflare de vorige geteste Worker-versie. De voor Laadheld 2.0 gemeten productieversie op 4 december 2026 is `c2922846-278d-4485-8fd7-a7912c394dbb`. Controleer vóór een rollback of er sindsdien een recentere goede versie is. De rollback laat D1-gegevens staan. Laat de geplande retentietaak actief voor gegevens die al zijn verzameld, of regel dezelfde retentie via het databasebeheer. Verwijderen van een database vergt een afzonderlijk beheerdersbesluit.

## Eigen inlog zonder Zero Trust

Laadheld ondersteunt ook de aanpak van Visser Beheer. Stel voor Laadheld een aparte willekeurige beheersleutel in als Worker-geheim `LAADHELD_DASHBOARD_KEY`. Gebruik minimaal 32 tekens met een veilige willekeurige generator. Zet de sleutel in een wachtwoordbeheerder en gebruik hem alleen in het beheerdersscherm of om het Worker-geheim in te richten. Deel hem niet via GitHub of chat.

Pas beide migraties toe voordat de databasebinding wordt geactiveerd. Met de sleutel ingesteld gebruikt het dashboard een HttpOnly, Secure en SameSite=Strict-cookie met een maximale duur van acht uur. D1 bewaart de controlewaarde van de sessie en de vervaltijd. De inlogroute begrenst pogingen zonder IP-adressen op te slaan. Uitloggen verwijdert de sessie en vervanging van de sleutel maakt eerdere sessies ongeldig. Controleer het inlogscherm, verlopen en geweigerde sessies en de exports in de afgeschermde omgeving.

Gebruik zonder Cloudflare Access de beheerlogin voor CSV en handmatige rapportage. De Cloudflare Access-service-tokenroute hierboven geldt uitsluitend voor de optionele Access-configuratie.
