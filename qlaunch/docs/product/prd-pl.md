# Qlaunch — wymagania produktowe

> Tłumaczenie [prd.md](prd.md). Źródłem prawdy jest wersja angielska: zmiany najpierw tam, to tłumaczenie aktualizowane w tej samej zmianie. Teksty interfejsu (np. „Hover or press ←”) zostają po angielsku, tak jak w pluginie.

| | |
|---|---|
| **Produkt** | Qlaunch, plugin do Obsidiana |
| **Wersja** | 1.0.0 |
| **Status** | Zbudowany 6.10.2026; autor używa go codziennie, głównie trybu Search |
| **Właściciel** | Adam Waliszewski |
| **Platformy** | Desktop (pełna funkcjonalność); telefony i tablety (tylko Search) |
| **Licencja** | MIT |
| **Aktualizacja** | 2026-12-01 |

## 1. W skrócie

Qlaunch znajduje notatkę, gdy nie pamiętasz ani jej nazwy, ani miejsca, w którym ją zostawiłeś. Naciskasz Alt+Q i wpisujesz pierwszą rzecz, jaka przyjdzie ci do głowy. Otwiera się spokojny pełnoekranowy launcher z dwoma trybami: **Search**, który wybacza literówki i brak polskich znaków, oraz **Browse**, który rozkłada cały vault na kole, po którym poruszasz się samym najechaniem kursora. Nie wybierasz trybu z góry: launcher otwiera się w Search z listą ostatnich plików, a Browse jest o jeden ruch kursora albo jeden klawisz dalej.

Zastępuje dwa wcześniejsze pluginy tego samego autora: QSearch (wyszukiwanie) i QView (przeglądarka plików na kole).

## 2. Problem

W dużym vaulcie często nie pamiętasz, jak notatka się nazywa ani gdzie ją zostawiłeś. Pamiętasz fragment: słowo z tekstu, część nazwy, mniej więcej kiedy ją pisałeś, mniej więcej w którym folderze. Narzędzia Obsidiana zakładają, że wiesz więcej:

- **Quick switcher** szuka tylko po nazwach plików i nie ma filtrów.
- **Panel wyszukiwania** jest mocny, ale wymaga dokładnego dopasowania i jest jednym z wielu paneli na zatłoczonym ekranie. Literówka albo brak polskiego znaku daje zero wyników.
- **Eksplorator plików** to wąskie drzewo, w którym każdy folder trzeba kliknąć.

Zależnie od tego, co pamiętasz, szukasz na jeden z dwóch sposobów: „wiem mniej więcej, jak się nazywa albo co jest w środku” i „wiem mniej więcej, gdzie leży”. Autor najpierw rozwiązał każdy z nich osobno: QSearch do wyszukiwania, QView do przeglądania. Dwa narzędzia oznaczały dwa skróty, dwie nakładki, dwa wyglądy i jeszcze jedną decyzję do podjęcia, zanim w ogóle zaczniesz szukać. Qlaunch tę decyzję usuwa.

## 3. Dla kogo

- **Najpierw dla jednej osoby:** autora, z prywatnym vaultem liczącym kilka tysięcy notatek (założenie projektowe ok. 5000; typowe foldery mają 20–40 elementów, niektóre ponad 100). Pisze po angielsku i po polsku, pracuje na desktopie i na telefonie.
- **Publikowany dla:** użytkowników Obsidiana z dużymi vaultami, którzy przełączają się między klawiaturą a myszą i chcą jednego miejsca, od którego zaczynają.
- **Sposób używania:** Search jest projektowany pod klawiaturę, Browse pod mysz, i każda ręka może zacząć. W praktyce autor najczęściej używa Search.

## 4. Cele i nie-cele

**Cele**

1. **Jedno wejście.** Jeden skrót otwiera launcher z dowolnego miejsca; ten sam skrót go zamyka.
2. **Zacznij od tego, co było otwarte.** Pusty ekran pokazuje ostatnio otwierane pliki, więc najczęstszy przypadek, powrót do czegoś niedawnego, to jeden klawisz.
3. **Dwie równorzędne drogi.** Od razu widać, że można pisać albo przeglądać, i obie drogi działają natychmiast.
4. **Wybaczające wyszukiwanie.** Literówka, przestawione litery albo brak polskich znaków nadal znajdują notatkę.
5. **Trafienie we właściwe miejsce.** Wynik otwiera się na pasującym nagłówku albo linii, a nie na początku notatki.
6. **Skupienie.** Gdy Qlaunch jest otwarty na desktopie, nic innego nie jest widoczne i nic pod spodem nie może się zmienić.

