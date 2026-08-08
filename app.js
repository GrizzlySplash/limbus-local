import { decodeTeamCode, encodeTeamCode } from "./team-code.js?v=1.0.1";
import { RUN_MODES, START_GIFT_KEYWORDS, START_GIFT_LIMITS, activePlanFloors, availableThemePacks, createPlanFloors, floorPlanState, isAdaptiveFloor, observationGiftCandidates, planFloorCount, planStartGiftIds, runModeById, runModeForPlan, startGiftKeywordForGift, startKeywordGiftCandidates, themeGiftCandidateIds } from "./planner-rules.js?v=1.0.1";
import { decodePlanCode, encodePlanCode } from "./plan-code.js?v=1.0.1";
import { APP_RELEASE } from "./release-notes.js?v=1.0.1";

const STORAGE_KEY = "limbus-local-state-v1";
const MEDIA_DB = "limbus-local-media-v1";
const MEDIA_STORE = "images";
const INITIAL_DEPLOYMENT_LIMIT = 7;
const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost"]);
const CAN_UPDATE_CATALOG = LOCAL_HOSTNAMES.has(location.hostname);
document.title = `Limbus Local v${APP_RELEASE.version}`;

async function loadBuiltInCatalog() {
  try {
    const response = await fetch(`./data/catalog.json?v=${APP_RELEASE.version}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.identities) || !Array.isArray(data.egos) || !Array.isArray(data.gifts)) {
      throw new Error("도감 파일 형식이 올바르지 않습니다.");
    }
    return data;
  } catch (error) {
    console.error("기본 도감 읽기 실패", error);
    return { meta: { generatedAt: "", assetFailures: [] }, identities: [], egos: [], gifts: [], themePacks: [] };
  }
}

const BUILT_IN_CATALOG = await loadBuiltInCatalog();
BUILT_IN_CATALOG.themePacks ??= [];

const SINNERS = [
  { id: "yi-sang", name: "이상" },
  { id: "faust", name: "파우스트" },
  { id: "don-quixote", name: "돈키호테" },
  { id: "ryoshu", name: "료슈" },
  { id: "meursault", name: "뫼르소" },
  { id: "hong-lu", name: "홍루" },
  { id: "heathcliff", name: "히스클리프" },
  { id: "ishmael", name: "이스마엘" },
  { id: "rodion", name: "로쟈" },
  { id: "sinclair", name: "싱클레어" },
  { id: "outis", name: "오티스" },
  { id: "gregor", name: "그레고르" },
];

const AFFINITIES = [
  { id: "wrath", name: "분노", color: "#d9574d" },
  { id: "lust", name: "색욕", color: "#e47f35" },
  { id: "sloth", name: "나태", color: "#d9b74b" },
  { id: "gluttony", name: "탐식", color: "#6ab766" },
  { id: "gloom", name: "우울", color: "#55a9c4" },
  { id: "pride", name: "오만", color: "#6f83d4" },
  { id: "envy", name: "질투", color: "#a877d1" },
];

const IDENTITY_GRADES = ["0", "00", "000"];
const EGO_RANKS = ["ZAYIN", "TETH", "HE", "WAW", "ALEPH"];
const GIFT_TIERS = ["I", "II", "III", "IV", "V", "EX"];
const CORE_ARCHETYPE_TAGS = new Set(["화상", "출혈", "진동", "파열", "침잠", "호흡", "충전"]);
const FACTION_TAG_RULES = [
  { label: "엄지", aliases: ["THUMB FINGER"], pattern: /엄지/ },
  { label: "검계", aliases: ["BLADE LINEAGE"], pattern: /검계/ },
  { label: "검지", aliases: ["INDEX FINGER"], pattern: /검지/ },
  { label: "중지", aliases: ["MIDDLE FINGER"], pattern: /중지/ },
  { label: "약지", aliases: ["RING FINGER", "RING FINGER FAUVISM", "RING FINGER POINTILLISM", "RING FINGER PHYSICAL"], pattern: /약지/ },
  { label: "흑운회", aliases: ["BLACK CLOUD"], pattern: /흑운회/ },
  { label: "거미집", aliases: ["SPIDER HOUSE"], pattern: /거미집/ },
  { label: "W사", aliases: ["W CORP"], pattern: /W사/i },
  { label: "R사", aliases: ["R사"], pattern: /R사/i },
  { label: "N사", aliases: ["N사", "N사 광신도"], pattern: /N사/i },
  { label: "리우", aliases: ["LIU"], pattern: /리우/ },
  { label: "세븐", aliases: ["SEVEN"], pattern: /세븐/ },
  { label: "디에치", aliases: ["DIECI"], pattern: /디에치/ },
  { label: "섕크", aliases: ["CINQ"], pattern: /섕크/ },
  { label: "츠바이", aliases: ["ZWEI"], pattern: /츠바이/ },
];
const app = document.querySelector("#app");
const modalRoot = document.querySelector("#modal-root");
const toastRoot = document.querySelector("#toast-root");
const importInput = document.querySelector("#backup-import");

const mediaUrlCache = new Map();
let modal = null;
let state = loadState();
let ui = {
  tab: "deck",
  deckSearch: "",
  identitySearch: "",
  identityKeyword: "",
  catalogType: "identity",
  catalogSearch: "",
  catalogSinner: "",
  catalogCategory: "",
  catalogOwnedOnly: false,
  catalogLimit: 60,
  floor: 0,
  runnerFloor: 0,
  updatingCatalog: false,
};

function uid(prefix) {
  const value = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${value}`;
}

function nowIso() {
  return new Date().toISOString();
}

function emptyResources() {
  return Object.fromEntries(AFFINITIES.map((affinity) => [affinity.id, 0]));
}

function baseIdentities() {
  if (BUILT_IN_CATALOG.identities.length) return BUILT_IN_CATALOG.identities;
  const basicIdentities = SINNERS.map((sinner) => ({
    id: `identity-${sinner.id}-lcb`,
    sinnerId: sinner.id,
    name: "LCB 수감자",
    grade: "0",
    keywords: ["기본"],
    resources: emptyResources(),
    imageId: null,
    builtIn: true,
  }));

  return [
    ...basicIdentities,
    {
      id: "identity-meursault-n-corp-grosshammer",
      gameId: "10504",
      sinnerId: "meursault",
      name: "N사 큰 망치",
      fullName: "N사 큰 망치 뫼르소",
      grade: "000",
      season: "시즌 1",
      releaseDate: "2023-03-09",
      affiliation: ["N사 광신도", "N사"],
      keywords: ["출혈", "못", "광신", "관통", "타격", "도발치", "회복", "보호", "N사 광신도", "N사"],
      resources: { ...emptyResources(), wrath: 2, sloth: 3, pride: 1 },
      imageId: null,
      imagePath: "./assets/identities/10504/full.png",
      imagePosition: "30% center",
      quote: "쥐는 자의 망치는 이곳에 있나니.",
      stats: {
        hp: 304,
        speed: "3~5",
        defenseLevel: "인격 레벨 +5",
        stagger: "50%",
        resistances: { slash: "보통", pierce: "내성", blunt: "취약" },
      },
      skills: [
        {
          id: "1050401",
          slot: "S1",
          copies: 3,
          name: "꿰뚫기",
          affinity: "sloth",
          attackType: "관통",
          basePower: 5,
          coinPower: 1,
          coinCount: 2,
          maxPower: 7,
          weight: 1,
          imagePath: "./assets/identities/10504/skill-1.png",
          effects: [
            "[사용시] 다음 턴에 이 스킬 슬롯의 도발치 4 증가",
            "자신의 체력이 50% 미만일 때 코인 위력 +2",
            "1코인 [적중시] 피해량의 60%만큼 흐트러짐 회복",
            "2코인 [적중시] 피해량의 60%만큼 흐트러짐 회복",
          ],
        },
        {
          id: "1050402",
          slot: "S2",
          copies: 2,
          name: "죄를 씻어내노라",
          affinity: "wrath",
          attackType: "타격",
          basePower: 6,
          coinPower: 3,
          coinCount: 2,
          maxPower: 12,
          weight: 1,
          imagePath: "./assets/identities/10504/skill-2.png",
          effects: [
            "[사용시] 다음 턴에 이 스킬 슬롯의 도발치 6 증가",
            "1코인 [적중시] 못 3 부여",
            "2코인 [적중시] 다음 턴에 속박 3 부여",
            "[적중시] 대상의 못이 5 이상이면 다음 턴에 속박 2, 공격 위력 감소 2 부여",
          ],
        },
        {
          id: "1050403",
          slot: "S3",
          copies: 1,
          name: "이단 말살",
          affinity: "pride",
          attackType: "관통",
          basePower: 8,
          coinPower: 3,
          coinCount: 2,
          maxPower: 14,
          weight: 1,
          imagePath: "./assets/identities/10504/skill-3.png",
          effects: [
            "[사용시] 다음 턴에 이 스킬 슬롯의 도발치 6 증가",
            "1코인 [적중시] 다음 턴에 못 2 부여",
            "2코인 [적중시] 피해량의 50%만큼 체력 회복",
            "대상의 못 1당 체력 회복량 +3%",
          ],
        },
      ],
      defenseSkill: {
        slot: "수비",
        name: "어리석도다…!",
        affinity: "wrath",
        attackType: "반격 · 관통",
        basePower: 15,
        coinPower: -5,
        coinCount: 1,
        maxPower: 10,
        weight: 1,
        effects: [
          "[전투 시작시] 보호 1을 얻음",
          "체력이 50% 미만이면 최종 위력 +2",
        ],
      },
      passives: [
        {
          type: "전투",
          name: "집념의 망치",
          affinity: "wrath",
          cost: 4,
          condition: "공명",
          effect: "전투 시작 시 체력이 50% 미만이면 자신에게 부여된 부정적인 효과 중 1개를 제거하고, 광신 1, 공격 위력 증가 1, 보호 3을 얻음",
        },
        {
          type: "서포트",
          name: "으뜸 영광",
          affinity: "wrath",
          cost: 3,
          condition: "공명",
          effect: "현재 체력이 가장 낮은 아군 1명의 체력이 50% 미만이면 공격 위력 증가 1, 보호 1을 얻음. 대상이 N사 광신도면 광신 1을 추가로 얻음",
        },
      ],
      sources: [
        { label: "Archivum", url: "https://www.archivum.dev/ko/limbus/identity/10504" },
        { label: "LimbusDeck", url: "https://limbusdeck.com/ko/database/identities/n-corp-grosshammer-meursault" },
      ],
      builtIn: true,
    },
  ];
}

function builtInItems(type) {
  if (type === "identity") return BUILT_IN_CATALOG.identities;
  if (type === "ego") return BUILT_IN_CATALOG.egos;
  if (type === "gift") return BUILT_IN_CATALOG.gifts;
  return BUILT_IN_CATALOG.themePacks;
}

function defaultIdentityId(sinnerId) {
  return BUILT_IN_CATALOG.identities.find((identity) => identity.sinnerId === sinnerId && identity.grade === "0")?.id
    ?? `identity-${sinnerId}-lcb`;
}

function createDeck(name = "새 덱") {
  return {
    id: uid("deck"),
    name,
    description: "",
    strategy: "",
    tags: [],
    gameCode: "",
    planIds: [],
    selectedPlanId: null,
    slots: Object.fromEntries(
      SINNERS.map((sinner, index) => [
        sinner.id,
        { identityId: defaultIdentityId(sinner.id), egoIds: [], enabled: true, order: index + 1 },
      ]),
    ),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
}

function createPlan(name = "HARD 플랜 1", source = {}) {
  const runMode = runModeById(source.runMode).id;
  return normalizeStartGiftPlan({
    id: uid("plan"),
    name,
    difficulty: runModeById(runMode).difficulty,
    runMode,
    objective: String(source.objective ?? ""),
    notes: String(source.notes ?? ""),
    observationNotes: String(source.observationNotes ?? ""),
    skillReplacement: String(source.skillReplacement ?? ""),
    closingNotes: String(source.closingNotes ?? ""),
    startGiftIds: Array.isArray(source.startGiftIds) ? [...new Set(source.startGiftIds)] : [],
    observationGiftIds: Array.isArray(source.observationGiftIds) ? [...new Set(source.observationGiftIds)] : undefined,
    startGiftKeyword: String(source.startGiftKeyword ?? ""),
    floors: createPlanFloors(Array.isArray(source.floors) ? source.floors : []),
    steps: Array.isArray(source.steps)
      ? source.steps.map((step) => ({ id: uid("step"), text: String(step.text ?? "").trim() })).filter((step) => step.text)
      : [],
    completedStepIds: [],
    acquiredGiftIds: [],
    giftEnhancements: {},
    runnerNextAction: "",
    runnerCurrency: 0,
    runnerNotes: "",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
}

function initialState() {
  const deck = createDeck("첫 번째 덱");
  return {
    version: 5,
    catalog: {
      identities: [],
      egos: [],
      gifts: [],
      themePacks: [],
    },
    owned: { identityIds: [], egoIds: [], identityKnownIds: [], egoKnownIds: [] },
    decks: [deck],
    plans: [],
    selectedDeckId: deck.id,
  };
}

function normalizeState(candidate) {
  if (!candidate || typeof candidate !== "object") return initialState();
  const defaults = initialState();
  const incomingIdentities = Array.isArray(candidate.catalog?.identities) ? candidate.catalog.identities : [];
  const incomingEgos = Array.isArray(candidate.catalog?.egos) ? candidate.catalog.egos : [];
  const incomingGifts = Array.isArray(candidate.catalog?.gifts) ? candidate.catalog.gifts : [];
  const incomingThemePacks = Array.isArray(candidate.catalog?.themePacks) ? candidate.catalog.themePacks : [];
  const legacyIdentityIds = new Map();
  for (const item of incomingIdentities.filter((identity) => identity.builtIn)) {
    if (item.gameId) legacyIdentityIds.set(item.id, `identity-${item.gameId}`);
  }
  for (const sinner of SINNERS) {
    legacyIdentityIds.set(`identity-${sinner.id}-lcb`, defaultIdentityId(sinner.id));
  }
  const identities = incomingIdentities.filter((item) => !item.builtIn);

  const decks = Array.isArray(candidate.decks) && candidate.decks.length
    ? candidate.decks
    : defaults.decks;
  for (const deck of decks) {
    deck.name = String(deck.name || "이름 없는 덱");
    deck.description = String(deck.description ?? "");
    deck.strategy = String(deck.strategy ?? "");
    deck.gameCode = String(deck.gameCode ?? "");
    const legacyPlanId = typeof deck.planId === "string" ? deck.planId : null;
    deck.planIds = Array.isArray(deck.planIds) ? [...new Set(deck.planIds.filter(Boolean))] : [];
    if (legacyPlanId && !deck.planIds.includes(legacyPlanId)) deck.planIds.push(legacyPlanId);
    deck.selectedPlanId = deck.planIds.includes(deck.selectedPlanId) ? deck.selectedPlanId : deck.planIds[0] ?? null;
    delete deck.planId;
    deck.tags = Array.isArray(deck.tags) ? deck.tags : [];
    deck.slots = deck.slots && typeof deck.slots === "object" ? deck.slots : {};
    for (const sinner of SINNERS) {
      deck.slots[sinner.id] ??= {
        identityId: defaultIdentityId(sinner.id),
        egoIds: [],
      };
      deck.slots[sinner.id].identityId = legacyIdentityIds.get(deck.slots[sinner.id].identityId)
        ?? deck.slots[sinner.id].identityId
        ?? defaultIdentityId(sinner.id);
      deck.slots[sinner.id].egoIds = Array.isArray(deck.slots[sinner.id].egoIds)
        ? deck.slots[sinner.id].egoIds
        : [];
      deck.slots[sinner.id].enabled = deck.slots[sinner.id].enabled !== false;
      deck.slots[sinner.id].order = Number(deck.slots[sinner.id].order) || SINNERS.indexOf(sinner) + 1;
    }
    normalizeDeploymentOrder(deck);
  }

  const plans = Array.isArray(candidate.plans) ? candidate.plans : [];
  for (const plan of plans) {
    plan.name = String(plan.name || "이름 없는 기프트 플랜");
    plan.runMode = runModeForPlan(plan);
    plan.difficulty = runModeById(plan.runMode).difficulty;
    plan.objective = String(plan.objective ?? "");
    plan.notes = String(plan.notes ?? "");
    plan.observationNotes = String(plan.observationNotes ?? "");
    plan.skillReplacement = String(plan.skillReplacement ?? "");
    plan.closingNotes = String(plan.closingNotes ?? "");
    plan.startGiftIds = Array.isArray(plan.startGiftIds) ? plan.startGiftIds : [];
    plan.observationGiftIds = Array.isArray(plan.observationGiftIds) ? plan.observationGiftIds : undefined;
    plan.startGiftKeyword = String(plan.startGiftKeyword ?? "");
    normalizeStartGiftPlan(plan);
    plan.steps = Array.isArray(plan.steps) ? plan.steps : [];
    plan.completedStepIds = Array.isArray(plan.completedStepIds) ? plan.completedStepIds : [];
    plan.acquiredGiftIds = Array.isArray(plan.acquiredGiftIds) ? plan.acquiredGiftIds : [];
    plan.giftEnhancements = plan.giftEnhancements && typeof plan.giftEnhancements === "object" ? plan.giftEnhancements : {};
    plan.runnerNextAction = String(plan.runnerNextAction ?? "");
    plan.runnerCurrency = Math.max(0, Number(plan.runnerCurrency) || 0);
    plan.runnerNotes = String(plan.runnerNotes ?? "");
    plan.floors = createPlanFloors(Array.isArray(plan.floors) ? plan.floors : []);
  }

  const validPlanIds = new Set(plans.map((plan) => plan.id));
  for (const deck of decks) {
    deck.planIds = deck.planIds.filter((id) => validPlanIds.has(id));
    deck.selectedPlanId = deck.planIds.includes(deck.selectedPlanId) ? deck.selectedPlanId : deck.planIds[0] ?? null;
  }

  const selectedDeckId = decks.some((deck) => deck.id === candidate.selectedDeckId)
    ? candidate.selectedDeckId
    : decks[0].id;

  return {
    version: 5,
    catalog: {
      identities,
      egos: incomingEgos.filter((item) => !item.builtIn),
      gifts: incomingGifts.filter((item) => !item.builtIn),
      themePacks: incomingThemePacks.filter((item) => !item.builtIn),
    },
    owned: {
      identityIds: Array.isArray(candidate.owned?.identityIds) ? candidate.owned.identityIds : [],
      egoIds: Array.isArray(candidate.owned?.egoIds) ? candidate.owned.egoIds : [],
      identityKnownIds: Array.isArray(candidate.owned?.identityKnownIds)
        ? candidate.owned.identityKnownIds
        : Array.isArray(candidate.owned?.identityIds) ? candidate.owned.identityIds : [],
      egoKnownIds: Array.isArray(candidate.owned?.egoKnownIds)
        ? candidate.owned.egoKnownIds
        : Array.isArray(candidate.owned?.egoIds) ? candidate.owned.egoIds : [],
    },
    decks,
    plans,
    selectedDeckId,
  };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeState(JSON.parse(saved)) : initialState();
  } catch (error) {
    console.error("저장 데이터 읽기 실패", error);
    return initialState();
  }
}

function saveState(message) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (message) toast(message);
  } catch (error) {
    console.error("저장 실패", error);
    toast("저장하지 못했습니다. 백업을 만든 뒤 브라우저 저장 공간을 확인해 주세요.", true);
  }
}

function selectedDeck() {
  return state.decks.find((deck) => deck.id === state.selectedDeckId) ?? state.decks[0];
}

function selectedPlan() {
  const deck = selectedDeck();
  return deck?.selectedPlanId ? state.plans.find((plan) => plan.id === deck.selectedPlanId) ?? null : null;
}

function plansForDeck(deck = selectedDeck()) {
  if (!deck) return [];
  return deck.planIds.map((id) => state.plans.find((plan) => plan.id === id)).filter(Boolean);
}

function nextPlanName(deck, runMode = "HARD") {
  const label = runModeById(runMode).label;
  const prefix = `${label} 플랜`;
  const used = new Set(plansForDeck(deck).map((plan) => plan.name));
  let number = 1;
  while (used.has(`${prefix} ${number}`)) number += 1;
  return `${prefix} ${number}`;
}

function uniquePlanName(deck, desired) {
  const base = String(desired || "불러온 플랜").trim() || "불러온 플랜";
  const used = new Set(plansForDeck(deck).map((plan) => plan.name));
  if (!used.has(base)) return base;
  let number = 2;
  while (used.has(`${base} ${number}`)) number += 1;
  return `${base} ${number}`;
}

function attachPlan(deck, plan) {
  state.plans.push(plan);
  if (!deck.planIds.includes(plan.id)) deck.planIds.push(plan.id);
  deck.selectedPlanId = plan.id;
}

function identityById(id) {
  return state.catalog.identities.find((identity) => identity.id === id)
    ?? BUILT_IN_CATALOG.identities.find((identity) => identity.id === id)
    ?? null;
}

function egoById(id) {
  return state.catalog.egos.find((ego) => ego.id === id)
    ?? BUILT_IN_CATALOG.egos.find((ego) => ego.id === id)
    ?? null;
}

function giftById(id) {
  return state.catalog.gifts.find((gift) => gift.id === id)
    ?? BUILT_IN_CATALOG.gifts.find((gift) => gift.id === id)
    ?? null;
}

function normalizeStartGiftPlan(plan) {
  const hasExplicitObservation = Array.isArray(plan.observationGiftIds);
  const startIds = Array.isArray(plan.startGiftIds) ? [...new Set(plan.startGiftIds.filter(Boolean))] : [];
  const observationIds = hasExplicitObservation ? [...new Set(plan.observationGiftIds.filter(Boolean))] : startIds.slice(START_GIFT_LIMITS.keyword);
  plan.startGiftIds = startIds.slice(0, START_GIFT_LIMITS.keyword);
  plan.observationGiftIds = observationIds
    .filter((id) => !plan.startGiftIds.includes(id))
    .slice(0, START_GIFT_LIMITS.observation);

  const keyword = String(plan.startGiftKeyword ?? "").trim();
  plan.startGiftKeyword = keyword || startGiftKeywordForGift(giftById(plan.startGiftIds[0])) || "";
  return plan;
}

function themePackById(id) {
  return state.catalog.themePacks.find((pack) => pack.id === id)
    ?? BUILT_IN_CATALOG.themePacks.find((pack) => pack.id === id)
    ?? null;
}

function sinnerById(id) {
  return SINNERS.find((sinner) => sinner.id === id);
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function parseTags(value) {
  return [...new Set(String(value).split(",").map((tag) => tag.trim()).filter(Boolean))];
}

function parseFloorList(value, maximum = 15) {
  return [...new Set(String(value).match(/\d+/g)?.map(Number) ?? [])]
    .filter((floor) => floor >= 1 && floor <= maximum)
    .sort((a, b) => a - b);
}

function icon(name) {
  const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M5 21h14"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    play: '<path d="m5 3 14 9-14 9V3z"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.34 5.66M20 4v7h-7"/>',
    code: '<path d="m8 9-4 3 4 3M16 9l4 3-4 3M14 5l-4 14"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3L5.8 21 7 14.2l-5-4.9 6.9-1L12 2z"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    deck: '<path d="M4 4h16v16H4zM8 4v16M8 9h12M8 15h12"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h3a3 3 0 0 0 3-3V8a3 3 0 0 1 3-3h-1"/>',
    library: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5zM4 6.5v13M8 7h8"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M22 12h-3M12 22v-3M2 12h3"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
    swap: '<path d="m7 7 3-3 3 3M10 4v12M17 17l-3 3-3-3M14 20V8"/>',
    flag: '<path d="M5 22V4M5 5h11l-1.5 3L16 11H5"/>',
    filter: '<path d="M4 5h16M7 12h10M10 19h4"/>',
  };
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] ?? ""}</svg>`;
}

function imageMarkup(imageId, alt, fallback, className, imagePath = "", imagePosition = "center") {
  let image = "";
  if (imageId) {
    image = `<img hidden loading="lazy" decoding="async" data-image-id="${escapeHtml(imageId)}" alt="${escapeHtml(alt)}" style="object-position:${escapeHtml(imagePosition)}" />`;
  } else if (imagePath) {
    image = `<img loading="lazy" decoding="async" src="${escapeHtml(imagePath)}" alt="${escapeHtml(alt)}" style="object-position:${escapeHtml(imagePosition)}" />`;
  }
  const fallbackHidden = !imageId && imagePath ? " hidden" : "";
  return `<div class="${className}"><span${fallbackHidden}>${escapeHtml(fallback)}</span>${image}</div>`;
}

function toast(message, isError = false) {
  const element = document.createElement("div");
  element.className = `toast${isError ? " error" : ""}`;
  element.textContent = message;
  toastRoot.append(element);
  setTimeout(() => element.remove(), 3200);
}

function render() {
  const deck = selectedDeck();
  app.innerHTML = `
    <div class="app-shell tab-${ui.tab}">
      ${renderTopbar()}
      <div class="body-grid">
        ${renderSidebar()}
        <main class="main-content">
          ${ui.tab === "deck" ? renderDeckEditor(deck) : ""}
          ${ui.tab === "plan" ? renderPlanEditor(deck) : ""}
          ${ui.tab === "catalog" ? renderCatalogManager() : ""}
        </main>
      </div>
    </div>
  `;
  renderModal();
  hydrateImages();
}

function renderTopbar() {
  return `
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">L</div>
        <div class="brand-copy">
          <div class="brand-title">Limbus Local</div>
          <div class="brand-subtitle">덱 · 거울던전 연구실</div>
        </div>
      </div>
      <nav class="main-nav" aria-label="주요 화면">
        ${navButton("deck", "덱 편성", "deck")}
        ${navButton("plan", "런 플래너", "route")}
        ${navButton("catalog", "도감 · 보유", "library")}
      </nav>
      <div class="top-actions">
        <div class="local-status"><span class="status-dot"></span>이 컴퓨터에 저장</div>
        <button class="release-trigger" data-action="show-release" title="v${APP_RELEASE.version} 업데이트 노트 보기"><span>BUILD</span><strong>${APP_RELEASE.version}</strong></button>
        <button class="icon-button" data-action="export-backup" title="전체 백업 파일 만들기" aria-label="백업">${icon("download")}</button>
        <button class="icon-button" data-action="import-backup" title="백업 파일 불러오기" aria-label="복원">${icon("upload")}</button>
      </div>
    </header>
  `;
}

function navButton(tab, label, iconName) {
  return `<button class="nav-button${ui.tab === tab ? " active" : ""}" data-action="change-tab" data-tab="${tab}">${icon(iconName)}<span>${label}</span></button>`;
}

function renderSidebar() {
  const query = ui.deckSearch.trim().toLowerCase();
  const decks = state.decks.filter((deck) => {
    const haystack = [deck.name, deck.description, deck.strategy, ...(deck.tags ?? [])].join(" ").toLowerCase();
    return haystack.includes(query);
  });

  return `
    <aside class="sidebar">
      <div class="sidebar-head">
        <h2>내 덱 ${state.decks.length}</h2>
        <button class="icon-button" data-action="add-deck" title="새 덱 만들기">${icon("plus")}</button>
      </div>
      <div class="sidebar-search">
        <input data-live="deck-search" value="${escapeHtml(ui.deckSearch)}" placeholder="이름, 태그, 운용법 검색" aria-label="덱 검색" />
      </div>
      <div class="deck-list">
        ${decks.length ? decks.map(renderDeckListItem).join("") : '<div class="muted small" style="padding: 12px;">검색 결과가 없습니다.</div>'}
      </div>
      <div class="sidebar-library-summary">
        ${renderOwnershipSummary("identity", "인격")}
        ${renderOwnershipSummary("ego", "E.G.O")}
        <button data-action="change-tab" data-tab="catalog">도감에서 정리</button>
      </div>
    </aside>
  `;
}

function renderOwnershipSummary(type, label) {
  const ownedIds = state.owned[type === "identity" ? "identityIds" : "egoIds"] ?? [];
  const knownIds = state.owned[type === "identity" ? "identityKnownIds" : "egoKnownIds"] ?? [];
  return knownIds.length
    ? `<span><strong>${ownedIds.length}/${knownIds.length}</strong> 보유 ${label}</span>`
    : `<span><strong>미설정</strong> 보유 ${label}</span>`;
}

function renderDeckListItem(deck) {
  const activeCount = Object.values(deck.slots ?? {}).filter((slot) => slot.enabled).length;
  const meta = deck.tags?.length ? deck.tags.join(" · ") : `${activeCount}명 출전 · 플랜 ${(deck.planIds ?? []).length}개`;
  return `
    <div class="deck-list-item${deck.id === state.selectedDeckId ? " active" : ""}">
      <button class="deck-select" data-action="select-deck" data-id="${deck.id}">
        <span class="deck-list-name">${escapeHtml(deck.name || "이름 없는 덱")}</span>
        <span class="deck-list-meta">${escapeHtml(meta)}</span>
      </button>
      <button class="icon-button danger" data-action="delete-deck" data-id="${deck.id}" title="덱 삭제" ${state.decks.length === 1 ? "disabled" : ""}>${icon("trash")}</button>
    </div>
  `;
}

function orderedDeckSlots(deck) {
  return SINNERS.map((sinner, index) => ({
    sinner,
    index,
    slot: deck.slots[sinner.id],
  })).sort((a, b) => a.slot.order - b.slot.order || a.index - b.index);
}

function countIdentityTags(identities, extractor) {
  const counts = new Map();
  for (const identity of identities) {
    for (const tag of uniqueStrings(extractor(identity))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
}

function identityFactionTags(identity) {
  const affiliations = new Set((identity.affiliation ?? []).map((value) => String(value).toUpperCase()));
  const name = `${identity.name ?? ""} ${identity.fullName ?? ""}`;
  return FACTION_TAG_RULES
    .filter((rule) => rule.pattern.test(name) || rule.aliases.some((alias) => affiliations.has(alias.toUpperCase())))
    .map((rule) => rule.label);
}

function identitySpecialTags(identity) {
  const operationalText = [
    identity.name,
    identity.fullName,
    ...(identity.skills ?? []).flatMap((skill) => [skill.name, ...(skill.effects ?? [])]),
    ...(identity.passives ?? []).flatMap((passive) => [passive.name, passive.effect]),
  ].filter(Boolean).join(" ");
  return /탄환|장전|재장전|잔탄|마탄|흉탄/.test(operationalText) ? ["탄환"] : [];
}

function identityProfile(identities) {
  const factionCounts = countIdentityTags(identities, identityFactionTags);
  const archetypeCounts = countIdentityTags(identities, (identity) => (identity.keywords ?? []).filter((tag) => CORE_ARCHETYPE_TAGS.has(tag)));
  const specialCounts = countIdentityTags(identities, identitySpecialTags);
  const factionTags = factionCounts.filter(([, count]) => count >= 3);
  const archetypeTags = archetypeCounts.filter(([, count]) => count >= 3);
  const specialTags = specialCounts.filter(([, count]) => count >= 2);
  const primaryTags = [...factionTags, ...archetypeTags, ...specialTags]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
  return {
    factionCounts,
    archetypeCounts,
    specialCounts,
    factionTags,
    archetypeTags,
    specialTags,
    primaryTags,
    recommendationTags: uniqueStrings([...archetypeTags, ...specialTags].map(([name]) => name)),
  };
}

function deckAnalysis(deck) {
  const activeEntries = orderedDeckSlots(deck).filter((entry) => entry.slot.enabled);
  const identities = activeEntries.map((entry) => identityById(entry.slot.identityId)).filter(Boolean);
  const profile = identityProfile(identities);
  const keywordCounts = new Map();
  const attackCounts = new Map();
  for (const identity of identities) {
    for (const keyword of uniqueStrings([...(identity.keywords ?? []), ...(identity.effectTags ?? [])])) {
      keywordCounts.set(keyword, (keywordCounts.get(keyword) ?? 0) + 1);
    }
    for (const skill of identity.skills ?? []) {
      attackCounts.set(skill.attackType, (attackCounts.get(skill.attackType) ?? 0) + Number(skill.copies ?? 1));
    }
  }
  const egoCosts = Object.fromEntries(AFFINITIES.map((item) => [item.id, 0]));
  for (const entry of activeEntries) {
    for (const egoId of entry.slot.egoIds ?? []) {
      const ego = egoById(egoId);
      for (const cost of ego?.costs ?? []) egoCosts[cost.affinity] = (egoCosts[cost.affinity] ?? 0) + Number(cost.amount ?? 0);
    }
  }
  const warnings = [];
  if (!activeEntries.length) warnings.push("출전하도록 켠 수감자가 없습니다.");
  const orders = activeEntries.map((entry) => entry.slot.order);
  if (new Set(orders).size !== orders.length) warnings.push("출전 순서가 겹쳐 있습니다.");
  const codeUnavailable = activeEntries.filter((entry) => !identityById(entry.slot.identityId)?.gameId);
  if (codeUnavailable.length) warnings.push("게임 ID가 없는 직접 추가 인격은 덱 코드로 만들 수 없습니다.");
  return {
    activeCount: activeEntries.length,
    keywordCounts: [...keywordCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko")),
    attackCounts: [...attackCounts.entries()].sort((a, b) => b[1] - a[1]),
    egoCosts,
    warnings,
    ...profile,
  };
}

function renderDeckPortraitRail(deck, className = "deck-portrait-rail") {
  const entries = orderedDeckSlots(deck).filter(({ slot }) => slot.enabled).slice(0, 7);
  return `<div class="${className}" aria-label="출전 인격 미리보기">${entries.map(({ sinner, slot }) => {
    const identity = identityById(slot.identityId);
    return `<div title="${escapeHtml(`${sinner.name} · ${identity?.name ?? "인격 미선택"}`)}">${imageMarkup(identity?.imageId, `${sinner.name} ${identity?.name ?? "인격 미선택"}`, sinner.name.slice(0, 1), "deck-rail-portrait", identity?.imagePath, identity?.imagePosition)}</div>`;
  }).join("")}</div>`;
}

function renderDeploymentOrder(deck) {
  const activeOrder = orderedDeckSlots(deck).filter(({ slot }) => slot.enabled);
  const activeIndexBySinner = new Map(activeOrder.map(({ sinner }, index) => [sinner.id, index]));
  const reserveCount = Math.max(0, activeOrder.length - INITIAL_DEPLOYMENT_LIMIT);
  return `
    <section class="panel deployment-panel">
      <div class="panel-head"><h2>출전 순서</h2><span class="muted small">최초 출격 ${Math.min(activeOrder.length, INITIAL_DEPLOYMENT_LIMIT)}명${reserveCount ? ` · 연속전투 예비 ${reserveCount}명` : ""}</span></div>
      <div class="panel-body deployment-list">
        ${SINNERS.map((sinner) => {
          const slot = deck.slots[sinner.id];
          const identity = identityById(slot.identityId);
          const activeIndex = activeIndexBySinner.get(sinner.id) ?? -1;
          return `
            <div class="deployment-item${slot.enabled ? " active" : ""}">
              <button class="deployment-toggle" data-action="toggle-deployment" data-sinner-id="${sinner.id}" title="출전 여부 변경">
                <span class="deployment-order${slot.enabled && slot.order > INITIAL_DEPLOYMENT_LIMIT ? " reserve" : ""}">${slot.enabled ? String(slot.order).padStart(2, "0") : "--"}</span>
                ${imageMarkup(identity?.imageId, identity?.name ?? "인격 미선택", sinner.name.slice(0, 1), "deployment-portrait", identity?.imagePath, identity?.imagePosition)}
                <strong title="${escapeHtml(identity?.name ?? "인격 미선택")}">${escapeHtml(identity?.name ?? "인격 미선택")}</strong>
              </button>
              <div class="deployment-actions">
                <button class="icon-button" data-action="move-deployment" data-sinner-id="${sinner.id}" data-direction="up" title="편성 순서 앞으로" ${activeIndex <= 0 ? "disabled" : ""}>${icon("left")}</button>
                <button class="icon-button" data-action="move-deployment" data-sinner-id="${sinner.id}" data-direction="down" title="편성 순서 뒤로" ${activeIndex < 0 || activeIndex === activeOrder.length - 1 ? "disabled" : ""}>${icon("right")}</button>
              </div>
            </div>`;
        }).join("")}
      </div>
    </section>`;
}

function renderDeckEditor(deck) {
  if (!deck) return renderNoDeck();
  const plan = selectedPlan();
  const totals = AFFINITIES.map((affinity) => {
    const total = SINNERS.reduce((sum, sinner) => {
      if (!deck.slots[sinner.id]?.enabled) return sum;
      const identity = identityById(deck.slots[sinner.id]?.identityId);
      return sum + Number(identity?.resources?.[affinity.id] ?? 0);
    }, 0);
    return { ...affinity, total };
  });
  const analysis = deckAnalysis(deck);
  const topKeywords = analysis.primaryTags.slice(0, 4).map(([name]) => name);
  const equippedEgoCount = SINNERS.reduce((sum, sinner) => sum + (deck.slots[sinner.id]?.egoIds?.length ?? 0), 0);

  return `
    <div class="page-header workspace-page-header">
      <div>
        <div class="page-eyebrow">DECK WORKSPACE</div>
        <h1>덱 편성</h1>
        <p>편성의 핵심과 운용 계획을 한 화면에서 점검합니다.</p>
      </div>
      <div class="page-actions">
        <button class="btn ${plan ? "btn-teal" : "btn-primary"}" data-action="goto-plan">${icon("route")}${plan ? "연결된 플랜 보기" : "런 플랜 만들기"}</button>
      </div>
    </div>

    <section class="workspace-overview deck-workspace-overview">
      <div class="workspace-overview-copy">
        <span class="workspace-kicker">현재 작업 덱</span>
        <h2>${escapeHtml(deck.name)}</h2>
        <p>${escapeHtml(deck.description || deck.strategy || "편성의 목적과 운용 메모를 기록해 두면 플래너에서도 함께 확인할 수 있습니다.")}</p>
        <div class="workspace-metrics">
          <span><strong>${analysis.activeCount}</strong> 출전</span>
          <span><strong>${equippedEgoCount}</strong> E.G.O</span>
          <span><strong>${plan ? "연결" : "없음"}</strong> 런 플랜</span>
          <span><strong>${escapeHtml(topKeywords.join(" · ") || "혼합 편성")}</strong> 정체성</span>
        </div>
      </div>
      ${renderDeckPortraitRail(deck)}
    </section>

    ${renderDeploymentOrder(deck)}

    <details class="panel editor-disclosure">
      <summary><span>${icon("edit")}덱 정보와 게임 코드</span><small>이름, 태그, 운용 메모, 가져오기 · 내보내기</small></summary>
      <div class="panel-body form-grid">
        <label class="field field-6"><span>덱 이름</span><input data-deck-field="name" value="${escapeHtml(deck.name)}" /></label>
        <label class="field field-6"><span>태그</span><input data-deck-field="tags" value="${escapeHtml(deck.tags.join(", "))}" placeholder="예: 침잠, 거울던전, 보스전" /></label>
        <label class="field field-12"><span>짧은 설명</span><input data-deck-field="description" value="${escapeHtml(deck.description)}" placeholder="덱을 구분할 한 줄 설명" /></label>
        <label class="field field-6"><span>운용 메모</span><textarea data-deck-field="strategy" placeholder="전투 순서, 주의점, 대체 인격 등을 기록">${escapeHtml(deck.strategy)}</textarea></label>
        <label class="field field-6"><span>게임 덱 코드</span><textarea data-deck-field="gameCode" placeholder="게임에서 복사한 덱 코드를 붙여넣기">${escapeHtml(deck.gameCode)}</textarea></label>
        <div class="field field-12">
          <div class="button-row code-actions">
            <button class="btn btn-primary" data-action="generate-game-code">${icon("code")}현재 편성으로 코드 만들기</button>
            <button class="btn" data-action="apply-game-code" ${deck.gameCode ? "" : "disabled"}>${icon("upload")}코드에서 편성 가져오기</button>
            <button class="btn" data-action="copy-game-code" ${deck.gameCode ? "" : "disabled"}>${icon("copy")}게임 덱 코드 복사</button>
            <span class="muted small">게임과 호환되는 12인 편성 코드입니다.</span>
          </div>
        </div>
      </div>
    </details>

    <section class="section-block">
      <div class="filter-bar">
        <input data-live="identity-search" value="${escapeHtml(ui.identitySearch)}" placeholder="편성된 인격 이름 검색" aria-label="편성 인격 검색" />
        <input data-live="identity-keyword" value="${escapeHtml(ui.identityKeyword)}" placeholder="키워드 필터" aria-label="인격 키워드 필터" />
      </div>
      <div class="sinner-grid">${SINNERS.map((sinner, index) => renderSinnerSlot(deck, sinner, index)).join("")}</div>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>죄악 자원 합계</h2><span class="muted small">데이터 관리에서 인격별 수치를 입력한 값의 합</span></div>
      <div class="panel-body">
        <div class="affinity-grid">
          ${totals.map((item) => `<div class="affinity-cell"><div class="affinity-name" style="--affinity-color:${item.color}">${item.name}</div><div class="affinity-value">${item.total}</div></div>`).join("")}
        </div>
      </div>
    </section>

    <section class="panel deck-analysis-panel">
      <div class="panel-head"><h2>덱 분석</h2><span class="muted small">출전 ${analysis.activeCount}명 기준</span></div>
      <div class="panel-body analysis-grid">
        <div class="analysis-block identity-profile-block"><h3>덱 정체성</h3><div class="profile-groups">
          <div><span>소속 · 3인 이상</span><div class="metric-list">${analysis.factionTags.length ? analysis.factionTags.map(([name, count]) => `<span><strong>${escapeHtml(name)}</strong><b>${count}</b></span>`).join("") : '<span class="muted small">성립한 소속 없음</span>'}</div></div>
          <div><span>전투 키워드 · 3인 이상</span><div class="metric-list">${analysis.archetypeTags.length ? analysis.archetypeTags.map(([name, count]) => `<span><strong>${escapeHtml(name)}</strong><b>${count}</b></span>`).join("") : '<span class="muted small">성립한 키워드 없음</span>'}</div></div>
          <div><span>특수 운용 · 2인 이상</span><div class="metric-list">${analysis.specialTags.length ? analysis.specialTags.map(([name, count]) => `<span><strong>${escapeHtml(name)}</strong><b>${count}</b></span>`).join("") : '<span class="muted small">감지한 특수 운용 없음</span>'}</div></div>
        </div></div>
        <div class="analysis-block"><h3>공격 스킬 매수</h3><div class="metric-list">${analysis.attackCounts.map(([name, count]) => `<span><strong>${escapeHtml(name)}</strong><b>${count}</b></span>`).join("")}</div></div>
        <div class="analysis-block"><h3>장착 E.G.O 자원 요구량</h3><p class="analysis-caption">거던 외 콘텐츠에서 편성 전체의 자원 수급 가능성을 점검합니다.</p><div class="mini-affinity-list">${AFFINITIES.map((item) => `<span style="--affinity-color:${item.color}"><b>${item.name}</b>${analysis.egoCosts[item.id] ?? 0}</span>`).join("")}</div></div>
        <div class="analysis-block"><h3>확인 사항</h3>${analysis.warnings.length ? `<ul class="warning-list">${analysis.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("")}</ul>` : '<div class="analysis-ok">덱 코드 생성에 필요한 정보가 갖춰졌습니다.</div>'}</div>
      </div>
    </section>
  `;
}

function renderNoDeck() {
  return `<div class="empty-state"><div><h2>덱이 없습니다</h2><p>왼쪽의 추가 버튼으로 첫 덱을 만들어 주세요.</p><button class="btn btn-primary" data-action="add-deck">새 덱 만들기</button></div></div>`;
}

function renderSinnerSlot(deck, sinner, index) {
  const slot = deck.slots[sinner.id];
  const identity = identityById(slot?.identityId);
  const search = ui.identitySearch.trim().toLowerCase();
  const keyword = ui.identityKeyword.trim().toLowerCase();
  const matchesSearch = !search || identity?.name.toLowerCase().includes(search) || sinner.name.includes(search);
  const allTags = [...(identity?.keywords ?? []), ...(identity?.effectTags ?? [])];
  const matchesKeyword = !keyword || allTags.some((item) => item.toLowerCase().includes(keyword));
  const dimStyle = matchesSearch && matchesKeyword ? "" : "opacity:.3";
  const egoItems = (slot?.egoIds ?? []).map(egoById).filter(Boolean);
  const keywords = allTags.length ? allTags.slice(0, 3).join(" · ") : "키워드 없음";
  const resources = AFFINITIES.filter((affinity) => Number(identity?.resources?.[affinity.id] ?? 0) > 0);
  const owned = identity && isOwned("identity", identity.id);

  return `
    <article class="sinner-slot${slot?.enabled ? "" : " inactive"}" style="${dimStyle}">
      <div class="sinner-slot-head">
        <span><span class="sinner-number">${String(index + 1).padStart(2, "0")}</span> ${sinner.name}</span>
        <span class="slot-head-actions">
          <span>${identity ? identity.grade : "-"}</span>
          ${identity?.skills?.length ? `<button class="slot-info-button" data-action="view-identity" data-id="${identity.id}" title="인격 상세">${icon("info")}</button>` : ""}
        </span>
      </div>
      <button class="identity-button" data-action="choose-identity" data-sinner-id="${sinner.id}">
        ${imageMarkup(identity?.imageId, `${sinner.name} ${identity?.name ?? "미선택"}`, sinner.name.slice(0, 1), "portrait", identity?.imagePath, identity?.imagePosition)}
        <span class="identity-copy">
          <span class="identity-title-row"><span class="identity-name">${escapeHtml(identity?.name ?? "인격 선택")}</span>${owned ? `<span class="owned-mark" title="보유 인격">${icon("star")}</span>` : ""}</span>
          <span class="identity-meta">${escapeHtml(keywords)}</span>
          <span class="identity-resources">${resources.map((affinity) => `<i style="--resource-color:${affinity.color}" title="${affinity.name} ${identity.resources[affinity.id]}">${identity.resources[affinity.id]}</i>`).join("")}</span>
        </span>
      </button>
      <div class="ego-area">
        <div class="ego-list">
          ${egoItems.length ? egoItems.map((ego) => `
            <span class="selected-media-card ego-media-card">
              <button class="selected-media-view" data-action="view-ego" data-id="${ego.id}" title="${escapeHtml(ego.name)} 상세">
                ${imageMarkup(ego.imageId, ego.name, ego.name.slice(0, 1), "selected-media-image", ego.imagePath)}
                <span>${escapeHtml(ego.name)}</span>
              </button>
              <button class="selected-media-remove" data-action="remove-ego" data-sinner-id="${sinner.id}" data-id="${ego.id}" title="E.G.O 해제">${icon("close")}</button>
            </span>`).join("") : '<span class="muted small">장착한 E.G.O 없음</span>'}
        </div>
        <button class="btn ego-add" data-action="choose-ego" data-sinner-id="${sinner.id}" ${egoItems.length >= 5 ? "disabled" : ""}>${icon("plus")}E.G.O</button>
      </div>
    </article>
  `;
}

function plannedPacksForFloor(plan, floor) {
  if (isAdaptiveFloor(plan, floor?.floor) && !floor.useObservation) {
    return (floor.priorityPackIds ?? []).map(themePackById).filter(Boolean);
  }
  const pack = themePackById(floor?.targetPackId)
    ?? catalogItems("theme").find((item) => item.name === floor?.targetPack)
    ?? null;
  return pack ? [pack] : [];
}

function floorPlanLabel(plan, floor) {
  if (isAdaptiveFloor(plan, floor.floor) && !floor.useObservation) {
    const packs = plannedPacksForFloor(plan, floor);
    if (!packs.length) return "우선순위 미설정";
    return `1순위 ${packs[0].name}${packs.length > 1 ? ` · +${packs.length - 1}` : ""}`;
  }
  const pack = plannedPacksForFloor(plan, floor)[0];
  return pack ? `${isAdaptiveFloor(plan, floor.floor) ? "관측 · " : ""}${pack.name}` : "테마 미선택";
}

function planReadiness(plan) {
  const floors = activePlanFloors(plan);
  const states = floors.map((floor) => floorPlanState(plan, floor));
  const readyFloors = states.filter((state) => state === "ready").length;
  const partialFloors = states.filter((state) => state === "partial").length;
  const briefPoints = Number(Boolean(plan.objective.trim())) + Number(Boolean(plan.notes.trim())) + Number(Boolean(planStartGiftIds(plan).length));
  const earned = readyFloors + partialFloors * 0.5 + briefPoints;
  return {
    readyFloors,
    partialFloors,
    emptyFloors: states.filter((state) => state === "empty").length,
    percent: Math.round((earned / (floors.length + 3)) * 100),
  };
}

function renderPlannedPackList(packs, listName, floorIndex) {
  if (!packs.length) return '<span class="muted small">등록한 팩이 없습니다.</span>';
  return `<div class="adaptive-pack-list">${packs.map((pack, index) => `<div class="adaptive-pack-item"><span><b>${listName === "priority" ? `${index + 1}순위` : "회피"}</b><strong>${escapeHtml(pack.name)}</strong></span><button class="icon-button" data-action="remove-floor-pack" data-list="${listName}" data-id="${pack.id}" data-floor-index="${floorIndex}" title="목록에서 제거">${icon("close")}</button></div>`).join("")}</div>`;
}

function renderPlanEditor(deck) {
  const plan = selectedPlan();
  const deckPlans = plansForDeck(deck);
  if (!plan) {
    return `
      <div class="page-header workspace-page-header"><div><div class="page-eyebrow">MIRROR DUNGEON</div><h1>런 플래너</h1><p>덱에 맞는 시작 기프트부터 층별 실행 순서까지 한 번에 설계합니다.</p></div></div>
      <div class="empty-state plan-empty-state"><div><span class="empty-state-icon">${icon("route")}</span><h2>${escapeHtml(deck.name)}의 첫 런 플랜</h2><p>진행 모드, 시작 기프트, 관찰과 스킬 교체, 층별 테마팩, 실행 체크리스트가 덱에 연결됩니다.</p><div class="button-row empty-actions"><button class="btn btn-primary" data-action="create-plan">${icon("plus")}새 플랜</button><button class="btn" data-action="import-plan-code">${icon("upload")}플랜 코드 불러오기</button></div></div></div>
    `;
  }

  const floors = activePlanFloors(plan);
  if (ui.floor >= floors.length) ui.floor = Math.max(0, floors.length - 1);
  const floor = floors[ui.floor] ?? floors[0];
  const availablePacks = availableThemePacks(catalogItems("theme"), plan, floor.floor)
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const selectedPack = themePackById(floor.targetPackId)
    ?? catalogItems("theme").find((pack) => pack.name === floor.targetPack)
    ?? null;
  const adaptive = isAdaptiveFloor(plan, floor.floor);
  const plannedPacks = plannedPacksForFloor(plan, floor);
  const priorityPacks = (floor.priorityPackIds ?? []).map(themePackById).filter(Boolean);
  const avoidPacks = (floor.avoidPackIds ?? []).map(themePackById).filter(Boolean);
  const selectedPackGiftIds = uniqueStrings(plannedPacks.flatMap(themeGiftCandidateIds));
  const selectedPackGiftSet = new Set(selectedPackGiftIds);
  const exclusiveGiftIds = selectedPack?.exclusiveGiftIds?.length ? selectedPack.exclusiveGiftIds : selectedPack?.giftIds ?? [];
  const incompatibleTargetGiftIds = plannedPacks.length
    ? floor.targetGiftIds.filter((id) => !selectedPackGiftSet.has(id))
    : [];
  const remainingPackGiftCount = selectedPackGiftIds.filter((id) => !floor.targetGiftIds.includes(id)).length;
  const deploymentAnalysis = deckAnalysis(deck);
  const recommendations = plannedPacks.length ? recommendedGifts(deck, plan, selectedPackGiftSet) : [];
  const readiness = planReadiness(plan);
  const trackedGiftIds = uniqueStrings([...planStartGiftIds(plan), ...floors.flatMap((item) => item.targetGiftIds ?? [])]);
  const startGiftCount = planStartGiftIds(plan).length;
  const previewPack = plannedPacks[0] ?? null;
  const topDeckKeywords = deploymentAnalysis.primaryTags.slice(0, 6).map(([name]) => name);
  return `
    <div class="page-header workspace-page-header">
      <div><div class="page-eyebrow">MIRROR DUNGEON / ${escapeHtml(runModeById(runModeForPlan(plan)).label)}</div><h1>런 플래너</h1><p><strong>${escapeHtml(deck.name)}</strong>의 준비와 실행을 한 흐름으로 관리합니다.</p></div>
      <div class="page-actions"><button class="btn btn-teal" data-action="open-runner">${icon("play")}실행 모드</button></div>
    </div>

    <section class="workspace-overview plan-workspace-overview">
      <div class="workspace-overview-copy">
        <span class="workspace-kicker">현재 런 플랜</span>
        <h2>${escapeHtml(plan.name)}</h2>
        <p>${escapeHtml(plan.objective || plan.notes || "이번 런의 목표와 판단 기준을 먼저 적어 두세요.")}</p>
        <div class="workspace-metrics">
          <span><strong>${readiness.readyFloors}/${floors.length}</strong> 층 계획 완료</span>
          <span><strong>${readiness.partialFloors}</strong> 보완 필요</span>
          <span><strong>${trackedGiftIds.length}</strong> 목표 기프트</span>
          <span><strong>${readiness.percent}%</strong> 계획 준비도</span>
        </div>
      </div>
      <div class="plan-overview-visual">
        ${previewPack ? imageMarkup(previewPack.imageId, previewPack.name, previewPack.name.slice(0, 1), "plan-pack-art", previewPack.imagePath) : renderDeckPortraitRail(deck, "plan-deck-portraits")}
        <div><span>${previewPack ? `${floor.floor}층 ${adaptive && !floor.useObservation ? "1순위" : "목표 테마"}` : "현재 편집 층"}</span><strong>${escapeHtml(previewPack?.name ?? `${floor.floor}층 계획 미설정`)}</strong></div>
      </div>
    </section>

    <section class="plan-switcher" aria-label="플랜 선택 및 관리">
      <label class="field"><span>현재 플랜</span><select data-plan-select>${deckPlans.map((item) => `<option value="${item.id}" ${item.id === plan.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}</select></label>
      <div class="plan-switcher-actions">
        <button class="icon-button" data-action="create-plan" title="새 플랜">${icon("plus")}</button>
        <button class="icon-button" data-action="rename-plan" title="플랜 이름 바꾸기">${icon("edit")}</button>
        <button class="icon-button" data-action="duplicate-plan" title="플랜 복제">${icon("copy")}</button>
        <button class="icon-button danger" data-action="delete-plan" title="플랜 삭제">${icon("trash")}</button>
      </div>
    </section>

    <nav class="plan-workflow" aria-label="플랜 작성 단계">
      <button class="${plan.objective && plan.notes ? "complete" : "partial"}" data-action="scroll-plan-section" data-target="plan-brief"><span>01</span>${icon("target")}목표</button>
      <button class="${startGiftCount ? "complete" : "partial"}" data-action="scroll-plan-section" data-target="plan-start"><span>02</span>${icon("star")}시작</button>
      <button class="${plan.observationNotes || plan.skillReplacement ? "complete" : "partial"}" data-action="scroll-plan-section" data-target="plan-observation"><span>03</span>${icon("eye")}관찰 · 교체</button>
      <button class="${readiness.readyFloors === floors.length ? "complete" : readiness.readyFloors || readiness.partialFloors ? "partial" : ""}" data-action="scroll-plan-section" data-target="plan-floors"><span>04</span>${icon("route")}층별 계획</button>
      <button class="${plan.steps.length || plan.closingNotes ? "complete" : "partial"}" data-action="scroll-plan-section" data-target="plan-actions"><span>05</span>${icon("flag")}실행</button>
    </nav>

    <section class="panel plan-section" id="plan-brief">
      <div class="panel-head"><div class="section-heading"><span>01</span><div><h2>런 브리프</h2><small>이 플랜이 무엇을 성공으로 보는지 정합니다.</small></div></div></div>
      <div class="panel-body form-grid">
        <label class="field field-4"><span>진행 모드</span><select data-plan-field="runMode">${RUN_MODES.map((mode) => `<option value="${mode.id}" ${runModeForPlan(plan) === mode.id ? "selected" : ""}>${escapeHtml(mode.label)}</option>`).join("")}</select></label>
        <div class="field field-8"><span>플랜 코드</span><div class="compact-code-row"><input data-plan-code readonly value="${escapeHtml(encodePlanCode(plan))}" aria-label="현재 플랜 코드" /><button class="icon-button" data-action="copy-plan-code" title="플랜 코드 복사">${icon("copy")}</button><button class="icon-button" data-action="import-plan-code" title="플랜 코드 불러오기">${icon("upload")}</button></div></div>
        <label class="field field-6"><span>런 목표</span><textarea data-plan-field="objective" placeholder="예: 침잠 기프트 완성 후 5층 보스 안정 클리어">${escapeHtml(plan.objective)}</textarea></label>
        <label class="field field-6"><span>핵심 원칙</span><textarea data-plan-field="notes" placeholder="상점 우선순위, 리롤 기준, 포기할 조건">${escapeHtml(plan.notes)}</textarea></label>
        <div class="field field-12"><span>연결 덱의 성립 태그</span><div class="plan-keyword-row">${topDeckKeywords.length ? topDeckKeywords.map((keyword, index) => `<span class="plan-keyword${index === 0 ? " primary" : ""}">${escapeHtml(keyword)}</span>`).join("") : '<span class="muted small">3인 이상 소속·전투 태그가 아직 없습니다.</span>'}</div></div>
      </div>
    </section>

    <div class="plan-two-column" id="plan-start">
      <section class="panel plan-section">
        <div class="panel-head"><div class="section-heading"><span>02</span><div><h2>시작 기프트</h2><small>키워드 3개와 관측 3개까지 분리해 준비</small></div></div><span class="start-gift-total">${startGiftCount}/${START_GIFT_LIMITS.total}</span></div>
        <div class="panel-body plan-gift-stage">${renderStartGiftPlanner(plan)}</div>
      </section>
      <section class="panel plan-section recommendation-panel">
        <div class="panel-head"><div><h2>태그 일치 기프트</h2><span class="muted small">성립한 전투 태그만 사용 · 출전 ${deploymentAnalysis.activeCount}명</span></div><span class="recommendation-count">${recommendations.length}</span></div>
        <div class="panel-body recommendation-list">
          ${!plannedPacks.length ? '<div class="recommendation-empty"><strong>현재 층의 팩 후보를 먼저 정하세요.</strong><span>확정 팩 또는 6~10층 우선순위 팩 안에서만 기프트를 대조합니다.</span></div>' : recommendations.length ? recommendations.slice(0, 8).map(({ gift, matches }) => `
            <article class="recommendation-item">
              ${imageMarkup(gift.imageId, gift.name, gift.name.slice(0, 1), "recommendation-image", gift.imagePath)}
              <button class="recommendation-copy" data-action="view-gift" data-id="${gift.id}"><strong>${escapeHtml(gift.name)}</strong><span>${escapeHtml([gift.tier !== "-" ? `${gift.tier}등급` : "", ...matches].filter(Boolean).join(" · "))}</span></button>
              <button class="icon-button" data-action="add-recommended-gift" data-id="${gift.id}" data-floor-index="${ui.floor}" title="현재 층 목표에 추가">${icon("plus")}</button>
            </article>`).join("") : '<span class="muted small">성립한 덱 태그와 일치하는 기프트가 없습니다.</span>'}
        </div>
      </section>
    </div>

    <section class="panel plan-section" id="plan-observation">
      <div class="panel-head"><div class="section-heading"><span>03</span><div><h2>관찰과 스킬 교체</h2><small>런 도중 잊기 쉬운 판단 기준을 따로 둡니다.</small></div></div></div>
      <div class="panel-body plan-observation-grid">
        <label class="planning-note planning-note-observe"><span>${icon("eye")}기프트 관찰 · 상점 기준</span><textarea data-plan-field="observationNotes" placeholder="예: 2층까지 핵심 기프트가 없으면 리롤, 합성 재료는 잠금">${escapeHtml(plan.observationNotes)}</textarea></label>
        <label class="planning-note planning-note-skill"><span>${icon("swap")}스킬 교체 계획</span><textarea data-plan-field="skillReplacement" placeholder="예: 1스킬 2개를 2스킬로 교체, 3스킬 우선 강화">${escapeHtml(plan.skillReplacement)}</textarea></label>
      </div>
    </section>

    <section class="panel plan-section floor-planning-panel" id="plan-floors">
      <div class="panel-head">
        <div class="section-heading"><span>04</span><div><h2>층별 테마 계획</h2><small>완료 ${readiness.readyFloors} · 보완 ${readiness.partialFloors} · 미작성 ${readiness.emptyFloors}</small></div></div>
      </div>
      <div class="floor-workspace">
        <nav class="floor-rail" aria-label="층 선택">${floors.map((item, index) => {
          const status = floorPlanState(plan, item);
          return `<button class="${ui.floor === index ? "active " : ""}${status}" data-action="select-floor" data-index="${index}"><span>${String(item.floor).padStart(2, "0")}</span><div><strong>${item.floor}층${isAdaptiveFloor(plan, item.floor) ? " · 변동" : ""}</strong><small>${escapeHtml(floorPlanLabel(plan, item))}</small></div><em>${status === "ready" ? "✓" : item.targetGiftIds.length || "·"}</em></button>`;
        }).join("")}</nav>
        <div class="floor-editor-v2">
          <div class="floor-editor-heading"><div><span>${floor.floor}F · 후보 ${availablePacks.length}개 · ${adaptive ? "동일 확률 변동 구간" : "층별 확정 구간"}</span><h3>${escapeHtml(adaptive && !floor.useObservation ? "팩 우선순위와 회피 기준" : selectedPack?.name ?? "테마팩을 선택하세요")}</h3></div>${selectedPack && (!adaptive || floor.useObservation) ? `<button class="btn btn-quiet theme-clear" data-action="clear-theme" data-floor-index="${ui.floor}">${icon("close")}선택 해제</button>` : ""}</div>
          ${adaptive ? `<label class="adaptive-observation-toggle"><input type="checkbox" data-floor-field="useObservation" ${floor.useObservation ? "checked" : ""} /><span><strong>관측을 사용해 특정 팩을 노림</strong><small>${floor.useObservation ? "목표 팩 하나를 지정합니다." : "등장 팩의 1~3순위와 회피 팩을 기록합니다."}</small></span></label>` : ""}
          <div class="floor-editor-grid">
            <div class="floor-theme-column">
              ${adaptive && !floor.useObservation ? `
                <div class="adaptive-rule-box"><div class="adaptive-rule-head"><div><strong>우선순위 팩</strong><span>등장했을 때 선택할 순서</span></div><button class="btn" data-action="choose-theme" data-theme-scope="priority" data-floor-index="${ui.floor}" ${priorityPacks.length >= 3 ? "disabled" : ""}>${icon("plus")}추가</button></div>${renderPlannedPackList(priorityPacks, "priority", ui.floor)}</div>
                <div class="adaptive-rule-box avoid"><div class="adaptive-rule-head"><div><strong>회피 팩</strong><span>특별한 이유가 없으면 선택하지 않음</span></div><button class="btn" data-action="choose-theme" data-theme-scope="avoid" data-floor-index="${ui.floor}" ${avoidPacks.length >= 3 ? "disabled" : ""}>${icon("plus")}추가</button></div>${renderPlannedPackList(avoidPacks, "avoid", ui.floor)}</div>
              ` : `<button class="theme-picker-button" data-action="choose-theme" data-theme-scope="exact" data-floor-index="${ui.floor}">${selectedPack ? renderThemePackCard(selectedPack, "picker") : `<span class="theme-picker-empty">${icon("plus")}<strong>테마팩 선택</strong><small>이미지, 등장 조건, 전용 기프트를 함께 확인합니다.</small></span>`}</button>`}
              <label class="field"><span>층 메모</span><textarea data-floor-field="notes" placeholder="상점, 강화, 합성, 보스 대응">${escapeHtml(floor.notes)}</textarea></label>
            </div>
            <div class="floor-target-column">
              <div class="floor-target-heading"><div><span>목표 기프트</span><strong>${floor.targetGiftIds.length}</strong></div><button class="btn" data-action="choose-gift" data-scope="floor" data-floor-index="${ui.floor}" ${plannedPacks.length && remainingPackGiftCount ? "" : "disabled"}>${icon("plus")}추가</button></div>
              <div class="gift-targets">${renderGiftChips(floor.targetGiftIds, "floor", ui.floor)}${incompatibleTargetGiftIds.length ? `<div class="pack-gift-warning"><strong>현재 팩에서 확인되지 않음 ${incompatibleTargetGiftIds.length}개</strong><span>${escapeHtml(incompatibleTargetGiftIds.map((id) => giftById(id)?.name ?? id).join(" · "))}</span></div>` : ""}</div>
              ${plannedPacks.length ? `<div class="pack-quick-facts"><span>계획 팩 <strong>${plannedPacks.length}</strong></span><span>회피 팩 <strong>${avoidPacks.length}</strong></span><span>통합 등장 후보 <strong>${selectedPackGiftIds.length}</strong></span></div>${plannedPacks.length === 1 && plannedPacks[0].id === selectedPack?.id && exclusiveGiftIds.length ? `<button class="btn pack-add-button" data-action="add-pack-gifts" data-pack-id="${selectedPack.id}" data-floor-index="${ui.floor}">${icon("plus")}전용 기프트 모두 목표로</button>` : ""}<details class="pack-gift-pool"><summary>후보 팩 통합 기프트 ${selectedPackGiftIds.length}개 보기</summary><div class="pack-gift-pool-content">${selectedPackGiftIds.length ? renderGiftChips(selectedPackGiftIds, "pack") : '<span class="muted small">등장 기프트 데이터가 없습니다.</span>'}</div></details>` : `<div class="floor-target-empty">${adaptive ? "우선순위 팩을 하나 이상 추가하거나 관측 목표 팩을 지정하세요." : "테마팩을 선택하면 해당 팩에서 나오는 기프트만 목표로 고를 수 있습니다."}</div>`}
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="panel plan-section" id="plan-actions">
      <div class="panel-head"><div class="section-heading"><span>05</span><div><h2>실행 체크리스트</h2><small>실행 모드에서 순서대로 확인합니다.</small></div></div><button class="btn btn-teal" data-action="open-runner">${icon("play")}실행 시작</button></div>
      <div class="panel-body action-planning-grid">
        <div>
          <div class="step-list">${plan.steps.length ? plan.steps.map((step, index) => renderPlanStep(plan, step, index)).join("") : '<div class="action-empty">아직 실행 순서가 없습니다.</div>'}</div>
          <div class="add-step-row"><input id="new-step-text" placeholder="예: 2층 상점에서 핵심 기프트 강화" /><button class="btn btn-primary" data-action="add-step">${icon("plus")}추가</button></div>
        </div>
        <label class="planning-note planning-note-close"><span>${icon("flag")}마무리 판단</span><textarea data-plan-field="closingNotes" placeholder="최종 보스 전 강화 우선순위, 기프트 교체, 자원 보존 기준">${escapeHtml(plan.closingNotes)}</textarea></label>
      </div>
    </section>
  `;
}

function renderGiftChips(ids, scope, floorIndex = "") {
  const gifts = ids.map(giftById).filter(Boolean);
  if (!gifts.length) return '<span class="muted small">등록한 기프트가 없습니다.</span>';
  return `<div class="selected-media-grid">${gifts.map((gift) => `
    <span class="selected-media-card">
      <button class="selected-media-view" data-action="view-gift" data-id="${gift.id}" title="${escapeHtml(gift.name)} 상세">
        ${imageMarkup(gift.imageId, gift.name, gift.name.slice(0, 1), "selected-media-image", gift.imagePath)}
        <span>${escapeHtml(gift.name)}</span>
      </button>
      ${scope === "pack" ? "" : `<button class="selected-media-remove" data-action="remove-gift" data-id="${gift.id}" data-scope="${scope}" data-floor-index="${floorIndex}" title="목록에서 제거">${icon("close")}</button>`}
    </span>`).join("")}</div>`;
}

function renderStartGiftPlanner(plan) {
  const gifts = catalogItems("gift");
  const keywordOptions = uniqueStrings([
    ...START_GIFT_KEYWORDS,
    ...observationGiftCandidates(gifts).map(startGiftKeywordForGift).filter(Boolean),
  ]).map((keyword) => ({
    keyword,
    count: startKeywordGiftCandidates(gifts, keyword).length,
  })).filter((item) => item.count > 0);
  const startIds = plan.startGiftIds ?? [];
  const observationIds = plan.observationGiftIds ?? [];
  const total = planStartGiftIds(plan).length;
  const selectedKeyword = plan.startGiftKeyword || startGiftKeywordForGift(giftById(startIds[0])) || "";
  const startCandidateCount = selectedKeyword ? startKeywordGiftCandidates(gifts, selectedKeyword).filter((gift) => !startIds.includes(gift.id)).length : 0;
  const observationCandidateCount = observationGiftCandidates(gifts).filter((gift) => !planStartGiftIds(plan).includes(gift.id)).length;
  const mismatchedIds = selectedKeyword
    ? startIds.filter((id) => {
      const gift = giftById(id);
      return gift && ![gift.archetype, ...(gift.keywords ?? [])].filter(Boolean).includes(selectedKeyword);
    })
    : [];
  return `
    <div class="start-gift-planner">
      <section class="start-gift-block">
        <div class="start-gift-block-head"><div><strong>키워드 선택</strong><span>선택한 키워드 풀에서 시작 기프트를 최대 ${START_GIFT_LIMITS.keyword}개 고릅니다.</span></div><em>${startIds.length}/${START_GIFT_LIMITS.keyword}</em></div>
        <div class="start-keyword-grid">${keywordOptions.map(({ keyword, count }) => `<button class="${selectedKeyword === keyword ? "active" : ""}" data-action="set-start-keyword" data-keyword="${escapeHtml(keyword)}"><strong>${escapeHtml(keyword)}</strong><small>${count}개</small></button>`).join("")}</div>
        <div class="start-gift-row">
          <div class="start-gift-row-head"><span>${escapeHtml(selectedKeyword || "키워드 미선택")} 시작 기프트</span><button class="btn" data-action="choose-gift" data-scope="start" ${selectedKeyword && startIds.length < START_GIFT_LIMITS.keyword && total < START_GIFT_LIMITS.total && startCandidateCount ? "" : "disabled"}>${icon("plus")}추가</button></div>
          ${renderGiftChips(startIds, "start")}
          ${mismatchedIds.length ? `<div class="pack-gift-warning"><strong>현재 키워드와 다른 기프트 ${mismatchedIds.length}개</strong><span>${escapeHtml(mismatchedIds.map((id) => giftById(id)?.name ?? id).join(" · "))}</span></div>` : ""}
        </div>
      </section>
      <section class="start-gift-block observation">
        <div class="start-gift-block-head"><div><strong>관측</strong><span>관측으로 가져갈 수 있는 일반 기프트만 후보에 표시합니다.</span></div><em>${observationIds.length}/${START_GIFT_LIMITS.observation}</em></div>
        <div class="start-gift-row">
          <div class="start-gift-row-head"><span>관측 선택 기프트</span><button class="btn" data-action="choose-gift" data-scope="observation" ${observationIds.length < START_GIFT_LIMITS.observation && total < START_GIFT_LIMITS.total && observationCandidateCount ? "" : "disabled"}>${icon("plus")}추가</button></div>
          ${renderGiftChips(observationIds, "observation")}
        </div>
      </section>
      <p class="field-help">EXTREME 기준 시작 준비는 키워드 선택 최대 3개와 관측 최대 3개, 총 ${START_GIFT_LIMITS.total}개까지 기록합니다.</p>
    </div>
  `;
}

function themeConditions(pack) {
  const parts = [];
  if (pack.normalFloors?.length) parts.push(`노말 ${pack.normalFloors.join(", ")}층`);
  if (pack.hardFloors?.length) parts.push(`하드 ${pack.hardFloors.join(", ")}층`);
  if (pack.extremeFloors?.length) parts.push(`EXTREME ${pack.extremeFloors.join(", ")}층`);
  if (pack.hidden) parts.push("히든");
  return parts.join(" · ") || "등장 조건 미등록";
}

function renderThemePackCard(pack, variant = "choice") {
  return `<span class="theme-card theme-card-${variant}">
    ${imageMarkup(pack.imageId, pack.name, pack.name.slice(0, 1), "theme-card-image", pack.imagePath)}
    <span class="theme-card-copy"><strong>${escapeHtml(pack.name)}</strong><span>${escapeHtml(themeConditions(pack))}</span>${pack.info ? `<small>${escapeHtml(pack.info)}</small>` : ""}</span>
  </span>`;
}

function recommendedGifts(deck, plan, candidateIds = null) {
  const analysis = deckAnalysis(deck);
  const keywordCounts = new Map([...analysis.archetypeTags, ...analysis.specialTags]);
  const floors = activePlanFloors(plan);
  const selected = new Set([
    ...planStartGiftIds(plan),
    ...floors.flatMap((floor) => floor.targetGiftIds ?? []),
  ]);
  return catalogItems("gift")
    .filter((gift) => gift.tier !== "-" && !selected.has(gift.id) && (!candidateIds || candidateIds.has(gift.id)))
    .map((gift) => {
      const matches = uniqueStrings([...(gift.keywords ?? []), ...(gift.effectTags ?? [])].filter((keyword) => keywordCounts.has(keyword)));
      const score = matches.reduce((sum, keyword) => sum + (keywordCounts.get(keyword) ?? 0), 0);
      return { gift, matches, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || String(b.gift.tier).localeCompare(String(a.gift.tier)) || a.gift.name.localeCompare(b.gift.name, "ko"))
    .slice(0, 16);
}

function uniqueStrings(values) {
  return [...new Set(values.filter(Boolean))];
}

function renderPlanStep(plan, step, index) {
  const complete = plan.completedStepIds.includes(step.id);
  return `
    <div class="step-row${complete ? " step-complete" : ""}">
      <div class="step-index">${index + 1}</div>
      <div class="step-text">${escapeHtml(step.text)}</div>
      <div class="inline-actions">
        <button class="icon-button" data-action="move-step" data-id="${step.id}" data-direction="up" title="위로" ${index === 0 ? "disabled" : ""}>${icon("up")}</button>
        <button class="icon-button" data-action="move-step" data-id="${step.id}" data-direction="down" title="아래로" ${index === plan.steps.length - 1 ? "disabled" : ""}>${icon("down")}</button>
        <button class="icon-button danger" data-action="delete-step" data-id="${step.id}" title="삭제">${icon("trash")}</button>
      </div>
    </div>
  `;
}

function catalogCategoryKey(type) {
  return type === "identity" ? "grade" : type === "ego" ? "rank" : type === "gift" ? "tier" : "availability";
}

function catalogCategoryOptions(type, items) {
  if (type === "theme") return [];
  const key = catalogCategoryKey(type);
  const preferred = type === "identity" ? IDENTITY_GRADES : type === "ego" ? EGO_RANKS : GIFT_TIERS;
  const values = uniqueStrings(items.map((item) => String(item[key] ?? "")).filter(Boolean));
  return [...preferred.filter((value) => values.includes(value)), ...values.filter((value) => !preferred.includes(value)).sort((a, b) => a.localeCompare(b, "ko"))];
}

function latestCatalogEntry(type) {
  return catalogItems(type)
    .filter((item) => item.releaseDate)
    .sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate)))[0] ?? null;
}

function renderCatalogSpotlight(type, item, label) {
  if (!item) return "";
  return `<button class="catalog-spotlight catalog-spotlight-${type}" data-action="view-${type}" data-id="${item.id}">
    ${imageMarkup(item.imageId, item.name, item.name.slice(0, 1), "catalog-spotlight-image", item.imagePath, item.imagePosition)}
    <span><small>${escapeHtml(label)} · ${escapeHtml(item.releaseDate ?? "")}</small><strong>${escapeHtml(item.fullName ?? item.name)}</strong><em>${escapeHtml([item.grade ?? item.rank, ...(item.keywords ?? []).slice(0, 2)].filter(Boolean).join(" · "))}</em></span>
  </button>`;
}

function filteredCatalogItems(type = ui.catalogType) {
  const categoryKey = catalogCategoryKey(type);
  return catalogItems(type).filter((item) => {
    const query = ui.catalogSearch.trim().toLowerCase();
    const sinner = sinnerById(item.sinnerId)?.name ?? "";
    const queryMatch = [item.name, item.fullName, item.gameId, item.grade, item.rank, item.tier, sinner, item.affinity, item.archetype, item.info, item.length, ...(item.bosses ?? []), ...(item.normalFloors ?? []), ...(item.hardFloors ?? []), ...(item.extremeFloors ?? []), ...(item.keywords ?? []), ...(item.effectTags ?? []), ...(item.affiliation ?? [])]
      .filter(Boolean).join(" ").toLowerCase().includes(query);
    const sinnerMatch = !ui.catalogSinner || item.sinnerId === ui.catalogSinner;
    const categoryMatch = !ui.catalogCategory || String(item[categoryKey] ?? "") === ui.catalogCategory;
    const ownedMatch = !ui.catalogOwnedOnly || isOwned(type, item.id);
    return queryMatch && sinnerMatch && categoryMatch && ownedMatch;
  });
}

function renderCatalogManager() {
  const typeLabels = { identity: "인격", ego: "E.G.O", gift: "기프트", theme: "테마팩" };
  const allItems = catalogItems(ui.catalogType);
  const categoryKey = catalogCategoryKey(ui.catalogType);
  const categoryOptions = catalogCategoryOptions(ui.catalogType, allItems);
  const items = filteredCatalogItems();
  const visibleItems = items.slice(0, ui.catalogLimit);
  const generatedAt = BUILT_IN_CATALOG.meta?.generatedAt
    ? new Date(BUILT_IN_CATALOG.meta.generatedAt).toLocaleString("ko-KR")
    : "도감 파일 없음";

  return `
    <div class="page-header workspace-page-header">
      <div><div class="page-eyebrow">LOCAL DATABASE</div><h1>도감 · 보유</h1><p>이미지와 전투 정보를 훑고, 실제 보유 목록을 편성과 연결합니다.</p></div>
      <div class="page-actions">${CAN_UPDATE_CATALOG
        ? `<button class="btn btn-teal" data-action="update-catalog" ${ui.updatingCatalog ? "disabled" : ""}>${icon("refresh")}${ui.updatingCatalog ? "갱신 중" : "최신 데이터 받기"}</button>`
        : '<span class="muted small">공개판은 사이트 업데이트 시 최신 도감이 반영됩니다.</span>'}</div>
    </div>
    <section class="catalog-latest-strip" aria-label="도감 최신 공개 항목">
      ${renderCatalogSpotlight("identity", latestCatalogEntry("identity"), "최신 공개 인격")}
      ${renderCatalogSpotlight("ego", latestCatalogEntry("ego"), "최신 공개 E.G.O")}
    </section>
    <div class="catalog-status"><span>마지막 갱신 ${escapeHtml(generatedAt)}</span><span>인격 ${BUILT_IN_CATALOG.identities.length}</span><span>E.G.O ${BUILT_IN_CATALOG.egos.length}</span><span>현행 기프트 ${BUILT_IN_CATALOG.gifts.length}</span><span>테마팩 ${BUILT_IN_CATALOG.themePacks.length}</span></div>
    <div class="segmented catalog-type-tabs">
      ${Object.entries(typeLabels).map(([type, label]) => `<button class="${ui.catalogType === type ? "active" : ""}" data-action="catalog-type" data-type="${type}"><span>${label}</span><b>${catalogItems(type).length}</b></button>`).join("")}
    </div>
    <section class="catalog-toolbar" aria-label="도감 필터">
      <label class="catalog-search-field">${icon("filter")}<input data-live="catalog-search" value="${escapeHtml(ui.catalogSearch)}" placeholder="이름, 소속, 효과, 키워드 검색" aria-label="도감 검색" /></label>
      ${ui.catalogType === "identity" || ui.catalogType === "ego" ? `<select data-catalog-filter="sinner" aria-label="수감자 필터"><option value="">모든 수감자</option>${SINNERS.map((sinner) => `<option value="${sinner.id}" ${ui.catalogSinner === sinner.id ? "selected" : ""}>${sinner.name}</option>`).join("")}</select>` : ""}
      ${categoryOptions.length ? `<select data-catalog-filter="category" aria-label="등급 필터"><option value="">모든 등급</option>${categoryOptions.map((value) => `<option value="${escapeHtml(value)}" ${ui.catalogCategory === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select>` : ""}
      ${ui.catalogType === "identity" || ui.catalogType === "ego" ? `<button class="filter-toggle${ui.catalogOwnedOnly ? " active" : ""}" data-action="catalog-owned-only">${icon("star")}보유만</button>` : ""}
      <button class="icon-button catalog-reset" data-action="catalog-reset-filters" title="필터 초기화">${icon("refresh")}</button>
    </section>
    ${ui.catalogType === "identity" || ui.catalogType === "ego" ? `<div class="catalog-ownership-bar"><span>현재 검색 결과 ${items.length}개</span><button class="btn" data-action="catalog-mark-results" data-status="owned">결과 전체 보유</button><button class="btn btn-quiet" data-action="catalog-mark-results" data-status="unowned">결과 전체 미보유</button></div>` : ""}
    <section class="panel catalog-results-panel">
      <div class="panel-head"><div><h2>${typeLabels[ui.catalogType]} ${items.length}</h2><span class="muted small">전체 ${allItems.length}개 중 표시</span></div><span class="catalog-view-note">이미지를 눌러 상세 정보 보기</span></div>
      <div class="panel-body">
        <div class="catalog-card-grid">${visibleItems.length ? visibleItems.map((item) => renderCatalogRow(ui.catalogType, item)).join("") : '<div class="catalog-empty"><strong>조건에 맞는 데이터가 없습니다.</strong><span>검색어나 필터를 바꿔 보세요.</span></div>'}</div>
        ${visibleItems.length < items.length ? `<button class="btn load-more" data-action="catalog-more">더 보기 (${items.length - visibleItems.length}개 남음)</button>` : ""}
      </div>
    </section>
    <details class="panel catalog-add-panel">
      <summary><span>${icon("plus")}개인 데이터 도구 · ${typeLabels[ui.catalogType]} 추가</span><small>기본 도감에 없는 항목을 직접 분석할 때만 사용합니다.</small></summary>
      <div class="panel-body">${renderCatalogForm(ui.catalogType)}</div>
    </details>
  `;
}

function catalogItems(type) {
  if (type === "identity") return [...BUILT_IN_CATALOG.identities, ...state.catalog.identities];
  if (type === "ego") return [...BUILT_IN_CATALOG.egos, ...state.catalog.egos];
  if (type === "gift") return [...BUILT_IN_CATALOG.gifts, ...state.catalog.gifts];
  return [...BUILT_IN_CATALOG.themePacks, ...state.catalog.themePacks];
}

function isOwned(type, id) {
  if (type === "identity") return state.owned.identityIds.includes(id);
  if (type === "ego") return state.owned.egoIds.includes(id);
  return false;
}

function isOwnershipKnown(type, id) {
  const key = type === "identity" ? "identityKnownIds" : type === "ego" ? "egoKnownIds" : "";
  return key ? state.owned[key].includes(id) : false;
}

function renderCatalogForm(type) {
  if (type === "identity") {
    return `
      <form data-catalog-form="identity" class="form-grid">
        <label class="field field-8"><span>수감자</span><select name="sinnerId" required>${SINNERS.map((sinner) => `<option value="${sinner.id}">${sinner.name}</option>`).join("")}</select></label>
        <label class="field field-4"><span>등급</span><select name="grade">${IDENTITY_GRADES.map((grade) => `<option>${grade}</option>`).join("")}</select></label>
        <label class="field field-8"><span>인격 이름</span><input name="name" required placeholder="예: 남부 세븐 협회 6과" /></label>
        <label class="field field-4"><span>게임 ID</span><input name="gameId" type="number" min="1" placeholder="덱 코드용, 선택" /></label>
        <label class="field field-6"><span>전투 키워드</span><input name="keywords" placeholder="쉼표로 구분: 파열, 관통, 세븐 협회" /></label>
        <label class="field field-6"><span>기능 효과</span><input name="effectTags" placeholder="쉼표로 구분: 체력 회복, 공격 위력" /></label>
        <div class="field field-12"><span>죄악 자원 수치</span><div class="resource-inputs">${AFFINITIES.map((affinity) => `<label>${affinity.name}<input type="number" min="0" max="99" value="0" name="resource-${affinity.id}" /></label>`).join("")}</div></div>
        <label class="field field-12"><span>이미지</span><input type="file" name="image" accept="image/*" /><small class="muted">세로 3:4 비율, WebP 형식으로 자동 정리됩니다.</small></label>
        <div class="field field-12"><button class="btn btn-primary" type="submit">인격 추가</button></div>
      </form>
    `;
  }
  if (type === "ego") {
    return `
      <form data-catalog-form="ego" class="form-grid">
        <label class="field field-8"><span>수감자</span><select name="sinnerId" required>${SINNERS.map((sinner) => `<option value="${sinner.id}">${sinner.name}</option>`).join("")}</select></label>
        <label class="field field-4"><span>등급</span><select name="rank">${EGO_RANKS.map((rank) => `<option>${rank}</option>`).join("")}</select></label>
        <label class="field field-8"><span>E.G.O 이름</span><input name="name" required /></label>
        <label class="field field-4"><span>게임 ID</span><input name="gameId" type="number" min="1" placeholder="덱 코드용, 선택" /></label>
        <label class="field field-6"><span>전투 키워드</span><input name="keywords" placeholder="쉼표로 구분" /></label>
        <label class="field field-6"><span>기능 효과</span><input name="effectTags" placeholder="쉼표로 구분" /></label>
        <label class="field field-12"><span>이미지</span><input type="file" name="image" accept="image/*" /><small class="muted">정사각형 WebP 형식으로 자동 정리됩니다.</small></label>
        <div class="field field-12"><button class="btn btn-primary" type="submit">E.G.O 추가</button></div>
      </form>
    `;
  }
  if (type === "theme") {
    return `
      <form data-catalog-form="theme" class="form-grid">
        <label class="field field-8"><span>테마팩 이름</span><input name="name" required /></label>
        <label class="field field-4"><span>종류</span><select name="themeType"><option value="standard">일반</option><option value="hidden">히든</option><option value="extreme">EXTREME 전용</option></select></label>
        <label class="field field-12"><span>설명</span><textarea name="info" placeholder="테마팩의 특징, 이벤트, 주의점"></textarea></label>
        <label class="field field-4"><span>노말 등장 층</span><input name="normalFloors" placeholder="예: 1, 2, 3, 4, 5" /></label>
        <label class="field field-4"><span>하드 등장 층</span><input name="hardFloors" placeholder="예: 3, 4, 5, 6" /></label>
        <label class="field field-4"><span>EXTREME 등장 층</span><input name="extremeFloors" placeholder="예: 11, 12, 13" /></label>
        <label class="field field-6"><span>노드 수</span><input name="length" placeholder="예: 12" /></label>
        <label class="field field-6"><span>등장 보스</span><input name="bosses" placeholder="쉼표로 구분" /></label>
        <label class="field field-12"><span>대표 이미지</span><input type="file" name="image" accept="image/*" /><small class="muted">가로 16:9 WebP 형식으로 자동 정리됩니다.</small></label>
        <div class="field field-12"><button class="btn btn-primary" type="submit">테마팩 추가</button></div>
      </form>
    `;
  }
  return `
    <form data-catalog-form="gift" class="form-grid">
      <label class="field field-6"><span>기프트 이름</span><input name="name" required /></label>
      <label class="field field-3"><span>등급</span><select name="tier">${GIFT_TIERS.map((tier) => `<option>${tier}</option>`).join("")}</select></label>
      <label class="field field-3"><span>게임 ID</span><input name="gameId" type="number" min="1" placeholder="선택" /></label>
      <label class="field field-6"><span>전투 키워드</span><input name="keywords" placeholder="쉼표로 구분: 충전, 범용" /></label>
      <label class="field field-6"><span>기능 효과</span><input name="effectTags" placeholder="쉼표로 구분: 체력 회복, 코스트" /></label>
      <label class="field field-12"><span>획득 메모</span><input name="acquisition" placeholder="테마 팩, 합성식, 상점 등" /></label>
      <label class="field field-12"><span>기프트 효과</span><textarea name="effect" placeholder="게임에 적힌 효과를 입력"></textarea></label>
      <label class="field field-12"><span>이미지</span><input type="file" name="image" accept="image/*" /><small class="muted">정사각형 WebP 형식으로 자동 정리됩니다.</small></label>
      <div class="field field-12"><button class="btn btn-primary" type="submit">기프트 추가</button></div>
    </form>
  `;
}

function renderCatalogRow(type, item) {
  const sinner = sinnerById(item.sinnerId)?.name;
  const rank = item.grade ?? item.rank ?? item.tier ?? "";
  const meta = type === "theme"
    ? [themeConditions(item), item.bosses?.length ? `보스 ${item.bosses.join(", ")}` : ""].filter(Boolean).join(" · ")
    : [sinner, rank, ...(item.keywords ?? []), ...(item.effectTags ?? [])].filter(Boolean).join(" · ");
  const detailLabel = type === "theme" ? themeConditions(item) : [sinner, rank].filter(Boolean).join(" · ");
  const ownership = isOwned(type, item.id) ? "owned" : isOwnershipKnown(type, item.id) ? "unowned" : "unknown";
  return `
    <article class="catalog-card catalog-card-${type}${ownership === "owned" ? " owned" : ""}">
      <button class="catalog-card-view" data-action="view-${type}" data-id="${item.id}" title="${escapeHtml(item.name)} 상세 정보">
        ${imageMarkup(item.imageId, item.name, item.name.slice(0, 1), "catalog-card-image", item.imagePath, item.imagePosition)}
        <span class="catalog-card-overlay"><small>${escapeHtml(detailLabel || "상세 정보")}</small><strong>${escapeHtml(item.name)}</strong></span>
      </button>
      <div class="catalog-card-body"><p>${escapeHtml(meta || "추가 정보 없음")}</p><div class="catalog-card-actions">
        ${type === "identity" || type === "ego" ? `<button class="owned-toggle ${ownership === "owned" ? "active owned" : ownership}" data-action="toggle-owned" data-type="${type}" data-id="${item.id}" title="보유 상태 변경">${icon("star")}<span>${ownership === "owned" ? "보유 중" : ownership === "unowned" ? "미보유" : "미설정"}</span></button>` : `<span class="catalog-card-id">${item.gameId ? `ID ${escapeHtml(item.gameId)}` : "LOCAL"}</span>`}
        <button class="icon-button danger" data-action="delete-catalog" data-type="${type}" data-id="${item.id}" title="데이터 삭제" ${item.builtIn ? "disabled" : ""}>${icon("trash")}</button>
      </div></div>
    </article>
  `;
}

function modalCategory(item) {
  return String(item.grade ?? item.rank ?? item.tier ?? "");
}

function modalAffinityMatch(item, affinity) {
  if (!affinity) return true;
  if (item.affinity === affinity) return true;
  if ((item.costs ?? []).some((cost) => cost.affinity === affinity)) return true;
  return (item.skills ?? []).some((skill) => skill.affinity === affinity);
}

function modalFilterOptions(items) {
  const categories = uniqueStrings(items.map(modalCategory).filter(Boolean));
  const preferred = modal?.type === "identity" ? IDENTITY_GRADES : modal?.type === "ego" ? EGO_RANKS : GIFT_TIERS;
  const orderedCategories = [...preferred.filter((value) => categories.includes(value)), ...categories.filter((value) => !preferred.includes(value)).sort((a, b) => a.localeCompare(b, "ko"))];
  const seasons = uniqueStrings(items.map((item) => item.season).filter(Boolean)).sort((a, b) => String(b).localeCompare(String(a), "ko"));
  const keywordCounts = new Map();
  for (const item of items) {
    for (const keyword of uniqueStrings([...(item.keywords ?? []), ...(item.effectTags ?? [])])) {
      keywordCounts.set(keyword, (keywordCounts.get(keyword) ?? 0) + 1);
    }
  }
  const keywords = [...keywordCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko")).slice(0, 12).map(([keyword]) => keyword);
  return { categories: orderedCategories, seasons, keywords };
}

function currentModalItems() {
  if (modal?.type === "identity") {
    const current = identityById(selectedDeck()?.slots[modal.sinnerId]?.identityId);
    return current ? [current] : [];
  }
  if (modal?.type === "ego") {
    return (selectedDeck()?.slots[modal.sinnerId]?.egoIds ?? []).map(egoById).filter(Boolean);
  }
  return [];
}

function renderCurrentSelection() {
  const items = currentModalItems();
  if (modal?.type !== "identity" && modal?.type !== "ego") return "";
  return `<aside class="current-selection-panel"><span class="current-selection-label">현재 ${modal.type === "identity" ? "인격" : "장착 E.G.O"}</span>${items.length ? items.map((item) => `
    <button data-action="view-${modal.type}" data-id="${item.id}">${imageMarkup(item.imageId, item.name, item.name.slice(0, 1), "current-selection-image", item.imagePath, item.imagePosition)}<span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml([modalCategory(item), ...(item.keywords ?? []).slice(0, 2)].filter(Boolean).join(" · "))}</small></span></button>`).join("") : '<p>아직 선택한 항목이 없습니다.</p>'}</aside>`;
}

function renderReleaseModal() {
  const generatedAt = BUILT_IN_CATALOG.meta?.generatedAt
    ? new Date(BUILT_IN_CATALOG.meta.generatedAt).toLocaleString("ko-KR")
    : "기록 없음";
  const counts = [
    ["인격", BUILT_IN_CATALOG.identities.length],
    ["E.G.O", BUILT_IN_CATALOG.egos.length],
    ["기프트", BUILT_IN_CATALOG.gifts.length],
    ["테마팩", BUILT_IN_CATALOG.themePacks.length],
  ];

  return `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal release-modal" role="dialog" aria-modal="true" aria-label="업데이트 노트" data-modal-panel>
        <div class="modal-head release-modal-head">
          <div><div class="release-overline">LIMBUS LOCAL / RELEASE</div><h2>v${APP_RELEASE.version} · ${escapeHtml(APP_RELEASE.codename)}</h2><div class="muted small">${escapeHtml(APP_RELEASE.releasedAt)}</div></div>
          <button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button>
        </div>
        <div class="release-body">
          <header class="release-intro"><span>MAJOR UPDATE</span><h3>${escapeHtml(APP_RELEASE.title)}</h3><p>${escapeHtml(APP_RELEASE.summary)}</p></header>
          <div class="release-grid">${APP_RELEASE.sections.map((section, index) => `
            <section class="release-section"><div class="release-section-index">0${index + 1}</div><h4>${escapeHtml(section.title)}</h4><ul>${section.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section>
          `).join("")}</div>
          <section class="release-data-snapshot">
            <div><span>DATA SNAPSHOT</span><strong>${escapeHtml(generatedAt)}</strong></div>
            <dl>${counts.map(([label, count]) => `<div><dt>${label}</dt><dd>${count}</dd></div>`).join("")}</dl>
          </section>
        </div>
      </section>
    </div>
  `;
}

function renderModal() {
  if (!modal) {
    modalRoot.innerHTML = "";
    return;
  }
  if (modal.type === "runner") {
    modalRoot.innerHTML = renderRunnerModal();
    return;
  }
  if (modal.type === "release") {
    modalRoot.innerHTML = renderReleaseModal();
    return;
  }
  if (modal.type === "identity-detail") {
    modalRoot.innerHTML = renderIdentityDetailModal(identityById(modal.identityId));
    hydrateImages();
    return;
  }
  if (modal.type === "ego-detail") {
    modalRoot.innerHTML = renderEgoDetailModal(egoById(modal.egoId));
    hydrateImages();
    return;
  }
  if (modal.type === "gift-detail") {
    modalRoot.innerHTML = renderGiftDetailModal(giftById(modal.giftId));
    hydrateImages();
    return;
  }
  if (modal.type === "theme-detail") {
    modalRoot.innerHTML = renderThemeDetailModal(themePackById(modal.themeId));
    hydrateImages();
    return;
  }

  const config = modalConfig();
  const query = (modal.query ?? "").trim().toLowerCase();
  const keyword = (modal.keyword ?? "").trim().toLowerCase();
  const filterOptions = modalFilterOptions(config.items);
  const filteredItems = config.items.filter((item) => {
    const allTags = [...(item.keywords ?? []), ...(item.effectTags ?? [])];
    const text = [item.name, item.grade, item.rank, item.tier, item.info, themeConditions(item), ...(item.bosses ?? []), ...allTags].filter(Boolean).join(" ").toLowerCase();
    const ownedMatch = !modal.ownedOnly || isOwned(modal.type, item.id);
    const categoryMatch = !modal.category || modalCategory(item) === modal.category;
    const seasonMatch = !modal.season || item.season === modal.season;
    const affinityMatch = modalAffinityMatch(item, modal.affinity);
    return text.includes(query) && ownedMatch && categoryMatch && seasonMatch && affinityMatch && (!keyword || allTags.some((value) => value.toLowerCase().includes(keyword)));
  });
  const items = filteredItems.slice(0, modal.limit ?? 120);

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal selection-modal selection-modal-${modal.type}" role="dialog" aria-modal="true" aria-label="${escapeHtml(config.title)}" data-modal-panel>
        <div class="modal-head"><div><h2>${escapeHtml(config.title)}</h2><div class="muted small">${filteredItems.length}개 후보 · 이미지를 눌러 바로 선택</div></div><button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button></div>
        <div class="selection-filter-area">
          <div class="modal-filters">
            <label class="modal-search">${icon("filter")}<input data-live="modal-query" value="${escapeHtml(modal.query ?? "")}" placeholder="이름, 효과, 키워드 검색" aria-label="선택 항목 검색" autofocus /></label>
            ${filterOptions.categories.length ? `<select data-modal-filter="category" aria-label="등급 필터"><option value="">모든 등급</option>${filterOptions.categories.map((value) => `<option value="${escapeHtml(value)}" ${modal.category === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select>` : ""}
            ${filterOptions.seasons.length ? `<select data-modal-filter="season" aria-label="시즌 필터"><option value="">모든 시즌</option>${filterOptions.seasons.map((value) => `<option value="${escapeHtml(value)}" ${modal.season === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select>` : ""}
            ${modal.type === "identity" || modal.type === "ego" || modal.type === "gift" ? `<select data-modal-filter="affinity" aria-label="죄악 속성 필터"><option value="">모든 죄악</option>${AFFINITIES.map((affinity) => `<option value="${affinity.id}" ${modal.affinity === affinity.id ? "selected" : ""}>${affinity.name}</option>`).join("")}</select>` : ""}
            ${modal.type === "identity" || modal.type === "ego" ? `<button class="filter-toggle${modal.ownedOnly ? " active" : ""}" data-action="modal-owned">${icon("star")}보유만</button>` : ""}
            <button class="icon-button" data-action="modal-reset-filters" title="선택 필터 초기화">${icon("refresh")}</button>
          </div>
          ${filterOptions.keywords.length && modal.type !== "theme" ? `<div class="quick-filter-row">${filterOptions.keywords.map((value) => `<button class="${modal.keyword === value ? "active" : ""}" data-action="modal-keyword-chip" data-keyword="${escapeHtml(value)}">${escapeHtml(value)}</button>`).join("")}</div>` : ""}
        </div>
        <div class="selection-content${currentModalItems().length || modal.type === "identity" || modal.type === "ego" ? " has-current" : ""}">
          ${renderCurrentSelection()}
          <div class="choice-grid">
            ${items.length ? items.map((item) => renderChoiceCard(item, config.action)).join("") : `<div class="selection-empty">${escapeHtml(config.emptyMessage ?? "조건에 맞는 항목이 없습니다.")}</div>`}
          </div>
        </div>
        ${items.length < filteredItems.length ? `<button class="btn load-more modal-more" data-action="modal-more">더 보기 (${filteredItems.length - items.length}개 남음)</button>` : ""}
      </section>
    </div>
  `;
  hydrateImages();
}

function modalConfig() {
  if (modal.type === "identity") {
    const sinner = sinnerById(modal.sinnerId);
    return {
      title: `${sinner.name} 인격 선택`,
      action: "select-identity",
      items: catalogItems("identity").filter((item) => item.sinnerId === modal.sinnerId),
    };
  }
  if (modal.type === "ego") {
    const sinner = sinnerById(modal.sinnerId);
    const selected = selectedDeck().slots[modal.sinnerId].egoIds;
    return {
      title: `${sinner.name} E.G.O 선택`,
      action: "select-ego",
      items: catalogItems("ego").filter((item) => item.sinnerId === modal.sinnerId && !selected.includes(item.id)),
    };
  }
  if (modal.type === "theme") {
    const plan = selectedPlan();
    const floorState = activePlanFloors(plan)[Number(modal.floorIndex)];
    const floor = floorState?.floor ?? 1;
    const selectedIds = modal.scope === "priority"
      ? [...(floorState?.priorityPackIds ?? []), ...(floorState?.avoidPackIds ?? [])]
      : modal.scope === "avoid"
        ? [...(floorState?.avoidPackIds ?? []), ...(floorState?.priorityPackIds ?? [])]
        : [];
    return {
      title: modal.scope === "priority" ? `${floor}층 우선순위 팩 추가` : modal.scope === "avoid" ? `${floor}층 회피 팩 추가` : modal.scope === "runtime" ? `${floor}층 실제 등장 팩 기록` : `${floor}층 목표 테마팩 선택`,
      action: "select-theme",
      items: availableThemePacks(catalogItems("theme"), plan, floor).filter((pack) => !selectedIds.includes(pack.id)).sort((a, b) => a.name.localeCompare(b.name, "ko")),
    };
  }
  if (modal.type === "gift" && modal.scope === "start") {
    const plan = selectedPlan();
    const keyword = plan?.startGiftKeyword ?? "";
    const selected = new Set(planStartGiftIds(plan));
    return {
      title: keyword ? `${keyword} 시작 기프트 선택` : "시작 키워드를 먼저 선택",
      action: "select-gift",
      items: startKeywordGiftCandidates(catalogItems("gift"), keyword).filter((gift) => !selected.has(gift.id)),
      emptyMessage: keyword ? "이 키워드에서 더 고를 수 있는 시작 기프트가 없습니다." : "시작 섹션에서 키워드를 먼저 선택해 주세요.",
    };
  }
  if (modal.type === "gift" && modal.scope === "observation") {
    const selected = new Set(planStartGiftIds(selectedPlan()));
    return {
      title: "관측 기프트 선택",
      action: "select-gift",
      items: observationGiftCandidates(catalogItems("gift")).filter((gift) => !selected.has(gift.id)),
      emptyMessage: "관측으로 고를 수 있는 기프트를 모두 선택했습니다.",
    };
  }
  if (modal.type === "gift" && modal.scope === "runtime") {
    const selected = new Set(selectedPlan()?.acquiredGiftIds ?? []);
    return { title: "실제 획득 기프트 추가", action: "select-gift", items: catalogItems("gift").filter((gift) => !selected.has(gift.id)) };
  }
  if (modal.type === "gift") {
    const plan = selectedPlan();
    const floor = plan?.floors[Number(modal.floorIndex)];
    const packs = floor ? plannedPacksForFloor(plan, floor) : [];
    const selected = new Set(floor?.targetGiftIds ?? []);
    const items = uniqueStrings(packs.flatMap(themeGiftCandidateIds)).map(giftById).filter((gift) => gift && !selected.has(gift.id));
    return {
      title: packs.length === 1 ? `${packs[0].name} · 등장 기프트` : packs.length ? `${packs.length}개 후보 팩 · 통합 등장 기프트` : "목표 기프트 선택",
      action: "select-gift",
      items,
      emptyMessage: packs.length ? "후보 팩의 등장 기프트를 모두 목표에 추가했습니다." : "이 층의 팩 계획을 먼저 설정해 주세요.",
    };
  }
  return { title: "기프트 선택", action: "select-gift", items: catalogItems("gift") };
}

function renderChoiceCard(item, action) {
  if (modal.type === "theme") {
    return `
      <article class="choice-wrap theme-choice-wrap"><button class="choice-card theme-choice-card" data-action="${action}" data-id="${item.id}">${renderThemePackCard(item, "choice")}</button><button class="choice-detail-button" data-action="view-theme" data-id="${item.id}" title="테마팩 상세">${icon("info")}</button></article>
    `;
  }
  const allTags = uniqueStrings([...(item.keywords ?? []), ...(item.effectTags ?? [])]);
  const analysis = deckAnalysis(selectedDeck());
  const deckKeywords = new Set(analysis.primaryTags.map(([name]) => name));
  const itemProfileTags = modal.type === "identity"
    ? uniqueStrings([...identityFactionTags(item), ...(item.keywords ?? []).filter((tag) => CORE_ARCHETYPE_TAGS.has(tag)), ...identitySpecialTags(item)])
    : allTags;
  const matches = itemProfileTags.filter((value) => deckKeywords.has(value));
  const tagDelta = modal.type === "identity" ? identityTagDelta(item) : null;
  const current = currentModalItems().some((currentItem) => currentItem.id === item.id);
  const meta = [item.grade ?? item.rank ?? item.tier, ...allTags].filter(Boolean).join(" · ");
  return `
    <article class="choice-wrap">
      <button class="choice-card choice-card-${modal.type}${current ? " current" : ""}" data-action="${action}" data-id="${item.id}">
        ${imageMarkup(item.imageId, item.name, item.name.slice(0, 1), "choice-image", item.imagePath, item.imagePosition)}
        <span class="choice-badges">${current ? '<b>현재</b>' : ""}${isOwned(modal.type, item.id) ? `<i title="보유 중">${icon("star")}</i>` : ""}</span>
        <span class="choice-copy"><span class="choice-title">${escapeHtml(item.name)}</span><span class="choice-meta">${escapeHtml(meta || "키워드 없음")}</span><span class="choice-foot">${tagDelta?.added.length || tagDelta?.removed.length ? `<b>${tagDelta.added.length ? `+${escapeHtml(tagDelta.added.join(" · +"))}` : "태그 유지"}</b><em>${tagDelta.removed.length ? `-${escapeHtml(tagDelta.removed.join(" · -"))}` : "편성 태그 변화"}</em>` : matches.length ? `<b>공통 태그 ${matches.length}</b><em>${escapeHtml(matches.slice(0, 2).join(" · "))}</em>` : `<em>${item.gameId ? `ID ${escapeHtml(item.gameId)}` : "직접 등록"}</em>`}</span></span>
      </button>
      <button class="choice-detail-button" data-action="view-${modal.type}" data-id="${item.id}" title="${escapeHtml(item.name)} 상세">${icon("info")}</button>
    </article>
  `;
}

function identityTagDelta(candidate) {
  if (modal?.type !== "identity") return { added: [], removed: [] };
  const deck = selectedDeck();
  const activeEntries = orderedDeckSlots(deck).filter((entry) => entry.slot.enabled);
  const before = new Set(identityProfile(activeEntries.map((entry) => identityById(entry.slot.identityId)).filter(Boolean)).primaryTags.map(([name]) => name));
  const afterIdentities = activeEntries.map((entry) => entry.sinner.id === modal.sinnerId ? candidate : identityById(entry.slot.identityId)).filter(Boolean);
  const after = new Set(identityProfile(afterIdentities).primaryTags.map(([name]) => name));
  return {
    added: [...after].filter((tag) => !before.has(tag)),
    removed: [...before].filter((tag) => !after.has(tag)),
  };
}

function renderThemeDetailModal(pack) {
  if (!pack) return "";
  const availableGiftIds = themeGiftCandidateIds(pack);
  const exclusiveGiftIds = pack.exclusiveGiftIds?.length ? pack.exclusiveGiftIds : pack.giftIds ?? [];
  return `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal theme-detail-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(pack.name)} 상세" data-modal-panel>
        <div class="modal-head"><div><h2>${escapeHtml(pack.name)}</h2><div class="muted small">${escapeHtml(themeConditions(pack))}</div></div><button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button></div>
        <div class="theme-detail-body">
          ${imageMarkup(pack.imageId, pack.name, pack.name.slice(0, 1), "theme-detail-image", pack.imagePath)}
          <div class="theme-detail-copy">
            <section><h3>등장 조건</h3><p>${escapeHtml(themeConditions(pack))}</p></section>
            <section><h3>설명</h3><p>${escapeHtml(pack.info || "설명 없음")}</p></section>
            <section><h3>보스</h3><p>${escapeHtml(pack.bosses?.join(" · ") || "보스 정보 없음")}</p></section>
            <section><h3>구성</h3><p>${escapeHtml(pack.length ? `${pack.length} 노드` : "노드 정보 없음")}</p></section>
            ${exclusiveGiftIds.length ? `<section><h3>팩 전용 기프트</h3>${renderGiftChips(exclusiveGiftIds, "pack")}</section>` : ""}
            <section><h3>등장 가능 기프트 ${availableGiftIds.length}개</h3><div class="theme-detail-gift-pool">${availableGiftIds.length ? renderGiftChips(availableGiftIds, "pack") : '<span class="muted small">등장 기프트 데이터가 없습니다.</span>'}</div></section>
          </div>
        </div>
      </section>
    </div>`;
}

function renderIdentityDetailModal(identity) {
  if (!identity) return "";
  const sinner = sinnerById(identity.sinnerId);
  const stats = identity.stats ?? {};
  const resistances = stats.resistances ?? {};
  return `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal modal-wide identity-detail-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(identity.fullName ?? identity.name)} 상세" data-modal-panel>
        <div class="modal-head">
          <div><h2>${escapeHtml(identity.fullName ?? `${identity.name} ${sinner?.name ?? ""}`)}</h2><div class="muted small">${escapeHtml([identity.grade, identity.season, identity.releaseDate].filter(Boolean).join(" · "))}</div></div>
          <button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button>
        </div>
        <div class="identity-detail-scroll">
          ${identity.fullImagePath || identity.imagePath ? `<div class="identity-detail-art"><img src="${escapeHtml(identity.fullImagePath || identity.imagePath)}" alt="${escapeHtml(identity.fullName ?? identity.name)} 일러스트" style="object-position:${escapeHtml(identity.imagePosition ?? "center")}" /><div class="identity-art-caption"><strong>${escapeHtml(identity.quote ?? identity.fullName ?? identity.name)}</strong><span>${escapeHtml((identity.affiliation ?? []).join(" · "))}</span></div></div>` : ""}
          <div class="identity-summary-grid">
            ${detailStat("체력", stats.hp ?? "-")}
            ${detailStat("속도", stats.speed ?? "-")}
            ${detailStat("방어 레벨", stats.defenseLevel ?? "-")}
            ${detailStat("흐트러짐", stats.stagger ?? "-")}
            ${detailStat("참격", resistances.slash ?? "-")}
            ${detailStat("관통", resistances.pierce ?? "-")}
            ${detailStat("타격", resistances.blunt ?? "-")}
          </div>
          <div class="tag-list identity-detail-tags">${[...(identity.keywords ?? []), ...(identity.effectTags ?? [])].map((keyword) => `<span class="tag">${escapeHtml(keyword)}</span>`).join("")}</div>
          <section class="identity-detail-section">
            <h3>스킬</h3>
            <div class="skill-detail-grid">
              ${(identity.skills ?? []).map((skill) => renderIdentitySkill(skill)).join("")}
              ${(identity.defenseSkills?.length ? identity.defenseSkills : identity.defenseSkill ? [identity.defenseSkill] : []).map((skill) => renderIdentitySkill(skill, true)).join("")}
            </div>
          </section>
          <section class="identity-detail-section">
            <h3>패시브</h3>
            <div class="passive-grid">${(identity.passives ?? []).map(renderIdentityPassive).join("")}</div>
          </section>
          <div class="identity-source-note">
            <span>게임 데이터 출처</span>
            ${identity.sourceUrl ? `<a href="${escapeHtml(identity.sourceUrl)}" target="_blank" rel="noreferrer">Archivum</a>` : ""}
            ${(identity.sources ?? []).map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.label)}</a>`).join("")}
          </div>
        </div>
      </section>
    </div>
  `;
}

function detailStat(label, value) {
  return `<div class="detail-stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function affinityById(id) {
  return AFFINITIES.find((affinity) => affinity.id === id);
}

function renderIdentitySkill(skill, isDefense = false) {
  const affinity = affinityById(skill.affinity);
  const coinValues = skill.coinPowers?.length ? skill.coinPowers : Array.from({ length: skill.coinCount ?? 0 }, () => Number(skill.coinPower ?? 0));
  const coinText = coinValues.length && coinValues.every((value) => value === coinValues[0])
    ? `${coinValues[0] >= 0 ? "+" : ""}${coinValues[0]} × ${coinValues.length}`
    : coinValues.map((value) => `${value >= 0 ? "+" : ""}${value}`).join(" / ") || "-";
  return `
    <article class="skill-detail-card">
      <div class="skill-detail-head">
        ${skill.imagePath ? `<div class="skill-image-placeholder"><span hidden>${escapeHtml(skill.slot)}</span><img src="${escapeHtml(skill.imagePath)}" alt="${escapeHtml(skill.name)} 스킬 아이콘" /></div>` : `<div class="skill-image-placeholder"><span>${escapeHtml(skill.slot)}</span></div>`}
        <div class="skill-detail-title">
          <span>${escapeHtml(skill.slot)}${isDefense ? "" : ` · ${skill.copies}장`}</span>
          <h4>${escapeHtml(skill.name)}</h4>
          <div class="skill-type-row"><span style="--skill-affinity:${affinity?.color ?? "#aaa"}">${escapeHtml(affinity?.name ?? "-")}</span><span>${escapeHtml(skill.attackType ?? "-")}</span></div>
        </div>
      </div>
      <div class="skill-power-row">
        <span>기본 <strong>${skill.basePower}</strong></span>
        <span>코인 <strong>${escapeHtml(coinText)}</strong></span>
        <span>최대 <strong>${skill.maxPower}</strong></span>
        <span>가중치 <strong>${skill.weight ?? 1}</strong></span>
      </div>
      <ul class="skill-effect-list">${(skill.effects ?? []).map((effect) => `<li>${escapeHtml(effect)}</li>`).join("")}</ul>
    </article>
  `;
}

function renderIdentityPassive(passive) {
  const affinity = affinityById(passive.affinity);
  return `
    <article class="passive-detail-card">
      <div class="passive-detail-head"><span>${escapeHtml(passive.type)}</span><strong>${escapeHtml(passive.name)}</strong><em style="--skill-affinity:${affinity?.color ?? "#aaa"}">${escapeHtml(affinity?.name ?? "-")} × ${passive.cost} · ${escapeHtml(passive.condition)}</em></div>
      <p>${escapeHtml(passive.effect)}</p>
    </article>
  `;
}

function renderEgoDetailModal(ego) {
  if (!ego) return "";
  const affinity = affinityById(ego.affinity);
  const sinner = sinnerById(ego.sinnerId);
  return `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal modal-wide identity-detail-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(ego.fullName ?? ego.name)} 상세" data-modal-panel>
        <div class="modal-head">
          <div><h2>${escapeHtml(ego.fullName ?? `${ego.name} ${sinner?.name ?? ""}`)}</h2><div class="muted small">${escapeHtml([ego.rank, ego.season, ego.releaseDate, ego.gameId ? `게임 ID ${ego.gameId}` : ""].filter(Boolean).join(" · "))}</div></div>
          <button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button>
        </div>
        <div class="identity-detail-scroll">
          <div class="ego-detail-hero">
            ${imageMarkup(ego.imageId, ego.fullName ?? ego.name, ego.name.slice(0, 1), "ego-detail-image", ego.imagePath)}
            <div class="ego-detail-summary">
              <div class="detail-stat"><span>등급</span><strong>${escapeHtml(ego.rank ?? "-")}</strong></div>
              <div class="detail-stat"><span>죄악</span><strong style="color:${affinity?.color ?? "inherit"}">${escapeHtml(affinity?.name ?? ego.affinity ?? "-")}</strong></div>
              <div class="detail-stat"><span>공격 유형</span><strong>${escapeHtml(ego.attackType ?? "-")}</strong></div>
            </div>
          </div>
          <section class="identity-detail-section"><h3>필요 죄악 자원</h3><div class="mini-affinity-list ego-cost-list">${(ego.costs ?? []).map((cost) => { const item = affinityById(cost.affinity); return `<span style="--affinity-color:${item?.color ?? "#aaa"}"><b>${escapeHtml(item?.name ?? cost.affinity)}</b>${cost.amount}</span>`; }).join("") || '<span class="muted small">비용 데이터 없음</span>'}</div></section>
          <section class="identity-detail-section"><h3>죄악 내성</h3><div class="ego-resistance-grid">${AFFINITIES.map((item) => `<div style="--affinity-color:${item.color}"><span>${item.name}</span><strong>${escapeHtml(ego.resistances?.[item.id] ?? "-")}</strong></div>`).join("")}</div></section>
          <div class="tag-list identity-detail-tags">${[...(ego.keywords ?? []), ...(ego.effectTags ?? [])].map((keyword) => `<span class="tag">${escapeHtml(keyword)}</span>`).join("")}</div>
          <section class="identity-detail-section"><h3>스킬</h3><div class="skill-detail-grid">${ego.awakening ? renderEgoSkill(ego.awakening, "각성") : ""}${ego.corrosion ? renderEgoSkill(ego.corrosion, "침식") : ""}</div></section>
          ${ego.passive ? `<section class="identity-detail-section"><h3>패시브</h3><article class="passive-detail-card"><div class="passive-detail-head"><span>E.G.O</span><strong>${escapeHtml(ego.passive.name)}</strong></div><p>${escapeHtml(ego.passive.effect)}</p></article></section>` : ""}
          <div class="identity-source-note"><span>게임 데이터 출처</span>${ego.sourceUrl ? `<a href="${escapeHtml(ego.sourceUrl)}" target="_blank" rel="noreferrer">Archivum</a>` : ""}</div>
        </div>
      </section>
    </div>`;
}

function renderEgoSkill(skill, label) {
  const affinity = affinityById(skill.affinity);
  const coinValues = skill.coinPowers ?? [];
  const coinText = coinValues.length && coinValues.every((value) => value === coinValues[0])
    ? `${coinValues[0] >= 0 ? "+" : ""}${coinValues[0]} × ${coinValues.length}`
    : coinValues.map((value) => `${value >= 0 ? "+" : ""}${value}`).join(" / ") || "-";
  return `
    <article class="skill-detail-card ego-skill-card">
      <div class="ego-skill-title"><span>${escapeHtml(label)}</span><h4>${escapeHtml(skill.name)}</h4><div class="skill-type-row"><span style="--skill-affinity:${affinity?.color ?? "#aaa"}">${escapeHtml(affinity?.name ?? "-")}</span><span>${escapeHtml(skill.attackType ?? "-")}</span><span>정신력 ${Number(skill.sanityCost ?? 0)}</span></div></div>
      <div class="skill-power-row"><span>기본 <strong>${skill.basePower}</strong></span><span>코인 <strong>${escapeHtml(coinText)}</strong></span><span>최대 <strong>${skill.maxPower}</strong></span><span>코인 수 <strong>${skill.coinCount}</strong></span></div>
      <ul class="skill-effect-list">${(skill.effects ?? []).map((effect) => `<li>${escapeHtml(effect)}</li>`).join("") || '<li class="muted">효과 데이터 없음</li>'}</ul>
    </article>`;
}

function renderGiftDetailModal(gift) {
  if (!gift) return "";
  const affinity = affinityById(gift.affinity);
  const recipeNames = (gift.recipe ?? []).map((id) => giftById(`gift-${id}`)?.name ?? id);
  const componentNames = (gift.components ?? []).map((id) => giftById(`gift-${id}`)?.name ?? id);
  return `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal gift-detail-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(gift.name)} 상세" data-modal-panel>
        <div class="modal-head"><div><h2>${escapeHtml(gift.name)}</h2><div class="muted small">${escapeHtml([gift.tier !== "-" ? `${gift.tier}등급` : "등급 없음", affinity?.name, gift.archetype, gift.gameId ? `ID ${gift.gameId}` : ""].filter(Boolean).join(" · "))}</div></div><button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button></div>
        <div class="gift-detail-body">
          <div class="gift-detail-aside">${imageMarkup(gift.imageId, gift.name, gift.name.slice(0, 1), "gift-detail-image", gift.imagePath)}<div class="tag-list">${[...(gift.keywords ?? []), ...(gift.effectTags ?? [])].map((keyword) => `<span class="tag">${escapeHtml(keyword)}</span>`).join("")}</div></div>
          <div class="gift-detail-content">
            <section><h3>효과</h3><div class="gift-effect-list">${(gift.effects ?? []).map((effect) => `<article><span>${effect.upgrade ? `+${effect.upgrade}` : "기본"}</span><div><strong>${escapeHtml(effect.name || gift.name)}</strong><p>${escapeHtml(effect.description || "설명 없음")}</p></div></article>`).join("") || '<p class="muted">효과 데이터 없음</p>'}</div></section>
            <section><h3>획득 분류</h3><p class="gift-acquisition">${escapeHtml({ general: "통상 기프트", themed: "테마팩 전용", extreme: "EXTREME 전용" }[gift.availability] ?? gift.acquisition ?? "직접 등록")}</p></section>
            ${recipeNames.length ? `<section><h3>조합식</h3><div class="chip-list">${recipeNames.map((name) => `<span class="chip">${escapeHtml(name)}</span>`).join("")}</div></section>` : ""}
            ${componentNames.length ? `<section><h3>재료로 사용</h3><div class="chip-list">${componentNames.map((name) => `<span class="chip">${escapeHtml(name)}</span>`).join("")}</div></section>` : ""}
          </div>
        </div>
      </section>
    </div>`;
}

function renderRunnerModal() {
  const deck = selectedDeck();
  const plan = selectedPlan();
  if (!plan) return "";
  const floors = activePlanFloors(plan);
  if (ui.runnerFloor >= floors.length) ui.runnerFloor = Math.max(0, floors.length - 1);
  const trackedGiftIds = uniqueStrings([...planStartGiftIds(plan), ...floors.flatMap((item) => item.targetGiftIds ?? [])]);
  const total = plan.steps.length + floors.length;
  const completed = plan.completedStepIds.length + floors.filter((item) => item.complete).length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  const floor = floors[ui.runnerFloor] ?? floors[0];
  const plannedPacks = plannedPacksForFloor(plan, floor);
  const avoidPacks = (floor.avoidPackIds ?? []).map(themePackById).filter(Boolean);
  const actualPack = themePackById(floor.actualPackId);
  const actualMatches = actualPack ? plannedPacks.some((pack) => pack.id === actualPack.id) : false;
  const acquiredGiftIds = uniqueStrings(plan.acquiredGiftIds ?? []);
  const unplannedGiftCount = acquiredGiftIds.filter((id) => !trackedGiftIds.includes(id)).length;

  return `
    <div class="modal-backdrop">
      <section class="modal runner-modal" role="dialog" aria-modal="true" aria-label="플랜 실행 모드" data-modal-panel>
        <div class="modal-head"><div><h2>${escapeHtml(plan.name)}</h2><div class="muted small">${escapeHtml(deck.name)} · ${escapeHtml(runModeById(runModeForPlan(plan)).label)}</div></div><div class="modal-head-actions"><button class="btn btn-quiet" data-action="reset-runner">진행 초기화</button><button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button></div></div>
        <div class="runner-summary"><div><span>${floor.floor}층 진행 중</span><div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div></div><strong>${floors.filter((item) => item.complete).length}/${floors.length}층 · ${plan.completedStepIds.length}/${plan.steps.length} 실행</strong></div>
        <div class="runner-command-bar">
          <label><span>다음 행동</span><input data-runner-field="runnerNextAction" value="${escapeHtml(plan.runnerNextAction)}" placeholder="예: 상점에서 탄환 기프트 강화" /></label>
          <label class="runner-currency"><span>현재 코스트</span><input type="number" min="0" step="1" data-runner-field="runnerCurrency" value="${plan.runnerCurrency}" /></label>
        </div>
        <div class="segmented floor-tabs runner-floor-tabs">${floors.map((item, index) => `<button class="${ui.runnerFloor === index ? "active" : ""}${item.complete ? " complete" : ""}" data-action="runner-floor" data-index="${index}">${item.floor}층</button>`).join("")}</div>
        <div class="runner-content">
          <div class="runner-column">
            ${(plan.objective || plan.notes) ? `<div class="runner-plan-brief"><span>런 목표</span><strong>${escapeHtml(plan.objective || "목표 미등록")}</strong>${plan.notes ? `<p>${escapeHtml(plan.notes)}</p>` : ""}</div>` : ""}
            <div class="runner-section-head"><h3>획득 기프트</h3><div><span>${acquiredGiftIds.length}개${unplannedGiftCount ? ` · 계획 외 ${unplannedGiftCount}` : ""}</span><button class="btn" data-action="runner-add-gift">${icon("plus")}추가</button></div></div>
            <div class="runner-inventory">${acquiredGiftIds.length ? acquiredGiftIds.map((id) => {
              const gift = giftById(id);
              const level = Math.max(0, Math.min(2, Number(plan.giftEnhancements?.[id]) || 0));
              return `<article class="runner-inventory-item${trackedGiftIds.includes(id) ? " planned" : " unplanned"}">${imageMarkup(gift?.imageId, gift?.name ?? id, (gift?.name ?? "?").slice(0, 1), "runner-gift-image", gift?.imagePath)}<div><strong>${escapeHtml(gift?.name ?? id)}</strong><span>${trackedGiftIds.includes(id) ? "계획 목표" : "현장 추가"}</span></div><div class="runner-enhance"><button class="icon-button" data-action="runner-enhance" data-id="${id}" data-delta="-1" ${level <= 0 ? "disabled" : ""} title="강화 단계 내리기">${icon("minus")}</button><b>${level ? `+${level}` : "기본"}</b><button class="icon-button" data-action="runner-enhance" data-id="${id}" data-delta="1" ${level >= 2 ? "disabled" : ""} title="강화 단계 올리기">${icon("plus")}</button></div><button class="icon-button danger" data-action="runner-remove-gift" data-id="${id}" title="획득 목록에서 제거">${icon("close")}</button></article>`;
            }).join("") : '<div class="runner-empty">획득한 기프트를 바로 추가하면 강화와 계획 일치 여부를 추적합니다.</div>'}</div>
            <h3>목표 기프트</h3>
            <div class="runner-gift-grid">${trackedGiftIds.length ? trackedGiftIds.map((id) => {
              const gift = giftById(id);
              const checked = acquiredGiftIds.includes(id);
              return `<label class="runner-gift-card${checked ? " checked" : ""}"><input type="checkbox" data-runner-gift="${id}" ${checked ? "checked" : ""} /><span class="runner-gift-visual">${imageMarkup(gift?.imageId, gift?.name ?? id, (gift?.name ?? "?").slice(0, 1), "runner-gift-image", gift?.imagePath)}<strong>${escapeHtml(gift?.name ?? id)}</strong></span></label>`;
            }).join("") : '<p class="muted small">추적할 목표 기프트가 없습니다.</p>'}</div>
            <h3>실행 순서</h3>
            ${plan.steps.length ? plan.steps.map((step, index) => {
              const checked = plan.completedStepIds.includes(step.id);
              return `<label class="runner-check${checked ? " checked" : ""}"><input type="checkbox" data-runner-step="${step.id}" ${checked ? "checked" : ""} /><span><strong>${index + 1}.</strong> ${escapeHtml(step.text)}</span></label>`;
            }).join("") : '<p class="muted small">등록한 실행 순서가 없습니다.</p>'}
          </div>
          <div class="runner-column">
            <label class="runner-check${floor.complete ? " checked" : ""}"><input type="checkbox" data-runner-floor="${ui.runnerFloor}" ${floor.complete ? "checked" : ""} /><span><strong>${floor.floor}층 실행 완료</strong></span></label>
            <div class="runner-section-head actual-pack-head"><h3>실제 등장 팩</h3><div>${actualPack ? `<button class="icon-button" data-action="runner-clear-actual-pack" title="실제 팩 기록 지우기">${icon("close")}</button>` : ""}<button class="btn" data-action="runner-choose-actual-pack">${actualPack ? "변경" : "기록"}</button></div></div>
            ${actualPack ? `<div class="runner-actual-pack ${actualMatches ? "matched" : "diverged"}">${renderThemePackCard(actualPack, "runner")}<strong>${actualMatches ? "계획 범위와 일치" : "계획 외 경로"}</strong></div>` : '<div class="runner-empty">실제로 등장한 팩을 기록하면 계획과 즉시 대조합니다.</div>'}
            <h3>계획 기준</h3>
            <div class="runner-planned-packs">${plannedPacks.length ? plannedPacks.map((pack, index) => `<div><b>${isAdaptiveFloor(plan, floor.floor) && !floor.useObservation ? `${index + 1}순위` : "목표"}</b><span>${escapeHtml(pack.name)}</span></div>`).join("") : '<span class="muted small">등록하지 않음</span>'}</div>
            ${avoidPacks.length ? `<div class="runner-avoid"><span>회피</span>${avoidPacks.map((pack) => `<b>${escapeHtml(pack.name)}</b>`).join("")}</div>` : ""}
            <h3>목표 기프트</h3>
            <div class="runner-target-grid">${floor.targetGiftIds.length ? floor.targetGiftIds.map(giftById).filter(Boolean).map((gift) => `<span class="runner-target-card">${imageMarkup(gift.imageId, gift.name, gift.name.slice(0, 1), "runner-target-image", gift.imagePath)}<span>${escapeHtml(gift.name)}</span></span>`).join("") : '<span class="muted small">등록하지 않음</span>'}</div>
            <h3>층 계획 메모</h3>
            <div class="runner-note">${escapeHtml(floor.notes || "메모 없음")}</div>
            ${(plan.observationNotes || plan.skillReplacement) ? `<div class="runner-decision-grid"><div><span>관찰 기준</span><p>${escapeHtml(plan.observationNotes || "등록하지 않음")}</p></div><div><span>스킬 교체</span><p>${escapeHtml(plan.skillReplacement || "등록하지 않음")}</p></div></div>` : ""}
            <label class="runner-live-note"><span>이 층의 실제 기록</span><textarea data-runner-floor-field="runtimeNotes" placeholder="구매, 리롤, 합성 결과와 다음 층 판단">${escapeHtml(floor.runtimeNotes)}</textarea></label>
            <label class="runner-live-note"><span>런 전체 메모</span><textarea data-runner-field="runnerNotes" placeholder="계획 변경과 다음 런에 남길 내용">${escapeHtml(plan.runnerNotes)}</textarea></label>
            ${plan.closingNotes ? `<div class="runner-closing-note"><span>마무리 판단</span><p>${escapeHtml(plan.closingNotes)}</p></div>` : ""}
          </div>
        </div>
      </section>
    </div>
  `;
}

function touchDeck(deck) {
  deck.updatedAt = nowIso();
}

function touchPlan(plan) {
  plan.updatedAt = nowIso();
}

function normalizeDeploymentOrder(deck) {
  const ordered = orderedDeckSlots(deck);
  const active = ordered.filter(({ slot }) => slot.enabled);
  const inactive = ordered.filter(({ slot }) => !slot.enabled);
  [...active, ...inactive].forEach(({ slot }, index) => {
    slot.order = index + 1;
  });
}

function toggleDeployment(sinnerId) {
  const deck = selectedDeck();
  const slot = deck.slots[sinnerId];
  if (!slot) return;
  slot.enabled = !slot.enabled;
  normalizeDeploymentOrder(deck);
  touchDeck(deck);
  saveState(slot.enabled ? "출전 편성에 넣었습니다." : "대기 편성으로 옮겼습니다.");
  render();
}

function moveDeployment(sinnerId, direction) {
  const deck = selectedDeck();
  const ordered = orderedDeckSlots(deck).filter(({ slot }) => slot.enabled);
  const index = ordered.findIndex(({ sinner }) => sinner.id === sinnerId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ordered.length) return;
  const currentOrder = ordered[index].slot.order;
  ordered[index].slot.order = ordered[target].slot.order;
  ordered[target].slot.order = currentOrder;
  touchDeck(deck);
  saveState();
  render();
}

function gameIdItem(type, gameId) {
  const numericId = Number(gameId);
  return catalogItems(type).find((item) => Number(item.gameId) === numericId) ?? null;
}

async function generateGameCode() {
  const deck = selectedDeck();
  try {
    normalizeDeploymentOrder(deck);
    const formations = SINNERS.map((sinner, index) => {
      const slot = deck.slots[sinner.id];
      const identity = identityById(slot.identityId);
      if (!identity?.gameId) {
        throw new Error(`${sinner.name}의 선택 인격에 게임 ID가 없습니다.`);
      }
      const formation = {
        slot: index + 1,
        personalityId: Number(identity.gameId),
        enabled: slot.enabled,
        slotType: slot.enabled ? slot.order : 0,
      };
      for (const egoId of slot.egoIds ?? []) {
        const ego = egoById(egoId);
        if (!ego?.gameId) throw new Error(`${sinner.name}의 ${ego?.name ?? "E.G.O"}에 게임 ID가 없습니다.`);
        const rankIndex = EGO_RANKS.indexOf(ego.rank);
        if (rankIndex >= 0) formation[`ego${rankIndex + 1}`] = Number(ego.gameId);
      }
      return formation;
    });
    deck.gameCode = await encodeTeamCode(formations);
    touchDeck(deck);
    saveState("현재 편성으로 게임 덱 코드를 만들었습니다.");
    render();
  } catch (error) {
    console.error(error);
    toast(error.message || "게임 덱 코드를 만들지 못했습니다.", true);
  }
}

async function applyGameCode() {
  const deck = selectedDeck();
  try {
    const { formations, hadErrors } = await decodeTeamCode(deck.gameCode);
    if (!formations.length) throw new Error("코드 안에 편성 정보가 없습니다.");
    const bySlot = new Map(formations.map((formation) => [formation.slot, formation]));
    const unknown = [];

    SINNERS.forEach((sinner, index) => {
      const formation = bySlot.get(index + 1);
      const slot = deck.slots[sinner.id];
      if (!formation) {
        slot.identityId = defaultIdentityId(sinner.id);
        slot.egoIds = [];
        slot.enabled = false;
        slot.order = index + 1;
        return;
      }

      const identity = gameIdItem("identity", formation.personalityId);
      if (identity) slot.identityId = identity.id;
      else {
        slot.identityId = defaultIdentityId(sinner.id);
        if (formation.personalityId) unknown.push(`인격 ${formation.personalityId}`);
      }

      slot.egoIds = [];
      EGO_RANKS.forEach((rank, egoIndex) => {
        const gameId = formation[`ego${egoIndex + 1}`];
        if (!gameId) return;
        const ego = gameIdItem("ego", gameId);
        if (ego) slot.egoIds.push(ego.id);
        else unknown.push(`E.G.O ${gameId}`);
      });
      slot.enabled = formation.slotType > 0;
      slot.order = formation.slotType || index + 1;
    });

    normalizeDeploymentOrder(deck);
    touchDeck(deck);
    saveState();
    render();
    if (unknown.length || hadErrors) {
      toast(`편성은 불러왔지만 현재 도감에 없는 ID가 ${unknown.length}개 있습니다.`, true);
    } else {
      toast("게임 덱 코드에서 편성을 불러왔습니다.");
    }
  } catch (error) {
    console.error(error);
    toast(error.message || "게임 덱 코드를 읽지 못했습니다.", true);
  }
}

function toggleOwned(type, id) {
  const key = type === "identity" ? "identityIds" : "egoIds";
  const knownKey = type === "identity" ? "identityKnownIds" : "egoKnownIds";
  if (!state.owned[key] || !id) return;
  const owned = state.owned[key].includes(id);
  state.owned[key] = owned ? state.owned[key].filter((value) => value !== id) : [...state.owned[key], id];
  state.owned[knownKey] = uniqueStrings([...state.owned[knownKey], id]);
  saveState(owned ? "미보유로 표시했습니다." : "보유 목록에 표시했습니다.");
  render();
}

function markCatalogResults(status) {
  const type = ui.catalogType;
  if (type !== "identity" && type !== "ego") return;
  const ids = filteredCatalogItems(type).map((item) => item.id);
  if (!ids.length) return;
  if (status === "unowned" && !confirm(`현재 검색 결과 ${ids.length}개를 모두 미보유로 표시할까요?`)) return;
  const key = type === "identity" ? "identityIds" : "egoIds";
  const knownKey = type === "identity" ? "identityKnownIds" : "egoKnownIds";
  const idSet = new Set(ids);
  state.owned[knownKey] = uniqueStrings([...state.owned[knownKey], ...ids]);
  state.owned[key] = status === "owned"
    ? uniqueStrings([...state.owned[key], ...ids])
    : state.owned[key].filter((id) => !idSet.has(id));
  saveState(`${ids.length}개 항목을 ${status === "owned" ? "보유" : "미보유"}로 표시했습니다.`);
  render();
}

async function updateCatalog() {
  if (!CAN_UPDATE_CATALOG) {
    toast("공개판의 도감은 사이트 업데이트를 통해 갱신됩니다.");
    return;
  }
  if (ui.updatingCatalog) return;
  ui.updatingCatalog = true;
  render();
  toast("최신 도감 데이터를 확인하고 있습니다. 잠시 기다려 주세요.");
  try {
    const response = await fetch("/api/update-data", { method: "POST" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.error || "데이터 업데이트에 실패했습니다.");
    toast("도감 업데이트를 마쳤습니다. 새 데이터를 불러옵니다.");
    setTimeout(() => location.reload(), 450);
  } catch (error) {
    console.error(error);
    ui.updatingCatalog = false;
    render();
    toast(error.message || "도감 업데이트에 실패했습니다.", true);
  }
}

function addRecommendedGift(id, floorIndex) {
  const plan = selectedPlan();
  const floor = plan?.floors[floorIndex];
  if (!floor) return;
  const packs = plannedPacksForFloor(plan, floor);
  if (!packs.length) {
    toast("이 층의 팩 계획을 먼저 설정해 주세요.", true);
    return;
  }
  const candidateIds = new Set(packs.flatMap(themeGiftCandidateIds));
  if (!candidateIds.has(id)) {
    toast("현재 후보 팩에서 등장하는 기프트가 아닙니다.", true);
    return;
  }
  if (floor.targetGiftIds.includes(id)) {
    toast("이미 이 층의 목표 기프트에 들어 있습니다.");
    return;
  }
  floor.targetGiftIds.push(id);
  touchPlan(plan);
  saveState("현재 층의 목표 기프트에 추가했습니다.");
  render();
}

function addPackGifts(packId, floorIndex) {
  const plan = selectedPlan();
  const floor = plan?.floors[floorIndex];
  const pack = themePackById(packId);
  const exclusiveGiftIds = pack?.exclusiveGiftIds?.length ? pack.exclusiveGiftIds : pack?.giftIds ?? [];
  if (!floor || !exclusiveGiftIds.length) return;
  floor.targetGiftIds = uniqueStrings([...floor.targetGiftIds, ...exclusiveGiftIds]);
  touchPlan(plan);
  saveState(`${pack.name} 전용 기프트를 목표에 추가했습니다.`);
  render();
}

function resetRunner() {
  const plan = selectedPlan();
  if (!plan || !confirm("실행 모드의 체크 기록을 모두 초기화할까요?")) return;
  plan.completedStepIds = [];
  plan.acquiredGiftIds = [];
  plan.giftEnhancements = {};
  plan.runnerNextAction = "";
  plan.runnerCurrency = 0;
  plan.runnerNotes = "";
  plan.floors.forEach((floor) => {
    floor.complete = false;
    floor.actualPackId = "";
    floor.runtimeNotes = "";
  });
  touchPlan(plan);
  saveState("실행 진행 기록을 초기화했습니다.");
  renderModal();
}

app.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;

  if (action === "change-tab") {
    ui.tab = button.dataset.tab;
    render();
  } else if (action === "show-release") {
    modal = { type: "release" };
    renderModal();
  } else if (action === "add-deck") {
    const deck = createDeck(`새 덱 ${state.decks.length + 1}`);
    state.decks.unshift(deck);
    state.selectedDeckId = deck.id;
    ui.tab = "deck";
    saveState("새 덱을 만들었습니다.");
    render();
  } else if (action === "select-deck") {
    state.selectedDeckId = button.dataset.id;
    ui.floor = 0;
    saveState();
    render();
  } else if (action === "delete-deck") {
    deleteDeck(button.dataset.id);
  } else if (action === "choose-identity") {
    modal = { type: "identity", sinnerId: button.dataset.sinnerId, query: "", keyword: "" };
    renderModal();
  } else if (action === "view-identity") {
    modal = { type: "identity-detail", identityId: button.dataset.id };
    renderModal();
  } else if (action === "view-ego") {
    modal = { type: "ego-detail", egoId: button.dataset.id };
    renderModal();
  } else if (action === "view-gift") {
    modal = { type: "gift-detail", giftId: button.dataset.id };
    renderModal();
  } else if (action === "view-theme") {
    modal = { type: "theme-detail", themeId: button.dataset.id };
    renderModal();
  } else if (action === "view-gift") {
    modal = { type: "gift-detail", giftId: button.dataset.id };
    renderModal();
  } else if (action === "view-theme") {
    modal = { type: "theme-detail", themeId: button.dataset.id };
    renderModal();
  } else if (action === "choose-ego") {
    modal = { type: "ego", sinnerId: button.dataset.sinnerId, query: "", keyword: "" };
    renderModal();
  } else if (action === "remove-ego") {
    const slot = selectedDeck().slots[button.dataset.sinnerId];
    slot.egoIds = slot.egoIds.filter((id) => id !== button.dataset.id);
    touchDeck(selectedDeck());
    saveState();
    render();
  } else if (action === "goto-plan") {
    ui.tab = "plan";
    render();
  } else if (action === "scroll-plan-section") {
    document.getElementById(button.dataset.target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (action === "create-plan") {
    const deck = selectedDeck();
    const plan = createPlan(nextPlanName(deck));
    attachPlan(deck, plan);
    touchDeck(deck);
    ui.floor = 0;
    saveState("새 플랜을 만들었습니다.");
    render();
  } else if (action === "rename-plan") {
    const deck = selectedDeck();
    const plan = selectedPlan();
    const name = prompt("플랜 이름", plan?.name ?? "")?.trim();
    if (plan && name && name !== plan.name) {
      plan.name = uniquePlanName(deck, name);
      touchPlan(plan);
      saveState("플랜 이름을 바꿨습니다.");
      render();
    }
  } else if (action === "duplicate-plan") {
    const deck = selectedDeck();
    const source = selectedPlan();
    if (source) {
      const payload = decodePlanCode(encodePlanCode(source));
      const plan = createPlan(uniquePlanName(deck, `${source.name} 복사본`), payload);
      attachPlan(deck, plan);
      touchDeck(deck);
      ui.floor = 0;
      saveState("플랜을 복제했습니다.");
      render();
    }
  } else if (action === "delete-plan") {
    const deck = selectedDeck();
    const plan = selectedPlan();
    if (plan && confirm(`'${plan.name}' 플랜을 삭제할까요?`)) {
      state.plans = state.plans.filter((item) => item.id !== plan.id);
      deck.planIds = deck.planIds.filter((id) => id !== plan.id);
      deck.selectedPlanId = deck.planIds[0] ?? null;
      touchDeck(deck);
      saveState("플랜을 삭제했습니다.");
      render();
    }
  } else if (action === "copy-plan-code") {
    await copyPlanCode();
  } else if (action === "import-plan-code") {
    importPlanCode();
  } else if (action === "select-floor") {
    const floorRail = document.querySelector(".floor-rail");
    const railPosition = {
      top: floorRail?.scrollTop ?? 0,
      left: floorRail?.scrollLeft ?? 0,
    };
    ui.floor = Number(button.dataset.index);
    render();
    const nextFloorRail = document.querySelector(".floor-rail");
    if (nextFloorRail) {
      nextFloorRail.scrollTop = railPosition.top;
      nextFloorRail.scrollLeft = railPosition.left;
    }
  } else if (action === "choose-gift") {
    modal = {
      type: "gift",
      scope: button.dataset.scope,
      floorIndex: button.dataset.floorIndex,
      query: "",
      keyword: "",
    };
    renderModal();
  } else if (action === "set-start-keyword") {
    const plan = selectedPlan();
    const keyword = button.dataset.keyword ?? "";
    if (plan && keyword) {
      plan.startGiftKeyword = keyword;
      const candidateIds = new Set(startKeywordGiftCandidates(catalogItems("gift"), keyword).map((gift) => gift.id));
      plan.startGiftIds = (plan.startGiftIds ?? []).filter((id) => candidateIds.has(id)).slice(0, START_GIFT_LIMITS.keyword);
      touchPlan(plan);
      saveState();
      render();
    }
  } else if (action === "choose-theme") {
    modal = { type: "theme", scope: button.dataset.themeScope ?? "exact", floorIndex: Number(button.dataset.floorIndex), query: "", keyword: "", limit: 120 };
    renderModal();
  } else if (action === "clear-theme") {
    const plan = selectedPlan();
    const floor = plan?.floors[Number(button.dataset.floorIndex)];
    if (floor) {
      floor.targetPackId = "";
      floor.targetPack = "";
      touchPlan(plan);
      saveState();
      render();
    }
  } else if (action === "remove-floor-pack") {
    const plan = selectedPlan();
    const floor = plan?.floors[Number(button.dataset.floorIndex)];
    if (floor) {
      const key = button.dataset.list === "avoid" ? "avoidPackIds" : "priorityPackIds";
      floor[key] = floor[key].filter((id) => id !== button.dataset.id);
      touchPlan(plan);
      saveState();
      render();
    }
  } else if (action === "remove-gift") {
    removeGiftFromPlan(button.dataset);
  } else if (action === "add-step") {
    addPlanStep();
  } else if (action === "move-step") {
    movePlanStep(button.dataset.id, button.dataset.direction);
  } else if (action === "delete-step") {
    deletePlanStep(button.dataset.id);
  } else if (action === "open-runner") {
    modal = { type: "runner" };
    const floors = activePlanFloors(selectedPlan());
    const nextFloor = floors.findIndex((floor) => !floor.complete);
    ui.runnerFloor = nextFloor >= 0 ? nextFloor : Math.max(0, floors.length - 1);
    renderModal();
  } else if (action === "runner-floor") {
    ui.runnerFloor = Number(button.dataset.index);
    renderModal();
  } else if (action === "toggle-deployment") {
    toggleDeployment(button.dataset.sinnerId);
  } else if (action === "move-deployment") {
    moveDeployment(button.dataset.sinnerId, button.dataset.direction);
  } else if (action === "generate-game-code") {
    await generateGameCode();
  } else if (action === "apply-game-code") {
    await applyGameCode();
  } else if (action === "catalog-type") {
    ui.catalogType = button.dataset.type;
    ui.catalogSearch = "";
    ui.catalogSinner = "";
    ui.catalogCategory = "";
    ui.catalogOwnedOnly = false;
    ui.catalogLimit = 60;
    render();
  } else if (action === "catalog-owned-only") {
    ui.catalogOwnedOnly = !ui.catalogOwnedOnly;
    ui.catalogLimit = 60;
    render();
  } else if (action === "catalog-reset-filters") {
    ui.catalogSearch = "";
    ui.catalogSinner = "";
    ui.catalogCategory = "";
    ui.catalogOwnedOnly = false;
    ui.catalogLimit = 60;
    render();
  } else if (action === "catalog-more") {
    ui.catalogLimit += 60;
    render();
  } else if (action === "catalog-mark-results") {
    markCatalogResults(button.dataset.status);
  } else if (action === "toggle-owned") {
    toggleOwned(button.dataset.type, button.dataset.id);
  } else if (action === "update-catalog") {
    await updateCatalog();
  } else if (action === "delete-catalog") {
    await deleteCatalogItem(button.dataset.type, button.dataset.id);
  } else if (action === "add-recommended-gift") {
    addRecommendedGift(button.dataset.id, Number(button.dataset.floorIndex));
  } else if (action === "add-pack-gifts") {
    addPackGifts(button.dataset.packId, Number(button.dataset.floorIndex));
  } else if (action === "copy-game-code") {
    await copyGameCode();
  } else if (action === "export-backup") {
    await exportBackup();
  } else if (action === "import-backup") {
    importInput.click();
  }
});

modalRoot.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "close-modal") {
    if (event.target.closest("[data-modal-panel]") && !event.target.closest(".modal-head .icon-button")) return;
    modal = modal?.returnTo ?? null;
    renderModal();
  } else if (action === "view-identity") {
    const returnTo = modal?.type === "identity" ? { ...modal } : null;
    modal = { type: "identity-detail", identityId: button.dataset.id, returnTo };
    renderModal();
  } else if (action === "view-ego") {
    const returnTo = modal?.type === "ego" ? { ...modal } : null;
    modal = { type: "ego-detail", egoId: button.dataset.id, returnTo };
    renderModal();
  } else if (action === "view-gift") {
    const returnTo = modal?.type === "gift" ? { ...modal } : null;
    modal = { type: "gift-detail", giftId: button.dataset.id, returnTo };
    renderModal();
  } else if (action === "view-theme") {
    const returnTo = modal?.type === "theme" ? { ...modal } : null;
    modal = { type: "theme-detail", themeId: button.dataset.id, returnTo };
    renderModal();
  } else if (action === "select-identity") {
    const deck = selectedDeck();
    deck.slots[modal.sinnerId].identityId = button.dataset.id;
    touchDeck(deck);
    saveState();
    modal = null;
    render();
  } else if (action === "select-ego") {
    const deck = selectedDeck();
    const ids = deck.slots[modal.sinnerId].egoIds;
    const selectedEgo = egoById(button.dataset.id);
    const sameRankId = ids.find((id) => egoById(id)?.rank === selectedEgo?.rank);
    if (!sameRankId && ids.length >= 5) {
      toast("E.G.O는 등급별 한 개씩, 최대 5개까지 장착할 수 있습니다.", true);
      return;
    }
    deck.slots[modal.sinnerId].egoIds = ids.filter((id) => id !== sameRankId && id !== button.dataset.id);
    deck.slots[modal.sinnerId].egoIds.push(button.dataset.id);
    touchDeck(deck);
    saveState();
    modal = null;
    render();
  } else if (action === "select-gift") {
    addGiftToPlan(button.dataset.id);
  } else if (action === "select-theme") {
    const plan = selectedPlan();
    const floor = plan?.floors[Number(modal.floorIndex)];
    const pack = themePackById(button.dataset.id);
    if (floor && pack) {
      const returnToRunner = modal.scope === "runtime";
      if (modal.scope === "priority") {
        floor.priorityPackIds = uniqueStrings([...(floor.priorityPackIds ?? []), pack.id]).slice(0, 3);
        floor.avoidPackIds = (floor.avoidPackIds ?? []).filter((id) => id !== pack.id);
      } else if (modal.scope === "avoid") {
        floor.avoidPackIds = uniqueStrings([...(floor.avoidPackIds ?? []), pack.id]).slice(0, 3);
        floor.priorityPackIds = (floor.priorityPackIds ?? []).filter((id) => id !== pack.id);
      } else if (modal.scope === "runtime") {
        floor.actualPackId = pack.id;
      } else {
        floor.targetPackId = pack.id;
        floor.targetPack = pack.name;
      }
      touchPlan(plan);
      saveState();
      modal = returnToRunner ? { type: "runner" } : null;
      render();
    }
  } else if (action === "runner-floor") {
    ui.runnerFloor = Number(button.dataset.index);
    renderModal();
  } else if (action === "runner-add-gift") {
    modal = { type: "gift", scope: "runtime", query: "", keyword: "", limit: 120, returnTo: { type: "runner" } };
    renderModal();
  } else if (action === "runner-enhance") {
    const plan = selectedPlan();
    const id = button.dataset.id;
    const current = Number(plan.giftEnhancements[id]) || 0;
    plan.giftEnhancements[id] = Math.max(0, Math.min(2, current + Number(button.dataset.delta)));
    touchPlan(plan);
    saveState();
    renderModal();
  } else if (action === "runner-remove-gift") {
    const plan = selectedPlan();
    plan.acquiredGiftIds = plan.acquiredGiftIds.filter((id) => id !== button.dataset.id);
    delete plan.giftEnhancements[button.dataset.id];
    touchPlan(plan);
    saveState();
    renderModal();
  } else if (action === "runner-choose-actual-pack") {
    modal = { type: "theme", scope: "runtime", floorIndex: ui.runnerFloor, query: "", keyword: "", limit: 120, returnTo: { type: "runner" } };
    renderModal();
  } else if (action === "runner-clear-actual-pack") {
    const plan = selectedPlan();
    plan.floors[ui.runnerFloor].actualPackId = "";
    touchPlan(plan);
    saveState();
    renderModal();
  } else if (action === "modal-owned") {
    modal.ownedOnly = !modal.ownedOnly;
    modal.limit = 120;
    renderModal();
  } else if (action === "modal-keyword-chip") {
    modal.keyword = modal.keyword === button.dataset.keyword ? "" : button.dataset.keyword;
    modal.limit = 120;
    renderModal();
  } else if (action === "modal-reset-filters") {
    modal.query = "";
    modal.keyword = "";
    modal.category = "";
    modal.season = "";
    modal.affinity = "";
    modal.ownedOnly = false;
    modal.limit = 120;
    renderModal();
  } else if (action === "modal-more") {
    modal.limit = (modal.limit ?? 120) + 120;
    renderModal();
  } else if (action === "reset-runner") {
    resetRunner();
  }
});

app.addEventListener("input", handleLiveInput);
modalRoot.addEventListener("input", handleLiveInput);

function handleLiveInput(event) {
  const runnerField = event.target.dataset.runnerField;
  if (runnerField) {
    const plan = selectedPlan();
    if (!plan) return;
    plan[runnerField] = runnerField === "runnerCurrency" ? Math.max(0, Number(event.target.value) || 0) : event.target.value;
    touchPlan(plan);
    saveState();
    return;
  }

  const runnerFloorField = event.target.dataset.runnerFloorField;
  if (runnerFloorField) {
    const plan = selectedPlan();
    if (!plan) return;
    plan.floors[ui.runnerFloor][runnerFloorField] = event.target.value;
    touchPlan(plan);
    saveState();
    return;
  }

  const deckField = event.target.dataset.deckField;
  if (deckField) {
    const deck = selectedDeck();
    deck[deckField] = deckField === "tags" ? parseTags(event.target.value) : event.target.value;
    touchDeck(deck);
    saveState();
    return;
  }

  const planField = event.target.dataset.planField;
  if (planField) {
    const plan = selectedPlan();
    if (!plan) return;
    if (planField === "runMode") {
      plan.runMode = event.target.value;
      plan.difficulty = runModeById(plan.runMode).difficulty;
      ui.floor = Math.min(ui.floor, planFloorCount(plan) - 1);
    } else {
      plan[planField] = event.target.value;
    }
    touchPlan(plan);
    saveState();
    return;
  }

  const floorField = event.target.dataset.floorField;
  if (floorField) {
    const plan = selectedPlan();
    if (!plan) return;
    const floor = plan.floors[ui.floor];
    floor[floorField] = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    if (floorField === "targetPackId") floor.targetPack = themePackById(event.target.value)?.name ?? "";
    touchPlan(plan);
    saveState();
    return;
  }

  const type = event.target.dataset.live;
  if (!type || event.isComposing || event.inputType === "insertCompositionText") return;
  if (type === "deck-search") {
    ui.deckSearch = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const input = document.querySelector('[data-live="deck-search"]');
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  } else if (type === "identity-search") {
    ui.identitySearch = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const input = document.querySelector('[data-live="identity-search"]');
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  } else if (type === "identity-keyword") {
    ui.identityKeyword = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const input = document.querySelector('[data-live="identity-keyword"]');
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  } else if (type === "catalog-search") {
    ui.catalogSearch = event.target.value;
    ui.catalogLimit = 60;
    const cursor = event.target.selectionStart;
    render();
    const input = document.querySelector('[data-live="catalog-search"]');
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  } else if (type === "modal-query") {
    modal.query = event.target.value;
    modal.limit = 120;
    const cursor = event.target.selectionStart;
    renderModal();
    const input = modalRoot.querySelector('[data-live="modal-query"]');
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  } else if (type === "modal-keyword") {
    modal.keyword = event.target.value;
    modal.limit = 120;
    const cursor = event.target.selectionStart;
    renderModal();
    const input = modalRoot.querySelector('[data-live="modal-keyword"]');
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  }
}

app.addEventListener("change", (event) => {
  const catalogFilter = event.target.dataset.catalogFilter;
  if (catalogFilter) {
    if (catalogFilter === "sinner") ui.catalogSinner = event.target.value;
    if (catalogFilter === "category") ui.catalogCategory = event.target.value;
    ui.catalogLimit = 60;
    render();
    return;
  }

  if (event.target.dataset.planSelect !== undefined) {
    const deck = selectedDeck();
    if (deck.planIds.includes(event.target.value)) {
      deck.selectedPlanId = event.target.value;
      ui.floor = 0;
      touchDeck(deck);
      saveState();
      render();
    }
    return;
  }

  const deckField = event.target.dataset.deckField;
  if (deckField) {
    const deck = selectedDeck();
    deck[deckField] = deckField === "tags" ? parseTags(event.target.value) : event.target.value;
    touchDeck(deck);
    saveState();
    render();
    return;
  }

  const planField = event.target.dataset.planField;
  if (planField) {
    const plan = selectedPlan();
    if (planField === "runMode") {
      plan.runMode = event.target.value;
      plan.difficulty = runModeById(plan.runMode).difficulty;
      ui.floor = Math.min(ui.floor, planFloorCount(plan) - 1);
    } else {
      plan[planField] = event.target.value;
    }
    touchPlan(plan);
    saveState();
    render();
    return;
  }

  const floorField = event.target.dataset.floorField;
  if (floorField) {
    const plan = selectedPlan();
    const floor = plan.floors[ui.floor];
    floor[floorField] = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    if (floorField === "targetPackId") floor.targetPack = themePackById(event.target.value)?.name ?? "";
    touchPlan(plan);
    saveState();
    render();
  }
});

modalRoot.addEventListener("change", (event) => {
  const modalFilter = event.target.dataset.modalFilter;
  if (modalFilter && modal) {
    modal[modalFilter] = event.target.value;
    modal.limit = 120;
    renderModal();
    return;
  }
  const plan = selectedPlan();
  if (!plan) return;
  if (event.target.dataset.runnerStep) {
    const id = event.target.dataset.runnerStep;
    plan.completedStepIds = event.target.checked
      ? [...new Set([...plan.completedStepIds, id])]
      : plan.completedStepIds.filter((value) => value !== id);
    touchPlan(plan);
    saveState();
    renderModal();
  } else if (event.target.dataset.runnerGift) {
    const id = event.target.dataset.runnerGift;
    plan.acquiredGiftIds = event.target.checked
      ? [...new Set([...plan.acquiredGiftIds, id])]
      : plan.acquiredGiftIds.filter((value) => value !== id);
    if (event.target.checked) plan.giftEnhancements[id] ??= 0;
    else delete plan.giftEnhancements[id];
    touchPlan(plan);
    saveState();
    renderModal();
  } else if (event.target.dataset.runnerFloor !== undefined) {
    plan.floors[Number(event.target.dataset.runnerFloor)].complete = event.target.checked;
    touchPlan(plan);
    saveState();
    renderModal();
  }
});

app.addEventListener("submit", async (event) => {
  const form = event.target.closest("[data-catalog-form]");
  if (!form) return;
  event.preventDefault();
  const type = form.dataset.catalogForm;
  const data = new FormData(form);
  const file = data.get("image");
  let imageId = null;

  try {
    if (file instanceof File && file.size) {
      const shape = type === "identity" ? "portrait" : type === "theme" ? "theme" : "square";
      const blob = await prepareImage(file, shape);
      imageId = await putMedia(blob);
    }

    const common = {
      id: uid(type),
      name: String(data.get("name") ?? "").trim(),
      keywords: type === "theme" ? [] : parseTags(data.get("keywords") ?? ""),
      effectTags: type === "theme" ? [] : parseTags(data.get("effectTags") ?? ""),
      gameId: type === "theme" ? null : Number(data.get("gameId")) || null,
      imageId,
      builtIn: false,
    };
    if (!common.name) throw new Error("이름을 입력해 주세요.");
    if (common.gameId && gameIdItem(type, common.gameId)) {
      throw new Error(`게임 ID ${common.gameId}는 이미 등록되어 있습니다.`);
    }

    if (type === "identity") {
      state.catalog.identities.push({
        ...common,
        sinnerId: String(data.get("sinnerId")),
        grade: String(data.get("grade")),
        resources: Object.fromEntries(
          AFFINITIES.map((affinity) => [affinity.id, Number(data.get(`resource-${affinity.id}`) ?? 0)]),
        ),
      });
    } else if (type === "ego") {
      state.catalog.egos.push({
        ...common,
        sinnerId: String(data.get("sinnerId")),
        rank: String(data.get("rank")),
      });
    } else if (type === "gift") {
      state.catalog.gifts.push({
        ...common,
        tier: String(data.get("tier")),
        acquisition: String(data.get("acquisition") ?? "").trim(),
        effects: String(data.get("effect") ?? "").trim()
          ? [{ upgrade: 0, name: common.name, description: String(data.get("effect")).trim() }]
          : [],
      });
    } else {
      const themeType = String(data.get("themeType") ?? "standard");
      state.catalog.themePacks.push({
        ...common,
        info: String(data.get("info") ?? "").trim(),
        normalFloors: parseFloorList(data.get("normalFloors") ?? "", 5),
        hardFloors: parseFloorList(data.get("hardFloors") ?? "", 10),
        extremeFloors: parseFloorList(data.get("extremeFloors") ?? "", 15).filter((floor) => floor >= 11),
        length: String(data.get("length") ?? "").trim(),
        bosses: parseTags(data.get("bosses") ?? ""),
        giftIds: [],
        giftNames: [],
        hidden: themeType === "hidden",
        extremeOnly: themeType === "extreme",
        observable: true,
      });
    }
    saveState(`${common.name} 데이터를 추가했습니다.`);
    render();
  } catch (error) {
    if (imageId) await deleteMedia(imageId);
    console.error(error);
    toast(error.message || "데이터를 추가하지 못했습니다.", true);
  }
});

importInput.addEventListener("change", async () => {
  const file = importInput.files?.[0];
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    const incomingState = backup.appState ?? backup;
    if (!Array.isArray(incomingState.decks) || !incomingState.catalog) {
      throw new Error("Limbus Local 백업 파일 형식이 아닙니다.");
    }
    if (Array.isArray(backup.media)) {
      await clearMedia();
      for (const item of backup.media) {
        const blob = await (await fetch(item.data)).blob();
        await putMedia(blob, item.id);
      }
    }
    state = normalizeState(incomingState);
    saveState("백업을 복원했습니다.");
    ui.tab = "deck";
    modal = null;
    render();
  } catch (error) {
    console.error(error);
    toast(error.message || "백업을 복원하지 못했습니다.", true);
  } finally {
    importInput.value = "";
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modal) {
    modal = modal.returnTo ?? null;
    renderModal();
  }
  if (event.key === "Enter" && event.target.id === "new-step-text") {
    event.preventDefault();
    addPlanStep();
  }
});

function deleteDeck(id) {
  if (state.decks.length === 1) return;
  const deck = state.decks.find((item) => item.id === id);
  if (!deck || !confirm(`'${deck.name}' 덱을 삭제할까요?`)) return;
  const planIds = new Set(deck.planIds ?? []);
  state.plans = state.plans.filter((plan) => !planIds.has(plan.id));
  state.decks = state.decks.filter((item) => item.id !== id);
  if (state.selectedDeckId === id) state.selectedDeckId = state.decks[0].id;
  saveState("덱을 삭제했습니다.");
  render();
}

function removeGiftFromPlan(dataset) {
  const plan = selectedPlan();
  if (dataset.scope === "start") {
    plan.startGiftIds = plan.startGiftIds.filter((id) => id !== dataset.id);
  } else if (dataset.scope === "observation") {
    plan.observationGiftIds = (plan.observationGiftIds ?? []).filter((id) => id !== dataset.id);
  } else {
    const floor = plan.floors[Number(dataset.floorIndex)];
    floor.targetGiftIds = floor.targetGiftIds.filter((id) => id !== dataset.id);
  }
  touchPlan(plan);
  saveState();
  render();
}

function addGiftToPlan(id) {
  const plan = selectedPlan();
  const returnToRunner = modal.scope === "runtime";
  if (modal.scope === "start") {
    const keyword = plan.startGiftKeyword;
    const candidateIds = new Set(startKeywordGiftCandidates(catalogItems("gift"), keyword).map((gift) => gift.id));
    if (!keyword || !candidateIds.has(id)) {
      toast("현재 시작 키워드에서 선택 가능한 기프트가 아닙니다.", true);
      return;
    }
    if (plan.startGiftIds.length >= START_GIFT_LIMITS.keyword || planStartGiftIds(plan).length >= START_GIFT_LIMITS.total) {
      toast("키워드 시작 기프트는 최대 3개, 전체 시작 준비는 최대 6개까지입니다.", true);
      return;
    }
    if (!plan.startGiftIds.includes(id)) plan.startGiftIds.push(id);
  } else if (modal.scope === "observation") {
    const candidateIds = new Set(observationGiftCandidates(catalogItems("gift")).map((gift) => gift.id));
    if (!candidateIds.has(id)) {
      toast("관측으로 선택 가능한 기프트가 아닙니다.", true);
      return;
    }
    plan.observationGiftIds ??= [];
    if (plan.observationGiftIds.length >= START_GIFT_LIMITS.observation || planStartGiftIds(plan).length >= START_GIFT_LIMITS.total) {
      toast("관측 기프트는 최대 3개, 전체 시작 준비는 최대 6개까지입니다.", true);
      return;
    }
    if (!planStartGiftIds(plan).includes(id)) plan.observationGiftIds.push(id);
  } else if (modal.scope === "runtime") {
    if (!plan.acquiredGiftIds.includes(id)) plan.acquiredGiftIds.push(id);
    plan.giftEnhancements[id] ??= 0;
  } else {
    const floor = plan.floors[Number(modal.floorIndex)];
    const packs = plannedPacksForFloor(plan, floor);
    const candidateIds = new Set(packs.flatMap(themeGiftCandidateIds));
    if (!packs.length || !candidateIds.has(id)) {
      toast(packs.length ? "현재 후보 팩에서 등장하는 기프트가 아닙니다." : "이 층의 팩 계획을 먼저 설정해 주세요.", true);
      return;
    }
    if (!floor.targetGiftIds.includes(id)) floor.targetGiftIds.push(id);
  }
  touchPlan(plan);
  saveState();
  modal = returnToRunner ? { type: "runner" } : null;
  render();
}

function addPlanStep() {
  const input = document.querySelector("#new-step-text");
  const text = input?.value.trim();
  if (!text) {
    toast("추가할 내용을 입력해 주세요.", true);
    input?.focus();
    return;
  }
  const plan = selectedPlan();
  plan.steps.push({ id: uid("step"), text });
  touchPlan(plan);
  saveState();
  render();
}

function movePlanStep(id, direction) {
  const plan = selectedPlan();
  const index = plan.steps.findIndex((step) => step.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= plan.steps.length) return;
  [plan.steps[index], plan.steps[target]] = [plan.steps[target], plan.steps[index]];
  touchPlan(plan);
  saveState();
  render();
}

function deletePlanStep(id) {
  const plan = selectedPlan();
  plan.steps = plan.steps.filter((step) => step.id !== id);
  plan.completedStepIds = plan.completedStepIds.filter((value) => value !== id);
  touchPlan(plan);
  saveState();
  render();
}

async function deleteCatalogItem(type, id) {
  const collection = type === "identity"
    ? state.catalog.identities
    : type === "ego"
      ? state.catalog.egos
      : type === "gift"
        ? state.catalog.gifts
        : state.catalog.themePacks;
  const item = collection.find((entry) => entry.id === id);
  if (!item || item.builtIn || !confirm(`'${item.name}' 데이터를 삭제할까요?`)) return;

  if (type === "identity") {
    state.catalog.identities = collection.filter((entry) => entry.id !== id);
    for (const deck of state.decks) {
      for (const sinner of SINNERS) {
        if (deck.slots[sinner.id].identityId === id) {
          deck.slots[sinner.id].identityId = defaultIdentityId(sinner.id);
        }
      }
    }
  } else if (type === "ego") {
    state.catalog.egos = collection.filter((entry) => entry.id !== id);
    for (const deck of state.decks) {
      for (const sinner of SINNERS) {
        deck.slots[sinner.id].egoIds = deck.slots[sinner.id].egoIds.filter((egoId) => egoId !== id);
      }
    }
  } else if (type === "gift") {
    state.catalog.gifts = collection.filter((entry) => entry.id !== id);
    for (const plan of state.plans) {
      plan.startGiftIds = plan.startGiftIds.filter((giftId) => giftId !== id);
      plan.observationGiftIds = (plan.observationGiftIds ?? []).filter((giftId) => giftId !== id);
      for (const floor of plan.floors) {
        floor.targetGiftIds = floor.targetGiftIds.filter((giftId) => giftId !== id);
      }
    }
  } else {
    state.catalog.themePacks = collection.filter((entry) => entry.id !== id);
    for (const plan of state.plans) {
      for (const floor of plan.floors) {
        if (floor.targetPackId === id) {
          floor.targetPackId = "";
          floor.targetPack = "";
        }
      }
    }
  }
  if (item.imageId) await deleteMedia(item.imageId);
  saveState("데이터를 삭제했습니다.");
  render();
}

async function copyGameCode() {
  try {
    await navigator.clipboard.writeText(selectedDeck().gameCode);
    toast("게임 덱 코드를 복사했습니다.");
  } catch {
    toast("브라우저가 복사를 허용하지 않았습니다. 코드를 직접 선택해 주세요.", true);
  }
}

async function copyPlanCode() {
  const plan = selectedPlan();
  if (!plan) return;
  try {
    await navigator.clipboard.writeText(encodePlanCode(plan));
    toast("플랜 코드를 복사했습니다.");
  } catch {
    toast("브라우저가 복사를 허용하지 않았습니다. 코드를 직접 선택해 주세요.", true);
  }
}

function importPlanCode() {
  const code = prompt("불러올 플랜 코드를 붙여 넣으세요.")?.trim();
  if (!code) return;
  try {
    const payload = decodePlanCode(code);
    const deck = selectedDeck();
    const plan = createPlan(uniquePlanName(deck, payload.name), payload);
    attachPlan(deck, plan);
    touchDeck(deck);
    ui.floor = 0;
    saveState("플랜 코드를 불러왔습니다.");
    render();
  } catch (error) {
    console.error(error);
    toast(error.message || "플랜 코드를 읽지 못했습니다.", true);
  }
}

async function exportBackup() {
  try {
    const media = [];
    for (const entry of await getAllMedia()) {
      media.push({ id: entry.id, data: await blobToDataUrl(entry.blob) });
    }
    const backup = {
      format: "limbus-local-backup",
      version: 1,
      exportedAt: nowIso(),
      appState: state,
      media,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `limbus-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("전체 백업 파일을 만들었습니다.");
  } catch (error) {
    console.error(error);
    toast("백업 파일을 만들지 못했습니다.", true);
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolveRead, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolveRead(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function openMediaDb() {
  return new Promise((resolveOpen, reject) => {
    const request = indexedDB.open(MEDIA_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(MEDIA_STORE)) {
        request.result.createObjectStore(MEDIA_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolveOpen(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function mediaTransaction(mode, operation) {
  const db = await openMediaDb();
  return new Promise((resolveTransaction, reject) => {
    const transaction = db.transaction(MEDIA_STORE, mode);
    const store = transaction.objectStore(MEDIA_STORE);
    let result;
    try {
      result = operation(store);
    } catch (error) {
      db.close();
      reject(error);
      return;
    }
    transaction.oncomplete = () => {
      db.close();
      resolveTransaction(result?.result);
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
  });
}

async function putMedia(blob, existingId = null) {
  const id = existingId ?? uid("image");
  await mediaTransaction("readwrite", (store) => store.put({ id, blob }));
  return id;
}

function getMedia(id) {
  return mediaTransaction("readonly", (store) => store.get(id));
}

function getAllMedia() {
  return mediaTransaction("readonly", (store) => store.getAll());
}

async function deleteMedia(id) {
  const cached = mediaUrlCache.get(id);
  if (cached) URL.revokeObjectURL(cached);
  mediaUrlCache.delete(id);
  await mediaTransaction("readwrite", (store) => store.delete(id));
}

async function clearMedia() {
  for (const url of mediaUrlCache.values()) URL.revokeObjectURL(url);
  mediaUrlCache.clear();
  await mediaTransaction("readwrite", (store) => store.clear());
}

async function hydrateImages() {
  for (const image of document.querySelectorAll("img")) {
    if (image.dataset.errorBound) continue;
    image.dataset.errorBound = "true";
    const showFallback = () => {
      image.hidden = true;
      image.previousElementSibling?.removeAttribute("hidden");
    };
    image.addEventListener("error", showFallback, { once: true });
    if (image.complete && !image.naturalWidth) showFallback();
  }
  const images = [...document.querySelectorAll("img[data-image-id]")];
  await Promise.all(images.map(async (image) => {
    const id = image.dataset.imageId;
    let url = mediaUrlCache.get(id);
    if (!url) {
      const entry = await getMedia(id).catch(() => null);
      if (!entry?.blob) return;
      url = URL.createObjectURL(entry.blob);
      mediaUrlCache.set(id, url);
    }
    if (!image.isConnected) return;
    image.src = url;
    image.hidden = false;
    image.previousElementSibling?.setAttribute("hidden", "");
  }));
}

async function prepareImage(file, shape) {
  const source = await decodeImageSource(file);
  const target = shape === "portrait"
    ? { width: 480, height: 640 }
    : shape === "theme"
      ? { width: 640, height: 360 }
      : { width: 384, height: 384 };
  const sourceRatio = source.width / source.height;
  const targetRatio = target.width / target.height;
  let sourceWidth = source.width;
  let sourceHeight = source.height;
  let sourceX = 0;
  let sourceY = 0;

  if (sourceRatio > targetRatio) {
    sourceWidth = source.height * targetRatio;
    sourceX = (source.width - sourceWidth) / 2;
  } else {
    sourceHeight = source.width / targetRatio;
    sourceY = (source.height - sourceHeight) / 2;
  }

  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const context = canvas.getContext("2d", { alpha: false });
  context.fillStyle = "#181a1e";
  context.fillRect(0, 0, target.width, target.height);
  context.drawImage(source.image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, target.width, target.height);
  source.close();

  return new Promise((resolveBlob, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolveBlob(blob) : reject(new Error("이미지를 변환하지 못했습니다.")),
      "image/webp",
      0.86,
    );
  });
}

async function decodeImageSource(file) {
  try {
    const bitmap = await createImageBitmap(file);
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  } catch {
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      await new Promise((resolveImage, reject) => {
        image.onload = resolveImage;
        image.onerror = () => reject(new Error("지원하지 않는 이미지 파일입니다."));
        image.src = url;
      });
      return {
        image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
}

render();
