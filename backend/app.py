"""
SafeSite AI - Flask Backend Application
Provides YOLOv11 PPE image & video detection, compliance analysis, temporary
local file management (no database), session statistics, and PDF/CSV reports.
"""

from __future__ import annotations

import atexit
import json
import os
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import cv2
from flask import Flask, jsonify, redirect, request, send_file, send_from_directory
from flask_cors import CORS
from werkzeug.utils import secure_filename

from detection import PPEDetectionEngine, TARGET_PPE_CLASSES
from report_generator import generate_csv_report, generate_pdf_report
from video_processing import process_video

BASE_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BASE_DIR / "uploads"
OUTPUTS_DIR = BASE_DIR / "outputs"
REPORTS_DIR = BASE_DIR / "reports"
MODELS_DIR = BASE_DIR / "models"
SESSION_FILE = OUTPUTS_DIR / "session_results.json"

for folder in (UPLOADS_DIR, OUTPUTS_DIR, REPORTS_DIR, MODELS_DIR):
    folder.mkdir(parents=True, exist_ok=True)

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png"}
ALLOWED_VIDEO_EXTS = {".mp4", ".avi", ".mov"}
TEMP_FILE_MAX_AGE_SECONDS = 60 * 60 * 6  # 6 hours periodic cleanup

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 250 * 1024 * 1024  # 250 MB upload cap
CORS(app)

engine = PPEDetectionEngine(MODELS_DIR)
_session_lock = threading.Lock()