**Nie-cele**

- **Zastąpienie panelu wyszukiwania Obsidiana.** Bez regexów, zapisanych wyszukiwań i wyszukiwania z zamianą.
- **Szukanie wewnątrz baz, canvasów, PDF-ów i obrazów.** Są znajdowane tylko po nazwie.
- **Trwały indeks.** Indeks żyje w pamięci i jest budowany od nowa w każdej sesji. Ma to znaczenie dopiero przy vaultach znacznie większych niż docelowe.
- **Wyszukiwanie semantyczne albo AI.** Dopasowanie jest czysto tekstowe.
- **Zarządzanie plikami.** Qlaunch znajduje i otwiera pliki. Nie tworzy ich, nie przenosi, nie zmienia nazw i nie usuwa.
- **Telemetria.** Nic nie wychodzi poza vault.

## 5. Kluczowe decyzje produktowe

| Decyzja | Rozważane alternatywy | Dlaczego |
|---|---|---|
| **Połączyć wyszukiwanie i przeglądanie w jeden launcher z dwoma trybami** | Zostawić dwa pluginy; przełącznik trybów („Recent / Search / Browse”); ostatnie pliki na pierwszym pierścieniu koła | Użytkownik nie powinien decydować, jak szukać, zanim zacznie szukać. Porównano cztery koncepcje pierwszego ekranu; dwie zostały zmakietowane, jedna rozwinięta w klikalne prototypy. |
| **Otwierać w Search, z ostatnimi plikami pod polem** | Otwierać w Browse; otwierać na pustym ekranie | Powrót do czegoś niedawnego to najczęstszy przypadek. Pisanie to najszybszy następny krok. |
| **Każdy tryb pokazuje drugi jako „drzwi” na krawędzi ekranu** | Zakładki, przełącznik, widoczne drugie pole | Na ekranie jest tylko bieżące zadanie i cicha podpowiedź, że istnieje druga droga. Najechanie kursorem na drzwi albo naciśnięcie klawisza przełącza od razu. |
| **Drzwi reagują na wjazd kursora, a nie na kursor, który już tam jest** | Przełączać przy każdym najechaniu; opóźnienie | Zapobiega przełączaniu tam i z powrotem po zmianie trybu klawiaturą. Opóźnienie odrzucono już w QView jako zbyt wolne. |
| **Bez kolumny podglądu w Browse** | Podgląd z QView (typ, ścieżka, ostatnia edycja, pierwsze linie) | W prawdziwym użyciu autor uznał, że nic nie wnosi. |
| **Jeden spokojny wygląd w obu trybach** | Motyw i kolor akcentu Obsidiana (pierwotny wygląd QSearch) | Hierarchię budują tylko kolor i grubość tekstu: bez wypełnień, cieni i kolorów akcentu, linie kropkowane 1 px. Qlaunch ma własne palety jasną i ciemną. |
| **Tolerancja literówek zależna od długości słowa, liczby dokładnie** | Zwykłe dopasowanie rozmyte | „obsdian” ma znaleźć „Obsidian”, ale „2026” nie może pasować do „2025”. |
| **Filtry wychodzą z pola jako pigułki** | Filtry zostają jako tekst w zapytaniu | Gotowy filtr staje się pigułką do usunięcia, więc w polu zostają tylko słowa, które jeszcze się pisze. |
| **Na telefonie tylko Search, w zwykłej karcie** | Koło dostosowane do dotyku (prototyp z drzwiami z boku i przewijanymi pierścieniami) | Koło opiera się na najechaniu kursorem, którego ekrany dotykowe nie mają. Telefon ma mało do ukrycia, więc karta wystarczy. |
| **Czysty JavaScript, bez kroku budowania i bez zależności** | Projekt w TypeScripcie z bundlerem | Trzy pliki do instalacji i nic więcej do sprawdzania. Dźwięk kliknięcia jest osadzony w `main.js`. |

## 6. Wymagania w obecnym kształcie

### 6.1 Otwieranie i zamykanie

