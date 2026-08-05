import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const ASSET_DIR = path.join(ROOT, "assets", "catalog");
const LEVEL = 60;
const REFRESH_ASSETS = process.argv.includes("--refresh-assets");
const WIKI_API = "https://limbuscompany.wiki.gg/api.php";
const NAMU_MD7_URL = "https://namu.wiki/w/Limbus%20Company/%EA%B1%B0%EC%9A%B8%20%EB%8D%98%EC%A0%84/%EA%B1%B0%EC%9A%B8%20%EB%8D%98%EC%A0%84%207";
const ARCHIVUM_THEME_URL = "https://www.archivum.dev/ko/limbus/themePacks";

const THEME_SECTION_LABELS = new Set([
  "그 밖의 이야기 테마",
  "공격 유형 테마",
  "죄악 속성 테마",
  "키워드 테마",
]);

const THEME_PACK_OVERRIDES = {
  경험기억: {
    normalFloors: [5],
    hardFloors: [5, 6, 7, 8, 9, 10],
    length: "6",
    imagePath: "./assets/catalog/themes/mnestic-experience.png",
    assetSource: "https://limbuscompany.wiki.gg/images/Mnestic_Experience_Theme_Pack.png?a1c68a",
    exclusiveGiftNames: [
      "N사 고정팀 가방",
      "오랏줄",
      "창포검",
      "바스라진 목제 형구",
      "민무늬 코등이",
      "백자연적",
    ],
  },
};

const NEW_GIFT_KOREAN_NAMES = {
  "Spiderweb Entangled in Red": "붉게 얽힌 거미집",
  "Ohra Bond": "오랏줄",
  "N Corp. Service des Clous Briefcase": "N사 고정팀 가방",
  "Baekja Water Dropper": "백자연적",
  "Flagroot Cane Sword": "창포검",
  "Crushed Wooden Manacle": "바스라진 목제 형구",
  "Unadorned Sword-guard": "민무늬 코등이",
  "The Book of the Homeland Swordplay [本國劍譜]": "본국검보[本國劍譜]",
  "Wing-shaped Waxen Candle": "날개 모양 양초",
  "Tributary Cigar": "상납된 시가",
};

const SINNERS = [
  ["yi-sang", "이상"], ["faust", "파우스트"], ["don-quixote", "돈키호테"],
  ["ryoshu", "료슈"], ["meursault", "뫼르소"], ["hong-lu", "홍루"],
  ["heathcliff", "히스클리프"], ["ishmael", "이스마엘"], ["rodion", "로쟈"],
  ["sinclair", "싱클레어"], ["outis", "오티스"], ["gregor", "그레고르"],
].map(([id, name], index) => ({ id, name, number: index + 1 }));

const ELEMENTS = {
  CRIMSON: "wrath", SCARLET: "lust", AMBER: "sloth", SHAMROCK: "gluttony",
  AZURE: "gloom", INDIGO: "pride", VIOLET: "envy", NEUTRAL: "neutral",
};

const DAMAGE_TYPES = {
  SLASH: "참격", PENETRATE: "관통", HIT: "타격", GUARD: "방어",
  EVADE: "회피", COUNTER: "반격", NONE: "-",
};

const RESISTANCES = {
  fatal: "취약", weak: "약점", normal: "보통", endured: "견딤",
  ineffective: "내성", resistant: "내성", immune: "면역",
};

const KEYWORDS = {
  bleed: "출혈", laceration: "출혈", burn: "화상", combustion: "화상",
  poise: "호흡", breath: "호흡", rupture: "파열", burst: "파열",
  tremor: "진동", vibration: "진동", sinking: "침잠", charge: "충전",
  hit: "타격", blunt: "타격", penetrate: "관통", pierce: "관통", slash: "참격",
  none: "범용",
  nailpersonality: "못", fanatic: "광신", binding: "속박", aggro: "도발치",
};

const STATUS_TERMS = {
  Vibration: "진동", Laceration: "출혈", Sinking: "침잠", Burst: "파열",
  Combustion: "화상", Breath: "호흡", Charge: "충전",
  AttackUp: "공격 위력 증가", AttackDown: "공격 위력 감소",
  AttackDmgUp: "피해량 증가", Agility: "신속", Binding: "속박",
  DefenseDown: "방어 레벨 감소", DefenseUp: "방어 레벨 증가",
  Enhancement: "강화", Bullet: "탄환", Protection: "보호", Vulnerable: "취약",
  VibrationExplosion: "진동 폭발", VibrationIgnition: "진동 점화",
  VibrationNesting: "진동 얽힘", FusionVibration: "융합 진동",
  Switch_Vibration: "진동 전환", BloodDinner: "혈찬",
  BloodDinner_Accumulation: "혈찬 축적", ChargeForceField: "충전 역장",
  EmergencyChargeForceField: "긴급 충전 역장", Paralysis: "마비",
  PenetrateDamageUp: "관통 피해량 증가", HitDamageUp: "타격 피해량 증가",
  SlashDamageUp: "참격 피해량 증가", CriticalDamageUp: "치명타 피해량 증가",
  ResultEnhancement: "최종 위력 증가", ResultReduction: "최종 위력 감소",
  ParryingResultUp: "합 위력 증가", SlashResultUp: "참격 위력 증가",
  PenetrateResultUp: "관통 위력 증가", HitResultUp: "타격 위력 증가",
  PlusCoinValueUp: "더하기 코인 강화", SkillPowerUp: "스킬 위력 증가",
  TakeHpHealIncrease: "받는 체력 회복량 증가", Endurance: "인내",
  Aggro: "도발치", NailPersonality: "못", Discard: "버림",
  ScarletResultUp: "색욕 위력 증가", ShamrockResultUp: "탐식 위력 증가",
  AzureResultUp: "우울 위력 증가", VioletResistDown: "질투 내성 감소",
};

const FACTIONS = {
  LIMBUS_COMPANY: "림버스 컴퍼니", LIMBUS_COMPANY_LCB: "LCB",
  LIMBUS_COMPANY_LCE: "LCE", N_CORP: "N사", N_CORP_FNATIC: "N사 광신도",
  WARP: "W사", R_CORP: "R사", T_CORP: "T사", K_CORP: "K사",
};

function log(message) {
  process.stdout.write(`${message}\n`);
}

async function fetchText(url, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "LimbusLocal/1.0" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 700));
    }
  }
  throw new Error(`${url} 다운로드 실패: ${lastError?.message ?? "알 수 없는 오류"}`);
}

function extractHtmlJson(html) {
  const match = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("페이지에서 구조화된 데이터를 찾지 못했습니다.");
  return JSON.parse(match[1]);
}

