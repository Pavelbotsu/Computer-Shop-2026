# Computer Shop 2026 — Lab 06

Autor: **Pavlo Botsula**, grupa **14K1 K01**
Programowanie BackEnd, Katedra Informatyki Stosowanej M-7, Politechnika Krakowska

Podstawa aplikacji sklepu komputerowego: routing App Router, wspólny layout, repozytorium produktów po stronie
serwera z walidacją danych oraz rozróżnienie pustego wyniku, nieznanego adresu i awarii.

Projekt `computer-shop-2026pb` utworzony poleceniem:

```bash
npx create-next-app@16.3.8 computer-shop-2026pb --ts --eslint --app --no-tailwind --no-src-dir \
  --no-react-compiler --import-alias "@/*" --use-npm
```

## Wersje

| Narzędzie | Wersja |
| --- | --- |
| Node.js | 24.1.0 (24 LTS, `.nvmrc`, `engines`) |
| npm | 11.6.2 |
| Next.js | 16.3.8 (App Router, Turbopack w konfiguracji domyślnej) |
| React / React DOM | 19.2.8 |
| TypeScript | 5.9.3 |
| ESLint | 9.39.5 (`eslint-config-next` 16.3.8) |
| Vitest | 5.1.0 |
| server-only | 0.0.1 |

Dokładne wersje zależności przypina `package-lock.json`. Bez Tailwind, bez React Compiler, bez Cache Components.

## Uruchomienie

```bash
npm ci
npm run lint            # ESLint (nie usunięte `next lint`)
npm run test            # Vitest
npm run build
npm run start           # http://localhost:3000
```

Dodatkowo:

```bash
npm run dev
npm run generate:data     # node scripts/generate-products.mjs [ziarno], domyślnie 1401
npm run generate:images   # odtwarza public/images/products/*.webp
```

## Trasy

| URL | Zawartość | Renderowanie |
| --- | --- | --- |
| `/` | krótka informacja o projekcie i autorze | statyczne |
| `/product-list` | katalog: nazwa, kategoria, cena, dostępność; sortowanie po nazwie | dynamiczne (`connection()`) |
| `/basket` | „Koszyk nie został jeszcze zaimplementowany.” | statyczne |
| `/order-history` | „Historia nie została jeszcze zaimplementowana.” | statyczne |
| `/about` | informacja o sklepie i projekcie | statyczne |
| `/api/products` | read-only API (rozszerzenie) | dynamiczne |
| inny URL | `app/not-found.tsx` z linkami powrotu, HTTP 404 | — |

## Struktura

```text
app/
  layout.tsx                 root layout: <html lang="pl">, metadane, skip link, nagłówek, stopka
  page.tsx, about/, basket/, order-history/
  not-found.tsx              główny widok „nie znaleziono”
  product-list/
    layout.tsx               layout sekcji katalogu (okruszki + nota o cenach) — przyda się dla /product-list/[id]
    page.tsx                 Server Component, czyta repozytorium
    loading.tsx              stan ładowania (rozszerzenie)
    error.tsx                granica błędu (Client Component, retry())
  api/products/route.ts      GET /api/products (rozszerzenie)
components/
  SiteHeader.tsx, SiteFooter.tsx         serwerowe
  NavLink.tsx                            klient: usePathname() → aria-current i klasa .active
  LayoutStateDemo.tsx                    klient: licznik w layoucie (rozszerzenie)
  products/ProductList.tsx, ProductCard.tsx   serwerowe
  products/DescriptionToggle.tsx         klient: rozwijanie opisu (dostaje tylko jeden string)
lib/
  site.ts, format.ts                     stałe projektu, formatowanie ceny (grosze → zł)
  products/types.ts                      Product, ProductCriteria, ProductRepository
  products/validation.ts                 walidacja rzeczywistych danych
  products/query.ts                      klucz nazwy, filtrowanie i sortowanie (czyste funkcje)
  products/criteria.ts                   parametry URL → ProductCriteria (API)
  products/create-repository.ts          repozytorium nad dowolnym asynchronicznym źródłem
  products/repository.ts                 import "server-only"; źródło = data/products.json
data/products.json                       100 produktów (wygenerowane, poza public/)
scripts/                                 generator danych i grafik
tests/                                   testy Vitest
```

## Dane i kontrakt repozytorium

