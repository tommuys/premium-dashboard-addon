# Changelog

## 0.2.174
- **De Sterrenpot ⭐ – vallende sterren**: na elke bevestigde weekbeoordeling gaat het deksel van de pot open en vallen er gouden sterren in (één per verdiende ster, zo'n 2 à 3 seconden). Daarna sluit de vulling naadloos aan op het nieuwe saldo. De pot volgt altijd het echte saldo: na een inwisseling zakt de vulling rustig.
- **Confetti op het juiste moment**: wordt er een nieuwe beloning bereikt (door een beoordeling of een correctie), dan volgen na de vallende sterren confetti en een feestelijk geluidje – één keer, en niet opnieuw bij herladen of wanneer je later terugkeert naar de pagina.
- **Alle schermen meteen mee**: pot, sterrenboek en voortgangsbalken worden op elk open scherm onmiddellijk bijgewerkt, zonder herladen.
- **Knop "Onze week beoordelen"** staat nu altijd onderaan "Ons sterrenboek". Buiten het beoordelingsmoment blijft hij zichtbaar maar uitgeschakeld, met de uitleg wanneer het wel kan (bv. "Vanaf zondag 18:00"). Het sterrenboek zelf is compacter, zodat er meer weken tegelijk zichtbaar zijn.
- **Beoordelingsmoment instelbaar**: standaard elke zondag vanaf 18:00 tot het einde van de week (zondag 23:59). Aanpassen kan in **Instellingen → Configuratiecentrum → Sterrenpot → Beoordelingsmoment** (dag + uur, na ontgrendelen met de ouderlijke pincode). De aftelling en de knop passen zich meteen aan. Een vergeten week kan nog altijd op maandag en dinsdag worden ingehaald. Bestaande gegevens blijven volledig behouden.
- **Beloningen die klaar zijn vallen meer op**: gouden rand, een zachte gloed en af en toe een glinstering, met een grotere knop "Inwisselen".
- Voortgangsbalken zijn bij 0 punten nu volledig leeg. Wie in het systeem "minder beweging" heeft ingesteld, krijgt geen vallende sterren of gloed-animaties, enkel een directe update.


## 0.2.173
- **Nieuw: De Sterrenpot ⭐** voor Lily & Suzan. Het menu-item "Boodschappenlijst" is vervangen door "De Sterrenpot" (op dezelfde plaats in het menu). Eén gezamenlijke pot, geen individuele scores: *Samen verdienen, samen sparen, samen genieten!*
- **Elke zondag samen beoordelen**: zes categorieën (🪥 Tanden poetsen, 🧸 Kamer proper houden, 🍽️ Tafel afruimen, 🚿 Zelf douchen, 💕 Lief zijn voor elkaar, 🌈 Extraatje), elk 0 tot 5 sterren, samen maximaal 30 per week. Tik op de grote sterren en bevestig met de ouderlijke pincode; de sterren gaan meteen in de pot. Per week kan er maar één beoordeling gebeuren, ook als twee schermen tegelijk bevestigen. Zondag vergeten? Op maandag en dinsdag kan de vorige week nog beoordeeld worden.
- **Beloningen** met voortgangsbalk en "nog X sterren": 🍿 Filmavond met popcorn (60), 🎳 Samen gaan bowlen (120), 🎁 Cadeautje van €30 op bol.com (150) en 🛏️ Een vriend of vriendin laten slapen (200). Is er genoeg gespaard, dan verschijnt de knop "Inwisselen" (met pincode). Wordt een beloning bereikt, dan volgt er confetti en een kort feestelijk geluidje.
- Een grote sterrenpot die zich vult met gouden sterren, een aftelling naar de volgende zondag en "Ons sterrenboek" met alle beoordelingen, ingewisselde beloningen en correcties. Sterren verdwijnen nooit vanzelf.
- **Actie nodig:** stel eerst een ouderlijke pincode (4 tot 6 cijfers) in via **Instellingen → Configuratiecentrum → Sterrenpot**. Er is geen standaardpincode. Daar pas je ook de categorieën en beloningen aan (emoji, naam, punten, volgorde), wijzig je de pincode en kan een ouder het saldo corrigeren (met reden).
- Alles wordt op de Home Assistant-server bewaard (blijft na herstart en updates, met reservekopie); de pincode wordt enkel versleuteld (gehasht) opgeslagen en na 5 foute pogingen 5 minuten geblokkeerd. De boodschappenlijst is niet meer bereikbaar.


## 0.2.172
- Voertuigen: nieuwe kaart "Laden thuis per maand" onder de laadpaal. Per maand (januari tot december) zie je hoeveel kWh er aan de eigen laadpaal geladen is voor de Volvo EX40 en de BMW iX M70, wat dat kost (standaard € 0,3616 per kWh) en het jaartotaal. Met de knoppen bovenaan kies je het jaar.
- Welke auto laadde, haalt het dashboard uit de laadstatus van de auto's in Home Assistant. Laadde precies één auto, dan komt de laadbeurt bij die auto; anders (beide, geen, of geen gegevens meer) staat ze onder "Niet toegewezen". Home Assistant bewaart die laadstatus maar ongeveer 10 dagen, dus oudere laadbeurten (van vóór deze versie) staan meestal onder "Niet toegewezen". Nieuwe laadbeurten worden voortaan wel per auto bijgehouden, ook nadat de historiek in Home Assistant verdwenen is.
- **Actie nodig:** vul bij de add-on onder Configuratie `plugchoice_token` in (het API-token van Plugchoice; met of zonder "Bearer " ervoor) en herstart de add-on. Optioneel: `plugchoice_site` (site-UUID van de laadpaal; leeg = automatisch gezocht) en `laadprijs_kwh` (prijs per kWh, komma of punt). Zonder token toont de kaart "Niet gekoppeld".
- De gegevens worden elke 15 minuten ververst. Is Plugchoice even niet bereikbaar, dan blijven de laatst gekende cijfers staan met een melding; technische details staan in Instellingen → Diagnostiek. Het token blijft in de add-on en gaat nooit naar het scherm.


## 0.2.171
- Laadpaal: de status per aansluiting wordt nu in het Nederlands getoond. Een auto die vol aan de kabel hangt, toont "Aangesloten · auto laadt niet" in plaats van een Engelse code. Ook "Bereidt voor", "Laadpaal pauzeert", "Laadbeurt afgerond" en "Gereserveerd" zijn vertaald.
- Bevat ook de wijziging van 0.2.170: Thema Zand blijft licht op tablets en schermen waar Android of Fully Kiosk een automatische donkere modus gebruikt. Die modus kleurde de lichte pagina zelf donker in, ook met de schakelaar "Donker" uit. Het dashboard bepaalt nu zelf zijn kleuren; het donkere thema blijft via de schakelaar beschikbaar.


## 0.2.169
- Nieuw thema **Zand** (standaard): lichte, warme achtergrond, witte glasachtige kaarten met zachte schaduw en een bronzen accent (actieve menuknop, knoppen, schuifbalken, grafieken). Weericonen in natuurlijke kleuren.
- Zijbalk vernieuwd: logo met "Thuis · Knesselare" bovenaan, klok, datum en weer samen in een kaartje, menu met bronzen actieve knop, Instellingen onderaan.
- Schakelaar **Donker** onderaan de zijbalk: zet het vertrouwde donkere thema terug. De keuze wordt per scherm onthouden.
- De inhoud en de indeling van alle pagina's blijven gelijk; enkel kleuren en zijbalk veranderen.


## 0.2.168
- Energie: het lopende uur wordt nu per meter meegeteld uit de actuele cumulatieve meterstanden. Vroeger viel het lopende uur voor álle meters weg zodra één meter (bv. de watermeter) geen bruikbare meterstand had. Er is geen dubbeltelling: het lopende deel begint exact waar de laatste uurstatistiek van die meter eindigt.
- Energie: vaste eenheden bij het opvragen van statistieken (kWh, m³, kW). Het laadvermogen hoeft niet meer geraden te worden (W of kW).
- Energie: ontbrekende meetgegevens zijn niet langer 0. Een post zonder gegevens toont "Geen meetgegevens". Is een meter deels beschikbaar, dan staat er "onvolledig". Het netto telt alleen de posten met gegevens mee. In Historiek wordt de beschikbaarheid nu per gekozen meter getoond: een ontbrekende watermeter markeert de elektriciteitsstaven niet meer als onvolledig.
- Energie: elke databron (P1, gas, water, laadpaal en auto, airco's) wordt gecontroleerd op verouderde, ontbrekende of onbeschikbare gegevens. De versheid komt uit `last_reported` (om de 2 minuten opgevraagd). Water en gas krijgen een melding na 48 uur ononderbroken nulverbruik.
- Laadpaal: is het laadvermogen verouderd, dan toont het stroomschema "niet actueel" in plaats van een oude waarde.
- Nieuw: Configuratiecentrum → Diagnostiek, met per bron de status, de waarde, het moment van de laatste melding, ontbrekende uren, het lopende uur per meter en een logboek. Technische foutmeldingen staan voortaan alleen daar. De Energiepagina toont enkel een korte melding (bv. "onvolledig: water · zie Diagnostiek").


## 0.2.167
- Energie: de pagina toont geen foutmelding meer ("Cannot read properties of null (reading 'gekoppeld')") als ze geopend wordt voordat de eerste kostberekening klaar is. De tegels 'Afname gas' en 'Afname water' tonen dan 'Laden…' en de pagina vult zich vanzelf aan zodra de gegevens binnenkomen.
- Energie: na een herstart van de add-on verschijnen de gegevens veel sneller. De uurstatistieken worden nu van recent naar oud geladen: vandaag, week en maand staan er na enkele seconden, de oudere historiek volgt op de achtergrond ("oudere historiek wordt nog geladen").
- Energie: zolang er nog niets binnen is, staat er "Uurgegevens worden opgehaald…" (in plaats van "Geen gegevens" of "niet gekoppeld"). Geeft Home Assistant een fout, dan staat de reden erbij en volgt automatisch een nieuwe poging (scherm om de 20 s, server na 30 s, 60 s, … tot 5 min). Een mislukt ouder blok houdt de rest niet meer tegen.
- Energie: weigert Home Assistant de meterstanden in de uurstatistieken, dan werkt alles verder zonder het lopende uur (met melding in het logboek).


## 0.2.166
- Aftellen: compactere tegels, zodat de aftellingen zonder scrollen passen (tot 15 in de gewone weergave; bij meer worden de tegels in stappen kleiner, tot 28).
- Aftellen: subtiele kleur per categorie: verjaardagen lichtblauw, vakanties goud, evenementen paars (gezin zacht roze, overige neutraal).
- Aftellen: tegels worden opvallender naarmate de datum nadert (binnen 30 dagen, binnen 7 dagen, morgen) en krijgen op de dag zelf een feestelijke weergave met zachte confetti.
- Verjaardagen tonen de nieuwe leeftijd als het geboortejaar bekend is (nieuwe schakelaar 'Geboortejaar bekend') en keren automatisch elk jaar terug; een verjaardag op 29 februari valt in gewone jaren op 28 februari (ook in de agenda en de begroeting).
- Overzicht: tot vier aftellingen vastpinnen; de overige plaatsen worden aangevuld met de eerstvolgende.
- Een tegel aantikken toont Bewerken, Verwijderen, Vastpinnen, Uitlichten en Open in agenda, voor zover de bron dat toelaat (serveropties: enkel vastpinnen, uitlichten en achtergrond).
- Vakanties en evenementen: optioneel een subtiele achtergrond (strand, bergen, stad, podium, vuurwerk, vliegreis) of een eigen foto, die ook weer verwijderd kan worden.


## 0.2.165
- Energie: verbruik en kosten sinds middernacht tellen nu ook het lopende uur mee, berekend uit de actuele meterstanden. Dat gebeurt enkel als alle gekoppelde meters een betrouwbare stand geven; anders blijven de cijfers op afgesloten uren en staat de reden naast de titel.
- Energie: de grafieken zijn aantikbaar. Netafname en Teruglevering tonen het exacte vermogen met het tijdstip, gas en water het uurvak, de exacte hoeveelheid en de kost.
- Energie: onderscheid tussen 'max. momentaan' vermogen en de hoogste kwartierpiek van de laatste 24 uur (geschat).
- Kosten: alle bedragen worden exact berekend en pas bij weergave afgerond. De som van de getoonde posten kan daardoor 1 cent afwijken van het totaal.
- Energie: titel en periodeknoppen blijven zichtbaar tijdens het scrollen; de scrollpositie blijft behouden bij een verversing.
- Energie en Historiek: het laatste actualisatiemoment staat onder de titel ('live meterstanden' of 'afgesloten uren', 'bijgewerkt hh:mm'). De vergelijking met de vorige periode en laden/airco blijven op afgesloten uren.


## 0.2.164
- Overzicht: de tegel 'Energiekosten' heet nu gewoon 'Energiekosten' en toont het verschil enkel in euro (zonder percentages).
- Energie: onder Netafname en Teruglevering staan twee nieuwe tegels, 'Afname gas' (m³ per uur) en 'Afname water' (liter per uur), voor de laatste 24 uur met het totaal. Ze gebruiken dezelfde uurstatistieken van Home Assistant als de kostentabel. De pagina scrolt nu naar beneden.


## 0.2.163
- Energie: alle cijfers komen nu uit één bron en één berekening (uurstatistieken van Home Assistant), met één tijdstip ("gegevens t/m hh:00"). Verbruik (kWh, m³) en kosten (€) kunnen daardoor niet meer uit elkaar lopen: tegels, kostentabel, berekening, stroomschema en Historiek tonen dezelfde periode en dezelfde waarden. Bedragen zijn afgerond zoals op een factuur.
- Energie: breder en lager energiestroomschema met alle onderdelen volledig zichtbaar; grotere, leesbaardere kaarten; 'Netto kosten' staat uiterst rechts met een gouden accent; de injectievergoeding is groen; de gekozen periode is gemarkeerd in de kostentabel; de knop 'Historiek & kosten' is groter en valt meer op.
- Historiek & kosten: grafiek over de volledige breedte met verticale as, rasterlijnen, duidelijke datumlabels en exacte waarden; wissel tussen verbruik en kosten (uurweergave voor vandaag en gisteren); goud voor elektriciteit, oranje voor gas, lichtblauw voor water.
- Historiek & kosten: uitgelijnde vergelijkingstabel met nettototaal en verschillen in euro en procent (groen = lager, rood = hoger); vergelijking enkel met een gelijkwaardige periode en genoeg historische gegevens, anders staat er waarom niet.
- Historiek & kosten: hoogste kwartierpiek met datum en tijdstip, evolutie van de maandpieken en een geraamd capaciteitstarief; officiële pieken van de digitale meter zijn onderscheiden van geschatte pieken. Het capaciteitstarief (€ per kW per jaar) kan optioneel ingevuld worden bij Instellingen → Energietarieven.
- Aanvullende statistieken (dag/nacht, gemiddelde per dag, laden, airco's) sluiten aan op de gekozen periode. 'Niet gekoppeld' (geen sensor) is nu duidelijk onderscheiden van 'Geen gegevens' (sensor zonder statistieken).
- Het Overzicht is ongewijzigd; enkel de bedragen van de energiekosten kunnen door het afronden als op een factuur ten hoogste één cent verschillen.


## 0.2.162
- Overzicht: de binnentemperatuur (boven en beneden) staat nu in een eigen tegel 'Binnen' naast de voertuigen, met grote cijfers en een huisicoon per verdieping; klikken opent de airco-pagina. De tegel kan in de Instellingen aan of uit gezet worden.
- Overzicht: de voertuigentegel is smaller; beeld, batterijpercentage, actieradius, kilometerstand en laadstatus blijven behouden. Een lange voertuigstatus loopt door op een volgende regel in plaats van afgesneden te worden.
- Overzicht: de vier aftelblokken staan weer op hun oorspronkelijke plaats en overlappen de gezinsagenda niet meer.
- Gezinsagenda: lange titels lopen over meerdere regels in plaats van afgekapt te worden; de onderste afspraak valt niet meer half weg.
- Energiekosten: de kolomtitels staan netjes boven de bedragen en onder de totaalrij is meer ruimte.
- Meer ruimte tussen de begroeting en de weertegel.


## 0.2.161
- Overzicht: energiekosten met totaalrij, verschil in euro en procent (groen bij lager, rood bij hoger); de hele tegel opent de energiepagina.
- Gezinsagenda: blok 'Lopend' voor meerdaagse afspraken die al begonnen zijn; leesbaardere tijden en titels.
- Afvalkalender: de seizoensanimatie (kerstman) verschijnt niet meer op tegels met tekst.
- Voertuigen: grotere actieradius en een laadpaalstatus met icoon en kleur.
- Binnentemperatuur boven en beneden als compacte chip; klikken opent de airco-pagina.
- Energiepagina: historiek per uur voor Vandaag en Gisteren; vergelijking alleen met gelijke periodes; onvolledige periodes zijn herkenbaar; kwartierpieken uit het vermogensverloop (geschat).
- Energietarieven instelbaar in het dashboard (Configuratiecentrum), opgeslagen in de add-on-datamap.
- Netafname op één berekening; energiestromen passen op het scherm en zijn klikbaar.
- Bevat ook de wijzigingen van de niet-gepubliceerde versies 0.2.159 en 0.2.160.


## 0.2.158
- Energiekosten: datumberekening onafhankelijk van de taalinstelling van de server (oorzaak van de fout 'Invalid time value').


## 0.2.157
- Diagnose energiekosten: elke kostenberekening en elke fout wordt nu in het logboek van de add-on gezet.


## 0.2.156
- Diagnose energiekosten: logregels wanneer een scherm verbindt en wanneer een kostenaanvraag binnenkomt.
- Versienummer in de server gelijk getrokken met de add-on-versie.


## 0.2.155
- Energiekosten: logregels in het logboek van de add-on om te zien of de statistieken van Home Assistant beschikbaar zijn.


## 0.2.154
- Energiekosten: tabel op de Energie-pagina (elektriciteit, gas, water over vandaag, gisteren, maand en jaar), uit de HA-statistieken en de tarieven in de opties.
- Overzicht: de twee airco-tegels vervangen door één tegel met energiekosten vandaag tegenover gisteren.


## 0.2.153
- Muziekzoeken sneller: eerst in de eigen bibliotheek van Music Assistant, daarna pas het hele aanbod.


## 0.2.152
- Tandenborstel-functies verwijderd (teller, tegel en instellingen). Overzicht terug naar de indeling van voor de tandenborstels. De kerstman duikt weer op achter de tegels.


## 0.2.151
- Tanden gepoetst: 2×2-raster per gezinslid, teller 0/1/2 (grijs/oranje/groen), geen plus- en minknoppen. Teller loopt op via een geregistreerde poetsbeurt (geheim token in de opties, tanden_token); reset om middernacht.
- Overzicht: videodeurbel smaller, Voertuigen en laden breder met volledige modelnamen.


## 0.2.150
- Tanden gepoetst: teller per gezinslid (+/−), een eigen tegel naast Voertuigen en laden; reset om middernacht. De tegel Voertuigen is smaller.


## 0.2.149
- Tandenkaart: ja/nee per gezinslid op het Overzicht, reset om middernacht (namen via de optie tandenpoetsers).
- Kerstman duikt willekeurig op achter de onderrand van een tegel op het Overzicht.


## 0.2.147
- Kerstman groter en schattiger: grotere ogen met glans, glimlach en rode wangetjes.


## 0.2.146
- Drukte-indicator: een tegel pulseert zacht met een gouden rand bij een nieuwe camera-gebeurtenis (Videodeurbel) of bij een deur of achterklep van de Volvo (Voertuigen en laden). Duurt 12 seconden.


## 0.2.145
- Lanzarote: UV-index en luchtvochtigheid verwijderd; link naar de website bij de uitstap verwijderd; weetje van de dag met foto (12 gecontroleerde weetjes); verwachting met expliciete max en min; weericonen in natuurlijke kleuren, met gele zon en grijze wolk bij gedeeltelijke bewolking; aftelklok met grotere tekst; temperatuurverschil op afgeronde waarden.


## 0.2.144
- Lanzarote: UV-index en luchtvochtigheid verwijderd; link naar de website bij de uitstap van de dag verwijderd; foto's bij het weetje van de dag verwijderd.


## 0.2.143
- Lanzarote-pagina v3: aftelklok met terugkeerdatum en verblijf (10 nachten); vluchtduur met tijdsverschil; Casa Corfe schermvullend bekijken; weer Playa Blanca met lokale tijd en verschil met thuis; verwachting 7/14 dagen; 100 weetjes uit lanzarotegids.nl (dagelijks wisselend, met knop); uitstap van de dag met categorie en knop.


## 0.2.142
- Lanzarote-pagina vernieuwd: aftelklok met tropische achtergrond, vluchten met Transavia-logo (heen en terug apart), Casa Corfe met pijltjes, weer Playa Blanca (UV, zeetemperatuur, zon op/onder), verwachting 7 of 14 dagen, weetje van de dag met foto, en uitstap van de dag.


## 0.2.141
- Nieuw menu Lanzarote: aftelklok (vertrek 27 maart 2027), vluchtgegevens (heen en terug), het huisje Casa Corfe met foto's, het weer nu, 7 dagen en 14 dagen in Arrecife, en een dagelijks weetje over het eiland.
- Sneeuw van het dashboard verwijderd. Diagnose-logregels met omgevingsvariabelen verwijderd.


## 0.2.139
- Airco-tegels: de ingestelde temperatuur staat onder de gemeten temperatuur (zonder het woord "ingesteld").
- Gebeurtenissen op de camerapagina: scrollbalk verborgen; scrollen blijft werken.


## 0.2.138
- Weericonen opnieuw in kleur (zon geel, regen blauw, bewolking blauw), na het verlies bij 0.2.131.
- Airco: ingestelde temperatuur zichtbaar onder de gemeten temperatuur; status "Verwarmt"/"Koelt" zichtbaar zonder vermogensmeting.
- Energiestromen: de airco-pijl beweegt zolang de airco verwarmt of koelt.
- Muziekzoeken: logregels en duidelijke foutmeldingen.
- Sneeuw in vaste witte kleur.


## 0.2.135
- Muziek zoeken: per zoekopdracht een logregel met aantal resultaten en duur. Bij een fout staat de reden in het logboek, en het scherm toont een duidelijke melding.


## 0.2.134
- Sneeuw: vlokjes in vaste witblauwe kleur met zachte gloed, zodat ze niet grijs of zwart lijken op sommige schermen.


## 0.2.133
- Gezinsagenda: de agenda's worden tegelijk opgehaald en het laatste resultaat wordt bewaard, zodat afspraken na een herstart sneller zichtbaar zijn.
- Zolang de agenda laadt, staat er "Agenda laden…" in plaats van een lege kaart.
- Logregel "Agenda opgehaald: … ms" in het logboek van de add-on.


## 0.2.131
- Kerstman verwijderd van het Overzicht.
- Kerstaccenten: knipperende lichtslinger bovenaan en een versierde kerstboom bij de begroeting (uit bij "beweging verminderen").


## 0.2.130
- Weericonen in kleur: zon geel, regen blauw, sneeuw wit-blauw, bliksem oranje, bewolking lichtgrijs-blauw. Geldt voor het Overzicht, de Weer-pagina en het tuin-weer.


## 0.2.129
- Camera's: het label "Controleren…" in de gebeurtenissen is verwijderd; de kop heet nu "Gebeurtenissen".
- Overzicht: een speelse kerstman piept af en toe boven een sneeuwhoop uit (uit bij "beweging verminderen").


## 0.2.128
- Energiepagina: wordt niet meer over het Overzicht heen getoond.
- Energietegels: vaste, ondoorzichtige kleuren voor betere leesbaarheid.
- Sneeuweffect: decoratieve vallende sneeuw over het dashboard (uit bij "beweging verminderen").


## 0.2.127
- Scherm op het LAN: nieuwe optie "scherm_code". Met die code en de link http://<ip-van-home-assistant>:8099/?code=<code> opent het dashboard zonder Home Assistant-frame en zonder login. De code is nodig; zonder ingevulde code staat de LAN-toegang uit.
- Poort 8099 is op het LAN opengezet (alleen bruikbaar met scherm_code).
- Ingress (via Home Assistant) werkt ongewijzigd.


## 0.2.126
- Zijbalk: het add-on-paneel heet nu "Paneel Keuken".
- Verificatie: controle van de configuratie. De paneelnaam wordt na een herstart van de add-on zichtbaar in het zijmenu.


## 0.2.125
- Overzicht: de vier eerstvolgende aftellingen op datum staan altijd op het Overzicht. Vastpinnen bepaalt die selectie niet meer.
- Menu: Voertuigen en laden heet nu Voertuigen.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.

## 0.2.124
- Menu: Voertuigen en laden heet nu Voertuigen (paginatitel ook aangepast).


## 0.2.123
- Weer: tekstballonnen in de weekweergave zijn minder opvallend.
- Weer: temperaturen op hele graden afgerond. Neerslag blijft met decimalen.
- Aftellen: letters met een staart (j, y, p) worden niet meer afgesneden. De datum staat in kleine letters.
- Verificatie: syntaxiscontrole en de bestaande tests. Nog niet gecontroleerd op het echte scherm.

## 0.2.120
- Weer: buienradar en uurgrafiek verwijderd. Nieuwe speelse weekweergave met een samenvattende zin, zeven dagkaarten, een temperatuurbalk, druppels en een windpijl.
- Overzicht: aftellingen staan chronologisch op het aantal dagen. Vastgepinde aftellingen blijven zichtbaar.


## 0.2.120
- Weer: buienradar en uurgrafiek verwijderd. Nieuwe speelse weekweergave: een zin die de week samenvat, zeven dagkaarten met een tekstballon, een temperatuurbalk op de weekschaal, druppels voor de neerslag en een windpijl. Aanvullend: zon, daglengte, UV, luchtkwaliteit en luchtdruk.
- Overzicht: aftellingen staan chronologisch op het aantal dagen. Vastgepinde aftellingen blijven zichtbaar.
- Verificatie: tests van de speelse zinnen en de weekzin, en de bestaande tests van de add-on. Nog niet gecontroleerd op het echte scherm.

## 0.2.118
- Herstel: berichten voor het weer, aftellingen en opnamen werden door de server genegeerd.
- Weer: ontbrekende gegevens aangevuld met Open-Meteo. Temperatuur met één decimaal. Kleurrijke meeticonen.
- Aftellen: tegels tonen de categorie in plaats van "Serveroptie".


## 0.2.118
- Herstel: berichten voor het weer, aftellingen en opnamen werden door de server genegeerd. Het weerdetail, het beheer van aftellingen en de opnamecontrole werken nu.
- Weer: ontbrekende gegevens (gevoelstemperatuur, luchtdruk, wind, neerslag komend uur, uurverwachting, zon, UV, luchtkwaliteit) worden aangevuld met Open-Meteo. Maanfase verwijderd. Temperatuur met één decimaal en groter. Kleurrijke meeticonen.
- Aftellen: tegels tonen de categorie in plaats van "Serveroptie". Aftellingen en het Overzicht gebruiken dezelfde lijst.
- Verificatie: tests van de parser, de datumberekening, het weer en de agenda. Nog niet gecontroleerd op het echte scherm en met de echte gegevens.


## 0.2.117
- Aftellen herwerkt: visuele tegels in een raster, uitgelichte gebeurtenissen bovenaan, filters per categorie, en dynamische accenten die naar de datum toe veranderen. Verjaardagen tellen automatisch door naar het volgende jaar.
- Aftellingen zijn één centrale bron op de server: serveropties (alleen lezen), eigen aftellingen en agenda-afspraken. Overzicht en Aftellen tonen dezelfde lijst. Browser-aftellingen worden eenmalig overgenomen.
- Regels in de serveropties die niet kloppen, worden gemeld met de reden op het tabblad Aftellen. Het Overzicht toont de vier eerstvolgende of vastgepinde aftellingen.
- Eigen aftellingen kunnen worden toegevoegd, bewerkt, verwijderd, uitgelicht, vastgepind en van een afbeelding voorzien. Verwijderen haalt nooit een agenda-afspraak weg.
- Verificatie: tests van de parser, de datumberekening en de jaarovergang. Nog niet gecontroleerd op het echte scherm en met de echte agenda en serveropties.


## 0.2.116
- Weer: volwaardige pagina met vier secties. Actueel weer met gevoelstemperatuur, luchtvochtigheid, wind, windrichting en neerslag. Zeven dagtegels: tik op een dag om de uurgrafiek aan te passen. Buienradar met animatie, afspeelknop en schuifbalk, rond Knesselare. Uurgrafieken voor temperatuur, neerslag en wind. Aanvullend: zonsopgang, zonsondergang, daglengte, maanfase, UV-index, luchtkwaliteit en luchtdruk. Waarschuwingen op basis van de verwachting.
- Weer: gegevens uit Home Assistant, Open-Meteo (zon, UV, luchtkwaliteit) en RainViewer (radar). Alles wordt 10 minuten gecachet.
- Allowlist: thuiszone (coördinaten) en extra weerattributen.
- Verificatie: tests van maanfase, windrichting, radarmarker en de radarroute. Nog niet gecontroleerd op het echte scherm en op de echte gegevens.


## 0.2.115
- Aftellen: de lijst is verticaal scrollbaar, zodat ook verre datums bereikbaar zijn.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.114
- Menu Klimaat heet nu Airco's.
- Nieuw menu Weer: de verwachting voor de komende 7 dagen, met temperatuur, neerslag, kans en wind per dag.
- Nieuw menu Aftellen: alle aftellingen en verjaardagen uit de add-on-opties, op volgorde. Tik op een item om de agenda op die dag te openen.
- De limiet voor aftellingen is verhoogd van 12 naar 40.
- Verificatie: syntaxiscontrole en een controle van het formaat van de aftellingen. Nog niet gecontroleerd op het echte scherm.


## 0.2.113
- Voertuigen: de foto's van de BMW iX en de Volvo EX40 zijn vervangen door de nieuwe foto's. Ze zijn transparant en bijgesneden op de auto. Op het Overzicht en op de pagina Voertuigen en laden zijn de auto's ongeveer even groot.
- Verificatie: de afbeeldingen zijn gecontroleerd op afmetingen en transparantie. Nog niet gecontroleerd op het echte scherm.


## 0.2.112
- Verjaardagsmodus: op een verjaardag verschijnt een persoonlijke begroeting ("Gefeliciteerd, [naam]!", bij meerdere jarigen met "en"). De begroeting bovenaan wordt "Hoera!".
- Verjaardagsmodus: subtiele confetti achter de tegels en feestelijke goud- en roze accenten. Alleen op de verjaardag zelf, en uit bij "verminder beweging".
- Verificatie: syntaxiscontrole en een test van de verjaardagsnamen. Nog niet gecontroleerd op het echte scherm.


## 0.2.111
- Seizoen- en feestthema verwijderd. De accentkleuren voor Kerst, Nieuwjaar, Pasen, Halloween, lente en zomer zijn teruggedraaid, en de begroeting op verjaardagen is weer de standaardtekst.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.110
- Seizoen- en feestthema: het scherm krijgt automatisch subtiele accentkleuren. Kerst, Nieuwjaar, Pasen (rond Eerste Paasdag), Halloween (vanaf 25 oktober), lente en zomer.
- Op een verjaardag wordt de begroeting "Hoera!" en krijgt het scherm een feestelijk accent.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.109
- Overzicht: de tekst onder de begroeting is relevant. Op een verjaardag verschijnt "Gefeliciteerd, [naam]!". Op feestdagen komt de feestdag, daarna afvalophaling van vandaag of morgen, en aftellingen van vandaag, morgen of binnen een week.
- Overzicht: als er niets speciaals is, wisselen berichten elkaar af, zoals een opgeladen Volvo of het weer van morgen. Anders blijft het standaardadvies, met een avondregel na 20:00.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.108
- Overzicht: de weericonen zijn subtiel geanimeerd. Zon draait langzaam, wolken zweven, regen en sneeuw deinen zacht en onweer flikkert. Bij de systeeminstelling "verminder beweging" staat de animatie uit.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.107
- Stabiliteit: een fout bij het zoeken naar opnamen laat de add-on niet meer herstarten. De fout wordt in het logboek gezet.
- Logboek: bij het begin van elke opnamezoektocht staat een regel "Opnames zoeken gestart voor …".
- Verificatie: syntaxiscontrole en de tests van de opnamelogica. Nog niet gecontroleerd op het echte systeem.


## 0.2.106
- Overzicht: de min- en plusknoppen van de airco zijn afgeronde knoppen in plaats van afgeplatte ovalen.
- Overzicht: de titels Beneden en Boven hebben dezelfde stijl als de andere tegeltitels.
- Overzicht: de knop Volledige agenda is volledig zichtbaar en niet meer doorzichtig.
- Overzicht: de begroeting houdt rekening met het tijdstip. 's Avonds en 's nachts verschijnt geen dagadvies zoals de paraplu.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.105
- Overzicht: de naam van de airco (Beneden of Boven) staat linksboven in de tegel. De temperatuur staat midden in de cirkel.
- Overzicht: de statustekst onder de temperatuur is verwijderd.
- Overzicht: de min- en plusknoppen van de airco-tegels zijn 10% kleiner.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.104
- Overzicht: de airco heeft onder de cirkel de knoppen Verwarmen, Koelen en Uit. Zo kies je wat het toestel doet, en je zet het altijd uit vanaf het overzicht.
- Overzicht: de tekst "doel" is verborgen. De min- en plusknoppen blijven werken.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.103
- Overzicht: onder de temperatuur van elke airco staat nu of het toestel verwarmt, koelt of in standby is ("Verwarmt", "Koelt", "Standby", "Uit"). Dat is de werkelijke werking, los van de gekozen modus. Zonder die gegevens van Home Assistant wordt niets getoond.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.102
- Overzicht: de tegels weer en klimaat zijn 30 px hoger, zodat de airco-ring en de knoppen groter kunnen. De tegels videodeurbel en voertuigen en laden zijn 30 px lager.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.101
- Overzicht: de energiebalk is verborgen. Het energietabblad blijft beschikbaar met alle gegevens.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.100
- Overzicht: weer, klimaat beneden en klimaat boven staan in één rij, met een verdeling van 40 % weer, 30 % beneden en 30 % boven. De drie tegels zijn even hoog.
- Overzicht: beneden en boven zijn weer aparte tegels. De temperatuurcirkel staat in het midden, daaronder de modusknop en daaronder de min- en plusknop naast elkaar.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.99
- Overzicht: de klimaattegels voor beneden en boven zijn samengevoegd tot één tegel, met de twee thermostaten naast elkaar. De tegel neemt minder ruimte in.
- Overzicht: het weer krijgt de vrijgekomen ruimte, zodat de windinformatie beter past.
- Verificatie: syntaxiscontrole. Nog niet gecontroleerd op het echte scherm.


## 0.2.98
- Boodschappenlijst: nieuw menu-item. Artikelen toevoegen, afvinken en verwijderen. Veelgekozen artikelen als snelkeuze. Afgevinkte of alle artikelen wissen na bevestiging. De lijst wordt op dit scherm bewaard (browser), niet in Home Assistant.
- Overzicht: de windsnelheden staan volledig zichtbaar in de weerkaart.
- Overzicht: de batterijwaarschuwing is een compact rood icoontje met "Batterij bijna leeg" naast het rijbereik. De aparte balk is verwijderd.
- Overzicht: de Sonos-tegel toont "Sonos" met daaronder de ruimte en de status, bijvoorbeeld "Woonkamer · Speelt".
- Overzicht: de tekst op de knop "Volledige agenda" is wit.
- Verificatie: automatische tests van de lijstlogica en de filters. Nog niet gecontroleerd op het echte scherm.


## 0.2.97
- Overzicht: regeniconen zijn blauw en zoniconen geel. Neerslag en wind zijn iets groter.
- Overzicht: de temperatuurcirkel van klimaat krijgt een subtiele kleur per modus: oranje bij verwarmen, blauw bij koelen en grijs bij uit.
- Overzicht: de videodeurbel toont de status "Actueel" met het tijdstip van de laatste geslaagde beeldverversing, of "Offline".
- Overzicht: bij een voertuigbatterij onder 20% verschijnt de waarschuwing "Batterij bijna leeg".
- Overzicht: de grasrobot toont "In laadstation" in plaats van "Gedockt".
- Overzicht: de Sonos-tegel toont de actieve ruimte en, indien beschikbaar, artiest en nummer. Tv-, video-, web- en andere niet-muziekbronnen worden niet getoond.
- Overzicht: aftelkalenders openen de agenda op de bijbehorende datum.
- Overzicht: de knop "Volledige agenda" heeft meer contrast en de afvalbolletjes zijn groter.
- Verificatie: automatische tests en de Sonos-metadatafilter. Nog niet gecontroleerd op het echte scherm en op de echte speakers.


## 0.2.96
- Gezinsagenda: dag- en weekweergave tonen 07:00 tot 22:00 op het scherm. Er wordt niet meer automatisch naar het huidige uur gescrold. Afspraken buiten die uren staan in de lijst "Hele dag".
- Gezinsagenda: de actuele tijd is een subtiele lijn. Dagnamen zijn leesbaarder.
- Gezinsagenda: hele-dagafspraken en meerdaagse afspraken lijnen correct uit op het kalenderraster. In de maandweergave staan alleen echte meerdaagse afspraken als balk; alle weekrijen zijn even hoog; wat niet past wordt "+X meer".
- Gezinsagenda: gelijktijdige afspraken staan naast elkaar.
- Gezinsagenda: tik op een vrij tijdstip om een nieuwe afspraak te openen met datum en tijd ingevuld. Tik op een datum in de maand om de dagweergave te openen.
- Gezinsagenda: de schakelaar "Hele dag" is een moderne schakelaar. De knop Opslaan valt meer op.
- Gezinsagenda: veeg links of rechts om naar de vorige of volgende periode te gaan. Verticaal scrollen blijft werken.
- Verificatie: automatische tests met synthetische afspraken. Nog niet gecontroleerd op het echte scherm en op de echte iCloud-agenda's.


## 0.2.95
- Gezinsagenda: dubbele en driedubbele afspraken zijn opgelost. Afspraken die in meerdere opgehaalde periodes voorkomen, tellen nu één keer. Dubbel ingevulde agenda's in de opties tellen ook één keer.
- Gezinsagenda: dagweergave met een verticale tijdlijn en grotere afspraken. Hele-dag-afspraken staan bovenaan.
- Gezinsagenda: weekweergave met uren links, afspraken op het juiste tijdstip en balken voor hele-dagafspraken en meerdaagse afspraken.
- Gezinsagenda: maandweergave met balken over meerdere dagen en meer afspraken per dag.
- Gezinsagenda: kleuren per categorie (gezinsafspraken per agenda, verjaardagen, feestdagen, ophalingen).
- Gezinsagenda: nieuwe afspraak met titel, agenda, hele dag, start- en einddatum en -tijd, locatie en opmerkingen. Opslaan verstuurt één afspraak, ook bij een dubbele tik.
- Gezinsagenda: bestaande afspraken openen voor details. Wijzigen en verwijderen kan vanuit het dashboard niet, omdat Home Assistant die acties voor agenda's niet aanbiedt.
- Gezinsagenda: de maandweergave opent bij het betreden van het tabblad.
- Verificatie: automatische tests met synthetische afspraken. Nog niet gecontroleerd op de echte iCloud-agenda's en op het touchscreen.


## 0.2.94
- Camera's: de filters (periode, camera en type) zijn verwijderd. De gebeurtenissenlijst toont de gebeurtenissen van de afgelopen 24 uur.


## 0.2.93
- Camera's: de herhaalde tekst onder de beelden is vervangen door een fullscreen-icoon rechtsboven. Tik op het beeld of het icoon voor het livebeeld.
- Camera's: de "…" bij gebeurtenissen is vervangen door een duidelijke status: "Controleren…", "Geen opname" of "Onbekend" als Home Assistant niet antwoordt. De afspeelknop verschijnt alleen bij een bevestigde opname.
- Tuin: de bovenste tegels zijn ongeveer 20% lager.
- Tuin: bij een lege maaigeschiedenis staat "Geen maaibeurten in deze periode". Ontbrekende meetgegevens worden apart aangegeven.
- Tuin: de toelichting bij de maaigeschiktheid is korter. Technische informatie over sensoren staat onder Instellingen > Systeem.
- Verificatie: automatische tests, waaronder de afspeelroute met nagebootste Home Assistant-antwoorden. Nog niet gecontroleerd op de echte Home Assistant: het afspelen van opnames, de maaihoogte-eenheid en de hoogte van de tegels.


## 0.2.92
- Tuin: foutieve storingsmelding opgelost; "no_error" telt niet meer als storing. Rode waarschuwing alleen bij een echte storing.
- Tuin: grasrobotafbeelding 40% groter; maaigeschiedenis-grafiek hoger.
- Tuin: maaihoogte-eenheid komt uit Home Assistant; de waarde wordt bij het aanpassen gecontroleerd op het bereik van de maaier en de weergave wordt direct ververst.
- Tuin: gebruiksduur van het maaimes in Nederlandse opmaak (bijv. 1.105,9 uur).
- Tuin: weekverwachting toont altijd zeven dagen. Ontbreekt een dag, dan staat er "Geen gegevens" in plaats van verzonnen waarden. Recente neerslag is niet beschikbaar en wordt daarom niet meegerekend.
- Camera's: periodefilter 24 uur, 48 uur en 7 dagen (afhankelijk van de beschikbare historiek).
- Camera's: tik op het beeld voor het livebeeld. Persoon- en aanbelgebeurtenissen van de laatste 2 minuten krijgen een subtiele puls.
- Camera's: gebeurtenissen zijn groter. De afspeelknop verschijnt alleen als de server bevestigt dat er een opname is; anders staat er "Geen opname".
- Camera's: de opnamezoektocht is parallel en wordt 5 minuten onthouden. Wachten duurt maximaal 75 seconden, daarna volgt een melding.
- Verificatie: automatische tests en synthetische data. Nog niet gecontroleerd op de echte Home Assistant: opnamen (tijd-matching), maaihoogte-eenheid en maaigeschiktheid.


## 0.2.91
- Tuin: de pagina scrolt weer verticaal. De kaarten krimpen niet meer, zodat de weerstrip onderaan bereikbaar is.


## 0.2.90
- Tuin: grasrobotkaart vergroot, batterijbalk groen, "In laadstation" bij gedokt. Maaihoogte aan te passen met −/+ binnen de grenzen van de maaier. Volgende en laatste maaibeurt zichtbaar.
- Tuin: maaigeschiedenis met totale maaitijd uit de maaitijd-statistiek en een staafdiagram per dag (of per week bij 90 dagen).
- Tuin: 7-daagse weerverwachting met min/max-temperatuur, neerslag en kans. Vorst, nat weer en maaigeschiktheid zijn indicatief.
- Camera's: paginatitel, 2×2-raster met gelijke vakken en vaste beeldverhouding (niet uitgerekt). Tijdstip van de laatste snapshot per camera.
- Camera's: filters op camera en type (beweging, persoon, voertuig, pakket, dier, aanbellen). Gebeurtenislijst apart scrollbaar.
- Camera's: tik op een gebeurtenis om de opname te bekijken (UniFi Protect via Home Assistant). Lukt dat niet, dan staat er een melding met de reden.
- Camera's: de aanbelmelding sluit de screensaver en opent de videodeurbel, ook vanaf andere tabbladen. Livestreams worden afgesloten bij terugkeer naar het dashboard.
- Muziek: Bladeren verwijderd van de muziekpagina.
- Verificatie: automatische tests en synthetische data. Nog niet gecontroleerd op de echte Home Assistant: opnames, maaihoogte, screensaver en aanbelmelding.


## 0.2.88
- Muziek: Bladeren is een muziekbibliotheek. Rubrieken met covers waar beschikbaar; niet-muziekbronnen (camera's, afbeeldingen, AI-beelden) zijn weggefilterd.
- Muziek: Nederlandse labels (Favorieten, Afspeellijsten, Radio, Albums, Artiesten, Nummers, Recent gespeeld). "Volume" heet nu "Geluid".
- Muziek: groepsknop naast het volume. Groepsvolume alleen bij een echte groep.
- Muziek: bij TV geen vorige-, volgende-, willekeurig- en herhalenknop. Grotere albumcover tijdens afspelen.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd met de echte bibliotheek en luidsprekers.


## 0.2.87
- Muziek: laatste ronde. Zoeken compacter; "Muziekbron" in plaats van "Bron"; groeperen als compact icoon; groen alleen voor Spotify.
- Muziek: bij TV geen volgende-, willekeurig- en herhalenknop. Nu speelt is compacter, zodat Bladeren al zichtbaar is zonder te scrollen.
- Muziek: ruimtekaarten zonder lege ruimte eronder.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte luidsprekers (groeperen en volume).


## 0.2.86
- Muziek: premium-uitstraling met subtiele Spotify-groene accenten.
- Muziek: ruimtekaarten tonen wat er speelt. Compacte groepsknop (Groeperen / Ontkoppelen) en groepsvolume.
- Muziek: zoekresultaten met cover (via de server, alleen Spotify-beeldservers). Zoeken op playlists en radio.
- Muziek: artiesten spelen af in radiomodus, zodat het sneller start.
- Muziek: afspelen wacht tot 75 seconden op Music Assistant.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte luidsprekers en covers.


## 0.2.85
- Muziek: ruimte kiezen via een dropdown; dubbele volumeregeling weg.
- Muziek: "Nu speelt" met albumnaam, willekeurig en herhalen. Bij TV een TV-icoon.
- Muziek: de server kan willekeurig en herhalen aansturen voor de speler.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte luidsprekers.


## 0.2.84
- Muziek: afspelen wacht maximaal 75 seconden op Music Assistant. Eerder gaf het dashboard na 30 seconden "Afspelen mislukt", terwijl de muziek nog laadde.
- Verificatie: getest met de automatische tests. Nog niet gecontroleerd op het echte afspelen vanuit het dashboard.


## 0.2.83
- Muziek: een artiest speelt af in radiomodus. Music Assistant start dan sneller, in plaats van eerst de volledige lijst van de artiest te laden.
- Verificatie: getest in Home Assistant en met de automatische tests. Nog niet gecontroleerd op het echte afspelen vanuit het dashboard.


## 0.2.82
- Muziek: zoeken op artiest, nummer of album. Nummers en albums spelen af in de gekozen ruimte.
- Verificatie: zoeken in Home Assistant is getest. Het zoeken en afspelen van nummers vanuit het dashboard is nog niet gecontroleerd op het echte scherm.


## 0.2.81
- Muziek: artiest zoeken werkt ook met kleine letters (eerste letter van elk woord wordt hoofdletter; daarna wordt de tekst zoals getypt geprobeerd).
- Muziek: de zoekdienst kiest een geladen Music Assistant-integratie.
- Verificatie: zoeken is in Home Assistant getest. Het zoeken vanuit het dashboard en het afspelen zijn nog niet gecontroleerd op het echte scherm.


## 0.2.80
- Muziek: artiest zoeken via Music Assistant (zoekdienst in Home Assistant). Kies een ruimte (Woonkamer, Keuken, Gang, Badkamer), selecteer een artiest en speel hem af in die ruimte.
- Muziek: volume-regelaar per gekozen ruimte.
- Muziek: de play- en pauzeknop toont meteen de verwachte status.
- Verificatie: zoeken is in Home Assistant getest. Het afspelen vanuit het dashboard en de Kantoor-ruimte zijn nog niet gecontroleerd.


## 0.2.79
- Voertuigen en laden: beide voertuigtegels even hoog. Vergrendelen is uitgeschakeld als het voertuig al vergrendeld is en de status actueel is.
- Laadpaal: dubbele status rechtsboven en de overbodige tekst onder het kerncijfer zijn weg.
- Batterijgrafiek: stapvorm op basis van echte metingen; ontbrekende metingen worden niet verbonden.
- Muziek: de play- en pauzeknop toont meteen de verwachte status, zonder te wachten op Home Assistant.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte apparaten.


## 0.2.78
- Voertuigen en laden: gegevens in twee kolommen, compacter. Beter leesbare labels en waarden.
- Voertuigen en laden: laadpaal met vier kerncijfers naast elkaar: status, laadvermogen, laadsessies en geladen energie. Status "Beschikbaar" in plaats van "Klaar".
- Voertuigen en laden: laadsessies uit één lijst. Plugchoice is de primaire bron; overlappende Volvo-schattingen worden niet dubbel geteld. Kerncijfers en laadhistoriek tonen dezelfde getallen.
- Voertuigen en laden: dubbele Deuren- en Slot-regels in de bedieningsblok verwijderd. Batterijlijnen groen.
- Batterijgrafieken: de lijn blijft doorlopen tot de volgende meting (gat tot 24 uur). Verticale as 0, 25, 50, 75, 100%.
- Stroomschema: tekst nogmaals 10% kleiner.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd met de echte gegevens.


## 0.2.76
- Voertuigen en laden: de voertuigtegels tonen alleen actuele gegevens en bediening. Daaronder staan de laadpaaltegel, de twee batterijgrafieken (0–100%) naast elkaar, en de laadhistoriek.
- Voertuigen en laden: waarschuwing (oranje, met icoon) bij open deuren, open achterklep of een ontgrendeld voertuig. Bedieningsknoppen zijn groter en hebben iconen.
- Voertuigen en laden: "EVDisconnected" wordt getoond als "Voertuig losgekoppeld". De regels Kosten en Terugbetaling zijn verwijderd.
- Laadhistoriek: de sessie van de Plugchoice-lader en de schatting van de Volvo staan in een tabel, met de bron erbij.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd met de echte gegevens en bedieningsknoppen.


## 0.2.75
- Voertuigen en laden: scrollen werkt; de kaarten krimpen niet meer weg.
- Voertuigen en laden: afbeeldingen 20% kleiner, actieradius groter naast het percentage, batterijbalk groen, oranje of rood op niveau.
- Voertuigen en laden: bedieningsknoppen direct onder de actuele gegevens (alleen als de entiteiten in de add-on-opties staan).
- Voertuigen en laden: batterijgrafiek groter, met percentages. Laatste update met datum en tijd; verouderde gegevens worden gemarkeerd.
- Voertuigen en laden: laadsessies in een tabel (datum, kWh, laadduur).
- Laadpaal: laatste laadsessie van de Plugchoice-lader.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd met de echte gegevens en bedieningsknoppen.


## 0.2.74
- Voertuigen en laden: de laatste laadsessie van de Plugchoice-lader staat in de laadpaalkaart, met kWh, start- en stoptijd en de reden van stoppen. De gegevens komen uit de Home Assistant-sensor `sensor.laatste_laadsessie`.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd met de echte sensor op het scherm.


## 0.2.73
- Energie: netafname en teruglevering zijn even groot. De vier onderste grafieken staan in een raster van 2 × 2 en zijn groter.
- Energie: bij de airco's staan het actuele vermogen (kW) en daaronder het dagverbruik (kWh). De stroompijl beweegt alleen bij actueel vermogen.
- Energie: betere leesbaarheid van assen en grafiekwaarden. "Available" is vertaald naar "Beschikbaar".
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd met echte meetgegevens.


## 0.2.72
- Stroomschema: de pijl naar een airco beweegt zolang die verwarmt of koelt, op basis van de status van de airco zelf.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte airco's.


## 0.2.71
- Klimaat: "Vermogen nu" is verwijderd bij beide airco's (klimaatkaart en stroomschema). De geschatte compressorwaarde van de Daikin-integratie was niet betrouwbaar.
- Stroomschema: de airco-knooppunten tonen de energie van vandaag. De status (verwarmt, koelt, stand-by of uit) komt uit de airco zelf.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte airco's.


## 0.2.70
- Klimaat: energie vandaag van een airco wordt pas als verouderd getoond na 90 minuten (die sensor wordt ongeveer elk uur bijgewerkt). Vermogen na 10 minuten.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte airco's.


## 0.2.69
- Klimaat: de gekleurde lijn toont de gewenste temperatuur en eindigt bij het bolletje (geel bij aan, grijs bij uit).
- Klimaat: bij een airco met een verouderde energie- of vermogensmeting (langer dan 10 minuten geen update) verschijnt een streepje met de tijd van de laatste update. Ook in het stroomschema.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte airco's.


## 0.2.68
- Klimaat: zichtbaar bolletje op de gewenste temperatuur in het wieltje. Bij een aan staande airco is het geel en draaibaar; bij een uitstaande airco is het grijs en alleen zichtbaar.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte airco's.


## 0.2.67
- Klimaat: het wieltje reageert op slepen. De temperatuur wordt verstuurd bij loslaten.
- Klimaat: de aan-schakelaar zet de airco op verwarmen (of auto/koelen). Voorheen werd ventileren gekozen, waardoor de compressor niet draaide.
- Klimaat: vermogen van de compressor wordt in kW getoond, met eenheidscontrole.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte airco's.


## 0.2.66
- Klimaat: de grafieken zijn van de pagina verwijderd. Beneden en Boven staan naast elkaar.
- Klimaat: per airco de bediening links en de meetwaarden onderaan in een raster. De pagina scrolt als de inhoud niet past.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op het echte scherm.


## 0.2.65
- Klimaat: de pagina is rustiger en scrolt. Beneden en Boven staan onder elkaar, met bediening links en grafiek rechts.
- Klimaat: de temperatuurgrafiek is vloeiend in plaats van trapvormig.
- Klimaat: de cijfers (temperatuur, gewenste temperatuur, buiten, luchtvochtigheid, energie en vermogen) zijn groter en staan in gelijke vakjes.
- Klimaat: modi en kracht zijn hoger en makkelijker aan te tippen.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op het echte scherm.


## 0.2.64
- Klimaat: de gewenste temperatuur stel je in door over de ring te slepen. De opdracht wordt verstuurd bij loslaten.
- Klimaat: de kracht (Auto, Stil, 1–5) per airco staat zichtbaar onder de modusknoppen.
- Klimaat: bij een modus zonder temperatuurinstelling (bijvoorbeeld ventileren) verschijnt een streepje. Kies Verwarmen of Koelen om de temperatuur in te stellen.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd op de echte airco's.


## 0.2.63
- Energiestromen: vermogens-sensoren tonen nu de juiste waarde. De eenheid (kW of W) wordt meegestuurd, zodat netafname, laadpaal en airco's niet meer op 0,00 kW blijven staan.
- Energie: periodetotalen (Week, Maand, Jaar) komen uit de langetermijnstatistieken van Home Assistant (alleen lezen). Tegels en grafieken gebruiken dezelfde bron. Zonder statistieken valt de app terug op de historiek.
- Historiek: meterstanden met 4 decimalen, zodat de watermeter nauwkeurig blijft.
- Stroomschema: iets kleinere tekst zodat die beter in de vakjes past.
- Verificatie: getest met synthetische data en de automatische tests. Nog niet gecontroleerd met echte meetgegevens.


## 0.2.62
- Stroomschema: de onderdelen zijn hoger, met minder tekst per onderdeel, zodat cijfers en regels binnen de vakjes passen.
- Verificatie: getest met synthetische data (incl. een scenario met alle onderdelen actief) en de automatische tests. Nog niet gecontroleerd met echte meetgegevens.


## 0.2.61
- Stroomschema: volledige paginabreedte, woning centraal, met zonnepanelen, thuisbatterij, elektriciteitsnet, laadpaal en beide airco's eromheen.
- Stroomschema: per onderdeel het actuele vermogen, het dagverbruik of de dagproductie en de status. De thuisbatterij heeft een balk voor het batterijpercentage.
- Stroomschema: geanimeerde stroomlijnen met pijlen. De richting en kleur volgen de werkelijke stroom.
- Grootverbruikers zijn in het stroomschema opgenomen; de aparte tegel is verwijderd.
- Netafname in het schema en in de grafiek komen overeen: de historiek is omgerekend naar kW en de actuele waarde is toegevoegd.
- Teruglevering heeft een eigen grafiek met een dynamische schaal.
- Voorbereid op de SolarEdge-koppeling. Zolang de sensoren ontbreken, tonen zonnepanelen en batterij "Niet gekoppeld" en wordt er geen waarde verzonnen.
- Verificatie: getest met synthetische data (incl. een scenario met alle onderdelen actief) en de automatische tests. Nog niet gecontroleerd met echte meetgegevens.


## 0.2.60
- Stroomschema: dynamisch energieoverzicht met geanimeerde stroompijlen. De richting en kleur volgen de werkelijke stroom.
- Stroomschema: netafname en teruglevering komen van dezelfde live sensoren als de tegels. Laadpaal toont vermogen, status en energie vandaag. Airco toont het gecombineerde vermogen.
- Stroomschema: onderscheid tussen 0,00 kW (echte nulmeting), een streepje bij ontbrekende gegevens en "Niet gekoppeld" voor apparaten zonder sensor.
- Stroomschema: het woningtotaal wordt alleen berekend als netmeting en de benodigde apparaten bekend zijn. Laadpaal en airco worden niet dubbel geteld.
- Voorbereid op de SolarEdge-koppeling (zonnepanelen en thuisbatterij). Zolang de sensoren ontbreken, tonen ze "Niet gekoppeld" en wordt er geen waarde verzonnen.
- Grafieken: exacte waarde bij aanraken of hover; de staafdiagrammen tonen de waarde van het aangeraakte tijdvak.
- Meterberekening: een teller-reset telt niet mee als daling, zodat het dagverbruik niet meer kan dalen terwijl de meterstand stijgt.
- Verificatie: getest met synthetische data (incl. een SolarEdge-scenario) en de automatische tests. Nog niet gecontroleerd met echte meetgegevens.


## 0.2.59
- Energie: alle grafiekassen tonen de juiste eenheid (kW, kWh, m³ of liter), nooit graden.
- Energie: eindwaarden en meettijdstippen van de grafieken overlappen niet meer.
- Energie: tegels en staafdiagrammen gebruiken dezelfde periodeberekening en afronding.
- Energie: staven zijn beperkt in breedte. Vandaag en Gisteren tonen per uur, Week en Maand per dag, Jaar per maand.
- Energie: de elektriciteitsgrafiek gebruikt de beschikbare hoogte op het scherm.
- Energie: grote getallen in de tegels blijven op één regel.
- Historiek: meer datapunten voor Maand en Jaar, zodat de dag- en maandgrenzen nauwkeuriger zijn.
- Verificatie: getest met synthetische data voor alle vijf periodes en met de automatische tests. Nog niet gecontroleerd met echte meetgegevens. Let op: Maand en Jaar zijn alleen zo betrouwbaar als de bewaartermijn van de historiek in Home Assistant (recorder).


## 0.2.58
- Energie: periodeverbruik gebruikt een ruimer meetvenster, zodat lege periodetegels zoveel mogelijk worden voorkomen. Vandaag start om middernacht (lokale tijd) in plaats van 24 uur terug.
- Energie: het stroomschema toont afname en teruglevering apart; de waarden komen overeen met de grafiek.
- Energie: staafdiagrammen tonen een getallenas met ronde waarden, en de staven beginnen naast de as.
- Energie: de elektriciteitsgrafiek is compacter, de legenda staat zichtbaar en het eindlabel van de teruglevering is beter leesbaar.
- Historiek: bij het uitdunnen blijven het eerste en het laatste meetpunt behouden, zodat het verbruik per periode klopt.
- Verificatie: getest met testgegevens en de automatische tests. Nog niet gecontroleerd met echte meetgegevens; de eenheid van de meters is kWh.


## 0.2.57
- Historiek: bij het uitdunnen wordt per tijdsvak de laatste meting bewaard en altijd de beginstand. Meterstanden blijven daardoor correct, en het periodeverbruik (kWh, m³, liter) klopt beter.
- Energie: injectie-icoon bij teruglevering per dag.
- Verificatie: getest met testgegevens en de automatische tests. Nog niet met echte meetgegevens. Nog open: verticale assen en schaal van de staafdiagrammen, en de ruimte in de elektriciteitsgrafiek.


## 0.2.56
- Energie: stroomschema benut de hoogte; iconen, titels en waarden overlappen niet meer; airco is volledig zichtbaar.
- Energie: staafdiagrammen tonen een nulwaarde als nulbalk; de schaal start bij nul.
- Energie: periodekeuze Vandaag, Gisteren, Week, Maand en Jaar werkt door in tegels, grafieken en staven.
- Energie: pagina mag verticaal scrollen; grafieken netafname en teruglevering per dag blijven apart.
- Verificatie: de energiepagina is met testgegevens gecontroleerd. Met echte meetgegevens nog niet.


## 0.2.55
- Energie: periodeverbruik in de vier bovenste tegels hersteld: meters worden over een ruimere periode opgehaald, zodat de beginstand bekend is. Ontbrekende gegevens tonen een streepje, nooit een nul.
- Energie: periodes Vandaag, Gisteren, Week, Maand en Jaar.
- Energie: stroomschema ongeveer 30% lager; teksten en airco zonder overlap.
- Energie: grootverbruikers compacter, met duidelijk onderscheid tussen actief en inactief.
- Energie: drie grafieken groter: elektriciteit onderaan links, gas en water rechts. Eindlabels zonder overlap.
- Energie: injectie-icoon bij teruglevering; dubbele meterstanden onderaan verwijderd.
- Energie: pagina mag scrollen; extra grafieken voor netafname en teruglevering per dag (kWh).
- Herstel: eigen iconen voor camera's (persoon, beweging, pakket) werden niet geladen en zijn hersteld.
- Klimaat: zie 0.2.53 en 0.2.54 hierboven.


## 0.2.54
- Energie: nieuwe indeling met vier kpi-tegels (netafname, teruglevering, gas, water), stroomschema met woning centraal, grootverbruikers met actief/inactief, elektriciteitsgrafiek onderaan, gas en water rechts.
- Energie: periodekeuze Vandaag, Gisteren, Week, Maand en Jaar; verbruik over de periode in kWh, actuele vermogens in kW.
- Energie: ontbrekende gegevens worden als streepje getoond, nooit als nul. Zonnepanelen en thuisbatterij staan gestippeld als niet gekoppeld.
- Energie: meterstanden onderaan; geen kostentegel.
- Energie: grotere waarden, iconen en periodeknoppen; meer contrast.
- Klimaat: gedeelde Y-as voor Beneden en Boven, legenda met gewenste temperatuur, historiek elke 5 minuten vernieuwd. Ventileren en ontvochtigen verwijderd; drie modi.
- Let op: de energiegrafieken zijn met testgegevens gecontroleerd, niet met echte meetgegevens.


## 0.2.53
- Klimaat: grafiek vult de breedte van de rechterkolom; aslabels, datum- en tijdsaanduidingen en legenda zijn groter.
- Klimaat: eenheid °C groter in de temperatuurcirkel; "Gewenste temperatuur" in gewone schrijfwijze.
- Klimaat: legenda en onderste statistieken gecentreerd en zichtbaar; de grafiek krimpt mee als de ruimte krap is.
- Klimaat: de knoppen Ventileren en Ontvochtigen zijn verwijderd; Verwarmen, Koelen en Auto staan op één rij.
- Klimaat: temperatuurcirkel en gewenste temperatuur iets lager, met meer afstand tot de aan/uit-schakelaar.


## 0.2.52
- Klimaat: Beneden en Boven gebruiken dezelfde Y-as met ronde temperatuurwaarden.
- Klimaat: legenda toont de gewenste temperatuur; het doel heet nu "Gewenste temperatuur".
- Klimaat: lijnen iets dikker; statistieken groter en zonder binnenkaders.
- Klimaat: de historiek wordt elke vijf minuten ververst terwijl de pagina open staat, zodat metingen niet uren oud blijven. Het eindpunt van de lijn is de actuele sensorwaarde.


## 0.2.51
- Klimaat: aan/uit-schakelaar rechts naast de naam van de verdieping; geen "Nu" meer in de temperatuurcirkel; min- en plusknop dichter bij de doeltemperatuur.
- Klimaat: meetwaarden onderaan groter en zonder binnenkaders; beide verdiepingen passen op 1920×1080 zonder scrollen.
- Klimaat grafiek: grotere grafiek met fijne lijnen (goud binnen, lichtblauw buiten), gewenste temperatuur als stippellijn, ronde Y-as, datum en tijd op twee regels, en de laatst gemeten waarde met tijdstip aan het einde van de lijn. Bij aanwijzen of aanraken verschijnen het tijdstip en de gemeten waarden.
- Klimaat: de knop "Geavanceerde instellingen" (ventilator, luchtstroom, streamer) is op verzoek verwijderd van de pagina. De code blijft bewaard.


## 0.2.50
- Klimaat: temperatuurcirkel 30% groter, met de actuele temperatuur en eenheid (bijvoorbeeld 21,5 °C).
- Klimaat: aan/uit-schakelaar direct naast Beneden of Boven; geen dubbele statusvermelding meer.
- Klimaat: doeltemperatuur groter, met min- en plusknop direct ernaast.
- Klimaat: vijf modi met grotere iconen en tekst; actieve modus duidelijk gemarkeerd.
- Klimaat: "Geavanceerde instellingen" als duidelijke uitklapknop; onderste statistieken groter en zonder binnenkaders.
- Klimaat grafiek: tijdaanduidingen met datum. Een temperatuur blijft gelden tot de volgende meting; een onderbreking verschijnt pas na 24 uur zonder meting.
- Alles past op 1920×1080 zonder te scrollen.


## 0.2.49
- Klimaat: de pagina past nu op één scherm zonder te scrollen (compactere temperatuurring, knoppen en meetwaarden).
- Klimaat: de temperatuurgrafiek is een stapgrafiek: een waarde blijft staan tot de volgende meting, met de laatste temperatuur aan het einde van de lijn. Lijnen breken alleen af bij echte onderbrekingen.


## 0.2.48
- Hotfix: iconen in de keuzeknoppen (Iconen kamers, Verlichting) hadden een onbegrensde maat; nu 22 pixels.
- Hotfix: lampregels in Ruimte-indeling: naam, knop Verbergen en kamerkeuze staan op één regel en worden niet meer afgebroken.


## 0.2.47
- Overzicht: de knop "Volledige agenda" opent nu de gezinsagenda.
- Verlichting: lampen kun je op dit dashboard verbergen en weer tonen (Instellingen, Verlichting, Ruimte-indeling). Een lamp wordt niet uit Home Assistant verwijderd.
- Verlichting: generieke lampnamen (Lamp 2, Spot 5) krijgen de kamernaam erbij, zodat ze uniek en herkenbaar zijn.


## 0.2.46
- Overzicht: energiebalk met iconen en stroomrichting; marge onder de weertegel; voertuigregel met dezelfde kW-weergave als de detailpagina.
- Verlichting: grotere ruimtetegels en knoppen; warme gloed bij actieve ruimtes; doorklik-label "Lampen"; instelbare volgorde van de ruimtes.
- Klimaat: ronde temperatuurweergave met de actuele temperatuur in het midden; plus en min naast het doel; schakelaar Aan/Uit; vijf modi op één rij met iconen; geavanceerd deel uitklapbaar; grafiek over de gekozen periode met tijdsaanduidingen en onderbrekingen bij ontbrekende metingen; Beneden voor Boven.
- Energie: vermogensgrafiek over de volle breedte met vaste kleuren (afname goud, teruglevering groen); tabs Dag, Week en Maand; Laadpaal als knooppunt in het stroomschema.
- Voertuigen: vaste rijen voor BMW iX M70 en Volvo EX40 (inclusief kilometerstand en deuren); laadtijd alleen tijdens het laden; laatst bijgewerkt; lege bedieningskaders verdwenen; compacte laadpaaltegel.
- Muziek: één centrale speler voor Ruimte of Spotify; losse Spotify-kaart onderaan verwijderd; bladeren door mediabronnen met afspelen (nog niet getest met echte bronnen).
- Tuin: grotere grasrobotafbeelding; knoppen met icoon; storingsmelding; weericonen; periodes 7, 30 en 90 dagen; compacte melding bij lege historiek.
- Camera's: iconen per detectietype; filters per camera en type; dubbele meldingen gegroepeerd; gebeurtenissen aanklikbaar naar het livebeeld; snapshot en livebeeld onderscheiden.
- Gezinsagenda: dynamisch aantal weken per maand (maandag-zondag); grotere dagtegels; vandaag gemarkeerd; agendabeperkingen verplaatst naar het configuratiecentrum.
- Configuratiecentrum: hoofdpagina met negen categorietegels (3×3), per scherm of centraal; categoriepagina\x27s; scènes per sfeermodus; eigen aftelkalenders; ruimte-indeling en iconen per kamer; standaardspeler; versie- en koppelingsoverzicht; pincode onder Systeem.
- Algemeen: subtielere achtergrond; hoger contrast voor secundaire tekst; minimale aanraakhoogte van 48 pixels; geen kaders binnen kaders.
- Niet in deze versie: energietarieven grafisch (geschrapt); Fully Kiosk-onderdelen (wachten op het scherm); zoeken in muziek; gebeurtenisbeelden van camera's; Jaar- en maandpiek in energie.


## 0.2.45
- Overzicht: klimaattegels Beneden en Boven gevuld; weerregel binnen de tegel; agenda toont alleen volledige afspraken; Volvo-kaart met kilometerstand en deurstatus.
- Klimaat: Beneden eerst; modi met iconen; ventilator, luchtstroom en streamer in een uitklapbaar deel; grotere grafiekassen.
- Energie: grafisch stroomschema met bewegende stromen; niet-gekoppelde zonnepanelen en thuisbatterij grijs en gestippeld; technische teksten verwijderd.
- Muziek: bronkeuze per speaker (tv, radio, Spotify); bladeren door mediabronnen met afspelen (nog niet getest met echte bronnen).
- Tuin: acties naast elkaar; geschiedenis 7, 30 en 90 dagen; sectie "Tuin: later" verwijderd; grasrobotfoto.
- Gezinsagenda: grotere tekst; meerdaagse afspraken op alle dagen; lege ruimte boven de weken weg.
- Verlichting: drie ruimtes per rij; grijze schuif bij uit zonder percentage; bevestiging bij Alles uit.
- Instellingen: menu-items verbergen; schermprofiel Automatisch; terug naar overzicht na inactiviteit; screensaver met klok; versie en verbindingsstatus; snelacties (lampen en scènes, max 3); benamingen en iconen per lamp en kamer; ruimte-indeling; scènes per sfeermodus; eigen aftelkalenders; voertuigbedieningen zichtbaar of verborgen; volgorde van de rechterkolom.
- Niet in deze versie: energietarieven grafisch (geschrapt), Fully Kiosk-integratie (wacht op het scherm), schermprofielen per scherm (geschrapt).


## 0.2.44
- Overzicht: de klimaattegels Beneden en Boven tonen weer de actuele temperatuur en de doeltemperatuur (er was een naamconflict tussen twee functies).


## 0.2.43
- Volvo EX40: kilometerstand, deurstatus (voor links, voor rechts, achter links, achter rechts) en achterklep op de voertuigkaart en op de voertuigpagina. Koppelen via de optie voertuig_entiteiten (volvo.km, volvo.deur_lv, volvo.deur_rv, volvo.deur_la, volvo.deur_ra, volvo.achterklep).
- Deurstatus: aan = open. Controleer dit na het koppelen op een open deur.


## 0.2.42
- BMW iX M70: nieuw add-on-optie `bmw_km` (kilometerstand). De kilometerstand verschijnt op de voertuigkaart achter de laadstatus.


## 0.2.41
- Navigatie: zijbalk naar detailpagina's Verlichting, Klimaat, Energie, Voertuigen en laden, Muziek, Tuin, Camera's, Gezinsagenda en Instellingen.
- Verlichting: ruimte-kaarten per verdieping, sfeermodi, filters, detailweergave, schone namen, gouden accent voor actief.
- Klimaat: Daikin beneden en boven, modi, ventilator, luchtstroom, streamer, grafieken 24 uur en 7 dagen.
- Energie: stroomschema, verbruik, teruglevering, gas en water; geen netto-verbruik als huisverbruik. Zonne- en batterijwaarden wachten op de SolarEdge-sleutel.
- Voertuigen: BMW en Volvo, gelijke kaarten, laadsessies; bediening alleen via opties en bevestiging.
- Muziek: nu speelt met albumhoes via de server (token blijft aan de serverkant), ruimtes met volume, groeperen, Spotify-basis.
- Tuin: grasrobot starten, pauzeren, naar lader; maaigeschiedenis 7 dagen; weer voor de tuin met vorstmelding.
- Camera's: raster met status per camera, schermvullend live bij tikken, detectiechips, tijdlijn 24 uur, automatische melding bij aanbellen.
- Gezinsagenda: maand, week en dag; iCloud-agenda's uit de optie; verjaardagen, feestdagen en afvalmarkeringen; nieuwe afspraak aanmaken na bevestiging. Wijzigen en verwijderen zijn niet beschikbaar.
- Instellingen: tegels aan of uit, volgorde van het menu, schermprofiel Dag/Avond/Nacht; lokaal per scherm.
- Slimme meldingen: pakket en persoon bij de deurbel, afval morgen, vorst morgen, storing tuinrobot; stille uren 23:00 tot 08:00 behalve storingen.
- Beveiliging: geen tokens in de browser; schrijfacties alleen via de allowlist en validatie.

## 0.2.31
- Gezinsagenda: ongeveer 70 px hoger; "Hele dag" altijd op één regel; lange titels over twee regels; dagtitel verborgen als de afspraken eronder niet in beeld zijn.
- Afvalkalender: ongeveer 20% compacter; eerste drie ophalingen.
- Energie: geen afzonderlijke kaders; één samenhangende balk met scheidingslijnen.
- Aftelkalenders: iconen en titels iets groter; uniforme uitlijning.
- Weer: meer marge onderaan en rechts.

## 0.2.30
- Gezinsagenda: scrollbar alleen zichtbaar tijdens het scrollen; vaste knop "Volledige agenda" onderaan.
- Aftellingen: taarticoon voor verjaardagen, vliegtuigicoon voor reizen; titels iets groter; aantal dagen prominent.
- Klimaat: min- en plusknop naast elkaar, modusknop erboven; grote aanraakvlakken.
- Voertuigen: modelnamen en laadstatus iets groter.
- Energie: één samenhangende balk zonder afzonderlijke kaders; alleen betrouwbare meterwaarden (netafname, teruglevering); geen automatische gelijkstelling van netafname en woningverbruik.
- Afvalkalender: chronologisch, eerstvolgende ophaling bovenaan; afvaltypes op dezelfde dag gegroepeerd; geen herhaalde datums; accent voor vandaag en morgen.
- Videodeurbel: laadtekst verschijnt niet meer over het camerabeeld.

## 0.2.29
- Afvalkalender: de ophaaldag wordt uit de beschrijving van het evenement gelezen, niet uit de herinnering van de dag ervoor. Restafval, karton en PMD op de juiste dag; GFT op de juiste dag.


## 0.2.28
- Herstel afvalkalender: de datumberekening gebruikt geen tijdzone-naam meer (gaf een RangeError in de add-on).


## 0.2.27
- Afvalkalender: oorzaak van een mislukt ophalen wordt in het logboek gezet (zonder de link); bij een fout nieuwe poging na 10 minuten.


## 0.2.26
- Gezinsagenda: tijdkolom smaller, zodat afspraaktitels meer ruimte krijgen.


## 0.2.25
- Herstel: het bestand waste.js ontbrak in de image (Dockerfile), waardoor de add-on bij het starten faalde. Nu meegekopieerd.


## 0.2.24
- Afvalkalender (ICS-link via de add-on-optie afval_ics_url): restafval, karton, PMD en GFT; vandaag, morgen en overmorgen geaccentueerd.
- Aftellingen (verjaardagen en gebeurtenissen via de add-on-optie aftellingen) in de koptekst; dagen tot de volgende verjaardag of gebeurtenis.
- Energiekaart naast de voertuigen: netto-vermogen, actuele vermogens, totalen, gas en water (meterstanden).
- Energietegel en voertuigtegel even groot; voertuigen en camera iets kleiner.
- Persoonlijke gegevens (aftellingen, afval-link) staan alleen in de add-on-opties, niet in Git.


## 0.2.23
- Definitieve indeling van het hoofdscherm (goedgekeurd voorstel v4): centrale kolom met weer, klimaat, videodeurbel, voertuigen en snelbalk; rechterkolom met gezinsagenda en grasrobot.
- Energietegel verwijderd uit het overzicht. De energiegegevens (DSMR via Sparky) blijven beschikbaar voor de latere energiepagina.
- Grasrobot: eigen tegel rechts onder de agenda, met batterij, status en knoppen (starten, naar lader).
- Snelbalk: vier tegels (Woonkamer, Bureau, Kerstlicht, Sonos) gelijk verdeeld; onderkant uitgelijnd met de grasrobot.
- Videodeurbel: geen zwarte balken meer (vervaagde achtergrond); beeld niet vervormd en niet afgesneden. "Beeld elke 10 s" verwijderd.
- Label "Live" alleen bij een echte livestream; bij een gekoppelde camera zonder stream geen label.
- Voertuigen: transparante afbeeldingen zonder kader, groter (220 x 140 px).
- Laadpaalstatus volgt de laadstatus van de Volvo ("laden (Volvo EX40)" tijdens het laden).
- Gezinsagenda: duidelijke scheiding tussen dagen; datum, tijd en afspraak zijn herkenbaar.
- Weer: grotere symbolen en temperaturen; melding "Met.no" van het hoofdscherm verwijderd.
- Klimaat: temperatuurcijfers in de cirkels ongeveer 10 % kleiner.
- Begroeting groter en lichter; titels van de tegels iets groter.
- Zijbalk: klok met ruimte rechts, binnen de zijbalk.
- Achtergrond: langzaam bewegende lichtvelden (alleen transform; uit bij "beweging verminderen").


## 0.2.22
- Energie-tegel toont onderaan ook de meterstanden van gas (m³) en water (m³).


## 0.2.21
- Energie-tegel: totalen verbruik en teruggeleverd nu over beide tarieven (tarief 1 + 2), alleen als beide meterstanden beschikbaar zijn.


## 0.2.20
- Energie-tegel: netto-verbruik (afname of teruglevering in kW) uit de DSMR-meter via de lokale Sparky-API.
- Totalen (verbruik en teruggeleverd, tarief 1) onderaan de tegel.
- Zonnepanelen en batterij blijven "Niet gekoppeld" tot die gegevens beschikbaar zijn.
- Herstel: de allowlist met de DSMR-meter-sensoren is nu ook meegepubliceerd (in 0.2.19 ontbrak die).


## 0.2.19
- Energie-tegel: netto-verbruik (afname of teruglevering in kW) uit de DSMR-meter via de lokale Sparky-API.
- Totalen (verbruik en teruggeleverd, tarief 1) onderaan de tegel.
- Zonnepanelen en batterij blijven "Niet gekoppeld" tot die gegevens beschikbaar zijn.


## 0.2.18
- Gezinsagenda: afspraken van de komende dagen uit de iCloud-agenda (via CalDAV in Home Assistant), per dag gegroepeerd, elke 5 minuten vernieuwd.
- Agenda's worden ingesteld in de add-on-opties (agenda_calendars), alleen-lezen.


## 0.2.17
- Menu "Camera's" is nu een pagina met vier camera's in een raster (Videodeurbel, Voorgevel, Achtergevel, Zijgevel).
- Elke camera ververst elke 10 seconden; tik op een camera voor het live beeld schermvullend.
- Menu "Overzicht" keert terug naar het hoofdscherm.


## 0.2.16
- Videodeurbel: live video via de WebRTC-stream van Home Assistant (de browser maakt de verbinding, de server geeft alleen het signaal door).
- Bij terugval (geen stream mogelijk) toont het scherm automatisch het snapshot-beeld.
- Tik op de deurbel-tegel: live beeld tot je op Sluiten tikt. Bij een aanbel: 60 seconden en dan vanzelf dicht.


## 0.2.15
- Bij een aanbel opent het deurbelbeeld direct schermvullend en blijft 60 seconden live (beeld ongeveer elke 1,5 seconde ververst).
- Schermvullend sluit na 60 seconden automatisch; tik op Sluiten om eerder te sluiten.
- Live-beeld wordt niet meer opnieuw aangevraagd voordat het vorige beeld geladen is.


## 0.2.14
- Deurbel-tegel licht 10 seconden op (amber) bij een nieuwe aanbel; label "Aanbel!".
- Tegel toont "Live" zodra de deurbel-camera is gekoppeld.


## 0.2.13
- Schermvullend camerabeeld herstelt zich automatisch; tijdelijke fout wordt niet meer blijvend getoond.
- Bij een tijdelijke camerafout toont de server het laatst bekende beeld.


## 0.2.12
- Videodeurbel: live camerabeeld in de tegel, elke 10 seconden ververst (via de server; de token blijft op de server).
- Tik op de deurbel-tegel: beeld schermvullend.
- Camera-entiteiten worden ingesteld in de add-on-opties (camera_deurbel, camera_voorgevel, camera_achtergevel, camera_zijgevel), niet in Git.


## 0.2.11
- Klimaat: temperatuur in de cirkels iets kleiner; actuele en gewenste temperatuur in betere balans.
- Voertuigen: "Long Range" verwijderd, nu "Volvo EX40"; voertuigafbeeldingen ongeveer 20% groter.
- Voertuigen: status "idle" vertaald naar "Niet aan het laden".
- Voertuigen: melding "2 voertuigen gekoppeld" verwijderd.
- Weer: weersymbolen en temperaturen iets groter, beter gebruik van de tegelruimte.


## 0.2.10
- Voertuigtegel: BMW iX M70 staat bovenaan, Volvo EX40 eronder.
- Batterijpercentage groot en gekleurd (groen/oranje/rood); rijbereik zichtbaar.
- Laadlimiet verwijderd uit de tegel; alleen batterij, bereik, status en laadvermogen (kW tijdens laden).
- Statussen vertaald naar Nederlands (bijv. "Niet aan het laden", "Klaar").
- Snelbalk: label Woonkamer past nu volledig.
- Persoonlijke entiteit-ID's (BMW) worden ingesteld in de add-on-opties in Home Assistant, niet in Git.


## 0.2.9
- BMW iX M70 gekoppeld in de voertuigtegel (batterij, bereik, laadstatus, kabel, laadstroom).
- Persoonlijke entiteit-ID's (BMW) worden ingesteld in de add-on-opties in Home Assistant, niet in Git.

## 0.2.8
- Voertuigfoto's vervangen door uitgeknipte foto's op gelijke hoogte (BMW iX M70 en Volvo).

## 0.2.7
- Verkleinen van voertuigfoto's werkt nu (inline stijl verwijderd).

## 0.2.6
- Voertuigfoto's even groot (Volvo en BMW).

## 0.2.5
- Eigen foto van de BMW iX M70 (uitgeknipt) in de voertuigtegel.

## 0.2.4
- Foto van de Volvo EX40 wordt nu getoond (PNG-bestanden toegestaan in de backend).

## 0.2.3
- Volvo EX40 gekoppeld in de voertuigtegel: batterij, bereik, laadstatus, laadvermogen, laadlimiet (alleen-lezen sensoren; geen slot).
- Eigen foto van de EX40 in de voertuigtegel.

## 0.2.2
- README bijgewerkt: installatie en bijwerken via de repository (oude lokale installatietekst verwijderd).
- Testrelease voor de nieuwe updateprocedure. Geen wijziging in de werking.

## 0.2.1
- Klok horizontaal in de zijbalk, navigatie op één regel.
- Grotere klimaatwaarden en bedieningsknoppen.
- Energietegel met grotere iconen; geen fictieve waarden.
- Snelbediening iets groter.
- Neerslag: kans, of bij ontbreken de hoeveelheid in mm.

## 0.2.0
- Nieuw hoofdscherm (fase 3): weer-forecast (alleen-lezen), klimaat met bediening, deurbel-tegel, voertuig- en energieplaceholders, agenda-placeholder.
- Lokaal ingesloten Lucide-iconen; geen CDN.

## 0.1.x
- Eerste versies: backend met allowlist, Ingress, realtime statussen, bediening van verlichting.
