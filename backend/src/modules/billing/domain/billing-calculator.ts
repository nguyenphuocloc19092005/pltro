/**
 * Pure billing rules — no NestJS / TypeORM dependencies, fully unit-testable.
 *
 * Conventions (Vietnamese boarding-house practice):
 *  - Invoice of period YYYY-MM = rent of that month + utilities consumed up to the closing reading.
 *  - Rent is prorated by calendar days for the first / last month of a contract.
 *  - METERED services: consumption x unit price (kWh, m3).
 *  - PER_PERSON services: occupant count x unit price (water flat rate, garbage...).
 *  - PER_ROOM services: quantity x unit price (wifi, parking...).
 *  - ONE_TIME services are billed manually, never automatically.
 */
import { ChargeType, InvoiceItemType, UtilityType } from '../../../database/enums';
import type { ContractServiceSnapshot } from '../../../database/entities/contract.entity';
import { inclusiveDayCount, periodBounds } from '../../../common/utils/date.util';

export class BillingRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BillingRuleError';
  }
}

export interface MeterReadingValue {
  oldIndex: number;
  newIndex: number;
  isMeterReplaced: boolean;
  /** Final index of the old meter when it was replaced during the period. */
  replacedFinalIndex: number | null;
}

export interface ProratedRent {
  amount: number;
  billedDays: number;
  daysInMonth: number;
}

export interface InvoiceLineDraft {
  itemType: InvoiceItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  /** Set for METERED lines so the invoice item can reference the utility reading. */
  utilityType: UtilityType | null;
  sortOrder: number;
}

export interface BuildInvoiceInput {
  period: string;
  monthlyRent: number;
  contractStartDate: string;
  contractEndDate: string;
  occupantCount: number;
  services: ContractServiceSnapshot[];
  readings: Partial<Record<UtilityType, MeterReadingValue>>;
}

export interface InvoiceDraft {
  lines: InvoiceLineDraft[];
  rentAmount: number;
  utilityAmount: number;
  serviceAmount: number;
  totalAmount: number;
}

const UTILITY_LABEL: Record<UtilityType, string> = {
  [UtilityType.ELECTRICITY]: 'Điện',
  [UtilityType.WATER]: 'Nước',
};

export function utilityLabel(type: UtilityType): string {
  return UTILITY_LABEL[type];
}

/** Validates a reading and returns its consumption (supports meter replacement). */
export function computeConsumption(reading: MeterReadingValue): number {
  const { oldIndex, newIndex, isMeterReplaced, replacedFinalIndex } = reading;
  if (!Number.isInteger(oldIndex) || !Number.isInteger(newIndex) || oldIndex < 0 || newIndex < 0) {
    throw new BillingRuleError('Chỉ số phải là số nguyên không âm');
  }
  if (isMeterReplaced) {
    if (replacedFinalIndex === null || !Number.isInteger(replacedFinalIndex)) {
      throw new BillingRuleError('Thiếu chỉ số cuối của đồng hồ cũ khi thay đồng hồ');
    }
    if (replacedFinalIndex < oldIndex) {
      throw new BillingRuleError(`Chỉ số cuối đồng hồ cũ (${replacedFinalIndex}) nhỏ hơn chỉ số cũ (${oldIndex})`);
    }
    return replacedFinalIndex - oldIndex + newIndex;
  }
  if (newIndex < oldIndex) {
    throw new BillingRuleError(`Chỉ số mới (${newIndex}) nhỏ hơn chỉ số cũ (${oldIndex})`);
  }
  return newIndex - oldIndex;
}

/** Rent for the days of `period` covered by the contract [start, end] (both inclusive). */
export function computeProratedRent(
  monthlyRent: number,
  period: string,
  contractStartDate: string,
  contractEndDate: string,
): ProratedRent {
  const bounds = periodBounds(period);
  const from = contractStartDate > bounds.start ? contractStartDate : bounds.start;
  const to = contractEndDate < bounds.end ? contractEndDate : bounds.end;

  if (from > to) {
    return { amount: 0, billedDays: 0, daysInMonth: bounds.daysInMonth };
  }
  const billedDays = inclusiveDayCount(from, to);
  const amount =
    billedDays >= bounds.daysInMonth ? monthlyRent : Math.round((monthlyRent * billedDays) / bounds.daysInMonth);
  return { amount, billedDays, daysInMonth: bounds.daysInMonth };
}

