export const INVOICES_ISSUED_EVENT = 'billing.invoices-issued';

/** Emitted after the close-period transaction commits. Handled asynchronously (PDF + notifications). */
export class InvoicesIssuedEvent {
  constructor(
    public readonly invoiceIds: number[],
    public readonly boardingHouseId: number,
    public readonly period: string,
    /** Landlord who triggered the action; receives the `billing:completed` socket event. */
    public readonly triggeredByUserId: number,
  ) {}
}
