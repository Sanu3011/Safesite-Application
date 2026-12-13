import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileImage,
  FileVideo,
  HardHat,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ModelSetupNotice } from '../components/ModelSetupNotice';
import type {
  DashboardStats,
  DetectionRecord,
  HealthResponse,
  PageKey,
} from '../types/safety';

interface DashboardPageProps {
  health: HealthResponse | null;
  stats: DashboardStats;
  results: DetectionRecord[];
  loading: boolean;
  onNavigate: (page: PageKey) => void;
  onSelectResult: (id: string) => void;
  onModelUpdated: (nextHealth: HealthResponse) => void;
}

const COMPLIANCE_COLORS = {
  Compliant: '#16A34A',
  'Non-Compliant': '#DC2626',
  Inconclusive: '#D97706',
};

export function DashboardPage({
  health,
  stats,
  results,
  loading,
  onNavigate,
  onSelectResult,
  onModelUpdated,
}: DashboardPageProps) {
  const hasData = results.length > 0;
  const hasWorkers = stats.total_workers_detected > 0;

  const pieData = [
    { name: 'Compliant', value: stats.compliant_workers },
    { name: 'Non-Compliant', value: stats.non_compliant_workers },
    { name: 'Inconclusive', value: stats.inconclusive_workers },
  ].filter((d) => d.value > 0);

  const safetyRating = !hasWorkers
    ? 'No Active Inspections'
    : stats.ppe_compliance_percentage >= 90
      ? 'High Compliance'
      : stats.ppe_compliance_percentage >= 70
        ? 'Moderate Risk'
        : 'Action Required';

  return (
    <div className="space-y-8">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#0B1E3B] tracking-tight">
            Safety Compliance Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Session overview computed from temporary YOLOv11 detection outputs.
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {health && (
            <span className="text-xs text-slate-500 whitespace-nowrap">
              {health.model_available
                ? `best.pt active · ${health.supported_ppe_classes.length}/5 PPE classes`
                : 'Awaiting best.pt weights'}
            </span>
          )}
          <button
            type="button"
            onClick={() => onNavigate('detection')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <span>New Inspection</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {health && !health.model_available && (
        <ModelSetupNotice health={health} onModelUpdated={onModelUpdated} />
      )}

      {/* KPI Summary Grid */}
      <section aria-label="Session Statistics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 hover:border-blue-300 transition-colors rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Images Processed</span>
              <span className="p-2 rounded-lg bg-blue-50 text-[#1D4ED8]">
                <FileImage className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-bold text-[#0B1E3B] font-mono tabular-nums">
                {loading ? '—' : stats.total_images_processed}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">JPG, JPEG, PNG</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 hover:border-blue-300 transition-colors rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Videos Processed</span>
              <span className="p-2 rounded-lg bg-blue-50 text-[#1D4ED8]">
                <FileVideo className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-bold text-[#0B1E3B] font-mono tabular-nums">
                {loading ? '—' : stats.total_videos_processed}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">MP4, AVI, MOV</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 hover:border-blue-300 transition-colors rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Workers Detected</span>
              <span className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
                <Users className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-bold text-[#0B1E3B] font-mono tabular-nums">
                {loading ? '—' : stats.total_workers_detected}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Spatially evaluated</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 hover:border-emerald-300 transition-colors rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>PPE Compliance</span>
              <span className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {loading
                  ? '—'
                  : hasWorkers
                    ? `${stats.ppe_compliance_percentage.toFixed(1)}%`
                    : '0.0%'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {stats.compliant_workers} compliant workers
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 hover:border-red-300 transition-colors rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>PPE Violations</span>
              <span className="p-2 rounded-lg bg-red-50 text-red-700">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-bold text-red-700 font-mono tabular-nums">
                {loading ? '—' : stats.ppe_violation_count}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Missing required PPE</div>
            </div>
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="space-y-1 mb-4">
            <h3 className="text-base font-semibold text-[#0B1E3B]">
              PPE Compliance Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Worker compliance distribution across current session detections
            </p>
          </div>

          <div className="h-64 flex items-center justify-center flex-1">
            {hasWorkers && pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {pieData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          COMPLIANCE_COLORS[
                            entry.name as keyof typeof COMPLIANCE_COLORS
                          ] || '#64748B'
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [`${value ?? 0} workers`, 'Count']}
                  />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center space-y-2 px-4">
                <Users className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-700">
                  No worker compliance data yet
                </p>
                <p className="text-xs text-slate-500">
                  Process an image or video on the PPE Detection page to generate compliance statistics.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="space-y-1 mb-4">
            <h3 className="text-base font-semibold text-[#0B1E3B]">
              PPE Detection Summary by Category
            </h3>
            <p className="text-xs text-slate-500">
              Detected vs missing personal protective equipment items per worker
            </p>
          </div>

          <div className="h-64 flex items-center justify-center flex-1">
            {hasWorkers ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.ppe_breakdown}
                  margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <Tooltip />
                  <Legend verticalAlign="bottom" height={36} />
                  <Bar
                    dataKey="detected"
                    name="Detected"
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="missing"
                    name="Missing"
                    fill="#DC2626"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="not_identifiable"
                    name="Not Identifiable"
                    fill="#D97706"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center space-y-2 px-4">
                <HardHat className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-700">
                  No category detections recorded
                </p>
                <p className="text-xs text-slate-500">
                  Bar chart metrics populate automatically from real YOLOv11 inference outputs.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Detection Activity & Safety Status Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#0B1E3B]">
                Recent Detection Activity
              </h3>
              <p className="text-xs text-slate-500">
                Click any processed inspection to review worker-wise compliance and export reports
              </p>
            </div>
            {hasData && (
              <button
                type="button"
                onClick={() => onNavigate('results')}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
              >
                View All Results
              </button>
            )}
          </div>

          {hasData ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-4">Media File</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3 text-right">Workers</th>
                    <th className="py-2.5 px-3 text-right">Compliance</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.slice(0, 6).map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => onSelectResult(item.id)}
                      className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 truncate max-w-[200px]">
                          {item.original_filename}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {new Date(item.created_at).toLocaleTimeString()}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 capitalize">
                        {item.media_type}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {item.summary.total_workers}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1E3B]">
                        {item.summary.compliance_percentage.toFixed(1)}%
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <span className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap">
                          Inspect
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center space-y-3 border-t border-slate-100">
              <p className="text-sm text-slate-600">
                No images or videos have been inspected in this session yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('detection')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors"
              >
                <span>Run First Detection</span>
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-[#0B1E3B]">
              Safety Status Overview
            </h3>
            <p className="text-xs text-slate-500">
              Current site status &amp; active YOLOv11 PPE class coverage
            </p>
          </div>

          <div className="py-3 border-y border-slate-200 flex items-center justify-between gap-4">
            <span className="text-sm text-slate-600">Site Safety Status</span>
            <span
              className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                !hasWorkers
                  ? 'text-slate-700'
                  : stats.ppe_compliance_percentage >= 90
                    ? 'text-emerald-700'
                    : stats.ppe_compliance_percentage >= 70
                      ? 'text-amber-700'
                      : 'text-red-700'
              }`}
            >
              {!hasWorkers ? (
                <HelpCircle className="w-4 h-4 text-slate-400" />
              ) : stats.ppe_compliance_percentage >= 90 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              )}
              <span>{safetyRating}</span>
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">
              Target PPE Detection Classes (best.pt)
            </div>
            <ul className="divide-y divide-slate-100 text-sm">
              {(health?.target_ppe_classes || [
                'Helmet',
                'Safety Vest',
                'Safety Goggles',
                'Gloves',
                'Safety Boots',
              ]).map((clsName) => {
                const isSupported =
                  health?.supported_ppe_classes.includes(clsName) ?? false;
                return (
                  <li
                    key={clsName}
                    className="py-2 flex items-center justify-between gap-3"
                  >
                    <span className="text-slate-800 font-medium">{clsName}</span>
                    {health?.model_available ? (
                      isSupported ? (
                        <span className="text-xs font-medium text-emerald-700">
                          Supported
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-amber-700">
                          Unsupported in weights
                        </span>
                      )
                    ) : (
                      <span className="text-xs text-slate-500">
                        Pending best.pt
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