- `data/products.json` tworzy `scripts/generate-products.mjs` (PRNG mulberry32, ziarno 1401). Dwa uruchomienia z
  tym samym ziarnem dają identyczny plik (ten sam SHA-256 `6536278e…44a865f` przy zakończeniach linii LF).
- Zawartość: 4 kategorie po 25 produktów, 20 produktów z `amount = 0` (w każdej kategorii), nazwy z polskimi
  znakami, nazwy zapisane w całości wielkimi oraz małymi literami, kilka par identycznych nazw z różnymi `id`
  (np. 10 i 50), nazwa różniąca się tylko wielkością liter (3 i 23) oraz nazwa zapisana w Unicode NFD (`id` 15).
- `price` to całkowite grosze; widok formatuje złote przez `Intl.NumberFormat("pl-PL", { currency: "PLN" })`.
- Walidator (`lib/products/validation.ts`): tablica na wejściu, brak nieznanych pól, `id`/`price`/`amount` przez
  `Number.isSafeInteger` i zakresy z tabeli, `code` = `^[A-Z0-9]{10}$`, unikalne `id` i `code`, `name` niepuste po
  `trim()`, poprawny Unicode (`isWellFormed()`) i brak U+0000 w tekstach, `type` z listy, data (format, lata
  0001–9999, istnienie daty, `new Date(date).toISOString() === date`), `image` jako lokalny URL
  `/images/products/…`. Zwraca nowe, zamrożone obiekty albo rzuca `ProductValidationError` z listą problemów.
- Repozytorium: `getProducts(criteria)` z polami `type`, `stock` (`all`/`available`/`unavailable`) i `sort`
  (`name`/`newest`); `getProductById(id)` → `Product | null`. Pusty wynik to `[]`. Awaria źródła odrzuca Promise —
  repozytorium nie wywołuje `notFound()` i nie zamienia błędu na `null`/`[]`. Plik jest czytany raz na proces;
  nieudany odczyt nie jest zapamiętywany, więc `retry()` czyta ponownie.
- Sortowanie `name`: klucz `name.normalize("NFC").toLowerCase().normalize("NFC")`, bajty UTF-8 porównywane przez
  `Buffer.compare`, remis → `id` rosnąco. `newest`: czas malejąco, remis → `id` rosnąco. Wejście nie jest mutowane.
- `server-only` sprawdzony: tymczasowy import repozytorium w `DescriptionToggle.tsx` przerwał `next build`
  komunikatem „You're importing a module that depends on "server-only"…”.

### Uwaga o próbie zgodności

Dla par `(2,"ALFA") (1,"alfa") (3,"Beta") (4,"Zeta") (5,"Alfa") (6,"Łącznik")` instrukcja podaje `1, 2, 3, 4, 5, 6`.
Opisana reguła daje jednak **`1, 2, 5, 3, 4, 6`**: „ALFA”, „alfa” i „Alfa” mają wspólny klucz `alfa`, więc remis
rozstrzyga `id` (1, 2, 5), a „łącznik” zaczyna się bajtami `C5 82`, czyli po ASCII „zeta”. Testy sprawdzają wynik
reguły; z dodanymi „Ą” (U+0104, id 7) i „Ą” (id 8) kolejność to `1, 2, 5, 3, 4, 7, 8, 6`.
Fixture: `tests/fixtures.ts` (do ponownego użycia przy adapterze bazy w Lab 08).

## Testy

Vitest, 54 testy w 4 plikach `tests/`: oba kierunki sortowania i remisy, fixture nazw bez mutowania wejścia, filtry
dostępności i kategorii, pusta lista, `null` dla nieznanego ID, odrzucenie Promise przy awarii źródła; walidator
odrzuca duplikat `id` i `code`, ujemną cenę, 2147483648 w `id`/`price`/`amount`, niepoprawne daty (30 lutego,
brak milisekund, strefa inna niż UTC, rok 0000, format akceptowany przez `Date.parse`), U+0000 i samotne surogaty;
`data/products.json` przechodzi walidację, spełnia wymagania zbioru i wskazuje istniejące grafiki; pusty katalog renderuje komunikat;
parametry API (poprawne wartości, nieznane i powtórzone parametry).

## Wynik sprawdzeń (2026-11-10, Windows 11, Node 24.1.0, npm 11.6.2)

