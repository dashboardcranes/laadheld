# Laadheld 2.0 — inventarisatie en meetrapport

Peildatum 4 december 2026, Europe/Amsterdam. Uitgangspunt: `main` op `09d35e17d9bebbf38f4f7b61a6330ba55af208c3`. De [audit in PR #8](https://github.com/dashboardcranes/laadheld/pull/8) staat als concept open. De wijzigingen in PR #1–#7 zijn gesloten. De huidige broncode heeft onder meer canonieke gidsen, uitleg over het omslagpunt en prijs per 100 km, een mobiel kaartpaneel, focusbeheer en bescherming tegen het sluiten van een selectie na kaartverversing. Het auditdocument is opgenomen als historisch referentiepunt. De productiecontrole zag op 4 december 04.33 uur Nederlandse tijd een volledige Worker-deployment.

## Nulmeting en vergelijking

| Metriek | Live productie 4 december 04.32 uur | Main op lokaal NDW-snapshot | Laadheld 2.0 op hetzelfde snapshot |
| --- | ---: | ---: | ---: |
| Unieke Nederlandse NDW-laadpuntrecords | 77.597 | 76.798 | 76.798 |
| Records met definities voor alle tariefkoppelingen | 61.229 (78,91%) | 61.752 (80,41%) | 61.752 (80,41%) |
| Records met volledig berekenbaar exploitantmodel | 35.236 (45,41%) | 35.742 (46,54%) | 35.742 (46,54%) |
| Records met minstens één bevestigde concrete betaaloptie | 0 | 0 | 12.234 (15,93%) |
| Records met meerdere bevestigde betaalopties | 0 | 0 | 175 |
| Records met een ontbrekende koppeling | 13.906 | 12.608 | 12.608 |
| Records met een ontbrekende definitie ondanks koppeling | 2.462 | 2.438 | 2.438 |
| Exploitantgroepen in de lokale bron | — | 52 | 52 |
| Unieke tariefdefinities in de index, alle landcodes | 109.466 | 109.630 | 109.630 |

Live bron: [Laadheld dekkingsrapport](https://laadheld.nl/api/coverage) en [bronstatus](https://laadheld.nl/api/data-status). Live productie en lokaal snapshot hebben verschillende peiltijden. Voor de effectmeting is dezelfde lokale invoer gebruikt. De SHA-256-hashes zijn `12EA83D04205DCDA0446A56F442056FB86F099C2F03EBFA33E1AF6FBFC1FB700` voor de tarieven en `E6A9759F66CD67086CF0D7F470AC53E072E51D380C362EED7BC0B01327CAF688` voor de locaties.

De noemer is het aantal unieke NDW-records met landcode NLD en een bron-ID. Een record kan meerdere aansluitingen vertegenwoordigen. De landelijke fysieke marktdekking vereist een afzonderlijke, compatibele inventaris. De 99%-ambitie geldt voor bekende exploitanttarieven in deze noemer. Bevestigde opties omvatten de eigen InCharge-pas op onderbouwde punten en eigen Fastned-betaalmethoden. Een telling van bevestigde prijzen over onafhankelijke externe laadpassen is nog niet beschikbaar. De index vermeldt 57 gekoppelde records buiten de ondersteunde puntselectie en 25.953 gekoppelde records zonder volledig berekenbaar model; nul van die laatste groep heeft een verstreken expliciete eindtimestamp. Dit laatste cijfer meet geen algemene gegevensouderdom.

De energieprijsindex is een momentopname van het mediane zuivere kWh-tarief inclusief btw per uniek record. Gemengde AC/DC-records, aanvullende positieve kosten, afwijkende energie-afrekenstappen en onvolledige modellen vallen buiten de steekproef. Op hetzelfde snapshot is AC € 0,422048 per kWh (n = 34.140) en DC € 0,7865 per kWh (n = 557). Publicatie vereist minimaal 30 records per groep.

## Opvolging van de audit

| Advies | Status en onderbouwing |
| --- | --- |
| NDW-aansluiting hergebruiken | Reeds aanwezig. Dezelfde bronbestanden en tariefindex blijven de basis. |
| Dekking meetbaar maken | Uitgevoerd voor NDW-records. Definitiekoppelingen, berekenbaarheid, eindprijzen, duplicaten, ongeldige puntselecties en expliciete tariefvervaldata zijn afzonderlijk zichtbaar. |
| InCharge en Fastned inhoudelijk controleren | Uitgevoerd op 4 december. InCharge blijft beperkt tot eenduidige prijzen die ook in de officiële bron staan. De eerdere € 0,4734 is uit de lijst gehaald. MRA-tijdvensters en andere onvolledige voorwaarden blijven uitgesloten. Fastned bevestigt € 0,77 per kWh en 10% appkorting in Nederland; afwijkende punten leveren geen advies op. Hercontrole op 3 januari 2027 of eerder bij gewijzigde voorwaarden. |
| Volledige rekenlogica hergebruiken en testen | Uitgevoerd voor dubbele OCPI-componenten en tariefverval. De bestaande calculator ondersteunt sessies, maand, jaar, ingevoerd parkeren, abonnement, start-, aansluit- en blokkeerkosten. Tijdvensters en complexe staffels blijven beperkt. |
| Bronophaal- en controledatums onderscheiden | Reeds deels aanwezig. De bronnenpagina beschrijft nu de herkomst, controle, meetmethode en meldroute. De puntvergelijking toont ook de reden voor ontbrekend bevestigd advies naast berekenbare exploitantkosten. |
| 25 of 40 kWh | 25 kWh blijft de bestaande standaard zolang er geen gebruikstest is die een wijziging onderbouwt. |
| Automatisering en terugval | GitHub Actions heeft acht recente geslaagde nachtelijke runs. De workflow is begrensd tot main, zodat een featurebranch geen nachtelijke productiepublicatie triggert. Uitvalsignalering blijft afhankelijk van GitHub- en Cloudflare-meldingen. |
| Contact en feedback | Uitgevoerd op alle vijf publieke pagina's en vanuit de puntvergelijking. Een bezoeker beoordeelt het concept voordat een bericht wordt verstuurd. |

Officiële bronnen gecontroleerd op 4 december 2026. [Vattenfall InCharge](https://incharge.vattenfall.nl/onze-tarieven), [Fastned](https://www.fastnedcharging.com/nl/laden/tarieven), [NDW DOT-NL](https://www.ndw.nu/dataportalen/dot-nl), [OCPI-tariefmodule](https://github.com/ocpi/ocpi/blob/2.3.0/release/core/mod_tariffs.asciidoc).

## Concurrentie

Openbare webcontrole op 4 december 2026. Dekkingscijfers, onderzoeksperioden en tariefactualiteit op websites zijn publicaties van de dienst zelf. De methoden en noemers verschillen. Voor betaalde, mobiele en accountgebonden functies zijn geen transacties of app-tests uitgevoerd.

| Dienst | Zichtbaar aanbod en betekenis voor Laadheld |
| --- | --- |
| [Chargeprice](https://www.chargeprice.app/) | Kaart, prijsfilters, wallet en kostenbewuste routeplanning. Sommige browserfuncties zitten achter Premium. Puntgebonden vergelijking blijft relevant zonder inlog. |
| [Chargemap](https://chargemap.com/) | Kaart, routeplanning en eigen Chargemap Pass. Tariefdekking buiten de eigen betaalmethode kon niet worden vastgesteld. |
| [ANWB](https://www.anwb.nl/auto/elektrisch-rijden/opladen/laadpaal-tarieven) | De ANWB-app geeft het toepasselijke tarief van de eigen pas. De aanbieder adviseert controle in de app vóór het laden. |
| [Laadpas.co](https://laadpas.co/vergelijken) | Passen naast elkaar met aanvraaglinks. De geraadpleegde vergelijking meldt 13 juli 2026 als controledatum. Laadheld vermeldt de CC BY 4.0-bron en houdt eigen verificatiedatums bij. |
| [LaadpasCheck](https://www.laadpascheck.nl/) | Maandvergelijking op basis van laadprofiel, met controledatum en gemarkeerde schattingen. Gemiddelde paalprijzen leveren een ander soort vergelijking op dan een prijs op een geselecteerd punt. |
| [Superlader](https://superlader.nl/laadpassen-vergelijken/) | Passenvergelijking, bronverwijzingen en aparte gids voor passen zonder abonnement. De pagina meldt een Nederlandse AC-mediaan van 4 december. |
| [Laadkompas](https://laadkompas.nl/laadpas/vergelijken/) | Vergelijkt vaste kosten en gebruikstoeslagen en biedt een eigen laadpas. |
| [Paalprijs](https://www.paalprijs.nl/methode/) | Kaart, regio's, beheerders en prijswijzigingen op basis van NDW. Een eigen methode en openbare JSON maken de cijfers controleerbaar. |
| [Kargit](https://kargit.nl/laadpalen) | Prijskaarten, tijdbewuste laadvergelijking, routeplanning en prijsbarometer. Gebruikt bij onbekende vertrektijd volgens eigen interface het hoogste dagtarief. |
| [TankpasLaadpas](https://www.tankpaslaadpas.nl/laadprijs-checker/) | NDW-ad-hoctarieven op een kaart met koppeling naar een pasvergelijking. Publiceert dagelijkse actualisering als eigen claim. |
| [Laadpaalzoeker](https://www.laadpaalzoeker.com/laadtarieven) | Operatorstatistieken met aantallen en standdatum 1 december 2026. De steekproef is beperkt tot records met een gepubliceerde kWh-prijs. |
| [Tap Electric](https://docs.tapelectric.app/driver-quick-start-guide/) | Adreszoeken, uitsplitsing van geschatte sessiekosten en betalen via eigen app. Eigen abonnementen wijzigen de transactietoeslag. |
| [eveladen](https://eveladen.nl/) | Extra Nederlandse concurrent met laadpaal- en laadpasvergelijking. Labelt prijzen als berekende waarden die kunnen afwijken van de aanbieder. |

De branche bevat een index met steekproefgroottes, expliciete afbakening en directe bronverantwoording. Paalprijs en Laadpaalzoeker gebruiken andere populaties en kunnen daarom andere medianen tonen. Regionale reeksen en historische trends wachten op reproduceerbare locatiesleutels, voldoende dekking per regio en eigen snapshots. Prijsalerts, een PWA en deelbare profielen zijn nog open.

## SEO, prestaties en mobiel

Productie gaf HTTP 200 voor de homepage, sitemap en robots.txt, 301 van www naar het hoofddomein en 404 voor een onbekende route. Canonicals, breadcrumb-JSON-LD, redirects, sitemap, robots, favicon en API-noindex zijn onderdeel van de regressietests. De bestaande gidsen behandelen laadpassen, laadkosten en openbaar laden. Er zijn geen nieuwe SEO-pagina's aangemaakt op basis van onvoldoende regio- of zoekdata. De browser- en prestatieresultaten worden per testomgeving gerapporteerd. De chat Laadheld dagelijkse SEO-controle bevestigt dat er een dagelijks Laadheld- en SEASTRUCT-dashboard bestaat. De update van 4 december vermeldt een onvolledige verversing. Gerapporteerde historische aantallen zijn zonder een nieuwe bronmeting niet als huidige nulmeting gebruikt. Zoekconsole- en CWV-cijfers blijven open.

## Analytics en beheer

Zie de [analytics-handleiding](analytics.md) voor de geregistreerde verzoeken, bewaartermijn, toegangsbeleid, configuratie, rapportage-API, activering en rollback. Het dashboard staat in de featurecode. Een werkende beheerlink vereist een D1-binding en Cloudflare Access-beleid in de gekozen omgeving.

## Uitgevoerde controles

- Main op hetzelfde NDW-snapshot: build en artifact-validatie geslaagd, 63 van 65 tests geslaagd. Twee tests waren afhankelijk van de systeemdatum.
- Laadheld 2.0: build, artifact-validatie en Cloudflare dry-run geslaagd. 68 van 68 tests geslaagd onder Node 24, waaronder SQL-aggregatie, retentie, verificatie van een ondertekend token en weigering van ongeauthenticeerde export.
- Wrangler bijgewerkt van 4.152.0 naar 4.171.0. De npm-audit rapporteerde na de update nul kwetsbaarheden.
- Cloudflare Access is niet geactiveerd in het bestaande account. Een externe afgeschermde preview en end-to-end aanmelding met echte Access-accounts blijven open.

## Grenzen van deze oplevering

- De productie-uitrol, DNS, mail en alle betaalde diensten vallen buiten deze releasevoorbereiding.
- Landelijk ontbrekende koppelingen vragen broncorrecties door NDW of exploitanten. Complexe tarieven, PowerType-mengvormen en universele pasprijzen blijven open.
- De rapportages van 14, 16, 23 en 30 november kunnen uitsluitend worden overgenomen voor zover originele bronstukken beschikbaar en bevestigd zijn. PR #8 bevat het technische document van 14 november.
- Volledig cohortonderzoek, gefactureerde kosten, tests op fysieke Apple-apparaten en een uitgebreide toegankelijkheidsaudit vereisen aanvullend bewijs.
