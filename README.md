# Laras Alltagstracker

Eine deutschsprachige, responsive Web-App zum Festhalten von Alltags- und Gesundheitsgewohnheiten.

## Starten

`index.html` in einem aktuellen Browser öffnen. Die Anwendung benötigt weder Installation noch Build-Schritt oder externe Dienste.

## Funktionen

- Startseite mit Tagesüberblick, Gesundheitszielen und täglichen Motivationssprüchen
- Wasserzufuhr mit anpassbarem Tagesziel und Schlafdauer samt Schlafqualität
- BMI-Rechner mit Hinweis zur Einordnung als grober Orientierungswert für Erwachsene
- Stimmung, Stresslevel und Beschwerden/Symptome
- Koffein, Alkohol, Zigaretten und Bildschirmzeit
- Medikamenten- und Arztterminnotizen
- Persönliche Gesundheitsziele mit Erledigt-Status
- Mahlzeiten, Rezeptideen sowie Bewegung und Sport
- 50 Rezepte mit Illustrationen, Zutatenmengen und Schritt-für-Schritt-Anleitungen; Vorschläge nach vegan, vegetarisch, Allergien, Abneigungen und Vorlieben filtern und Rezepte bewerten oder merken
- Gesunde Snack-Ideen mit Illustrationen, Zutaten und Anleitung, auswählbar nach Süßem, Salzigem, Schokolade, Knusprigem oder Schnellem
- Rezeptideen und Snacks werden über eigene Auswahlkarten geöffnet; Rezepte lassen sich nach Frühstück, Mittagessen und Abendessen filtern
- Bewegungssensor-Schrittzähler mit persönlichem Tagesziel
- Einzelne Einträge löschen und alle Daten als JSON exportieren

## Datenspeicherung und Datenschutz

Einträge werden lokal im `localStorage` des verwendeten Browsers gespeichert und nicht an einen Server übertragen. Sie sind an diesen Browser und dieses Gerät gebunden. Wer Zugriff auf dasselbe Browserprofil hat, kann die Einträge ebenfalls sehen. Mit „Daten exportieren“ lässt sich eine JSON-Sicherung herunterladen; „Alle Daten löschen“ entfernt die gespeicherten Tracker-Daten aus dem Browser.

Die Rezeptfilter sind eine Orientierungshilfe, keine Garantie für allergenfreie Speisen. Zutatenlisten und mögliche Spuren müssen immer selbst geprüft werden. Der Schrittzähler nutzt den Bewegungssensor des Geräts und zählt nur, solange die Seite geöffnet und aktiv ist; er pausiert im Hintergrund und kann je nach Gerät und Browser nicht verfügbar sein.

Der Tracker ist ein persönliches Notizwerkzeug und ersetzt keine medizinische Beratung.
