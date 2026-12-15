# MindfulMe

Eine deutschsprachige, responsive Web-App zum Festhalten von Alltags- und Gesundheitsgewohnheiten.

## Starten

`index.html` in einem aktuellen Browser öffnen. Die Anwendung benötigt weder Installation noch Build-Schritt oder externe Dienste.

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
- Einzelne Einträge löschen und alle Daten als JSON exportieren

## Datenspeicherung und Datenschutz

Das persönliche Profil und seine Einträge werden lokal im `localStorage` des verwendeten Browsers gespeichert und nicht an einen Server übertragen. Vorhandene Tracker-Einträge bleiben beim ersten Öffnen des persönlichen Profils erhalten. Es gibt ein persönliches Profil pro Browserprofil: Eine Änderung des Namens erstellt kein neues Profil und bietet keinen Passwortschutz. Wer Zugriff auf dasselbe Browserprofil hat, kann die Einträge ebenfalls sehen.

Die PIN-Abfrage im Autorenbereich ist nur eine einfache Anzeigesperre. Weil die App statisch und öffentlich im Browser ausgeführt wird, ist die PIN im Quellcode auffindbar und schützt nicht vor tatsächlichem Zugriff.

Der Gastbereich „Lara“ nutzt getrennten `sessionStorage` und verändert die persönlichen Daten nicht. Seine Daten werden beim Profilwechsel gelöscht und normalerweise beim Schließen der Registerkarte entfernt; Browser können bei einer Sitzungswiederherstellung geschlossene Registerkarten samt Sitzungsdaten wiederherstellen. Mit „Profil wechseln“ lässt sich der Gastbereich ausdrücklich beenden. „Daten exportieren“ sichert das aktuell geöffnete Profil als JSON; „Alle Daten löschen“ entfernt nur dessen Tracker-Daten.

Für jeden vorhandenen Eintrag gibt es 10 XP, für jede pro Tag erfüllte Wasser-, Stimmungs- oder Bewegungsquest weitere 20 XP. Je 100 XP steigt das Level. Fortschritt und Abzeichen werden aus den vorhandenen Einträgen errechnet; gelöschte Einträge zählen nicht mehr. Der Pflegezustand des Begleiters beträgt am letzten Eintragstag 100 % und sinkt an jedem folgenden Tag ohne Eintrag um 20 Prozentpunkte; der Begleiter bleibt immer erhalten.

Pläne werden im jeweiligen persönlichen oder Gastprofil gespeichert und mit exportiert. Datei-Uploads sind auf PDF, TXT und CSV bis 1 MB beschränkt; alle Dateien bleiben lokal. Automatisch erstellte Wochenvorschläge verwenden gespeicherte Mahlzeiten, Bewegungsaktivitäten und Ernährungsfilter. Sie sind unverbindliche Ideen und kein medizinischer oder ernährungstherapeutischer Rat.

Die Rezeptfilter sind eine Orientierungshilfe, keine Garantie für allergenfreie Speisen. Zutatenlisten und mögliche Spuren müssen immer selbst geprüft werden. Der Schrittzähler nutzt den Bewegungssensor des Geräts und zählt nur, solange die Seite geöffnet und aktiv ist; er pausiert im Hintergrund und kann je nach Gerät und Browser nicht verfügbar sein.

Der Tracker ist ein persönliches Notizwerkzeug und ersetzt keine medizinische Beratung.
