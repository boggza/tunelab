/* ============================================================
   MARKETPLACES
   "Buy one for real" links for every car, in any country.
   Big national car marketplaces are listed per country. Where a site's
   own search address isn't public, the link is a Google search of that
   site, which always works. Facebook Marketplace and a general web
   search are added for every country.
   ============================================================ */

const COUNTRIES = ('AF:Afghanistan|AL:Albania|DZ:Algeria|AD:Andorra|AO:Angola|AG:Antigua and Barbuda|AR:Argentina|AM:Armenia|' +
  'AU:Australia|AT:Austria|AZ:Azerbaijan|BS:Bahamas|BH:Bahrain|BD:Bangladesh|BB:Barbados|BY:Belarus|BE:Belgium|BZ:Belize|' +
  'BJ:Benin|BT:Bhutan|BO:Bolivia|BA:Bosnia and Herzegovina|BW:Botswana|BR:Brazil|BN:Brunei|BG:Bulgaria|BF:Burkina Faso|' +
  'BI:Burundi|CV:Cabo Verde|KH:Cambodia|CM:Cameroon|CA:Canada|CF:Central African Republic|TD:Chad|CL:Chile|CN:China|' +
  'CO:Colombia|KM:Comoros|CG:Congo|CD:Congo (DRC)|CR:Costa Rica|CI:Côte d\'Ivoire|HR:Croatia|CU:Cuba|CY:Cyprus|CZ:Czechia|' +
  'DK:Denmark|DJ:Djibouti|DM:Dominica|DO:Dominican Republic|EC:Ecuador|EG:Egypt|SV:El Salvador|GQ:Equatorial Guinea|' +
  'ER:Eritrea|EE:Estonia|SZ:Eswatini|ET:Ethiopia|FJ:Fiji|FI:Finland|FR:France|GA:Gabon|GM:Gambia|GE:Georgia|DE:Germany|' +
  'GH:Ghana|GR:Greece|GD:Grenada|GT:Guatemala|GN:Guinea|GW:Guinea-Bissau|GY:Guyana|HT:Haiti|HN:Honduras|HK:Hong Kong|' +
  'HU:Hungary|IS:Iceland|IN:India|ID:Indonesia|IR:Iran|IQ:Iraq|IE:Ireland|IL:Israel|IT:Italy|JM:Jamaica|JP:Japan|JO:Jordan|' +
  'KZ:Kazakhstan|KE:Kenya|KI:Kiribati|XK:Kosovo|KW:Kuwait|KG:Kyrgyzstan|LA:Laos|LV:Latvia|LB:Lebanon|LS:Lesotho|LR:Liberia|' +
  'LY:Libya|LI:Liechtenstein|LT:Lithuania|LU:Luxembourg|MO:Macau|MG:Madagascar|MW:Malawi|MY:Malaysia|MV:Maldives|ML:Mali|' +
  'MT:Malta|MH:Marshall Islands|MR:Mauritania|MU:Mauritius|MX:Mexico|FM:Micronesia|MD:Moldova|MC:Monaco|MN:Mongolia|' +
  'ME:Montenegro|MA:Morocco|MZ:Mozambique|MM:Myanmar|NA:Namibia|NR:Nauru|NP:Nepal|NL:Netherlands|NZ:New Zealand|NI:Nicaragua|' +
  'NE:Niger|NG:Nigeria|KP:North Korea|MK:North Macedonia|NO:Norway|OM:Oman|PK:Pakistan|PW:Palau|PS:Palestine|PA:Panama|' +
  'PG:Papua New Guinea|PY:Paraguay|PE:Peru|PH:Philippines|PL:Poland|PT:Portugal|PR:Puerto Rico|QA:Qatar|RO:Romania|RU:Russia|' +
  'RW:Rwanda|KN:Saint Kitts and Nevis|LC:Saint Lucia|VC:Saint Vincent and the Grenadines|WS:Samoa|SM:San Marino|' +
  'ST:São Tomé and Príncipe|SA:Saudi Arabia|SN:Senegal|RS:Serbia|SC:Seychelles|SL:Sierra Leone|SG:Singapore|SK:Slovakia|' +
  'SI:Slovenia|SB:Solomon Islands|SO:Somalia|ZA:South Africa|KR:South Korea|SS:South Sudan|ES:Spain|LK:Sri Lanka|SD:Sudan|' +
  'SR:Suriname|SE:Sweden|CH:Switzerland|SY:Syria|TW:Taiwan|TJ:Tajikistan|TZ:Tanzania|TH:Thailand|TL:Timor-Leste|TG:Togo|' +
  'TO:Tonga|TT:Trinidad and Tobago|TN:Tunisia|TR:Türkiye|TM:Turkmenistan|TV:Tuvalu|UG:Uganda|UA:Ukraine|' +
  'AE:United Arab Emirates|GB:United Kingdom|US:United States|UY:Uruguay|UZ:Uzbekistan|VU:Vanuatu|VA:Vatican City|' +
  'VE:Venezuela|VN:Vietnam|YE:Yemen|ZM:Zambia|ZW:Zimbabwe')
  .split('|').map(s => { const [code, name] = s.split(':'); return { code, name }; });

