import re

# Exact dictionary for popular Andhra Pradesh & Telangana villages, towns & mandals
KNOWN_VILLAGES_TE: dict[str, str] = {
    "amalapuram": "అమలాపురం",
    "bhimavaram": "భీమవరం",
    "kothapeta": "కొత్తపేట",
    "razole": "రాజోలు",
    "palakollu": "పాలకొల్లు",
    "palakol": "పాలకొల్లు",
    "narasapuram": "నరసాపురం",
    "narsapur": "నరసాపురం",
    "tanuku": "తణుకు",
    "mummidivaram": "ముమ్మిడివరం",
    "ramachandrapuram": "రామచంద్రపురం",
    "rajahmundry": "రాజమండ్రి",
    "rajamahendravaram": "రాజమహేంద్రవరం",
    "kakinada": "కాకినాడ",
    "tadepalligudem": "తాడేపల్లిగూడెం",
    "gudivada": "గుడివాడ",
    "eluru": "ఏలూరు",
    "kovvur": "కొవ్వూరు",
    "kovvuru": "కొవ్వూరు",
    "nidadavole": "నిడదవోలు",
    "nidadavolu": "నిడదవోలు",
    "ravulapalem": "రావులపాలెం",
    "mandapeta": "మండపేట",
    "attili": "అత్తిలి",
    "undi": "ఉండి",
    "akiveedu": "ఆకివీడు",
    "penugonda": "పెనుగొండ",
    "penumantra": "పెనుమంత్ర",
    "mogaltur": "మొగల్తూరు",
    "mogalturu": "మొగల్తూరు",
    "veeravasaram": "వీరవాసరం",
    "ganapavaram": "గణపవరం",
    "achanta": "ఆచంట",
    "poduru": "పోడూరు",
    "yanam": "యానాం",
    "peddapuram": "పెద్దాపురం",
    "samalkot": "సామర్లకోట",
    "pithapuram": "పిఠాపురం",
    "tuni": "తుని",
    "anaparthi": "అనపర్తి",
    "bikkavolu": "బిక్కవోలు",
    "dowleswaram": "ధవళేశ్వరం",
    "kadiam": "కడియం",
    "atreyapuram": "ఆత్రేయపురం",
    "ainavilli": "అయినవిల్లి",
    "allavaram": "అల్లవరం",
    "uppalaguptam": "ఉప్పలగుప్తం",
    "katrenikona": "కాట్రేనికోన",
    "i polavaram": "ఐ.పోలవరం",
    "sakhinetipalli": "సఖినేటిపల్లి",
    "malikipuram": "మలికిపురం",
    "mamidikuduru": "మామిడికుదురు",
    "p gannavaram": "పి.గన్నవరం",
    "gannavaram": "గన్నవరం",
    "vijayawada": "విజయవాడ",
    "machilipatnam": "మచిలీపట్నం",
    "kaikaluru": "కైకలూరు",
    "nuzvid": "నూజివీడు",
    "jangareddygudem": "జంగారెడ్డిగూడెం",
    "chintalapudi": "చింతలపూడి",
    "guntur": "గుంటూరు",
    "tenali": "తెనాలి",
    "bapatla": "బాపట్ల",
    "repalle": "రేపల్లె",
    "chirala": "చీరాల",
    "ongole": "ఒంగోలు",
    "nellore": "నెల్లూరు",
    "tirupati": "తిరుపతి",
    "visakhapatnam": "విశాఖపట్నం",
    "vizag": "వైజాగ్",
    "anakapalli": "అనకాపల్లి",
    "vizianagaram": "విజయనగరం",
    "srikakulam": "శ్రీకాకుళం",
    "kurnool": "కర్నూలు",
    "anantapur": "అనంతపురం",
    "kadapa": "కడప",
    "hyderabad": "హైదరాబాద్",
    "warangal": "వరంగల్",
    "hanamkonda": "హనుమకొండ",
    "khammam": "ఖమ్మం",
    "suryapet": "సూర్యాపేట",
    "nalgonda": "నల్గొండ",
    "karimnagar": "కరీంనగర్",
    "nizamabad": "నిజామాబాద్",
    "rural": "పరిసరాలు",
    "village": "గ్రామం",
    "peta": "పేట",
    "palem": "పాలెం",
    "puram": "పురం",
    "varam": "వరం",
    "gudem": "గూడెం",
    "palli": "పల్లి",
    "palle": "పల్లె",
    "lanka": "లంక",
    "padu": "పాడు",
    "cheruvu": "చెరువు",
}

