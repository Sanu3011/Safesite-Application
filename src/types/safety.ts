export type PageKey = 'home' | 'dashboard' | 'detection' | 'results' | 'about';

export type PPEItemStatus = 'Detected' | 'Missing' | 'Not identifiable';
export type OverallComplianceStatus = 'Compliant' | 'Non-Compliant' | 'Inconclusive';

export interface HealthResponse {
  backend: string;
  engine: string;
  model_available: boolean;
  status: 'ready' | 'missing_weights' | 'invalid_weights' | 'load_error' | 'uninitialized';
  weights_path: string;
  weights_exists: boolean;
  error_message: string | null;
  target_ppe_classes: string[];
  supported_ppe_classes: string[];
  unsupported_ppe_classes: string[];
  negative_classes_supported: string[];
  supports_person_class: boolean;
  model_raw_classes: string[];
  setup_instructions: string[];
}

export interface RawDetection {
  id: number;
  raw_class: string;
  class_name: string;
  kind: 'ppe_positive' | 'ppe_negative' | 'person' | 'other';
  confidence: number;
  confidence_pct: number;
  bbox: [number, number, number, number];
  status: string;
}

export interface PPEDetailItem {
  status: PPEItemStatus;
  confidence_pct: number | null;
  model_supported: boolean;
}

export interface WorkerCompliance {
  worker_id: string;
  bbox: [number, number, number, number];
  person_confidence: number | null;
  localization_source: string;
  helmet: PPEItemStatus;
  safety_vest: PPEItemStatus;
  goggles: PPEItemStatus;
  gloves: PPEItemStatus;
  safety_boots: PPEItemStatus;
  ppe_details: Record<string, PPEDetailItem>;
  overall_status: OverallComplianceStatus;
  notes: string | null;
}

export interface PPESummaryItem {
  category: string;
  supported: boolean;
  raw_detections: number;
  workers_detected: number;
  workers_missing: number;
  workers_not_identifiable: number;
  average_confidence: number | null;
}

export interface FrameResult {
  frame_index: number;
  timestamp_sec: number;
  workers_detected: number;
  compliant_workers: number;
  non_compliant_workers: number;
  inconclusive_workers: number;
  compliance_percentage: number;
  average_confidence: number;
  objects_detected: number;
}

export interface DetectionSummary {
  total_workers: number;
  compliant_workers: number;
  non_compliant_workers: number;
  inconclusive_workers: number;
  compliance_percentage: number;
  violation_count: number;
  average_confidence: number;
  total_objects_detected?: number;
  cumulative_worker_observations?: number;
  cumulative_compliant_observations?: number;
  cumulative_non_compliant_observations?: number;
}

export interface VideoMetadata {
  width: number;
  height: number;
  fps: number;
  total_frames: number;
  processed_frames: number;
  sample_stride: number;
  duration_sec: number;
}

export interface DetectionRecord {
  id: string;
  media_type: 'image' | 'video';
  original_filename: string;
  created_at: string;
  confidence_threshold: number;
  original_url: string;
  annotated_url: string;
  image_dimensions?: { width: number; height: number };
  video_metadata?: VideoMetadata;
  detections?: RawDetection[];
  frame_results?: FrameResult[];
  workers: WorkerCompliance[];
  summary: DetectionSummary;
  ppe_summary: PPESummaryItem[];
  supported_ppe_classes: string[];
  unsupported_ppe_classes: string[];
}

export interface PPEBreakdownStat {
  category: string;
  detected: number;
  missing: number;
  not_identifiable: number;
}

export interface DashboardStats {
  total_images_processed: number;
  total_videos_processed: number;
  total_workers_detected: number;
  compliant_workers: number;
  non_compliant_workers: number;
  inconclusive_workers: number;
  ppe_compliance_percentage: number;
  ppe_violation_count: number;
  ppe_breakdown: PPEBreakdownStat[];
}

export interface SessionResultsResponse {
  results: DetectionRecord[];
  stats: DashboardStats;
}
