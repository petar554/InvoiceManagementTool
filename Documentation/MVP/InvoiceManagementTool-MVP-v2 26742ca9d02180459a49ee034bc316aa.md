# InvoiceManagementTool-MVP-v2

**Autor:** Petar Burić

## Opis Proizvoda

MVP alata za upravljanje fakturama i finansijskim izvodima dizajniran je za mala i srednja preduzeća (MSP) sa fokusom na sigurnost, jednostavnost i isplativost. Sistem omogućava automatizovano i ručno unošenje dokumenata u centralizovanu bazu podataka, uz naprednu pretragu i filtriranje.

### Ključne funkcionalnosti MVP-a:

1. **Automatsko unošenje dokumenata**:
   - Parsiranje ulaznih i izlaznih faktura, izvoda, ugovora, kao i drugih dokumenata iz email priloga (PDF, docx, XML formati). Da bismo razlikovali vrste dokumenata (fakture, izvode, ugovore) prilikom pohranjivanja u bazu podataka iz email priloga, potrebno je implementirati automatizovanu klasifikaciju dokumenata koristeći kombinaciju analize sadržaja, metapodataka i strukture dokumenata.
   - Automatsko izvlačenje ključnih podataka (broj fakture, datum, iznos, pošiljalac/primalac).
   - Obrada finansijskih izvoda iz PDF dokumenata dobijenih od banaka.
2. **Ručni unos**:
   - Jednostavan web interfejs za unos podataka o fakturama i izvodima.
   - Validacija unosa za osiguravanje tačnosti podataka.
3. **Napredna pretraga i filtriranje**:
   - Pretraga po datumu, iznosu, broju fakture ili ključnim riječima unutar dokumenata.
   - Filtriranje po tipu dokumenta (ulazna/izlazna faktura, finansijski izvodi, ugovori, itd.).
