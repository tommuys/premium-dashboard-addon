# Premium Dashboard (Home Assistant add-on, Ingress)

Status: **ONTWIKKELVERSIE. Nog niet geïnstalleerd op Home Assistant Green.**
Installatie op de Green gebeurt pas na goedkeuring van de installatieprocedure.

## Wat het doet
- Eigen webinterface (ontwerp 2, premium donker, 1920 × 1080).
- Backend (Node) verbindt via de Supervisor met de Home Assistant WebSocket API.
- Realtime statussen via WebSocket; geen periodiek polling.
- Bediening alleen voor een vaste lijst van domeinen (light, switch, climate, media_player, lawn_mower, scene, script).
- Ingress: de pagina is alleen bereikbaar na inloggen in Home Assistant.

## Veiligheid
- Het token komt van de Supervisor (`SUPERVISOR_TOKEN`). Het staat nooit in de frontend, de logs of Git.
- Geen extra poorten, geen hostnetwerk, geen privileges (zie `config.yaml`).
- Attributen met tokens of tokenrijke URL's (zoals camera-stromen) worden weggefilterd voordat ze naar de browser gaan.
- Geen tokens in dit repository: controleer met `git grep -i token` voor elke commit.

## Vóór de installatie (verplicht)
1. **Back-up maken** van Home Assistant: Instellingen > Systeem > Back-ups > Nieuwe back-up (volledig).
2. Controleer dat de back-up in de lijst staat, en bewaar hem buiten de Green.

## Installatie (na goedkeuring)
1. Map `addon-dashboard` als **lokale add-on** plaatsen: via de File editor onder `/addons/premium_dashboard/`.
2. Instellingen > Apps > App store > drie puntjes > **Repositories** / **Lokale apps**. De add-on verschijnt daar.
3. Installeren, daarna **Starten** en **Bij systeemstart starten** aanzetten.
4. Controle: de add-on toont "Dashboard luistert op poort 8099" in het logboek.
5. Open de add-on via de zijbalk (Ingress).

## Bijwerken
- Wijzig de versie in `config.yaml`, en vervang de bestanden.
- In HA: Apps > Premium Dashboard > **Herbouwen** (rebuild), daarna herstarten.

## Verwijderen
1. Apps > Premium Dashboard > **Stoppen**, daarna **Verwijderen**.
2. Er blijven geen onderdelen achter in bestaande dashboards, integraties of automatiseringen. Die zijn niet gewijzigd.

## Storing (de add-on zet HA niet stil)
- De add-on draait in een eigen container. Een fout daarin raakt Home Assistant zelf niet.
- Stopt de add-on: stop hem, en controleer het logboek van de add-on. Home Assistant blijft werken.
- Bij twijfel: Apps > Premium Dashboard > **Uitschakelen**.

## Touchscreen en kiosk
- Op het Android-scherm (iiyama TW2424AS-W1): Chrome of Fully Kiosk Browser op de adres van de add-on, via Ingress.
- Autologin: de Ingress-sessie blijft geldig zolang de browser niet wordt gewist. Zo voorkom je regelmatig inloggen.
- Automatisch herstel: de backend herverbindt zichzelf; de frontend laadt opnieuw na een verbroken verbinding.

## Tailscale (alleen ontwikkeling en onderhoud)
- Tailscale als add-on op de Green, met eigen account. Het dashboard werkt zonder Tailscale.
- Onze server krijgt alleen toegang via het tailnet; geen publieke poort.

## Nog open
- Multi-dashboard (meerdere touchscreens): wordt in een volgende versie toegevoegd, via een configuratiebestand per scherm.
- Grafische uitwerking van alle detailpagina's: volgt na de eerste werkende versie.
- Entiteitenlijst: komt uit `tools/inventaris.ps1`; die bepaalt welke tegels bestaan.

## Installatieroute: eigen add-onrepository (aanbevolen opties)
Home Assistant installeert add-ons uit een repository (een Git-map met `repository.yaml`).
Drie routes, met de afweging:

1. **Lokale add-on (aanbevolen voor nu).** De map `addon-dashboard` wordt in `/addons/` van Home Assistant geplaatst (via de File editor of Samba). Geen Git, geen toegang van buitenaf nodig, geen token op de Green. Nadeel: bijwerken gebeurt handmatig.
2. **Git-repository (later).** Een repository met `repository.yaml` en de add-on-map. Bij een privé-repository moet Home Assistant een leestoken hebben; dat staat dan op de Green. Een publieke repository heeft geen token nodig, maar is zichtbaar voor iedereen (de code bevat geen geheimen).
3. **Eigen server als repository.** Alleen als de Green die server kan bereiken, en dat vergroot de blootstelling. Niet aanbevolen.

Voor de eerste versie kiezen we route 1. Daarna overwegen we route 2, zodat bijwerken via de add-onstore kan.

## ARM64 (Home Assistant Green)
- `build.yaml` kiest per architectuur het basisimage. Voor de Green (aarch64) is dat `ghcr.io/home-assistant/aarch64-base:3.20`.
- Alle afhankelijkheden zijn pure JavaScript (`ws`), dus er is geen compilatie per architectuur nodig.
- Het image is in deze omgeving NIET gebouwd (geen Docker beschikbaar). Bouwen gebeurt op de Green zelf door Home Assistant.
- Controleer na de eerste build het logboek van de add-on op "luistert op poort 8099".

## Tests die wél zijn uitgevoerd (in deze omgeving)
- `node tests/e2e.js`: backend tegen een nep-Home Assistant. Controleert: authenticatie, statussen, realtime wijzigingen, bediening, geweigerde domeinen, geen token of tokenrijke URL in het browserverkeer, en padbeveiliging. Resultaat: alle tests geslaagd.
- `tests/frontend-harness.html`: frontend met voorbeeldstatussen, op 1920 × 1080. Zie `mockups/screenshots/addon-frontend-1920x1080.png`.
- Niet getest: de echte Supervisor-route, Ingress, en het touchscreen. Dat kan pas na installatie op de Green.

## Rollback (terugdraaien)
Kies het niveau dat past:
1. **Add-on stoppen:** Apps > Premium Dashboard > Stoppen. Home Assistant blijft volledig werken.
2. **Add-on verwijderen:** Apps > Premium Dashboard > Verwijderen. Daarmee verdwijnt alleen de add-on.
3. **Terug naar een eerdere versie:** zet de vorige map terug (Git: `git checkout <commit> -- addon-dashboard`), en herbouw de add-on.
4. **Home Assistant terugzetten vanaf back-up:** Instellingen > Systeem > Back-ups > Herstellen. Gebruik dit alleen als 1 t/m 3 niet helpen. Let op: een herstel zet ook de instellingen van vóór de back-up terug.

## Verwijderen zonder rest
De add-on schrijft niets in je bestaande dashboards, integraties of automatiseringen. Na verwijderen blijft Home Assistant zoals het was. Het enige wat achterblijft, is de map `addon-dashboard` als je die zelf in `/addons/` hebt gezet; die verwijder je handmatig.
