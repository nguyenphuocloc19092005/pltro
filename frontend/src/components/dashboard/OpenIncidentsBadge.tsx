'use client';

import { useCallback, useEffect, useState } from 'react';
import { landlordIncidentsApi } from '@/lib/api/incidents';
import { onRealtimeNotification } from '@/lib/realtime';

/** Live count of incidents nobody has picked up yet (status OPEN), shown next to "Sự cố" in the sidebar. */
export function OpenIncidentsBadge() {
  const [count, setCount] = useState(0);

  const load = useCallback(() => {
    landlordIncidentsApi
      .summary()
      .then((summary) => setCount(summary.open))
      .catch(() => setCount(0));
  }, []);

  useEffect(() => {
    load();
    return onRealtimeNotification((notification) => {
      if (notification.refType === 'INCIDENT') load();
    });
  }, [load]);

  if (count === 0) {
    return null;
  }
  return (
    <span className="tabular rounded-full bg-danger px-1.5 text-xs font-semibold leading-5 text-white" aria-label={`${count} sự cố mới`}>
      {count}
    </span>
  );
}
