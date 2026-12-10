# Linux-palvelin

Palvelin: `aifishsort@20.50.255.164`, Ubuntu 24.04. Sovellus:
`https://aifishsort.westeurope.cloudapp.azure.com`.
Git-työkopio: `/home/aifishsort/AI-Fish-Sort`.

## Rakenne

- `docker-compose.yml`: palvelimen MySQL 8.4, kertaluonteinen `migrate` ja `api`.
- `api` ja `migrate` rakennetaan tämän repon Dockerfilestä. Niillä on `pull_policy: never`.
  Vain ulkoiset Node.js- ja MySQL-pohjaimaget ladataan rekisteristä.
- MySQL on sisäverkossa, ilman julkaistua porttia. Data on `aifishsort_mysql_data`-volumessa.
- API julkaistaan vain osoitteeseen `127.0.0.1:3000`. Isäntäkoneen Nginx tarjoaa HTTPS:n.
- Docker-verkko on `172.30.50.0/24`. Nginx tulee API:lle gateway-osoitteesta `172.30.50.1`.
  `TRUST_PROXY` luottaa vain tähän osoitteeseen. Nginx korvaa asiakkaan forwarding-otsakkeet.
- Tuotannossa sovellus ei suorita `sequelize.sync()`-kutsua. Kaikki taulut, myös Sessions,
  alustetaan migraatioilla ennen backendin käynnistymistä.
- Windowsin paikallinen tietokanta käyttää erillistä `docker-compose.local.yml`-tiedostoa
  ja vanhaa Compose-projektinimeä. Linuxin käyttöönotto ei siirrä paikallista dataa.
  Windowsin backend-kontti käyttää yhteistä paikallista Docker-verkkoa `ai-fish-sort-net`.
  Natiivi `npm start` käyttää `.env`:n `DB_HOST`/`DB_PORT`-asetuksia; MySQL:n julkaisu
  rajataan `LOCAL_DB_BIND_ADDRESS`-osoitteeseen.
- Windowsin `rebuild-docker.bat` ja Bazziten Podman-käynnistimet käyttävät kehitystilaa
  ja HTTP:tä. Niiden automaattinen taulujen luonti säilyy. Näitä käynnistimiä ei käytetä
  Linux-tuotantopalvelimella; siellä `deploy.sh` huolehtii migraatioista.

## Ensiasennus

1. Asenna Ubuntuun Docker Engine, Compose, Nginx ja Certbot: `bash ops/install-ubuntu.sh`.
   Avaa uusi SSH-yhteys, jotta docker-ryhmä tulee voimaan.
2. Kloonaa `https://github.com/xamkfi/AI-Fish-Sort.git` yllä mainittuun hakemistoon.
3. Kopioi `.env.server.example` palvelimen `.env`:ksi ja täytä erilliset satunnaiset
   salaisuudet. Suojaa tiedosto `chmod 600 .env`. DB_USER ei saa olla root.
   Täytetty `.env` ei kuulu Gitiin, build-kontekstiin eikä varmuuskopioiden julkiseen jakoon.
4. Aja `bash deploy.sh --no-pull`. Tämä rakentaa imaget, käynnistää tietokannan,
   suorittaa migraatiot ja varmistaa API:n health-tarkistuksen.
5. Luo ylläpitäjä syöttämällä JSON stdinistä komennolle
   `docker compose exec -T api node bin/create-admin.js`. Muoto on
   `{"username":"admin","password":"vähintään 16 merkkiä"}`. Käytä salasanojen hallintaa
   tai suojattua tiedostoa; älä kirjoita oikeaa salasanaa komentohistoriaan.
   Komento ei korvaa olemassa olevaa käyttäjää. Demoseedauksia ei ajeta.
6. Azure Public IP -resurssin DNS-nimen tulee osoittaa palvelimen IP-osoitteeseen.
   Azure NSG:n ja mahdollisen isäntäkoneen palomuurin tulee sallia TCP 80/443.
   Aja `bash ops/configure-https.sh aifishsort.westeurope.cloudapp.azure.com`.
   Skripti hankkii Let's Encrypt -varmenteen, asettaa HTTP→HTTPS-ohjauksen ja uusintatimerin.
   Halutun ACME-sähköpostin voi antaa ympäristömuuttujalla `ACME_EMAIL`.
7. Asenna päivittäinen tietokantavarmistus: `bash ops/install-backup-timer.sh`.

Tietokanta alkaa tyhjänä lukuun ottamatta migraatioiden metatietoja ja luotua ylläpitäjää.
Lisää kalalajit, lajittelupisteet ja muut tarvittavat perustiedot käyttöliittymästä/API:sta.
Älä aja `db:reset`-, `db:seed`- tai `docker compose down -v` -komentoja tuotantopäivityksessä.

