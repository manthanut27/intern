import { Check } from 'lucide-react';
import { PREAUTH_FLOW_STEPS, getFlowStepIndex } from '../utils/format';

export default function FlowStepper({ status }) {
  const isRejected = status === 'Rejected' || status === 'Rejected (no response)';
  const currentIdx = getFlowStepIndex(status);

  return (
    <div className="flow-stepper" aria-label="Pre-authorization lifecycle progress">
      {PREAUTH_FLOW_STEPS.map((stepLabel, idx) => {
        const done = !isRejected && currentIdx > idx;
        const current = !isRejected && currentIdx === idx;
        return (
          <div key={stepLabel} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div className={`flow-step ${done ? 'done' : ''} ${current ? 'current' : ''}`}>
              <span className="flow-step-dot">{done ? <Check size={12} /> : idx + 1}</span>
              <span>{stepLabel}</span>
            </div>
            {idx < PREAUTH_FLOW_STEPS.length - 1 && (
              <div className={`flow-step-line ${done ? 'done' : ''}`} />
            )}
          </div>
        );
      })}
      {status === 'Draft' && <span className="badge badge-slate" style={{ marginLeft: 8 }}>Draft</span>}
      {status === 'Query' && <span className="badge badge-warning" style={{ marginLeft: 8 }}>Query Open</span>}
      {status === 'Enhancement pending' && (
        <span className="badge badge-purple" style={{ marginLeft: 8 }}>Enhancement Pending</span>
      )}
      {isRejected && <span className="badge badge-danger" style={{ marginLeft: 8 }}>{status}</span>}
    </div>
  );
}
