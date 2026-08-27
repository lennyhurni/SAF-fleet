# SAF-fleet mit Dokploy deployen

## Vorher wichtig

Diese Variante ist für **einen einzigen verantwortlichen Betreiber** ausgelegt.
Alle normalen Seiten, Datenzugriffe und Änderungen verlangen dessen
Payload-Admin-Sitzung. Erfasste Personen sind reine Zuweisungsziele, erhalten kein
bekanntes Passwort und können sich weder an der App noch im Admin-Bereich anmelden.
Das erste Konto einer leeren Datenbank wird zum unveränderlichen Admin; weitere
Konten werden immer als Personen angelegt.

Für dieses einzelne Container-Image ist in Dokploy eine **Application** die
empfohlene Variante. Dort kann unter `Advanced -> Security` zusätzlich Basic Auth
aktiviert werden. Für einen rein internen Zugriff sind alternativ VPN/Tailscale
oder ein vorgeschalteter Identity-Proxy geeignet.

Basic Auth bleibt als zweite, unabhängige Eingangstür empfohlen. Das
Basic-Auth-Passwort und das Payload-Admin-Passwort müssen unterschiedlich und
jeweils stark sein. Zugangsdaten und `PAYLOAD_SECRET` nie im Repository speichern.

Läuft Dokploy selbst auf der Ziel-VPS, bleibt als Ziel der lokale Dokploy Server
ausgewählt. Läuft das Panel auf einer anderen Maschine, muss die Ziel-VPS zuerst
als `Remote Server -> Deployment Server` angebunden werden; der DNS-Record zeigt
dann auf diese Ziel-VPS.

## Sicherheitsupdate einer bestehenden Instanz

1. Vor dem Redeploy **beide Volumes sichern** und beim Backup den Container
   abschalten. Bei SQLite gehören DB, WAL und SHM zu einem konsistenten Stand.
2. Bei einer nichtleeren Datenbank `OPERATOR_EMAIL` auf die **exakte bisherige
   Payload-Admin-E-Mail** setzen. Die Migration bricht sicher ab, wenn sie fehlt
   oder nicht genau ein Konto trifft. Nur dieses Konto wird Admin; alle anderen
   werden Personen ohne Login. Bei einer wirklich leeren DB darf der Wert leer
   bleiben.
3. Die Migration invalidiert alle alten Sitzungen. Nach dem Redeploy unter
   `/admin` neu anmelden.
4. Das Payload-Admin-Passwort einmal ändern, besonders falls irgendwann
   Beispieldaten verwendet wurden. Das Basic-Auth-Passwort ebenfalls getrennt
   halten.
5. Prüfen: Ohne Payload-Sitzung muss `/` zu `/admin/login` umleiten;
   `POST /api/reset` darf in Production nicht existieren.

Die Sicherheitsmigration entfernt absichtlich die Login-Hashes der Personenkonten
und ist damit fachlich nicht vollständig rückwärtsreversibel. Für einen Rollback
nicht `migrate:down` verwenden, sondern das vor dem Deploy erstellte Volume-Backup
wiederherstellen.

## Variante A: Dokploy Application (empfohlen)

1. Dieses Repository in ein eigenes GitHub-Repository bzw. einen Fork pushen.
2. In Dokploy ein Projekt und die Umgebung `production` erstellen.
3. `Create Service -> Application` wählen und das GitHub-Repository verbinden.
4. Den gewünschten Deployment-Branch (hier `dokploy-deploy`), Build-Pfad `/`,
   Build-Typ `Dockerfile` und Dockerfile-Pfad `Dockerfile` setzen.
5. Unter `Environment` setzen:

   ```dotenv
   PAYLOAD_SECRET=<mindestens-32-zufällige-Bytes>
   DATABASE_URI=file:/app/data/saf-fleet.db
   OPERATOR_EMAIL=<exakte-bisherige-admin-email>
   SERVER_URL=https://vt.apexai.ch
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
2. GitHub-Repository und den gewünschten Deployment-Branch verbinden.
3. Compose Path auf `./docker-compose.yml` setzen und `Isolated Deployments`
   aktivieren.
4. Im Environment-Editor Secret und öffentliche URL eintragen:

   ```dotenv
   PAYLOAD_SECRET=<mindestens-32-zufällige-Bytes>
   OPERATOR_EMAIL=<exakte-bisherige-admin-email>
   SERVER_URL=https://vt.apexai.ch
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
- Demo-Seeding und das Reset-/Reseed-Werkzeug sind in Production im Code
  deaktiviert.
- Beim ersten Aufruf von `/admin` den ersten echten Admin anlegen.
- Nach der Anmeldung ist die normale Anwendung unter `/` erreichbar. Personen,
  die dort erfasst werden, sind keine Login-Konten.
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