const COUNTRY_NAME = Object.fromEntries(COUNTRIES.map(c => [c.code, c.name]));

const EBAY = {
  US: 'ebay.com', GB: 'ebay.co.uk', DE: 'ebay.de', FR: 'ebay.fr', IT: 'ebay.it', ES: 'ebay.es', CA: 'ebay.ca',
  AU: 'ebay.com.au', AT: 'ebay.at', CH: 'ebay.ch', IE: 'ebay.ie', NL: 'ebay.nl', PL: 'ebay.pl', SG: 'ebay.com.sg',
  MY: 'ebay.com.my', PH: 'ebay.ph', HK: 'ebay.com.hk'
};

// [name, domain, the site's own search address (optional)]
// {q} = "Make Model", {plus} = Make+Model, {dash} = make-model
const MARKETS = {
  US: [['Autotrader', 'autotrader.com'], ['Cars.com', 'cars.com'], ['CarGurus', 'cargurus.com'], ['Bring a Trailer', 'bringatrailer.com'], ['Cars & Bids', 'carsandbids.com'], ['Craigslist', 'craigslist.org']],
  CA: [['AutoTrader.ca', 'autotrader.ca'], ['Kijiji Autos', 'kijiji.ca']],
  MX: [['Mercado Libre', 'mercadolibre.com.mx', 'https://listado.mercadolibre.com.mx/{dash}'], ['Seminuevos', 'seminuevos.com'], ['Kavak', 'kavak.com']],
  BR: [['Mercado Livre', 'mercadolivre.com.br', 'https://lista.mercadolivre.com.br/{dash}'], ['Webmotors', 'webmotors.com.br'], ['OLX', 'olx.com.br'], ['iCarros', 'icarros.com.br']],
  AR: [['Mercado Libre', 'mercadolibre.com.ar', 'https://listado.mercadolibre.com.ar/{dash}']],
  CL: [['Mercado Libre', 'mercadolibre.cl', 'https://listado.mercadolibre.cl/{dash}'], ['Chileautos', 'chileautos.cl'], ['Yapo', 'yapo.cl']],
  CO: [['Mercado Libre', 'mercadolibre.com.co', 'https://listado.mercadolibre.com.co/{dash}'], ['TuCarro', 'tucarro.com.co']],
  PE: [['Mercado Libre', 'mercadolibre.com.pe', 'https://listado.mercadolibre.com.pe/{dash}'], ['Neoauto', 'neoauto.com']],
  UY: [['Mercado Libre', 'mercadolibre.com.uy', 'https://listado.mercadolibre.com.uy/{dash}']],
  VE: [['Mercado Libre', 'mercadolibre.com.ve', 'https://listado.mercadolibre.com.ve/{dash}']],
  EC: [['Mercado Libre', 'mercadolibre.com.ec', 'https://listado.mercadolibre.com.ec/{dash}'], ['Patiotuerca', 'patiotuerca.com']],
  GB: [['AutoTrader UK', 'autotrader.co.uk'], ['PistonHeads', 'pistonheads.com'], ['Gumtree', 'gumtree.com'], ['Car & Classic', 'carandclassic.com']],
  IE: [['DoneDeal', 'donedeal.ie'], ['Carzone', 'carzone.ie']],
  DE: [['mobile.de', 'mobile.de'], ['AutoScout24', 'autoscout24.de'], ['Kleinanzeigen', 'kleinanzeigen.de']],
  AT: [['willhaben', 'willhaben.at'], ['AutoScout24', 'autoscout24.at'], ['gebrauchtwagen.at', 'gebrauchtwagen.at']],
  CH: [['AutoScout24', 'autoscout24.ch'], ['tutti.ch', 'tutti.ch'], ['Ricardo', 'ricardo.ch']],
  LI: [['AutoScout24', 'autoscout24.ch']],
  FR: [['Leboncoin', 'leboncoin.fr', 'https://www.leboncoin.fr/recherche?category=2&text={q}'], ['La Centrale', 'lacentrale.fr'], ['AutoScout24', 'autoscout24.fr']],
  BE: [['2dehands', '2dehands.be', 'https://www.2dehands.be/q/{plus}/'], ['AutoScout24', 'autoscout24.be'], ['Gocar', 'gocar.be']],
  NL: [['Marktplaats', 'marktplaats.nl', 'https://www.marktplaats.nl/q/{plus}/'], ['AutoScout24', 'autoscout24.nl'], ['Gaspedaal', 'gaspedaal.nl']],
  LU: [['AutoScout24', 'autoscout24.lu'], ['LuxAuto', 'luxauto.lu']],
  IT: [['Subito', 'subito.it'], ['AutoScout24', 'autoscout24.it'], ['Automobile.it', 'automobile.it']],
  ES: [['coches.net', 'coches.net'], ['Milanuncios', 'milanuncios.com'], ['Wallapop', 'wallapop.com'], ['AutoScout24', 'autoscout24.es']],
  PT: [['Standvirtual', 'standvirtual.com'], ['OLX', 'olx.pt', 'https://www.olx.pt/ads/q-{dash}/'], ['CustoJusto', 'custojusto.pt']],
  PL: [['Otomoto', 'otomoto.pl'], ['OLX', 'olx.pl', 'https://www.olx.pl/oferty/q-{dash}/'], ['Allegro', 'allegro.pl']],
  CZ: [['Sauto', 'sauto.cz'], ['TipCars', 'tipcars.com'], ['Bazoš', 'bazos.cz']],
  SK: [['Autobazar.eu', 'autobazar.eu'], ['Bazoš', 'bazos.sk']],
  HU: [['Használtautó', 'hasznaltauto.hu'], ['Jófogás', 'jofogas.hu']],
  RO: [['Autovit', 'autovit.ro'], ['OLX', 'olx.ro', 'https://www.olx.ro/oferte/q-{dash}/']],
  BG: [['mobile.bg', 'mobile.bg'], ['OLX', 'olx.bg', 'https://www.olx.bg/ads/q-{dash}/'], ['cars.bg', 'cars.bg']],
  GR: [['Car.gr', 'car.gr'], ['xe.gr', 'xe.gr']],
  CY: [['Bazaraki', 'bazaraki.com']],
  HR: [['Njuškalo', 'njuskalo.hr'], ['Index Oglasi', 'index.hr']],
  SI: [['Avto.net', 'avto.net'], ['Bolha', 'bolha.com']],
  RS: [['Polovni Automobili', 'polovniautomobili.com'], ['KupujemProdajem', 'kupujemprodajem.com']],
  BA: [['OLX.ba', 'olx.ba']],
  MK: [['Pazar3', 'pazar3.mk']],
  AL: [['Merrjep', 'merrjep.al']],
  UA: [['AUTO.RIA', 'auto.ria.com'], ['OLX', 'olx.ua']],
  RU: [['Avito', 'avito.ru', 'https://www.avito.ru/rossiya?q={plus}'], ['Auto.ru', 'auto.ru'], ['Drom', 'drom.ru']],
  BY: [['av.by', 'av.by'], ['Kufar', 'kufar.by']],
  KZ: [['Kolesa.kz', 'kolesa.kz'], ['OLX', 'olx.kz']],
  GE: [['MyAuto', 'myauto.ge']],
  TR: [['sahibinden', 'sahibinden.com'], ['arabam.com', 'arabam.com']],
  SE: [['Blocket', 'blocket.se'], ['Bytbil', 'bytbil.com']],
  NO: [['FINN', 'finn.no']],
  DK: [['Bilbasen', 'bilbasen.dk'], ['DBA', 'dba.dk']],
  FI: [['Nettiauto', 'nettiauto.com'], ['Tori', 'tori.fi']],
  IS: [['Bland', 'bland.is']],
  EE: [['Auto24', 'auto24.ee']],
  LV: [['SS.lv', 'ss.lv']],
  LT: [['Autoplius', 'autoplius.lt']],
  MT: [['Maltapark', 'maltapark.com']],
  JP: [['Goo-net', 'goo-net.com'], ['CarSensor', 'carsensor.net'], ['Yahoo! Auctions', 'auctions.yahoo.co.jp']],
  KR: [['Encar', 'encar.com'], ['KB Chachacha', 'kbchachacha.com']],
  CN: [['Autohome (che168)', 'che168.com'], ['Guazi', 'guazi.com']],
  TW: [['8891', '8891.com.tw'], ['Carousell', 'carousell.com.tw']],
  HK: [['28Car', '28car.com'], ['Carousell', 'carousell.com.hk']],
  SG: [['sgCarMart', 'sgcarmart.com'], ['Carousell', 'carousell.sg']],
  MY: [['Mudah', 'mudah.my'], ['Carlist', 'carlist.my'], ['Carousell', 'carousell.com.my']],
  TH: [['One2car', 'one2car.com'], ['Kaidee', 'kaidee.com']],
  VN: [['Chợ Tốt Xe', 'chotot.com'], ['Bonbanh', 'bonbanh.com']],
  ID: [['OLX', 'olx.co.id', 'https://www.olx.co.id/items/q-{dash}'], ['Mobil123', 'mobil123.com']],
  PH: [['AutoDeal', 'autodeal.com.ph'], ['Carousell', 'carousell.ph'], ['Philkotse', 'philkotse.com']],
  IN: [['CarDekho', 'cardekho.com'], ['CarWale', 'carwale.com'], ['OLX', 'olx.in', 'https://www.olx.in/items/q-{dash}'], ['Cars24', 'cars24.com']],
  PK: [['PakWheels', 'pakwheels.com'], ['OLX', 'olx.com.pk', 'https://www.olx.com.pk/items/q-{dash}']],
  BD: [['Bikroy', 'bikroy.com']],
  LK: [['Riyasewana', 'riyasewana.com'], ['ikman', 'ikman.lk']],
  NP: [['Hamrobazar', 'hamrobazaar.com']],
  AE: [['dubizzle', 'dubizzle.com'], ['YallaMotor', 'yallamotor.com']],
  SA: [['Haraj', 'haraj.com.sa'], ['Syarah', 'syarah.com'], ['YallaMotor', 'yallamotor.com']],
  QA: [['Qatar Living', 'qatarliving.com'], ['YallaMotor', 'yallamotor.com']],
  KW: [['YallaMotor', 'yallamotor.com']],
  BH: [['YallaMotor', 'yallamotor.com']],
  OM: [['YallaMotor', 'yallamotor.com']],
  JO: [['OpenSooq', 'opensooq.com']],
  LB: [['OLX Lebanon', 'olx.com.lb']],
  EG: [['Hatla2ee', 'hatla2ee.com'], ['Dubizzle Egypt', 'dubizzle.com.eg']],
  IL: [['Yad2', 'yad2.co.il']],
  MA: [['Avito.ma', 'avito.ma'], ['Moteur.ma', 'moteur.ma']],
  DZ: [['Ouedkniss', 'ouedkniss.com']],
  TN: [['Tayara', 'tayara.tn'], ['Automobile.tn', 'automobile.tn']],
  ZA: [['AutoTrader SA', 'autotrader.co.za'], ['Cars.co.za', 'cars.co.za'], ['Gumtree', 'gumtree.co.za']],
  NG: [['Jiji', 'jiji.ng', 'https://jiji.ng/search?query={q}']],
  KE: [['Jiji', 'jiji.co.ke', 'https://jiji.co.ke/search?query={q}']],
  GH: [['Jiji', 'jiji.com.gh', 'https://jiji.com.gh/search?query={q}']],
  AU: [['carsales', 'carsales.com.au'], ['Gumtree', 'gumtree.com.au'], ['Drive', 'drive.com.au']],
  NZ: [['Trade Me', 'trademe.co.nz'], ['Turners', 'turners.co.nz']]
};

