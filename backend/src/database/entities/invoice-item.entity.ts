import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { DecimalColumn, ForeignKeyColumn, MoneyColumn } from '../column-helpers';
import { InvoiceItemType } from '../enums';
import { Invoice } from './invoice.entity';
import { UtilityReading } from './utility-reading.entity';

/** Invoice line. DISCOUNT lines carry a negative amount. */
@Entity({ name: 'invoice_items' })
@Index('idx_invoice_items_invoice', ['invoiceId', 'sortOrder'])
@Index('idx_invoice_items_reading', ['utilityReadingId'])
@Check('chk_invoice_items_quantity', '`quantity` >= 0')
@Check('chk_invoice_items_unit_price', '`unit_price` >= 0')
@Check(
  'chk_invoice_items_sign',
  "(`item_type` = 'DISCOUNT' AND `amount` <= 0) OR (`item_type` <> 'DISCOUNT' AND `amount` >= 0)",
)
export class InvoiceItem extends AuditableEntity {
  @ForeignKeyColumn({ name: 'invoice_id' })
  invoiceId!: number;

  @ManyToOne(() => Invoice, (invoice) => invoice.items, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'invoice_id', foreignKeyConstraintName: 'fk_invoice_items_invoice' })
  invoice!: Relation<Invoice>;

  @Column({ name: 'item_type', type: 'enum', enum: InvoiceItemType })
  itemType!: InvoiceItemType;

  /** e.g. "Điện: 1250 → 1385 (135 kWh)". */
  @Column({ name: 'description', type: 'varchar', length: 255 })
  description!: string;

  /** kWh, m3, number of people, or day ratio for prorated rent. */
  @DecimalColumn({ name: 'quantity', precision: 10, scale: 2 })
  quantity!: number;

  @MoneyColumn({ name: 'unit_price' })
  unitPrice!: number;

  /** Rounded to the nearest VND by BillingService. */
  @MoneyColumn({ name: 'amount' })
  amount!: number;

  @ForeignKeyColumn({ name: 'utility_reading_id', nullable: true })
  utilityReadingId!: number | null;

  @ManyToOne(() => UtilityReading, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'utility_reading_id', foreignKeyConstraintName: 'fk_invoice_items_utility_reading' })
  utilityReading!: Relation<UtilityReading> | null;

  @Column({ name: 'sort_order', type: 'tinyint', unsigned: true, default: 0 })
  sortOrder!: number;
}