| Krok | Wynik |
| --- | --- |
| `npm ci` | OK |
| `npm run lint` | OK, bez błędów i ostrzeżeń |
| `npm run test` | OK — 4 pliki, 54 testy |
| `npm run build` | OK; `/product-list` i `/api/products` dynamiczne (ƒ), pozostałe statyczne (○) |
| `npm run start` | `/`, `/product-list`, `/basket`, `/order-history`, `/about` → 200; `/nope` → 404 z własnym widokiem |
| API | `?type=cpu&stock=unavailable&sort=newest` → 200; `?type=psu&x=1` → 400 z listą błędów; `?type=cpu&type=gpu` → 400 |

Trasy sprawdzone także przez nawigację w nagłówku i bezpośrednie wejście w pasku adresu.

### Kontrolowany eksperyment z awarią

1. Tymczasowo dodałem `throw new Error("Forced repository failure (secret-detail-XYZ)")` po `await connection()`
   w `app/product-list/page.tsx`, zbudowałem wersję produkcyjną i otworzyłem `/product-list`.
   - Log serwera: `⨯ Error: Forced repository failure (secret-detail-XYZ)` ze stosem i `digest: '62353383'`.
   - Odpowiedź: HTTP 500; w HTML nie ma treści komunikatu (`secret-detail` – 0 wystąpień), jest tylko digest.
     W przeglądarce `error.tsx` pokazuje „Nie udało się wczytać katalogu”, kod zgłoszenia i przycisk
     „Spróbuj ponownie” wywołujący `retry()`.
2. Ten sam wyjątek bez `await connection()`: `next build` kończy się błędem „Error occurred prerendering page
   "/product-list"”. Strona bez dynamicznego API jest prerenderowana statycznie podczas budowania, więc wyjątek
   jest błędem budowania, a nie błędem obsługiwanym przy żądaniu — granica `error.tsx` nie ma tu czego obsłużyć.
3. Po dodaniu `loading.tsx` (rozszerzenie) powtórzyłem punkt 1: status zmienił się na **HTTP 200**. `loading.tsx`
   tworzy granicę Suspense, więc szkielet strony („Ładowanie produktów…”) został wysłany strumieniowo, zanim wystąpił
   błąd, i nagłówka statusu nie można już zmienić. Treść wyjątku nadal nie trafiła do HTML (digest `1909131463`).
4. Wymuszenie usunięte przed commitem i ostatecznym `build`.

## Odpowiedzi na pytania

**Czym różnią się `page.tsx` i `layout.tsx`?** `page.tsx` to unikalna treść jednej trasy i czyni segment publicznie
dostępnym. `layout.tsx` opakowuje stronę i segmenty zagnieżdżone (`children`); podczas nawigacji między nimi
pozostaje zamontowany, zachowuje stan i nie renderuje się ponownie.

**Czy publiczna strona potrzebuje osobnego layoutu?** Nie. Root layout obejmuje wszystkie strony. Dodałem tylko
`app/product-list/layout.tsx`, bo zawiera elementy wspólne dla listy i przyszłych szczegółów produktu
(`/product-list/[id]` w Lab 07): okruszki z powrotem do katalogu i notę o cenach.

**Co w nawigacji przez `Link` pozostaje wspólne?** Layouty powyżej zmienianego segmentu (nagłówek, nawigacja,
stopka, layout katalogu) i ich stan po stronie klienta. Wymieniany jest tylko segment strony; `Link` prefetchuje
trasę i nie przeładowuje dokumentu.

**Gdzie wykonuje się funkcja repozytorium?** Tylko na serwerze — w Server Component `/product-list` i w Route
Handlerze `/api/products`.
`repository.ts` importuje `server-only`, więc próba importu w komponencie klienta przerywa build.

**Jakie dane trafiają do przeglądarki?** Wyrenderowany HTML i payload RSC z wynikiem renderowania. Propsy komponentów
klienta trafiają do przeglądarki w serializowanej postaci: `DescriptionToggle` dostaje jeden string opisu, `NavLink`
— `href` i etykietę. Nie trafia plik JSON, moduł repozytorium ani walidator.

**Dlaczego import całego JSON do komponentu klienta zmienia architekturę?** Plik stałby się częścią bundla
JavaScript pobieranego przez każdego użytkownika (rozmiar, ujawnienie wszystkich danych), filtrowanie działałoby
w przeglądarce, a dane byłyby zamrożone w chwili budowania. Zniknęłaby granica repozytorium, więc w Lab 08 nie dałoby
się podmienić JSON na bazę bez przebudowy widoków.