- **Alt+Q** (do zmiany w ustawieniach skrótów Obsidiana), ikona na wstążce albo komenda „Open / close” otwiera i zamyka Qlaunch. Przytrzymanie klawisza nie otwiera go ponownie.
- Na desktopie Qlaunch to nakładka na całe okno. Układ workspace'u zostaje nietknięty, a po zamknięciu wszystko wygląda dokładnie jak wcześniej.
- Gdy Qlaunch jest otwarty, ma własny zakres skrótów: skróty Obsidiana nie mogą zmienić notatki pod spodem.
- Zamknięcie przywraca kursor i zaznaczenie tam, gdzie były.
- Jeśli otwarcie się nie uda, Qlaunch usuwa nakładkę i pokazuje komunikat. Okno nigdy nie zostaje zasłonięte.
- Przyciski w rogu: ustawienia (sortowanie i dźwięk), jasny/ciemny, zamknij. Działają zawsze, nawet gdy obsługa klawiszy zawiedzie.
- **Open on startup** (domyślnie wyłączone) pokazuje Qlaunch przy starcie Obsidiana, ale nie przy samym włączeniu pluginu.

### 6.2 Tryb Search

**Pierwszy ekran**
- Pole z kursorem, ustawione w tej samej wielkości i grubości co nazwa vaulta po lewej, żeby obie opcje czytały się jako równorzędne.
- Pod nim ostatnio otwierane notatki, bazy i canvasy (domyślnie 5, zakres 0–20) z małym znacznikiem w kształcie kropkowanego zegara. Pierwszy wiersz jest zaznaczony.

**Dopasowanie**
- Każde słowo musi gdzieś pasować: w nazwie pliku, aliasie, nagłówku, tagu, ścieżce folderu albo w treści notatki.
- Wielkość liter i znaki diakrytyczne są ignorowane (także ł, ø, ß). Literówki są wybaczane na czterech poziomach: off, low, medium (domyślny), high. Medium akceptuje też skróty („mtg” znajduje „meeting”).
- Wyniki z nazw pojawiają się od razu. Treść notatek jest przeszukiwana później, małymi porcjami, więc pisanie nigdy się nie blokuje. Pliki powyżej 1,5 MB są pomijane.
- Wyniki są sortowane najpierw według trafności. Spośród wyników, które pasują mniej więcej tak samo, pierwszy jest ostatnio edytowany plik.

**Składnia zapytań**

| Składnia | Znaczenie |
|---|---|
| `"dokładna fraza"`, `-słowo`, `-"fraza"` | Dokładna fraza; wykluczenie |
| `@today`, `@last week`, `@7d`, `@september`, `@2026-10-03`, `@2026-10-01..2026-10-15` | Edytowane w tym okresie. Frazy mogą zawierać spacje |
| `@created:…` | Data utworzenia zamiast edycji |
| `@todo` | Notatki z niezaznaczonymi zadaniami; trafienia to te zadania |
| `#tag` | Tag, łącznie z zagnieżdżonymi |
| `folder:`, `type:`, `link:`, `property:value` | Folder, typ pliku (md, pdf, image, audio, video, canvas, base albo dowolne rozszerzenie), linki do notatki, dowolna właściwość z frontmattera |
| `-` przed dowolnym filtrem | Odwraca go |
| `?` | Ściągawka |

Słowa kluczowe są angielskie; polskie (`@wczoraj`, `@zeszły miesiąc`, `typ:`) działają jako aliasy.

**Pigułki i podpowiedzi**
- Gotowy filtr, po którym jest spacja albo zatwierdzony Tabem lub Enterem, wychodzi z pola i staje się pigułką. Pigułki dat pokazują swój zakres („@last week · 23 Nov – 29 Nov”).
- Kliknięcie pigułki ją usuwa. Backspace w pustym polu usuwa ostatnią. Przy 2 lub więcej pigułkach pojawia się „Clear”.
- Podczas pisania `#…` pojawia się linia pasujących tagów (najpierw najwyższego poziomu, potem najczęściej używane). Podczas pisania `@…` pojawia się lista fraz z datami, każda z zakresem. Szare dopełnienie w polu pokazuje, co wstawi Tab.

**Wyniki**
- Każdy plik pojawia się raz, z podświetloną pasującą częścią, folderem i pierwszą pasującą linią z treści.
- Notatka z kilkoma trafieniami rozwija się (Tab albo „N matches”) w ponumerowane linie, każda otwiera się we własnym miejscu. Do 100 linii na notatkę.
- Nad notatkami pojawiają się do 3 folderów, których nazwa pasuje. Tab rozwija folder w miejscu: najpierw podfoldery, potem pliki od najnowszych, 10 plików przed „Show all”. Enter na folderze zamienia go w pigułkę `folder:`, więc dalsze pisanie szuka tylko w nim.
- Enter otwiera plik na pasującym nagłówku albo linii, a w trybie edycji zaznacza trafienie. Ctrl/Cmd+Enter otwiera w nowej karcie. Jeśli plik jest już otwarty w karcie, Qlaunch przełącza się na nią, zamiast otwierać go drugi raz.

