"""
SafeSite AI - Video Processing Pipeline
Reads uploaded construction-site videos (MP4, AVI, MOV) via OpenCV, runs YOLOv11
inference frame-by-frame, aggregates worker compliance and frame-wise telemetry,
and exports a browser-playable H.264 MP4 annotated video via ffmpeg.
"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, List

import cv2

from detection import PPEDetectionEngine, TARGET_PPE_CLASSES


def process_video(
    engine: PPEDetectionEngine,
    input_path: Path,
    output_path: Path,
    conf_threshold: float = 0.25,
    sample_stride: int = 1,
) -> Dict[str, Any]:
    """
    Processes a video with YOLOv11 + OpenCV and writes an annotated MP4 video.
    Returns frame-wise detection records and overall video compliance summary.
    """
    health = engine.refresh_model()
    if engine.model is None or engine.status != "ready":
        raise RuntimeError(health["error_message"] or "YOLOv11 PPE model is not loaded.")

    cap = cv2.VideoCapture(str(input_path))
    if not cap.isOpened():
        raise ValueError(f"Unable to open video file '{input_path.name}'. Ensure it is a valid MP4, AVI, or MOV.")

    fps = cap.get(cv2.CAP_PROP_FPS)
    if not fps or fps <= 0 or fps > 120:
        fps = 24.0

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    if width <= 0 or height <= 0:
        cap.release()
        raise ValueError("Video stream has invalid frame dimensions.")

    # For very long high-fps videos on CPU, cap sampling stride while keeping smooth output
    if total_frames > 300 and sample_stride == 1:
        sample_stride = max(1, round(fps / 8))

    raw_output_path = output_path.with_name(f"{output_path.stem}_raw.mp4")
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(raw_output_path), fourcc, fps, (width, height))

    if not writer.isOpened():
        cap.release()
        raise RuntimeError("OpenCV VideoWriter failed to initialize output stream.")

    frame_results: List[Dict[str, Any]] = []
    last_annotated_payload: Dict[str, Any] | None = None
    last_annotated_frame = None

    peak_workers_frame: Dict[str, Any] | None = None
    max_workers_seen = -1
    all_confidences: List[float] = []
    cumulative_worker_detections = 0
    cumulative_compliant = 0
    cumulative_non_compliant = 0
    cumulative_inconclusive = 0

    ppe_totals: Dict[str, Dict[str, int]] = {
        cls_name: {"detected": 0, "missing": 0, "not_identifiable": 0, "raw_detections": 0}
        for cls_name in TARGET_PPE_CLASSES
    }

    frame_idx = 0
    processed_frames = 0

    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break

            should_infer = (frame_idx % sample_stride == 0) or (last_annotated_payload is None)
            if should_infer:
                annotated_frame, payload = engine.analyze_frame(frame, conf_threshold=conf_threshold)
                last_annotated_payload = payload
                last_annotated_frame = annotated_frame
                processed_frames += 1

                summary = payload["summary"]
                frame_entry = {
                    "frame_index": frame_idx,
                    "timestamp_sec": round(frame_idx / fps, 2),
                    "workers_detected": summary["total_workers"],
                    "compliant_workers": summary["compliant_workers"],
                    "non_compliant_workers": summary["non_compliant_workers"],
                    "inconclusive_workers": summary["inconclusive_workers"],
                    "compliance_percentage": summary["compliance_percentage"],
                    "average_confidence": summary["average_confidence"],
                    "objects_detected": summary["total_objects_detected"],
                }
                frame_results.append(frame_entry)

                if summary["average_confidence"] > 0:
                    all_confidences.append(summary["average_confidence"])

                cumulative_worker_detections += summary["total_workers"]
                cumulative_compliant += summary["compliant_workers"]
                cumulative_non_compliant += summary["non_compliant_workers"]
                cumulative_inconclusive += summary["inconclusive_workers"]

                for p_item in payload["ppe_summary"]:
                    cat = p_item["category"]
                    ppe_totals[cat]["detected"] += p_item["workers_detected"]
                    ppe_totals[cat]["missing"] += p_item["workers_missing"]
                    ppe_totals[cat]["not_identifiable"] += p_item["workers_not_identifiable"]
                    ppe_totals[cat]["raw_detections"] += p_item["raw_detections"]

                if summary["total_workers"] > max_workers_seen:
                    max_workers_seen = summary["total_workers"]
                    peak_workers_frame = payload
            else:
                # Reuse last annotations on skipped intermediate frames for smooth playback
                annotated_frame = last_annotated_frame if last_annotated_frame is not None else frame

            writer.write(annotated_frame)
            frame_idx += 1
    finally:
        cap.release()
        writer.release()

    if frame_idx == 0:
        if raw_output_path.exists():
            raw_output_path.unlink(missing_ok=True)
        raise ValueError("Uploaded video contains 0 readable frames.")

    # Transcode to H.264 MP4 for HTML5 <video> compatibility
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        cmd = [
            ffmpeg_bin,
            "-y",
            "-i",
            str(raw_output_path),
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(output_path),
        ]
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if proc.returncode == 0 and output_path.exists():
            raw_output_path.unlink(missing_ok=True)
        else:
            raw_output_path.replace(output_path)
    else:
        raw_output_path.replace(output_path)

    total_worker_observations = max(1, cumulative_worker_detections)
    overall_compliance = (
        round((cumulative_compliant / total_worker_observations) * 100.0, 1)
        if cumulative_worker_detections > 0
        else 0.0
    )
    avg_conf = round(sum(all_confidences) / len(all_confidences), 2) if all_confidences else 0.0

    representative_workers = peak_workers_frame["workers"] if peak_workers_frame else []
    rep_total = len(representative_workers)
    rep_compliant = sum(1 for w in representative_workers if w["overall_status"] == "Compliant")
    rep_non_compliant = sum(1 for w in representative_workers if w["overall_status"] == "Non-Compliant")
    rep_inconclusive = sum(1 for w in representative_workers if w["overall_status"] == "Inconclusive")

    ppe_summary = [
        {
            "category": cls_name,
            "supported": cls_name in engine.supported_ppe_classes,
            "raw_detections": ppe_totals[cls_name]["raw_detections"],
            "workers_detected": ppe_totals[cls_name]["detected"],
            "workers_missing": ppe_totals[cls_name]["missing"],
            "workers_not_identifiable": ppe_totals[cls_name]["not_identifiable"],
            "average_confidence": avg_conf if ppe_totals[cls_name]["raw_detections"] > 0 else None,
        }
        for cls_name in TARGET_PPE_CLASSES
    ]

    return {
        "video_metadata": {
            "width": width,
            "height": height,
            "fps": round(fps, 2),
            "total_frames": frame_idx,
            "processed_frames": processed_frames,
            "sample_stride": sample_stride,
            "duration_sec": round(frame_idx / fps, 2),
        },
        "frame_results": frame_results,
        "workers": representative_workers,
        "summary": {
            "total_workers": rep_total,
            "compliant_workers": rep_compliant,
            "non_compliant_workers": rep_non_compliant,
            "inconclusive_workers": rep_inconclusive,
            "compliance_percentage": overall_compliance,
            "violation_count": rep_non_compliant,
            "average_confidence": avg_conf,
            "cumulative_worker_observations": cumulative_worker_detections,
            "cumulative_compliant_observations": cumulative_compliant,
            "cumulative_non_compliant_observations": cumulative_non_compliant,
        },
        "ppe_summary": ppe_summary,
        "supported_ppe_classes": engine.supported_ppe_classes,
        "unsupported_ppe_classes": engine.unsupported_ppe_classes,
    }
