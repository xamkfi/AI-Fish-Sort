# AI Fish Sort

AI Fish Sort on Xamkin hanke, jossa kehitetään tekoälyyn ja kuvantamiseen perustuvaa ratkaisua kalojen automaattiseen tunnistamiseen ja lajitteluun. Hankkeen tavoitteena on tehostaa kotimaisen kalan käsittelyä, parantaa lajittelun tarkkuutta ja luoda skaalautuva prototyyppi jatkokehitystä varten.

Hankkeessa rakennetaan järjestelmä, jonka avulla saatua kaladataa voidaan säilöä sekä tarjota rajapinta datan hyödyntämiseen. Ratkaisun tavoitteena on olla avoin ja modulaarinen, jotta sitä voidaan kehittää eteenpäin hankkeen edetessä.

## Projektin tavoite

Projektin pitkän aikavälin tavoitteena on tukea kotimaisen kalan hyödyntämistä kehittämällä ratkaisu, joka voi tunnistaa ja lajitella yleisiä suomalaisia kalalajeja tekoälyn ja kuvantamisen avulla. Järjestelmän avulla voidaan tulevaisuudessa kerätä, analysoida ja hyödyntää lajitteludataa avoimemmin ja tehokkaammin.

## Teknologiat

Projektissa hyödynnetään konttiteknologiaa, jotta järjestelmä voidaan ajaa ja siirtää ympäristöstä toiseen mahdollisimman helposti.

Käytössä olevia teknologioita:

- **Node.js** – taustajärjestelmän ja API-rajapinnan toteutus
- **MySQL** – relaatiotietokanta kaladatan ja järjestelmän tietojen tallentamiseen
- **Sequelize** – tietokantaoperaatioiden hallintaan Node.js-sovelluksessa
- **HBS / Handlebars** – palvelinpuolen näkymien renderöintiin
- **Docker** – sovelluksen ja tietokannan ajamiseen kontteina

## Projektin viisi komentoa

Aja komennot projektin juurikansiosta. Ensimmäisellä kerralla riittää **kickstart**.

| Milloin | Windows (PowerShell) | Linux (Bash) |
|---|---|---|
| Ensiasennus omalla koneella | `.\kickstart.bat --demo` | `./kickstart.sh --demo` |
| Paikallisten koodimuutosten jälkeen | `.\rebuild.bat` | `./rebuild.sh` |
| Tuotantopalvelimen päivitys GitHubista | `.\deploy.bat` | `./deploy.sh` palvelimella |
| Kaksi uutta havaintoa minuutissa | `.\generate-data.bat` | `./generate-data.sh` |
| 45 000 demohavaintoa 63 päivälle | `.\generate-week.bat` paikallisesti | `./generate-week.sh` palvelimella |

### 1. Kickstart asentaa paikallisen ympäristön

Windowsissa tarvitset Docker Desktopin (Linux-kontit) ja Git for Windowsin, joka
sisältää Git Bashin. Linuxissa käytä Dockeria ja Compose-lisäosaa tai Podmania.
Node.js ja npm-riippuvuudet asennetaan kontteihin. Jos latasit ZIP-paketin ja
suoritusoikeus puuttuu, käytä esimerkiksi komentoa `bash kickstart.sh --demo`.

Käynnistä Docker tai Podman ja aja taulukon ensimmäinen komento. Se luo puuttuvan
`.env`-tiedoston satunnaisilla salaisuuksilla, käynnistää MySQL:n, odottaa
yhteyttä, alustaa tietokannan ja ajaa puuttuvat migraatiot ja seedit.
Lopuksi se ajaa **rebuildin automaattisesti**.