## Tavallinen päivitys

Vie tarkistetut muutokset GitHubin `main`-haaraan. Palvelimella:

```bash
cd /home/aifishsort/AI-Fish-Sort
bash deploy.sh
```

Windowsilta saman voi käynnistää projektin `deploy.bat`-tiedostolla.
SSH-avaimen oletus on `%USERPROFILE%\.ssh\ZK-VM-LINUX-AIFISHSORT1D_key.pem`.
`FISH_SSH_HOST` ja `FISH_SSH_KEY` voivat korvata oletukset.

Skripti kieltäytyy paikallisista Git-muutoksista tai haarojen erkaantumisesta.
Se hakee `git pull --ff-only origin main`, rakentaa uuden imagen ennen käyttökatkoa,
pysäyttää API:n kirjoitukset, varmistaa tietokannan, ajaa migraatiot ja käynnistää uuden API:n.
Päivitys aiheuttaa lyhyen katkon; tämä ei ole katkeamaton rinnakkaisjulkaisu.
MySQL-konttia ei päivityksessä korvata eikä sen volumea poisteta.
MySQL-version päivitys on erillinen varmistettava työ.

Imaget merkitään Git-commitin tunnisteella. Nykyinen ja edellinen onnistunut versio sekä
historia tallennetaan Gitin ulkopuolelle `.deploy/`-hakemistoon.
Käsin tehtävissä Compose-komennoissa käytä oikeaa imageversiota:

```bash
export APP_VERSION=$(cat .deploy/current-version)
docker compose ps
docker compose logs --tail 80 api db
curl --fail https://aifishsort.westeurope.cloudapp.azure.com/health
```

GitHubiin pääsy on julkiselle repolle anonyymi HTTPS. Kirjoitusoikeus tarvitaan vain
kehittäjän koneella pushiin. Jos repo muuttuu yksityiseksi, lisää palvelimelle erillinen
vain lukuun oikeuttava deploy-avain.

## Varmistukset ja palautus

`bash ops/backup.sh` tekee johdonmukaisen SQL-varmistuksen hakemistoon
`/home/aifishsort/backups`. Systemd-timer ajaa sen päivittäin noin klo 03.15 Suomen aikaa.
Varmistuksia ei poisteta automaattisesti; seuraa levytilaa ja sovi säilytysaika.
SQL-varmistus sisältää myös ylläpitäjien salasanatiivisteet ja mahdolliset istunnot,
joten sitä on käsiteltävä luottamuksellisena.

Palvelimella oleva varmistus ei suojaa koko VM:n menetykseltä. Kopioi varmistukset
säännöllisesti myös palvelimen ulkopuolelle. Windowsin `backup.bat` ottaa tuoreen varmistuksen
ja kopioi sen sekä palvelimen `.env`:n tämän projektin `backups/`-kansioon Gitin ulkopuolelle.
Skripti rajaa kansion oikeudet nykyiselle Windows-käyttäjälle ja SYSTEM-tilille.
Säilytä `.env` myös turvallisessa salaisuuksien säilytyspaikassa.
Azure Backup / muu automaattinen ulkoinen kohde määritetään
erikseen käytettävissä olevan tallennuspalvelun ja oikeuksien mukaan.

Ennen palautusta pysäytä API, varmista nykytilanne ja testaa SQL-varmistus erillisessä
kannassa. Palauta vasta sitten valittu varmistus oikeaan kantaan. Koodiversion palautus
ei peru jo tehtyä tietokantamigraatiota: varmista ensin skeeman yhteensopivuus tai palauta
sekä varmistus että siihen kuuluva Git-/imageversio. Vanhat imaget säilytetään.

Jos build epäonnistuu, vanha API jatkaa. Jos migraatio tai health-tarkistus epäonnistuu,
skripti pysähtyy ja säilyttää kannan, varmistukset ja vanhan imagen. Epäonnistuneen
migraation jälkeen ei tehdä automaattista skeeman peruutusta.

## Tarkistukset

- `npm test`: autentikointi, rajoitukset, asetukset, health ja tuotannon käynnistys.
- Tuore MySQL 8.4: kaikki migraatiot, tyhjät datataulut ja ylläpitäjän kirjautuminen.
- HTTPS: varmenne, HTTP-ohjaus, Secure/HttpOnly/SameSite-eväste ja API:n Bearer-suojaus.
- `sudo certbot renew --dry-run`: varmenteen uusinnan testi.
- Varmistuksen palautus erilliseen testikantaan ja sisällön tarkistus.
- Palvelimen uudelleenkäynnistyksen jälkeen Docker, Nginx, API, MySQL ja timerit toimivat.
