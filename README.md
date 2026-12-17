# MindfulMe

Eine deutschsprachige, responsive Web-App zum Festhalten von Alltags- und Gesundheitsgewohnheiten.

## Starten

`index.html` in einem aktuellen Browser öffnen. Der lokale Tracker benötigt weder Installation noch Build-Schritt oder externe Dienste. Das optionale Forum benötigt eine Internetverbindung und die Einrichtung des Supabase-Projekts.

## Funktionen

- Startseite mit persönlichem Namen oder getrenntem Gastbereich „Lara“; Tagesüberblick, Gesundheitsziele und tägliche Motivationssprüche
- Wasserzufuhr mit anpassbarem Tagesziel und Schlafdauer samt Schlafqualität
- BMI-Rechner mit Hinweis zur Einordnung als grober Orientierungswert für Erwachsene
- Stimmung, Stresslevel und Beschwerden/Symptome
- Koffein, Alkohol, Zigaretten und Bildschirmzeit
- Medikamenten- und Arztterminnotizen
- Persönliche Gesundheitsziele mit Erledigt-Status
- Mahlzeiten, Rezeptideen sowie Bewegung und Sport
- 50 Rezepte mit Illustrationen, Zutatenmengen und Schritt-für-Schritt-Anleitungen; Vorschläge nach vegan, vegetarisch, Allergien, Abneigungen und Vorlieben filtern, bewerten und mit einer Merkliste für Lieblingsrezepte und Ausprobierideen sammeln
- Gesunde Snack-Ideen mit Illustrationen, Zutaten und Anleitung, auswählbar nach Süßem, Salzigem, Schokolade, Knusprigem oder Schnellem
- Frühstück, Mittagessen, Abendessen und Snacks werden über eigene Auswahlkarten geöffnet
- Bewegungssensor-Schrittzähler mit persönlichem Tagesziel
- Wochenrückblick und Gesamtstatistik mit Einträgen, Wasser, Schlaf und Bewegung
- Eigene Trainings- und Essenspläne als PDF-, TXT- oder CSV-Datei lokal speichern sowie Wochenvorschläge aus bisherigen Mahlzeiten, Aktivitäten und Ernährungsvorlieben erstellen
- XP, Level, Abzeichen und freiwillige Tagesquests; ein wählbarer Begleiter wird durch Einträge gepflegt
- PIN-abgefragter Autorenbereich für den Schulprojekt-Hinweis
- Öffentlich lesbares Forum; mit Konto Beiträge und Kommentare schreiben und Tracker-Einträge, Rezepte und Pläne bewusst teilen
- Freundschaftsanfragen per Code, Blockieren und private Nachrichten mit optional geteilten Einträgen und Plänen
- Öffentliches Mitgliederprofil mit Bild, Bio und Freundesliste, Gruppenchats sowie Foto- und Videonachrichten
- Einzelne Einträge löschen und alle Daten als JSON exportieren
- Dunkles Design mit einheitlichen Symbolen

## Datenspeicherung und Datenschutz

Das persönliche Profil und seine Einträge werden lokal im `localStorage` des verwendeten Browsers gespeichert und nicht automatisch an einen Server übertragen. Vorhandene Tracker-Einträge bleiben beim ersten Öffnen des persönlichen Profils erhalten. Es gibt ein persönliches Profil pro Browserprofil: Eine Änderung des Namens erstellt kein neues Profil und bietet keinen Passwortschutz. Wer Zugriff auf dasselbe Browserprofil hat, kann die Einträge ebenfalls sehen.

Die PIN-Abfrage im Autorenbereich ist nur eine einfache Anzeigesperre. Weil die App statisch und öffentlich im Browser ausgeführt wird, ist die PIN im Quellcode auffindbar und schützt nicht vor tatsächlichem Zugriff.

Der Gastbereich „Lara“ nutzt getrennten `sessionStorage` und verändert die persönlichen Daten nicht. Seine Daten werden beim Profilwechsel gelöscht und normalerweise beim Schließen der Registerkarte entfernt; Browser können bei einer Sitzungswiederherstellung geschlossene Registerkarten samt Sitzungsdaten wiederherstellen. Mit „Profil wechseln“ lässt sich der Gastbereich ausdrücklich beenden. „Daten exportieren“ sichert das aktuell geöffnete Profil als JSON; „Alle Daten löschen“ entfernt nur dessen Tracker-Daten.

