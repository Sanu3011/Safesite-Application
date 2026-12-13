import type {
  DetectionRecord,
  HealthResponse,
  SessionResultsResponse,
} from '../types/safety';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Unexpected server response (${res.status}).`);
  }
  if (!res.ok) {
    const errObj = data as { error?: string } | null;
    throw new Error(errObj?.error || `Request failed with status ${res.status}.`);
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health', { cache: 'no-store' });
  return parseJsonOrThrow<HealthResponse>(res);
}

export async function fetchSessionResults(): Promise<SessionResultsResponse> {
  const res = await fetch('/api/results', { cache: 'no-store' });
  return parseJsonOrThrow<SessionResultsResponse>(res);
}

export async function detectImage(
  file: File,
  confidence: number
): Promise<DetectionRecord> {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('confidence', String(confidence));

  const res = await fetch('/api/detect/image', {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow<DetectionRecord>(res);
}

export async function detectVideo(
  file: File,
  confidence: number,
  sampleStride: number
): Promise<DetectionRecord> {
  const formData = new FormData();
  formData.append('video', file);
  formData.append('confidence', String(confidence));
  formData.append('sample_stride', String(sampleStride));

  const res = await fetch('/api/detect/video', {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow<DetectionRecord>(res);
}

export async function uploadModelWeights(
  file: File
): Promise<{ message: string; health: HealthResponse }> {
  const formData = new FormData();
  formData.append('model', file);

  const res = await fetch('/api/model/upload', {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow<{ message: string; health: HealthResponse }>(res);
}

export async function clearSessionResults(): Promise<{ message: string }> {
  const res = await fetch('/api/session/clear', { method: 'POST' });
  return parseJsonOrThrow<{ message: string }>(res);
}

export function getReportDownloadUrl(
  format: 'pdf' | 'csv',
  resultId?: string
): string {
  const params = new URLSearchParams({ format });
  if (resultId) {
    params.set('id', resultId);
  }
  return `/api/download/report?${params.toString()}`;
}
