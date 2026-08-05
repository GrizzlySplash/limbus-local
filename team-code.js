const SLOT_COUNT = 12;
const EGO_SLOT_COUNT = 5;
const BIT_COUNT = 0x229;

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const normalized = String(value ?? "").trim().replaceAll(/\s+/g, "");
  const binary = atob(normalized);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function gzipText(value) {
  if (typeof CompressionStream !== "function") {
    throw new Error("이 브라우저는 덱 코드 압축 기능을 지원하지 않습니다.");
  }
  const input = new Blob([new TextEncoder().encode(value)]).stream();
  const output = input.pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(output).arrayBuffer());
}

async function gunzipText(bytes) {
  if (typeof DecompressionStream !== "function") {
    throw new Error("이 브라우저는 덱 코드 압축 해제 기능을 지원하지 않습니다.");
  }
  const input = new Blob([bytes]).stream();
  const output = input.pipeThrough(new DecompressionStream("gzip"));
  return new TextDecoder().decode(await new Response(output).arrayBuffer());
}

function bitsToBase64(bits) {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  for (let index = 0; index < bits.length; index += 1) {
    if (bits[index]) bytes[index >> 3] |= 1 << (7 - (index & 7));
  }
  return bytesToBase64(bytes);
}

function base64ToBits(value, expectedCount = 0) {
  const bytes = base64ToBytes(value);
  const count = expectedCount || bytes.length * 8;
  const bits = [];
  for (let index = 0; index < count && (index >> 3) < bytes.length; index += 1) {
    bits.push((bytes[index >> 3] & (1 << (7 - (index & 7)))) !== 0);
  }
  return bits;
}

function integerToBits(value, count) {
  if (!Number.isInteger(value) || value < 0 || value >= 2 ** count) {
    throw new Error(`${count}비트 범위를 벗어난 값입니다: ${value}`);
  }
  return Array.from({ length: count }, (_, index) => ((value >> (count - index - 1)) & 1) !== 0);
}

function readInteger(bits, cursor, count) {
  let value = 0;
  for (let index = 0; index < count; index += 1) {
    value = (value * 2) | (bits[cursor.index] ? 1 : 0);
    cursor.index += 1;
  }
  return value;
}

function modifierForId(id, slot, base) {
  const value = Number(id || 0);
  if (!value) return 0;
  const expectedPrefix = base + slot * 100;
  const modifier = value - expectedPrefix;
  if (!Number.isInteger(modifier) || modifier < 1 || modifier > 127) {
    throw new Error(`${slot}번 수감자 슬롯에 맞지 않는 게임 ID입니다: ${value}`);
  }
  return modifier;
}

export async function encodeTeamCode(formations) {
  if (!Array.isArray(formations) || !formations.length) return "";
  const bySlot = new Map(formations.map((formation) => [Number(formation.slot), formation]));
  // The first bit is reserved by the game. Current standard in-game codes use 0.
  const bits = [false];

  for (let slot = 1; slot <= SLOT_COUNT; slot += 1) {
    const formation = bySlot.get(slot);
    const personality = formation ? modifierForId(formation.personalityId, slot, 10000) : 0;
    const slotType = formation ? Number(formation.slotType ?? (formation.enabled ? slot : 0)) : 0;
    bits.push(...integerToBits(personality, 7));
    bits.push(...integerToBits(slotType, 4));
    for (let egoIndex = 1; egoIndex <= EGO_SLOT_COUNT; egoIndex += 1) {
      const egoId = formation?.[`ego${egoIndex}`] ?? 0;
      bits.push(...integerToBits(modifierForId(egoId, slot, 20000), 7));
    }
  }

  const innerBase64 = bitsToBase64(bits);
  return bytesToBase64(await gzipText(innerBase64));
}

export async function decodeTeamCode(code) {
  if (!String(code ?? "").trim()) return { formations: [], hadErrors: false };

  try {
    const innerBase64 = await gunzipText(base64ToBytes(code));
    const bits = base64ToBits(innerBase64, BIT_COUNT);
    if (bits.length < BIT_COUNT) {
      throw new Error("덱 코드의 내부 형식이 올바르지 않습니다.");
    }

    const cursor = { index: 1 };
    const formations = [];
    let hadErrors = false;
    for (let slot = 1; slot <= SLOT_COUNT; slot += 1) {
      const personalityModifier = readInteger(bits, cursor, 7);
      const slotType = readInteger(bits, cursor, 4);
      const egoModifiers = Array.from({ length: EGO_SLOT_COUNT }, () => readInteger(bits, cursor, 7));
      const personalityId = personalityModifier ? 10000 + slot * 100 + personalityModifier : 0;
      const egos = egoModifiers.map((modifier) => modifier ? 20000 + slot * 100 + modifier : 0);
      if (slotType > 15) hadErrors = true;
      if (personalityId || egos.some(Boolean)) {
        formations.push({
          slot,
          personalityId,
          ego1: egos[0],
          ego2: egos[1],
          ego3: egos[2],
          ego4: egos[3],
          ego5: egos[4],
          enabled: slotType > 0,
          slotType,
        });
      }
    }
    return { formations, hadErrors };
  } catch (error) {
    throw new Error(`게임 덱 코드를 읽지 못했습니다. ${error.message ?? "코드 형식을 확인해 주세요."}`);
  }
}

export const TEAM_CODE_SAMPLE = "H4sIAAAAAAAACnMMdEx3BAInR2cQ5ejq6AmmqSLsaGsLANDKykhgAAAA";
