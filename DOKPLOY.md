# SAF-fleet mit Dokploy deployen

## Vorher wichtig

SAF-fleet hat auf den normalen Seiten keine Benutzeranmeldung. Jeder, der die
Anwendung erreicht, kann Personendaten sehen und Fahrzeugzuweisungen ändern. Noch
kritischer: Das öffentliche Personenformular erzeugt Benutzer in derselben
Payload-Collection, die auch für Admin-Logins verwendet wird. Die Anwendung darf
deshalb nicht ungeschützt im öffentlichen Internet stehen.

Für dieses einzelne Container-Image ist in Dokploy eine **Application** die
empfohlene Variante. Dort kann unter `Advanced -> Security` zusätzlich Basic Auth
aktiviert werden. Für einen rein internen Zugriff sind alternativ VPN/Tailscale
oder ein vorgeschalteter Identity-Proxy geeignet.

Basic Auth ist hier nur eine gemeinsame Eingangstür. Alle Personen, die diese
Zugangsdaten erhalten, müssen vollständig vertrauenswürdig sein: Innerhalb der App
gibt es keine Rollenabgrenzung, und ein normaler Nutzer kann sich über das
Personenformular weiterhin einen Payload-Adminzugang anlegen. Wenn normale Nutzer
keinen Adminzugriff bekommen dürfen, muss vor dem Deployment echte
App-Autorisierung ergänzt werden.

Läuft Dokploy selbst auf der Ziel-VPS, bleibt als Ziel der lokale Dokploy Server
ausgewählt. Läuft das Panel auf einer anderen Maschine, muss die Ziel-VPS zuerst
als `Remote Server -> Deployment Server` angebunden werden; der DNS-Record zeigt
dann auf diese Ziel-VPS.

## Variante A: Dokploy Application (empfohlen)

1. Dieses Repository in ein eigenes GitHub-Repository bzw. einen Fork pushen.
2. In Dokploy ein Projekt und die Umgebung `production` erstellen.
3. `Create Service -> Application` wählen und das GitHub-Repository verbinden.
4. Branch `main`, Build-Pfad `/`, Build-Typ `Dockerfile` und Dockerfile-Pfad
   `Dockerfile` setzen.
5. Unter `Environment` setzen:

   ```dotenv
   PAYLOAD_SECRET=<mindestens-32-zufällige-Bytes>
   DATABASE_URI=file:/app/data/saf-fleet.db
   ```

   Einen Secret-Wert kann man beispielsweise mit `openssl rand -hex 32`
   erzeugen. Den echten Wert niemals committen.

6. Unter `Advanced -> Mounts` zwei **Volume Mounts** anlegen:

   | Volume | Mount path | Inhalt |
   | --- | --- | --- |
   | `saf-fleet-data` | `/app/data` | SQLite-Datenbank |
   | `saf-fleet-media` | `/app/media` | Hochgeladene Bilder/Logos |

7. Unter `Advanced -> Security` Basic Auth mit einem starken, separaten Passwort
   aktivieren. Diese Schutzschicht gilt für die gesamte Anwendung, nicht nur für
   `/admin`.
8. Einen DNS-`A`-Record, zum Beispiel `fleet.example.ch`, auf die öffentliche IP
   der VPS zeigen lassen.
9. Unter `Domains` die Domain mit Path `/`, Container Port `3010`, HTTPS `On` und
   Zertifikat `Let's Encrypt` anlegen. Keinen veröffentlichten Host-Port anlegen.
10. Deployen und danach `/`, `/admin` sowie einen Upload testen.

Der Build verwendet Next.js und kann auf sehr kleinen VPS an die Speichergrenze
kommen. Bei einem Out-of-memory-Fehler mehr RAM/Swap bereitstellen oder für die
Application einen separaten Dokploy Build Server verwenden.