function extractBalancedArray(source, marker = "let n=[") {
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) throw new Error("데이터 배열 시작점을 찾지 못했습니다.");
  const start = source.indexOf("[", markerIndex);
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === "[") depth += 1;
    else if (character === "]") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error("데이터 배열 끝을 찾지 못했습니다.");
}

function jsLiteralToJson(source) {
  let output = "";
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (character === '"' || character === "'") {
      const quote = character;
      let value = "";
      index += 1;
      let escaped = false;
      while (index < source.length) {
        const current = source[index];
        index += 1;
        if (escaped) {
          if (current === "n") value += "\n";
          else if (current === "r") value += "\r";
          else if (current === "t") value += "\t";
          else if (current === "b") value += "\b";
          else if (current === "f") value += "\f";
          else if (current === "v") value += "\v";
          else if (current === "x") {
            const hex = source.slice(index, index + 2);
            if (!/^[0-9a-f]{2}$/i.test(hex)) throw new Error("잘못된 16진수 문자열입니다.");
            value += String.fromCharCode(Number.parseInt(hex, 16));
            index += 2;
          } else if (current === "u") {
            const hex = source.slice(index, index + 4);
            if (!/^[0-9a-f]{4}$/i.test(hex)) throw new Error("잘못된 유니코드 문자열입니다.");
            value += String.fromCharCode(Number.parseInt(hex, 16));
            index += 4;
          } else value += current;
          escaped = false;
        } else if (current === "\\") escaped = true;
        else if (current === quote) break;
        else value += current;
      }
      output += JSON.stringify(value);
      continue;
    }
    if (source.startsWith("!0", index)) {
      output += "true";
      index += 2;
      continue;
    }
    if (source.startsWith("!1", index)) {
      output += "false";
      index += 2;
      continue;
    }
    if (/[A-Za-z_$]/.test(character)) {
      const start = index;
      index += 1;
      while (index < source.length && /[A-Za-z0-9_$]/.test(source[index])) index += 1;
      const token = source.slice(start, index);
      let lookahead = index;
      while (/\s/.test(source[lookahead] ?? "")) lookahead += 1;
      if (source[lookahead] === ":") output += JSON.stringify(token);
      else if (["true", "false", "null"].includes(token)) output += token;
      else if (token === "undefined" || token === "NaN") output += "null";
      else throw new Error(`허용되지 않은 데이터 토큰: ${token} (${source.slice(Math.max(0, start - 40), Math.min(source.length, index + 80))})`);
      continue;
    }
    output += character;
    index += 1;
  }
  return JSON.parse(output);
}

async function getLimbusDeckArray(pageUrl, exportName) {
  const html = await fetchText(pageUrl);
  const scriptUrls = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)]
    .map((match) => new URL(match[1], pageUrl).href);
  const scripts = await Promise.all(scriptUrls.map(async (url) => ({ url, text: await fetchText(url) })));
  const candidate = scripts.find(({ text }) => text.includes(`"${exportName}"`) && text.includes("let n=["));
  if (!candidate) throw new Error(`LimbusDeck ${exportName} 데이터 파일을 찾지 못했습니다.`);
  return jsLiteralToJson(extractBalancedArray(candidate.text));
}

function normalizeName(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replaceAll(/[^0-9a-z가-힣]/g, "");
}

function removeSinnerName(value, sinnerNumber) {
  return normalizeName(value).replace(normalizeName(SINNERS[sinnerNumber - 1]?.name), "");
}

function cleanMarkup(value) {
  return String(value ?? "")
    .replaceAll(/<br\s*\/?\s*>/gi, "\n")
    .replaceAll(/<<\(\([^)]*\)\)(.*?)>>/g, "$1")
    .replaceAll(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replaceAll(/\[([A-Za-z][A-Za-z0-9_]*)\]/g, (_, key) => `[${STATUS_TERMS[key] ?? key}]`)
    .replaceAll(/\n{3,}/g, "\n\n")
    .trim();
}

function affinity(value) {
  return ELEMENTS[String(value ?? "").toUpperCase()] ?? String(value ?? "").toLowerCase();
}

function koreanKeyword(value) {
  const key = String(value ?? "").replaceAll(/[^A-Za-z]/g, "").toLowerCase();
  return KEYWORDS[key] ?? String(value ?? "").replaceAll(/[_-]+/g, " ").trim();
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

const EFFECT_TAG_RULES = [
  ["체력 회복", /체력[^\n]{0,35}회복|회복[^\n]{0,20}체력|recover[^.]{0,30}(?:hp|health)|heal(?:ing)?\b/i],
  ["정신력 회복", /정신력[^\n]{0,35}회복|회복[^\n]{0,20}정신력|recover[^.]{0,30}(?:sp|sanity)/i],
  ["공격 위력", /공격 위력|attack power/i],
  ["합 위력", /합 위력|clash power/i],
  ["최종 위력", /최종 위력|final power/i],
  ["코인 위력", /코인 위력|coin power/i],
  ["피해량 증가", /피해량 (?:\+|증가)|damage (?:\+|up|increase)|deal \+?\d+% damage/i],
  ["피해 감소", /받는 피해[^\n]{0,20}(?:감소|-)|damage reduction|take \d+% less damage/i],
  ["보호", /보호(?:를|를 얻| [0-9])|protection/i],
  ["취약", /취약|fragile|vulnerab/i],
  ["공격 레벨", /공격 레벨|offense level/i],
  ["방어 레벨", /방어 레벨|defense level/i],
  ["신속", /신속|haste|speed/i],
  ["속박", /속박|bind/i],
  ["자원 획득", /E\.G\.O 자원|죄악 자원|E\.G\.O resource/i],
  ["코스트", /코스트|cost/i],
  ["광역", /공격 가중치|attack weight/i],
  ["흐트러짐", /흐트러짐|stagger/i],
  ["부활", /부활|reviv/i],
  ["스킬 교체", /스킬 교체|replace skill/i],
  ["합성", /합성|fusion|fuse/i],
];

const GIFT_KEYWORD_RULES = [
  ["출혈", /\[?출혈\]?|\bbleed(?:ing)?\b/i],
  ["화상", /\[?화상\]?|\bburn(?:ing)?\b/i],
  ["호흡", /\[?호흡\]?|\bpoise\b/i],
  ["파열", /\[?파열\]?|\brupture\b/i],
  ["진동", /\[?진동\]?|\btremor\b/i],
  ["침잠", /\[?침잠\]?|\bsinking\b/i],
  ["충전", /\[?충전\]?|\bcharge\b/i],
  ["참격", /참격|\bslash\b/i],
  ["관통", /관통|\bpierce\b|\bpenetrate\b/i],
  ["타격", /타격|\bblunt\b|\bhit damage\b/i],
];

function deriveEffectTags(values) {
  const text = values.flat(Infinity).filter(Boolean).join("\n");
  return EFFECT_TAG_RULES.filter(([, pattern]) => pattern.test(text)).map(([tag]) => tag);
}

function deriveGiftKeywords(values) {
  const text = values.flat(Infinity).filter(Boolean).join("\n");
  return GIFT_KEYWORD_RULES.filter(([, pattern]) => pattern.test(text)).map(([tag]) => tag);
}

function wikiApiUrl(page) {
  const query = new URLSearchParams({ action: "parse", page, prop: "wikitext", format: "json", origin: "*" });
  return `${WIKI_API}?${query}`;
}

function extractWikiText(payload) {
  const parsed = JSON.parse(payload);
  return parsed?.parse?.wikitext?.["*"] ?? "";
}

function normalizeEnglishGiftName(value) {
  return String(value ?? "")
    .replace(/\s*\(MD\)$/i, "")
    .normalize("NFKD")
    .toLowerCase()
    .replaceAll(/[’‘`]/g, "'")
    .replaceAll("&", "and")
    .replaceAll(/[^a-z0-9]/g, "");
}

function luaSection(source, name, nextName) {
  const start = source.indexOf(`p.${name}`);
  if (start < 0) return "";
  const end = nextName ? source.indexOf(`p.${nextName}`, start) : source.length;
  return source.slice(start, end < 0 ? source.length : end);
}

function parseCurrentGiftEntries(source) {
  const sections = [
    ["MainGifts", "ThemedGifts", "general"],
    ["ThemedGifts", "ExtremeGifts", "themed"],
    ["ExtremeGifts", "CursedGifts", "extreme"],
  ];
  return sections.flatMap(([name, nextName, availability]) => {
    const section = luaSection(source, name, nextName);
    return [...section.matchAll(/gift\s*=\s*"([^"]+)"/g)]
      .map((match) => ({ englishName: match[1], acquisition: "", availability }));
  });
}

function extractBalancedLuaRecord(source, key) {
  const marker = `["${key.replaceAll('"', '\\"')}"]`;
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) return "";
  const start = source.indexOf("{", markerIndex);
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return "";
}

function luaStringField(record, field) {
  return record.match(new RegExp(`${field}\\s*=\\s*"((?:\\\\.|[^"])*)"`))?.[1]
    ?.replaceAll("\\n", "\n")
    ?.replaceAll('\\"', '"')
    ?.replaceAll("\\'", "'") ?? "";
}

