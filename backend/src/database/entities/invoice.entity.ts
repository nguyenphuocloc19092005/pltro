import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn, MoneyColumn, PERIOD_CHECK_SQL, PeriodColumn } from '../column-helpers';
import { moneyTransformer } from '../transformers';
import { EmailStatus, InvoiceStatus } from '../enums';
import { BoardingHouse } from './boarding-house.entity';
import { Contract } from './contract.entity';
import { InvoiceItem } from './invoice-item.entity';
import { Payment } from './payment.entity';
import { Room } from './room.entity';
import { User } from './user.entity';

/**
 * Monthly invoice. boarding_house_id / room_id / tenant_id are denormalized from the
 * contract (they never change after issue) so dashboard filters hit one table + one index.
 */
@Entity({ name: 'invoices' })
@Index('uq_invoices_code', ['code'], { unique: true })
/** One non-cancelled invoice per contract per period; cancelled ones can be re-issued. */
@Index('uq_invoices_contract_period_active', ['contractId', 'period', 'activeKey'], { unique: true })
/** Landlord: unpaid / overdue invoices of a house sorted by due date. */
@Index('idx_invoices_house_status_due', ['boardingHouseId', 'status', 'dueDate'])
/** Cron: mark ISSUED / PARTIALLY_PAID invoices past due_date as OVERDUE. */
@Index('idx_invoices_status_due', ['status', 'dueDate'])
/** Tenant: invoice history. */
@Index('idx_invoices_tenant_period', ['tenantId', 'period'])
/** Revenue statistics per house per month. */
@Index('idx_invoices_house_period', ['boardingHouseId', 'period'])
@Index('idx_invoices_room_period', ['roomId', 'period'])
@Check('chk_invoices_period', PERIOD_CHECK_SQL)
@Check(
  'chk_invoices_non_negative',
  '`rent_amount` >= 0 AND `utility_amount` >= 0 AND `service_amount` >= 0 AND `previous_debt` >= 0 AND `discount_amount` >= 0',
)
@Check(
  'chk_invoices_total',
  '`total_amount` = `rent_amount` + `utility_amount` + `service_amount` + `previous_debt` - `discount_amount`',
)
@Check('chk_invoices_total_non_negative', '`total_amount` >= 0')
@Check('chk_invoices_paid', '`paid_amount` BETWEEN 0 AND `total_amount`')
@Check('chk_invoices_dates', '`due_date` >= `issue_date`')
export class Invoice extends AuditableEntity {
  /** e.g. HDN-202611-A101-01 */
  @Column({ name: 'code', type: 'varchar', length: 40 })
  code!: string;

  @ForeignKeyColumn({ name: 'contract_id' })
  contractId!: number;

  @ManyToOne(() => Contract, (contract) => contract.invoices, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'contract_id', foreignKeyConstraintName: 'fk_invoices_contract' })
  contract!: Relation<Contract>;

  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_invoices_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_invoices_room' })
  room!: Relation<Room>;

  @ForeignKeyColumn({ name: 'tenant_id' })
  tenantId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'tenant_id', foreignKeyConstraintName: 'fk_invoices_tenant' })
  tenant!: Relation<User>;

  @PeriodColumn()
  period!: string;

  @Column({ name: 'issue_date', type: 'date' })
  issueDate!: string;

  @Column({ name: 'due_date', type: 'date' })
  dueDate!: string;

  @MoneyColumn({ name: 'rent_amount', default: 0 })
  rentAmount!: number;

  /** Electricity + water. */
  @MoneyColumn({ name: 'utility_amount', default: 0 })
  utilityAmount!: number;

  /** Garbage, wifi, parking... */
  @MoneyColumn({ name: 'service_amount', default: 0 })
  serviceAmount!: number;

  /** Unpaid balance carried over from previous invoices. */
  @MoneyColumn({ name: 'previous_debt', default: 0 })
  previousDebt!: number;

  @MoneyColumn({ name: 'discount_amount', default: 0 })
  discountAmount!: number;

  @MoneyColumn({ name: 'total_amount' })
  totalAmount!: number;

  /** Maintained by PaymentService inside the same transaction as the payment insert. */
  @MoneyColumn({ name: 'paid_amount', default: 0 })
  paidAmount!: number;

  @Column({
    name: 'outstanding_amount',
    type: 'decimal',
    precision: 15,
    scale: 0,
    generatedType: 'STORED',
    asExpression: '`total_amount` - `paid_amount`',
    insert: false,
    update: false,
    transformer: moneyTransformer,
  })
  readonly outstandingAmount!: number;

  @Column({ name: 'status', type: 'enum', enum: InvoiceStatus, default: InvoiceStatus.DRAFT })
  status!: InvoiceStatus;

  /** Generated: 1 unless CANCELLED (NULL), used by the partial-unique index above. */
  @Column({
    name: 'active_key',
    type: 'tinyint',
    unsigned: true,
    nullable: true,
    generatedType: 'STORED',
    asExpression: "CASE WHEN `status` = 'CANCELLED' THEN NULL ELSE 1 END",
    insert: false,
    update: false,
  })
  readonly activeKey!: number | null;

  @Column({ name: 'pdf_url', type: 'varchar', length: 500, nullable: true })
  pdfUrl!: string | null;

  @Column({ name: 'email_status', type: 'enum', enum: EmailStatus, default: EmailStatus.PENDING })
  emailStatus!: EmailStatus;

  @Column({ name: 'email_retry_count', type: 'tinyint', unsigned: true, default: 0 })
  emailRetryCount!: number;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt!: Date | null;

  @Column({ name: 'cancelled_reason', type: 'varchar', length: 500, nullable: true })
  cancelledReason!: string | null;

  @Column({ name: 'note', type: 'varchar', length: 500, nullable: true })
  note!: string | null;

  @OneToMany(() => InvoiceItem, (item) => item.invoice, { cascade: ['insert'] })
  items!: Relation<InvoiceItem[]>;

  @OneToMany(() => Payment, (payment) => payment.invoice)
  payments!: Relation<Payment[]>;
}