SQLite erfordert genau **eine Replik**. Keine parallelen Instanzen und kein
`start-first`-Rolling-Update verwenden, weil sonst zwei Prozesse gleichzeitig auf
dieselbe Datenbankdatei schreiben können.

## Variante B: Dokploy Docker Compose

1. `Create Service -> Compose -> Docker Compose` wählen.
2. GitHub-Repository und Branch `main` verbinden.
3. Compose Path auf `./docker-compose.yml` setzen und `Isolated Deployments`
   aktivieren.
4. Im Environment-Editor ausschließlich das Secret eintragen:

   ```dotenv
   PAYLOAD_SECRET=<mindestens-32-zufällige-Bytes>
   ```

5. Unter `Domains` den Service `saf-fleet`, Path `/` und Container Port `3010`
   auswählen; HTTPS mit Let's Encrypt aktivieren und anschließend redeployen.

Die Compose-Datei veröffentlicht absichtlich keinen Port auf der VPS. Traefik
routet intern auf Port `3010`. Die beiden Named Volumes bleiben über Deployments
hinweg bestehen und können mit Dokploy Volume Backups gesichert werden.

Compose bietet nicht dieselbe einfache Basic-Auth-Einstellung wie eine einzelne
Application. Diese Variante daher nur hinter VPN, Cloudflare Access, einem
Forward-Auth-Proxy oder einer bewusst konfigurierten Traefik-Middleware verwenden.

## Erster Start und Betrieb

- Die versionierte Payload-Migration läuft beim Production-Start automatisch und
  legt die Tabellen auch auf einer komplett leeren SQLite-DB an.
- Keine Demo-Daten in Production seeden. Die Demo-Zugangsdaten sind öffentlich im
  Upstream-README dokumentiert.
- Beim ersten Aufruf von `/admin` den ersten echten Admin anlegen.
- Regelmäßig **beide** Volumes sichern. Eine reine Kopie der DB sichert keine
  hochgeladenen Bilder. Für einen konsistenten Stand den Container auch bei einem
  Dokploy Volume Backup vorher abschalten bzw. `Turn off Container` aktivieren;
  das ist wegen SQLite-WAL besonders wichtig.
- Vor einem Restore oder einer manuellen SQLite-Kopie den Container ebenfalls
  stoppen, damit DB-, WAL- und SHM-Dateien konsistent sind.
- Bei Fehlern zuerst `Deployments` und `Logs` prüfen. Ein nicht gesunder Container
  wird von Dokploy/Traefik nicht zuverlässig geroutet.

## Bereits vorhandene SQLite-Daten

Die mitgelieferte Initialmigration ist für ein **neues, leeres Volume** vorgesehen.
Eine ältere, bereits im Development-Modus erzeugte `saf-fleet.db` enthält zwar die
Tabellen, aber keinen Eintrag für diese Migration. Sie darf deshalb nicht einfach
in `/app/data` kopiert und mit diesem Image gestartet werden; sonst versucht die
Initialmigration, vorhandene Tabellen erneut anzulegen.

Für eine Datenübernahme zuerst die alte Instanz stoppen und DB plus Upload-Ordner
sichern. Anschließend muss die vorhandene Schema-Version geprüft und die
Initialmigration einmalig als Baseline markiert oder eine passende
Upgrade-Migration erstellt werden. Diesen Schritt bewusst pro vorhandener DB
durchführen; ein pauschales automatisches Baseline würde echte Schemaabweichungen
verdecken.

## Referenzen

- [Dokploy: Applications](https://docs.dokploy.com/docs/core/applications)
- [Dokploy: Domains](https://docs.dokploy.com/docs/core/domains)
- [Dokploy: Docker Compose](https://docs.dokploy.com/docs/core/docker-compose)
- [Dokploy: Volume Backups](https://docs.dokploy.com/docs/core/volume-backups)
- [Payload: Production Deployment](https://payloadcms.com/docs/production/deployment)
- [Payload: Migrations](https://payloadcms.com/docs/database/migrations)
