export const RUN_MODES = [
  { id: "NORMAL", label: "NORMAL", difficulty: "NORMAL", floorCount: 5 },
  { id: "HARD", label: "HARD", difficulty: "HARD", floorCount: 5 },
  { id: "PARALLEL", label: "HARD · 평행중첩", difficulty: "HARD", floorCount: 10 },
  { id: "EXTREME", label: "EXTREME", difficulty: "EXTREME", floorCount: 15 },
];

export const MAX_PLAN_FLOORS = 15;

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
      notes: String(source.notes ?? ""),
      targetGiftIds: Array.isArray(source.targetGiftIds) ? source.targetGiftIds : [],
      complete: source.complete === true,
    };
  });
}

export function activePlanFloors(plan) {
  return (plan?.floors ?? []).slice(0, planFloorCount(plan));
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
    if ((mode === "PARALLEL" || mode === "EXTREME") && floor >= 6 && floor <= 10) {
      return pack.hardFloors?.includes(floor) || pack.hardFloors?.includes(5);
    }
    if (mode === "PARALLEL" || floor <= 10) return pack.hardFloors?.includes(floor);
    return pack.extremeFloors?.includes(floor);
  });
}

export function themeGiftCandidateIds(pack) {
  const ids = pack?.availableGiftIds?.length ? pack.availableGiftIds : pack?.giftIds ?? [];
  return [...new Set(ids.filter(Boolean))];
}
