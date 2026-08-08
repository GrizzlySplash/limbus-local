import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeTeamCode, encodeTeamCode, TEAM_CODE_SAMPLE } from "../team-code.js";
import { decodePlanCode, encodePlanCode, PLAN_CODE_PREFIX } from "../plan-code.js";
import { ADAPTIVE_PACK_FLOORS, OBSERVATION_GIFT_TIERS, START_GIFT_LIMITS, activePlanFloors, availableThemePacks, createPlanFloors, floorPlanState, isAdaptiveFloor, observationGiftCandidates, planFloorCount, planStartGiftIds, startKeywordGiftCandidates, themeGiftCandidateIds } from "../planner-rules.js";
import { APP_RELEASE } from "../release-notes.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(await readFile(path.join(root, "data", "catalog.json"), "utf8"));
const indexHtml = await readFile(path.join(root, "index.html"), "utf8");
const appSource = await readFile(path.join(root, "app.js"), "utf8");

assert.equal(catalog.identities.length, 184, "인격 수가 예상과 다릅니다.");
assert.equal(catalog.egos.length, 109, "E.G.O 수가 예상과 다릅니다.");
assert.equal(catalog.gifts.length, 441, "현행 거울 던전 기프트 수가 예상과 다릅니다.");
assert.ok(catalog.themePacks.length >= 90, "현재 거울 던전 테마팩이 충분히 등록되지 않았습니다.");

for (const [name, items] of Object.entries({ identities: catalog.identities, egos: catalog.egos, gifts: catalog.gifts })) {
  assert.equal(new Set(items.map((item) => item.id)).size, items.length, `${name} 내부 ID가 중복되었습니다.`);
  assert.equal(new Set(items.map((item) => String(item.gameId))).size, items.length, `${name} 게임 ID가 중복되었습니다.`);
}

assert.equal(new Set(catalog.identities.map((item) => item.sinnerId)).size, 12, "12명 수감자의 인격이 모두 필요합니다.");
assert.ok(catalog.identities.every((item) => item.gameId && item.name && item.sinnerId), "인격 기본 정보가 비어 있습니다.");
assert.ok(catalog.identities.every((item) => item.skills?.length >= 3), "공격 스킬이 비어 있는 인격이 있습니다.");
assert.ok(catalog.egos.every((item) => item.gameId && item.name && item.rank), "E.G.O 기본 정보가 비어 있습니다.");
assert.ok(catalog.gifts.every((item) => item.gameId && item.name), "기프트 기본 정보가 비어 있습니다.");
assert.equal(catalog.gifts.filter((item) => item.availability === "general").length, 216);
assert.equal(catalog.gifts.filter((item) => item.availability === "themed").length, 211);
assert.equal(catalog.gifts.filter((item) => item.availability === "extreme").length, 14);

const latestIdentity = catalog.identities.find((item) => item.gameId === "10116");
assert.equal(latestIdentity?.fullName, "LCE E.G.O::차원찢개 이상");
assert.ok(latestIdentity?.skills.length >= 3, "최신 인격의 스킬 데이터가 비어 있습니다.");

