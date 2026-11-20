import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn, MoneyColumn } from '../column-helpers';
import { ChargeType, UtilityType } from '../enums';
import { BoardingHouse } from './boarding-house.entity';

/** Price list of a boarding house: electricity, water, garbage, wifi, parking... */
@Entity({ name: 'service_fees' })
@Index('uq_service_fees_house_name', ['boardingHouseId', 'name'], { unique: true })
@Index('idx_service_fees_house_active', ['boardingHouseId', 'isActive'])
@Check('chk_service_fees_unit_price', '`unit_price` >= 0')
@Check(
  'chk_service_fees_metered',
  "(`charge_type` = 'METERED' AND `utility_type` IS NOT NULL) OR (`charge_type` <> 'METERED' AND `utility_type` IS NULL)",
)
export class ServiceFee extends AuditableEntity {
  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, (house) => house.serviceFees, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_service_fees_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name!: string;

  @Column({ name: 'charge_type', type: 'enum', enum: ChargeType })
  chargeType!: ChargeType;

  /** Required only when chargeType = METERED. */
  @Column({ name: 'utility_type', type: 'enum', enum: UtilityType, nullable: true })
  utilityType!: UtilityType | null;

  @MoneyColumn({ name: 'unit_price' })
  unitPrice!: number;

  /** Display unit: kWh, m3, người, phòng, xe... */
  @Column({ name: 'unit', type: 'varchar', length: 20 })
  unit!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