// the most likely country for a language, when the browser only gives a language
const LANG_REGION = {
  de: 'DE', fr: 'FR', es: 'ES', it: 'IT', pt: 'PT', nl: 'NL', pl: 'PL', cs: 'CZ', sk: 'SK', hu: 'HU', ro: 'RO',
  bg: 'BG', el: 'GR', hr: 'HR', sl: 'SI', sr: 'RS', uk: 'UA', ru: 'RU', tr: 'TR', sv: 'SE', nb: 'NO', nn: 'NO',
  no: 'NO', da: 'DK', fi: 'FI', et: 'EE', lv: 'LV', lt: 'LT', is: 'IS', ja: 'JP', ko: 'KR', zh: 'CN', th: 'TH',
  vi: 'VN', id: 'ID', ms: 'MY', hi: 'IN', ar: 'AE', he: 'IL', fa: 'IR', en: 'US'
};

const REGION_KEY = 'tunelab.region';

function detectRegion() {
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en-US'];
  for (const l of langs) {
    const m = /[-_]([A-Za-z]{2})\b/.exec(l);
    if (m && COUNTRY_NAME[m[1].toUpperCase()]) return m[1].toUpperCase();
  }
  return LANG_REGION[String(langs[0]).slice(0, 2).toLowerCase()] || 'US';
}

