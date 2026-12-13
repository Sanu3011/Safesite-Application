import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { OverallComplianceStatus, PPEItemStatus } from '../types/safety';

export function ComplianceStatusBadge({
  status,
}: {
  status: OverallComplianceStatus;
}) {
  if (status === 'Compliant') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
        <span>Compliant</span>
      </span>
    );
  }
  if (status === 'Non-Compliant') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
        <span>Non-Compliant</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
      <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
      <span>Inconclusive</span>
    </span>
  );
}

export function PPEItemStatusText({
  status,
  confidence,
}: {
  status: PPEItemStatus;
  confidence?: number | null;
}) {
  if (status === 'Detected') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
        <span>Detected</span>
        {confidence !== null && confidence !== undefined && (
          <span className="font-mono tabular-nums text-[11px] text-slate-500">
            ({confidence.toFixed(0)}%)
          </span>
        )}
      </span>
    );
  }
  if (status === 'Missing') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />
        <span>Missing</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap">
      <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
      <span>Not identifiable</span>
    </span>
  );
}
