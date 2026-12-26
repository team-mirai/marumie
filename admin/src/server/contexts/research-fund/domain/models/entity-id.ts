const SERIAL_ID_FORMAT = /^[1-9]\d*$/;

const MAX_BIGINT_ID = BigInt("9223372036854775807");

export function isSerialId(value: string): boolean {
  return SERIAL_ID_FORMAT.test(value);
}

export function isBigIntId(value: string): boolean {
  return isSerialId(value) && value.length <= 19 && BigInt(value) <= MAX_BIGINT_ID;
}
