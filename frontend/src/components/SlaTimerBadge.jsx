import { useEffect, useState } from 'react';
import { getSlaInfo } from '../utils/format';

export default function SlaTimerBadge({ preauth }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const info = getSlaInfo(preauth, nowMs);
  if (!info) return <span className="badge badge-slate">—</span>;

  const cls =
    info.tone === 'danger'
      ? 'badge-danger'
      : info.tone === 'warning'
        ? 'badge-warning'
        : info.tone === 'success'
          ? 'badge-success'
          : 'badge-slate';

  return <span className={`badge ${cls} mono`}>{info.label}</span>;
}