**Czy `use client` wyklucza początkowe renderowanie HTML na serwerze?** Nie. Komponent klienta jest renderowany do
HTML na serwerze (SSR), a w przeglądarce przechodzi hydratację. `use client` wyznacza granicę modułów: kod
komponentu i jego importy trafiają również do bundla klienta.

**Dlaczego brak funkcjonalności nie jest awarią?** Brak koszyka i historii to zaplanowany, przewidywalny stan;
strona działa poprawnie i informuje o tym użytkownika (HTTP 200). Awaria to nieoczekiwany błąd, który trzeba
zalogować i pokazać przez granicę błędu. Pusty katalog to po prostu `[]` i zwykły komunikat.

**Czy `error.tsx` przechwytuje błąd layoutu w tym samym segmencie?** Nie. `error.tsx` opakowuje `page`, `loading`,
`not-found` i zagnieżdżone layouty, ale nie `layout.tsx` tego samego segmentu. Błąd w
`app/product-list/layout.tsx` obsłużyłaby granica wyżej (`app/error.tsx`), a błąd root layoutu — `global-error.tsx`.

**Dlaczego widok „nie znaleziono” nie zawsze oznacza HTTP 404 w odpowiedzi strumieniowej?** Status i nagłówki są
wysyłane razem z pierwszym fragmentem odpowiedzi. Jeśli `notFound()` zostanie wywołane, gdy część strony (np.
szkielet z `loading.tsx`) już została wysłana, status 200 jest już ustalony — Next.js pokazuje widok 404 i dodaje
`<meta name="robots" content="noindex">`. Nieznany URL bez dopasowanej trasy daje prawdziwe 404 (sprawdzone).

## Rozszerzenia

### Read-only API — `GET /api/products`

| Parametr | Wartości | Domyślnie |
| --- | --- | --- |
| `type` | `cpu`, `gpu`, `ram`, `disk` | wszystkie kategorie |
| `stock` | `all`, `available`, `unavailable` | `all` |
| `sort` | `name`, `newest` | `name` |

- Walidacja w `lib/products/criteria.ts`: nieznany parametr, parametr powtórzony lub niepoprawna wartość (także
  pusta i inna wielkość liter, np. `CPU`) → **400** `{ "error": "Invalid query parameters", "details": [...] }`.
- Poprawne zapytanie → **200** z tablicą produktów; poprawne zapytanie bez wyników → **200 `[]`** (repozytorium
  zwraca `[]`, co sprawdzają testy).
- Awaria repozytorium → **500** z ogólnym komunikatem; szczegóły tylko w logu serwera.
- Strona `/product-list` i Route Handler korzystają z tego samego `productRepository`; strona nie wysyła żądania
  HTTP do własnego API.

### Ładowanie

`app/product-list/loading.tsx` + kontrolowane opóźnienie asynchronicznego odczytu w repozytorium:

```bash
PRODUCT_REPOSITORY_DELAY_MS=2000 npm run start     # PowerShell: $env:PRODUCT_REPOSITORY_DELAY_MS=2000; npm run start
```

Pomiary `curl` dla `/product-list` przy opóźnieniu 2000 ms:

| Tryb | Pierwszy bajt (TTFB) | Całość |
| --- | --- | --- |
| produkcja (`next start`) | 0,06–0,13 s | ~2,15 s |
| development, pierwsze wejście | ~10,3 s | ~14,1 s |
| development, kolejne wejścia | ~0,11–0,13 s | ~4,3 s |

- W produkcji szkielet z `loading.tsx` przychodzi natychmiast, a katalog dociera strumieniowo po ~2 s. Przy
  nawigacji przez `Link` szkielet dynamicznej trasy jest prefetchowany, więc stan ładowania pojawia się od razu.
- W developmencie pierwsze wejście czeka na kompilację trasy (log: `next.js: 6.4s`), więc stan ładowania nie
  pojawia się wcześniej niż po kompilacji. Kolejne żądania też są wolniejsze niż w produkcji (~4,3 s przy 2 s
  opóźnienia). Sprawdziłem tymczasowym logiem, że repozytorium jest wywoływane raz na żądanie — nadmiar to narzut
  niezoptymalizowanego renderowania w trybie dev. Prefetch w developmencie nie działa.

### Eksperyment z layoutem

W stopce (root layout) jest licznik `LayoutStateDemo` (`useState`, komponent klienta).