### 6.3 Tryb Browse (desktop)

- **Koło.** Środek koła leży tuż za lewą krawędzią ekranu. Pierwszy pierścień pokazuje najwyższy poziom vaulta; najechanie na folder od razu otwiera jego zawartość na kolejnym pierścieniu na zewnątrz. Pierścienie zostają otwarte, gdy kursor z nich zjedzie, więc może iść dalej na zewnątrz. Widoczne są maksymalnie 4 pierścienie.
- **Startuje tam, gdzie jesteś.** Browse otwiera się z rozwiniętymi folderami prowadzącymi do aktywnej notatki i z tą notatką zaznaczoną.
- **Każdy element jest zawsze widoczny.** W pełnym folderze najpierw zmniejszają się odstępy, potem czcionka (nigdy poniżej 11 px), a za kursorem podąża lupa, dzięki której elementy przy nim wracają do pełnej wielkości.
- **Głębokie foldery.** Otwarcie folderu na czwartym pierścieniu przesuwa koło o poziom do środka; ścieżka okruszków pokazuje ukryte poziomy, a kliknięcie jej przesuwa koło z powrotem.
- **Otwieranie plików.** Kliknięcie otwiera w bieżącej karcie, Ctrl/Cmd+klik i kliknięcie środkowym przyciskiem w nowej. Kliknięcie folderu nic nie robi: foldery otwierają się po najechaniu.
- **Ochrona przed samoczynnym otwieraniem.** Gdy koło przesunie się pod kursorem, najechanie przez 250 ms niczego nie otwiera. Element, który wsunął się pod kursor, otworzy się dopiero, gdy kursor najedzie na niego ponownie, więc koło nie może samo zjechać w dół drzewa.
- **Koło ustawień.** Sortowanie (nazwa, ostatnia edycja, typ pliku; kliknięcie aktywnej opcji odwraca kolejność) i dźwięk (ciche kliknięcie, gdy kursor trafia na element) ustawia się na osobnym kole z dwoma pierścieniami, z panelem bocznym pokazującym wynikową kolejność.

### 6.4 Przełączanie trybów

- W Search koło jest zadokowane jako trzy kropkowane łuki po lewej, z nazwą vaulta i podpowiedzią „Hover or press ←”. W Browse te same łuki są po prawej, z napisem „Search” i podpowiedzią „Hover or start typing”.
- **Do Browse:** wjazd kursorem w lewe 360 px (na ekranie referencyjnym 1440 × 900), ← w pustym polu albo kliknięcie podpowiedzi.
- **Do Search:** wjazd kursorem w prawe 360 px (górne i dolne 80 px zostają wolne dla przycisków w rogach), wpisanie dowolnego znaku albo kliknięcie podpowiedzi.
- Oba tryby zachowują stan przy przełączaniu: zapytanie, pigułki i rozwinięte wyniki z jednej strony; otwarte pierścienie i zaznaczenie z drugiej.
- Fokus klawiatury nigdy nie opuszcza pola wyszukiwania, więc pisanie działa w Browse bez klikania.

### 6.5 Klawiatura

| Klawisz | Search | Browse |
|---|---|---|
| Dowolny znak | Pisze | Przełącza do Search i go wpisuje (spacja na początku jest ignorowana) |
| ← | Puste pole: przejście do Browse | Folder nadrzędny; na pierwszym pierścieniu po przesunięciu koła: przesunięcie z powrotem |
| → | Przesuwa kursor tekstowy | Do zaznaczonego folderu |
| ↑ ↓ | Wyniki albo podpowiedzi, gdy są widoczne | Po pierścieniu; pierwsze naciśnięcie zaznacza pierwszy albo ostatni element |
| Enter | Przyjmuje podpowiedź; otwiera; na folderze: szukanie w nim | Otwiera; na folderze nic |
| Ctrl/Cmd+Enter | Otwiera w nowej karcie | Otwiera w nowej karcie |
| Tab | Przyjmuje podpowiedź; rozwija/zwija trafienia albo folder | — |
| Backspace | Puste pole: usuwa ostatnią pigułkę | — |
| Esc | Podpowiedzi → ściągawka → czyszczenie pola i pigułek → zamknięcie | Koło ustawień → powrót do Search |

### 6.6 Ustawienia i wygląd