_CONSONANTS = [
    ("ksh", "క్ష"),
    ("chh", "ఛ"),
    ("kh", "ఖ"),
    ("gh", "ఘ"),
    ("ch", "చ"),
    ("jh", "ఝ"),
    ("th", "త"),
    ("dh", "ధ"),
    ("ph", "ఫ"),
    ("bh", "భ"),
    ("sh", "ష"),
    ("ng", "ంగ"),
    ("ny", "ఞ"),
    ("k", "క"),
    ("g", "గ"),
    ("c", "క"),
    ("j", "జ"),
    ("t", "ట"),
    ("d", "డ"),
    ("n", "న"),
    ("p", "ప"),
    ("f", "ఫ"),
    ("b", "బ"),
    ("m", "మ"),
    ("y", "య"),
    ("r", "ర"),
    ("l", "ల"),
    ("v", "వ"),
    ("w", "వ"),
    ("s", "స"),
    ("h", "హ"),
    ("z", "జ"),
    ("q", "క"),
    ("x", "క్స"),
]

_VOWELS_INDEP = [
    ("aa", "ఆ"),
    ("ee", "ఈ"),
    ("ii", "ఈ"),
    ("oo", "ఊ"),
    ("uu", "ఊ"),
    ("ai", "ఐ"),
    ("au", "ఔ"),
    ("ou", "ఔ"),
    ("a", "అ"),
    ("i", "ఇ"),
    ("u", "ఉ"),
    ("e", "ఎ"),
    ("o", "ఒ"),
]

_VOWELS_MATRA = [
    ("aa", "ా"),
    ("ee", "ీ"),
    ("ii", "ీ"),
    ("oo", "ూ"),
    ("uu", "ూ"),
    ("ai", "ై"),
    ("au", "ౌ"),
    ("ou", "ౌ"),
    ("a", ""),
    ("i", "ి"),
    ("u", "ు"),
    ("e", "ె"),
    ("o", "ొ"),
]

_TELUGU_RE = re.compile(r"[\u0C00-\u0C7F]")
_LATIN_RE = re.compile(r"[A-Za-z]")


def transliterate_word_to_telugu(word: str) -> str:
    clean = word.strip().lower()
    if not clean:
        return ""
    if clean in KNOWN_VILLAGES_TE:
        return KNOWN_VILLAGES_TE[clean]

    out: list[str] = []
    i = 0
    n = len(clean)
    while i < n:
        ch = clean[i]
        if not ch.isalpha():
            out.append(ch)
            i += 1
            continue

        # Try consonant first
        matched_c = None
        for eng, tel in _CONSONANTS:
            if clean.startswith(eng, i):
                matched_c = (eng, tel)
                break

        if matched_c:
            eng_c, tel_c = matched_c
            i += len(eng_c)
            # Check following vowel matra
            matched_v = None
            for eng_v, matra in _VOWELS_MATRA:
                if clean.startswith(eng_v, i):
                    matched_v = (eng_v, matra)
                    break
            if matched_v:
                out.append(tel_c + matched_v[1])
                i += len(matched_v[0])
            else:
                # Word-final consonant gets 'ు' (natural Telugu vowel ending) or halant inside clusters
                if i == n:
                    out.append(tel_c + "్" if eng_c in {"n", "m"} else tel_c + "ు")
                else:
                    out.append(tel_c + "్")
            continue

        # Try independent vowel
        matched_iv = None
        for eng_v, tel_v in _VOWELS_INDEP:
            if clean.startswith(eng_v, i):
                matched_iv = (eng_v, tel_v)
                break
        if matched_iv:
            out.append(matched_iv[1])
            i += len(matched_iv[0])
            continue

        out.append(ch)
        i += 1

    return "".join(out)


def format_bilingual_village_name(raw_name: str) -> str:
    """
    If user enters an English village name (e.g. 'Kovvur' or 'Bhimavaram'),
    automatically format as 'కొవ్వూరు (Kovvur)' so Telugu & English visitors both understand easily.
    If Telugu script is already present, preserve it cleanly.
    """
    trimmed = " ".join(raw_name.strip().split())
    if not trimmed:
        return ""

    # Already contains Telugu script
    if _TELUGU_RE.search(trimmed):
        return trimmed

    # Pure English/Latin -> transliterate word-by-word and wrap English in brackets
    if _LATIN_RE.search(trimmed):
        lower_full = trimmed.lower()
        if lower_full in KNOWN_VILLAGES_TE:
            telugu = KNOWN_VILLAGES_TE[lower_full]
        else:
            words = trimmed.split(" ")
            telugu = " ".join(transliterate_word_to_telugu(w) for w in words)
        title_eng = " ".join(w.capitalize() if w.islower() else w for w in trimmed.split(" "))
        return f"{telugu} ({title_eng})"

    return trimmed