def _load_session_results() -> List[Dict[str, Any]]:
    if not SESSION_FILE.exists():
        return []
    try:
        data = json.loads(SESSION_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_session_results(records: List[Dict[str, Any]]) -> None:
    SESSION_FILE.write_text(json.dumps(records, indent=2), encoding="utf-8")


def _append_session_result(record: Dict[str, Any]) -> None:
    with _session_lock:
        records = _load_session_results()
        records.insert(0, record)
        # Keep the most recent 50 session items to bound temporary disk usage
        _save_session_results(records[:50])


def cleanup_expired_files(max_age_seconds: int = TEMP_FILE_MAX_AGE_SECONDS) -> int:
    """Removes temporary upload, output, and report artifacts older than max_age_seconds."""
    now = time.time()
    removed = 0
    for folder in (UPLOADS_DIR, OUTPUTS_DIR, REPORTS_DIR):
        for item in folder.iterdir():
            if item.name in (".gitkeep", SESSION_FILE.name):
                continue
            try:
                if item.is_file() and (now - item.stat().st_mtime) > max_age_seconds:
                    item.unlink(missing_ok=True)
                    removed += 1
            except Exception:
                pass
    return removed


def _compute_dashboard_stats(records: List[Dict[str, Any]]) -> Dict[str, Any]:
    total_images = sum(1 for r in records if r.get("media_type") == "image")
    total_videos = sum(1 for r in records if r.get("media_type") == "video")
    total_workers = sum(r.get("summary", {}).get("total_workers", 0) for r in records)
    total_compliant = sum(r.get("summary", {}).get("compliant_workers", 0) for r in records)
    total_non_compliant = sum(r.get("summary", {}).get("non_compliant_workers", 0) for r in records)
    total_inconclusive = sum(r.get("summary", {}).get("inconclusive_workers", 0) for r in records)

    compliance_pct = (
        round((total_compliant / total_workers) * 100.0, 1)
        if total_workers > 0
        else 0.0
    )

    ppe_breakdown = {
        cls_name: {"category": cls_name, "detected": 0, "missing": 0, "not_identifiable": 0}
        for cls_name in TARGET_PPE_CLASSES
    }
    for rec in records:
        for item in rec.get("ppe_summary", []):
            cat = item.get("category")
            if cat in ppe_breakdown:
                ppe_breakdown[cat]["detected"] += item.get("workers_detected", 0)
                ppe_breakdown[cat]["missing"] += item.get("workers_missing", 0)
                ppe_breakdown[cat]["not_identifiable"] += item.get("workers_not_identifiable", 0)

    return {
        "total_images_processed": total_images,
        "total_videos_processed": total_videos,
        "total_workers_detected": total_workers,
        "compliant_workers": total_compliant,
        "non_compliant_workers": total_non_compliant,
        "inconclusive_workers": total_inconclusive,
        "ppe_compliance_percentage": compliance_pct,
        "ppe_violation_count": total_non_compliant,
        "ppe_breakdown": list(ppe_breakdown.values()),
    }


@app.route("/", methods=["GET"])
def index():
    frontend_port = os.environ.get("PORT", "3000")
    return redirect(f"http://localhost:{frontend_port}")


@app.route("/api/health", methods=["GET"])
def api_health():
    cleanup_expired_files()
    payload = engine.refresh_model()
    return jsonify(payload), 200


@app.route("/api/model/upload", methods=["POST"])
def api_upload_model():
    """Allows uploading a trained YOLOv11 best.pt weights file into backend/models/best.pt."""
    if "model" not in request.files:
        return jsonify({"error": "No model file provided under field name 'model'."}), 400

    file = request.files["model"]
    if not file.filename:
        return jsonify({"error": "Empty filename provided."}), 400

    ext = Path(file.filename).suffix.lower()
    if ext != ".pt":
        return jsonify({"error": "Unsupported weights format. Please upload a PyTorch '.pt' file named best.pt."}), 400

    target = MODELS_DIR / "best.pt"
    temp_target = MODELS_DIR / f"upload_{uuid.uuid4().hex[:8]}.pt"
    try:
        file.save(str(temp_target))
        temp_target.replace(target)
        health = engine.refresh_model()
        if not health["model_available"]:
            return jsonify(
                {
                    "error": health["error_message"] or "Uploaded weights failed PPE class verification.",
                    "health": health,
                }
            ), 422
        return jsonify({"message": "Trained YOLOv11 best.pt loaded and verified.", "health": health}), 200
    except Exception as exc:
        if temp_target.exists():
            temp_target.unlink(missing_ok=True)
        return jsonify({"error": f"Failed to store model weights: {exc}"}), 500


@app.route("/api/detect/image", methods=["POST"])
def api_detect_image():
    cleanup_expired_files()
    health = engine.refresh_model()
    if not health["model_available"]:
        return jsonify(
            {
                "error": health["error_message"],
                "code": health["status"],
                "setup_instructions": health["setup_instructions"],
            }
        ), 503

    if "image" not in request.files:
        return jsonify({"error": "No image file provided under field name 'image'."}), 400

    file = request.files["image"]
    if not file.filename:
        return jsonify({"error": "Empty image filename."}), 400

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        return jsonify(
            {
                "error": f"Unsupported image format '{ext}'. Allowed formats: JPG, JPEG, PNG.",
            }
        ), 400

    conf_raw = request.form.get("confidence", "0.25")
    try:
        conf_threshold = max(0.05, min(0.95, float(conf_raw)))
    except ValueError:
        conf_threshold = 0.25

    result_id = uuid.uuid4().hex[:12]
    safe_name = secure_filename(file.filename) or f"image{ext}"
    upload_filename = f"{result_id}_{safe_name}"
    output_filename = f"{result_id}_annotated.jpg"

    upload_path = UPLOADS_DIR / upload_filename
    output_path = OUTPUTS_DIR / output_filename

    try:
        file.save(str(upload_path))
        img_bgr = cv2.imread(str(upload_path))
        if img_bgr is None:
            upload_path.unlink(missing_ok=True)
            return jsonify({"error": "Could not decode uploaded image. File may be corrupted."}), 400

        annotated_bgr, analysis = engine.analyze_frame(img_bgr, conf_threshold=conf_threshold)
        cv2.imwrite(str(output_path), annotated_bgr)

        record = {
            "id": result_id,
            "media_type": "image",
            "original_filename": file.filename,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "confidence_threshold": conf_threshold,
            "original_url": f"/api/media/uploads/{upload_filename}",
            "annotated_url": f"/api/media/outputs/{output_filename}",
            **analysis,
        }
        _append_session_result(record)
        return jsonify(record), 200
    except RuntimeError as exc:
        return jsonify({"error": str(exc)}), 503
    except Exception as exc:
        return jsonify({"error": f"Image PPE inference failed: {exc}"}), 500


@app.route("/api/detect/video", methods=["POST"])
def api_detect_video():
    cleanup_expired_files()
    health = engine.refresh_model()
    if not health["model_available"]:
        return jsonify(
            {
                "error": health["error_message"],
                "code": health["status"],
                "setup_instructions": health["setup_instructions"],
            }
        ), 503

    if "video" not in request.files:
        return jsonify({"error": "No video file provided under field name 'video'."}), 400

    file = request.files["video"]
    if not file.filename:
        return jsonify({"error": "Empty video filename."}), 400

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTS:
        return jsonify(
            {
                "error": f"Unsupported video format '{ext}'. Allowed formats: MP4, AVI, MOV.",
            }
        ), 400

    conf_raw = request.form.get("confidence", "0.25")
    try:
        conf_threshold = max(0.05, min(0.95, float(conf_raw)))
    except ValueError:
        conf_threshold = 0.25

    stride_raw = request.form.get("sample_stride", "2")
    try:
        sample_stride = max(1, min(30, int(stride_raw)))
    except ValueError:
        sample_stride = 2

    result_id = uuid.uuid4().hex[:12]
    safe_name = secure_filename(file.filename) or f"video{ext}"
    upload_filename = f"{result_id}_{safe_name}"
    output_filename = f"{result_id}_annotated.mp4"

    upload_path = UPLOADS_DIR / upload_filename
    output_path = OUTPUTS_DIR / output_filename

    try:
        file.save(str(upload_path))
        video_analysis = process_video(
            engine=engine,
            input_path=upload_path,
            output_path=output_path,
            conf_threshold=conf_threshold,
            sample_stride=sample_stride,
        )

        record = {
            "id": result_id,
            "media_type": "video",
            "original_filename": file.filename,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "confidence_threshold": conf_threshold,
            "original_url": f"/api/media/uploads/{upload_filename}",
            "annotated_url": f"/api/media/outputs/{output_filename}",
            **video_analysis,
        }
        _append_session_result(record)
        return jsonify(record), 200
    except ValueError as exc:
        upload_path.unlink(missing_ok=True)
        return jsonify({"error": str(exc)}), 400
    except RuntimeError as exc:
        return jsonify({"error": str(exc)}), 503
    except Exception as exc:
        return jsonify({"error": f"Video PPE inference failed: {exc}"}), 500


@app.route("/api/results", methods=["GET"])
def api_results():
    with _session_lock:
        records = _load_session_results()
    stats = _compute_dashboard_stats(records)
    return jsonify({"results": records, "stats": stats}), 200


@app.route("/api/results/<result_id>", methods=["GET"])
def api_result_detail(result_id: str):
    with _session_lock:
        records = _load_session_results()
    match = next((r for r in records if r.get("id") == result_id), None)
    if not match:
        return jsonify({"error": f"Detection result '{result_id}' not found in current session."}), 404
    return jsonify(match), 200


@app.route("/api/download/report", methods=["GET"])
def api_download_report():
    fmt = (request.args.get("format") or "pdf").lower().strip()
    result_id = request.args.get("id")

    if fmt not in ("pdf", "csv"):
        return jsonify({"error": "Unsupported report format. Use 'pdf' or 'csv'."}), 400

    with _session_lock:
        records = _load_session_results()

    if not records:
        return jsonify({"error": "No detection results available in current session to export."}), 404

    if result_id and result_id != "all":
        selected = [r for r in records if r.get("id") == result_id]
        if not selected:
            return jsonify({"error": f"Result '{result_id}' not found."}), 404
    else:
        selected = records

    stamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    suffix_id = result_id if (result_id and result_id != "all") else "session"
    filename = f"safesite_compliance_report_{suffix_id}_{stamp}.{fmt}"
    report_path = REPORTS_DIR / filename

    if fmt == "csv":
        generate_csv_report(selected, report_path)
        mimetype = "text/csv"
    else:
        generate_pdf_report(selected, report_path)
        mimetype = "application/pdf"

    return send_file(
        str(report_path),
        mimetype=mimetype,
        as_attachment=True,
        download_name=filename,
    )


@app.route("/api/session/clear", methods=["POST"])
def api_clear_session():
    with _session_lock:
        for folder in (UPLOADS_DIR, OUTPUTS_DIR, REPORTS_DIR):
            for item in folder.iterdir():
                if item.name == ".gitkeep":
                    continue
                if item.is_file():
                    item.unlink(missing_ok=True)
    return jsonify({"message": "Temporary session files and results cleared."}), 200


@app.route("/api/media/<folder>/<path:filename>", methods=["GET"])
def api_serve_media(folder: str, filename: str):
    if folder == "uploads":
        directory = UPLOADS_DIR
    elif folder == "outputs":
        directory = OUTPUTS_DIR
    else:
        return jsonify({"error": "Invalid media folder."}), 404

    safe = os.path.basename(filename)
    file_path = directory / safe
    if not file_path.exists():
        return jsonify({"error": "Media file not found."}), 404
    return send_from_directory(str(directory), safe)


def _cleanup_on_exit():
    cleanup_expired_files(max_age_seconds=TEMP_FILE_MAX_AGE_SECONDS)


atexit.register(_cleanup_on_exit)

if __name__ == "__main__":
    port = int(os.environ.get("FLASK_PORT", "5001"))
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
