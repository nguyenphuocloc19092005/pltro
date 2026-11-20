import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { DecimalColumn, ForeignKeyColumn, MoneyColumn } from '../column-helpers';
import { RoomStatus } from '../enums';
import { BoardingHouse } from './boarding-house.entity';
import { Contract } from './contract.entity';

export const ROOM_AMENITIES = [
  'AIR_CONDITIONER',
  'WATER_HEATER',
  'PRIVATE_WC',
  'KITCHEN',
  'BALCONY',
  'WINDOW',
  'FRIDGE',
  'WASHING_MACHINE',
  'BED',
  'WARDROBE',
  'LOFT',
  'PARKING',
  'FREE_HOURS',
] as const;

/** Keep in sync with the Amenity enum of the AI service (ai-service/app/schemas.py). */
export type RoomAmenity = (typeof ROOM_AMENITIES)[number];

@Entity({ name: 'rooms' })
@Index('uq_rooms_house_code', ['boardingHouseId', 'code'], { unique: true })
/** Search inside known houses (join from boarding_houses) + occupancy dashboard. */
@Index('idx_rooms_house_status_price', ['boardingHouseId', 'status', 'basePrice'])
/** City-wide price filter. */
@Index('idx_rooms_status_price', ['status', 'basePrice'])
@Check('chk_rooms_base_price', '`base_price` >= 0')
@Check('chk_rooms_default_deposit', '`default_deposit` >= 0')
@Check('chk_rooms_area', '`area_m2` > 0')
@Check('chk_rooms_max_occupants', '`max_occupants` >= 1')
export class Room extends AuditableEntity {
  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, (house) => house.rooms, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_rooms_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  /** Room code unique within a boarding house, e.g. A101. */
  @Column({ name: 'code', type: 'varchar', length: 20 })
  code!: string;

  @Column({ name: 'floor', type: 'tinyint', default: 1 })
  floor!: number;

  @DecimalColumn({ name: 'area_m2', precision: 6, scale: 2 })
  areaM2!: number;

  @MoneyColumn({ name: 'base_price', comment: 'Monthly rent (VND)' })
  basePrice!: number;

  @MoneyColumn({ name: 'default_deposit', default: 0, comment: 'Suggested contract deposit (VND)' })
  defaultDeposit!: number;

  @Column({ name: 'max_occupants', type: 'tinyint', unsigned: true, default: 2 })
  maxOccupants!: number;

  @Column({ name: 'amenities', type: 'json' })
  amenities!: RoomAmenity[];

  @Column({ name: 'image_urls', type: 'json' })
  imageUrls!: string[];

  @Column({ name: 'status', type: 'enum', enum: RoomStatus, default: RoomStatus.AVAILABLE })
  status!: RoomStatus;

  @DeleteDateColumn({ name: 'deleted_at', type: 'datetime', precision: 3, nullable: true })
  deletedAt!: Date | null;

  @OneToMany(() => Contract, (contract) => contract.room)
  contracts!: Relation<Contract[]>;
}