function luaValueField(record, field) {
  return record.match(new RegExp(`${field}\\s*=\\s*([^,}]+)`))?.[1]?.trim() ?? "";
}

function cleanWikiGiftDescription(value) {
  return String(value ?? "")
    .replaceAll(/<br\s*\/?\s*>/gi, "\n")
    .replaceAll(/\{\{StatusEffect\|([^|}]+)(?:\|[^}]*)?\}\}/g, "$1")
    .replaceAll(/\{\{[^}]+\}\}/g, "")
    .replaceAll(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replaceAll(/\[\[([^\]]+)\]\]/g, "$1")
    .replaceAll(/'''?/g, "")
    .replaceAll(/\n{3,}/g, "\n\n")
    .trim();
}

function htmlText(value) {
  return String(value ?? "")
    .replaceAll(/<br\s*\/?\s*>/gi, " · ")
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&#91;", "[")
    .replaceAll("&#93;", "]")
    .replaceAll(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number)))
    .replaceAll(/\s+/g, " ")
    .trim();
}

function linkedTexts(value) {
  return unique([...String(value ?? "").matchAll(/<a\s+[^>]*>([\s\S]*?)<\/a>/g)].map((match) => htmlText(match[1])));
}

function parseFloorNumbers(value, maximum) {
  const text = htmlText(value);
  if (!text || text === "-") return [];
  const range = text.match(/(\d+)\s*[~～-]\s*(\d+)/);
  if (range) {
    return Array.from({ length: Number(range[2]) - Number(range[1]) + 1 }, (_, index) => Number(range[1]) + index);
  }
  const minimum = text.match(/(\d+)층\s*이상/);
  if (minimum) return Array.from({ length: maximum - Number(minimum[1]) + 1 }, (_, index) => Number(minimum[1]) + index);
  return unique([...text.matchAll(/\d+/g)].map((match) => Number(match[0])).filter((floor) => floor >= 1 && floor <= maximum));
}

function tableForMarker(html, marker) {
  const markerIndex = html.indexOf(marker);
  if (markerIndex < 0) return "";
  const start = html.lastIndexOf("<table", markerIndex);
  const end = html.indexOf("</table>", markerIndex);
  return start >= 0 && end >= 0 ? html.slice(start, end + 8) : "";
}

function parseThemeTable(html, marker, type) {
  const table = tableForMarker(html, marker);
  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1].matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/g)].map((cell) => ({ raw: cell[1], text: htmlText(cell[1]) })),
  );
  return rows.slice(2).filter((cells) => cells[0]?.text).map((cells, index) => {
    const extremeOnly = type === "extreme";
    const giftCell = cells.at(-1)?.raw ?? "";
    const bossCell = extremeOnly ? cells[3]?.raw ?? "" : cells[5]?.raw ?? "";
    const name = cells[0].text;
    return {
      id: `theme-${type}-${index + 1}`,
      name,
      info: cells[1]?.text ?? "",
      normalFloors: extremeOnly ? [] : parseFloorNumbers(cells[2]?.text, 5),
      hardFloors: extremeOnly ? [] : parseFloorNumbers(cells[3]?.text, 10),
      extremeFloors: extremeOnly ? Array.from({ length: 5 }, (_, floorIndex) => floorIndex + 11) : [],
      length: extremeOnly ? cells[2]?.text ?? "" : cells[4]?.text ?? "",
      bosses: linkedTexts(bossCell),
      giftNames: linkedTexts(giftCell).filter((name) => !/^\[|^파일:|^범용 기프트$|^모든 통상 기프트$/.test(name)),
      hidden: type === "hidden",
      extremeOnly,
      observable: normalizeName(name) !== "뽕황",
    };
  });
}

function parseNamuThemePacks(html) {
  const main = parseThemeTable(html, "이름과 거미의 거울 테마 카드팩 목록", "standard");
  const hidden = parseThemeTable(html, "이름과 거미의 거울 히든 카드팩", "hidden");
  const extreme = parseThemeTable(html, "이름과 거미의 거울 평행중첩 EXTREME 모드 전용 테마 카드팩 목록", "extreme");
  return [...main, ...hidden, ...extreme];
}

function attachArchivumThemeAssets(themePacks, archivumThemes) {
  const byName = new Map(archivumThemes.map((pack) => [normalizeName(pack.name), pack]));
  const defaultFeaturedGiftGameIds = archivumThemes.find((pack) => String(pack.ID) === "1001")?.featuredGifts ?? [];
  return themePacks
    .filter((pack) => !THEME_SECTION_LABELS.has(pack.name))
    .map((pack) => {
      const archivumPack = byName.get(normalizeName(pack.name));
      if (!archivumPack) {
        const override = THEME_PACK_OVERRIDES[pack.name];
        if (!override) return { ...pack, imagePath: "", _assetSource: "" };
        const { assetSource, exclusiveGiftNames, ...fields } = override;
        return {
          ...pack,
          ...fields,
          _assetSource: assetSource,
          _availableGiftGameIds: unique(defaultFeaturedGiftGameIds.map(String)),
          _exclusiveGiftNames: exclusiveGiftNames,
        };
      }
      return {
        ...pack,
        gameId: String(archivumPack.ID),
        imagePath: `./assets/catalog/themes/${archivumPack.ID}.png`,
        _assetSource: `https://cdn.archivum.dev/file/butterflytheory/limbus/themePacks/${archivumPack.ID}.png`,
        _availableGiftGameIds: unique([...(archivumPack.featuredGifts ?? []), ...(archivumPack.exclusiveGifts ?? [])].map(String)),
        _exclusiveGiftGameIds: unique((archivumPack.exclusiveGifts ?? []).map(String)),
      };
    });
}

function emptyResources() {
  return { wrath: 0, lust: 0, sloth: 0, gluttony: 0, gloom: 0, pride: 0, envy: 0 };
}

function finalCoinData(coin) {
  const available = Array.isArray(coin?.coins) ? coin.coins : [];
  return available.at(-1) ?? { power: Number(coin?.base ?? 0), coins: [] };
}

function effectsForCoin(coin) {
  const entry = Array.isArray(coin?.lang) ? coin.lang.at(-1) : null;
  if (!Array.isArray(entry)) return [];
  const effects = [];
  const description = cleanMarkup(entry[0]);
  if (description) effects.push(...description.split("\n").filter(Boolean));
  const coinEffects = Array.isArray(entry[1]) ? entry[1] : [];
  coinEffects.forEach((items, coinIndex) => {
    for (const item of Array.isArray(items) ? items : []) {
      const cleaned = cleanMarkup(item);
      if (cleaned) effects.push(`${coinIndex + 1}코인 ${cleaned}`);
    }
  });
  return effects;
}

function buildSkill(coin, copies, slot, imagePath = "") {
  if (!coin) return null;
  const final = finalCoinData(coin);
  const modifiers = (final.coins ?? []).map((item) => {
    const amount = Number(item.modifier ?? 0);
    return item.type === "SUB" ? -amount : amount;
  });
  const basePower = Number(final.power ?? coin.base ?? 0);
  return {
    id: String(coin.ID), slot, copies, name: cleanMarkup(coin.name) || slot,
    affinity: affinity(coin.elementType), attackType: DAMAGE_TYPES[coin.damageType] ?? coin.damageType,
    basePower, coinPower: modifiers[0] ?? 0, coinPowers: modifiers,
    coinCount: modifiers.length, maxPower: basePower + modifiers.reduce((sum, value) => sum + value, 0),
    weight: 1, effects: effectsForCoin(coin), imagePath,
  };
}

function fullArchivumIdentityName(detail) {
  return detail.name.map((part) => cleanMarkup(part)).join(" ").replaceAll(/\s+/g, " ").trim();
}

function mapByExactName(items, getNumber, getName) {
  const map = new Map();
  for (const item of items) map.set(`${getNumber(item)}:${normalizeName(getName(item))}`, item);
  return map;
}

function identityMetadataMap(limbusIdentities, archivumDetails) {
  const exact = mapByExactName(limbusIdentities, (item) => item.sinnerId, (item) => item.nameKo);
  const used = new Set();
  const result = new Map();
  for (const detail of archivumDetails) {
    const sinner = Math.floor(Number(detail.ID) / 100) % 100;
    const match = exact.get(`${sinner}:${normalizeName(fullArchivumIdentityName(detail))}`);
    if (match) {
      result.set(detail.ID, match);
      used.add(match.id);
    }
  }
  for (const sinner of SINNERS) {
    const details = archivumDetails.filter((item) => Math.floor(Number(item.ID) / 100) % 100 === sinner.number).sort((a, b) => a.ID - b.ID);
    const candidates = limbusIdentities.filter((item) => item.sinnerId === sinner.number);
    details.forEach((detail, index) => {
      if (!result.has(detail.ID) && candidates[index] && !used.has(candidates[index].id)) {
        result.set(detail.ID, candidates[index]);
        used.add(candidates[index].id);
      }
    });
  }
  return result;
}

function egoMetadataMap(limbusEgos, archivumEgos) {
  const exact = new Map();
  for (const item of limbusEgos) {
    exact.set(`${item.sinnerId}:${removeSinnerName(item.nameKo, item.sinnerId)}`, item);
  }
  const used = new Set();
  const result = new Map();
  for (const ego of archivumEgos) {
    const match = exact.get(`${ego.sinnerID}:${removeSinnerName(ego.name, ego.sinnerID)}`);
    if (match) {
      result.set(ego.ID, match);
      used.add(match.id);
    }
  }
  for (const sinner of SINNERS) {
    const details = archivumEgos.filter((item) => item.sinnerID === sinner.number).sort((a, b) => a.ID - b.ID);
    const candidates = limbusEgos.filter((item) => item.sinnerId === sinner.number);
    details.forEach((detail, index) => {
      if (!result.has(detail.ID) && candidates[index] && !used.has(candidates[index].id)) {
        result.set(detail.ID, candidates[index]);
        used.add(candidates[index].id);
      }
    });
  }
  return result;
}

function passiveRecord(passive, type, metadataPassive) {
  if (!passive) return null;
  const firstCost = passive.costs?.[0] ?? [];
  return {
    type, name: cleanMarkup(passive.name), affinity: affinity(firstCost[0]),
    cost: Number(firstCost[1] ?? metadataPassive?.requiredResonance ?? 0),
    condition: metadataPassive?.requiredResonance ? "공명" : "보유",
    effect: cleanMarkup(passive.desc || metadataPassive?.descriptionKo),
  };
}

function limbusSkillRecord(skill, copies, slot, id) {
  if (!skill) return null;
  const attackTypes = { slash: "참격", pierce: "관통", blunt: "타격", guard: "방어", evade: "회피", counter: "반격" };
  const effects = (skill.coinEffectsKo?.length ? skill.coinEffectsKo : skill.coinEffects ?? [])
    .flatMap((entry) => String(entry ?? "").split("\n"))
    .map((entry) => entry.trim())
    .filter(Boolean);
  const basePower = Number(skill.basePower ?? 0);
  const coinCount = Number(skill.coinCount ?? 0);
  const coinPower = Number(skill.coinPower ?? 0);
  return {
    id, slot, copies, name: cleanMarkup(skill.nameKo || skill.nameEn || slot),
    affinity: affinity(skill.sin), attackType: attackTypes[skill.attackType] ?? skill.attackType ?? "-",
    basePower, coinPower, coinPowers: Array.from({ length: coinCount }, () => coinPower), coinCount,
    maxPower: basePower + coinPower * coinCount, weight: Number(skill.targetCount ?? 1) || 1,
    effects, imagePath: "",
  };
}

function buildLimbusIdentity(metadata, gameId) {
  const sinner = SINNERS[Number(metadata.sinnerId) - 1];
  const resources = emptyResources();
  const copies = [3, 2, 1];
  const skills = [];
  (metadata.skills ?? []).forEach((skill, index) => {
    const record = limbusSkillRecord(skill, copies[index] ?? 0, `S${index + 1}`, `${gameId}${index + 1}`);
    if (record) {
      skills.push(record);
      if (record.affinity in resources) resources[record.affinity] += record.copies;
    }
    (skill.variants ?? []).forEach((variant, variantIndex) => {
      const variantRecord = limbusSkillRecord(variant, 0, `S${index + 1} 변형`, `${gameId}${index + 1}${variantIndex + 5}`);
      if (variantRecord) skills.push(variantRecord);
    });
  });
  const rawDefense = metadata.defenseSkills ?? (metadata.defenseSkill ? [metadata.defenseSkill] : []);
  const defenseSkills = rawDefense.map((skill, index) =>
    limbusSkillRecord(skill, 0, rawDefense.length > 1 ? `수비 ${index + 1}` : "수비", `${gameId}${index + 4}`),
  ).filter(Boolean);
  const passives = (metadata.passives ?? []).map((passive) => ({
    type: passive.type === "support" ? "서포트" : "전투",
    name: cleanMarkup(passive.nameKo || passive.nameEn || "패시브"),
    affinity: affinity(passive.sin), cost: Number(passive.requiredResonance ?? passive.requiredOwned ?? 0),
    condition: passive.requiredResonance ? "공명" : "보유",
    effect: cleanMarkup(passive.descriptionKo || passive.descriptionEn || ""),
  }));
  const effectTags = deriveEffectTags([
    skills.flatMap((skill) => skill.effects),
    defenseSkills.flatMap((skill) => skill.effects),
    passives.map((passive) => passive.effect),
  ]);
  const fullName = cleanMarkup(metadata.nameKo || metadata.nameEn || `인격 ${gameId}`);
  const title = fullName.replace(new RegExp(`\\s*${sinner.name}$`), "").trim();
  const rarity = Number(metadata.rarity ?? 3);
  return {
    id: `identity-${gameId}`, gameId: String(gameId), sinnerId: sinner.id,
    name: title, fullName, grade: rarity === 1 ? "0" : rarity === 2 ? "00" : "000",
    season: metadata.season ? `시즌 ${metadata.season}` : metadata.isStandard ? "상시" : "",
    releaseDate: metadata.releaseDate ?? "", affiliation: [],
    keywords: unique([...(metadata.keywords ?? []).map(koreanKeyword), ...skills.map((skill) => skill.attackType)]),
    effectTags, resources,
    imagePath: `./assets/catalog/identities/${gameId}.webp`, fullImagePath: "", imagePosition: "center 20%",
    stats: {
      level: LEVEL,
      hp: Math.round(Number(metadata.hpBase ?? 0) + Number(metadata.hpGrowth ?? 0) * LEVEL),
      hpBase: Number(metadata.hpBase ?? 0), hpGrowth: Number(metadata.hpGrowth ?? 0),
      speed: `${metadata.minSpeed ?? "-"}~${metadata.maxSpeed ?? "-"}`,
      defenseLevel: `인격 레벨 ${Number(metadata.defenseLevel ?? 0) >= 0 ? "+" : ""}${Number(metadata.defenseLevel ?? 0)}`,
      stagger: metadata.staggerThresholds?.length ? metadata.staggerThresholds.map((value) => `${value}%`).join(" · ") : "-",
      resistances: {
        slash: RESISTANCES[metadata.resistances?.slash] ?? "-",
        pierce: RESISTANCES[metadata.resistances?.pierce] ?? "-",
        blunt: RESISTANCES[metadata.resistances?.blunt] ?? "-",
      },
    },
    skills, defenseSkills, defenseSkill: defenseSkills[0] ?? null, passives,
    sourceUrl: `https://limbusdeck.com/ko/database/identities/${metadata.slug}`,
    builtIn: true,
    _assetSource: `https://assets.limbusdeck.com/identities/thumbnail/${metadata.slug}.webp`,
  };
}

function buildIdentityCatalog(archivum, limbusIdentities) {
  const detailById = new Map(archivum.IdentityDetails.map((item) => [Number(item.ID), item]));
  const summaryById = new Map(archivum.Identities.map((item) => [Number(item.ID), item]));
  const coinById = new Map(archivum.IdentityCoins.map((item) => [Number(item.ID), item]));
  const passiveById = new Map(archivum.IdentityPassives.map((item) => [Number(item.ID), item]));
  const metadataById = identityMetadataMap(limbusIdentities, archivum.IdentityDetails);

  const archivumItems = [...detailById.entries()].sort(([a], [b]) => a - b).map(([gameId, detail]) => {
    const sinnerNumber = Math.floor(gameId / 100) % 100;
    const sinner = SINNERS[sinnerNumber - 1];
    const summary = summaryById.get(gameId);
    const metadata = metadataById.get(gameId);
    const resources = emptyResources();
    const skills = detail.skills.map(([skillId, copies], index) => {
      const coin = coinById.get(Number(skillId));
      const sin = affinity(coin?.elementType);
      if (sin in resources) resources[sin] += Number(copies ?? 0);
      return buildSkill(coin, Number(copies ?? 0), `S${index + 1}`, `./assets/catalog/skills/${skillId}.png`);
    }).filter(Boolean);
    const defenseSkills = (detail.defSkill ?? []).map((skillId, index) =>
      buildSkill(coinById.get(Number(skillId)), 0, detail.defSkill.length > 1 ? `수비 ${index + 1}` : "수비"),
    ).filter(Boolean);
    const metadataPassives = metadata?.passives ?? [];
    const passives = [
      ...(detail.battlePassives ?? []).map((id) => passiveRecord(passiveById.get(Number(id)), "전투", metadataPassives.find((item) => item.type === "combat"))),
      ...(detail.supportPassives ?? []).map((id) => passiveRecord(passiveById.get(Number(id)), "서포트", metadataPassives.find((item) => item.type === "support"))),
    ].filter(Boolean);
    const keywords = unique([
      ...(metadata?.keywords ?? []).map((item) => koreanKeyword(item)),
      ...(detail.coreKeywords ?? []).map((item) => koreanKeyword(item)),
      ...skills.map((skill) => skill.attackType),
    ]);
    const affiliations = unique((detail.factions ?? []).map((item) => FACTIONS[item] ?? item.replaceAll("_", " ")));
    const rarity = Number(metadata?.rarity ?? (gameId % 100 === 1 ? 1 : 3));
    const imageExt = metadata?.slug ? "webp" : "png";
    const title = cleanMarkup(detail.name?.[0]).replaceAll(/\s+/g, " ");
    const effectTags = deriveEffectTags([
      skills.flatMap((skill) => skill.effects),
      defenseSkills.flatMap((skill) => skill.effects),
      passives.map((passive) => passive.effect),
    ]);
    return {
      id: `identity-${gameId}`, gameId: String(gameId), sinnerId: sinner.id,
      name: title, fullName: fullArchivumIdentityName(detail), grade: rarity === 1 ? "0" : rarity === 2 ? "00" : "000",
      season: metadata?.season ? `시즌 ${metadata.season}` : metadata?.isStandard ? "상시" : "",
      releaseDate: metadata?.releaseDate ?? "", affiliation: affiliations, keywords, effectTags, resources,
      imagePath: `./assets/catalog/identities/${gameId}.${imageExt}`,
      fullImagePath: gameId === 10504 ? "./assets/identities/10504/full.png" : "",
      imagePosition: "center 20%",
      stats: {
        level: LEVEL,
        hp: Math.round(Number(detail.hp?.[0] ?? metadata?.hpBase ?? 0) + Number(detail.hp?.[1] ?? metadata?.hpGrowth ?? 0) * LEVEL),
        hpBase: Number(detail.hp?.[0] ?? metadata?.hpBase ?? 0), hpGrowth: Number(detail.hp?.[1] ?? metadata?.hpGrowth ?? 0),
        speed: metadata ? `${metadata.minSpeed}~${metadata.maxSpeed}` : "-",
        defenseLevel: `인격 레벨 ${Number(detail.defense ?? metadata?.defenseLevel ?? 0) >= 0 ? "+" : ""}${Number(detail.defense ?? metadata?.defenseLevel ?? 0)}`,
        stagger: metadata?.staggerThresholds?.length ? metadata.staggerThresholds.map((value) => `${value}%`).join(" · ") : "-",
        resistances: {
          slash: RESISTANCES[metadata?.resistances?.slash] ?? "-",
          pierce: RESISTANCES[metadata?.resistances?.pierce] ?? "-",
          blunt: RESISTANCES[metadata?.resistances?.blunt] ?? "-",
        },
      },
      skills, defenseSkills, defenseSkill: defenseSkills[0] ?? null, passives,
      sourceUrl: `https://www.archivum.dev/ko/limbus/identity/${gameId}`,
      builtIn: true,
      _assetSource: metadata?.slug
        ? `https://assets.limbusdeck.com/identities/thumbnail/${metadata.slug}.webp`
        : `https://cdn.archivum.dev/file/butterflytheory/limbus/identities/${gameId}/card.png`,
    };
  });
  const usedMetadataIds = new Set([...metadataById.values()].map((item) => item.id));
  const missingItems = limbusIdentities.filter((item) => !usedMetadataIds.has(item.id)).map((metadata) => {
    const siblings = limbusIdentities.filter((item) => item.sinnerId === metadata.sinnerId);
    const ordinal = siblings.findIndex((item) => item.id === metadata.id) + 1;
    return buildLimbusIdentity(metadata, 10000 + Number(metadata.sinnerId) * 100 + ordinal);
  });
  return [...archivumItems, ...missingItems].sort((a, b) => Number(a.gameId) - Number(b.gameId));
}

function buildEgoSkill(coin, label) {
  if (!coin) return null;
  const final = finalCoinData(coin);
  const modifiers = (final.coins ?? []).map((item) => item.type === "SUB" ? -Number(item.modifier ?? 0) : Number(item.modifier ?? 0));
  const basePower = Number(final.power ?? coin.base ?? 0);
  return {
    name: label, affinity: affinity(coin.elementType), attackType: DAMAGE_TYPES[coin.damageType] ?? coin.damageType,
    sanityCost: Number(coin.spCost ?? 0), basePower, coinPower: modifiers[0] ?? 0, coinPowers: modifiers,
    coinCount: modifiers.length, maxPower: basePower + modifiers.reduce((sum, value) => sum + value, 0),
    effects: effectsForCoin(coin),
  };
}

function buildEgoCatalog(archivum, limbusEgos) {
  const coinById = new Map(archivum.egoCoins.map((item) => [Number(item.ID), item]));
  const passiveById = new Map(archivum.egoPassives.map((item) => [Number(item.ID), item]));
  const metadataById = egoMetadataMap(limbusEgos, archivum.egoDetails);
  return [...archivum.egoDetails].sort((a, b) => a.ID - b.ID).map((ego) => {
    const metadata = metadataById.get(Number(ego.ID));
    const sinner = SINNERS[Number(ego.sinnerID) - 1];
    const awakening = buildEgoSkill(coinById.get(Number(ego.awakened)), `${cleanMarkup(ego.name)} · 각성`);
    const corrosion = Number(ego.corroded) !== Number(ego.awakened)
      ? buildEgoSkill(coinById.get(Number(ego.corroded)), `${cleanMarkup(ego.name)} · 침식`)
      : null;
    const passive = passiveById.get(Number(ego.passive?.[0]));
    const keywords = unique([
      ...(metadata?.skills ?? []).flatMap((skill) => skill.keywords ?? []).map((item) => koreanKeyword(item.keyword)),
      ...(metadata?.corrosionSkills ?? []).flatMap((skill) => skill.keywords ?? []).map((item) => koreanKeyword(item.keyword)),
    ]);
    const imageExt = metadata?.slug ? "webp" : "png";
    return {
      id: `ego-${ego.ID}`, gameId: String(ego.ID), sinnerId: sinner.id,
      name: cleanMarkup(ego.name), fullName: `${cleanMarkup(ego.name)} ${sinner.name}`,
      rank: ego.egoType, affinity: affinity(ego.egoElement), attackType: awakening?.attackType ?? "-",
      season: metadata?.season ? `시즌 ${metadata.season}` : metadata?.isStandard ? "상시" : "",
      releaseDate: metadata?.releaseDate ?? "", keywords,
      costs: (ego.cost ?? []).map(([element, amount]) => ({ affinity: affinity(element), amount: Number(amount) })),
      resistances: Object.fromEntries(Object.entries(metadata?.resistances ?? {}).map(([key, value]) => [key, RESISTANCES[value] ?? value])),
      imagePath: `./assets/catalog/egos/${ego.ID}.${imageExt}`,
      awakening, corrosion,
      passive: passive ? { name: cleanMarkup(passive.name), effect: cleanMarkup(passive.desc) } : null,
      sourceUrl: `https://www.archivum.dev/ko/limbus/ego/${ego.ID}`,
      builtIn: true,
      _assetSource: metadata?.slug
        ? `https://assets.limbusdeck.com/egos/thumbnail/${metadata.slug}.webp`
        : `https://cdn.archivum.dev/file/butterflytheory/limbus/ego/${ego.ID}/profile.png`,
    };
  });
}

function buildGiftRecord(gift, availability, acquisition) {
  const tiers = { TIER_1: "I", TIER_2: "II", TIER_3: "III", TIER_4: "IV", TIER_5: "V" };
  const effects = (gift.desc ?? []).map((entry) => ({
    upgrade: Number(entry[0] ?? 0), name: cleanMarkup(entry[1] ?? gift.name), description: cleanMarkup(entry[2]),
  }));
  const descriptions = effects.map((effect) => effect.description);
  const archetype = gift.archetype ? koreanKeyword(gift.archetype) : "";
  const effectTags = unique([
    ...deriveEffectTags(descriptions).filter((tag) => tag !== "합성"),
    ...(gift.recipe?.length ? ["합성"] : []),
  ]);
  return {
    id: `gift-${gift.ID}`, gameId: String(gift.ID), name: cleanMarkup(gift.name),
    tier: tiers[gift.tier] ?? "-", affinity: affinity(gift.element),
    archetype,
    keywords: unique([archetype, ...deriveGiftKeywords(descriptions)]),
    effectTags, effects,
    recipe: gift.recipe ?? [], components: gift.component ?? [],
    availability, acquisition,
    imagePath: `./assets/catalog/gifts/${gift.ID}.png`,
    builtIn: true,
    _assetSource: `https://cdn.archivum.dev/file/butterflytheory/limbus/ego_gift/${gift.ID}.png`,
  };
}

function buildWikiGiftRecord(entry, wikiGiftData) {
  const base = extractBalancedLuaRecord(wikiGiftData, entry.englishName);
  const name = NEW_GIFT_KOREAN_NAMES[entry.englishName] ?? entry.englishName;
  const effectRecords = [entry.englishName, `${entry.englishName}+`, `${entry.englishName}++`]
    .map((key, index) => ({ index, record: extractBalancedLuaRecord(wikiGiftData, key) }))
    .filter((item) => item.record);
  const effects = effectRecords.map(({ index, record }) => ({
    upgrade: index,
    name,
    description: cleanWikiGiftDescription(luaStringField(record, "desc")),
  }));
  const category = luaStringField(base, "category");
  const tier = luaStringField(base, "tier") || luaValueField(base, "tier").replaceAll('"', "") || "-";
  const sin = luaStringField(base, "sin");
  const imageName = luaStringField(base, "imgname") || luaStringField(base, "name") || entry.englishName;
  const slug = normalizeEnglishGiftName(entry.englishName) || `gift-${Date.now()}`;
  const descriptions = effects.map((effect) => effect.description);
  const archetype = category ? koreanKeyword(category) : "";
  return {
    id: `gift-wiki-${slug}`, gameId: `wiki-${slug}`, name,
    tier, affinity: affinity(sin), archetype,
    keywords: unique([archetype, ...deriveGiftKeywords(descriptions)]),
    effectTags: deriveEffectTags(descriptions).filter((tag) => tag !== "합성"), effects,
    recipe: [], components: [], availability: entry.availability, acquisition: entry.acquisition,
    imagePath: `./assets/catalog/gifts/wiki-${slug}.png`, builtIn: true,
    sourceUrl: "https://limbuscompany.wiki.gg/wiki/List_of_E.G.O_Gifts",
    _assetSource: `https://limbuscompany.wiki.gg/wiki/Special:Redirect/file/${encodeURIComponent(`${imageName} Gift.png`)}`,
  };
}

function buildGiftCatalog(giftData, englishGiftData, wikiGiftList, wikiGiftData) {
  const entries = parseCurrentGiftEntries(wikiGiftList);
  const englishByName = new Map(englishGiftData.egoGifts.map((gift) => [normalizeEnglishGiftName(gift.name), gift]));
  const koreanById = new Map(giftData.egoGifts.map((gift) => [Number(gift.ID), gift]));
  const gifts = entries.map((entry) => {
    const english = englishByName.get(normalizeEnglishGiftName(entry.englishName));
    const korean = english ? koreanById.get(Number(english.ID)) : null;
    const wiki = buildWikiGiftRecord(entry, wikiGiftData);
    if (!korean) return wiki;
    const gift = buildGiftRecord(korean, entry.availability, entry.acquisition);
    gift.tier = gift.tier === "-" ? wiki.tier : gift.tier;
    gift.archetype ||= wiki.archetype;
    gift.keywords = unique([...gift.keywords, ...wiki.keywords]);
    gift.effectTags = unique([...gift.effectTags, ...wiki.effectTags]);
    gift.sourceUrl = wiki.sourceUrl;
    return gift;
  });
  if (gifts.length !== 441) throw new Error(`현행 거울 던전 기프트가 441개가 아닙니다: ${gifts.length}개`);
  if (new Set(gifts.map((gift) => gift.id)).size !== gifts.length) throw new Error("현행 기프트 목록에 중복 ID가 있습니다.");
  return gifts;
}

async function fileExists(filePath) {
  try { await stat(filePath); return true; } catch { return false; }
}

async function downloadAsset(task) {
  if (!REFRESH_ASSETS && await fileExists(task.path)) return "cached";
  const response = await fetch(task.url, { headers: { "User-Agent": "LimbusLocal/1.0", ...(task.headers ?? {}) } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  await mkdir(path.dirname(task.path), { recursive: true });
  await writeFile(task.path, new Uint8Array(await response.arrayBuffer()));
  return "downloaded";
}

async function runPool(tasks, concurrency = 16) {
  let cursor = 0;
  let completed = 0;
  let downloaded = 0;
  const failures = [];
  async function worker() {
    while (cursor < tasks.length) {
      const task = tasks[cursor];
      cursor += 1;
      try {
        if (await downloadAsset(task) === "downloaded") downloaded += 1;
      } catch (error) {
        failures.push({ url: task.url, error: error.message });
      }
      completed += 1;
      if (completed % 100 === 0 || completed === tasks.length) log(`이미지 ${completed}/${tasks.length}`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { downloaded, failures };
}

async function main() {
  log("최신 한국어 게임 데이터를 확인하는 중...");
  const [archivumHtml, giftHtml, englishGiftHtml, themePackHtml, limbusIdentities, limbusEgos, wikiGiftListJson, wikiGiftDataJson, namuMirrorHtml] = await Promise.all([
    fetchText("https://www.archivum.dev/ko/limbus/builder"),
    fetchText("https://www.archivum.dev/ko/limbus/egoGifts"),
    fetchText("https://www.archivum.dev/en/limbus/egoGifts"),
    fetchText(ARCHIVUM_THEME_URL),
    getLimbusDeckArray("https://limbusdeck.com/ko/database/identities/lcb-sinner-yi-sang", "IDENTITIES"),
    getLimbusDeckArray("https://limbusdeck.com/ko/database/egos/crows-eye-view-yi-sang", "EGOS"),
    fetchText(wikiApiUrl("Module:EgoGiftList/data")),
    fetchText(wikiApiUrl("Module:EgoGift/data")),
    fetchText(NAMU_MD7_URL),
  ]);
  const archivum = extractHtmlJson(archivumHtml);
  const giftData = extractHtmlJson(giftHtml);
  const englishGiftData = extractHtmlJson(englishGiftHtml);
  const themePackData = extractHtmlJson(themePackHtml);
  const wikiGiftList = extractWikiText(wikiGiftListJson);
  const wikiGiftData = extractWikiText(wikiGiftDataJson);
  const identities = buildIdentityCatalog(archivum, limbusIdentities);
  const egos = buildEgoCatalog(archivum, limbusEgos);
  const gifts = buildGiftCatalog(giftData, englishGiftData, wikiGiftList, wikiGiftData);
  const giftByName = new Map(gifts.map((gift) => [normalizeName(gift.name), gift.id]));
  const giftByGameId = new Map(gifts.map((gift) => [String(gift.gameId), gift.id]));
  const themePacks = attachArchivumThemeAssets(parseNamuThemePacks(namuMirrorHtml), themePackData.themePacks).map((pack) => {
    const giftIds = unique(pack.giftNames.map((name) => giftByName.get(normalizeName(name))));
    const namedExclusiveGiftIds = pack._exclusiveGiftNames
      ? unique(pack._exclusiveGiftNames.map((name) => giftByName.get(normalizeName(name))))
      : giftIds;
    const availableGiftIds = unique([
      ...(pack._availableGiftGameIds ?? []).map((id) => giftByGameId.get(id)),
      ...giftIds,
    ]);
    const exclusiveGiftIds = unique([
      ...(pack._exclusiveGiftGameIds ?? []).map((id) => giftByGameId.get(id)),
      ...namedExclusiveGiftIds,
    ]);
    const { _availableGiftGameIds, _exclusiveGiftGameIds, _exclusiveGiftNames, ...record } = pack;
    return {
      ...record,
      giftIds,
      availableGiftIds,
      exclusiveGiftIds,
      sourceUrl: `${NAMU_MD7_URL}#s-8`,
    };
  });
  if (themePacks.length < 90) throw new Error(`테마팩 표를 충분히 읽지 못했습니다: ${themePacks.length}개`);
  log(`인격 ${identities.length}개, E.G.O ${egos.length}개, 현행 기프트 ${gifts.length}개, 테마팩 ${themePacks.length}개를 정리했습니다.`);

  const assetTasks = [];
  for (const identity of identities) {
    assetTasks.push({ url: identity._assetSource, path: path.join(ROOT, identity.imagePath.replace(/^\.\//, "")) });
    for (const skill of identity.skills) {
      if (!skill.imagePath) continue;
      assetTasks.push({
        url: `https://cdn.archivum.dev/file/butterflytheory/limbus/identitySkills/${skill.id}.png`,
        path: path.join(ROOT, skill.imagePath.replace(/^\.\//, "")),
      });
    }
  }
  for (const ego of egos) assetTasks.push({ url: ego._assetSource, path: path.join(ROOT, ego.imagePath.replace(/^\.\//, "")) });
  for (const gift of gifts) assetTasks.push({ url: gift._assetSource, path: path.join(ROOT, gift.imagePath.replace(/^\.\//, "")) });
  for (const pack of themePacks) {
    if (!pack._assetSource || !pack.imagePath) continue;
    assetTasks.push({
      url: pack._assetSource,
      path: path.join(ROOT, pack.imagePath.replace(/^\.\//, "")),
    });
  }

  log(`필요한 크기의 로컬 이미지 ${assetTasks.length}개를 확인하는 중...`);
  const assetResult = await runPool(assetTasks);
  for (const item of [...identities, ...egos, ...gifts, ...themePacks]) delete item._assetSource;

  const catalog = {
    meta: {
      version: 1, generatedAt: new Date().toISOString(), gameLevel: LEVEL,
      sources: [
        { label: "Archivum", url: "https://www.archivum.dev/ko/limbus/builder" },
        { label: "Archivum 테마팩", url: ARCHIVUM_THEME_URL },
        { label: "LimbusDeck", url: "https://limbusdeck.com/ko/database/identities" },
        { label: "Limbus Company Wiki", url: "https://limbuscompany.wiki.gg/wiki/List_of_E.G.O_Gifts" },
        { label: "나무위키", url: NAMU_MD7_URL },
      ],
      assetFailures: assetResult.failures,
    },
    identities, egos, gifts, themePacks,
  };
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(path.join(DATA_DIR, "catalog.json"), `${JSON.stringify(catalog)}\n`, "utf8");
  log(`도감 파일 저장 완료: data/catalog.json`);
  log(`새로 받은 이미지 ${assetResult.downloaded}개, 받지 못한 이미지 ${assetResult.failures.length}개`);
  if (assetResult.failures.length) {
    await writeFile(path.join(DATA_DIR, "asset-errors.json"), `${JSON.stringify(assetResult.failures, null, 2)}\n`, "utf8");
    log("일부 이미지는 다음 갱신 때 다시 시도할 수 있습니다: data/asset-errors.json");
  }
}

main().catch((error) => {
  console.error("\n데이터 갱신 실패:", error);
  process.exitCode = 1;
});
