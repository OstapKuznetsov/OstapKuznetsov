# 📓 Zeszyt — notatki na iPadzie

Aplikacja do odręcznych notatek na lekcjach, napisana w czystym HTML/CSS/JavaScript (bez bibliotek). Działa offline, a dane są przechowywane tylko na urządzeniu.

## Funkcje

- **Biblioteka**: zeszyty z okładkami, foldery, ulubione, ostatnio otwarte, wyszukiwanie, sortowanie, kosz.
- **Papier**: linie, kratka, kropki, czysta kartka (dla każdej strony osobno).
- **Narzędzia**: pióro (z naciskiem Apple Pencil) i długopis, zakreślacz, gumka (część lub cała linia), lasso (przesuwanie, zmiana rozmiaru, kolor, duplikowanie, usuwanie), kształty (linia, strzałka, prostokąt, elipsa, trójkąt), tekst, obrazy, wskaźnik laserowy.
- **Idealne kształty**: narysuj koło, prostokąt, trójkąt lub linię i przytrzymaj rysik, a kształt sam się wyrówna.
- **Gesty**: rysik pisze, a palcem przewijasz. Dwa palce powiększają. Stuknięcie dwoma palcami cofa, a trzema ponawia.
- **Strony**: panel miniatur, dodawanie, duplikowanie, przenoszenie i usuwanie stron.
- **Eksport**: cały zeszyt do PDF albo strona jako obraz PNG (przez menu Udostępnij).
- **Kopia zapasowa**: wszystkie zeszyty w jednym pliku JSON, który można później wczytać.

## Instalacja na iPadzie (bez wygasania po 7 dniach)

1. Otwórz stronę aplikacji w **Safari**.
2. Stuknij **Udostępnij** → **Do ekranu początkowego**.

To aplikacja internetowa (PWA), a nie aplikacja instalowana z Xcode czy AltStore, więc nie ma podpisu, który wygasa po 7 dniach. Nie trzeba jej przeinstalowywać, a po pierwszym otwarciu działa bez internetu.

## Uruchomienie lokalne

```bash
cd notes && python3 -m http.server 8000
```
