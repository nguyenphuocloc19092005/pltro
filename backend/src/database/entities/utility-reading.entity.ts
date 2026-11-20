import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn, PERIOD_CHECK_SQL, PeriodColumn } from '../column-helpers';
import { UtilityType } from '../enums';
import { BoardingHouse } from './boarding-house.entity';
import { Contract } from './contract.entity';
import { Room } from './room.entity';
import { User } from './user.entity';

/**
 * Monthly meter reading ("chốt chỉ số điện nước").
 * old_index of period N = new_index of period N-1 (or contract init index for the first period).
 */
@Entity({ name: 'utility_readings' })
@Index('uq_utility_readings_room_type_period', ['roomId', 'type', 'period'], { unique: true })
@Index('idx_utility_readings_contract_period', ['contractId', 'period'])
@Index('idx_utility_readings_house_period', ['boardingHouseId', 'period'])
@Check('chk_utility_readings_period', PERIOD_CHECK_SQL)
@Check('chk_utility_readings_non_negative', '`old_index` >= 0 AND `new_index` >= 0')
@Check(
  'chk_utility_readings_index_order',
  '(`is_meter_replaced` = 0 AND `new_index` >= `old_index` AND `replaced_final_index` IS NULL) OR ' +
    '(`is_meter_replaced` = 1 AND `replaced_final_index` IS NOT NULL AND `replaced_final_index` >= `old_index`)',
)
export class UtilityReading extends AuditableEntity {
  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_utility_readings_room' })
  room!: Relation<Room>;

  @ForeignKeyColumn({ name: 'contract_id' })
  contractId!: number;

  @ManyToOne(() => Contract, (contract) => contract.utilityReadings, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'contract_id', foreignKeyConstraintName: 'fk_utility_readings_contract' })
  contract!: Relation<Contract>;

  /** Denormalized for "close all readings of a house for a period" screens. */
  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_utility_readings_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  @Column({ name: 'type', type: 'enum', enum: UtilityType })
  type!: UtilityType;

  @PeriodColumn()
  period!: string;

  /** Signed INT + CHECK gives a clean constraint error instead of an UNSIGNED overflow. */
  @Column({ name: 'old_index', type: 'int' })
  oldIndex!: number;

  @Column({ name: 'new_index', type: 'int' })
  newIndex!: number;

  /** Meter replaced during the period: new_index is read on the NEW meter. */
  @Column({ name: 'is_meter_replaced', type: 'boolean', default: false })
  isMeterReplaced!: boolean;

  /** Final index of the OLD meter before replacement. */
  @Column({ name: 'replaced_final_index', type: 'int', nullable: true })
  replacedFinalIndex!: number | null;

  @Column({
    name: 'consumption',
    type: 'int',
    generatedType: 'STORED',
    asExpression:
      'CASE WHEN `is_meter_replaced` = 1 THEN (`replaced_final_index` - `old_index`) + `new_index` ' +
      'ELSE `new_index` - `old_index` END',
    insert: false,
    update: false,
  })
  readonly consumption!: number;

  @Column({ name: 'photo_url', type: 'varchar', length: 500, nullable: true })
  photoUrl!: string | null;

  @ForeignKeyColumn({ name: 'recorded_by_id' })
  recordedById!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'recorded_by_id', foreignKeyConstraintName: 'fk_utility_readings_recorded_by' })
  recordedBy!: Relation<User>;

  @Column({ name: 'recorded_at', type: 'datetime' })
  recordedAt!: Date;
}
