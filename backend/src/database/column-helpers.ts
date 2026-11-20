import { Column } from 'typeorm';
import { decimalTransformer, moneyTransformer } from './transformers';

export interface MoneyColumnOptions {
  name: string;
  nullable?: boolean;
  default?: number;
  comment?: string;
}

/** DECIMAL(15,0) column for VND amounts, mapped to a JS number. */
export function MoneyColumn(options: MoneyColumnOptions): PropertyDecorator {
  return Column({
    name: options.name,
    type: 'decimal',
    precision: 15,
    scale: 0,
    nullable: options.nullable ?? false,
    default: options.default !== undefined ? String(options.default) : undefined,
    comment: options.comment,
    transformer: moneyTransformer,
  });
}

export interface DecimalColumnOptions {
  name: string;
  precision: number;
  scale: number;
  nullable?: boolean;
  comment?: string;
}

/** Generic DECIMAL column mapped to a JS number. */
export function DecimalColumn(options: DecimalColumnOptions): PropertyDecorator {
  return Column({
    name: options.name,
    type: 'decimal',
    precision: options.precision,
    scale: options.scale,
    nullable: options.nullable ?? false,
    comment: options.comment,
    transformer: decimalTransformer,
  });
}

export interface ForeignKeyColumnOptions {
  name: string;
  nullable?: boolean;
}

/** INT UNSIGNED column matching the primary key type of every table. */
export function ForeignKeyColumn(options: ForeignKeyColumnOptions): PropertyDecorator {
  return Column({
    name: options.name,
    type: 'int',
    unsigned: true,
    nullable: options.nullable ?? false,
  });
}

/** Billing period stored as CHAR(7) 'YYYY-MM' — sortable and index friendly. */
export function PeriodColumn(): PropertyDecorator {
  return Column({ name: 'period', type: 'char', length: 7 });
}

/** SQL CHECK expression validating a 'YYYY-MM' period column. */
export const PERIOD_CHECK_SQL = "`period` REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])$'";