Für jeden vorhandenen Eintrag gibt es 10 XP, für jede pro Tag erfüllte Wasser-, Stimmungs- oder Bewegungsquest weitere 20 XP. Je 100 XP steigt das Level. Fortschritt und Abzeichen werden aus den vorhandenen Einträgen errechnet; gelöschte Einträge zählen nicht mehr. Der Pflegezustand des Begleiters beträgt am letzten Eintragstag 100 % und sinkt an jedem folgenden Tag ohne Eintrag um 20 Prozentpunkte; der Begleiter bleibt immer erhalten.

Pläne werden im jeweiligen persönlichen oder Gastprofil gespeichert und mit exportiert. Datei-Uploads sind auf PDF, TXT und CSV bis 1 MB beschränkt. Automatisch erstellte Wochenvorschläge verwenden gespeicherte Mahlzeiten, Bewegungsaktivitäten und Ernährungsfilter. Sie sind unverbindliche Ideen und kein medizinischer oder ernährungstherapeutischer Rat.

Das Forum-Konto ist vom lokalen Tracker-Profil getrennt. **Alle Forum-Beiträge, Kommentare und ihre Anhänge einschließlich früher geteilter Einträge und Dateien sind öffentlich abrufbar**, auch ohne Konto. Gesundheitsdaten können besonders sensibel sein: Vor dem Teilen zeigt die App den Inhalt und verlangt eine ausdrückliche Bestätigung. Mitglieder können ihre eigenen Beiträge und Kommentare löschen; die Administration kann alle löschen. Heruntergeladene oder kopierte Inhalte lassen sich dadurch nicht zurückholen. Lara kann öffentliche Kanäle lesen, aber im Gastbereich nicht schreiben und keine privaten Chats öffnen.

Die Forum-Anmeldung bleibt in diesem Browserprofil auf diesem Gerät gespeichert, bis du dich abmeldest. Gespeichert werden Sitzungs- und Erneuerungstoken, nicht das Passwort. Jeder Forum-Nickname muss eindeutig sein (ohne Beachtung von Groß-/Kleinschreibung) und wird über die Konto-ID mit dem E-Mail-Konto verknüpft; E-Mail-Adressen werden nicht öffentlich angezeigt. Andere Personen mit Zugriff auf das Browserprofil können das Forum-Konto nutzen; auf gemeinsam genutzten Geräten daher abmelden. Browserdaten löschen, eine serverseitig widerrufene oder abgelaufene Sitzung sowie Browser-Speicherbeschränkungen können eine erneute Anmeldung erforderlich machen. Bei Netzwerkproblemen bleibt die gespeicherte Anmeldung erhalten und kann nach erneutem Laden wiederhergestellt werden. Die lokale Speicherung schützt Token nicht vor Schadsoftware oder fremdem Zugriff auf das Browserprofil.

Für die beiden ausdrücklich vorgesehenen Konten kann nach separater Anmeldung beider Konten auf demselben Browserprofil zwischen ihnen gewechselt werden. Der Wechsel überträgt keine Tracker-Daten und umgeht keine Anmeldung; beide Sitzungen bleiben bis zur Abmeldung lokal gespeichert. Beim Abmelden werden beide gespeicherten Sitzungen entfernt und serverseitig abgemeldet, soweit der Server erreichbar ist. Push-Mitteilungen bleiben bis zur Abmeldung mit dem Konto verbunden, das sie auf dem Gerät aktiviert hat.

Private Chats sind für die beiden aktuell befreundeten Personen oder die beiden Beteiligten eines Admin-Chats freigegeben und bei Supabase gespeichert; sie sind nicht Ende-zu-Ende verschlüsselt. Nach Entfernen oder Blockieren ist ein Freundschaftschat für beide nicht mehr zugänglich; bei einer später erneut angenommenen Freundschaft wird der alte Verlauf wieder sichtbar. Bei einem Admin-Chat bleibt der Zugriff nach Entfernen der Freundschaft bestehen und wird erst durch Blockieren gesperrt. Blockierungen müssen zuerst aufgehoben werden. Kopierte oder heruntergeladene Inhalte bleiben außerhalb der App erhalten. Zum Freischalten muss zusätzlich `private-chat-setup.sql` einmalig im SQL Editor ausgeführt werden.

Mitglieder können auch ohne Freundschaft ein in `forum_admins` hinterlegtes Admin-Profil anschreiben. Der Admin-Chat begründet keine Freundschaft und berechtigt nicht zu Gruppeneinladungen; Blockierungen sperren auch diesen Chat. Dazu muss nach den bestehenden Chat- und Medien-Skripten `admin-chat-setup.sql` ausgeführt werden, bevor die zugehörige App-Version veröffentlicht wird.