const healingGift = catalog.gifts.find((item) => item.name === "혈액 포집팩");
assert.ok(healingGift?.effectTags.includes("체력 회복"), "기프트 기능 효과 태그가 생성되지 않았습니다.");
const thunderbranch = catalog.gifts.find((item) => item.name === "벼락가지");
assert.equal(thunderbranch?.tier, "III", "벼락가지 등급이 III으로 분류되지 않았습니다.");
assert.ok(thunderbranch?.keywords.includes("파열"), "벼락가지에 파열 태그가 없습니다.");
assert.ok(catalog.gifts.filter((gift) => gift.recipe?.length).every((gift) => gift.effectTags.includes("합성")), "합성 기프트 태그가 누락되었습니다.");
assert.equal(catalog.gifts.filter((gift) => gift.effectTags.includes("합성")).length, catalog.gifts.filter((gift) => gift.recipe?.length).length, "고정 레시피가 없는 기프트에 합성 태그가 붙었습니다.");
assert.ok(catalog.themePacks.some((pack) => pack.giftIds.length), "테마팩과 전용 기프트가 연결되지 않았습니다.");
assert.ok(catalog.themePacks.every((pack) => pack.availableGiftIds?.length >= 18), "테마팩별 등장 기프트 목록이 비어 있습니다.");
const knownGiftIds = new Set(catalog.gifts.map((gift) => gift.id));
assert.ok(catalog.themePacks.every((pack) => pack.availableGiftIds.every((id) => knownGiftIds.has(id))), "테마팩 등장 목록에 현재 도감에 없는 기프트가 있습니다.");
assert.ok(catalog.themePacks.filter((pack) => pack.imagePath).length >= 110, "테마팩 전용 이미지가 충분히 등록되지 않았습니다.");
assert.ok(catalog.themePacks.every((pack) => !["그 밖의 이야기 테마", "공격 유형 테마", "죄악 속성 테마", "키워드 테마"].includes(pack.name)), "분류 제목이 테마팩으로 등록되었습니다.");
const mnesticPack = catalog.themePacks.find((pack) => pack.name === "경험기억");
assert.deepEqual(mnesticPack?.normalFloors, [5], "경험기억의 일반 등장 층이 다릅니다.");
assert.deepEqual(mnesticPack?.hardFloors, [5, 6, 7, 8, 9, 10], "경험기억의 하드 등장 층이 다릅니다.");
assert.equal(mnesticPack?.length, "6", "경험기억의 노드 수가 다릅니다.");
assert.equal(mnesticPack?.bosses[0], "심상 속 임경업", "경험기억 보스가 다릅니다.");
assert.equal(mnesticPack?.exclusiveGiftIds.length, 6, "경험기억 전용 기프트가 모두 연결되지 않았습니다.");
assert.ok(mnesticPack?.availableGiftIds.includes("gift-9195"), "경험기억 이벤트 기프트가 후보에서 누락되었습니다.");
assert.ok(mnesticPack?.availableGiftIds.length >= 80, "경험기억 등장 기프트 목록이 충분히 연결되지 않았습니다.");
const mnesticImage = await readFile(path.join(root, "assets", "catalog", "themes", "mnestic-experience.png"));
assert.equal(mnesticImage.readUInt32BE(16), 380, "경험기억 테마팩 이미지 너비가 다릅니다.");
assert.equal(mnesticImage.readUInt32BE(20), 690, "경험기억 테마팩 이미지 높이가 다릅니다.");
const temptationPack = catalog.themePacks.find((pack) => pack.name === "현혹, 방황, 불신");
assert.equal(temptationPack?.gameId, "1024", "현혹, 방황, 불신의 테마팩 ID가 다릅니다.");
assert.equal(temptationPack?.imagePath, "./assets/catalog/themes/1024.png", "테마팩 전용 이미지가 연결되지 않았습니다.");
assert.ok(temptationPack?.availableGiftIds.length >= 75, "현혹, 방황, 불신의 등장 기프트가 충분히 연결되지 않았습니다.");
assert.ok(temptationPack?.availableGiftIds.includes("gift-wiki-spiderwebentangledinred"), "최신 전용 기프트가 테마팩 후보에서 누락되었습니다.");
assert.deepEqual(themeGiftCandidateIds({ availableGiftIds: ["gift-1", "gift-1", "gift-2"] }), ["gift-1", "gift-2"]);
assert.deepEqual(themeGiftCandidateIds({ giftIds: ["gift-3"] }), ["gift-3"], "이전 테마팩 데이터도 전용 기프트로 대체 표시해야 합니다.");
assert.equal(START_GIFT_LIMITS.total, 6, "시작 기프트 총 선택 한도는 6개여야 합니다.");
assert.ok(startKeywordGiftCandidates(catalog.gifts, "화상").every((gift) => gift.availability === "general" && [gift.archetype, ...(gift.keywords ?? [])].includes("화상")), "화상 시작 기프트 후보가 일반 키워드 풀로 제한되지 않았습니다.");
const observationCandidates = observationGiftCandidates(catalog.gifts);
assert.ok(observationCandidates.every((gift) => OBSERVATION_GIFT_TIERS.includes(gift.tier)), "관측 후보는 1~3등급 기프트만 포함해야 합니다.");
assert.ok(observationCandidates.every((gift) => !(gift.recipe?.length) && !gift.effectTags?.includes("합성")), "관측 후보에 합성 기프트가 포함되었습니다.");
assert.ok(observationCandidates.every((gift) => !gift.name.includes("잔영")), "관측 후보에 잔영 기프트가 포함되었습니다.");
assert.ok(observationCandidates.every((gift) => ![gift.name, gift.archetype, gift.acquisition, ...(gift.keywords ?? []), ...(gift.effectTags ?? [])].filter(Boolean).join(" ").includes("저주")), "관측 후보에 저주 기프트가 포함되었습니다.");
assert.ok(catalog.gifts.some((gift) => gift.availability === "themed" && observationCandidates.some((candidate) => candidate.id === gift.id)), "관측 후보에는 조건에 맞는 테마 기프트도 포함되어야 합니다.");
assert.equal(observationCandidates.some((gift) => gift.name === "어두운 잔영"), false, "1등급 잔영도 관측 후보에서 제외해야 합니다.");
assert.equal(observationCandidates.some((gift) => gift.name === "저주 인형"), false, "저주 기프트는 관측 후보에서 제외해야 합니다.");
assert.deepEqual(planStartGiftIds({ startGiftIds: ["gift-a", "gift-b", "gift-a"], observationGiftIds: ["gift-c", "gift-d"] }), ["gift-a", "gift-b", "gift-c", "gift-d"]);
const temptationImage = await readFile(path.join(root, "assets", "catalog", "themes", "1024.png"));
assert.equal(temptationImage.readUInt32BE(16), 380, "테마팩 전용 이미지 너비가 다릅니다.");
assert.equal(temptationImage.readUInt32BE(20), 690, "테마팩 전용 이미지 높이가 다릅니다.");

