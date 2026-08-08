export const RUN_MODES = [
  { id: "NORMAL", label: "NORMAL", difficulty: "NORMAL", floorCount: 5 },
  { id: "HARD", label: "HARD", difficulty: "HARD", floorCount: 5 },
  { id: "PARALLEL", label: "HARD · 평행중첩", difficulty: "HARD", floorCount: 10 },
  { id: "EXTREME", label: "EXTREME", difficulty: "EXTREME", floorCount: 15 },
];

export const MAX_PLAN_FLOORS = 15;

export const START_GIFT_LIMITS = {
  keyword: 3,
  observation: 3,
  total: 6,
};

export const START_GIFT_KEYWORDS = ["화상", "출혈", "진동", "파열", "침잠", "호흡", "충전"];
export const OBSERVATION_GIFT_TIERS = ["I", "II", "III"];
export const ADAPTIVE_PACK_FLOORS = [5, 6, 7, 8, 9, 10];

export function runModeById(id) {
  return RUN_MODES.find((mode) => mode.id === id) ?? RUN_MODES[1];
}

export function runModeForPlan(plan) {
  if (RUN_MODES.some((mode) => mode.id === plan?.runMode)) return plan.runMode;
  if (plan?.difficulty === "EXTREME") return "EXTREME";
  return plan?.difficulty === "NORMAL" ? "NORMAL" : "HARD";
}

export function planFloorCount(plan) {
  return runModeById(runModeForPlan(plan)).floorCount;
}

export function createPlanFloors(incoming = []) {
  return Array.from({ length: MAX_PLAN_FLOORS }, (_, index) => {
    const source = incoming[index] ?? {};
    return {
      floor: index + 1,
      targetPackId: String(source.targetPackId ?? ""),
      targetPack: String(source.targetPack ?? ""),
      useObservation: source.useObservation === true,
      priorityPackIds: Array.isArray(source.priorityPackIds) ? [...new Set(source.priorityPackIds.filter(Boolean))].slice(0, 3) : [],
      avoidPackIds: Array.isArray(source.avoidPackIds) ? [...new Set(source.avoidPackIds.filter(Boolean))].slice(0, 3) : [],
      notes: String(source.notes ?? ""),
      targetGiftIds: Array.isArray(source.targetGiftIds) ? source.targetGiftIds : [],
      complete: source.complete === true,
      actualPackId: String(source.actualPackId ?? ""),
      runtimeNotes: String(source.runtimeNotes ?? ""),
    };
  });
}

export function activePlanFloors(plan) {
  return (plan?.floors ?? []).slice(0, planFloorCount(plan));
}

export function isAdaptiveFloor(plan, floorNumber) {
  const mode = runModeForPlan(plan);
  const floor = Number(floorNumber);
  return (mode === "PARALLEL" || mode === "EXTREME") && ADAPTIVE_PACK_FLOORS.includes(floor);
}

export function floorPlanState(plan, floor) {
  if (!floor) return "empty";
  const hasTargets = Array.isArray(floor.targetGiftIds) && floor.targetGiftIds.length > 0;
  const hasNotes = Boolean(String(floor.notes ?? "").trim());
  if (isAdaptiveFloor(plan, floor.floor)) {
    const hasRoute = floor.useObservation
      ? Boolean(floor.targetPackId)
      : Array.isArray(floor.priorityPackIds) && floor.priorityPackIds.length > 0;
    if (hasRoute && (hasTargets || hasNotes)) return "ready";
    return hasRoute || hasTargets || hasNotes || floor.avoidPackIds?.length ? "partial" : "empty";
  }
  if (floor.targetPackId && (hasTargets || hasNotes)) return "ready";
  return floor.targetPackId || hasTargets || hasNotes ? "partial" : "empty";
}

function isObservableThemePack(pack) {
  const normalizedName = String(pack?.name ?? "").normalize("NFKC").replaceAll(/[^0-9A-Za-z가-힣]/g, "").toLowerCase();
  return pack?.observable !== false && normalizedName !== "뽕황";
}

export function availableThemePacks(themePacks, plan, floorNumber) {
  const mode = runModeForPlan(plan);
  const floor = Number(floorNumber);
  return themePacks.filter((pack) => {
    if (!isObservableThemePack(pack)) return false;
    if (mode === "NORMAL") return pack.normalFloors?.includes(floor);
    if (mode === "HARD") return pack.hardFloors?.includes(floor);
    if ((mode === "PARALLEL" || mode === "EXTREME") && ADAPTIVE_PACK_FLOORS.includes(floor)) {
      return ADAPTIVE_PACK_FLOORS.some((candidateFloor) => pack.hardFloors?.includes(candidateFloor));
    }
    if (mode === "PARALLEL" || floor <= 10) return pack.hardFloors?.includes(floor);
    return pack.extremeFloors?.includes(floor);
  });
}

export function themeGiftCandidateIds(pack) {
  const ids = pack?.availableGiftIds?.length ? pack.availableGiftIds : pack?.giftIds ?? [];
  return [...new Set(ids.filter(Boolean))];
}

export function isObservationGiftCandidate(gift) {
  if (!OBSERVATION_GIFT_TIERS.includes(gift?.tier)) return false;
  if ((gift?.recipe ?? []).length || (gift?.effectTags ?? []).includes("합성")) return false;
  if (String(gift?.name ?? "").includes("잔영")) return false;
  const curseText = [gift?.name, gift?.archetype, gift?.acquisition, ...(gift?.keywords ?? []), ...(gift?.effectTags ?? [])].filter(Boolean).join(" ");
  return !curseText.includes("저주");
}

function isStartKeywordGiftCandidate(gift) {
  return gift?.availability === "general" && gift?.tier !== "-";
}

export function startGiftKeywordForGift(gift) {
  const tags = [gift?.archetype, ...(gift?.keywords ?? [])].filter(Boolean);
  return START_GIFT_KEYWORDS.find((keyword) => tags.includes(keyword)) ?? tags[0] ?? "";
}

export function startKeywordGiftCandidates(gifts, keyword) {
  if (!keyword) return [];
  return gifts.filter((gift) => isStartKeywordGiftCandidate(gift)
    && [gift.archetype, ...(gift.keywords ?? [])].filter(Boolean).includes(keyword));
}

export function observationGiftCandidates(gifts) {
  return gifts.filter(isObservationGiftCandidate);
}

export function planStartGiftIds(plan) {
  return [...new Set([
    ...(Array.isArray(plan?.startGiftIds) ? plan.startGiftIds : []),
    ...(Array.isArray(plan?.observationGiftIds) ? plan.observationGiftIds : []),
  ].filter(Boolean))].slice(0, START_GIFT_LIMITS.total);
}