Das ausdrücklich geschützte Admin-Konto kann nach Ausführung von `admin-protection-setup.sql` nicht mehr blockiert werden; vorhandene Blockierungen gegen dieses Konto werden dabei aufgehoben. Von diesem Admin selbst gesetzte Blockierungen bleiben bestehen. Die SQL-Migration muss vor Veröffentlichung der passenden App-Version ausgeführt werden.

Die Inbox zeigt angemeldeten Mitgliedern neue private Nachrichten, Gruppennachrichten und Freundschaftsanfragen. Bei geöffneter und sichtbarer App wird sie alle fünf Sekunden aktualisiert. Push-Mitteilungen können pro Gerät ausdrücklich aktiviert und deaktiviert werden; sie zeigen nur „Neue Nachricht oder Anfrage“ ohne Absender oder Inhalt. Für die Zustellung speichert Supabase die gerätespezifische Push-Adresse und die zugehörigen Schlüssel; der Push-Dienst des Browsers verarbeitet die Zustellung. Beim Abmelden versucht die App, Push für dieses Gerät zu deaktivieren. Bei Netzwerk- oder Browserfehlern zeigt sie eine Warnung. Auf iPhones und iPads mit iOS/iPadOS ab 16.4 muss die App zuerst zum Home-Bildschirm hinzugefügt und von dort gestartet werden. Betriebssystem, Browser, Energiesparmodus und Netzwerk können die Zustellung verzögern oder verhindern; Push ersetzt nicht den Blick in die Inbox.

Für die Push-Funktion muss nach `admin-chat-setup.sql` und `inbox-setup.sql` zusätzlich `push-setup.sql` im SQL Editor ausgeführt werden. Anschließend:

1. `push-key-generator.html` lokal im Browser öffnen und ein Schlüsselpaar erzeugen. Den privaten Schlüssel niemals im Chat oder öffentlich teilen und die Schlüssel nicht bei jeder Einrichtung neu erzeugen. Bei einem Schlüsselwechsel müssen bestehende Geräte Push deaktivieren und erneut aktivieren.
2. Im Supabase-Dashboard unter **Edge Functions → Secrets** `VAPID_PUBLIC_KEY` und `VAPID_PRIVATE_KEY` mit dem jeweiligen Wert aus der lokalen Schlüsselseite hinterlegen. Beide Werte müssen zum selben Paar gehören.
3. Im SQL Editor den **öffentlichen** Schlüssel eintragen: `update public.forum_push_settings set vapid_public_key = 'ÖFFENTLICHER_SCHLÜSSEL' where id;`. Der private Schlüssel gehört nie in SQL, Git oder die App.
4. Die Edge Function `forum-push` mit dem Inhalt von `supabase/functions/forum-push/index.ts` bereitstellen. JWT-Prüfung auf Gateway-Ebene für diese Function ausschalten; die Function selbst lässt mit `withSupabase({ auth: "secret" })` nur den standardmäßigen geheimen Supabase-API-Schlüssel zu. Niemals die Authentifizierungsprüfung entfernen.
5. Unter **Database → Webhooks** einen Webhook für `public.forum_notifications` bei **INSERT** erstellen, Ziel `forum-push` auswählen und über **Add secret key** den standardmäßigen geheimen Schlüssel als `apikey`-Header hinzufügen. Den Schlüssel dabei nicht im Chat teilen. Database Webhooks verwenden `pg_net`; die Projektadministration muss sicherstellen, dass nicht vertrauenswürdige Datenbankrollen die Webhook-Warteschlange nicht lesen können.
6. App-Version erst nach Einrichtung und Freigabe veröffentlichen, Push auf mindestens einem Android-Gerät und einem installierten iPhone-Web-App-Profil aktivieren und mit echten Testkonten prüfen. Die Edge Function protokolliert Zustellfehler; abgelaufene Abos werden entfernt. Webhooks und Push-Dienste liefern nicht garantiert und wiederholen fehlgeschlagene Zustellungen hier nicht automatisch.

Das Profilbild, die Bio und die Freundesliste sind für alle angemeldeten Forum-Mitglieder sichtbar. Nur die Gruppenleitung kann eigene bestätigte Freunde einladen; sie sehen die Gruppe erst nach Annahme der Einladung. Vor dem Verlassen muss die Leitung an ein anderes bestätigtes Mitglied übergeben werden. Blockierte Personen sehen sich in gemeinsamen Gruppen weiterhin. Gruppenchats und Medien sind nicht Ende-zu-Ende verschlüsselt.