function getRegion() {
  try {
    const saved = localStorage.getItem(REGION_KEY);
    if (saved && COUNTRY_NAME[saved]) return saved;
  } catch (e) { /* storage blocked */ }
  return detectRegion();
}

function setRegion(code) {
  if (!COUNTRY_NAME[code]) return;
  try { localStorage.setItem(REGION_KEY, code); } catch (e) { /* storage blocked */ }
}

function regionOptions(selected) {
  return COUNTRIES.slice().sort((a, b) => a.name.localeCompare(b.name))
    .map(c => `<option value="${c.code}"${c.code === selected ? ' selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
}

// what people type on a marketplace: make and model, without generation codes
function marketQuery(car) {
  return `${car.make} ${car.model.replace(/\([^)]*\)/g, ' ')}`.replace(/\s+/g, ' ').trim();
}

function fillTemplate(template, query) {
  const words = query.split(' ').filter(Boolean);
  return template
    .replace('{q}', encodeURIComponent(query))
    .replace('{plus}', words.map(encodeURIComponent).join('+'))
    .replace('{dash}', slugify(query));
}

function siteSearch(domain, query, code) {
  const q = encodeURIComponent(`site:${domain} ${query}`);
  // Google isn't reachable in mainland China
  return code === 'CN' ? `https://www.baidu.com/s?wd=${q}` : `https://www.google.com/search?q=${q}`;
}

