"""
SafeSite AI - YOLOv11 PPE Detection & Worker Compliance Engine
Loads trained weights (best.pt) via Ultralytics YOLO, verifies PPE class support,
performs inference, associates PPE items with individual workers spatially,
and draws annotated bounding boxes using OpenCV.
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

TARGET_PPE_CLASSES = [
    "Helmet",
    "Safety Vest",
    "Safety Goggles",
    "Gloves",
    "Safety Boots",
]

# Synonym mapping from common public PPE dataset labels to canonical SafeSite AI classes
POSITIVE_CLASS_SYNONYMS: Dict[str, List[str]] = {
    "Helmet": [
        "helmet",
        "hardhat",
        "hard_hat",
        "hard-hat",
        "safety_helmet",
        "safety-helmet",
        "safety helmet",
        "head_protection",
        "cap",
    ],
    "Safety Vest": [
        "safety vest",
        "safety_vest",
        "safety-vest",
        "vest",
        "high_vis_vest",
        "high-vis-vest",
        "reflective_vest",
        "hi-vis",
        "jacket",
        "safety_jacket",
    ],
    "Safety Goggles": [
        "safety goggles",
        "safety_goggles",
        "safety-goggles",
        "goggles",
        "glasses",
        "safety_glasses",
        "safety-glasses",
        "eye_protection",
        "eyewear",
    ],
    "Gloves": [
        "gloves",
        "glove",
        "safety_gloves",
        "safety-gloves",
        "work_gloves",
        "hand_protection",
    ],
    "Safety Boots": [
        "safety boots",
        "safety_boots",
        "safety-boots",
        "boots",
        "boot",
        "safety_shoes",
        "safety-shoes",
        "shoes",
        "footwear",
    ],
}

NEGATIVE_CLASS_SYNONYMS: Dict[str, List[str]] = {
    "Helmet": [
        "no-helmet",
        "no_helmet",
        "no helmet",
        "no-hardhat",
        "no_hardhat",
        "no hardhat",
        "without_helmet",
        "head",
    ],
    "Safety Vest": [
        "no-safety vest",
        "no_safety_vest",
        "no-vest",
        "no_vest",
        "no vest",
        "without_vest",
    ],
    "Safety Goggles": [
        "no-goggles",
        "no_goggles",
        "no goggles",
        "no-goggle",
        "no_goggle",
        "no goggle",
        "no-glasses",
        "no_glasses",
        "without_goggles",
    ],
    "Gloves": [
        "no-gloves",
        "no_gloves",
        "no gloves",
        "without_gloves",
    ],
    "Safety Boots": [
        "no-boots",
        "no_boots",
        "no boots",
        "no-shoes",
        "no_shoes",
        "without_boots",
    ],
}

PERSON_SYNONYMS = ["person", "worker", "human", "pedestrian"]

# Standard COCO-80 hallmark names used to guard against accidental general-object weights
COCO_GENERAL_HALLMARKS = {
    "bicycle",
    "car",
    "motorcycle",
    "airplane",
    "bus",
    "train",
    "truck",
    "boat",
    "traffic light",
    "banana",
    "apple",
    "sandwich",
    "giraffe",
    "toothbrush",
}


def _normalize_label(raw: str) -> str:
    return re.sub(r"\s+", " ", raw.strip().lower().replace("_", " ").replace("-", " "))


def map_raw_class_name(raw_name: str) -> Tuple[Optional[str], str]:
    """
    Maps a model raw class name to (canonical_name, kind).
    kind is one of: 'ppe_positive', 'ppe_negative', 'person', 'other'.
    """
    norm = _normalize_label(raw_name)
    raw_lower = raw_name.strip().lower()

    for canonical, aliases in NEGATIVE_CLASS_SYNONYMS.items():
        for alias in aliases:
            if norm == _normalize_label(alias) or raw_lower == alias:
                return canonical, "ppe_negative"

    for canonical, aliases in POSITIVE_CLASS_SYNONYMS.items():
        for alias in aliases:
            if norm == _normalize_label(alias) or raw_lower == alias:
                return canonical, "ppe_positive"

    for p_alias in PERSON_SYNONYMS:
        if norm == _normalize_label(p_alias):
            return "Worker", "person"

    return None, "other"


class PPEDetectionEngine:
    """Manages YOLOv11 best.pt loading, class verification, inference, and compliance analysis."""

    def __init__(self, models_dir: Path) -> None:
        self.models_dir = Path(models_dir)
        self.models_dir.mkdir(parents=True, exist_ok=True)
        self.weights_path = self.models_dir / "best.pt"
        self.model = None
        self.model_mtime: Optional[float] = None
        self.status: str = "uninitialized"
        self.error_message: Optional[str] = None
        self.raw_classes: Dict[int, str] = {}
        self.supported_ppe_classes: List[str] = []
        self.unsupported_ppe_classes: List[str] = list(TARGET_PPE_CLASSES)
        self.negative_classes_supported: List[str] = []
        self.supports_person_class: bool = False
        self.refresh_model()

    def refresh_model(self) -> Dict[str, Any]:
        """Checks for backend/models/best.pt and loads/verifies it if present or updated."""
        if not self.weights_path.exists():
            self.model = None
            self.model_mtime = None
            self.status = "missing_weights"
            self.error_message = (
                "Trained YOLOv11 PPE weights file 'best.pt' was not found in backend/models/best.pt. "
                "Place your trained PPE best.pt weights in backend/models/best.pt or upload it via the UI."
            )
            self.raw_classes = {}
            self.supported_ppe_classes = []
            self.unsupported_ppe_classes = list(TARGET_PPE_CLASSES)
            self.negative_classes_supported = []
            self.supports_person_class = False
            return self.get_health_payload()

        current_mtime = self.weights_path.stat().st_mtime
        if self.model is not None and self.model_mtime == current_mtime and self.status == "ready":
            return self.get_health_payload()

        try:
            from ultralytics import YOLO

            candidate = YOLO(str(self.weights_path))
            names_dict = getattr(candidate, "names", None) or {}
            if isinstance(names_dict, list):
                names_dict = {idx: name for idx, name in enumerate(names_dict)}

            raw_classes = {int(k): str(v) for k, v in names_dict.items()}
            lower_set = {v.strip().lower() for v in raw_classes.values()}

            # Reject general COCO weights masquerading as PPE weights
            coco_overlap = len(lower_set.intersection(COCO_GENERAL_HALLMARKS))
            supported_pos: List[str] = []
            supported_neg: List[str] = []
            supports_person = False

            for _, raw_name in raw_classes.items():
                canonical, kind = map_raw_class_name(raw_name)
                if kind == "ppe_positive" and canonical and canonical not in supported_pos:
                    supported_pos.append(canonical)
                elif kind == "ppe_negative" and canonical and canonical not in supported_neg:
                    supported_neg.append(canonical)
                elif kind == "person":
                    supports_person = True

            if coco_overlap >= 5 or len(supported_pos) == 0:
                self.model = None
                self.model_mtime = current_mtime
                self.status = "invalid_weights"
                self.raw_classes = raw_classes
                self.supported_ppe_classes = []
                self.unsupported_ppe_classes = list(TARGET_PPE_CLASSES)
                self.negative_classes_supported = []
                self.supports_person_class = False
                self.error_message = (
                    "Loaded weights in backend/models/best.pt appear to be general-object weights or lack "
                    "recognized PPE classes (Helmet, Safety Vest, Safety Goggles, Gloves, Safety Boots). "
                    "Please provide a YOLOv11 model fine-tuned on a construction PPE dataset."
                )
                return self.get_health_payload()

            self.model = candidate
            self.model_mtime = current_mtime
            self.raw_classes = raw_classes
            self.supported_ppe_classes = [c for c in TARGET_PPE_CLASSES if c in supported_pos]
            self.unsupported_ppe_classes = [c for c in TARGET_PPE_CLASSES if c not in supported_pos]
            self.negative_classes_supported = supported_neg
            self.supports_person_class = supports_person
            self.status = "ready"
            self.error_message = None
            return self.get_health_payload()

        except Exception as exc:
            self.model = None
            self.model_mtime = current_mtime
            self.status = "load_error"
            self.error_message = f"Failed to load YOLOv11 weights from backend/models/best.pt: {exc}"
            self.raw_classes = {}
            self.supported_ppe_classes = []
            self.unsupported_ppe_classes = list(TARGET_PPE_CLASSES)
            self.negative_classes_supported = []
            self.supports_person_class = False
            return self.get_health_payload()

    def get_health_payload(self) -> Dict[str, Any]:
        return {
            "backend": "flask",
            "engine": "ultralytics-yolov11",
            "model_available": self.status == "ready",
            "status": self.status,
            "weights_path": "backend/models/best.pt",
            "weights_exists": self.weights_path.exists(),
            "error_message": self.error_message,
            "target_ppe_classes": TARGET_PPE_CLASSES,
            "supported_ppe_classes": self.supported_ppe_classes,
            "unsupported_ppe_classes": self.unsupported_ppe_classes,
            "negative_classes_supported": self.negative_classes_supported,
            "supports_person_class": self.supports_person_class,
            "model_raw_classes": list(self.raw_classes.values()),
            "setup_instructions": [
                "Prepare a construction PPE dataset using backend/dataset_prep.py (resize, validate bounding boxes, split train/val/test).",
                "Train or fine-tune YOLOv11 using backend/train_ppe_model.py to produce best.pt.",
                "Place the trained weights file at backend/models/best.pt or upload it directly on the PPE Detection page.",
            ],
        }

    def analyze_frame(
        self,
        frame_bgr: np.ndarray,
        conf_threshold: float = 0.25,
    ) -> Tuple[np.ndarray, Dict[str, Any]]:
        """
        Runs YOLOv11 inference on a single BGR image/frame, performs spatial worker-to-PPE
        association, evaluates worker compliance, and draws OpenCV annotations.
        """
        health = self.refresh_model()
        if self.model is None or self.status != "ready":
            raise RuntimeError(health["error_message"] or "YOLOv11 PPE model is not loaded.")

        img_h, img_w = frame_bgr.shape[:2]
        results = self.model.predict(source=frame_bgr, conf=conf_threshold, verbose=False)
        result = results[0]

        raw_detections: List[Dict[str, Any]] = []
        person_boxes: List[Dict[str, Any]] = []
        ppe_positive_boxes: List[Dict[str, Any]] = []
        ppe_negative_boxes: List[Dict[str, Any]] = []

        if result.boxes is not None and len(result.boxes) > 0:
            xyxy_arr = result.boxes.xyxy.cpu().numpy()
            conf_arr = result.boxes.conf.cpu().numpy()
            cls_arr = result.boxes.cls.cpu().numpy().astype(int)

            for idx, (box, conf, cls_id) in enumerate(zip(xyxy_arr, conf_arr, cls_arr)):
                x1, y1, x2, y2 = [float(v) for v in box]
                raw_name = self.raw_classes.get(int(cls_id), f"class_{cls_id}")
                canonical, kind = map_raw_class_name(raw_name)
                confidence_pct = round(float(conf) * 100.0, 2)

                item = {
                    "id": idx + 1,
                    "raw_class": raw_name,
                    "class_name": canonical or raw_name,
                    "kind": kind,
                    "confidence": round(float(conf), 4),
                    "confidence_pct": confidence_pct,
                    "bbox": [round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                    "status": "Detected" if kind in ("ppe_positive", "person") else ("Violation" if kind == "ppe_negative" else "Other"),
                }
                raw_detections.append(item)

                if kind == "person":
                    person_boxes.append(item)
                elif kind == "ppe_positive":
                    ppe_positive_boxes.append(item)
                elif kind == "ppe_negative":
                    ppe_negative_boxes.append(item)

        workers = self._associate_workers_and_ppe(
            person_boxes=person_boxes,
            ppe_positive_boxes=ppe_positive_boxes,
            ppe_negative_boxes=ppe_negative_boxes,
            img_w=img_w,
            img_h=img_h,
        )

        annotated = self._draw_annotations(frame_bgr.copy(), workers, raw_detections)

        ppe_summary = self._compute_ppe_summary(workers, ppe_positive_boxes)
        conf_values = [d["confidence_pct"] for d in raw_detections if d["kind"] in ("ppe_positive", "ppe_negative", "person")]
        avg_confidence = round(sum(conf_values) / len(conf_values), 2) if conf_values else 0.0

        total_workers = len(workers)
        compliant_workers = sum(1 for w in workers if w["overall_status"] == "Compliant")
        non_compliant_workers = sum(1 for w in workers if w["overall_status"] == "Non-Compliant")
        inconclusive_workers = sum(1 for w in workers if w["overall_status"] == "Inconclusive")

        compliance_pct = (
            round((compliant_workers / total_workers) * 100.0, 1)
            if total_workers > 0
            else 0.0
        )

        payload = {
            "image_dimensions": {"width": img_w, "height": img_h},
            "detections": raw_detections,
            "workers": workers,
            "summary": {
                "total_workers": total_workers,
                "compliant_workers": compliant_workers,
                "non_compliant_workers": non_compliant_workers,
                "inconclusive_workers": inconclusive_workers,
                "compliance_percentage": compliance_pct,
                "violation_count": non_compliant_workers,
                "average_confidence": avg_confidence,
                "total_objects_detected": len(raw_detections),
            },
            "ppe_summary": ppe_summary,
            "supported_ppe_classes": self.supported_ppe_classes,
            "unsupported_ppe_classes": self.unsupported_ppe_classes,
        }
        return annotated, payload

    def _associate_workers_and_ppe(
        self,
        person_boxes: List[Dict[str, Any]],
        ppe_positive_boxes: List[Dict[str, Any]],
        ppe_negative_boxes: List[Dict[str, Any]],
        img_w: int,
        img_h: int,
    ) -> List[Dict[str, Any]]:
        """
        Spatially associates detected PPE items with individual worker bounding boxes.
        Each PPE detection is assigned to at most one best-matching worker based on
        anatomical zone (head, torso, hands, feet) and spatial overlap.
        """
        workers_raw: List[Dict[str, Any]] = []

        if person_boxes:
            # Sort left-to-right for deterministic Worker IDs
            sorted_persons = sorted(person_boxes, key=lambda p: (p["bbox"][0], p["bbox"][1]))
            for idx, p in enumerate(sorted_persons, start=1):
                workers_raw.append(
                    {
                        "worker_id": f"W-{idx:02d}",
                        "bbox": p["bbox"],
                        "person_confidence": p["confidence_pct"],
                        "localization_source": "model_person_class",
                        "assigned_positive": {},
                        "assigned_negative": {},
                    }
                )
        elif ppe_positive_boxes or ppe_negative_boxes:
            # If the trained model only outputs PPE classes without a 'person' class,
            # cluster nearby PPE detections into worker regions and mark localization uncertain
            all_ppe = ppe_positive_boxes + ppe_negative_boxes
            clusters = self._cluster_ppe_into_worker_regions(all_ppe, img_w, img_h)
            for idx, cluster_bbox in enumerate(clusters, start=1):
                workers_raw.append(
                    {
                        "worker_id": f"W-{idx:02d}",
                        "bbox": cluster_bbox,
                        "person_confidence": None,
                        "localization_source": "ppe_spatial_cluster",
                        "assigned_positive": {},
                        "assigned_negative": {},
                    }
                )

        # Assign each positive PPE item to at most one worker
        for ppe in ppe_positive_boxes:
            best_idx = self._find_best_worker_match(ppe["bbox"], ppe["class_name"], workers_raw)
            if best_idx is not None:
                cls_name = ppe["class_name"]
                existing = workers_raw[best_idx]["assigned_positive"].get(cls_name)
                if existing is None or ppe["confidence"] > existing["confidence"]:
                    workers_raw[best_idx]["assigned_positive"][cls_name] = ppe

        # Assign each explicit negative PPE detection (e.g., no-helmet) to at most one worker
        for neg in ppe_negative_boxes:
            best_idx = self._find_best_worker_match(neg["bbox"], neg["class_name"], workers_raw)
            if best_idx is not None:
                cls_name = neg["class_name"]
                existing = workers_raw[best_idx]["assigned_negative"].get(cls_name)
                if existing is None or neg["confidence"] > existing["confidence"]:
                    workers_raw[best_idx]["assigned_negative"][cls_name] = neg

        evaluated_workers: List[Dict[str, Any]] = []
        for w in workers_raw:
            wx1, wy1, wx2, wy2 = w["bbox"]
            ww = max(1.0, wx2 - wx1)
            wh = max(1.0, wy2 - wy1)

            ppe_status: Dict[str, str] = {}
            ppe_confidences: Dict[str, Optional[float]] = {}
            notes: List[str] = []

            is_cluster_fallback = w["localization_source"] == "ppe_spatial_cluster"
            too_small = ww < 45 or wh < 90
            aspect_ratio = wh / ww
            clipped_bottom = wy2 >= img_h - 12 or aspect_ratio < 1.65
            clipped_top = wy1 <= 4

            for cls_name in TARGET_PPE_CLASSES:
                if cls_name not in self.supported_ppe_classes:
                    ppe_status[cls_name] = "Not identifiable"
                    ppe_confidences[cls_name] = None
                    continue

                if cls_name in w["assigned_positive"]:
                    ppe_status[cls_name] = "Detected"
                    ppe_confidences[cls_name] = w["assigned_positive"][cls_name]["confidence_pct"]
                elif cls_name in w["assigned_negative"]:
                    ppe_status[cls_name] = "Missing"
                    ppe_confidences[cls_name] = w["assigned_negative"][cls_name]["confidence_pct"]
                else:
                    # Determine whether body region is clear enough to judge absence vs occlusion
                    if too_small or is_cluster_fallback:
                        ppe_status[cls_name] = "Not identifiable"
                    elif cls_name in ("Helmet", "Safety Goggles") and clipped_top:
                        ppe_status[cls_name] = "Not identifiable"
                    elif cls_name == "Safety Boots" and (clipped_bottom or wh < img_h * 0.18):
                        ppe_status[cls_name] = "Not identifiable"
                    else:
                        ppe_status[cls_name] = "Missing"
                    ppe_confidences[cls_name] = None

            if self.unsupported_ppe_classes:
                notes.append(
                    f"Model does not include: {', '.join(self.unsupported_ppe_classes)}."
                )
            if is_cluster_fallback:
                notes.append(
                    "Model weights lack a 'person' class; worker bounds estimated from PPE clusters."
                )

            # Evaluate overall compliance across supported vs target PPE classes
            statuses = list(ppe_status.values())
            if "Missing" in statuses:
                overall = "Non-Compliant"
            elif "Not identifiable" in statuses:
                overall = "Inconclusive"
            else:
                overall = "Compliant"

            evaluated_workers.append(
                {
                    "worker_id": w["worker_id"],
                    "bbox": [round(v, 1) for v in w["bbox"]],
                    "person_confidence": w["person_confidence"],
                    "localization_source": w["localization_source"],
                    "helmet": ppe_status["Helmet"],
                    "safety_vest": ppe_status["Safety Vest"],
                    "goggles": ppe_status["Safety Goggles"],
                    "gloves": ppe_status["Gloves"],
                    "safety_boots": ppe_status["Safety Boots"],
                    "ppe_details": {
                        cls_name: {
                            "status": ppe_status[cls_name],
                            "confidence_pct": ppe_confidences[cls_name],
                            "model_supported": cls_name in self.supported_ppe_classes,
                        }
                        for cls_name in TARGET_PPE_CLASSES
                    },
                    "overall_status": overall,
                    "notes": " ".join(notes) if notes else None,
                }
            )

        return evaluated_workers

    def _find_best_worker_match(
        self,
        ppe_bbox: List[float],
        cls_name: str,
        workers_raw: List[Dict[str, Any]],
    ) -> Optional[int]:
        if not workers_raw:
            return None

        px1, py1, px2, py2 = ppe_bbox
        pcx = (px1 + px2) * 0.5
        pcy = (py1 + py2) * 0.5

        best_idx: Optional[int] = None
        best_score = 0.0

        for idx, w in enumerate(workers_raw):
            wx1, wy1, wx2, wy2 = w["bbox"]
            ww = max(1.0, wx2 - wx1)
            wh = max(1.0, wy2 - wy1)

            # Anatomical zone check within worker box
            if cls_name in ("Helmet", "Safety Goggles"):
                zy1, zy2 = wy1 - 0.15 * wh, wy1 + 0.38 * wh
                zx1, zx2 = wx1 - 0.12 * ww, wx2 + 0.12 * ww
            elif cls_name == "Safety Vest":
                zy1, zy2 = wy1 + 0.12 * wh, wy1 + 0.70 * wh
                zx1, zx2 = wx1 - 0.10 * ww, wx2 + 0.10 * ww
            elif cls_name == "Gloves":
                zy1, zy2 = wy1 + 0.15 * wh, wy1 + 0.85 * wh
                zx1, zx2 = wx1 - 0.22 * ww, wx2 + 0.22 * ww
            elif cls_name == "Safety Boots":
                zy1, zy2 = wy1 + 0.62 * wh, wy2 + 0.15 * wh
                zx1, zx2 = wx1 - 0.15 * ww, wx2 + 0.15 * ww
            else:
                zy1, zy2 = wy1, wy2
                zx1, zx2 = wx1, wx2

            center_in_zone = (zx1 <= pcx <= zx2) and (zy1 <= pcy <= zy2)
            iou_zone = self._box_iou(ppe_bbox, [zx1, zy1, zx2, zy2])
            overlap_ppe = self._intersection_over_area(ppe_bbox, [wx1 - 0.1 * ww, wy1 - 0.1 * wh, wx2 + 0.1 * ww, wy2 + 0.1 * wh])

            if not center_in_zone and overlap_ppe < 0.35:
                continue

            # Score favors exact anatomical zone containment and proximity to zone center
            zone_cx = (zx1 + zx2) * 0.5
            zone_cy = (zy1 + zy2) * 0.5
            norm_dist = ((pcx - zone_cx) / max(1.0, ww)) ** 2 + ((pcy - zone_cy) / max(1.0, wh)) ** 2
            score = (1.0 if center_in_zone else 0.4) + iou_zone + overlap_ppe - 0.25 * norm_dist

            if score > best_score:
                best_score = score
                best_idx = idx

        return best_idx

    @staticmethod
    def _cluster_ppe_into_worker_regions(
        ppe_items: List[Dict[str, Any]],
        img_w: int,
        img_h: int,
    ) -> List[List[float]]:
        """Groups PPE boxes by horizontal proximity when no explicit 'person' class exists."""
        if not ppe_items:
            return []
        sorted_items = sorted(ppe_items, key=lambda d: (d["bbox"][0] + d["bbox"][2]) * 0.5)
        clusters: List[List[Dict[str, Any]]] = []
        max_x_gap = max(60.0, img_w * 0.14)

        for item in sorted_items:
            cx = (item["bbox"][0] + item["bbox"][2]) * 0.5
            placed = False
            for cluster in clusters:
                cluster_cxs = [(c["bbox"][0] + c["bbox"][2]) * 0.5 for c in cluster]
                mean_cx = sum(cluster_cxs) / len(cluster_cxs)
                if abs(cx - mean_cx) <= max_x_gap:
                    cluster.append(item)
                    placed = True
                    break
            if not placed:
                clusters.append([item])

        bboxes: List[List[float]] = []
        for cluster in clusters:
            x1 = max(0.0, min(c["bbox"][0] for c in cluster) - 16.0)
            y1 = max(0.0, min(c["bbox"][1] for c in cluster) - 16.0)
            x2 = min(float(img_w), max(c["bbox"][2] for c in cluster) + 16.0)
            y2 = min(float(img_h), max(c["bbox"][3] for c in cluster) + 16.0)
            bboxes.append([x1, y1, x2, y2])
        return bboxes

    @staticmethod
    def _box_iou(a: List[float], b: List[float]) -> float:
        xA = max(a[0], b[0])
        yA = max(a[1], b[1])
        xB = min(a[2], b[2])
        yB = min(a[3], b[3])
        inter = max(0.0, xB - xA) * max(0.0, yB - yA)
        if inter <= 0.0:
            return 0.0
        areaA = max(1.0, (a[2] - a[0]) * (a[3] - a[1]))
        areaB = max(1.0, (b[2] - b[0]) * (b[3] - b[1]))
        return inter / (areaA + areaB - inter)

    @staticmethod
    def _intersection_over_area(inner: List[float], outer: List[float]) -> float:
        xA = max(inner[0], outer[0])
        yA = max(inner[1], outer[1])
        xB = min(inner[2], outer[2])
        yB = min(inner[3], outer[3])
        inter = max(0.0, xB - xA) * max(0.0, yB - yA)
        area_inner = max(1.0, (inner[2] - inner[0]) * (inner[3] - inner[1]))
        return inter / area_inner

    def _compute_ppe_summary(
        self,
        workers: List[Dict[str, Any]],
        ppe_positive_boxes: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        summary: List[Dict[str, Any]] = []
        for cls_name in TARGET_PPE_CLASSES:
            supported = cls_name in self.supported_ppe_classes
            detected_count = sum(1 for w in workers if w["ppe_details"][cls_name]["status"] == "Detected")
            missing_count = sum(1 for w in workers if w["ppe_details"][cls_name]["status"] == "Missing")
            not_identifiable_count = sum(
                1 for w in workers if w["ppe_details"][cls_name]["status"] == "Not identifiable"
            )
            raw_count = sum(1 for d in ppe_positive_boxes if d["class_name"] == cls_name)
            confs = [d["confidence_pct"] for d in ppe_positive_boxes if d["class_name"] == cls_name]
            avg_conf = round(sum(confs) / len(confs), 1) if confs else None

            summary.append(
                {
                    "category": cls_name,
                    "supported": supported,
                    "raw_detections": raw_count,
                    "workers_detected": detected_count,
                    "workers_missing": missing_count,
                    "workers_not_identifiable": not_identifiable_count,
                    "average_confidence": avg_conf,
                }
            )
        return summary

    @staticmethod
    def _draw_annotations(
        img: np.ndarray,
        workers: List[Dict[str, Any]],
        raw_detections: List[Dict[str, Any]],
    ) -> np.ndarray:
        """Draws crisp bounding boxes and labels for workers and PPE detections."""
        status_colors = {
            "Compliant": (34, 163, 22),       # BGR Green (#16A34A)
            "Non-Compliant": (38, 38, 220),   # BGR Red (#DC2626)
            "Inconclusive": (6, 119, 217),    # BGR Amber (#D97706)
        }

        # Draw PPE boxes first
        for det in raw_detections:
            if det["kind"] == "person":
                continue
            x1, y1, x2, y2 = [int(round(v)) for v in det["bbox"]]
            color = (34, 163, 22) if det["kind"] == "ppe_positive" else (38, 38, 220)
            if det["kind"] == "other":
                color = (180, 120, 40)

            cv2.rectangle(img, (x1, y1), (x2, y2), color, 2)
            label = f"{det['class_name']} {det['confidence_pct']:.0f}%"
            (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
            top_y = max(th + 6, y1)
            cv2.rectangle(img, (x1, top_y - th - 6), (x1 + tw + 8, top_y), color, -1)
            cv2.putText(
                img,
                label,
                (x1 + 4, top_y - 4),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (255, 255, 255),
                1,
                cv2.LINE_AA,
            )

        # Draw worker compliance bounding boxes
        for w in workers:
            x1, y1, x2, y2 = [int(round(v)) for v in w["bbox"]]
            color = status_colors.get(w["overall_status"], (217, 119, 6))
            cv2.rectangle(img, (x1, y1), (x2, y2), color, 3)

            tag = f"{w['worker_id']}: {w['overall_status']}"
            (tw, th), _ = cv2.getTextSize(tag, cv2.FONT_HERSHEY_SIMPLEX, 0.58, 2)
            top_y = max(th + 10, y1)
            cv2.rectangle(img, (x1, top_y - th - 10), (x1 + tw + 10, top_y), color, -1)
            cv2.putText(
                img,
                tag,
                (x1 + 5, top_y - 5),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.58,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )

        return img
