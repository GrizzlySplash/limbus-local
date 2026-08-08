export const PLAN_CODE_PREFIX = "LLP1.";

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64ToBytes(value) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function planPayload(plan) {
  return {
    format: "limbus-local-plan",
    version: 1,
    name: String(plan?.name ?? "가져온 플랜"),
    runMode: String(plan?.runMode ?? "HARD"),
    objective: String(plan?.objective ?? ""),
    notes: String(plan?.notes ?? ""),
    observationNotes: String(plan?.observationNotes ?? ""),
    skillReplacement: String(plan?.skillReplacement ?? ""),
    closingNotes: String(plan?.closingNotes ?? ""),
    startGiftIds: Array.isArray(plan?.startGiftIds) ? plan.startGiftIds : [],
    observationGiftIds: Array.isArray(plan?.observationGiftIds) ? plan.observationGiftIds : [],
    startGiftKeyword: String(plan?.startGiftKeyword ?? ""),
    floors: Array.isArray(plan?.floors) ? plan.floors.map((floor, index) => ({
      floor: index + 1,
      targetPackId: String(floor?.targetPackId ?? ""),
      targetPack: String(floor?.targetPack ?? ""),
      useObservation: floor?.useObservation === true,
      priorityPackIds: Array.isArray(floor?.priorityPackIds) ? floor.priorityPackIds : [],
      avoidPackIds: Array.isArray(floor?.avoidPackIds) ? floor.avoidPackIds : [],
      notes: String(floor?.notes ?? ""),
      targetGiftIds: Array.isArray(floor?.targetGiftIds) ? floor.targetGiftIds : [],
    })) : [],
    steps: Array.isArray(plan?.steps) ? plan.steps.map((step) => ({ text: String(step?.text ?? "") })).filter((step) => step.text) : [],
  };
}

export function encodePlanCode(plan) {
  return `${PLAN_CODE_PREFIX}${bytesToBase64(new TextEncoder().encode(JSON.stringify(planPayload(plan))))}`;
}

export function decodePlanCode(code) {
  const value = String(code ?? "").trim();
  if (!value.startsWith(PLAN_CODE_PREFIX)) throw new Error("Limbus Local 플랜 코드가 아닙니다.");
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(base64ToBytes(value.slice(PLAN_CODE_PREFIX.length))));
  } catch {
    throw new Error("플랜 코드를 읽지 못했습니다.");
  }
  if (payload?.format !== "limbus-local-plan" || !Array.isArray(payload.floors)) {
    throw new Error("플랜 코드의 형식이 올바르지 않습니다.");
  }
  return planPayload(payload);
}
