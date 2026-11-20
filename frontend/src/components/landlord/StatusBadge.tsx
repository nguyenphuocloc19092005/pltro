import { INCIDENT_PRIORITY_LABEL, INCIDENT_STATUS_LABEL, type IncidentPriority, type IncidentStatus } from '@/lib/api/incidents';
import { APPOINTMENT_STATUS_LABEL, type AppointmentStatus } from '@/lib/api/appointments';
import { INVOICE_STATUS_LABEL, type InvoiceStatus } from '@/lib/api/invoices';
import { CONTRACT_STATUS_LABEL, type ContractStatus } from '@/lib/api/contracts';
import { LISTING_STATUS_LABEL, ROOM_STATUS_LABEL, type ListingStatus, type RoomStatus } from '@/lib/api/properties';

const LISTING_STYLE: Record<ListingStatus, string> = {
  DRAFT: 'bg-surface text-ink-soft',
  PENDING: 'bg-amber/15 text-[#8a5d00]',
  APPROVED: 'bg-brand-soft text-brand',
  REJECTED: 'bg-danger-soft text-danger',
  HIDDEN: 'bg-surface text-ink-faint',
};

const ROOM_STYLE: Record<RoomStatus, string> = {
  AVAILABLE: 'bg-sky/10 text-[#1d6fa8]',
  DEPOSITED: 'bg-amber/15 text-[#8a5d00]',
  OCCUPIED: 'bg-brand-soft text-brand',
  MAINTENANCE: 'bg-surface text-ink-soft',
};

const base = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap';

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  return <span className={`${base} ${LISTING_STYLE[status]}`}>{LISTING_STATUS_LABEL[status]}</span>;
}

export function RoomStatusBadge({ status }: { status: RoomStatus }) {
  return <span className={`${base} ${ROOM_STYLE[status]}`}>{ROOM_STATUS_LABEL[status]}</span>;
}

const CONTRACT_STYLE: Record<ContractStatus, string> = {
  DRAFT: 'bg-surface text-ink-soft',
  ACTIVE: 'bg-brand-soft text-brand',
  EXPIRED: 'bg-amber/15 text-[#8a5d00]',
  TERMINATED: 'bg-surface text-ink-faint',
};

export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  return <span className={`${base} ${CONTRACT_STYLE[status]}`}>{CONTRACT_STATUS_LABEL[status]}</span>;
}

const INVOICE_STYLE: Record<InvoiceStatus, string> = {
  DRAFT: 'bg-surface text-ink-soft',
  ISSUED: 'bg-sky/10 text-[#1d6fa8]',
  PARTIALLY_PAID: 'bg-amber/15 text-[#8a5d00]',
  PAID: 'bg-brand-soft text-brand',
  OVERDUE: 'bg-danger-soft text-danger',
  CANCELLED: 'bg-surface text-ink-faint',
};

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={`${base} ${INVOICE_STYLE[status]}`}>{INVOICE_STATUS_LABEL[status]}</span>;
}

const APPOINTMENT_STYLE: Record<AppointmentStatus, string> = {
  PENDING: 'bg-amber/15 text-[#8a5d00]',
  CONFIRMED: 'bg-brand-soft text-brand',
  RESCHEDULED: 'bg-sky/10 text-[#1d6fa8]',
  CANCELLED: 'bg-surface text-ink-faint',
  COMPLETED: 'bg-sky/10 text-[#1d6fa8]',
  NO_SHOW: 'bg-danger-soft text-danger',
};

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return <span className={`${base} ${APPOINTMENT_STYLE[status]}`}>{APPOINTMENT_STATUS_LABEL[status]}</span>;
}

const INCIDENT_STYLE: Record<IncidentStatus, string> = {
  OPEN: 'bg-amber/15 text-[#8a5d00]',
  IN_PROGRESS: 'bg-sky/10 text-[#1d6fa8]',
  RESOLVED: 'bg-brand-soft text-brand',
  CLOSED: 'bg-surface text-ink-soft',
  REJECTED: 'bg-surface text-ink-faint',
};

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  return <span className={`${base} ${INCIDENT_STYLE[status]}`}>{INCIDENT_STATUS_LABEL[status]}</span>;
}

/** Only HIGH and URGENT get colour; lower priorities stay quiet so urgent ones stand out. */
const PRIORITY_STYLE: Record<IncidentPriority, string> = {
  LOW: 'text-ink-faint',
  MEDIUM: 'text-ink-soft',
  HIGH: 'bg-amber/15 text-[#8a5d00]',
  URGENT: 'bg-danger text-white',
};

export function IncidentPriorityBadge({ priority }: { priority: IncidentPriority }) {
  return <span className={`${base} ${PRIORITY_STYLE[priority]}`}>{INCIDENT_PRIORITY_LABEL[priority]}</span>;
}