- Nawigacja przez `Link` (np. Start → Katalog → Koszyk): wartość licznika zostaje. Root layout nie jest
  odmontowywany; React podmienia tylko segment strony (`children`).
- Pełne przeładowanie (F5 lub wpisanie adresu w pasku): licznik wraca do 0. Przeglądarka ładuje nowy dokument,
  powstaje nowe drzewo React, a stan istniał tylko w pamięci poprzedniego.
- Wniosek: stan w layoucie przetrwa nawigację po stronie klienta, ale nie jest trwały — do trwałego stanu (np.
  koszyka) potrzebne jest przechowywanie po stronie serwera lub w przeglądarce.

## Dostępność i wygląd

`lang="pl"`, metadane z szablonem tytułu, jeden `h1` na stronę, `nav` z `aria-label`, `aria-current="page"` w
nawigacji, link „Przejdź do treści”, widoczny `:focus-visible`, przyciski jako `<button>` z `aria-expanded`,
komunikaty stanu z `role="status"`/`role="alert"`, siatka kart i nagłówek zawijają się na małym ekranie.
Style: `app/globals.css` + CSS Module dla kart produktów, kontrast tekstu co najmniej 4,5:1.

## Grafiki i źródła

- `public/images/products/{cpu,gpu,ram,disk}.webp` — własne grafiki zastępcze generowane skryptem
  `scripts/generate-images.mjs` (autor projektu); do dowolnego użytku w projekcie. Używane przez wszystkie
  produkty, dla których nie ma prawdziwej grafiki (RAM, dyski, karty GeForce i Arc).
- Prawdziwe grafiki z Wikimedia Commons, przeskalowane do 400×400 px i zapisane jako WebP (zdjęcia przycięte lub
  wpasowane w kwadrat na białym tle — to jedyne zmiany). Generator przypisuje grafikę według modelu
  (`MODEL_IMAGES`) albo marki (`BRAND_IMAGES`); test sprawdza, że każdy URL `image` wskazuje istniejący plik.

