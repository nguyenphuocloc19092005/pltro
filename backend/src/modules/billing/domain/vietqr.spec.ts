import { buildVietQrPayload, crc16Ccitt, toTransferNote } from './vietqr';

describe('crc16Ccitt', () => {
  it('matches the CRC-16/CCITT-FALSE check value', () => {
    expect(crc16Ccitt('123456789')).toBe('29B1');
  });
});

describe('toTransferNote', () => {
  it('strips diacritics and symbols', () => {
    expect(toTransferNote('Tiền phòng A101 - tháng 11/2026!')).toBe('Tien phong A101 - thang 11 2026');
  });
});

describe('buildVietQrPayload', () => {
  const payload = buildVietQrPayload({
    bankBin: '970422',
    accountNo: '0708802876',
    amount: 1_403_667,
    description: 'INV-202611-A101-1-1',
  });

  it('encodes the NAPAS merchant account, amount and note', () => {
    expect(payload.startsWith('000201010212')).toBe(true);
    expect(payload).toContain('0010A000000727');
    expect(payload).toContain('0006970422');
    expect(payload).toContain('01100708802876');
    expect(payload).toContain('0208QRIBFTTA');
    expect(payload).toContain('5303704');
    expect(payload).toContain('54071403667');
    expect(payload).toContain('5802VN');
    expect(payload).toContain('0819INV-202611-A101-1-1');
  });

  it('ends with a valid CRC over the rest of the payload', () => {
    const body = payload.slice(0, -4);
    expect(body.endsWith('6304')).toBe(true);
    expect(payload.slice(-4)).toBe(crc16Ccitt(body));
  });
});