4. **Prikaz dokumenata**:
   - Dokumenti se prikazuju na desnoj strani ekrana nakon filtriranja.
   - Ključni podaci (broj fakture, datum, iznos) označeni su i omogućavaju kopiranje jednim klikom.
   - **Fizička organizacija dokumenata po folderima:**
     - Svi dokumenti klijenta organizovani su u hijerarhijsku strukturu foldera radi lakšeg snalaženja
     - **Fakture/** - Glavni folder za fakture
       - **Ulazne fakture/** - Fakture koje klijent prima (ulazne)
       - **Izlazne fakture/** - Fakture koje klijent izdaje (izlazne)
     - **Izvodi/** - Bankarski izvodi i finansijski izvještaji
     - **Ugovori/** - Ugovori o radu, saradnji i ostali pravni dokumenti
     - Folder struktura se automatski kreira prilikom kreiranja klijenta
     - Korisnici mogu pregledati dokumente po folderima na Client Details stranici
5. **Sigurnost**:
   - Podaci se šifruju tokom prijenosa (TLS/SSL) i pohrane (AES-256 enkripcija).
   - Autentifikacija korisnika putem JWT tokena i dvofaktorska autentifikacija (2FA).
6. **Korisnički interfejs**:
   - Minimalistički, responsivan dizajn sa fokusom na jednostavnost navigacije.
   - Intuitivna kontrolna ploča za pregled dokumenata i osnovnih statistika.

## Preporuke za infrastrukturu

### Baza podataka

- **Rješenje**: Supabase (bazirano na PostgreSQL).
  - **Razlog**: Supabase je open-source platforma koja koristi PostgreSQL kao core bazu, ali dodaje built-in feature-e poput autentifikacije (podržava JWT i 2FA preko OTP/email), storage za dokumente, realtime subscriptions, full-text search i JSONB podršku. Idealno za MVP jer olakšava razvoj bez potrebe za custom setup-om ovih feature-a, što štedi vrijeme i troškove za mala preduzeća. Integrira se lako sa Node.js/Express/React stack-om preko Supabase JS klijenta. Za sigurnost, nudi row-level security, encryption i compliance (GDPR, SOC2). Isplativo: Besplatan tier za do 500MB storage i 2GB transfera, skalabilno na pay-as-you-go (~$25/mjesečno za pro plan sa većim limitima).
  - **Poređenje sa plain PostgreSQL na DigitalOcean**: Plain PostgreSQL zahtijeva ručni setup auth (npr. sa Auth0), storage (npr. Spaces), realtime (npr. WebSockets) i drugih feature-a, što povećava kompleksnost i troškove razvoja. Supabase je "Firebase-like" sa Postgresom, pa je lakši za MVP, ali manje fleksibilan za custom ekstenzije. Ima smisla izabrati Supabase za ovu aplikaciju jer zahtjevi (sigurna baza, auth, storage za PDF/DOCX, full-text search) se direktno podudaraju sa njegovim built-in mogućnostima, smanjujući dependency-je i ubrzavajući deployment. Ako kasnije treba više kontrole, moguć prelazak na self-hosted Postgres.
  - **Sigurnost**: Row-level security, encryption-at-rest, built-in 2FA.
  - **Isplativost**: Besplatno za start, niski troškovi za MSP.
- **Alternativa**: Plain PostgreSQL (ako Supabase limiti postanu ograničenje).

### Hosting okruženje

- **Rješenje**: Hetzner.
  Za vaš MVP (fokus na sigurnost, isplativost, pohranu dokumenata poput faktura od ARGELLA (br. 1-2-37/2025) ili izvoda od Hipotekarne Banke (br. 120), i Node.js/React stack sa email obradom), **Hetzner je pogodniji**. Razlozi:
  - **Isplativost**: Niži troškovi za storage/bandwidth (ključno za transfer PDF-a poput vaših primjera) i EU traffic – štedi za MSP sa ograničenim budžetom.
  - **Performanse i EU fokus**: Bolje za obradu dokumenata u Crnoj Gori, sa niskom latencijom i visokim I/O za parsiranje (npr. izvoda od Lovcen Banka br. 133).
  - **Sigurnost**: Dovoljna za MVP sa GDPR compliance-om, i self-hosted kontrola (npr. sa Appwrite-om).
  - **Nedostaci DO**: Viši troškovi i globalni fokus mogu biti overkill za regionalni tool.

### Tehnički stack

- **Backend**: Node.js + Express za obradu dokumenata i API.
- **Frontend**: React.js sa Tailwind CSS za minimalistički UI.
- **Parsiranje dokumenata**: pdf-parse za PDF (jednostavan za text extraction, radi sa Node.js, podržava OCR-like extraction za text-based PDF-ove; alternativa pdfjs-dist za složenije slučajeve). mammoth za DOCX (specijalizovan za extraction teksta i strukture u Node.js).
- **Baza podataka**: Supabase (PostgreSQL-based) sa dodatkom za full-text pretragu.
- **Sigurnost**: JWT za autentifikaciju (built-in u Supabase), 2FA preko Supabase auth.

### Strategija za klasifikaciju dokumenata

Klasifikacija dokumenata može se izvršiti koristeći sljedeće metode:

a) **Analiza metapodataka fajla**

- **Naziv fajla**: Nazivi fajlova često sadrže ključne riječi koje ukazuju na tip dokumenta. Na primjer:
  - Fakture: „faktura“, „invoice“, „račun“ (npr. „9aa48a74-5d30-485d-ba6c-4ee05df6f79a-izlazna faktura primjer.pdf“, „ARGELLA invoice 17-july-2025 1-2-37-2025-ulazna faktura primjer.pdf“).
  - Izvodi: „izvod“, „račun“, „promet“, „POS“ (npr. „Izvod racuna 520000000003434457 za dan 21.07.2025 (1).pdf“, „Izvod prometa - POS_565000000000627580_210725 (1).pdf“).
  - Ugovori: „ugovor“, „contract“ (npr. „Ugovor o radu-Ignjat Novaković (1).docx“).
- **Tip fajla**: Različiti formati fajlova mogu ukazivati na tip dokumenta. Na primjer, ugovori su često u .docx formatu, dok su fakture i izvodi uglavnom u .pdf formatu.
- **Email metapodaci**: Analiza predmeta emaila ili tijela poruke može pružiti dodatne naznake (npr. email sa naslovom „Faktura za jul 2025“ ukazuje na fakturu).

b) **Analiza OCR sadržaja**

- **Ključne riječi i fraze**: Prepoznavanje specifičnih riječi ili fraza unutar OCR teksta može pomoći u identifikaciji tipa dokumenta:
  - **Fakture**: Ključne riječi poput „faktura“, „invoice“, „broj fakture“, „iznos“, „PDV“, „kupac“, „prodavac“, „datum izdavanja“, „rok plaćanja“.
  - **Izvodi**: Ključne riječi poput „izvod“, „račun“, „banka“, „transakcija“, „saldo“, „broj računa“, „datum prometa“.
  - **Ugovori**: Ključne riječi poput „ugovor“, „contract“, „zaposleni“, „poslodavac“, „član“, „zakon“, „radni odnos“.
- **Struktura dokumenta**: Fakture obično imaju tablice sa stavkama (količina, cijena, ukupno), izvodi sadrže listu transakcija, dok ugovori imaju članove i pravne formulacije.

c) **Klasifikacija dokumenata**

- **Pravila zasnovana na ključnim riječima**:
  - Kreirati rječnik ključnih riječi za svaku kategoriju (fakture, izvodi, ugovori).
  - Primijeniti regex ili string pretragu na OCR tekst i naziv fajla.
- **Mašinsko učenje** (naprednija opcija, ostaviti za kasnije faze):
  - Koristiti biblioteku poput scikit-learn za treniranje klasifikatora.
  - Pripremiti dataset sa označenim primjerima dokumenata (fakture, izvodi, ugovori).
  - Ekstraktovati karakteristike (npr. TF-IDF vektori iz OCR teksta) i trenirati model.

d) **Pohrana u bazu podataka**

- **Struktura baze**:
  - Tabela Dokumenti (u Supabase):
    ```sql
    CREATE TABLE Dokumenti (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255),
        document_type VARCHAR(50), -- Faktura, Izvod, Ugovor, undefined
        ocr_text TEXT,
        extracted_data JSONB, -- Ključni podaci (npr. broj fakture, datum, iznos)
        file_path VARCHAR(255), -- Putanja do fajla u Supabase Storage
        created_at TIMESTAMP,
        email_metadata JSONB -- Podaci o emailu (pošiljalac, naslov)
    );
    ```
- **Proces pohrane**:
  - Stvarni dokumenti (PDF, DOCX, itd.) će se čuvati u Supabase Storage (bucket za fajlove, sa AES-256 encryption i access control-om). U bazi će se čuvati samo reference (putanje do fajlova, npr. '/storage/bucket/docs/filename.pdf') za efikasnost i skalabilnost.
  - Nakon klasifikacije, pohraniti dokument u bazu sa označenim tipom (Faktura, Izvod, Ugovor ili 'undefined').
  - Izvući ključne podatke (npr. broj fakture, datum, iznos) koristeći regex ili named entity recognition (NER) i pohraniti ih u extracted_data polje.
  - Pohraniti metapodatke emaila za dodatni kontekst.

e) **Provjera i validacija**

- **Ručna provjera**: Omogućiti korisniku da pregleda i eventualno koriguje automatski klasifikovane dokumente.
- **Logovanje**: Zapisivati sve korake klasifikacije radi otklanjanja grešaka.

### Implementacija u sistemu

- **Prikupljanje dokumenata iz emaila**:
  - Za pristup email servisu: node-imap (za IMAP konekciju i fetch email-ova) u kombinaciji sa mailparser (za parsing attachments i tijela email-a). Ova kombinacija je najbolja za Node.js jer je stabilna, podržava attachments i integrira se lako sa Express API-jem.
- **Obrada dokumenata**:
  - Za PDF parsiranje: pdf-parse (jednostavan za text extraction u Node.js, radi sa Buffer-ima iz attachments).
  - Za DOCX parsiranje: mammoth (efikasan za extraction teksta i strukture u Node.js, konvertuje DOCX u plain text ili HTML).
  - **OCR (ako je potrebno)**: Za skenirane PDF-ove, koristiti Tesseract.js (Node.js wrapper za Tesseract OCR) ili integrisati cloud servise poput Google Cloud Vision preko API-ja.
- **Klasifikacija**: Prvo provjeriti naziv fajla (regex za ključne riječi). Ako ne uspije, extract text (pdf-parse/mammoth) i tražiti ključne riječi u sadržaju. Ako ni to ne uspije, postaviti document_type na 'undefined' u bazi.

### Primjena na priložene dokumente

Na osnovu priloženih dokumenata, evo kako bi klasifikacija funkcionisala (ažurirano sa novim primjerima; koristeći vidljivi tekst iz slika za simulaciju OCR-a):

1. **9aa48a74-5d30-485d-ba6c-4ee05df6f79a-izlazna faktura primjer.pdf**:
   - **Naziv fajla**: Sadrži „izlazna faktura“ → Klasifikovati kao **Faktura**.
   - **OCR sadržaj**: Sadrži „M I M Production Montengrino doo“, „PIB“ → Potvrđuje fakturu.
   - **Akcija**: Pohraniti kao fakturu, izvući podatke (npr. PIB, adresa, iznos).
2. **ARGELLA invoice 17-july-2025 1-2-37-2025-ulazna faktura primjer.pdf**:
   - **Naziv fajla**: Sadrži „invoice“, „ulazna faktura“ → Klasifikovati kao **Faktura**.
   - **OCR sadržaj**: Sadrži „[www.fakfizzjua.me“](http://www.fakfizzjua.xn--me-x2t/) (vjerovatno fakturacija) → Potvrđuje fakturu.
   - **Akcija**: Pohraniti kao fakturu, izvući podatke.
3. **Izvod racuna 520000000003434457 za dan 21.07.2025 (1).pdf**:
   - **Naziv fajla**: Sadrži „izvod racuna“ → Klasifikovati kao **Izvod**.
   - **OCR sadržaj**: Ograničen, ali naziv fajla je dovoljan za klasifikaciju.
   - **Akcija**: Pohraniti kao izvod, pokušati izvući broj računa i datum.
4. **Izvod prometa - POS_565000000000627580_210725 (1).pdf**:
   - **Naziv fajla**: Sadrži „izvod prometa“, „POS“ → Klasifikovati kao **Izvod**.
   - **OCR sadržaj**: Sadrži „Lovcen Banka“, „Račun“, „Call Conta“ → Potvrđuje izvod.
   - **Akcija**: Pohraniti kao izvod, izvući broj računa i banku.
5. **Ugovor o radu-Ignjat Novaković (1).docx**:
   - **Naziv fajla**: Sadrži „ugovor o radu“ → Klasifikovati kao **Ugovor**.
   - **OCR sadržaj**: Sadrži „UGOVOR O RADU“, „Poslodavac“, „Zaposleni“, „Član“ → Potvrđuje ugovor.
   - **Akcija**: Pohraniti kao ugovor, izvući podatke (npr. ime zaposlenog, JMB, datum).
6. **510000000000177259_21072025 (1).pdf**:
   - **Naziv fajla**: Nema eksplicitnih ključnih riječi, ali format broja i datuma sugeriše izvod.
   - **OCR sadržaj**: Ograničen („Strana: 1 of 1“), pa se oslanjamo na naziv fajla.
   - **Akcija**: Klasifikovati kao **Izvod** (uz ručnu provjeru), izvući broj računa i datum.

**Novi primjeri iz slika (klasifikacija na osnovu vidljivog teksta, simulirajući OCR):**

1. **Slika 1 (Faktura od M i M Production)**:
   - **Pretpostavljeni naziv**: "faktura-primjer.pdf" (sadrži „faktura“) → Klasifikovati kao **Faktura**.
   - **OCR sadržaj**: Sadrži „Faktura 25-3600-000009“, „Usluge po Ugovoru“, „Iznos 20.000,00 EUR“, „PDV“ → Potvrđuje fakturu.
   - **Akcija**: Pohraniti kao fakturu.
2. **Slika 2 (Račun od ARGELLA)**:
   - **Pretpostavljeni naziv**: "racun-argella.pdf" (sadrži „račun“, sinonim za fakturu) → Klasifikovati kao **Faktura**.
   - **OCR sadržaj**: Sadrži „RAČUN br 1-2-37/2025“, „Stavke računa“, „Ukupno 169.40 EUR“, „PDV“ → Potvrđuje fakturu.
   - **Akcija**: Pohraniti kao fakturu.
3. **Slika 3 (Izvod od CKB Banka)**:
   - **Pretpostavljeni naziv**: "izvod-ckb.pdf" (sadrži „izvod“) → Klasifikovati kao **Izvod**.
   - **OCR sadržaj**: Sadrži „Izvod broj 60“, „Promet i stanje računa“, „Priliv 12.563,52“, „Novo stanje“ → Potvrđuje izvod.
   - **Akcija**: Pohraniti kao izvod.
4. **Slika 4 (Izvod od Hipotekarna Banka)**:
   - **Pretpostavljeni naziv**: "izvod-hipotekarna.pdf" (sadrži „izvod“) → Klasifikovati kao **Izvod**.
   - **OCR sadržaj**: Sadrži „IZVOD BR. 120“, „Dnevni promet“, „Priliv“, „Novo stanje“ → Potvrđuje izvod.
   - **Akcija**: Pohraniti kao izvod.
5. **Slika 5 (Izvod od Lovcen Banka)**:
   - **Pretpostavljeni naziv**: "izvod-lovcen.pdf" (sadrži „izvod“) → Klasifikovati kao **Izvod**.
   - **OCR sadržaj**: Sadrži „IZVOD BR. 133“, „Dnevni promet“, „Ukupni iznos“ → Potvrđuje izvod.
   - **Akcija**: Pohraniti kao izvod.

### Plan razvoja - inicijalna verzija

- **Faza 1 (MVP)**: Implementacija osnovnih funkcionalnosti (unos, pretraga, prikaz dokumenata), postavljanje baze i hostinga. Podijeljeno na manje dijelove za lakšu implementaciju:
  - **Podfaza 1.1**: Setup infrastrukture – Kreirati Supabase projekt (baza, storage, auth), deploy na Hetzner Platform (Node.js/Express backend, React frontend).
  - **Podfaza 1.2**: Backend API – Implementirati Express rute za autentifikaciju (JWT/2FA sa Supabase), ručni unos dokumenata.
  - **Podfaza 1.3**: Email integracija – Dodati node-imap + mailparser za fetch email-ova i attachments. (deadline: 28.09.2025)
  - **Podfaza 1.4**: Parsing i osnovna klasifikacija – Koristiti pdf-parse i mammoth za extraction teksta; implementirati pravila za klasifikaciju (naziv fajla + ključne riječi, bez ML). (deadline: 29.09.2025)
  - **Podfaza 1.5**: Frontend – Razviti React UI sa Tailwind (kontrolna ploča, pretraga, prikaz dokumenata sa desnim panelom i kopiranjem). (deadline: 30.09.2025)
  - **Podfaza 1.6**: Sigurnost i pohrana – Dodati encryption, upload u Supabase Storage, row-level security u bazi. (deadline: 02.10.2025)
  - **Podfaza 1.7**: Testiranje – Unit/integration testovi, manualna provjera klasifikacije sa testnim dokumentima. (deadline: 03.10.2025)
- **Faza 2**: Dodavanje naprednih funkcionalnosti (npr. OCR za skenirane dokumente, integracija sa računovodstvenim softverima).
- **Faza 3**: Mašinsko učenje za poboljšanu klasifikaciju (koristiti scikit-learn ili TensorFlow.js za trening modela na datasetu dokumenata).
- **Vrijeme implementacije**: 3-4 mjeseca za MVP sa timom od 2-3 developera, fokusirano na sub-faze za iterativni razvoj.

### Plan razvoja - Ažurirano (12.10.2025)

**Verzija 2.0 - Multi-Tenant SaaS Model**

Aplikacija je redizajnirana kao **SaaS multi-tenant sistem** za računovodstvene firme. Svaka firma upravlja svojim klijentima, a sistem automatski razvrstava dokumente po PIB-u koristeći OCR tehnologiju.

---

#### **FAZA 1: Multi-Tenant Foundation (2-3 nedelje, 13-15 radnih dana)**

**Cilj:** Kreirati osnovnu multi-tenant infrastrukturu i OCR-based routing sistem.

**Podfaza 1.1: Database Schema & Infrastructure (3-4 dana)**

- Kreirati database migration script za multi-tenant arhitekturu
- Nove tabele:
  - `organizations` - Računovodstvene firme sa subscription management
  - `organization_members` - Računovođe i admini
  - `clients` - Klijenti firmi (sa PIB-om za OCR matching)
- Ažuriranje postojećih tabela:
  - `dokumenti` - dodati `organization_id`, `client_id`, `auto_assigned`, `assignment_confidence`
  - `email_configurations` - vezati za organizaciju umesto pojedinačnog klijenta
- Implementirati Row Level Security (RLS) politike za data isolation
- Kreirati helper funkcije:
  - `find_client_by_tax_id()` - Pronalazi klijenta po PIB-u
  - `find_client_by_name()` - Fuzzy matching po nazivu firme
  - `get_organization_quota_usage()` - Provera subscription limita
- **Testiranje:** Validacija RLS politika, provera indeksa, test sa dummy podacima

**Podfaza 1.2: Backend API - Organizations & Clients (4-5 dana)**

- Kreirati REST API endpoints:
  - `/api/organizations` - CRUD operacije za računovodstvene firme
  - `/api/organizations/my` - Lista organizacija trenutnog korisnika
  - `/api/clients` - CRUD operacije za klijente
  - `/api/clients?organization_id=xxx` - Lista klijenata određene organizacije
- Implementirati authorization middleware:
  - `checkOrgMembership()` - Provera da li korisnik pripada organizaciji
  - Role-based permissions (ORG_ADMIN, ACCOUNTANT, CLIENT)
- Dodati quota checking middleware:
  - Provera broja klijenata (max_clients)
  - Provera broja dokumenata mesečno (max_documents_per_month)
  - Provera broja korisnika (max_users)
- **Testiranje:** Unit testovi za API endpoints, testiranje sa Postman/Insomnia

**Podfaza 1.3: OCR Routing Engine (3-4 dana)**

- Implementirati OCR ekstrakciju teksta (pdf-parse za PDF)
- Razviti logiku za pronalaženje PIB-a u tekstu:
  - Regex patterns za crnogorski PIB format (8 cifara)
  - Alternativni patterns za različite formate
- Implementirati fuzzy matching po nazivu firme:
  - String similarity algoritam
  - Confidence scoring (0.00-1.00)
- Fallback mehanizam:
  - Ako PIB nije pronađen → pokušaj matching po nazivu
  - Ako naziv nije pronađen → označi kao "unassigned"
- Notifikacioni sistem za unassigned dokumente (email adminu)
- **Testiranje:** Test sa realnim dokumentima (izvodi, fakture), provera accuracy

**Podfaza 1.4: Authentication & Onboarding Flow (2-3 dana)**

- Implementirati self-service registraciju:
  - Registracioni form za računovodstvene firme
  - Automatsko kreiranje organizacije + ORG_ADMIN korisnika
  - 14-day trial period aktivacija
- Email verifikacija preko Supabase Auth
- Implementirati organization selector:
  - Ako korisnik pripada više organizacija, bira sa kojom radi
  - Pamtenje izbora u localStorage
- Kreirati onboarding wizard:
  - Step 1: Dodavanje prvog klijenta (sa PIB-om!)
  - Step 2: Email konfiguracija
  - Step 3: Test upload dokumenta
- **Testiranje:** E2E test registracije i onboarding procesa

---

#### **FAZA 2: Email Queue Processing System (2-3 nedelje, 11-13 radnih dana)**

**Cilj:** Implementirati scalable queue-based sistem za obradu velikog volumena email-ova (100+ dnevno po klijentu).

**Podfaza 2.1: Redis & Queue Infrastructure (2 dana)**

- Setup Redis servera:
  - Docker container za development
  - Redis Cloud / UpStash za production
- Instalacija i konfiguracija BullMQ biblioteke
- Kreiranje queue-ova:
  - `email-processing` - Procesiranje email-ova
  - `document-processing` - Procesiranje attachmenata
  - `ocr-processing` - OCR ekstrakcija (optional za kasnije)
- Konfiguracija job options:
  - Retry strategija (exponential backoff)
  - Prioritizacija (urgentni dokumenti prvo)
  - Rate limiting (max X job-ova po minuti)
- **Testiranje:** Kreiranje test job-ova, provera Redis konekcije

**Podfaza 2.2: Email Scanner Service (3-4 dana)**

- Refaktorisati EmailService za queue compatibility
- Kreirati EmailScannerService:
  - Periodično skeniranje svih aktivnih email konfiguracija
  - IMAP konekcija za svaki email
  - Fetch novih email-ova (since last_sync_at)
  - Kreiranje job-a za svaki email sa attachmentima
- Implementirati deduplication:
  - Provera da li je email već procesiran (po UID)
  - Sprečavanje duplikata u queue-u
- Dodati error handling:
  - Logovanje grešaka u `email_processing_logs`
  - Nastavak sa sledećim email-om ako jedan fail-uje
- **Testiranje:** Skeniranje test email sandučića, provera job creation

**Podfaza 2.3: Workers Implementation (4-5 dana)**

- **Email Worker:**
  - Preuzimanje email-a iz queue-a
  - Download attachmenata
  - Kreiranje job-ova za svaki attachment u document-processing queue
  - Progress tracking (10%, 30%, 50%, 90%, 100%)
  - Logovanje u bazu (`email_processing_logs`)
- **Document Worker:**
  - OCR ekstrakcija teksta (pdf-parse / mammoth)
  - **OCR Routing:** Automatsko pronalaženje klijenta po PIB-u
  - Upload u Supabase Storage (path: `userId/clientId/filename`)
  - Kreiranje entry-a u `dokumenti` tabeli
  - Automatska klasifikacija (faktura, izvod, ugovor)
  - Progress tracking
- Implementirati concurrency control:
  - 5-8 paralelnih worker-a za email
  - 8-12 paralelnih worker-a za dokumente
- Error handling & retry logic
- **Testiranje:** Load test sa 50+ email-ova, provera accuracy routing-a

**Podfaza 2.4: Scheduler & Monitoring (2-3 dana)**

- Implementirati cron scheduler (node-cron):
  - Email scanning svakih 5 minuta
  - Dnevno čišćenje starih job-ova
  - Nedeljni report o procesiranim dokumentima
- Integracija Bull Board za monitoring:
  - Web UI za praćenje queue-a
  - Real-time statistika (waiting, active, completed, failed jobs)
  - Možnost manual retry failed job-ova
- Health check endpoints:
  - `/api/health/queues` - Status queue-ova
  - `/api/health/workers` - Status worker procesa
  - `/api/health/redis` - Redis konekcija
- Alert sistem:
  - Email notifikacije za failed jobs (>5 failures)
  - Alert kada queue prelazi 1000 waiting jobs
- **Testiranje:** 24h stress test, provera stabilnosti

---

#### **FAZA 3: Frontend Multi-Tenant UI (2-3 nedelje, 13-15 radnih dana)**

**Cilj:** Razviti React interfejs prilagođen multi-tenant modelu.

**Podfaza 3.1: Organization Management (2-3 dana)**

- **Organization Selector Component:**
  - Dropdown sa listom organizacija korisnika
  - Persistent selection (localStorage)
  - Automatski refresh podataka pri promeni organizacije
- **Organizations Page (Admin):**
  - Lista svih organizacija (samo za SUPER_ADMIN)
  - CRUD forme za organizacije
  - Pregled subscription status-a i quota usage
  - Prikaz statistika po organizaciji
- Implementirati API service layer:
  - Automatsko dodavanje `X-Organization-Id` header-a
  - Interceptor za error handling (401, 403)
- **Testiranje:** Switchovanje između organizacija, provera data isolation

**Podfaza 3.2: Clients Management (3-4 dana)**

- **Clients Page:**
  - Lista svih klijenata organizacije (card ili table view)
  - Search & filter (po nazivu, PIB-u, industriji)
  - Sort opcije (po nazivu, broju dokumenata, datumu kreiranja)
- **Add/Edit Client Modal:**
  - Form sa validacijom:
    - Naziv firme (required)
    - **PIB (required) - Ključno za OCR routing!**
    - Email, telefon, adresa
    - Alternative names (za bolje matching)
    - Assigned accountant
  - Real-time PIB validacija (format check)
- **Client Details Page:**
  - Osnovni info + statistika
  - Lista dokumenata klijenta
  - Grafikon dokumenata po tipu
  - Opcija za edit/delete
- **Testiranje:** CRUD operacije, validacija PIB formata

**Podfaza 3.3: Documents Page Enhancement (3-4 dana)**

- **Advanced Filters:**
  - Filter po klijentu (dropdown sa svim klijentima)
  - Filter po tipu dokumenta (faktura, izvod, ugovor)
  - Date range picker (od-do)
  - Filter po auto-assigned status-u
  - Filter po assignment confidence (>90%, 70-90%, <70%)
- **Unassigned Documents Section:**
  - Lista dokumenata koji nisu automatski dodeljeni (client_id = NULL)
  - Manual assignment modal
  - Preview dokumenta + OCR tekst
  - Dropdown za izbor klijenta
  - "Assign to client" akcija
- **Bulk Operations:**
  - Multi-select dokumenata
  - Bulk assignment
  - Bulk download
  - Bulk delete (samo ORG_ADMIN)
- **Document Preview sa OCR Highlight:**
  - PDF viewer sa marking-om PIB-a (ako je pronađen)
  - Prikaz confidence score-a
  - Akcija "Reassign to different client"
- **Testiranje:** Filter kombinacije, bulk operacije, manual assignment

**Podfaza 3.4: Email Configuration UI (2-3 dana)**

- **Email Config Page:**
  - Lista svih email konfiguracija organizacije
  - Status indicator (active, error, last sync time)
  - Add new email modal:
    - Email address
    - IMAP settings (host, port, TLS)
    - Password (encrypted storage)
    - Description (npr. "Email za banku")
  - Test connection button
  - Edit/Delete opcije
- **Email Processing Logs:**
  - Timeline view procesiranih email-ova
  - Detalji za svaki email (subject, from, attachments count)
  - Status (completed, processing, error)
  - Link ka procesiranim dokumentima
- **Testiranje:** CRUD email config, test konekcije, provera logova

**Podfaza 3.5: Dashboard & Statistics (3-4 dana)**

- **Multi-Tenant Dashboard:**
  - KPI cards:
    - Ukupno klijenata
    - Dokumenti ovog meseca
    - Unassigned dokumenti (warning ako >10)
    - Active email konfiguracije
  - Chart: Dokumenti po tipu (pie chart)
  - Chart: Dokumenti po klijentu (bar chart top 10)
  - Chart: Dnevni priliv dokumenata (line chart 30 dana)
  - Chart: Auto-assignment success rate (%)
- **Client-specific Dashboard (za CLIENT korisnike):**
  - Samo njihovi dokumenti
  - Statistika samo za njihovu firmu
  - Read-only access
- **Recent Activity Feed:**
  - Novi dokumenti (real-time ili polling)
  - Novi klijenti
  - Failed email processing
  - Low confidence assignments
- **Quota Usage Widget:**
  - Progress bar za clients (current/max)
  - Progress bar za documents (current/max)
  - Warning kada se približava limitu (>80%)
- **Testiranje:** Dashboard load time, real-time updates, responsive design

---

#### **FAZA 4: Admin Panel & Billing (1-2 nedelje, 9-11 radnih dana)**

**Cilj:** Admin panel za vas kao SaaS providera + billing sistem.

**Podfaza 4.1: Super Admin Panel (3-4 dana)**

- **Organizations Management:**
  - Lista svih organizacija sa search & filter
  - Detalji organizacije (members, clients, documents, quota)
  - Akcije:
    - Suspend organization (iskljuci pristup)
    - Extend trial period
    - Change subscription tier
    - Adjust quota limits
- **Users Management:**
  - Lista svih korisnika aplikacije
  - Filter po organizaciji, roli
  - Akcije:
    - Reset password
    - Change role
    - Suspend user account
- **System Statistics:**
  - Total organizations (active, trial, suspended)
  - Total users, clients, documents
  - Storage usage
  - Queue statistics (jobs processed today/week/month)
  - Error rate chart
- **Testiranje:** Admin akcije, provera security (samo SUPER_ADMIN pristup)

**Podfaza 4.2: Subscription & Billing (4-5 dana)**

- **Subscription Tiers Setup:**
  - Definisanje planova (Starter, Professional, Business, Enterprise)
  - Quota limits za svaki plan
  - Pricing configuration
- **Billing Portal (Basic):**
  - Pregled trenutnog plana
  - Usage statistics (vs limits)
  - Upgrade/Downgrade opcije
  - Billing history placeholder (za integraciju sa Stripe kasnije)
- **Trial & Expiration Logic:**
  - Auto-expiration nakon 14 dana trial-a
  - Email notifikacije (7 dana pre, 1 dan pre, na dan expiration-a)
  - Soft suspension (read-only mode) nakon expiration-a
- **Quota Enforcement:**
  - Blokiranje dodavanja klijenata kada se dostigne max_clients
  - Blokiranje upload-a dokumenata kada se dostigne max_documents_per_month
  - Warning poruke u UI-u
- **Admin Override:**
  - SUPER_ADMIN može da ignoriše quota limits
  - Manual quota adjustment
- **Testiranje:** Trial expiration flow, quota enforcement, upgrade/downgrade

**Podfaza 4.3: Analytics & Reporting (2-3 dana)**

- **Advanced Analytics Dashboard:**
  - Revenue tracking (basic - po tieru)
  - User growth chart (week-over-week)
  - Document processing metrics
  - OCR accuracy tracking
  - Email processing success rate
- **Export Reports:**
  - CSV export za organizacije
  - PDF reports za klijente (lista dokumenata)
  - Monthly summary za ORG_ADMINs
- **Testiranje:** Report generation, CSV/PDF export

---

#### **FAZA 5: Deployment, Security & Testing (1-2 nedelje, 9-11 radnih dana)**

**Cilj:** Deployment na Hetzner server i production-ready sistem.

**Podfaza 5.1: Production Infrastructure (3-4 dana)**

- **Hetzner Server Setup:**
  - Provision CX31 server (8GB RAM)
  - Ubuntu 22.04 LTS instalacija
  - Docker + Docker Compose setup
- **Services Configuration:**
  - Nginx reverse proxy (frontend, backend API, Bull Board)
  - SSL certificate setup (Let's Encrypt)
  - Domain configuration (invoiceapp.me)
- **Environment Configuration:**
  - Production .env fajlovi
  - Secrets management
  - Database connection pooling
- **Redis Production Setup:**
  - Redis Cloud account ili UpStash
  - Connection configuration
  - Backup strategy
- **Supabase Production:**
  - Upgrade na Pro plan (ako potrebno)
  - Database backups automation
  - Storage bucket policies
- **Testiranje:** Deployment test, SSL provera, uptime monitoring

**Podfaza 5.2: Security Hardening (2-3 dana)**

- **Security Audit:**
  - SQL injection testing
  - XSS vulnerability testing
  - CSRF protection validation
  - RLS policies review
- **Rate Limiting:**
  - API rate limiting (express-rate-limit)
  - Email processing rate limiting
  - Login attempt limiting (brute force protection)
- **Monitoring & Logging:**
  - Sentry integration za error tracking
  - Winston logger za structured logging
  - PM2 logs aggregation
- **Backup Strategy:**
  - Daily database backups
  - Weekly full backups
  - Retention policy (30 days)
- **Testiranje:** Security penetration testing, backup restore test

**Podfaza 5.3: Comprehensive Testing (3-4 dana)**

- **Unit Tests:**
  - Backend API endpoints
  - OCR routing logika
  - Helper funkcije
- **Integration Tests:**
  - Email-to-database flow
  - Authentication flow
  - Multi-tenant data isolation
- **E2E Tests:**
  - Complete user journey (registration → onboarding → document upload)
  - Client portal journey
  - Admin panel operations
- **Load Testing:**
  - 100 concurrent users simulation
  - 1000 email-ova processing test
  - Database query performance
- **Manual QA:**
  - Browser compatibility (Chrome, Firefox, Safari, Edge)
  - Mobile responsiveness
  - User acceptance testing sa 2-3 test firme
- **Testiranje:** Svi testovi moraju da prođu pre production release

**Podfaza 5.4: Documentation & Launch (1-2 dana)**

- **Technical Documentation:**
  - API documentation (Swagger/Postman)
  - Deployment guide
  - Troubleshooting guide
- **User Documentation:**
  - Onboarding guide za računovodstvene firme
  - Video tutorials (opciono)
  - FAQ
- **Launch Preparation:**
  - Marketing materials (landing page)
  - Initial customer outreach
  - Support email setup (support@invoiceapp.me)
- **Go-Live:**
  - Production deployment
  - Monitoring dashboard setup
  - On-call rotation (za prve 2 nedelje)

---

### Vremenska Procena - Ukupno

| Faza       | Opis                            | Trajanje         | Radni Dani     |
| ---------- | ------------------------------- | ---------------- | -------------- |
| **Faza 1** | Multi-Tenant Foundation         | 2-3 nedelje      | 13-15 dana     |
| **Faza 2** | Email Queue Processing          | 2-3 nedelje      | 11-13 dana     |
| **Faza 3** | Frontend Multi-Tenant UI        | 2-3 nedelje      | 13-15 dana     |
| **Faza 4** | Admin Panel & Billing           | 1-2 nedelje      | 9-11 dana      |
| **Faza 5** | Deployment & Testing            | 1-2 nedelje      | 9-11 dana      |
| **UKUPNO** | **Kompletan Multi-Tenant SaaS** | **8-13 nedelja** | **55-65 dana** |

**Sa 1 mid-level developer:** 13 nedelja (3 meseca)  
**Sa 2 developera:** 7 nedelja (1.5 meseca)  
**Sa 3 developera:** 5 nedelja (1 mesec)

---

### Prioriteti Implementacije

**KRITIČNO (Must Have - Ne može bez ovoga):**

1. ✅ Multi-tenant database schema (Faza 1.1)
2. ✅ OCR routing po PIB-u (Faza 1.3)
3. ✅ Organizations & Clients API (Faza 1.2)
4. ✅ Queue system (Faza 2.1-2.3)
5. ✅ Clients management UI (Faza 3.2)

**VISOKI PRIORITET (Should Have - Za punu funkcionalnost):** 6. ✅ Email scanner & workers (Faza 2.2-2.3) 7. ✅ Documents page sa filterima (Faza 3.3) 8. ✅ Dashboard statistics (Faza 3.5) 9. ✅ Email configuration UI (Faza 3.4)

**SREDNJI PRIORITET (Nice to Have - Poboljšanja):** 10. ✅ Bull Board monitoring (Faza 2.4) 11. ✅ Admin panel (Faza 4.1) 12. ✅ Subscription management (Faza 4.2) 13. ✅ Analytics (Faza 4.3)

**NISKI PRIORITET (Could Have - Budućnost):** 14. Advanced OCR (Google Vision API) 15. Machine learning klasifikacija 16. Mobile apps (iOS/Android) 17. Integracija sa računovodstvenim softverima

---

### Ključne Razlike od Originalne Verzije

| Aspekt            | Original MVP          | Multi-Tenant v2.0                           |
| ----------------- | --------------------- | ------------------------------------------- |
| **Model**         | Single-user           | Multi-tenant SaaS                           |
| **Korisnici**     | 1 organizacija        | Neograničeno organizacija                   |
| **Email Routing** | Email → Korisnik      | Email → Organizacija → Auto-assign po PIB-u |
| **Database**      | Jednostavna struktura | Organizations, Clients, RLS politike        |
| **Skalabilnost**  | 10-20 doc/dan         | 100+ doc/dan po klijentu                    |
| **Processing**    | Sinhrono              | Queue-based (Redis + BullMQ)                |
| **Subscription**  | N/A                   | Starter/Pro/Business/Enterprise             |
| **Admin Panel**   | N/A                   | Super Admin dashboard                       |
| **Troškovi**      | €50/mes               | €50-829/mes (zavisno od skale)              |
| **ROI**           | N/A                   | 12-16 meseci                                |

---

### Prateća Dokumentacija

Za detaljnije informacije, pogledajte:

- **[EXECUTIVE_SUMMARY.md](../EXECUTIVE_SUMMARY.md)** - Brzi pregled projekta
- **[CLIENT_ONBOARDING_GUIDE.md](../CLIENT_ONBOARDING_GUIDE.md)** - Kako funkcioniše onboarding
- **[MULTI_TENANT_ARCHITECTURE.md](../MULTI_TENANT_ARCHITECTURE.md)** - Tehnička arhitektura
- **[HIGH_VOLUME_EMAIL_PROCESSING.md](../HIGH_VOLUME_EMAIL_PROCESSING.md)** - Queue sistem
- **[FINANCIAL_ANALYSIS.md](../FINANCIAL_ANALYSIS.md)** - Troškovi i profitabilnost
- **[VISUAL_DIAGRAMS.md](../VISUAL_DIAGRAMS.md)** - Vizualni dijagrami

---

**Ažurirano:** 12. Oktobar 2025  
**Status:** Ready for Implementation 🚀

### Preporuke za implementaciju

- **Biblioteke i alati**:
  - pdf-parse za PDF, mammoth za DOCX, node-imap + mailparser za email.
- **Baza podataka**: Supabase sa JSONB za fleksibilno čuvanje metapodataka i izvučenih podataka.
- **Sigurnost**: Šifrovati dokumente prilikom pohrane (AES-256) i koristiti TLS za prijenos podataka.
- **Frontend**: Prikazati klasifikovane dokumente u minimalističkom interfejsu (React.js), sa desnim panelom za prikaz dokumenta i označenim ključnim podacima (npr. broj fakture, datum) za kopiranje.
- **Testiranje**: Pripremiti testni skup dokumenata sa različitim formatima i jezicima (crnogorski, engleski) za validaciju klasifikacije.

### Dodatne napomene

- **Ograničenja OCR-a**: Ako su dokumenti skenirani ili imaju loš kvalitet, OCR može biti nepouzdan. U tom slučaju, koristiti cloud-based OCR servise za bolju preciznost.
- **Ručna intervencija**: Omogućiti korisniku da koriguje pogrešno klasifikovane dokumente putem interfejsa.
- **Skalabilnost**: Za veći broj dokumenata, razmotriti cloud rješenja poput DigitalOcean Functions za obradu priloga u realnom vremenu.