const floors = createPlanFloors([{ floor: 1, notes: "보존 확인" }]);
assert.equal(floors.length, 15);
assert.equal(floors[0].notes, "보존 확인");
assert.equal(planFloorCount({ runMode: "NORMAL", floors }), 5);
assert.equal(planFloorCount({ runMode: "PARALLEL", floors }), 10);
assert.equal(planFloorCount({ runMode: "EXTREME", floors }), 15);
assert.equal(activePlanFloors({ runMode: "EXTREME", floors }).length, 15);
assert.equal(isAdaptiveFloor({ runMode: "EXTREME" }, 6), true);
assert.equal(isAdaptiveFloor({ runMode: "EXTREME" }, 5), true);
assert.equal(isAdaptiveFloor({ runMode: "HARD" }, 5), false);
assert.equal(floorPlanState({ runMode: "EXTREME" }, { floor: 5, priorityPackIds: ["theme-1"], targetGiftIds: [], notes: "회피 기준" }), "ready");
assert.equal(floorPlanState({ runMode: "EXTREME" }, { floor: 5, priorityPackIds: [], targetGiftIds: [], notes: "" }), "empty");
assert.ok(availableThemePacks(catalog.themePacks, { runMode: "NORMAL" }, 1).every((pack) => pack.normalFloors.includes(1)));
assert.ok(availableThemePacks(catalog.themePacks, { runMode: "EXTREME" }, 15).every((pack) => pack.extremeFloors.includes(15)));
for (const mode of ["NORMAL", "HARD", "PARALLEL", "EXTREME"]) {
  assert.ok(availableThemePacks(catalog.themePacks, { runMode: mode }, 5).every((pack) => !pack.name.replaceAll(/[^가-힣]/g, "").includes("뽕황")));
}
for (const mode of ["PARALLEL", "EXTREME"]) {
  const floor5Ids = availableThemePacks(catalog.themePacks, { runMode: mode }, 5).map((pack) => pack.id).sort();
  for (const floor of ADAPTIVE_PACK_FLOORS) {
    const availableIds = availableThemePacks(catalog.themePacks, { runMode: mode }, floor).map((pack) => pack.id).sort();
    assert.deepEqual(availableIds, floor5Ids, `${mode} ${floor}층 변동 팩 풀이 5층과 다릅니다.`);
  }
}

const grosshammer = catalog.identities.find((item) => Number(item.gameId) === 10504);
assert.equal(grosshammer?.name, "N사 큰 망치");
assert.equal(grosshammer?.stats?.hp, 304);
assert.ok(grosshammer.skills.some((skill) => skill.name === "이단 말살"));
assert.ok(grosshammer.passives.some((passive) => passive.name === "집념의 망치"));

const sourceCode = await decodeTeamCode(TEAM_CODE_SAMPLE);
assert.equal(sourceCode.formations.length, 12, "공개 게임 코드 예제를 12인 편성으로 읽어야 합니다.");
assert.equal(sourceCode.formations[0].personalityId, 10101);
assert.equal(sourceCode.formations[0].ego1, 20101);
assert.equal(sourceCode.formations[11].personalityId, 11201);

const originalFormation = [{
  slot: 5,
  personalityId: 10504,
  ego1: 20501,
  ego2: 20502,
  ego3: 20503,
  ego4: 20504,
  ego5: 20505,
  enabled: true,
  slotType: 3,
}];
const roundTrip = await decodeTeamCode(await encodeTeamCode(originalFormation));
assert.deepEqual(roundTrip.formations, originalFormation, "덱 코드 왕복 결과가 달라졌습니다.");
await assert.rejects(() => decodeTeamCode("not-a-team-code"), /읽지 못했습니다/);

