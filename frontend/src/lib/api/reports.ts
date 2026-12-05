import { apiFetchBlob } from './client';

/** Downloads the landlord Excel report (revenue, invoices, contracts) and saves it via a temporary link. */
export async function downloadLandlordReport(options: { boardingHouseId?: number; months: number }): Promise<void> {
  const query = new URLSearchParams({ months: String(options.months) });
  if (options.boardingHouseId !== undefined) {
    query.set('boardingHouseId', String(options.boardingHouseId));
  }
  const blob = await apiFetchBlob(`/api/landlord/reports/export?${query.toString()}`);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bao-cao-pltro-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