Bilder (JPEG, PNG, WebP oder GIF) sind bis 5 MiB, Videos (MP4, WebM oder QuickTime) bis 25 MiB groß. Profilbilder müssen Bilder sein. Die Übertragung erfolgt in Abschnitten; die Dateien liegen in einem privaten Supabase-Storage-Bucket und belegen dessen Speicher- und Datentransferkontingent. Überschreitungen können Kosten oder Nutzungseinschränkungen verursachen. Die Projektadministration sollte den Verbrauch überwachen.

Beim Löschen eines Beitrags oder Ersetzen eines Profilbildes wird der Zugriff auf die zugehörige Datei entzogen und ihre Entfernung aus dem Dateispeicher vorgemerkt. Die App versucht die Entfernung für eigene Dateien sofort und erneut bei der nächsten Anmeldung. Von anderen gelöschte Dateien werden entfernt, wenn sich die Person, die sie hochgeladen hat, wieder anmeldet. Abgebrochene Uploads werden nach Möglichkeit sofort und sonst nach 24 Stunden bei der nächsten Anmeldung oder dem nächsten Upload der Person bereinigt; bis zu drei unvollständige Uploads pro Konto sind gleichzeitig möglich. Wird ein Konto gelöscht oder kehrt eine Person nicht zurück, muss die Projektadministration gegebenenfalls verbliebene Dateien über das Supabase-Dashboard oder die Storage-API entfernen; Dateien dürfen nicht per SQL aus `storage.objects` gelöscht werden. Heruntergeladene oder kopierte Dateien lassen sich nicht zurückholen.

Zur Erweiterung eines bereits eingerichteten Forums müssen `group-chat-setup.sql` und danach `media-setup.sql` jeweils einmalig im SQL Editor desselben Supabase-Projekts ausgeführt werden. Erst danach die passende App-Version veröffentlichen; ältere Versionen bleiben bis zur Freischaltung nutzbar. Zusätzliche Storage-Richtlinien dürfen keinen pauschalen Zugriff auf den Bucket `mindfulme-media` gewähren, da sich PostgreSQL-Richtlinien gegenseitig ergänzen können. Neue Tabellen, Funktionen und Zugriffsrechte einschließlich Medien, Einladungen und Blockierungen vor der Freigabe mit mehreren echten Testkonten prüfen. `tests/social-media.sql` enthält zusätzliche Prüfungen für eine isolierte PostgreSQL-Testdatenbank mit simuliertem Supabase-Auth- und Storage-Schema; sie ersetzt keinen Test des echten Storage-Dienstes.

Für den öffentlichen Lesemodus muss nach diesen Skripten einmalig `public-forum-setup.sql` im SQL Editor ausgeführt werden. Die Einrichtung macht sämtliche bisherigen Forum-Beiträge, Kommentare und zugehörigen Medien und Anhänge öffentlich. Private Nachrichten, Gruppenmedien und Profilbilder werden dadurch nicht öffentlich.

Für den Betrieb muss `forum-setup.sql` einmalig im SQL Editor des Supabase-Projekts ausgeführt und ein Admin-Konto durch einen Projektadministrator direkt in `forum_admins` eingetragen werden. Bei einem bereits eingerichteten Forum muss stattdessen `nickname-uniqueness-setup.sql` einmalig ausgeführt werden, bevor die passende App-Version veröffentlicht wird. Es richtet eine serverseitige, nicht nach Groß-/Kleinschreibung unterscheidende Eindeutigkeitssperre ein und legt Nicknames neuer Konten direkt bei der Auth-Registrierung an. Falls bestehende Konten doppelte Nicknames haben, benennt die SQL-Migration diese absichtlich nicht automatisch um: Die Duplikate müssen zuerst im Forum aufgelöst werden; danach das Skript erneut ausführen. In Supabase **Authentication → URL Configuration** müssen Site URL und Redirect URL auf die GitHub-Pages-App zeigen (`https://ashlee-star-creator.github.io/Laras-Alltagstracker/`); die App übergibt diese Adresse auch beim Registrieren als Rückleitungsziel. Das Skript bricht ab, wenn Forum-Tabellen oder die Admin-Funktion bereits existieren; bestehende Objekte müssen dann zuerst geprüft werden. Die Tabellen und Richtlinien müssen vor der Freigabe mit mehreren echten Testkonten überprüft werden.

Die Rezeptfilter sind eine Orientierungshilfe, keine Garantie für allergenfreie Speisen. Zutatenlisten und mögliche Spuren müssen immer selbst geprüft werden. Der Schrittzähler nutzt den Bewegungssensor des Geräts und zählt nur, solange die Seite geöffnet und aktiv ist; er pausiert im Hintergrund und kann je nach Gerät und Browser nicht verfügbar sein.

Der Tracker ist ein persönliches Notizwerkzeug und ersetzt keine medizinische Beratung.