export function buildInvoiceDraft(input: BuildInvoiceInput): InvoiceDraft {
  const lines: InvoiceLineDraft[] = [];
  let sortOrder = 0;

  const rent = computeProratedRent(input.monthlyRent, input.period, input.contractStartDate, input.contractEndDate);
  if (rent.amount > 0) {
    const isFullMonth = rent.billedDays >= rent.daysInMonth;
    lines.push({
      itemType: InvoiceItemType.RENT,
      description: isFullMonth ? 'Tiền phòng' : `Tiền phòng (${rent.billedDays}/${rent.daysInMonth} ngày)`,
      quantity: isFullMonth ? 1 : Math.round((rent.billedDays / rent.daysInMonth) * 100) / 100,
      unitPrice: input.monthlyRent,
      amount: rent.amount,
      utilityType: null,
      sortOrder: sortOrder++,
    });
  }

  let utilityAmount = 0;
  let serviceAmount = 0;

  for (const service of input.services) {
    switch (service.chargeType) {
      case ChargeType.METERED: {
        if (service.utilityType === null) {
          throw new BillingRuleError(`Dịch vụ "${service.name}" tính theo đồng hồ nhưng thiếu loại điện/nước`);
        }
        const reading = input.readings[service.utilityType];
        if (reading === undefined) {
          throw new BillingRuleError(`Thiếu chỉ số ${utilityLabel(service.utilityType).toLowerCase()}`);
        }
        const consumption = computeConsumption(reading);
        const amount = consumption * service.unitPrice;
        const indexText = reading.isMeterReplaced
          ? `${reading.oldIndex} → ${reading.replacedFinalIndex ?? 0} | đồng hồ mới 0 → ${reading.newIndex}`
          : `${reading.oldIndex} → ${reading.newIndex}`;
        lines.push({
          itemType: service.utilityType === UtilityType.ELECTRICITY ? InvoiceItemType.ELECTRICITY : InvoiceItemType.WATER,
          description: `${service.name}: ${indexText} (${consumption} ${service.unit})`,
          quantity: consumption,
          unitPrice: service.unitPrice,
          amount,
          utilityType: service.utilityType,
          sortOrder: sortOrder++,
        });
        utilityAmount += amount;
        break;
      }
      case ChargeType.PER_PERSON: {
        const amount = input.occupantCount * service.unitPrice;
        lines.push({
          itemType: service.utilityType === UtilityType.WATER ? InvoiceItemType.WATER : InvoiceItemType.SERVICE,
          description: `${service.name} (${input.occupantCount} người)`,
          quantity: input.occupantCount,
          unitPrice: service.unitPrice,
          amount,
          utilityType: null,
          sortOrder: sortOrder++,
        });
        if (service.utilityType === UtilityType.WATER) {
          utilityAmount += amount;
        } else {
          serviceAmount += amount;
        }
        break;
      }
      case ChargeType.PER_ROOM: {
        const quantity = Math.max(1, service.quantity);
        const amount = quantity * service.unitPrice;
        lines.push({
          itemType: InvoiceItemType.SERVICE,
          description: quantity > 1 ? `${service.name} (x${quantity})` : service.name,
          quantity,
          unitPrice: service.unitPrice,
          amount,
          utilityType: null,
          sortOrder: sortOrder++,
        });
        serviceAmount += amount;
        break;
      }
      case ChargeType.ONE_TIME:
        break;
    }
  }

  return {
    lines,
    rentAmount: rent.amount,
    utilityAmount,
    serviceAmount,
    totalAmount: rent.amount + utilityAmount + serviceAmount,
  };
}

/** Utility types that must be read for a contract (those billed by meter). */
export function requiredMeterTypes(services: ContractServiceSnapshot[]): Set<UtilityType> {
  const types = new Set<UtilityType>();
  for (const service of services) {
    if (service.chargeType === ChargeType.METERED && service.utilityType !== null) {
      types.add(service.utilityType);
    }
  }
  return types;
}
