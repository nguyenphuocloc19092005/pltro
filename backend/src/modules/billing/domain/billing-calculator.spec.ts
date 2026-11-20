import { ChargeType, InvoiceItemType, UtilityType } from '../../../database/enums';
import type { ContractServiceSnapshot } from '../../../database/entities/contract.entity';
import {
  BillingRuleError,
  buildInvoiceDraft,
  computeConsumption,
  computeProratedRent,
} from './billing-calculator';

const services: ContractServiceSnapshot[] = [
  { serviceFeeId: 1, name: 'Điện', chargeType: ChargeType.METERED, utilityType: UtilityType.ELECTRICITY, unitPrice: 3500, unit: 'kWh', quantity: 1 },
  { serviceFeeId: 2, name: 'Nước', chargeType: ChargeType.PER_PERSON, utilityType: UtilityType.WATER, unitPrice: 100000, unit: 'người', quantity: 1 },
  { serviceFeeId: 3, name: 'Wifi', chargeType: ChargeType.PER_ROOM, utilityType: null, unitPrice: 100000, unit: 'phòng', quantity: 1 },
  { serviceFeeId: 4, name: 'Giữ xe', chargeType: ChargeType.PER_ROOM, utilityType: null, unitPrice: 50000, unit: 'xe', quantity: 2 },
  { serviceFeeId: 5, name: 'Vệ sinh khi trả phòng', chargeType: ChargeType.ONE_TIME, utilityType: null, unitPrice: 200000, unit: 'lần', quantity: 1 },
];

describe('computeConsumption', () => {
  it('returns new - old', () => {
    expect(computeConsumption({ oldIndex: 1250, newIndex: 1385, isMeterReplaced: false, replacedFinalIndex: null })).toBe(135);
  });

  it('rejects a new index lower than the old index', () => {
    expect(() =>
      computeConsumption({ oldIndex: 1385, newIndex: 1250, isMeterReplaced: false, replacedFinalIndex: null }),
    ).toThrow(BillingRuleError);
  });

  it('handles meter replacement', () => {
    expect(computeConsumption({ oldIndex: 9950, newIndex: 40, isMeterReplaced: true, replacedFinalIndex: 9990 })).toBe(80);
  });
});

describe('computeProratedRent', () => {
  it('charges the full month', () => {
    expect(computeProratedRent(3_000_000, '2026-11', '2026-01-01', '2027-01-01').amount).toBe(3_000_000);
  });

  it('prorates a contract starting mid-month', () => {
    // 19 -> 30 November = 12 days of 30
    expect(computeProratedRent(3_000_000, '2026-11', '2026-11-19', '2027-11-18')).toEqual({
      amount: 1_200_000,
      billedDays: 12,
      daysInMonth: 30,
    });
  });

  it('prorates a contract ending mid-month', () => {
    // 1 -> 10 February 2027 = 10 days of 28
    expect(computeProratedRent(2_800_000, '2027-02', '2026-02-11', '2027-02-10').amount).toBe(1_000_000);
  });

  it('returns 0 when the contract does not cover the period', () => {
    expect(computeProratedRent(3_000_000, '2026-10', '2026-11-01', '2027-10-31').amount).toBe(0);
  });
});

describe('buildInvoiceDraft', () => {
  it('builds a full monthly invoice', () => {
    const draft = buildInvoiceDraft({
      period: '2026-11',
      monthlyRent: 3_000_000,
      contractStartDate: '2026-01-01',
      contractEndDate: '2027-01-01',
      occupantCount: 2,
      services,
      readings: {
        [UtilityType.ELECTRICITY]: { oldIndex: 1250, newIndex: 1385, isMeterReplaced: false, replacedFinalIndex: null },
      },
    });

    expect(draft.rentAmount).toBe(3_000_000);
    expect(draft.utilityAmount).toBe(135 * 3500 + 2 * 100_000); // 672 500
    expect(draft.serviceAmount).toBe(100_000 + 2 * 50_000); // 200 000
    expect(draft.totalAmount).toBe(3_872_500);
    expect(draft.lines.map((line) => line.itemType)).toEqual([
      InvoiceItemType.RENT,
      InvoiceItemType.ELECTRICITY,
      InvoiceItemType.WATER,
      InvoiceItemType.SERVICE,
      InvoiceItemType.SERVICE,
    ]);
    expect(draft.lines.reduce((sum, line) => sum + line.amount, 0)).toBe(draft.totalAmount);
  });

  it('fails when a metered reading is missing', () => {
    expect(() =>
      buildInvoiceDraft({
        period: '2026-11',
        monthlyRent: 3_000_000,
        contractStartDate: '2026-01-01',
        contractEndDate: '2027-01-01',
        occupantCount: 1,
        services,
        readings: {},
      }),
    ).toThrow(BillingRuleError);
  });
});
