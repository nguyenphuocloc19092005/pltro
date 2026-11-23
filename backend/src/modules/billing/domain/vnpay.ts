import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * VNPAY payment gateway, API version 2.1.0 (https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html).
 * Pure functions: building the signed redirect URL and verifying the signed return/IPN query.
 */

export const VNPAY_SANDBOX_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';

export interface VnpayConfig {
  tmnCode: string;
  hashSecret: string;
  paymentUrl: string;
  returnUrl: string;
}

export interface VnpayPaymentRequest {
  /** Merchant reference, unique per attempt (stored as payments.gateway_txn_ref). */
  txnRef: string;
  /** VND, whole number. */
  amount: number;
  /** ASCII only: VNPAY rejects Vietnamese diacritics in vnp_OrderInfo. */
  orderInfo: string;
  ipAddress: string;
  createdAt: Date;
  expiresInMinutes: number;
}

/** Same encoding as PHP urlencode (the reference implementation): spaces become '+', !'()* are escaped. */
function encode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%20/g, '+')
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Sorted "key=value&..." string; it is both the signed data and the query string. */
function canonicalQuery(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .filter((key) => params[key] !== '')
    .map((key) => `${encode(key)}=${encode(params[key])}`)
    .join('&');
}

function sign(data: string, secret: string): string {
  return createHmac('sha512', secret).update(Buffer.from(data, 'utf8')).digest('hex');
}

/** yyyyMMddHHmmss in Vietnam time (GMT+7), as VNPAY requires. */
export function vnpayDate(date: Date): string {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString();
  return shifted.slice(0, 19).replace(/[-T:]/g, '');
}

/** Removes Vietnamese diacritics and characters VNPAY does not accept in order info. */
export function toAsciiOrderInfo(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 .,:_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 255);
}

export function buildVnpayPaymentUrl(config: VnpayConfig, request: VnpayPaymentRequest): string {
  if (!Number.isInteger(request.amount) || request.amount <= 0) {
    throw new Error('VNPAY amount must be a positive whole number of VND');
  }
  const params: Record<string, string> = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: config.tmnCode,
    // VNPAY expects the amount multiplied by 100.
    vnp_Amount: String(request.amount * 100),
    vnp_CurrCode: 'VND',
    vnp_TxnRef: request.txnRef,
    vnp_OrderInfo: request.orderInfo,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: config.returnUrl,
    vnp_IpAddr: request.ipAddress,
    vnp_CreateDate: vnpayDate(request.createdAt),
    vnp_ExpireDate: vnpayDate(new Date(request.createdAt.getTime() + request.expiresInMinutes * 60 * 1000)),
  };
  const query = canonicalQuery(params);
  return `${config.paymentUrl}?${query}&vnp_SecureHash=${sign(query, config.hashSecret)}`;
}

export interface VnpayResult {
  /** Signature matches: the data really comes from VNPAY. */
  valid: boolean;
  txnRef: string;
  /** VND (already divided by 100). */
  amount: number;
  /** '00' on both codes = money taken. */
  success: boolean;
  responseCode: string;
  transactionNo: string;
  bankCode: string;
  /** Every vnp_* field except the hash, for payments.raw_response. */
  raw: Record<string, string>;
}

/** Verifies a return-URL or IPN query. Never throws on bad input: returns valid=false instead. */
export function verifyVnpayQuery(query: Record<string, unknown>, hashSecret: string): VnpayResult {
  const raw: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (key.startsWith('vnp_') && key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType' && typeof value === 'string') {
      raw[key] = value;
    }
  }
  const received = typeof query['vnp_SecureHash'] === 'string' ? query['vnp_SecureHash'].toLowerCase() : '';
  const expected = sign(canonicalQuery(raw), hashSecret);
  const valid =
    received.length === expected.length && timingSafeEqual(Buffer.from(received, 'utf8'), Buffer.from(expected, 'utf8'));

  const amount = Number(raw['vnp_Amount'] ?? '0') / 100;
  return {
    valid,
    txnRef: raw['vnp_TxnRef'] ?? '',
    amount: Number.isFinite(amount) ? amount : 0,
    success: raw['vnp_ResponseCode'] === '00' && raw['vnp_TransactionStatus'] === '00',
    responseCode: raw['vnp_ResponseCode'] ?? '',
    transactionNo: raw['vnp_TransactionNo'] ?? '',
    bankCode: raw['vnp_BankCode'] ?? '',
    raw,
  };
}

/** Customer-facing meaning of the most common vnp_ResponseCode values. */
export const VNPAY_RESPONSE_MESSAGES: Record<string, string> = {
  '00': 'Giao dịch thành công',
  '07': 'Giao dịch bị nghi ngờ gian lận',
  '09': 'Thẻ/Tài khoản chưa đăng ký Internet Banking',
  '10': 'Xác thực thông tin thẻ sai quá 3 lần',
  '11': 'Hết hạn chờ thanh toán',
  '12': 'Thẻ/Tài khoản bị khóa',
  '13': 'Nhập sai mật khẩu OTP',
  '24': 'Bạn đã hủy giao dịch',
  '51': 'Tài khoản không đủ số dư',
  '65': 'Vượt quá hạn mức giao dịch trong ngày',
  '75': 'Ngân hàng đang bảo trì',
  '79': 'Nhập sai mật khẩu thanh toán quá số lần quy định',
  '99': 'Lỗi không xác định',
};
