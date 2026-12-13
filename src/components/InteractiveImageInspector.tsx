import { Eye, EyeOff, Layers, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { RawDetection, WorkerCompliance } from '../types/safety';
import { ComplianceStatusBadge, PPEItemStatusText } from './StatusIndicator';

interface InteractiveImageInspectorProps {
  originalUrl: string;
  annotatedUrl: string;
  dimensions?: { width: number; height: number };
  workers: WorkerCompliance[];
  detections?: RawDetection[];
  selectedWorkerId: string | null;
  onSelectWorker: (workerId: string | null) => void;
}

const STATUS_STROKE: Record<string, string> = {
  Compliant: '#16A34A',
  'Non-Compliant': '#DC2626',
  Inconclusive: '#D97706',
};

const PPE_CLASS_COLORS: Record<string, string> = {
  Helmet: '#2563EB',
  'Safety Vest': '#0D9488',
  'Safety Goggles': '#7C3AED',
  Gloves: '#0284C7',
  'Safety Boots': '#4F46E5',
};

export function InteractiveImageInspector({
  originalUrl,
  annotatedUrl,
  dimensions,
  workers,
  detections = [],
  selectedWorkerId,
  onSelectWorker,
}: InteractiveImageInspectorProps) {
  const [viewMode, setViewMode] = useState<'interactive' | 'annotated' | 'compare'>('interactive');
  const [showPPEBoxes, setShowPPEBoxes] = useState(true);
  const [classFilter, setClassFilter] = useState<string>('All');

  const availableClasses = useMemo(() => {
    const names = new Set<string>(['All', 'Worker']);
    detections.forEach((d) => {
      if (d.kind === 'ppe_positive' || d.kind === 'ppe_negative') {
        names.add(d.class_name);
      }
    });
    return Array.from(names);
  }, [detections]);

  const filteredDetections = useMemo(() => {
    if (!showPPEBoxes) return [];
    return detections.filter((d) => {
      if (d.kind === 'person') return false;
      if (classFilter === 'All') return true;
      return d.class_name === classFilter;
    });
  }, [detections, showPPEBoxes, classFilter]);

  const showWorkerBoxes = classFilter === 'All' || classFilter === 'Worker';
  const focusedWorker = useMemo(
    () => workers.find((w) => w.worker_id === selectedWorkerId) || null,
    [workers, selectedWorkerId]
  );

  const imgW = dimensions?.width || 1280;
  const imgH = dimensions?.height || 720;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Inspector Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('interactive')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'interactive'
                ? 'bg-[#1D4ED8] text-white shadow-sm'
                : 'text-slate-700 hover:text-[#0B1E3B] hover:bg-white/60'
            }`}
          >
            Interactive Overlay
          </button>
          <button
            type="button"
            onClick={() => setViewMode('annotated')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'annotated'
                ? 'bg-[#1D4ED8] text-white shadow-sm'
                : 'text-slate-700 hover:text-[#0B1E3B] hover:bg-white/60'
            }`}
          >
            OpenCV Annotated
          </button>
          <button
            type="button"
            onClick={() => setViewMode('compare')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'compare'
                ? 'bg-[#1D4ED8] text-white shadow-sm'
                : 'text-slate-700 hover:text-[#0B1E3B] hover:bg-white/60'
            }`}
          >
            Side-by-Side
          </button>
        </div>

        {viewMode === 'interactive' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
              <select
                aria-label="Filter bounding box class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="border border-slate-300 hover:border-[#1D4ED8] rounded-md px-2.5 py-1 text-xs bg-white text-slate-800 transition-colors"
              >
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls === 'All' ? 'All Classes' : cls}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowPPEBoxes((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                showPPEBoxes
                  ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {showPPEBoxes ? (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{showPPEBoxes ? 'PPE Boxes On' : 'PPE Boxes Off'}</span>
            </button>

            {selectedWorkerId && (
              <button
                type="button"
                onClick={() => onSelectWorker(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0B1E3B] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <span>Clear {selectedWorkerId}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Viewport */}
      {viewMode === 'compare' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-slate-100">
          <div>
            <div className="px-3.5 py-2 bg-white border-b border-slate-200 text-xs font-semibold text-slate-700">
              Original Image
            </div>
            <img
              src={originalUrl}
              alt="Original construction site image"
              referrerPolicy="no-referrer"
              className="w-full max-h-[460px] object-contain"
            />
          </div>
          <div>
            <div className="px-3.5 py-2 bg-white border-b border-slate-200 text-xs font-semibold text-slate-700">
              YOLOv11 Annotated Output
            </div>
            <img
              src={annotatedUrl}
              alt="Annotated YOLOv11 PPE detection image"
              referrerPolicy="no-referrer"
              className="w-full max-h-[460px] object-contain"
            />
          </div>
        </div>
      ) : viewMode === 'annotated' ? (
        <div className="bg-slate-900 flex items-center justify-center p-2 sm:p-4">
          <img
            src={annotatedUrl}
            alt="Annotated YOLOv11 PPE detection image"
            referrerPolicy="no-referrer"
            className="w-full max-h-[520px] object-contain rounded"
          />
        </div>
      ) : (
        <div className="bg-slate-900 flex items-center justify-center p-2 sm:p-4">
          <div className="relative inline-block max-w-full">
            <img
              src={originalUrl}
              alt="Interactive YOLOv11 PPE inspection canvas"
              referrerPolicy="no-referrer"
              className="block max-h-[520px] w-auto max-w-full rounded"
            />
            <svg
              viewBox={`0 0 ${imgW} ${imgH}`}
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
            >
              {/* Color-coded PPE Bounding Boxes */}
              {filteredDetections.map((det) => {
                const [x1, y1, x2, y2] = det.bbox;
                const w = Math.max(1, x2 - x1);
                const h = Math.max(1, y2 - y1);
                const isViolation = det.kind === 'ppe_negative';
                const stroke = isViolation
                  ? '#DC2626'
                  : PPE_CLASS_COLORS[det.class_name] || '#2563EB';
                const label = `${det.class_name} ${det.confidence_pct.toFixed(0)}%`;
                const labelW = Math.max(64, label.length * 7.2 + 12);
                const labelY = Math.max(20, y1);

                return (
                  <g
                    key={`det-${det.id}`}
                    opacity={selectedWorkerId ? 0.35 : 0.95}
                    className="pointer-events-none"
                  >
                    <rect
                      x={x1}
                      y={y1}
                      width={w}
                      height={h}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={Math.max(2, imgW * 0.0022)}
                    />
                    <rect
                      x={x1}
                      y={labelY - 20}
                      width={labelW}
                      height={20}
                      fill={stroke}
                      rx={2}
                    />
                    <text
                      x={x1 + 5}
                      y={labelY - 6}
                      fill="#FFFFFF"
                      fontSize={12}
                      fontWeight={600}
                      fontFamily="monospace"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Interactive Worker Compliance Boxes */}
              {showWorkerBoxes &&
                workers.map((w) => {
                  const [x1, y1, x2, y2] = w.bbox;
                  const bw = Math.max(1, x2 - x1);
                  const bh = Math.max(1, y2 - y1);
                  const isSelected = selectedWorkerId === w.worker_id;
                  const dimmed =
                    selectedWorkerId !== null && selectedWorkerId !== w.worker_id;
                  const stroke = STATUS_STROKE[w.overall_status] || '#D97706';
                  const tag = `${w.worker_id} · ${w.overall_status}`;
                  const tagW = Math.max(96, tag.length * 7.8 + 14);
                  const tagY = Math.max(24, y1);

                  return (
                    <g
                      key={w.worker_id}
                      opacity={dimmed ? 0.25 : 1}
                      onClick={() =>
                        onSelectWorker(isSelected ? null : w.worker_id)
                      }
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x={x1}
                        y={y1}
                        width={bw}
                        height={bh}
                        fill={isSelected ? `${stroke}22` : 'transparent'}
                        stroke={stroke}
                        strokeWidth={
                          isSelected
                            ? Math.max(4, imgW * 0.004)
                            : Math.max(2.5, imgW * 0.0028)
                        }
                      />
                      <rect
                        x={x1}
                        y={tagY - 24}
                        width={tagW}
                        height={24}
                        fill={stroke}
                        rx={3}
                      />
                      <text
                        x={x1 + 6}
                        y={tagY - 7}
                        fill="#FFFFFF"
                        fontSize={13}
                        fontWeight={700}
                        fontFamily="sans-serif"
                      >
                        {tag}
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>
        </div>
      )}

      {/* Focused Worker Strip or Class Color Legend */}
      {focusedWorker ? (
        <div className="px-4 py-3 bg-blue-50/70 border-t border-blue-200 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-mono font-bold text-[#0B1E3B]">
              {focusedWorker.worker_id}
            </span>
            <ComplianceStatusBadge status={focusedWorker.overall_status} />
            <span className="text-slate-400" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-slate-500">Helmet:</span>
              <PPEItemStatusText status={focusedWorker.helmet} />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-slate-500">Vest:</span>
              <PPEItemStatusText status={focusedWorker.safety_vest} />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-slate-500">Goggles:</span>
              <PPEItemStatusText status={focusedWorker.goggles} />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-slate-500">Gloves:</span>
              <PPEItemStatusText status={focusedWorker.gloves} />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-slate-500">Boots:</span>
              <PPEItemStatusText status={focusedWorker.safety_boots} />
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectWorker(null)}
            className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
          >
            Show All
          </button>
        </div>
      ) : (
        workers.length > 0 &&
        viewMode === 'interactive' && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-slate-500">
                Click any worker box or table row to inspect:
              </span>
              {Object.entries(PPE_CLASS_COLORS).map(([cls, hex]) => (
                <span key={cls} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: hex }}
                    aria-hidden="true"
                  />
                  <span>{cls}</span>
                </span>
              ))}
            </div>
            <span className="font-mono tabular-nums text-slate-500">
              {workers.length} workers · {detections.length} detections
            </span>
          </div>
        )
      )}
    </div>
  );
}
