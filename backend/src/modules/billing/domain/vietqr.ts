/**
 * VietQR (NAPAS EMVCo) payload builder for bank-transfer QR codes.
 * Any Vietnamese banking app can scan it and pre-fill account, amount and transfer note.
 * Pure function: no dependencies, unit-tested.
 */

export interface VietQrInput {
  /** 6-digit NAPAS bank BIN, e.g. 970422 (MB Bank). */
  bankBin: string;
  accountNo: string;
  /** Integer VND; omitted from the payload when null. */
  amount: number | null;
  /** Transfer note shown in the banking app (ASCII recommended). */
  description: string;
}

/** EMVCo TLV field: 2-digit id + 2-digit length + value. */
function field(id: string, value: string): string {
  if (value.length > 99) {
    throw new RangeError(`VietQR field ${id} is longer than 99 characters`);
  }
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as required by EMVCo field 63. */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(input, 'utf8')) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Removes Vietnamese diacritics and characters some banking apps reject in the note. */
export function toTransferNote(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);
}

export function buildVietQrPayload(input: VietQrInput): string {
  if (!/^\d{6}$/.test(input.bankBin)) {
    throw new RangeError('Bank BIN must have 6 digits');
  }
  if (!/^[0-9A-Za-z]{1,19}$/.test(input.accountNo)) {
    throw new RangeError('Invalid account number');
  }

  const beneficiary = field('00', input.bankBin) + field('01', input.accountNo);
  const merchantAccount = field('00', 'A000000727') + field('01', beneficiary) + field('02', 'QRIBFTTA');
  const note = toTransferNote(input.description);

  const withoutCrc =
    field('00', '01') + // payload format indicator
    field('01', input.amount !== null ? '12' : '11') + // 12 = dynamic (amount fixed), 11 = static
    field('38', merchantAccount) +
    field('53', '704') + // VND
    (input.amount !== null ? field('54', String(Math.round(input.amount))) : '') +
    field('58', 'VN') +
    (note !== '' ? field('62', field('08', note)) : '') +
    '6304';

  return withoutCrc + crc16Ccitt(withoutCrc);
}
