import { AlertCircle, CheckCircle2, RefreshCw, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { uploadModelWeights } from '../services/api';
import type { HealthResponse } from '../types/safety';

interface ModelSetupNoticeProps {
  health: HealthResponse;
  onModelUpdated: (nextHealth: HealthResponse) => void;
}

export function ModelSetupNotice({
  health,
  onModelUpdated,
}: ModelSetupNoticeProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleUploadWeights = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const res = await uploadModelWeights(file);
      onModelUpdated(res.health);
      setFeedback({ type: 'success', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to upload best.pt weights.',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRecheck = async () => {
    setChecking(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const data = (await res.json()) as HealthResponse;
      onModelUpdated(data);
    } catch {
      setFeedback({ type: 'error', text: 'Unable to reach Flask backend /api/health.' });
    } finally {
      setChecking(false);
    }
  };

  if (health.model_available) {
    return null;
  }

  return (
    <section
      aria-label="YOLOv11 Model Configuration Required"
      className="bg-white border border-amber-300 rounded-xl p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0B1E3B]">
              Trained YOLOv11 PPE Weights (best.pt) Required
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl">
              {health.error_message ||
                'SafeSite AI requires a trained YOLOv11 PPE model at backend/models/best.pt. General-object weights are intentionally rejected and fake detection results are never generated.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pt"
            onChange={handleUploadWeights}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1E3B] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uploading ? 'Verifying weights...' : 'Upload best.pt'}</span>
          </button>

          <button
            type="button"
            disabled={checking}
            onClick={handleRecheck}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Check Status</span>
          </button>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
        {health.setup_instructions.map((step, idx) => (
          <div key={idx} className="space-y-1">
            <div className="font-semibold text-[#0B1E3B]">
              0{idx + 1}. Setup Step
            </div>
            <p className="leading-relaxed">{step}</p>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 text-xs font-medium pt-1 ${
            feedback.type === 'success' ? 'text-emerald-700' : 'text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
}
