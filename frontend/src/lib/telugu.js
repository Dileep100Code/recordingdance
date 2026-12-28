const KNOWN_VILLAGES_TE = {
  amalapuram: "అమలాపురం",
  bhimavaram: "భీమవరం",
  kothapeta: "కొత్తపేట",
  razole: "రాజోలు",
  palakollu: "పాలకొల్లు",
  palakol: "పాలకొల్లు",
  narasapuram: "నరసాపురం",
  narsapur: "నరసాపురం",
  tanuku: "తణుకు",
  mummidivaram: "ముమ్మిడివరం",
  ramachandrapuram: "రామచంద్రపురం",
  rajahmundry: "రాజమండ్రి",
  rajamahendravaram: "రాజమహేంద్రవరం",
  kakinada: "కాకినాడ",
  tadepalligudem: "తాడేపల్లిగూడెం",
  gudivada: "గుడివాడ",
  eluru: "ఏలూరు",
  kovvur: "కొవ్వూరు",
  kovvuru: "కొవ్వూరు",
  nidadavole: "నిడదవోలు",
  nidadavolu: "నిడదవోలు",
  ravulapalem: "రావులపాలెం",
  mandapeta: "మండపేట",
  attili: "అత్తిలి",
  undi: "ఉండి",
  akiveedu: "ఆకివీడు",
  penugonda: "పెనుగొండ",
  penumantra: "పెనుమంత్ర",
  mogaltur: "మొగల్తూరు",
  mogalturu: "మొగల్తూరు",
  veeravasaram: "వీరవాసరం",
  ganapavaram: "గణపవరం",
  achanta: "ఆచంట",
  poduru: "పోడూరు",
  yanam: "యానాం",
  peddapuram: "పెద్దాపురం",
  samalkot: "సామర్లకోట",
  pithapuram: "పిఠాపురం",
  tuni: "తుని",
  anaparthi: "అనపర్తి",
  bikkavolu: "బిక్కవోలు",
  dowleswaram: "ధవళేశ్వరం",
  kadiam: "కడియం",
  atreyapuram: "ఆత్రేయపురం",
  ainavilli: "అయినవిల్లి",
  allavaram: "అల్లవరం",
  uppalaguptam: "ఉప్పలగుప్తం",
  katrenikona: "కాట్రేనికోన",
  sakhinetipalli: "సఖినేటిపల్లి",
  malikipuram: "మలికిపురం",
  mamidikuduru: "మామిడికుదురు",
  gannavaram: "గన్నవరం",
  vijayawada: "విజయవాడ",
  machilipatnam: "మచిలీపట్నం",
  kaikaluru: "కైకలూరు",
  nuzvid: "నూజివీడు",
  jangareddygudem: "జంగారెడ్డిగూడెం",
  chintalapudi: "చింతలపూడి",
  guntur: "గుంటూరు",
  tenali: "తెనాలి",
  bapatla: "బాపట్ల",
  repalle: "రేపల్లె",
  chirala: "చీరాల",
  ongole: "ఒంగోలు",
  nellore: "నెల్లూరు",
  tirupati: "తిరుపతి",
  visakhapatnam: "విశాఖపట్నం",
  vizag: "వైజాగ్",
  anakapalli: "అనకాపల్లి",
  vizianagaram: "విజయనగరం",
  srikakulam: "శ్రీకాకుళం",
  kurnool: "కర్నూలు",
  anantapur: "అనంతపురం",
  kadapa: "కడప",
  hyderabad: "హైదరాబాద్",
  warangal: "వరంగల్",
  hanamkonda: "హనుమకొండ",
  khammam: "ఖమ్మం",
  suryapet: "సూర్యాపేట",
  nalgonda: "నల్గొండ",
  karimnagar: "కరీంనగర్",
  nizamabad: "నిజామాబాద్",
  rural: "పరిసరాలు",
  village: "గ్రామం",
  peta: "పేట",
  palem: "పాలెం",
  puram: "పురం",
  varam: "వరం",
  gudem: "గూడెం",
  palli: "పల్లి",
  palle: "పల్లె",
  lanka: "లంక",
  padu: "పాడు",
  cheruvu: "చెరువు",
};

