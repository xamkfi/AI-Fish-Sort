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

## Järjestelmän asennus

Linux-palvelimen asennus, HTTPS, päivitykset ja varmuuskopiointi on kuvattu tiedostossa
[docs/linux-deployment.md](docs/linux-deployment.md). Palvelimella `docker-compose.yml`
ajaa MySQL:n, migraatiot ja omasta Git-koodista rakennetun backendin.
Backend-imagea ei haeta ulkoisesta rekisteristä. Ulkoiset pohjaimaget ovat Node.js ja MySQL.

Alla olevat ohjeet koskevat paikallista kehitystä Windowsissa.

### 1. Käynnistä tietokanta

Aja ensin tietokannan käynnistyskomento:

```bash
StartDatabase
```

Tämä käyttää projektin juuressa olevaa **docker-compose.local.yml**-tiedostoa.
Oletusportti on 3306; sitä voi vaihtaa `.env`:n `DB_PORT`-asetuksella.
Compose-projektin nimi `ai-fish-sort-db` säilyttää aiemmin käytetyn tietokantavolumen.
Nykyisen paikallisen root-salasanan pitää olla `.env`:n `DB_PASSWORD`-asetuksessa.
Paikallisen MySQL:n portti sidotaan `.env`:n `LOCAL_DB_BIND_ADDRESS`-osoitteeseen
(oletus `127.0.0.1`). Jos `DB_HOST` käyttää oman koneen lähiverkko-osoitetta, aseta sama
IPv4-osoite myös tähän. Linux-tuotantokannan porttia ei julkaista verkkoon.

### 2. Yhdistämisosoite ja tunnukset
Tietokanta-asetukset luetaan `.env`:stä: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` ja `DB_PASSWORD`. Sovellus ja Sequelize-migraatiot käyttävät yhteistä `config/config.js`-tiedostoa. Vanhaa JSON-asetustiedostoa ei tarvita eikä lueta. Kopioi uuden asennuksen pohjaksi `.env.example` ja täytä oman ympäristön arvot.

Luo `SESSION_SECRET`-asetukseen oma satunnainen arvo esimerkkitiedoston ohjeella.
Paikallinen Docker-käynnistin käyttää kehitystilaa (`NODE_ENV=development`), paikallista
HTTP-yhteyttä ja samaa automaattista taulujen luontia kuin paikallinen `npm start`.
Linux-palvelimen Compose käyttää tuotantotilaa ja erikseen ajettavia migraatioita.

Paikallinen `npm start` käyttää `.env`:n tietokantahostia ja julkaistua porttia.
Windowsin `rebuild-docker.bat` yhdistää backendin ja MySQL:n verkkoon `ai-fish-sort-net`
ja käyttää siellä osoitetta `aifishsort_mysql:3306`. Tämä toimii riippumatta siitä,
mihin oman koneen osoitteeseen tai porttiin MySQL on julkaistu. Tarvittaessa kontin
osoitteen voi korvata ympäristömuuttujilla `FISH_DB_HOST` ja `FISH_DB_PORT`.
Bearer-avain tulee asetuksesta `SORTER_API_BEARER_TOKEN`; sitä käytetään kaikkien koneen
`/api/v1`-datahakujen ja lähetysten Authorization-otsakkeessa. Dashboard käyttää julkista
`/api/dashboard`-lukureittiä ja pitää palvelimen avaimen bäkkärissä.

### 3. Käynnistä sovellus Dockerilla

Kun tietokanta on käynnissä ja yhdistämisosoite on oikein, aja seuraava komento:

```bash
rebuild-docker
```

Tämä komento sulkee olemassa olevan kontin, rakentaa tarvittavat osat uudelleen ja käynnistää kontin uudestaan.

### 4. Vaihtoehtoinen käynnistystapa

Jos Node.js on asennettuna suoraan koneelle, sovelluksen voi käynnistää myös ilman Dockeria komennolla:

```bash
npm start
```

Tätä tapaa voidaan käyttää esimerkiksi kehitysympäristössä, jos halutaan ajaa Node.js-sovellusta paikallisesti ilman Docker-konttia.

Paikallisen Bazzite/Podman-kehityksen `start.sh`, `start-database.sh` ja `rebuild.sh`
ovat kehityskäyttöä varten. Linux-tuotantopalvelin päivitetään `deploy.sh`-tiedostolla;
Windowsilta saman etäpäivityksen tekee `deploy.bat`.

### 5. Paikallinen testidata
Uuden tyhjän kehityskannan voi alustaa komennolla `npm run db:migrate` ja halutessaan
täyttää demodatalla komennolla `npm run db:seed` ennen sovelluksen ensimmäistä käynnistystä.
Vain paikallisen kehityskannan voi tarvittaessa tyhjentää ja luoda uudelleen komennolla:
```bash
resetDatabase
```
**Komento poistaa tietokannan sisällön. Sitä ei käytetä tuotannossa eikä päivityksissä.**
Demoseedaukseen kuuluu oletusylläpitäjä `admin` / `admin123`; tuotantopalvelin ei käytä sitä.

Kun demokalalajit, lajitteluyksiköt ja erät ovat valmiina, aja Windowsissa `generate-week.bat`.
Linuxin palvelinasennuksessa vastaava komento on `./generate-week.sh`.
Nimi on säilytetty yhteensopivuuden vuoksi. Generaattori luo 45 000 havaintoa viimeisten
63 päivän ajalle kuluva päivä mukaan lukien. Etusivu avautuu samalle ajanjaksolle.
Uusi ajo korvaa vain tämän generaattorin edellisen aineiston. Muut havainnot säilyvät.

`generate-data.bat` lisää yksittäisiä satunnaisia kalahavaintoja API-rajapinnan kautta.

## Huomioitavaa

AI Fish Sort -järjestelmä on vielä kehitysvaiheessa. Lopullista lajittelulaitetta ei ole vielä käytössä, eikä lopullinen kerättävä datasisältö ole täysin varmistunut.

Tästä syystä järjestelmä pyritään pitämään mahdollisimman modulaarisena. Toteutus voi muuttua hankkeen edetessä, kun lajittelulaitteesta, datasta ja loppukäyttäjien tarpeista saadaan tarkempaa tietoa.
