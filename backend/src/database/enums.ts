export enum UserRole {
  TENANT = 'TENANT',
  LANDLORD = 'LANDLORD',
  ADMIN = 'ADMIN',
}

export enum ListingStatus {
  DRAFT = 'DRAFT',
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  HIDDEN = 'HIDDEN',
}

export enum RoomStatus {
  AVAILABLE = 'AVAILABLE',
  DEPOSITED = 'DEPOSITED',
  OCCUPIED = 'OCCUPIED',
  MAINTENANCE = 'MAINTENANCE',
}

export enum ChargeType {
  /** Billed by meter consumption (kWh, m3). */
  METERED = 'METERED',
  /** Billed per occupant (e.g. water flat rate, garbage). */
  PER_PERSON = 'PER_PERSON',
  /** Billed per room (e.g. wifi, garbage, parking). */
  PER_ROOM = 'PER_ROOM',
  /** Charged once (e.g. key copy, cleaning on move-out). */
  ONE_TIME = 'ONE_TIME',
}

export enum UtilityType {
  ELECTRICITY = 'ELECTRICITY',
  WATER = 'WATER',
}

export enum ReservationStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PAID = 'PAID',
  CONVERTED = 'CONVERTED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
}

export enum ContractStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  TERMINATED = 'TERMINATED',
}

export enum DepositStatus {
  HELD = 'HELD',
  REFUNDED = 'REFUNDED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
  FORFEITED = 'FORFEITED',
}

export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  ISSUED = 'ISSUED',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
  CANCELLED = 'CANCELLED',
}

export enum EmailStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
}

export enum InvoiceItemType {
  RENT = 'RENT',
  ELECTRICITY = 'ELECTRICITY',
  WATER = 'WATER',
  SERVICE = 'SERVICE',
  PREVIOUS_DEBT = 'PREVIOUS_DEBT',
  DISCOUNT = 'DISCOUNT',
  OTHER = 'OTHER',
}

export enum PaymentMethod {
  CASH = 'CASH',
  BANK_TRANSFER = 'BANK_TRANSFER',
  VIETQR = 'VIETQR',
  VNPAY = 'VNPAY',
  MOMO = 'MOMO',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export enum IncidentPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export enum IncidentStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
  REJECTED = 'REJECTED',
}

export enum AppointmentStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  RESCHEDULED = 'RESCHEDULED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
  NO_SHOW = 'NO_SHOW',
}

export enum BookingSource {
  WEB = 'WEB',
  CHATBOT = 'CHATBOT',
}

export enum NotificationType {
  INVOICE_ISSUED = 'INVOICE_ISSUED',
  INVOICE_DUE_SOON = 'INVOICE_DUE_SOON',
  INVOICE_OVERDUE = 'INVOICE_OVERDUE',
  PAYMENT_RECEIVED = 'PAYMENT_RECEIVED',
  APPOINTMENT_REQUESTED = 'APPOINTMENT_REQUESTED',
  APPOINTMENT_UPDATED = 'APPOINTMENT_UPDATED',
  APPOINTMENT_REMINDER = 'APPOINTMENT_REMINDER',
  INCIDENT_CREATED = 'INCIDENT_CREATED',
  INCIDENT_UPDATED = 'INCIDENT_UPDATED',
  CONTRACT_EXPIRING = 'CONTRACT_EXPIRING',
  LISTING_REVIEWED = 'LISTING_REVIEWED',
  SYSTEM = 'SYSTEM',
}

export enum NotificationRefType {
  INVOICE = 'INVOICE',
  PAYMENT = 'PAYMENT',
  APPOINTMENT = 'APPOINTMENT',
  INCIDENT = 'INCIDENT',
  CONTRACT = 'CONTRACT',
  BOARDING_HOUSE = 'BOARDING_HOUSE',
}

export enum ChatRole {
  USER = 'USER',
  ASSISTANT = 'ASSISTANT',
}
