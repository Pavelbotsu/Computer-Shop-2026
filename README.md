# Computer Shop 2026 — Lab 06–07

Autor: **Pavlo Botsula**, grupa **14K1 K01**
Programowanie BackEnd, Katedra Informatyki Stosowanej M-7, Politechnika Krakowska

Lab 06: routing App Router, wspólny layout, repozytorium produktów po stronie serwera z walidacją danych oraz
rozróżnienie pustego wyniku, nieznanego adresu i awarii.
Lab 07 (gałąź `lab07`): strona szczegółów produktu z walidacją ID, katalog z filtrami i sortowaniem w adresie,
wyróżnienie aktywnej sekcji — opis w sekcji [Lab 07](#lab-07--trasy-dynamiczne-i-filtry).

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

Dokładne wersje zależności przypina `package-lock.json`. Bez React Compiler i bez Cache Components. Tailwind CSS
4.3.5 (+ `@tailwindcss/postcss` 4.3.5, `postcss` 8.5.33) dodany w Lab 07 jako rozszerzenie.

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
| `/product-list` | katalog z filtrami `type`, `stock`, `sort` w adresie (Lab 07) | dynamiczne (`searchParams`) |
| `/product-list/[id]` | szczegóły produktu; zły/nieznany ID → widok braku produktu (Lab 07) | dynamiczne |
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
    layout.tsx               layout sekcji katalogu (okruszki + nota o cenach), wspólny dla listy i szczegółów
    page.tsx                 Server Component: searchParams → kryteria → repozytorium
    loading.tsx              stan ładowania katalogu
    error.tsx                granica błędu katalogu (Client Component, retry())
    [id]/page.tsx            szczegóły produktu + generateMetadata (Lab 07)
    [id]/not-found.tsx       widok braku produktu z linkiem do katalogu (Lab 07)
    [id]/error.tsx           granica błędu szczegółów (Lab 07)
    [id]/loading.tsx         stan ładowania szczegółów (Lab 07)
  api/products/route.ts      GET /api/products (rozszerzenie)
components/
  SiteHeader.tsx, SiteFooter.tsx         serwerowe
  NavLink.tsx                            klient: usePathname() → aria-current i klasa .active
  products/CatalogFilters.tsx            serwerowy formularz GET (next/form) filtrów katalogu (Lab 07)
  LayoutStateDemo.tsx                    klient: licznik w layoucie (rozszerzenie)
  products/ProductList.tsx, ProductCard.tsx   serwerowe
  products/DescriptionToggle.tsx         klient: rozwijanie opisu (dostaje tylko jeden string)
lib/
  site.ts, format.ts                     stałe projektu, formatowanie ceny (grosze → zł) i daty (UTC)
  navigation.ts                          linkState(): dopasowanie aktywnego linku do ścieżki (Lab 07)
  products/catalog-params.ts             searchParams katalogu → ustawienia, komunikaty, kryteria (Lab 07)
  products/product-id.ts                 walidacja ID z adresu /product-list/[id] (Lab 07)
  products/images.ts                     teksty alt grafik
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

## Lab 07 — trasy dynamiczne i filtry

Gałąź `lab07` utworzona z `lab06` (lokalny `main` nie zawierał jeszcze scalonego Lab 06). Środowisko i wersje bez
zmian względem Lab 06 (tabela [Wersje](#wersje)); dane, kontrakt repozytorium i walidator zachowane.

### Kontrakt URL katalogu `/product-list`

| Parametr | Dozwolone wartości | Brak parametru |
| --- | --- | --- |
| `type` | `all`, `cpu`, `gpu`, `ram`, `disk` | `all` — wszystkie kategorie |
| `stock` | `all`, `available` (`amount > 0`), `unavailable` (`amount = 0`) | `all` |
| `sort` | `name` — klucz nazwy rosnąco (UTF-8, Lab 06); `newest` — data malejąco | `name` |

- Wszystkie trzy kryteria działają łącznie. Remisy w obu sortowaniach: `id` rosnąco (jak w Lab 06).
- Nieznana (także inna wielkość liter, np. `GPU`), pusta lub **powtórzona** wartość rozpoznanego parametru →
  wartość domyślna tego parametru + komunikat „Pominięto błędne ustawienie …”. Pozostałe poprawne kryteria zostają.
- Nieznane nazwy parametrów (np. `page`, `utm_source`) są ignorowane bez komunikatu.
- Pusty wynik to zwykły stan: komunikat „Brak produktów spełniających wybrane kryteria.” i link „Wyczyść filtry”.

Przykładowe adresy (dla danych z ziarnem 1401):

| Adres | Wynik |
| --- | --- |
| `/product-list` | 100 produktów, po nazwie |
| `/product-list?type=gpu&stock=available&sort=newest` | 22 dostępne karty graficzne, od najnowszych |
| `/product-list?type=disk&stock=unavailable` | 10 niedostępnych dysków |
| `/product-list?type=cpu&stock=unavailable` | pusta lista (wszystkie procesory są dostępne) |
| `/product-list?type=gpu&type=cpu&sort=newest` | wszystkie kategorie od najnowszych + komunikat o filtrze kategorii |
| `/product-list?type=psu&stock=&sort=price&foo=1` | ustawienia domyślne + 3 komunikaty; `foo` zignorowane |

Implementacja:

- `app/product-list/page.tsx` (Server Component) robi `await searchParams` — zwykły obiekt
  `Record<string, string | string[] | undefined>`, nie `URLSearchParams`. `parseCatalogSearchParams()`
  (`lib/products/catalog-params.ts`, czyste funkcje) zamienia go na pełne ustawienia + listę problemów,
  `toProductCriteria()` na typowane `ProductCriteria` (`all` → brak filtra). Repozytorium nigdy nie dostaje
  surowego obiektu z adresu.
- Kontrolki: `components/products/CatalogFilters.tsx` — komponent serwerowy z `<Form action="/product-list">` z
  `next/form` (formularz GET, trzy `<select>` z etykietami, przycisk „Zastosuj” i link „Wyczyść filtry” →
  `/product-list`). Ustawienia stosuje się jawnie przyciskiem, a formularz zawsze wysyła wszystkie trzy pola, więc
  zmiana jednego filtra zachowuje pozostałe. Bez JavaScriptu działa jak zwykły formularz GET.
- `<Form>` wykonuje nawigację klientową z **`push`** (domyślnie): każde zatwierdzenie to nowy wpis historii, więc
  Wstecz/Dalej przywracają poprzednie filtry. `replace` nie jest używane — zatwierdzenie filtra to świadoma decyzja
  użytkownika, którą powinien móc cofnąć.
- Stan nie żyje w `useState`: kontrolki mają `defaultValue` z ustawień odczytanych z URL, a formularz ma `key`
  zależny od tych ustawień, więc po Wstecz/Dalej React montuje go ponownie i kontrolki zgadzają się z adresem.
  `useSearchParams` nie jest potrzebne (brak klientowego odczytu adresu), więc nie ma też granicy `Suspense` dla
  tego hooka.
- Strona nie wywołuje już `connection()` — odczyt `searchParams` sam w sobie czyni ją dynamiczną (ƒ w `build`).

### Szczegóły produktu `/product-list/[id]`

- Każdy produkt w katalogu linkuje (`Link`) do `/product-list/<id>`. Strona pokazuje nazwę, kod, kategorię, opis,
  cenę w zł, stan magazynowy, datę (UTC) i obraz (`Image` 400×400 z `sizes` i `alt`).
- `parseProductId()` (`lib/products/product-id.ts`) sprawdza **całą** wartość tekstową: `^[1-9][0-9]*$` (cyfry
  dziesiętne, bez znaku i zer wiodących), potem `Number.isSafeInteger` i zakres 1…2147483647 — **przed** odczytem
  repozytorium. `parseInt("12abc")` dałoby 12, dlatego nie jest używane.
- Zły format, przekroczenie zakresu i `null` z repozytorium → `notFound()` → `app/product-list/[id]/not-found.tsx`
  („Nie znaleziono produktu” + link do katalogu). Awaria repozytorium nie jest zamieniana na `null` —
  rzucony wyjątek obsługuje `app/product-list/[id]/error.tsx` („Nie udało się wczytać produktu”, `retry()`).
- Produkt z `amount = 0` istnieje i ma zwykłą stronę („niedostępny — 0 szt.”).
- `generateMetadata` korzysta z tej samej funkcji `loadProduct`, opakowanej w `cache()` z React — w jednym
  żądaniu repozytorium jest czytane raz dla metadanych i strony. Tytuł: nazwa produktu; dla braku produktu
  „Nie znaleziono produktu”.
- Własne `loading.tsx` szczegółów — bez niego podczas przejścia na produkt widać było stan ładowania katalogu.

### Nawigacja

- `NavLink` (mały komponent klienta, `usePathname`) korzysta z `linkState()` (`lib/navigation.ts`): `/` tylko
  dokładnie; inne linki na granicy segmentu — `/product-list` i `/product-list/7` tak, `/product-listing` nie.
- Dokładne dopasowanie → `aria-current="page"` (tło); strona wewnątrz sekcji, np. produkt →
  `aria-current="true"` (tło + podkreślenie). Wyróżnienie jest widoczne bez najechania myszą; fokus — obramowanie
  3 px (`:focus-visible`). Ten sam `NavLink` służy w okruszkach katalogu.
- Strona produktu ma link „← Wróć do katalogu” (oraz okruszek „Katalog”) — powrót działa także przy wejściu
  bezpośrednim, bez historii przeglądarki.

### Testy (Lab 07)

- `tests/catalog-params.test.ts` — poprawna kombinacja, brak wartości, wartości domyślne podane jawnie, nieznana
  wartość, wielkość liter, pusty tekst, powtórzony klucz (także z równymi wartościami), kilka błędów naraz,
  ignorowanie nieznanych nazw, brak mutacji wejścia, `toProductCriteria`, `catalogHref`, treść komunikatu.
- `tests/product-id.test.ts` — poprawne ID (1, 2147483647) i odrzucane: `abc`, `12abc`, `0`, `-1`, `+1`, `01`,
  `1.0`, `1e3`, spacje, pusty tekst, `0x10`, `2147483648`, liczby poza bezpiecznym zakresem, cyfry arabskie.
- `tests/navigation.test.ts` — dopasowanie aktywnej sekcji.
- Zapytania repozytorium bez mutowania wejścia — testy z Lab 06 (`tests/query.test.ts`), `null` dla nieznanego ID.
- Dane: wszystkie procesory dostępne (kombinacja bez wyników).

### Wynik sprawdzeń (Lab 07, 2026-11-17, Windows 11, Node 24.1.0, npm 11.6.2)

| Krok | Wynik |
| --- | --- |
| `npm ci` | OK (po zatrzymaniu pozostawionego procesu `next start`, który blokował plik `next-swc…node`) |
| `npm run lint` | OK, bez błędów i ostrzeżeń |
| `npm run test` | OK — 9 plików, 110 testów |
| `npm run build` | OK; `/product-list`, `/catalog/[[...slug]]`, `/product-list/[id]/image` dynamiczne (ƒ), `/product-list/[id]` SSG (●, 10 ścieżek) |
| `npm run start` | `/`, `/product-list`, `/basket`, `/order-history`, `/about`, `/catalog` → 200; `/nope` → 404; API: `?type=cpu&stock=unavailable` → 200 `[]`, `?type=psu` → 400 |

Na Windows polecenia uruchamiam ze ścieżki `D:\…` (patrz ograniczenia Lab 06 — Vitest i mała litera dysku).

### Scenariusze odbioru (wersja produkcyjna, `npm run start`)

Sprawdzone `curl` i przeglądarką Microsoft Edge sterowaną skryptem (`playwright-core`, poza repozytorium).

| Scenariusz | Wynik |
| --- | --- |
| Produkt dostępny (`/product-list/5`) i ze stanem zero (`/product-list/2`) | obie strony działają; np. id 1: kod `9MB74V001M`, „927,00 zł”, data „27 stycznia 2025 00:35 UTC” |
| Błędny/nieistniejący `id`: `abc`, `12abc`, `0`, `-1`, `01`, `2147483648`, `9007199254740993`, `99999999999999999999`, `101`, `2147483647` | widok „Nie znaleziono produktu”, tytuł „Nie znaleziono produktu”, `<meta name="robots" content="noindex">` |
| Filtry i sortowanie łącznie | każdy wynik spełnia wszystkie kryteria, kolejność zgodna z regułą, kontrolki = adres |
| Pusty wynik i błędne parametry | `?type=cpu&stock=unavailable` → pusta lista + „Wyczyść filtry”; błędne parametry → domyślne + komunikaty |
| Link, odświeżenie, Wstecz i Dalej | „Zastosuj” → nowy URL; zmiana samej kategorii zachowuje `stock` i `sort`; Wstecz z produktu i między filtrami oraz Dalej przywracają URL, kontrolki i wynik; odświeżenie i nowa karta z skopiowanym URL dają ten sam widok; „Katalog” ma `aria-current="page"` na liście i `"true"` na produkcie |
| Awaria szczegółów i metadanych | patrz niżej — widok błędu, nie braku produktu; brak treści wyjątku w przeglądarce |

### Kontrolowana awaria szczegółów i `generateMetadata`

Wymuszenie dodawane tymczasowo w `app/product-list/[id]/page.tsx`, build produkcyjny, wejście na
`/product-list/5`, potem usunięcie wymuszenia i ponowny build.

| Wariant | Log serwera | Widok w przeglądarce |
| --- | --- | --- |
| A: `Promise.reject(new Error("Forced details failure (secret-detail-XYZ)"))` w komponencie strony | `⨯ Error: Forced details failure (secret-detail-XYZ)`, `digest: '1787501380'` | „Nie udało się wczytać produktu”, kod zgłoszenia, „Spróbuj ponownie”; tytuł produktu (metadane się udały); brak widoku braku produktu |
| B: ten sam wyjątek w `generateMetadata` | `⨯ Error: Forced metadata failure (secret-detail-XYZ)`, `digest: '3024179168'` | ten sam widok błędu z `[id]/error.tsx`, pusty tytuł; brak widoku braku produktu |

W obu wariantach tekst `secret-detail` nie wystąpił ani w odpowiedzi HTTP, ani w DOM — tylko w logu serwera.
Status HTTP: 200, bo `loading.tsx` tworzy granicę Suspense i szkielet jest wysyłany strumieniowo przed błędem.

### Wejście bezpośrednie a przejście przez `Link` (narzędzia sieciowe)

- Wejście bezpośrednie `/product-list/5`: `GET /product-list/5` → `text/html` (cały dokument), potem prefetch
  widocznych linków jako `?_rsc=…` (`text/x-component`).
- W katalogu widoczne linki produktów są prefetchowane (`next-router-prefetch: 1`, w tym `/_tree` segmentów) —
  dla trasy dynamicznej tylko do granicy `loading.tsx`. Kliknięcie: jedno żądanie
  `GET /product-list/43?_rsc=…` (`rsc: 1`, `text/x-component`) — payload RSC zamiast nowego HTML, układ zostaje.
- Nieznany ID (`/product-list/999`): widok braku produktu, ale **HTTP 200**. Szkielet z `loading.tsx` jest wysłany
  zanim `notFound()` zostanie wywołane, więc nagłówka nie można zmienić; Next.js przesyła znacznik
  `NEXT_HTTP_ERROR_FALLBACK;404`, renderuje `not-found.tsx` i dodaje `noindex`. Nieznany URL bez dopasowanej trasy
  (np. `/nope`) daje prawdziwe 404.

### Odpowiedzi na pytania (Lab 07)

**Błędny format ID, brak produktu i awaria — czym się różnią?** Błędny format (`12abc`, `01`, `0`) to błąd
klienta wykryty przed odczytem danych — repozytorium nie jest pytane. Brak produktu to poprawny ID, dla którego
repozytorium zwraca `null`. Oba przypadki dają widok „nie znaleziono” (`notFound()`). Awaria to odrzucona
Promise repozytorium — nieoczekiwany błąd serwera, logowany i pokazywany przez `error.tsx` z możliwością
ponowienia; nie wolno go udawać brakiem produktu, bo ukryłby problem i dał nieprawdziwą informację.

**Dlaczego folder `[id]` nie oznacza, że strona zawsze renderuje się przy żądaniu?** Segment dynamiczny określa
tylko, że część adresu jest parametrem. To, czy strona jest prerenderowana, zależy od `generateStaticParams`
(może zbudować wybrane ID w czasie `build`), od `dynamicParams` i od użycia dynamicznych API (`searchParams`,
`cookies`, `connection` itd.). Bez `generateStaticParams` Next 16.3 renderuje `/product-list/[id]` przy żądaniu (ƒ).

**Gdzie wykonują się odczyt danych i walidacja?** Na serwerze: `parseProductId`, `parseCatalogSearchParams` i
repozytorium działają w Server Components (`page.tsx`, `generateMetadata`). Do przeglądarki trafia wynik
renderowania; `repository.ts` ma `import "server-only"`.

**Dlaczego walidujemy adres mimo kontrolek?** Adres można wpisać, skopiować, zmienić ręcznie albo dostać z
zewnętrznego linku — kontrolki ograniczają tylko jeden sposób jego tworzenia. Serwer nie może ufać danym
wejściowym.

**Co się stanie po przesłaniu tego samego klucza dwa razy?** `searchParams` zawiera wtedy tablicę (`type:
["gpu","cpu"]`). Nie zgadujemy, która wartość jest właściwa: parametr dostaje wartość domyślną, użytkownik widzi
komunikat, pozostałe parametry działają.

**Dlaczego filtr w `useState` nie odtwarza widoku z udostępnionego linku?** Stan komponentu istnieje tylko w
pamięci jednej karty przeglądarki; nie ma go w URL, więc nowa karta, odświeżenie albo inna osoba zaczynają od
wartości początkowej. Serwer też go nie zna, więc nie może wyrenderować przefiltrowanej listy.

**Co zachowuje nawigacja przez `Link`, a co pełne przeładowanie?** `Link` podmienia tylko zmieniony segment:
layouty i stan ich komponentów klienta (np. licznik w stopce, okruszki) zostają, pobierany jest payload RSC.
Pełne przeładowanie pobiera nowy dokument HTML i buduje drzewo React od nowa — stan komponentów znika, zostaje
tylko to, co jest w URL.

**Dlaczego komponent z `use client` może dostać początkowy HTML z serwera?** Komponenty klienta też są renderowane
na serwerze (SSR) do HTML; w przeglądarce przechodzą hydratację i dopiero wtedy obsługują zdarzenia. `use client`
wyznacza granicę bundla, a nie miejsce pierwszego renderowania. `NavLink` z `usePathname` daje więc od razu
poprawne `aria-current` w HTML.

**Czy wyróżnienie sekcji wymaga pobrania katalogu do przeglądarki?** Nie. `NavLink` dostaje tylko `href` i etykietę,
a ścieżkę czyta z routera (`usePathname`). Dane produktów zostają na serwerze.

### Rozszerzenia (Lab 07)

#### Trasy równoległe — panel „Polecane”

- Cel: panel trzech polecanych produktów obok katalogu i szczegółów, renderowany niezależnie od strony.
- `app/product-list/@featured/page.tsx` (dla `/product-list`) i `@featured/default.tsx` (dla
  `/product-list/[id]` i podstron) renderują `FeaturedPanel` — komponent serwerowy czytający to samo repozytorium;
  każda pozycja ma miniaturę (`Image` 56×56, `alt` z `productImageAlt`) obok nazwy, kategorii i ceny.
  `app/product-list/layout.tsx` dostaje slot jako prop `featured` i układa go w kolumnie obok `children`
  (na ekranie < 52rem pod treścią). `@featured/error.tsx` — awaria panelu nie zabiera katalogu.
- Reguła wyboru (`lib/products/featured.ts`): `getProducts({ stock: "available", sort: "newest" })` i pierwsze 3 —
  najnowsze dostępne, remisy `id` rosnąco. Dla danych z ziarnem 1401: id 5, 97, 30. Test sprawdza regułę,
  remisy, brak mutacji i powtarzalność na danych projektu.
- **Slot `@folder` a segment URL:** `@featured` nie jest częścią adresu — nie ma URL `/product-list/@featured`;
  to nazwany „otwór” w layoucie, wypełniany równolegle z `children` dla tego samego URL. Folder bez `@`
  (np. `[id]`) tworzy segment ścieżki.
- **`default.tsx`:** przy nawigacji klientowej Next.js zachowuje poprzednią zawartość slotu, ale po wejściu
  bezpośrednim lub odświeżeniu `/product-list/52` nie zna aktywnego stanu `@featured` i renderuje `default.tsx`.
  Bez niego Next 16.3.8 nie buduje projektu: „Missing required default.js file for parallel route at
  /product-list/@featured” (sprawdzone). `children` nie potrzebuje `default.tsx`, bo każdy URL tej sekcji
  (`/product-list`, `/product-list/[id]`, `/product-list/[id]/image`) ma własną stronę w `children`.
- Sprawdzone w produkcji (Edge): ten sam panel na liście, po przejściu `Link` do produktu, po odświeżeniu i przy
  wejściu bezpośrednim (200); kliknięcie w panelu prowadzi do produktu; na 375 px panel jest pod katalogiem,
  bez przewijania w poziomie.

#### Modal obrazu — Intercepting Routes + slot `@modal`

- Cel: kliknięcie obrazu na stronie produktu otwiera powiększenie w modalu, a ten sam URL
  `/product-list/<id>/image` otwarty bezpośrednio lub odświeżony pokazuje pełną stronę obrazu.
- Pliki: `app/product-list/[id]/image/page.tsx` (pełna strona), `app/product-list/@modal/(.)[id]/image/page.tsx`
  (przechwycona trasa → `components/ImageModal.tsx`), `@modal/default.tsx`, `@modal/page.tsx` i
  `@modal/[...catchAll]/page.tsx` (puste stany slotu). Wspólny odczyt: `lib/products/load-product.ts`
  (`server-only`, `cache()`), duży obraz: `ProductImageLarge` (`Image` 800×800, `sizes`).
- Poziom `(.)`: `@modal` leży w `app/product-list/`, a slot nie jest segmentem, więc `(.)[id]/image` oznacza
  `/product-list/[id]/image` — ten sam poziom segmentów co `children` layoutu katalogu.
- Modal: natywny `<dialog>` z `showModal()` — strona pod spodem jest nieaktywna (inert), Escape zamyka, fokus
  trafia na „Zamknij”. Zamknięcie (przycisk, Escape, kliknięcie tła) = `router.back()`, więc URL wraca do produktu.
  Przy otwarciu komponent zapamiętuje element z fokusem (link „Powiększ obraz”) i przywraca na nim fokus przy
  odmontowaniu.
- Pusty slot po wyjściu: `default.tsx` działa tylko przy twardej nawigacji. Przy nawigacji klientowej slot
  zachowałby modal, dlatego `@modal/page.tsx` (dla `/product-list`) i `@modal/[...catchAll]/page.tsx` (dla
  głębszych adresów) zwracają `null`. Przechwycona trasa `(.)[id]/image` ma pierwszeństwo przed catch-all.
- Sprawdzone w produkcji (Edge, klawiatura i mysz):

| Akcja | Wynik |
| --- | --- |
| fokus na obrazie + Enter | URL `/product-list/5/image`, modal otwarty, fokus na „Zamknij”, pod spodem strona produktu |
| Escape / „Zamknij” / kliknięcie tła / Wstecz | modal zamknięty, URL `/product-list/5`, fokus wraca na „Powiększ obraz: …” |
| Dalej po zamknięciu | modal otwiera się ponownie |
| odświeżenie na `/product-list/5/image`, wejście bezpośrednie `/product-list/97/image` | pełna strona obrazu (200, tytuł „Obraz: …”), bez modalu |
| przejście linkiem do `/product-list` z adresu modalu | pusty slot, modal nie wraca |
| `/product-list/abc/image`, `/product-list/1/2/3` | widok „nie znaleziono” (status 200 — streaming) |

- Tab z jedynego przycisku w modalu przechodzi do interfejsu przeglądarki — tak działa natywny `<dialog>`;
  elementy strony pod modalem nie dostają fokusu.
- Prawdziwe zdjęcia i odznaki zapisałem ponownie w 800×800 px (z tych samych plików z Commons), aby powiększenie
  było ostre; grafiki zastępcze i logo Radeon zostały w 400 px.

#### Segmenty wieloczęściowe — `/catalog/[[...slug]]`

- Cel: osobna sekcja `/catalog` (link „Kategorie” w nawigacji) z adresami kategoria → produkt, bez zmiany
  podstawowego `/product-list/[id]`. Plik: `app/catalog/[[...slug]]/page.tsx`, walidacja segmentów:
  `parseCatalogPath()` w `lib/products/catalog-path.ts` (testy w `tests/catalog-path.test.ts`).

| Adres | `params.slug` | Wynik |
| --- | --- | --- |
| `/catalog` | `undefined` | lista kategorii z liczbą produktów (200) |
| `/catalog/gpu` | `["gpu"]` | produkty kategorii, po nazwie (200) |
| `/catalog/cpu/5` | `["cpu","5"]` | produkt 5 (jest procesorem) + link do pełnych szczegółów (200) |
| `/catalog/ram/5` | `["ram","5"]` | **404** — produkt istnieje, ale nie należy do kategorii `ram` |
| `/catalog/psu`, `/catalog/GPU` | — | 404 — nieznana kategoria (wielkość liter ma znaczenie) |
| `/catalog/cpu/abc`, `/catalog/cpu/5/x` | — | 404 — zły ID / za dużo segmentów (dozwolone 0–2) |

- **`[...slug]` a `[[...slug]]`:** oba łapią dowolną liczbę segmentów jako tablicę. `[...slug]` wymaga co najmniej
  jednego — sprawdzone tymczasową zmianą nazwy folderu: `/catalog` → **404**, `/catalog/gpu` → 200.
  `[[...slug]]` (opcjonalny) obsługuje też samo `/catalog` z `slug === undefined`.
- **Tablica segmentów a parametry zapytania:** segmenty to część ścieżki — hierarchia i tożsamość zasobu
  (`/catalog/gpu/42` = produkt 42 w kategorii gpu), kolejność ma znaczenie, liczbę segmentów trzeba sprawdzić.
  Parametry zapytania (`?type=gpu&sort=newest`) to opcjonalne, niezależne ustawienia widoku tego samego zasobu,
  w dowolnej kolejności. `/catalog?type=gpu` nadal pokazuje listę kategorii — catch-all nie widzi zapytania.
- Tutaj brak produktu daje prawdziwe **HTTP 404**: sekcja `/catalog` nie ma `loading.tsx`, więc odpowiedź nie jest
  strumieniowana przed `notFound()` (inaczej niż `/product-list/[id]`).

#### Prerenderowanie szczegółów — `generateStaticParams`

- Cel: zbudować wybrany zbiór stron produktów już w `next build` i porównać z resztą ID.
- `app/product-list/[id]/page.tsx`: `generateStaticParams()` czyta to samo repozytorium i zwraca ID 1–10;
  `export const dynamicParams = true`.
- Wynik `build`: zamiast `ƒ /product-list/[id]` jest `● /product-list/[id]` z 10 ścieżkami
  (`.next/server/app/product-list/1.html` … `10.html`).

| Żądanie (produkcja) | Status | `x-nextjs-cache` | Czas |
| --- | --- | --- | --- |
| `/product-list/5` (z listy) | 200 | `HIT` od pierwszego żądania | 0,12 s, potem 0,007 s |
| `/product-list/50` (spoza listy), 1. raz | 200 | `MISS` — renderowane przy żądaniu | 0,35 s |
| `/product-list/50`, 2. raz | 200 | `HIT` — zapamiętane jak strona statyczna | 0,006 s |
| `/product-list/abc`, `/101`, `/2147483648` | 200 | `MISS` | widok „Nie znaleziono produktu” |

- `dynamicParams = false` (sprawdzone tymczasowo): `/product-list/5` działa, ale `/product-list/50` i każdy inny ID
  spoza listy daje główny widok „Nie znaleziono strony” — 90 istniejących produktów byłoby niedostępnych.
- **Uzasadnienie `dynamicParams = true` dla Next 16.3.8:** prerenderujemy tylko część produktów, a reszta musi
  działać; w tej wersji bez Cache Components `dynamicParams` jest dostępne (z Cache Components — nie). Dane są
  tylko do odczytu, więc zapamiętanie wyrenderowanej strony nie pokazuje nieaktualnych danych.
- **Przed Lab 08:** po przejściu na bazę dane będą się zmieniać, a strony z cache (`s-maxage=31536000`) by ich
  nie pokazały. Wtedy usuwam `generateStaticParams`/`dynamicParams` albo wymuszam odczyt przy żądaniu
  (`await connection()`), aby `/product-list/[id]` znów było `ƒ`.
- Eksperymenty z wymuszoną awarią (sekcja wyżej) wykonałem przed tym rozszerzeniem, gdy strona renderowała się
  przy żądaniu — błąd w prerenderowanym ID przerwałby `build`, a nie trafił do `error.tsx`.

#### Tailwind CSS 4

- Cel: ostylowanie katalogu i szczegółów narzędziami Tailwind bez zmiany zachowania.
- Instalacja dla istniejącego projektu: `npm install -D tailwindcss@4 @tailwindcss/postcss@4 postcss` →
  **tailwindcss 4.3.5, @tailwindcss/postcss 4.3.5, postcss 8.5.33** (dokładne wersje w `package.json` i
  `package-lock.json`). `postcss.config.mjs` z wtyczką `@tailwindcss/postcss`; w `app/globals.css`
  `@import "tailwindcss";`. Bez `tailwind.config.js`, bez `init -p` i bez dyrektyw `@tailwind` z wersji 3.
- `@theme inline` udostępnia kolory projektu jako klasy (`bg-surface`, `text-muted`, `border-border`,
  `text-ok`, `text-danger`), więc wygląd pozostaje spójny.
- Dotychczasowe style są w `@layer components`, aby klasy narzędziowe (warstwa `utilities`) mogły je nadpisać;
  w `@layer base` przywróciłem odstępy akapitów i list oraz punktory, które zeruje preflight. Preflight zerował
  też `margin` elementu `<dialog>`, przez co modal przestał być wyśrodkowany — przywrócone `margin: auto`
  (wykryte na zrzucie ekranu).
- Na klasy Tailwind przepisane: formularz filtrów (`CatalogFilters`), siatka i lista danych strony produktu,
  przyciski w `[id]/error.tsx`, lista komunikatów w katalogu. Pozostałe style zostały w CSS / CSS Module
  (pełna zamiana nie była wymagana).
- Sprawdzone w produkcji (Edge, 1280 px i 375 px): etykiety `<label for>` przy każdym `<select>`, obramowanie
  fokusu 3 px na kontrolkach, brak przewijania w poziomie, na 375 px pola filtrów i szczegóły produktu w jednej
  kolumnie; lista na `/about` ma punktory, nawigacja nie; pusty wynik i „Wyczyść filtry” bez zmian.

### Ograniczenia (Lab 07)

- Widok braku produktu dla trasy `/product-list/[id]` ma status 200 (streaming przez `loading.tsx`); kod 404
  dostaje tylko nieznany URL bez dopasowanej trasy.
- Kontrolki nie stosują się automatycznie po zmianie — wymagają „Zastosuj” (przewidywalne, jeden wpis historii).
- Adres po „Zastosuj” zawiera wszystkie trzy parametry, także domyślne (`?type=all&stock=all&sort=name`).
- Okruszki nie pokazują nazwy produktu (layout katalogu nie zna `id`).
- Strony produktów są cache'owane po pierwszym renderze (`generateStaticParams` + `dynamicParams`) — poprawne dla
  danych tylko do odczytu, do zmiany przed Lab 08.
- Modal obrazu otwiera się tylko z strony produktu (nie z kart katalogu).
- Dane zmienione względem Lab 06 tylko w jednym miejscu: procesory 1, 21, 53 mają teraz stan > 0 (kombinacja
  bez wyników). Reszta danych (nazwy, ceny, daty, kody) jest identyczna.
- `npm audit`: 8 zgłoszeń (7 moderate, 1 critical w `next` 16.3.8) — bez zmian względem Lab 06; nie aktualizuję
  zależności, bo wersję przypina prowadzący.

## Dane i kontrakt repozytorium

- `data/products.json` tworzy `scripts/generate-products.mjs` (PRNG mulberry32, ziarno 1401). Dwa uruchomienia z
  tym samym ziarnem dają identyczny plik (ten sam SHA-256 `bc5e107d…6fdedd` przy zakończeniach linii LF).
- Zawartość: 4 kategorie po 25 produktów, 17 produktów z `amount = 0` (w kategoriach gpu, ram i disk; od Lab 07
  wszystkie procesory są dostępne, aby `?type=cpu&stock=unavailable` dawało pusty wynik), nazwy z polskimi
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
- Lab 07 (ta sama lokalna dokumentacja 16.3.8): Dynamic Segments (`dynamic-routes.md`), `page.js` (`params`,
  `searchParams`), `notFound`, `generateMetadata`, `<Form>` (`next/form`), `useSearchParams`, `useRouter`,
  `usePathname`, Parallel Routes, `default.js`, Intercepting Routes, `generateStaticParams`, `dynamicParams`;
  Tailwind CSS: „Install Tailwind CSS with Next.js” (tailwindcss.com/docs); MDN: `<dialog>`, `aria-current`.
- Weryfikacja w przeglądarce: `playwright-core` 1.56.1 + zainstalowany Microsoft Edge (skrypty poza repozytorium,
  w katalogu tymczasowym — nie są częścią projektu).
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