- **W zakładce ustawień Obsidiana:** otwieranie przy starcie, utrzymanie na wierzchu przy starcie (mobile), wygląd, tolerancja literówek, szukanie w treści notatek, liczba ostatnich plików, maksymalna liczba wyników (domyślnie 30). Zakładka pokazuje też ściągawkę.
- **Na kole:** sortowanie i dźwięk. Należą do koła, więc ustawia się je tam, gdzie widać ich efekt.
- **Jasny/ciemny:** podąża za motywem Obsidiana, dopóki nie użyjesz przełącznika w rogu; potem wybór jest zapamiętany.
- Krój pisma: czcionka interfejsu Obsidiana. Wszystko skaluje się proporcjonalnie od ekranu referencyjnego 1440 × 900. Animacje są wyłączane, gdy system prosi o ograniczenie ruchu.

### 6.7 Telefony i tablety

- Qlaunch to zwykła karta z samym Search: bez koła i bez drzwi. Klawiatura ekranowa pojawia się od razu.
- Elementy dotykowe mają co najmniej 44 px wysokości; pigułki wyglądają na 32 px, ale ich przycisk ma 44 px.
- **Stay in front at startup** (domyślnie włączone, działa z „Open on startup”): jeśli przy starcie Obsidiana ekran przejmie notatka startowa albo inny plugin, Qlaunch wraca na wierzch. Przestaje przy pierwszym dotknięciu albo naciśnięciu klawisza, więc nigdy nie walczy z użytkownikiem.

## 7. Miary sukcesu

Qlaunch nie ma telemetrii, więc autor sprawdza to ręcznie. Żadna z tych miar nie została jeszcze zmierzona na Qlaunch.

| Miara | Cel | Obecny dowód |
|---|---|---|
| Od Alt+Q do gotowego pola | Odczuwalnie natychmiast (poniżej 150 ms) | Odczuwalnie natychmiast w vaulcie autora z kilkoma tysiącami notatek |
| Wyniki z nazw, 5000 notatek | Poniżej 150 ms | Nie mierzono |
| Wyniki z treści, pierwsze wyszukiwanie w sesji, 5000 notatek | Poniżej 2 s | Nie mierzono |
| Notatka znaleziona mimo literówki w jednej literze | W pierwszych 3 wynikach | Nie mierzono |
| Udział otwarć notatek zaczynających się w Qlaunch | Większość | Codzienne używanie od października 2026, głównie Search; nie liczono |

## 8. Ryzyka i ograniczenia

- **Nieudokumentowane API Obsidiana.** Pełna lista ostatnich plików (do 50 pozycji) i własny skrót użytkownika pochodzą z wewnętrznych mechanizmów Obsidiana. Oba mają rozwiązanie awaryjne w publicznym API: 10 ostatnich plików i domyślne Alt+Q. Aktualizacja Obsidiana może je zmienić.
- **Przypadkowe przełączenie trybu.** Drzwi reagują natychmiast. Jeśli okaże się to zbyt czułe, najpierw zwężamy strefy; opóźnienie to ostateczność.
- **Nakładka zasłania przyciski okna w Windows**, gdy Obsidian używa domyślnej ramki.
- **Brak testów automatycznych.** Czyste funkcje (dopasowanie, parsowanie dat, układ koła) są wystawione do testów, ale zestawu testów jeszcze nie ma. Na razie sprawdzianem jest codzienne używanie przez autora na desktopie.
- **Indeks w pamięci.** Indeks i pamięć podręczna treści notatek żyją w pamięci i są budowane od nowa w każdej sesji. Pierwsze wyszukiwanie w treści w bardzo dużym vaulcie chwilę trwa.

## 9. Otwarte pytania

1. Czy koło powinno trafić na telefony i tablety? Prototyp dostosował je do dotyku (drzwi z boku, przewijane pierścienie); wersja zbudowana została przy samym Search.
2. Czy tablety powinny dostać nakładkę z desktopu zamiast karty?
3. Jak Qlaunch zachowuje się w oknach wyskakujących (pop-out)? Jeszcze nie testowano.

## 10. Historia

| Data | Wersja | Co się zmieniło |
|---|---|---|
| 5.10.2026 | QSearch 2.3.0 | Wybaczające pełnoekranowe wyszukiwanie z filtrami, pigułkami i podpowiedziami |
| 6.10.2026 | QView 0.2.0 | Przeglądarka plików na kole z lupą, kołem ustawień i dźwiękiem |
| 6.10.2026 | Design | Połączenie sprawdzone w klikalnych prototypach; jako design desktopowy wybrano „dwoje drzwi” |
| 6.10.2026 | Qlaunch 1.0.0 | Połączony plugin |