| Plik w `public/images/products/` | Produkty (`id`) | Źródło (Wikimedia Commons) | Autor | Licencja |
| --- | --- | --- | --- | --- |
| `amd-ryzen-5-7600.webp` | 1, 25, 49, 61, 89 | [AMD Ryzen 5 7600 top IMGP6773 smial wp.jpg](https://commons.wikimedia.org/wiki/File:AMD_Ryzen_5_7600_top_IMGP6773_smial_wp.jpg) | Smial | [Free Art License 1.3](https://artlibre.org/licence/lal/en/) |
| `amd-ryzen-9-7900x.webp` | 21, 37, 45, 53, 57, 65, 77, 81 | [AMD Ryzen 9 7900X.jpg](https://commons.wikimedia.org/wiki/File:AMD_Ryzen_9_7900X.jpg) | CristoCalis | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `amd-ryzen-9-5900x.webp` | 13, 41, 73 | [AMD Ryzen 9 5900X by BugWarp 02.jpg](https://commons.wikimedia.org/wiki/File:AMD_Ryzen_9_5900X_by_BugWarp_02.jpg) | BugWarp | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `amd-ryzen-9-9950x.webp` | 9, 33, 69, 93, 97 | [AMD Ryzen 9 9950X 2.jpg](https://commons.wikimedia.org/wiki/File:AMD_Ryzen_9_9950X_2.jpg) | 4300streetcar | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `amd-radeon-graphics.webp` | 9 kart Radeon RX (22, 26, 30, …) | [AMD Graphics Radeon Graphics Logo 2011.png](https://commons.wikimedia.org/wiki/File:AMD_Graphics_Radeon_Graphics_Logo_2011.png) | AMD (przesłał Sygle) | domena publiczna |
| `intel-core-ultra-5.webp` | 5, 29, 85 | [Intel-Core-Ultra-5-Badge-2023.png](https://commons.wikimedia.org/wiki/File:Intel-Core-Ultra-5-Badge-2023.png) | Intel Corporation | domena publiczna (`PD-textlogo`) |
| `intel-core-ultra-7.webp` | 17 | [Intel-Core-Ultra-7-Badge-2023.png](https://commons.wikimedia.org/wiki/File:Intel-Core-Ultra-7-Badge-2023.png) | Intel Corporation | domena publiczna (`PD-textlogo`) |

- Zgodność pobranych plików z plikami Commons sprawdziłem, porównując miniatury (skala szarości 32×32) przez API
  Commons; licencje odczytane z metadanych plików (`extmetadata`).
- Warunki licencji: CC BY 4.0, CC BY-SA 4.0 i Free Art License wymagają podania autora, licencji i źródła (tabela
  wyżej) oraz zaznaczenia zmian (skalowanie, kadrowanie, WebP). CC BY-SA i Free Art License są „copyleft”:
  przeskalowane wersje tych dwóch zdjęć udostępniam na tej samej licencji. CC0 i domena publiczna nie wymagają
  uznania autorstwa — podaję je dla porządku.
- Znaki towarowe: „AMD”, „Ryzen”, „Radeon”, „Intel”, „Intel Core” i odznaki pozostają znakami towarowymi AMD i Intel
  Corporation. Status domeny publicznej dotyczy prawa autorskiego, nie prawa do znaku — używam ich wyłącznie do
  identyfikacji sprzedawanych modeli w niekomercyjnym projekcie dydaktycznym, bez sugerowania powiązania z firmami.
- Nie dodałem logo NVIDIA GeForce RTX i zdjęcia modułu ADATA DDR5 — nie znalazłem ich na Wikimedia Commons, więc nie
  mogę podać źródła ani licencji. Logo AMD Ryzen (domena publiczna) okazało się zbędne, bo każdy model Ryzen ma
  własne zdjęcie.
- Odznaki Intel: `PD-textlogo` oznacza, że logo złożone tylko z tekstu i prostych kształtów nie osiąga progu
  oryginalności; oryginały pochodzą z intel.com (wg opisu plików), pobrano miniatury 960×960 px.
- `Image` ma `width`/`height` 96 i `alt` z `lib/products/images.ts`: dla zdjęć i logo opis z nazwą modelu lub marki
  (np. „Zdjęcie procesora AMD Ryzen 9 7900X”, „Logo AMD Radeon Graphics”), dla grafik zastępczych kategoria.
- Dokumentacja Next.js 16 (lokalnie w `node_modules/next/dist/docs`): Project Structure, Layouts and Pages,
  Linking and Navigating, Server and Client Components, Fetching Data, Error Handling, `error.js` (`retry()`),
  `not-found.js`, `loading.js`, `connection`, Route Handlers, Image, public folder; create-next-app; ESLint CLI.
- Node.js 24: `Buffer.compare`, `String.prototype.normalize`, `String.prototype.isWellFormed`.
- Vitest (vitest.dev), pakiet `server-only` (npm), algorytm PRNG mulberry32.

## Ograniczenia

- JSON jest tylko do odczytu i trzymany w pamięci procesu; zmiana pliku wymaga restartu serwera. Brak trwałości
  i spójności między procesami — to zadanie bazy w Lab 08.
- Katalog renderuje wszystkie 100 produktów bez paginacji; filtry w interfejsie i szczegóły produktu w Lab 07.
- `error.tsx` istnieje tylko w sekcji katalogu; błąd w layoucie katalogu lub root layoucie nie ma własnej granicy.
- Prawdziwe grafiki mają wszystkie procesory i karty Radeon; RAM, dyski oraz karty GeForce i Arc używają wspólnej
  grafiki zastępczej kategorii. Karty Radeon pokazują logo marki (z 2011 r.), nie zdjęcie konkretnego modelu.
  Odznaka Intel Core 7 nie została dodana, bo w danych nie ma modelu z tej serii.
- Na Windows uruchamiaj polecenia ze ścieżki z wielką literą dysku (`D:\...`). Gdy terminal startuje w `d:\...`,
  Vitest 5 ładuje dwie kopie modułu i każdy plik testów kończy się błędem
  `Cannot read properties of undefined (reading 'config')` — to problem środowiska, nie kodu (po `cd D:\...` testy
  przechodzą).
- `npm audit` zgłasza 8 problemów, w tym krytyczne dla `next` 16.0.0–16.4.0 (RCE w optymalizacji obrazów SVG,
  RCE w `use cache`, DoS w Server Actions; poprawka w 16.4.6). Wersję 16.3.8 pozostawiłem, bo przypina ją
  prowadzący dla grupy. Aplikacja nie używa obrazów SVG w `Image`, `use cache` ani Server Actions; przed
  wdrożeniem publicznym należy zaktualizować Next.js.
