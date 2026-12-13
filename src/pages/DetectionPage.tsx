import {
  AlertCircle,
  ArrowRight,
  FileImage,
  FileVideo,
  Image as ImageIcon,
  Loader2,
  ScanEye,
  UploadCloud,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { InteractiveImageInspector } from '../components/InteractiveImageInspector';
import { ModelSetupNotice } from '../components/ModelSetupNotice';
import {
  ComplianceStatusBadge,
  PPEItemStatusText,
} from '../components/StatusIndicator';
import { detectImage, detectVideo } from '../services/api';
import type { DetectionRecord, HealthResponse } from '../types/safety';

interface DetectionPageProps {
  health: HealthResponse | null;
  onModelUpdated: (nextHealth: HealthResponse) => void;
  onDetectionComplete: (record: DetectionRecord) => void;
  onOpenResults: (id: string) => void;
}

type DetectionMode = 'image' | 'video';

const SAMPLE_IMAGES = [
  {
    label: 'Site Inspection Team',
    url: '/src/assets/images/safesite_hero_banner_1796996719717.jpg',
    filename: 'site_inspection_team.jpg',
  },
  {
    label: 'PPE Equipment Kit',
    url: '/src/assets/images/ppe_equipment_overview_1796996719436.jpg',
    filename: 'ppe_equipment_kit.jpg',
  },
];

export function DetectionPage({
  health,
  onModelUpdated,
  onDetectionComplete,
  onOpenResults,
}: DetectionPageProps) {
  const [mode, setMode] = useState<DetectionMode>('image');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number>(0.25);
  const [sampleStride, setSampleStride] = useState<number>(2);
  const [processing, setProcessing] = useState<boolean>(false);
  const [loadingSample, setLoadingSample] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DetectionRecord | null>(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleModeChange = (nextMode: DetectionMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setError(null);
    setResult(null);
    setSelectedWorkerId(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validateAndSelectFile = (file: File) => {
    const lower = file.name.toLowerCase();
    if (mode === 'image') {
      if (!/\.(jpg|jpeg|png)$/.test(lower)) {
        setError('Unsupported image format. Please select a JPG, JPEG, or PNG file.');
        return;
      }
    } else {
      if (!/\.(mp4|avi|mov)$/.test(lower)) {
        setError('Unsupported video format. Please select an MP4, AVI, or MOV file.');
        return;
      }
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setError(null);
    setResult(null);
    setSelectedWorkerId(null);
  };

  const handleLoadSampleImage = async (sample: (typeof SAMPLE_IMAGES)[number]) => {
    setLoadingSample(true);
    setError(null);
    try {
      const resp = await fetch(sample.url);
      if (!resp.ok) throw new Error('Could not load sample image.');
      const blob = await resp.blob();
      const file = new File([blob], sample.filename, { type: blob.type || 'image/jpeg' });
      validateAndSelectFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample image.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) validateAndSelectFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndSelectFile(file);
  };

  const handleRunDetection = async () => {
    if (!selectedFile) {
      setError(`Please upload a ${mode === 'image' ? 'JPG/JPEG/PNG image' : 'MP4/AVI/MOV video'} first.`);
      return;
    }

    setProcessing(true);
    setError(null);
    setSelectedWorkerId(null);

    try {
      const record =
        mode === 'image'
          ? await detectImage(selectedFile, confidence)
          : await detectVideo(selectedFile, confidence, sampleStride);

      setResult(record);
      onDetectionComplete(record);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Detection failed while communicating with the Flask YOLOv11 backend.'
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1E3B] tracking-tight">
            PPE Detection
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Run YOLOv11 (`best.pt`) object detection and worker compliance analysis on construction images and videos.
          </p>
        </div>

        {health && (
          <div className="text-xs text-slate-500 whitespace-nowrap">
            {health.model_available
              ? `best.pt loaded · ${health.supported_ppe_classes.length}/5 PPE classes`
              : 'Model weights missing'}
          </div>
        )}
      </section>

      {health && !health.model_available && (
        <ModelSetupNotice health={health} onModelUpdated={onModelUpdated} />
      )}

      {/* Detection Mode & Inference Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => handleModeChange('image')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'image'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1E3B] hover:bg-white/60'
              }`}
            >
              <FileImage className="w-4 h-4" aria-hidden="true" />
              <span>Image Detection</span>
            </button>

            <button
              type="button"
              onClick={() => handleModeChange('video')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'video'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1E3B] hover:bg-white/60'
              }`}
            >
              <FileVideo className="w-4 h-4" aria-hidden="true" />
              <span>Video Detection</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <span className="whitespace-nowrap">Confidence Threshold</span>
              <input
                type="range"
                min={0.1}
                max={0.85}
                step={0.05}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                className="w-28 accent-[#1D4ED8]"
              />
              <span className="font-mono tabular-nums text-[#1D4ED8] w-10">
                {(confidence * 100).toFixed(0)}%
              </span>
            </label>

            {mode === 'video' && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span className="whitespace-nowrap">Frame Sampling</span>
                <select
                  value={sampleStride}
                  onChange={(e) => setSampleStride(Number(e.target.value))}
                  className="border border-slate-300 hover:border-[#1D4ED8] rounded-md px-2.5 py-1.5 text-xs bg-white text-slate-800 transition-colors"
                >
                  <option value={1}>Every frame</option>
                  <option value={2}>Every 2nd frame</option>
                  <option value={5}>Every 5th frame</option>
                  <option value={10}>Every 10th frame</option>
                </select>
              </label>
            )}
          </div>
        </div>

        {/* Upload + Preview / Action Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className="border-2 border-dashed border-slate-300 hover:border-[#1D4ED8] hover:bg-blue-50/40 rounded-xl p-8 text-center cursor-pointer transition-all bg-slate-50/70"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={mode === 'image' ? '.jpg,.jpeg,.png' : '.mp4,.avi,.mov'}
                onChange={handleFileInputChange}
                className="hidden"
              />
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center mx-auto mb-3">
                <UploadCloud className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="text-sm font-semibold text-[#0B1E3B] truncate px-2">
                {selectedFile
                  ? selectedFile.name
                  : mode === 'image'
                    ? 'Upload Construction Site Image'
                    : 'Upload Construction Site Video'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'image'
                  ? 'Drag and drop or click to select JPG, JPEG, or PNG'
                  : 'Drag and drop or click to select MP4, AVI, or MOV'}
              </p>
              {selectedFile && (
                <div className="text-xs text-[#1D4ED8] font-mono tabular-nums mt-2 font-medium">
                  {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                </div>
              )}
            </div>

            {mode === 'image' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">Sample media:</span>
                {SAMPLE_IMAGES.map((sample) => (
                  <button
                    key={sample.filename}
                    type="button"
                    disabled={loadingSample || processing}
                    onClick={() => void handleLoadSampleImage(sample)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:border-[#1D4ED8] hover:bg-blue-50/60 hover:text-[#1D4ED8] text-slate-700 font-medium transition-all whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                    <span>{sample.label}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={!selectedFile || processing}
              onClick={handleRunDetection}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#0B1E3B] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>
                    {mode === 'image'
                      ? 'Running YOLOv11 Image Inference...'
                      : 'Processing Video Frames with YOLOv11...'}
                  </span>
                </>
              ) : (
                <>
                  <ScanEye className="w-4 h-4" aria-hidden="true" />
                  <span>{mode === 'image' ? 'Detect PPE' : 'Start Detection'}</span>
                </>
              )}
            </button>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Media Viewport (Input Preview / Video Comparison) */}
          <div className="lg:col-span-7 space-y-4">
            {result && result.media_type === 'image' ? (
              <InteractiveImageInspector
                originalUrl={result.original_url}
                annotatedUrl={result.annotated_url}
                dimensions={result.image_dimensions}
                workers={result.workers}
                detections={result.detections}
                selectedWorkerId={selectedWorkerId}
                onSelectWorker={setSelectedWorkerId}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                  <div className="px-3.5 py-2 border-b border-slate-200 bg-white text-xs font-semibold text-slate-700">
                    Original {mode === 'image' ? 'Image' : 'Video'} Preview
                  </div>
                  <div className="aspect-video flex items-center justify-center bg-slate-100">
                    {previewUrl ? (
                      mode === 'image' ? (
                        <img
                          src={previewUrl}
                          alt="Uploaded site preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <video
                          src={previewUrl}
                          controls
                          className="w-full h-full object-contain bg-black"
                        />
                      )
                    ) : (
                      <span className="text-xs text-slate-400">
                        No media uploaded yet
                      </span>
                    )}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                  <div className="px-3.5 py-2 border-b border-slate-200 bg-white text-xs font-semibold text-slate-700">
                    Annotated YOLOv11 Output
                  </div>
                  <div className="aspect-video flex items-center justify-center bg-slate-100">
                    {processing ? (
                      <div className="text-center space-y-2 px-4">
                        <Loader2 className="w-6 h-6 text-[#1E3A8A] animate-spin mx-auto" />
                        <p className="text-xs text-slate-600">
                          Running YOLOv11 detection...
                        </p>
                      </div>
                    ) : result && result.media_type === 'video' ? (
                      <video
                        src={result.annotated_url}
                        controls
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">
                        Output appears after inference
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Inference Results Output */}
      {result && (
        <section className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0B1E3B]">
                  Detection &amp; Compliance Summary
                </h3>
                <p className="text-xs text-slate-500">
                  File: {result.original_filename} · Avg confidence{' '}
                  <span className="font-mono tabular-nums">
                    {result.summary.average_confidence.toFixed(1)}%
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenResults(result.id)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <span>Open Full Results &amp; Export</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">Workers Detected</div>
                <div className="text-xl font-bold text-[#0B1E3B] font-mono tabular-nums">
                  {result.summary.total_workers}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Compliant</div>
                <div className="text-xl font-bold text-emerald-700 font-mono tabular-nums">
                  {result.summary.compliant_workers}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Non-Compliant</div>
                <div className="text-xl font-bold text-red-700 font-mono tabular-nums">
                  {result.summary.non_compliant_workers}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Compliance Rate</div>
                <div className="text-xl font-bold text-[#1D4ED8] font-mono tabular-nums">
                  {result.summary.compliance_percentage.toFixed(1)}%
                </div>
              </div>
            </div>

            {result.unsupported_ppe_classes.length > 0 && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                Unsupported classes in loaded weights:{' '}
                <span className="font-semibold">
                  {result.unsupported_ppe_classes.join(', ')}
                </span>
                . These categories are marked as &ldquo;Not identifiable&rdquo; rather than simulated.
              </div>
            )}
          </div>

          {/* Worker-Wise PPE Compliance Table (Interactive Selection) */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#0B1E3B]">
                Worker-Wise PPE Compliance Analysis
              </h3>
              {result.media_type === 'image' && result.workers.length > 0 && (
                <span className="text-xs text-slate-500">
                  Click a worker row to highlight their bounding box
                </span>
              )}
            </div>
            {result.workers.length > 0 ? (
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
                      <th className="py-2.5 pl-3">Overall Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.workers.map((w) => {
                      const isFocused = selectedWorkerId === w.worker_id;
                      return (
                        <tr
                          key={w.worker_id}
                          onClick={() =>
                            result.media_type === 'image' &&
                            setSelectedWorkerId(isFocused ? null : w.worker_id)
                          }
                          className={`transition-colors ${
                            result.media_type === 'image' ? 'cursor-pointer' : ''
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
                No workers were localized in this media at the selected confidence threshold.
              </p>
            )}
          </div>

          {/* Image Raw Detections OR Video Frame-wise Results */}
          {result.media_type === 'image' && result.detections && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-[#0B1E3B]">
                Detected Objects &amp; Bounding Boxes
              </h3>
              {result.detections.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-4">#</th>
                        <th className="py-2.5 px-3">Class Name</th>
                        <th className="py-2.5 px-3">Confidence</th>
                        <th className="py-2.5 px-3">Bounding Box [x1, y1, x2, y2]</th>
                        <th className="py-2.5 pl-3">Detection Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.detections.map((det) => (
                        <tr key={det.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500">
                            {det.id}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">
                            {det.class_name}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                            {det.confidence_pct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-600">
                            [{det.bbox.join(', ')}]
                          </td>
                          <td className="py-2.5 pl-3 text-xs font-medium text-slate-700">
                            {det.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-600">
                  No PPE or worker bounding boxes exceeded the confidence threshold.
                </p>
              )}
            </div>
          )}

          {result.media_type === 'video' && result.frame_results && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#0B1E3B]">
                  Frame-Wise Video Detection Results
                </h3>
                {result.video_metadata && (
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {result.video_metadata.processed_frames} sampled /{' '}
                    {result.video_metadata.total_frames} total frames ·{' '}
                    {result.video_metadata.fps} FPS · {result.video_metadata.duration_sec}s
                  </span>
                )}
              </div>

              {result.frame_results.length > 0 && (
                <>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={result.frame_results}
                        margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis
                          dataKey="timestamp_sec"
                          tickFormatter={(v) => `${v}s`}
                          tick={{ fontSize: 11, fill: '#475569' }}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tickFormatter={(v) => `${v}%`}
                          tick={{ fontSize: 11, fill: '#475569' }}
                        />
                        <Tooltip
                          formatter={(value) => [`${value ?? 0}%`, 'Compliance']}
                          labelFormatter={(label) => `Timestamp: ${label}s`}
                        />
                        <Area
                          type="monotone"
                          dataKey="compliance_percentage"
                          stroke="#1E3A8A"
                          fill="#DBEAFE"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="overflow-x-auto max-h-64">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 font-semibold text-slate-500">
                          <th className="py-2 pr-3">Frame</th>
                          <th className="py-2 px-3">Time</th>
                          <th className="py-2 px-3 text-right">Workers</th>
                          <th className="py-2 px-3 text-right">Compliant</th>
                          <th className="py-2 px-3 text-right">Non-Compliant</th>
                          <th className="py-2 pl-3 text-right">Compliance %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {result.frame_results.map((fr) => (
                          <tr key={fr.frame_index}>
                            <td className="py-2 pr-3 text-slate-700">#{fr.frame_index}</td>
                            <td className="py-2 px-3 text-slate-600">{fr.timestamp_sec}s</td>
                            <td className="py-2 px-3 text-right">{fr.workers_detected}</td>
                            <td className="py-2 px-3 text-right text-emerald-700">
                              {fr.compliant_workers}
                            </td>
                            <td className="py-2 px-3 text-right text-red-700">
                              {fr.non_compliant_workers}
                            </td>
                            <td className="py-2 pl-3 text-right font-semibold">
                              {fr.compliance_percentage.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
