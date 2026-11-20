import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn, MoneyColumn } from '../column-helpers';
import { PaymentMethod, PaymentStatus } from '../enums';
import { Invoice } from './invoice.entity';
import { Reservation } from './reservation.entity';
import { User } from './user.entity';

/** Payment for either an invoice or a holding deposit (exactly one target). */
@Entity({ name: 'payments' })
@Index('uq_payments_gateway_txn', ['method', 'gatewayTxnRef'], { unique: true })
@Index('idx_payments_invoice_status', ['invoiceId', 'status'])
@Index('idx_payments_reservation', ['reservationId'])
@Index('idx_payments_status_paid_at', ['status', 'paidAt'])
@Index('idx_payments_payer', ['payerId', 'createdAt'])
@Check('chk_payments_amount', '`amount` > 0')
@Check('chk_payments_target', '(`invoice_id` IS NULL) <> (`reservation_id` IS NULL)')
export class Payment extends AuditableEntity {
  @ForeignKeyColumn({ name: 'invoice_id', nullable: true })
  invoiceId!: number | null;

  @ManyToOne(() => Invoice, (invoice) => invoice.payments, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'invoice_id', foreignKeyConstraintName: 'fk_payments_invoice' })
  invoice!: Relation<Invoice> | null;

  @ForeignKeyColumn({ name: 'reservation_id', nullable: true })
  reservationId!: number | null;

  @ManyToOne(() => Reservation, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'reservation_id', foreignKeyConstraintName: 'fk_payments_reservation' })
  reservation!: Relation<Reservation> | null;

  @ForeignKeyColumn({ name: 'payer_id' })
  payerId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'payer_id', foreignKeyConstraintName: 'fk_payments_payer' })
  payer!: Relation<User>;

  @MoneyColumn({ name: 'amount' })
  amount!: number;

  @Column({ name: 'method', type: 'enum', enum: PaymentMethod })
  method!: PaymentMethod;

  /** Gateway transaction id (VNPay vnp_TransactionNo, MoMo transId...). Idempotency key for IPN. */
  @Column({ name: 'gateway_txn_ref', type: 'varchar', length: 100, nullable: true })
  gatewayTxnRef!: string | null;

  @Column({ name: 'status', type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDING })
  status!: PaymentStatus;

  /** Landlord who confirmed a cash / manual bank transfer payment. */
  @ForeignKeyColumn({ name: 'confirmed_by_id', nullable: true })
  confirmedById!: number | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'confirmed_by_id', foreignKeyConstraintName: 'fk_payments_confirmed_by' })
  confirmedBy!: Relation<User> | null;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt!: Date | null;

  @Column({ name: 'raw_response', type: 'json', nullable: true })
  rawResponse!: Record<string, string | number | boolean | null> | null;
}