const sourcePlan = {
  name: "파열 평행중첩",
  runMode: "PARALLEL",
  objective: "파열 기프트 완성",
  notes: "상점 우선",
  observationNotes: "2층까지 핵심 기프트 확인",
  skillReplacement: "1스킬을 2스킬로 교체",
  closingNotes: "최종 보스 전 자원 보존",
  startGiftIds: ["gift-9001", "gift-9003", "gift-9006"],
  observationGiftIds: ["gift-9002", "gift-9011", "gift-9022"],
  startGiftKeyword: "화상",
  floors: createPlanFloors([
    { targetPackId: "theme-standard-1", targetPack: "테스트", targetGiftIds: ["gift-2"], notes: "강화" },
    {}, {}, {}, {},
    { priorityPackIds: ["theme-priority-1", "theme-priority-2"], avoidPackIds: ["theme-avoid-1"], notes: "관측 없이 우선순위 적용" },
  ]),
  steps: [{ id: "temporary", text: "1층 상점 확인" }],
  completedStepIds: ["temporary"],
};
const planCode = encodePlanCode(sourcePlan);
assert.ok(planCode.startsWith(PLAN_CODE_PREFIX));
const decodedPlan = decodePlanCode(planCode);
assert.equal(decodedPlan.name, sourcePlan.name);
assert.equal(decodedPlan.runMode, "PARALLEL");
assert.equal(decodedPlan.objective, sourcePlan.objective);
assert.equal(decodedPlan.observationNotes, sourcePlan.observationNotes);
assert.equal(decodedPlan.skillReplacement, sourcePlan.skillReplacement);
assert.equal(decodedPlan.closingNotes, sourcePlan.closingNotes);
assert.deepEqual(decodedPlan.startGiftIds, sourcePlan.startGiftIds);
assert.deepEqual(decodedPlan.observationGiftIds, sourcePlan.observationGiftIds);
assert.equal(decodedPlan.startGiftKeyword, "화상");
assert.equal(decodedPlan.floors[0].targetPackId, "theme-standard-1");
assert.deepEqual(decodedPlan.floors[5].priorityPackIds, ["theme-priority-1", "theme-priority-2"]);
assert.deepEqual(decodedPlan.floors[5].avoidPackIds, ["theme-avoid-1"]);
assert.deepEqual(decodedPlan.steps, [{ text: "1층 상점 확인" }]);
assert.equal(decodedPlan.completedStepIds, undefined, "플랜 코드는 실행 중 체크 상태를 포함하지 않아야 합니다.");
assert.throws(() => decodePlanCode("not-a-plan-code"), /플랜 코드가 아닙니다/);

const assetPaths = new Set();
for (const identity of catalog.identities) {
  if (identity.imagePath) assetPaths.add(identity.imagePath);
  for (const skill of [...(identity.skills ?? []), ...(identity.defenseSkills ?? [])]) {
    if (skill.imagePath) assetPaths.add(skill.imagePath);
  }
}
for (const item of [...catalog.egos, ...catalog.gifts, ...catalog.themePacks]) {
  if (item.imagePath) assetPaths.add(item.imagePath);
}

const missingAssets = [];
for (const relativePath of assetPaths) {
  try {
    await access(path.join(root, relativePath.replace(/^\.\//, "")));
  } catch {
    missingAssets.push(relativePath);
  }
}
assert.ok(missingAssets.length <= 6, `누락 이미지가 예상보다 많습니다: ${missingAssets.join(", ")}`);

console.log(`PASS: 인격 ${catalog.identities.length}, E.G.O ${catalog.egos.length}, 기프트 ${catalog.gifts.length}`);
console.log(`PASS: 테마팩 ${catalog.themePacks.length}, NORMAL 5층 / 평행중첩 10층 / EXTREME 15층`);
console.log(`PASS: 덱 코드 공개 예제 및 왕복 변환`);
console.log(`PASS: 플랜 코드 왕복 변환 및 진행 상태 제외`);
console.log(`PASS: 로컬 이미지 ${assetPaths.size - missingAssets.length}/${assetPaths.size}개 (${missingAssets.length}개는 글자 대체 표시)`);
assert.match(APP_RELEASE.version, /^\d+\.\d+\.\d+$/, "릴리스 버전은 SemVer 형식이어야 합니다.");
assert.ok(APP_RELEASE.sections.length >= 4, "업데이트 노트에 주요 변경 영역이 있어야 합니다.");
assert.ok(indexHtml.includes(`styles.css?v=${APP_RELEASE.version}`), "스타일시트 캐시 키가 릴리스 버전과 다릅니다.");
assert.ok(indexHtml.includes(`app.js?v=${APP_RELEASE.version}`), "앱 캐시 키가 릴리스 버전과 다릅니다.");
for (const moduleName of ["team-code.js", "planner-rules.js", "plan-code.js", "release-notes.js"]) {
  assert.ok(appSource.includes(`${moduleName}?v=${APP_RELEASE.version}`), `${moduleName} 캐시 키가 릴리스 버전과 다릅니다.`);
}
console.log(`PASS: Limbus Local v${APP_RELEASE.version} 업데이트 노트`);
