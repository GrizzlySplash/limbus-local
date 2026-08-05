import { decodeTeamCode, encodeTeamCode } from "./team-code.js";
import { RUN_MODES, activePlanFloors, availableThemePacks, createPlanFloors, planFloorCount, runModeById, runModeForPlan, themeGiftCandidateIds } from "./planner-rules.js";
import { decodePlanCode, encodePlanCode } from "./plan-code.js";

const STORAGE_KEY = "limbus-local-state-v1";
const MEDIA_DB = "limbus-local-media-v1";
const MEDIA_STORE = "images";
const INITIAL_DEPLOYMENT_LIMIT = 7;
const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost"]);
const CAN_UPDATE_CATALOG = LOCAL_HOSTNAMES.has(location.hostname);

async function loadBuiltInCatalog() {
  try {
    const response = await fetch("./data/catalog.json", { cache: "no-store" });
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
  catalogLimit: 100,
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
  return {
    id: uid("plan"),
    name,
    difficulty: runModeById(runMode).difficulty,
    runMode,
    notes: String(source.notes ?? ""),
    startGiftIds: Array.isArray(source.startGiftIds) ? [...new Set(source.startGiftIds)] : [],
    floors: createPlanFloors(Array.isArray(source.floors) ? source.floors : []),
    steps: Array.isArray(source.steps)
      ? source.steps.map((step) => ({ id: uid("step"), text: String(step.text ?? "").trim() })).filter((step) => step.text)
      : [],
    completedStepIds: [],
    acquiredGiftIds: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
}

function initialState() {
  const deck = createDeck("첫 번째 덱");
  return {
    version: 4,
    catalog: {
      identities: [],
      egos: [],
      gifts: [],
      themePacks: [],
    },
    owned: { identityIds: [], egoIds: [] },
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
    plan.notes = String(plan.notes ?? "");
    plan.startGiftIds = Array.isArray(plan.startGiftIds) ? plan.startGiftIds : [];
    plan.steps = Array.isArray(plan.steps) ? plan.steps : [];
    plan.completedStepIds = Array.isArray(plan.completedStepIds) ? plan.completedStepIds : [];
    plan.acquiredGiftIds = Array.isArray(plan.acquiredGiftIds) ? plan.acquiredGiftIds : [];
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
    version: 4,
    catalog: {
      identities,
      egos: incomingEgos.filter((item) => !item.builtIn),
      gifts: incomingGifts.filter((item) => !item.builtIn),
      themePacks: incomingThemePacks.filter((item) => !item.builtIn),
    },
    owned: {
      identityIds: Array.isArray(candidate.owned?.identityIds) ? candidate.owned.identityIds : [],
      egoIds: Array.isArray(candidate.owned?.egoIds) ? candidate.owned.egoIds : [],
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
  };
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] ?? ""}</svg>`;
}

function imageMarkup(imageId, alt, fallback, className, imagePath = "", imagePosition = "center") {
  let image = "";
  if (imageId) {
    image = `<img hidden data-image-id="${escapeHtml(imageId)}" alt="${escapeHtml(alt)}" style="object-position:${escapeHtml(imagePosition)}" />`;
  } else if (imagePath) {
    image = `<img src="${escapeHtml(imagePath)}" alt="${escapeHtml(alt)}" style="object-position:${escapeHtml(imagePosition)}" />`;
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
    <div class="app-shell">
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
          <div class="brand-subtitle">비공식 개인 덱 연구실</div>
        </div>
      </div>
      <nav class="main-nav" aria-label="주요 화면">
        ${navButton("deck", "덱 편성")}
        ${navButton("plan", "기프트 플랜")}
        ${navButton("catalog", "데이터 관리")}
      </nav>
      <div class="top-actions">
        <div class="local-status"><span class="status-dot"></span>이 컴퓨터에 저장</div>
        <button class="btn btn-quiet" data-action="export-backup" title="전체 백업 파일 만들기">${icon("download")}<span>백업</span></button>
        <button class="btn btn-quiet" data-action="import-backup" title="백업 파일 불러오기">${icon("upload")}<span>복원</span></button>
      </div>
    </header>
  `;
}

function navButton(tab, label) {
  return `<button class="nav-button${ui.tab === tab ? " active" : ""}" data-action="change-tab" data-tab="${tab}">${label}</button>`;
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
    </aside>
  `;
}

function renderDeckListItem(deck) {
  const meta = deck.tags?.length ? deck.tags.join(" · ") : "태그 없음";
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

function deckAnalysis(deck) {
  const activeEntries = orderedDeckSlots(deck).filter((entry) => entry.slot.enabled);
  const identities = activeEntries.map((entry) => identityById(entry.slot.identityId)).filter(Boolean);
  const keywordCounts = new Map();
  const attackCounts = new Map();
  for (const identity of identities) {
    for (const keyword of [...(identity.keywords ?? []), ...(identity.effectTags ?? [])]) {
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
  };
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

  return `
    <div class="page-header">
      <div>
        <h1>덱 편성</h1>
        <p>인격과 E.G.O를 고르고 게임 덱 코드와 운용 메모를 함께 보관합니다.</p>
      </div>
      <div class="page-actions">
        <button class="btn ${plan ? "btn-teal" : ""}" data-action="goto-plan">${plan ? "연결된 플랜 보기" : "기프트 플랜 만들기"}</button>
      </div>
    </div>

    <section class="panel">
      <div class="panel-head"><h2>덱 정보</h2><span class="muted small">입력 후 다른 곳을 누르면 자동 저장</span></div>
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
    </section>

    ${renderDeploymentOrder(deck)}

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
        <div class="analysis-block"><h3>핵심 키워드</h3><div class="metric-list">${analysis.keywordCounts.length ? analysis.keywordCounts.slice(0, 12).map(([name, count]) => `<span><strong>${escapeHtml(name)}</strong><b>${count}</b></span>`).join("") : '<span class="muted small">키워드 데이터 없음</span>'}</div></div>
        <div class="analysis-block"><h3>공격 스킬 매수</h3><div class="metric-list">${analysis.attackCounts.map(([name, count]) => `<span><strong>${escapeHtml(name)}</strong><b>${count}</b></span>`).join("")}</div></div>
        <div class="analysis-block"><h3>장착 E.G.O 총 비용</h3><div class="mini-affinity-list">${AFFINITIES.map((item) => `<span style="--affinity-color:${item.color}"><b>${item.name}</b>${analysis.egoCosts[item.id] ?? 0}</span>`).join("")}</div></div>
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
          <span class="identity-name">${escapeHtml(identity?.name ?? "인격 선택")}</span>
          <span class="identity-meta">${escapeHtml(keywords)}</span>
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

function renderPlanEditor(deck) {
  const plan = selectedPlan();
  const deckPlans = plansForDeck(deck);
  if (!plan) {
    return `
      <div class="page-header"><div><h1>기프트 플랜</h1><p>한 덱에 서로 다른 난이도와 운용법을 여러 개 보관할 수 있습니다.</p></div></div>
      <div class="empty-state"><div><h2>${escapeHtml(deck.name)}의 첫 플랜을 만드세요</h2><p>플랜 이름은 자동으로 붙습니다. 시작 기프트, 층별 테마팩과 목표 기프트, 실행 순서를 덱과 함께 보관합니다.</p><div class="button-row empty-actions"><button class="btn btn-primary" data-action="create-plan">${icon("plus")}새 플랜</button><button class="btn" data-action="import-plan-code">${icon("upload")}플랜 코드 불러오기</button></div></div></div>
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
  const selectedPackGiftIds = themeGiftCandidateIds(selectedPack);
  const selectedPackGiftSet = new Set(selectedPackGiftIds);
  const exclusiveGiftIds = selectedPack?.exclusiveGiftIds?.length ? selectedPack.exclusiveGiftIds : selectedPack?.giftIds ?? [];
  const incompatibleTargetGiftIds = selectedPack
    ? floor.targetGiftIds.filter((id) => !selectedPackGiftSet.has(id))
    : [];
  const remainingPackGiftCount = selectedPackGiftIds.filter((id) => !floor.targetGiftIds.includes(id)).length;
  const deploymentAnalysis = deckAnalysis(deck);
  const recommendations = recommendedGifts(deck, plan, selectedPack ? selectedPackGiftSet : null);
  return `
    <div class="page-header">
      <div><h1>기프트 플랜</h1><p><strong>${escapeHtml(deck.name)}</strong>에 플랜 ${deckPlans.length}개가 저장되어 있습니다.</p></div>
      <div class="page-actions"><button class="btn btn-teal" data-action="open-runner">${icon("play")}실행 모드</button></div>
    </div>

    <section class="plan-switcher" aria-label="플랜 선택 및 관리">
      <label class="field"><span>현재 플랜</span><select data-plan-select>${deckPlans.map((item) => `<option value="${item.id}" ${item.id === plan.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}</select></label>
      <div class="plan-switcher-actions">
        <button class="icon-button" data-action="create-plan" title="새 플랜">${icon("plus")}</button>
        <button class="icon-button" data-action="rename-plan" title="플랜 이름 바꾸기">${icon("edit")}</button>
        <button class="icon-button" data-action="duplicate-plan" title="플랜 복제">${icon("copy")}</button>
        <button class="icon-button danger" data-action="delete-plan" title="플랜 삭제">${icon("trash")}</button>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>플랜 정보</h2></div>
      <div class="panel-body form-grid">
        <label class="field field-4"><span>진행 모드</span><select data-plan-field="runMode">${RUN_MODES.map((mode) => `<option value="${mode.id}" ${runModeForPlan(plan) === mode.id ? "selected" : ""}>${escapeHtml(mode.label)}</option>`).join("")}</select></label>
        <div class="field field-8"><span>플랜 코드</span><div class="compact-code-row"><input data-plan-code readonly value="${escapeHtml(encodePlanCode(plan))}" aria-label="현재 플랜 코드" /><button class="icon-button" data-action="copy-plan-code" title="플랜 코드 복사">${icon("copy")}</button><button class="icon-button" data-action="import-plan-code" title="플랜 코드 불러오기">${icon("upload")}</button></div></div>
        <label class="field field-12"><span>전체 메모</span><textarea data-plan-field="notes" placeholder="이 플랜의 핵심 원칙과 주의점">${escapeHtml(plan.notes)}</textarea></label>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>시작 기프트</h2><button class="btn" data-action="choose-gift" data-scope="start">${icon("plus")}추가</button></div>
      <div class="panel-body">${renderGiftChips(plan.startGiftIds, "start")}</div>
    </section>

    <section class="panel recommendation-panel">
      <div class="panel-head"><h2>현재 덱과 맞는 기프트</h2><span class="muted small">출전 ${deploymentAnalysis.activeCount}명 기준 · 비출전 인격 제외</span></div>
      <div class="panel-body recommendation-list">
        ${recommendations.length ? recommendations.map(({ gift, matches }) => `
          <article class="recommendation-item">
            ${imageMarkup(gift.imageId, gift.name, gift.name.slice(0, 1), "recommendation-image", gift.imagePath)}
            <button class="recommendation-copy" data-action="view-gift" data-id="${gift.id}"><strong>${escapeHtml(gift.name)}</strong><span>${escapeHtml([gift.tier !== "-" ? `${gift.tier}등급` : "", ...matches].filter(Boolean).join(" · "))}</span></button>
            <button class="icon-button" data-action="add-recommended-gift" data-id="${gift.id}" data-floor-index="${ui.floor}" title="${selectedPack ? "현재 층 목표에 추가" : "테마팩을 먼저 선택하세요"}" ${selectedPack ? "" : "disabled"}>${icon("plus")}</button>
          </article>`).join("") : '<span class="muted small">현재 편성에서 공통 키워드를 찾지 못했습니다.</span>'}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head floor-panel-head">
        <h2>층별 계획</h2>
        <div class="segmented floor-tabs">${floors.map((item, index) => `<button class="${ui.floor === index ? "active" : ""}" data-action="select-floor" data-index="${index}">${item.floor}층</button>`).join("")}</div>
      </div>
      <div class="panel-body floor-editor">
        <div class="form-grid">
          <div class="field field-12"><span>목표 테마팩 · 이 층에서 등장 가능한 ${availablePacks.length}개</span><button class="theme-picker-button" data-action="choose-theme" data-floor-index="${ui.floor}">${selectedPack ? renderThemePackCard(selectedPack, "picker") : `<span class="theme-picker-empty">${icon("plus")}<strong>테마팩 선택</strong><small>이미지와 등장 조건을 함께 확인합니다.</small></span>`}</button>${selectedPack ? `<button class="btn btn-quiet theme-clear" data-action="clear-theme" data-floor-index="${ui.floor}">${icon("close")}선택 해제</button>` : ""}</div>
          <label class="field field-12"><span>층 메모</span><textarea data-floor-field="notes" placeholder="상점, 강화, 합성 계획 등">${escapeHtml(floor.notes)}</textarea></label>
        </div>
        ${selectedPack ? `
          <div class="theme-pack-summary">
            ${renderThemePackCard(selectedPack, "summary")}
            <p>${escapeHtml(selectedPack.bosses?.length ? `보스: ${selectedPack.bosses.join(" · ")}` : "보스 정보 없음")}</p>
            <div class="pack-exclusive-block"><h3>팩 전용 기프트 ${exclusiveGiftIds.length}개</h3><div class="gift-targets">${exclusiveGiftIds.length ? renderGiftChips(exclusiveGiftIds, "pack") : '<span class="muted small">별도의 전용 기프트가 없습니다.</span>'}</div></div>
            ${exclusiveGiftIds.length ? `<button class="btn" data-action="add-pack-gifts" data-pack-id="${selectedPack.id}" data-floor-index="${ui.floor}">${icon("plus")}전용 기프트를 목표에 추가</button>` : ""}
            <details class="pack-gift-pool" open><summary>등장 가능 기프트 ${selectedPackGiftIds.length}개</summary><div class="pack-gift-pool-content">${selectedPackGiftIds.length ? renderGiftChips(selectedPackGiftIds, "pack") : '<span class="muted small">등장 기프트 데이터가 없습니다.</span>'}</div></details>
          </div>` : ""}
        <div>
          <div class="field-label" style="margin-bottom:6px;">목표 기프트</div>
          <div class="gift-targets">
            ${renderGiftChips(floor.targetGiftIds, "floor", ui.floor)}
            ${incompatibleTargetGiftIds.length ? `<div class="pack-gift-warning"><strong>현재 테마팩에서 확인되지 않는 목표 ${incompatibleTargetGiftIds.length}개</strong><span>${escapeHtml(incompatibleTargetGiftIds.map((id) => giftById(id)?.name ?? id).join(" · "))}</span></div>` : ""}
            <button class="btn" style="margin-top:9px;" data-action="choose-gift" data-scope="floor" data-floor-index="${ui.floor}" ${selectedPack && remainingPackGiftCount ? "" : "disabled"}>${icon("plus")}${!selectedPack ? "테마팩을 먼저 선택" : remainingPackGiftCount ? "등장 기프트에서 목표 추가" : "후보 모두 추가됨"}</button>
            <div class="muted small" style="margin-top:6px;">선택한 테마팩에서 등장 가능한 기프트만 표시됩니다.</div>
          </div>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>획득 및 행동 순서</h2><span class="muted small">실행 모드에서 체크할 목록</span></div>
      <div class="panel-body">
        <div class="step-list">
          ${plan.steps.length ? plan.steps.map((step, index) => renderPlanStep(plan, step, index)).join("") : '<div class="muted small">아직 등록한 순서가 없습니다.</div>'}
        </div>
        <div class="add-step-row"><input id="new-step-text" placeholder="예: 2층 상점에서 충전 기프트 강화" /><button class="btn btn-primary" data-action="add-step">${icon("plus")}순서 추가</button></div>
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
  const keywordCounts = new Map(deckAnalysis(deck).keywordCounts);
  const floors = activePlanFloors(plan);
  const selected = new Set([
    ...(plan.startGiftIds ?? []),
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

function renderCatalogManager() {
  const typeLabels = { identity: "인격", ego: "E.G.O", gift: "기프트", theme: "테마팩" };
  const allItems = catalogItems(ui.catalogType);
  const items = allItems.filter((item) => {
    const query = ui.catalogSearch.trim().toLowerCase();
    const sinner = sinnerById(item.sinnerId)?.name ?? "";
    return [item.name, item.fullName, item.gameId, item.grade, item.rank, item.tier, sinner, item.affinity, item.archetype, item.info, item.length, ...(item.bosses ?? []), ...(item.normalFloors ?? []), ...(item.hardFloors ?? []), ...(item.extremeFloors ?? []), ...(item.keywords ?? []), ...(item.effectTags ?? []), ...(item.affiliation ?? [])]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(query);
  });
  const visibleItems = items.slice(0, ui.catalogLimit);
  const generatedAt = BUILT_IN_CATALOG.meta?.generatedAt
    ? new Date(BUILT_IN_CATALOG.meta.generatedAt).toLocaleString("ko-KR")
    : "도감 파일 없음";

  return `
    <div class="page-header">
      <div><h1>데이터 관리</h1><p>기본 도감을 검색하고, 보유 목록과 직접 만든 데이터를 관리합니다.</p></div>
      <div class="page-actions">${CAN_UPDATE_CATALOG
        ? `<button class="btn btn-teal" data-action="update-catalog" ${ui.updatingCatalog ? "disabled" : ""}>${icon("refresh")}${ui.updatingCatalog ? "갱신 중" : "최신 데이터 받기"}</button>`
        : '<span class="muted small">공개판은 사이트 업데이트 시 최신 도감이 반영됩니다.</span>'}</div>
    </div>
    <div class="catalog-status"><span>마지막 갱신 ${escapeHtml(generatedAt)}</span><span>인격 ${BUILT_IN_CATALOG.identities.length}</span><span>E.G.O ${BUILT_IN_CATALOG.egos.length}</span><span>현행 기프트 ${BUILT_IN_CATALOG.gifts.length}</span><span>테마팩 ${BUILT_IN_CATALOG.themePacks.length}</span></div>
    <div class="segmented" style="margin-bottom:16px;">
      ${Object.entries(typeLabels).map(([type, label]) => `<button class="${ui.catalogType === type ? "active" : ""}" data-action="catalog-type" data-type="${type}">${label}</button>`).join("")}
    </div>
    <div class="catalog-layout">
      <section class="panel">
        <div class="panel-head"><h2>${typeLabels[ui.catalogType]} 추가</h2></div>
        <div class="panel-body">${renderCatalogForm(ui.catalogType)}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>등록된 ${typeLabels[ui.catalogType]} ${items.length}</h2><span class="muted small">전체 ${allItems.length}</span></div>
        <div class="panel-body">
          <input data-live="catalog-search" value="${escapeHtml(ui.catalogSearch)}" placeholder="이름, 조건, 수감자, 키워드 검색" style="margin-bottom:12px;" />
          <div class="catalog-list">${visibleItems.length ? visibleItems.map((item) => renderCatalogRow(ui.catalogType, item)).join("") : '<div class="muted small">검색 결과가 없습니다.</div>'}</div>
          ${visibleItems.length < items.length ? `<button class="btn load-more" data-action="catalog-more">더 보기 (${items.length - visibleItems.length}개 남음)</button>` : ""}
        </div>
      </section>
    </div>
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
  return `
    <div class="catalog-row">
      ${imageMarkup(item.imageId, item.name, item.name.slice(0, 1), "catalog-image", item.imagePath, item.imagePosition)}
      <div class="catalog-copy"><div class="catalog-title">${escapeHtml(item.name)}</div><div class="catalog-meta">${escapeHtml(meta || "추가 정보 없음")}</div></div>
      <div class="catalog-actions">
        ${type === "identity" || type === "ego" ? `<button class="icon-button owned-button${isOwned(type, item.id) ? " active" : ""}" data-action="toggle-owned" data-type="${type}" data-id="${item.id}" title="보유 여부">${icon("star")}</button>` : ""}
        <button class="icon-button" data-action="view-${type}" data-id="${item.id}" title="상세 정보">${icon("info")}</button>
        <button class="icon-button danger" data-action="delete-catalog" data-type="${type}" data-id="${item.id}" title="데이터 삭제" ${item.builtIn ? "disabled" : ""}>${icon("trash")}</button>
      </div>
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
  const filteredItems = config.items.filter((item) => {
    const allTags = [...(item.keywords ?? []), ...(item.effectTags ?? [])];
    const text = [item.name, item.grade, item.rank, item.tier, item.info, themeConditions(item), ...(item.bosses ?? []), ...allTags].filter(Boolean).join(" ").toLowerCase();
    const ownedMatch = !modal.ownedOnly || isOwned(modal.type, item.id);
    return text.includes(query) && ownedMatch && (!keyword || allTags.some((value) => value.toLowerCase().includes(keyword)));
  });
  const items = filteredItems.slice(0, modal.limit ?? 120);

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(config.title)}" data-modal-panel>
        <div class="modal-head"><h2>${escapeHtml(config.title)}</h2><button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button></div>
        <div class="modal-filters">
          <input data-live="modal-query" value="${escapeHtml(modal.query ?? "")}" placeholder="이름 검색" autofocus />
          ${modal.type === "theme" ? "" : `<input data-live="modal-keyword" value="${escapeHtml(modal.keyword ?? "")}" placeholder="키워드 검색" />`}
          ${modal.type === "identity" || modal.type === "ego" ? `<button class="filter-toggle${modal.ownedOnly ? " active" : ""}" data-action="modal-owned">${icon("star")}보유만</button>` : ""}
        </div>
        <div class="choice-grid">
          ${items.length ? items.map((item) => renderChoiceCard(item, config.action)).join("") : `<div class="muted small">${escapeHtml(config.emptyMessage ?? "선택할 데이터가 없습니다. 데이터 관리에서 먼저 추가해 주세요.")}</div>`}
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
    const floor = activePlanFloors(plan)[Number(modal.floorIndex)]?.floor ?? 1;
    return {
      title: `${floor}층 테마팩 선택`,
      action: "select-theme",
      items: availableThemePacks(catalogItems("theme"), plan, floor).sort((a, b) => a.name.localeCompare(b.name, "ko")),
    };
  }
  if (modal.type === "gift" && modal.scope === "start") {
    const selected = new Set(selectedPlan()?.startGiftIds ?? []);
    return { title: "시작 기프트 선택", action: "select-gift", items: catalogItems("gift").filter((gift) => !selected.has(gift.id)) };
  }
  if (modal.type === "gift") {
    const plan = selectedPlan();
    const floor = plan?.floors[Number(modal.floorIndex)];
    const pack = themePackById(floor?.targetPackId)
      ?? catalogItems("theme").find((item) => item.name === floor?.targetPack)
      ?? null;
    const selected = new Set(floor?.targetGiftIds ?? []);
    const items = themeGiftCandidateIds(pack).map(giftById).filter((gift) => gift && !selected.has(gift.id));
    return {
      title: pack ? `${pack.name} · 등장 기프트` : "목표 기프트 선택",
      action: "select-gift",
      items,
      emptyMessage: pack ? "이 테마팩의 등장 기프트를 모두 목표에 추가했습니다." : "이 층의 테마팩을 먼저 선택해 주세요.",
    };
  }
  return { title: "기프트 선택", action: "select-gift", items: catalogItems("gift") };
}

function renderChoiceCard(item, action) {
  if (modal.type === "theme") {
    return `
      <button class="choice-card theme-choice-card" data-action="${action}" data-id="${item.id}">
        ${renderThemePackCard(item, "choice")}
      </button>
    `;
  }
  const meta = [item.grade ?? item.rank ?? item.tier, ...(item.keywords ?? []), ...(item.effectTags ?? [])].filter(Boolean).join(" · ");
  return `
    <button class="choice-card" data-action="${action}" data-id="${item.id}">
      ${imageMarkup(item.imageId, item.name, item.name.slice(0, 1), "choice-image", item.imagePath, item.imagePosition)}
      <span class="choice-copy"><span class="choice-title">${escapeHtml(item.name)}</span><span class="choice-meta">${escapeHtml(meta || "키워드 없음")}</span>${item.gameId ? `<span class="choice-id">ID ${escapeHtml(item.gameId)}</span>` : ""}</span>
    </button>
  `;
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
  const trackedGiftIds = uniqueStrings([...(plan.startGiftIds ?? []), ...floors.flatMap((item) => item.targetGiftIds ?? [])]);
  const total = plan.steps.length + floors.length + trackedGiftIds.length;
  const completed = plan.completedStepIds.length + floors.filter((item) => item.complete).length + trackedGiftIds.filter((id) => plan.acquiredGiftIds.includes(id)).length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  const floor = floors[ui.runnerFloor] ?? floors[0];
  const pack = themePackById(floor.targetPackId);

  return `
    <div class="modal-backdrop">
      <section class="modal runner-modal" role="dialog" aria-modal="true" aria-label="플랜 실행 모드" data-modal-panel>
        <div class="modal-head"><div><h2>${escapeHtml(plan.name)}</h2><div class="muted small">${escapeHtml(deck.name)} · ${escapeHtml(runModeById(runModeForPlan(plan)).label)}</div></div><div class="modal-head-actions"><button class="btn btn-quiet" data-action="reset-runner">진행 초기화</button><button class="icon-button" data-action="close-modal" title="닫기">${icon("close")}</button></div></div>
        <div class="runner-summary"><div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div><strong>${completed} / ${total}</strong></div>
        <div class="runner-content">
          <div class="runner-column">
            <h3>실행 순서</h3>
            ${plan.steps.length ? plan.steps.map((step, index) => {
              const checked = plan.completedStepIds.includes(step.id);
              return `<label class="runner-check${checked ? " checked" : ""}"><input type="checkbox" data-runner-step="${step.id}" ${checked ? "checked" : ""} /><span><strong>${index + 1}.</strong> ${escapeHtml(step.text)}</span></label>`;
            }).join("") : '<p class="muted small">등록한 실행 순서가 없습니다.</p>'}
            <h3 style="margin-top:20px;">목표 기프트 획득</h3>
            <div class="runner-gift-grid">${trackedGiftIds.length ? trackedGiftIds.map((id) => {
              const gift = giftById(id);
              const checked = plan.acquiredGiftIds.includes(id);
              return `<label class="runner-gift-card${checked ? " checked" : ""}"><input type="checkbox" data-runner-gift="${id}" ${checked ? "checked" : ""} /><span class="runner-gift-visual">${imageMarkup(gift?.imageId, gift?.name ?? id, (gift?.name ?? "?").slice(0, 1), "runner-gift-image", gift?.imagePath)}<strong>${escapeHtml(gift?.name ?? id)}</strong></span></label>`;
            }).join("") : '<p class="muted small">추적할 목표 기프트가 없습니다.</p>'}</div>
          </div>
          <div class="runner-column">
            <div class="segmented floor-tabs" style="margin-bottom:14px;">${floors.map((item, index) => `<button class="${ui.runnerFloor === index ? "active" : ""}" data-action="runner-floor" data-index="${index}">${item.floor}층</button>`).join("")}</div>
            <label class="runner-check${floor.complete ? " checked" : ""}"><input type="checkbox" data-runner-floor="${ui.runnerFloor}" ${floor.complete ? "checked" : ""} /><span><strong>${floor.floor}층 계획 완료</strong></span></label>
            <h3 style="margin-top:18px;">목표 테마 팩</h3>
            ${pack ? renderThemePackCard(pack, "runner") : `<p class="muted small">${escapeHtml(floor.targetPack || "등록하지 않음")}</p>`}
            ${pack?.bosses?.length ? `<div class="muted small">보스: ${escapeHtml(pack.bosses.join(" · "))}</div>` : ""}
            <h3>목표 기프트</h3>
            <div class="runner-target-grid">${floor.targetGiftIds.length ? floor.targetGiftIds.map(giftById).filter(Boolean).map((gift) => `<span class="runner-target-card">${imageMarkup(gift.imageId, gift.name, gift.name.slice(0, 1), "runner-target-image", gift.imagePath)}<span>${escapeHtml(gift.name)}</span></span>`).join("") : '<span class="muted small">등록하지 않음</span>'}</div>
            <h3 style="margin-top:18px;">층 메모</h3>
            <div class="runner-note">${escapeHtml(floor.notes || "메모 없음")}</div>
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
  if (!state.owned[key] || !id) return;
  const owned = state.owned[key].includes(id);
  state.owned[key] = owned ? state.owned[key].filter((value) => value !== id) : [...state.owned[key], id];
  saveState(owned ? "보유 표시를 해제했습니다." : "보유 목록에 표시했습니다.");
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
  const pack = themePackById(floor.targetPackId)
    ?? catalogItems("theme").find((item) => item.name === floor.targetPack)
    ?? null;
  if (!pack) {
    toast("이 층의 테마팩을 먼저 선택해 주세요.", true);
    return;
  }
  if (!themeGiftCandidateIds(pack).includes(id)) {
    toast(`${pack.name}에서 등장하는 기프트가 아닙니다.`, true);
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
  plan.floors.forEach((floor) => {
    floor.complete = false;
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
    ui.floor = Number(button.dataset.index);
    render();
  } else if (action === "choose-gift") {
    modal = {
      type: "gift",
      scope: button.dataset.scope,
      floorIndex: button.dataset.floorIndex,
      query: "",
      keyword: "",
    };
    renderModal();
  } else if (action === "choose-theme") {
    modal = { type: "theme", floorIndex: Number(button.dataset.floorIndex), query: "", keyword: "", limit: 120 };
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
    ui.runnerFloor = 0;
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
    ui.catalogLimit = 100;
    render();
  } else if (action === "catalog-more") {
    ui.catalogLimit += 100;
    render();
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
    modal = null;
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
      floor.targetPackId = pack.id;
      floor.targetPack = pack.name;
      touchPlan(plan);
      saveState();
      modal = null;
      render();
    }
  } else if (action === "runner-floor") {
    ui.runnerFloor = Number(button.dataset.index);
    renderModal();
  } else if (action === "modal-owned") {
    modal.ownedOnly = !modal.ownedOnly;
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
    floor[floorField] = event.target.value;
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
    ui.catalogLimit = 100;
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
    floor[floorField] = event.target.value;
    if (floorField === "targetPackId") floor.targetPack = themePackById(event.target.value)?.name ?? "";
    touchPlan(plan);
    saveState();
    render();
  }
});

modalRoot.addEventListener("change", (event) => {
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
    modal = null;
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
  if (modal.scope === "start") {
    if (!plan.startGiftIds.includes(id)) plan.startGiftIds.push(id);
  } else {
    const floor = plan.floors[Number(modal.floorIndex)];
    const pack = themePackById(floor.targetPackId)
      ?? catalogItems("theme").find((item) => item.name === floor.targetPack)
      ?? null;
    if (!pack || !themeGiftCandidateIds(pack).includes(id)) {
      toast(pack ? `${pack.name}에서 등장하는 기프트가 아닙니다.` : "이 층의 테마팩을 먼저 선택해 주세요.", true);
      return;
    }
    if (!floor.targetGiftIds.includes(id)) floor.targetGiftIds.push(id);
  }
  touchPlan(plan);
  saveState();
  modal = null;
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
