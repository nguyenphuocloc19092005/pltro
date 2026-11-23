import { buildVnpayPaymentUrl, toAsciiOrderInfo, verifyVnpayQuery, vnpayDate, type VnpayConfig } from './vnpay';

const config: VnpayConfig = {
  tmnCode: 'TESTCODE',
  hashSecret: 'TESTSECRETTESTSECRETTESTSECRET12',
  paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
  returnUrl: 'http://localhost:3001/api/payments/vnpay/return',
};

describe('vnpay', () => {
  it('formats dates in GMT+7', () => {
    expect(vnpayDate(new Date('2026-11-23T03:04:05Z'))).toBe('20261123100405');
  });

  it('strips Vietnamese diacritics from order info', () => {
    expect(toAsciiOrderInfo('Thanh toán hóa đơn phòng A101 (Đức)')).toBe('Thanh toan hoa don phong A101 Duc');
  });

  it('signs a URL whose query verifies back', () => {
    const url = buildVnpayPaymentUrl(config, {
      txnRef: 'INV12T1795400000',
      amount: 1403667,
      orderInfo: 'Thanh toan hoa don INV-202611-A101',
      ipAddress: '127.0.0.1',
      createdAt: new Date('2026-11-23T03:00:00Z'),
      expiresInMinutes: 15,
    });
    const query = Object.fromEntries(new URL(url).searchParams.entries());
    expect(query['vnp_Amount']).toBe('140366700');
    expect(query['vnp_ReturnUrl']).toBe(config.returnUrl);
    // Simulate VNPAY: it echoes the data back with its own signature over the same fields.
    const result = verifyVnpayQuery(query, config.hashSecret);
    expect(result.valid).toBe(true);
    expect(result.amount).toBe(1403667);
  });

  it('rejects a tampered amount', () => {
    const url = buildVnpayPaymentUrl(config, {
      txnRef: 'X1',
      amount: 1000,
      orderInfo: 'test',
      ipAddress: '127.0.0.1',
      createdAt: new Date(),
      expiresInMinutes: 15,
    });
    const query = Object.fromEntries(new URL(url).searchParams.entries());
    query['vnp_Amount'] = '100';
    expect(verifyVnpayQuery(query, config.hashSecret).valid).toBe(false);
  });

  it('reports success only when both codes are 00', () => {
    const base = { vnp_TxnRef: 'A', vnp_Amount: '100000', vnp_ResponseCode: '00', vnp_TransactionStatus: '02' };
    expect(verifyVnpayQuery(base, 'secret').success).toBe(false);
  });
});
