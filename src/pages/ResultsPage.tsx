import {
  Download,
  FileCheck2,
  FileSpreadsheet,
  ScanEye,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { InteractiveImageInspector } from '../components/InteractiveImageInspector';
import {
  ComplianceStatusBadge,
  PPEItemStatusText,
} from '../components/StatusIndicator';
import { clearSessionResults, getReportDownloadUrl } from '../services/api';
import type { DetectionRecord, PageKey } from '../types/safety';

interface ResultsPageProps {
  results: DetectionRecord[];
  selectedResultId: string | null;
  onSelectResult: (id: string) => void;
  onSessionCleared: () => void;
  onNavigate: (page: PageKey) => void;
}

export function ResultsPage({
  results,
  selectedResultId,
  onSelectResult,
  onSessionCleared,
  onNavigate,
}: ResultsPageProps) {
  const [clearing, setClearing] = useState(false);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);

  const activeRecord =
    results.find((r) => r.id === selectedResultId) || results[0] || null;

  const handleClearSession = async () => {
    setClearing(true);
    try {
      await clearSessionResults();
      setSelectedWorkerId(null);
      onSessionCleared();
    } finally {
      setClearing(false);
    }
  };

  if (!activeRecord) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
        <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[#0B1E3B]">
            No Inspection Results Available
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Upload a construction-site image or video on the PPE Detection page to inspect annotated results, worker compliance, and export PDF or CSV reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('detection')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <ScanEye className="w-4 h-4" aria-hidden="true" />
          <span>Go to PPE Detection</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold text-[#0B1E3B] tracking-tight">
          Detection Results &amp; Compliance Reports
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Compare original and annotated media, review worker compliance, and download PDF or CSV reports.
        </p>
      </section>

      {/* Record Selector & Export Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
          <label
            htmlFor="result-select"
            className="text-xs font-semibold text-slate-600 whitespace-nowrap"
          >
            Inspection Record
          </label>
          <select
            id="result-select"
            value={activeRecord.id}
            onChange={(e) => {
              setSelectedWorkerId(null);
              onSelectResult(e.target.value);
            }}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 bg-white max-w-md truncate"
          >
            {results.map((r) => (
              <option key={r.id} value={r.id}>
                [{r.media_type.toUpperCase()}] {r.original_filename} —{' '}
                {r.summary.compliance_percentage.toFixed(1)}% compliance
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={getReportDownloadUrl('pdf', activeRecord.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download PDF Report</span>
          </a>

          <a
            href={getReportDownloadUrl('csv', activeRecord.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 hover:border-[#1D4ED8] hover:bg-blue-50/60 hover:text-[#1D4ED8] text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download CSV</span>
          </a>

          <button
            type="button"
            disabled={clearing}
            onClick={handleClearSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{clearing ? 'Clearing...' : 'Clear Session'}</span>
          </button>
        </div>
      </section>

      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Total Workers</div>
          <div className="text-2xl font-bold text-[#0B1E3B] font-mono tabular-nums">
            {activeRecord.summary.total_workers}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Compliant Workers</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {activeRecord.summary.compliant_workers}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Non-Compliant Workers</div>
          <div className="text-2xl font-bold text-red-700 font-mono tabular-nums">
            {activeRecord.summary.non_compliant_workers}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Avg Model Confidence</div>
          <div className="text-2xl font-bold text-[#1D4ED8] font-mono tabular-nums">
            {activeRecord.summary.average_confidence.toFixed(1)}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Overall Compliance</div>
          <div className="text-2xl font-bold text-[#0B1E3B] font-mono tabular-nums">
            {activeRecord.summary.compliance_percentage.toFixed(1)}%
          </div>
        </div>
      </section>

      {/* Interactive Media Comparison */}
      {activeRecord.media_type === 'image' ? (
        <InteractiveImageInspector
          originalUrl={activeRecord.original_url}
          annotatedUrl={activeRecord.annotated_url}
          dimensions={activeRecord.image_dimensions}
          workers={activeRecord.workers}
          detections={activeRecord.detections}
          selectedWorkerId={selectedWorkerId}
          onSelectWorker={setSelectedWorkerId}
        />
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-[#0B1E3B]">
              Original Uploaded Video
            </div>
            <div className="aspect-video bg-slate-100 flex items-center justify-center">
              <video
                src={activeRecord.original_url}
                controls
                className="w-full h-full object-contain bg-black"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-[#0B1E3B]">
              Annotated Output Video
            </div>
            <div className="aspect-video bg-slate-100 flex items-center justify-center">
              <video
                src={activeRecord.annotated_url}
                controls
                className="w-full h-full object-contain bg-black"
              />
            </div>
          </div>
        </section>
      )}

      {/* PPE-wise Detection Statistics */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-[#0B1E3B]">
          PPE-Wise Detection Statistics
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">PPE Category</th>
                <th className="py-2.5 px-3">Model Support</th>
                <th className="py-2.5 px-3 text-right">Detected (Workers)</th>
                <th className="py-2.5 px-3 text-right">Missing (Workers)</th>
                <th className="py-2.5 px-3 text-right">Not Identifiable</th>
                <th className="py-2.5 pl-3 text-right">Avg Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeRecord.ppe_summary.map((item) => (
                <tr key={item.category} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {item.category}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    {item.supported ? (
                      <span className="text-emerald-700 font-medium">Supported</span>
                    ) : (
                      <span className="text-amber-700 font-medium">Unsupported in weights</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                    {item.workers_detected}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700">
                    {item.workers_missing}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
                    {item.workers_not_identifiable}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-700">
                    {item.average_confidence !== null
                      ? `${item.average_confidence.toFixed(1)}%`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Worker-Wise Compliance Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#0B1E3B]">
            Worker Compliance Report
          </h3>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span className="text-emerald-700 font-medium">Green: Compliant</span>
            <span className="text-red-700 font-medium">Red: Non-Compliant</span>
            <span className="text-amber-700 font-medium">Amber: Inconclusive</span>
          </div>
        </div>

        {activeRecord.workers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Worker ID</th>
                  <th className="py-2.5 px-3">Helmet</th>
                  <th className="py-2.5 px-3">Safety Vest</th>
                  <th className="py-2.5 px-3">Goggles</th>
                  <th className="py-2.5 px-3">Gloves</th>
                  <th className="py-2.5 px-3">Safety Boots</th>
                  <th className="py-2.5 pl-3">Overall Compliance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRecord.workers.map((w) => {
                  const isFocused = selectedWorkerId === w.worker_id;
                  return (
                    <tr
                      key={w.worker_id}
                      onClick={() =>
                        activeRecord.media_type === 'image' &&
                        setSelectedWorkerId(isFocused ? null : w.worker_id)
                      }
                      className={`transition-colors ${
                        activeRecord.media_type === 'image' ? 'cursor-pointer' : ''
                      } ${isFocused ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className="py-3 pr-4 font-mono font-semibold text-[#0B1E3B]">
                        {w.worker_id}
                      </td>
                      <td className="py-3 px-3">
                        <PPEItemStatusText
                          status={w.helmet}
                          confidence={w.ppe_details['Helmet']?.confidence_pct}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <PPEItemStatusText
                          status={w.safety_vest}
                          confidence={w.ppe_details['Safety Vest']?.confidence_pct}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <PPEItemStatusText
                          status={w.goggles}
                          confidence={w.ppe_details['Safety Goggles']?.confidence_pct}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <PPEItemStatusText
                          status={w.gloves}
                          confidence={w.ppe_details['Gloves']?.confidence_pct}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <PPEItemStatusText
                          status={w.safety_boots}
                          confidence={w.ppe_details['Safety Boots']?.confidence_pct}
                        />
                      </td>
                      <td className="py-3 pl-3">
                        <ComplianceStatusBadge status={w.overall_status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            No workers were localized in this inspection record.
          </p>
        )}
      </section>
    </div>
  );
}