/* ---------- shopping for the parts of a build ----------
   What to search for, per part. {car} becomes "Make Model". */
const SHOP = {
  front: { lip: '{car} front lip', splitter: '{car} front splitter', sport: '{car} sport front bumper', race: '{car} race front bumper' },
  skirts: { sport: '{car} side skirts', carbon: '{car} carbon side skirts' },
  rear: { diffuser: '{car} rear diffuser', race: '{car} carbon rear diffuser', sport: '{car} sport rear bumper', gt: '{car} GT rear bumper' },
  fenders: { wide: '{car} widebody kit', bolt: '{car} bolt on fender flares', front: '{car} wide front fenders', rear: '{car} wide rear fenders' },
  hood: { vented: '{car} vented hood', carbon: '{car} carbon hood', carbonvent: '{car} vented carbon hood' },
  spoiler: { lip: '{car} lip spoiler', ducktail: '{car} ducktail spoiler', gt: '{car} GT wing', swan: '{car} swan neck wing', roof: '{car} roof spoiler' },
  mirrors: { sport: '{car} sport side mirrors', carbon: '{car} carbon side mirrors', race: 'universal racing side mirrors' },
  roofAcc: { rack: '{car} roof rails', box: 'roof cargo box', lightbar: 'LED light bar roof', scoop: 'roof scoop' },
  wheelStyle: { '5spoke': '5 spoke wheels {car}', multi: 'multi spoke wheels {car}', mesh: 'mesh wheels {car}', ysplit: 'forged wheels {car}', dish: 'deep dish wheels {car}', turbine: 'turbine wheels {car}', steel: 'steel wheels {car}' },
  tires: { sport: 'sport tires', semislick: 'semi slick tires', drift: 'drift tires', offroad: 'all terrain tires', whitewall: 'whitewall tires' },
  intake: { cai: '{car} cold air intake', carbon: '{car} carbon intake' },
  exhaust: { catback: '{car} cat back exhaust', valved: '{car} valved titanium exhaust', straight: '{car} straight pipe exhaust' },
  ecu: { s1: '{car} stage 1 tune', s2: '{car} stage 2 tune', s3: '{car} stage 3 tune' },
  induction: { turbo: '{car} turbo kit', twin: '{car} twin turbo kit', sc: '{car} supercharger kit' },
  intercooler: { fmic: '{car} front mount intercooler' },
  nitrous: { n50: 'nitrous kit', n100: 'nitrous kit', n150: 'nitrous kit' },
  trans: { manual: '{car} short shifter', dct: '{car} dual clutch gearbox', seq: 'sequential gearbox' },
  diff: { lsd: '{car} limited slip differential', elsd: '{car} electronic LSD' },
  suspension: { springs: '{car} lowering springs', coilovers: '{car} coilovers', air: '{car} air suspension', rally: '{car} rally suspension', lift: '{car} lift kit' },
  swaybars: { sport: '{car} sway bars', adjustable: '{car} adjustable sway bars' },
  rotor: { drilled: '{car} drilled brake rotors', slotted: '{car} slotted brake rotors', both: '{car} drilled slotted brake rotors', wave: '{car} wave brake rotors' },
  brakes: { sport: '{car} brake pads', street: '{car} 4 piston brake kit', race: '{car} racing brake kit', bbk: '{car} big brake kit', ceramic: '{car} carbon ceramic brakes' },
  headlights: { xenon: '{car} xenon headlights', led: '{car} LED headlights', ice: '{car} ice blue headlight bulbs', yellow: 'selective yellow headlight bulbs' },
  taillights: { smoked: '{car} smoked taillights', led: '{car} LED taillights', clear: '{car} clear taillights' },
  seatType: { comfort: '{car} heated seats', sport: '{car} sport seats', bucket: 'fixed back bucket seat', carbonshell: 'carbon racing seat' },
  seatMaterial: { leather: '{car} leather seat covers', alcantara: '{car} alcantara seat covers', quilted: '{car} diamond stitched seat covers', fabric: '{car} fabric seat covers', vinyl: 'vintage vinyl seat covers' },
  steering: { sport: '{car} flat bottom steering wheel', deepdish: 'deep dish steering wheel quick release', race: 'race steering wheel buttons', yoke: '{car} yoke steering wheel' },
  steeringMaterial: { leather: '{car} leather steering wheel', alcantara: '{car} alcantara steering wheel', carbon: '{car} carbon steering wheel', wood: 'wood steering wheel' },
  dashMaterial: { leather: '{car} leather dashboard cover', alcantara: '{car} alcantara dashboard', carbon: '{car} carbon dashboard trim' },
  trim: { piano: '{car} piano black interior trim', carbon: '{car} carbon interior trim', aluminum: '{car} aluminum interior trim', wood: '{car} wood interior trim', matte: '{car} interior trim wrap', paint: '{car} interior trim' },
  gauges: { digital: '{car} digital instrument cluster', race: 'race dash display', retro: 'retro chrome gauges', analog: '{car} instrument cluster' },
  screen: { touch: '{car} touchscreen radio', big: '{car} android tablet screen', radio: 'retro car radio' },
  knob: { aluminum: 'aluminum shift knob', titanium: 'titanium shift knob', leather: 'leather shift knob', wood: 'wood shift knob', crystal: 'crystal shift knob' },
  pedals: { aluminum: '{car} aluminum pedals' },
  cage: { half: '{car} roll bar', full: '{car} roll cage' },
  harness: { '4pt': '4 point racing harness', '6pt': '6 point racing harness' },
  rearSeats: { delete: '{car} rear seat delete' },
  sound: { premium: '{car} speaker upgrade', competition: 'car subwoofer amplifier' }
};
const SHOP_EXTRAS = { underglow: 'car underglow kit', mudflaps: '{car} mud flaps', towhook: 'tow hook', canards: 'front bumper canards', gaugePod: '{car} a pillar gauge pod', extinguisher: 'car fire extinguisher', ambient: 'car ambient lighting kit' };