const CONSONANTS = [
  ["ksh", "క్ష"],
  ["chh", "ఛ"],
  ["kh", "ఖ"],
  ["gh", "ఘ"],
  ["ch", "చ"],
  ["jh", "ఝ"],
  ["th", "త"],
  ["dh", "ధ"],
  ["ph", "ఫ"],
  ["bh", "భ"],
  ["sh", "ష"],
  ["ng", "ంగ"],
  ["ny", "ఞ"],
  ["k", "క"],
  ["g", "గ"],
  ["c", "క"],
  ["j", "జ"],
  ["t", "ట"],
  ["d", "డ"],
  ["n", "న"],
  ["p", "ప"],
  ["f", "ఫ"],
  ["b", "బ"],
  ["m", "మ"],
  ["y", "య"],
  ["r", "ర"],
  ["l", "ల"],
  ["v", "వ"],
  ["w", "వ"],
  ["s", "స"],
  ["h", "హ"],
  ["z", "జ"],
  ["q", "క"],
  ["x", "క్స"],
];

const VOWELS_INDEP = [
  ["aa", "ఆ"],
  ["ee", "ఈ"],
  ["ii", "ఈ"],
  ["oo", "ఊ"],
  ["uu", "ఊ"],
  ["ai", "ఐ"],
  ["au", "ఔ"],
  ["ou", "ఔ"],
  ["a", "అ"],
  ["i", "ఇ"],
  ["u", "ఉ"],
  ["e", "ఎ"],
  ["o", "ఒ"],
];

const VOWELS_MATRA = [
  ["aa", "ా"],
  ["ee", "ీ"],
  ["ii", "ీ"],
  ["oo", "ూ"],
  ["uu", "ూ"],
  ["ai", "ై"],
  ["au", "ౌ"],
  ["ou", "ౌ"],
  ["a", ""],
  ["i", "ి"],
  ["u", "ు"],
  ["e", "ె"],
  ["o", "ొ"],
];

function transliterateWord(word) {
  const clean = word.trim().toLowerCase();
  if (!clean) return "";
  if (KNOWN_VILLAGES_TE[clean]) return KNOWN_VILLAGES_TE[clean];

  let out = "";
  let i = 0;
  const n = clean.length;

  while (i < n) {
    const ch = clean[i];
    if (!/[a-z]/.test(ch)) {
      out += ch;
      i += 1;
      continue;
    }

    const cMatch = CONSONANTS.find(([eng]) => clean.startsWith(eng, i));
    if (cMatch) {
      const [engC, telC] = cMatch;
      i += engC.length;
      const vMatch = VOWELS_MATRA.find(([eng]) => clean.startsWith(eng, i));
      if (vMatch) {
        out += telC + vMatch[1];
        i += vMatch[0].length;
      } else if (i === n) {
        out += engC === "n" || engC === "m" ? `${telC}్` : `${telC}ు`;
      } else {
        out += `${telC}్`;
      }
      continue;
    }

    const ivMatch = VOWELS_INDEP.find(([eng]) => clean.startsWith(eng, i));
    if (ivMatch) {
      out += ivMatch[1];
      i += ivMatch[0].length;
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

export function formatBilingualVillage(rawName) {
  const trimmed = rawName.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";

  // Already contains Telugu characters
  if (/[\u0C00-\u0C7F]/.test(trimmed)) {
    return trimmed;
  }

  if (/[A-Za-z]/.test(trimmed)) {
    const lower = trimmed.toLowerCase();
    const telugu = KNOWN_VILLAGES_TE[lower]
      ? KNOWN_VILLAGES_TE[lower]
      : trimmed
          .split(" ")
          .map((w) => transliterateWord(w))
          .join(" ");

    const titleEng = trimmed
      .split(" ")
      .map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
      .join(" ");

    return `${telugu} (${titleEng})`;
  }

  return trimmed;
}