Avaa [etusivu](http://localhost:3000/) tai [hallinnan kirjautuminen](http://localhost:3000/login).
Uuden paikallisen asennuksen tunnus on **admin** ja salasana **admin123**.
Jos salasana on jo vaihdettu, käytä nykyistä salasanaa.

- `--demo` lisää 45 000 havaintoa viimeisille 63 päivälle, jos generaattorin
  aineistoa ei vielä ole. Ilman valintaa asennus sisältää tavalliset seedit ja
  niiden kymmenen kiinteälle päivämäärälle kirjattua havaintoa.
- Jos taulut ovat jo olemassa mutta ylläpitäjä puuttuu, aja kickstart uudelleen.
  Samoin toimitaan, jos projektiin tulee uusia migraatioita tai seedejä.
  Säilytä olemassa olevan tietokannan `.env` ja alkuperäinen MySQL-salasana.
- Jos molemmat konttityökalut ovat asennettuina, voit valita Podmanin
  komennolla `export FISH_CONTAINER_ENGINE=podman` ennen paikallisia komentoja.

### 2. Rebuild päivittää paikallisen sovelluksen

Rebuild käyttää nykyisen projektikansion koodia. Se käynnistää tarvittaessa
pysäytetyn MySQL-kontin, rakentaa sovelluksen, tarkistaa tietokantayhteyden
ja korvaa sovelluskontin. Lopuksi se tarkistaa `/health`-osoitteen.
Tietokanta, salasanat ja havainnot säilyvät. Rebuild ei hae koodia GitHubista
eikä aja migraatioita, seedejä tai automaattista taulujen luontia.

### 3. Deploy päivittää tuotantopalvelimen

Windowsin `deploy.bat` käynnistää palvelimen `deploy.sh`-komennon SSH:n kautta.
Palvelin hakee GitHubin `main`-haaran muutokset, rakentaa Docker-imaget,
varmistaa olemassa olevan tietokannan, ajaa migraatiot ja tarkistaa käynnistyksen.
Paikalliset julkaisemattomat muutokset jäävät omalle koneelle. Käytä tuotannossa
[palvelimen asennus- ja päivitysohjetta](docs/linux-deployment.md).
Paikallista demotunnusta ei luoda tuotantoon.

### 4. Generate-data lisää havaintoja jatkuvasti

Käynnistä sovellus ensin. Generaattori lisää kaksi havaintoa minuutissa
sovelluksen rajapinnan kautta ja lukee asetukset projektin `.env`-tiedostosta.
Lopeta painamalla Ctrl+C generaattorin ikkunassa.

### 5. Generate-week uusii demohavainnot

Generaattori korvaa vain itse luomansa aiemmat demohavainnot. Windowsin
`generate-week.bat` käyttää paikallista kantaa ja Linuxin `generate-week.sh`
palvelimen sovelluskonttia.

Asenna Node.js ja projektin riippuvuudet (`npm ci`) ennen kuin ajat
`generate-data`-komennon tai Windowsin `generate-week.bat`-komennon.

### Lisätiedot kehittäjille

Paikallinen Docker-asennus käyttää `docker-compose.local.yml`-tiedostoa,
`ai-fish-sort-db`-projektia ja sen tietokantavolyymia. Podman säilyttää
`aifishsort_mysql_data`-volyymin. Kontit käyttävät `ai-fish-sort-net`-verkkoa
ja MySQL-osoitetta `aifishsort_mysql:3306`. Sovelluksen paikallisen portin voi
vaihtaa `FISH_HTTP_PORT`-ympäristömuuttujalla ennen kickstartia tai rebuildia.

Jos ajat sovellusta erikseen Node.js:llä, asenna riippuvuudet komennolla
`npm ci --include=dev`. Käytä paikallisen MySQL:n `.env`-asetuksia
`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` ja `DB_PASSWORD`. Dockerissa
`LOCAL_DB_BIND_ADDRESS` määrittää julkaistun osoitteen (oletus `127.0.0.1`).
Vapauta sovelluksen portti ennen komentoa `npm start`.
`/api/v1` käyttää `SORTER_API_BEARER_TOKEN`-avainta, ja etusivu hakee tilastot
julkisen `/api/dashboard`-lukureitin kautta.

### Erilliset ylläpitotyökalut

Nämä työkalut ovat `ops/`-kansiossa. Niitä ei tarvita normaaliin käynnistykseen.

- `ops/seed.sh` ajaa palvelimen dataseedit erikseen. Valinta `--local` käyttää
  kehityskantaa ja paikallista Node.js-asennusta.
- `ops/backup.bat` lataa palvelimen varmuuskopion Windows-koneelle.
- **`ops/resetDatabase.bat` tyhjentää paikallisen tietokannan.** Käytä vain,
  jos haluat poistaa kaiken kehitysdatan.

## Huomioitavaa

AI Fish Sort -järjestelmä on vielä kehitysvaiheessa. Lopullista lajittelulaitetta ei ole vielä käytössä, eikä lopullinen kerättävä datasisältö ole täysin varmistunut.

Tästä syystä järjestelmä pyritään pitämään mahdollisimman modulaarisena. Toteutus voi muuttua hankkeen edetessä, kun lajittelulaitteesta, datasta ja loppukäyttäjien tarpeista saadaan tarkempaa tietoa.