/* [{ name, url, how }] — a search for every part of this build that isn't stock. keys = which part keys to look at */
function shopLinks(car, cfg, def, keys, code) {
  const carName = marketQuery(car);
  const out = [], seen = new Set();
  for (const key of keys) {
    let what = null, label = null;
    if (SHOP_EXTRAS[key] && cfg[key] === true) { what = SHOP_EXTRAS[key]; label = SHOP_EXTRAS[key].replace('{car} ', ''); }
    else if (SHOP[key] && cfg[key] !== def[key] && SHOP[key][cfg[key]]) {
      what = SHOP[key][cfg[key]];
      label = (findOpt(key, cfg[key]) || {}).name || what;
    }
    if (!what) continue;
    const query = what.replace('{car}', carName);
    if (seen.has(query)) continue;
    seen.add(query);
    const shop = code === 'CN'
      ? { url: `https://s.taobao.com/search?q=${encodeURIComponent(query)}`, how: 'Taobao' }
      : EBAY[code]
        ? { url: fillTemplate(`https://www.${EBAY[code]}/sch/i.html?_nkw={plus}`, query), how: EBAY[code].replace(/^ebay/, 'eBay') }
        : { url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query)}`, how: 'Google Shopping' };
    out.push({ name: label, ...shop });
  }
  return out;
}

/* [{ name, url, how }] for one car in one country, best first */
function marketLinks(car, code) {
  const query = marketQuery(car);
  const country = COUNTRY_NAME[code] || 'United States';
  const links = [];
  for (const [name, domain, own] of MARKETS[code] || []) {
    links.push(own
      ? { name, url: fillTemplate(own, query), how: 'Search on the site' }
      : { name, url: siteSearch(domain, query, code), how: code === 'CN' ? 'Baidu search of the site' : 'Google search of the site' });
  }
  if (EBAY[code]) {
    links.push({ name: EBAY[code].replace(/^ebay/, 'eBay'), url: fillTemplate(`https://www.${EBAY[code]}/sch/i.html?_nkw={plus}`, query), how: 'Search on the site' });
  }
  links.push({ name: 'Facebook Marketplace', url: fillTemplate('https://www.facebook.com/marketplace/search/?query={q}', query), how: 'Listings near you' });
  links.push(code === 'CN'
    ? { name: 'Baidu', url: `https://www.baidu.com/s?wd=${encodeURIComponent(query + ' 二手车')}`, how: 'Every listing online' }
    : { name: 'Google', url: `https://www.google.com/search?q=${encodeURIComponent(`${query} for sale ${country}`)}`, how: `Every listing in ${country}` });
  return links;
}
