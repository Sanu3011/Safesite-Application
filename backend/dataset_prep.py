"""
SafeSite AI - Dataset Preparation & Validation Pipeline
Supports both:
  1. Public Construction-PPE dataset (auto-downloaded if no source is provided)
  2. Roboflow Construction PPE YOLOv11 exports (ZIP, extracted folder, or download URL)

Pipeline stages:
  1. Image resizing (letterbox 640x640)
  2. Annotation verification (matching image/label pairs, valid class IDs)
  3. Bounding-box validation (normalized YOLO coordinates in [0, 1] with positive area)
  4. Stratified train / val / test splitting
  5. Ultralytics data.yaml generation
"""

from __future__ import annotations

import argparse
import random
import shutil
import urllib.request
import zipfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import yaml

DEFAULT_CONSTRUCTION_PPE_URL = (
    "https://github.com/ultralytics/assets/releases/download/v0.0.0/construction-ppe.zip"
)

DEFAULT_PPE_CLASSES = [
    "helmet",
    "gloves",
    "vest",
    "boots",
    "goggles",
    "Person",
    "no_helmet",
    "no_goggle",
    "no_gloves",
    "no_boots",
    "forklift",
    "no_vest",
]

IMAGE_EXTS = {".jpg", ".jpeg", ".png"}


def letterbox_resize(img: np.ndarray, target_size: int = 640) -> np.ndarray:
    """Resizes image preserving aspect ratio with neutral slate padding to target_size x target_size."""
    h, w = img.shape[:2]
    scale = min(target_size / w, target_size / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LINEAR)
    canvas = np.full((target_size, target_size, 3), 114, dtype=np.uint8)
    top = (target_size - nh) // 2
    left = (target_size - nw) // 2
    canvas[top : top + nh, left : left + nw] = resized
    return canvas


def validate_yolo_annotations(
    label_path: Path, num_classes: int
) -> Tuple[bool, List[str], List[str]]:
    """
    Validates YOLO txt annotations:
      <class_id> <x_center> <y_center> <width> <height>
    Returns (is_valid, cleaned_lines, errors).
    """
    if not label_path.exists():
        return False, [], [f"Missing annotation file: {label_path.name}"]

    cleaned: List[str] = []
    errors: List[str] = []

    for line_no, raw_line in enumerate(
        label_path.read_text(encoding="utf-8").splitlines(), start=1
    ):
        stripped = raw_line.strip()
        if not stripped:
            continue
        parts = stripped.split()
        if len(parts) != 5:
            errors.append(
                f"{label_path.name}:{line_no} expected 5 columns, got {len(parts)}"
            )
            continue
        try:
            cls_id = int(parts[0])
            xc, yc, bw, bh = [float(x) for x in parts[1:]]
        except ValueError:
            errors.append(f"{label_path.name}:{line_no} non-numeric coordinate")
            continue

        if not (0 <= cls_id < num_classes):
            errors.append(
                f"{label_path.name}:{line_no} class_id {cls_id} out of range [0, {num_classes - 1}]"
            )
            continue

        if not (
            0.0 <= xc <= 1.0
            and 0.0 <= yc <= 1.0
            and 0.0 < bw <= 1.0
            and 0.0 < bh <= 1.0
        ):
            errors.append(
                f"{label_path.name}:{line_no} invalid normalized bbox ({xc}, {yc}, {bw}, {bh})"
            )
            continue

        cleaned.append(f"{cls_id} {xc:.6f} {yc:.6f} {bw:.6f} {bh:.6f}")

    return len(errors) == 0 and len(cleaned) > 0, cleaned, errors


def _download_and_extract_zip(url: str, dest_dir: Path) -> Path:
    dest_dir.mkdir(parents=True, exist_ok=True)
    zip_path = dest_dir / "dataset.zip"
    print(f"[SafeSite Dataset] Downloading dataset from {url}...")
    urllib.request.urlretrieve(url, zip_path)
    extract_dir = dest_dir / "extracted"
    if extract_dir.exists():
        shutil.rmtree(extract_dir)
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(extract_dir)
    zip_path.unlink(missing_ok=True)
    return extract_dir


def _extract_local_zip(zip_path: Path, dest_dir: Path) -> Path:
    extract_dir = dest_dir / "extracted"
    if extract_dir.exists():
        shutil.rmtree(extract_dir)
    extract_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(extract_dir)
    return extract_dir


def _read_classes_from_yaml(root_dir: Path) -> List[str]:
    yaml_candidates = list(root_dir.rglob("data.yaml")) + list(root_dir.rglob("*.yaml"))
    for candidate in yaml_candidates:
        try:
            data = yaml.safe_load(candidate.read_text(encoding="utf-8"))
            if isinstance(data, dict) and "names" in data:
                names = data["names"]
                if isinstance(names, list):
                    return [str(x) for x in names]
                if isinstance(names, dict):
                    return [str(names[k]) for k in sorted(names.keys(), key=int)]
        except Exception:
            continue
    return list(DEFAULT_PPE_CLASSES)


def _collect_image_label_pairs(
    root_dir: Path, num_classes: int
) -> Tuple[List[Tuple[Path, List[str], Optional[str]]], int]:
    """
    Collects image-label pairs from either:
      - Roboflow structure: train/images + train/labels, valid/images + valid/labels, test/images + test/labels
      - Ultralytics structure: images/train + labels/train, images/val + labels/val
      - Flat raw structure: images/ + labels/
    """
    valid_pairs: List[Tuple[Path, List[str], Optional[str]]] = []
    rejected_count = 0

    for img_path in sorted(root_dir.rglob("*")):
        if not img_path.is_file() or img_path.suffix.lower() not in IMAGE_EXTS:
            continue

        # Locate matching YOLO label file
        label_path: Optional[Path] = None
        parts = list(img_path.parts)
        if "images" in parts:
            idx = len(parts) - 1 - parts[::-1].index("images")
            lbl_parts = list(parts)
            lbl_parts[idx] = "labels"
            candidate = Path(*lbl_parts).with_suffix(".txt")
            if candidate.exists():
                label_path = candidate

        if label_path is None:
            sibling_lbl = img_path.parent.parent / "labels" / f"{img_path.stem}.txt"
            if sibling_lbl.exists():
                label_path = sibling_lbl

        if label_path is None:
            rejected_count += 1
            continue

        is_valid, cleaned_lines, _ = validate_yolo_annotations(label_path, num_classes)
        if not is_valid:
            rejected_count += 1
            continue

        lower_parts = {p.lower() for p in parts}
        split_hint: Optional[str] = None
        if "train" in lower_parts:
            split_hint = "train"
        elif "valid" in lower_parts or "val" in lower_parts:
            split_hint = "val"
        elif "test" in lower_parts:
            split_hint = "test"

        valid_pairs.append((img_path, cleaned_lines, split_hint))

    return valid_pairs, rejected_count


def prepare_dataset(
    raw_dir: Optional[Path] = None,
    output_dir: Path = Path("backend/datasets/prepared_ppe"),
    roboflow_zip: Optional[Path] = None,
    roboflow_url: Optional[str] = None,
    img_size: int = 640,
    train_ratio: float = 0.75,
    val_ratio: float = 0.15,
    seed: int = 42,
    max_samples: Optional[int] = None,
) -> Dict[str, object]:
    """
    Downloads (if needed), validates, resizes, and splits a Construction PPE dataset
    into train/val/test folders with a verified Ultralytics data.yaml.
    """
    staging_dir = output_dir.parent / "_staging"
    source_root: Path

    if roboflow_zip is not None:
        if not roboflow_zip.exists():
            raise FileNotFoundError(f"Roboflow ZIP not found: {roboflow_zip}")
        source_root = _extract_local_zip(roboflow_zip, staging_dir)
    elif roboflow_url is not None:
        source_root = _download_and_extract_zip(roboflow_url, staging_dir)
    elif raw_dir is not None:
        if not raw_dir.exists():
            raise FileNotFoundError(f"Dataset directory not found: {raw_dir}")
        source_root = raw_dir
    else:
        source_root = _download_and_extract_zip(DEFAULT_CONSTRUCTION_PPE_URL, staging_dir)

    class_names = _read_classes_from_yaml(source_root)
    valid_pairs, rejected_count = _collect_image_label_pairs(
        source_root, len(class_names)
    )

    if not valid_pairs:
        raise RuntimeError(
            "No valid image-annotation pairs found after bounding-box verification."
        )

    random.seed(seed)
    random.shuffle(valid_pairs)

    if max_samples is not None and max_samples > 0:
        valid_pairs = valid_pairs[:max_samples]

    # Respect existing Roboflow/Ultralytics splits if test split exists, else split 75/15/10
    has_explicit_test = any(s == "test" for _, _, s in valid_pairs)
    if has_explicit_test:
        splits: Dict[str, List[Tuple[Path, List[str]]]] = {
            "train": [(p, l) for p, l, s in valid_pairs if s == "train"],
            "val": [(p, l) for p, l, s in valid_pairs if s == "val"],
            "test": [(p, l) for p, l, s in valid_pairs if s == "test"],
        }
        # Fallback if some samples had no split hint
        unassigned = [(p, l) for p, l, s in valid_pairs if s is None]
        splits["train"].extend(unassigned)
    else:
        n = len(valid_pairs)
        n_train = max(1, int(n * train_ratio))
        n_val = max(1, int(n * val_ratio))
        if n_train + n_val >= n and n >= 3:
            n_train = n - 2
            n_val = 1
        plain = [(p, l) for p, l, _ in valid_pairs]
        splits = {
            "train": plain[:n_train],
            "val": plain[n_train : n_train + n_val],
            "test": plain[n_train + n_val :] or plain[n_train : n_train + n_val],
        }

    if output_dir.exists():
        shutil.rmtree(output_dir)

    for split_name, items in splits.items():
        img_out = output_dir / split_name / "images"
        lbl_out = output_dir / split_name / "labels"
        img_out.mkdir(parents=True, exist_ok=True)
        lbl_out.mkdir(parents=True, exist_ok=True)

        for idx, (img_path, cleaned_lines) in enumerate(items):
            img = cv2.imread(str(img_path))
            if img is None:
                rejected_count += 1
                continue
            resized = letterbox_resize(img, target_size=img_size)
            stem = f"{img_path.stem}_{idx}"
            cv2.imwrite(str(img_out / f"{stem}.jpg"), resized)
            (lbl_out / f"{stem}.txt").write_text(
                "\n".join(cleaned_lines) + "\n", encoding="utf-8"
            )

    yaml_payload = {
        "path": str(output_dir.resolve()),
        "train": "train/images",
        "val": "val/images",
        "test": "test/images",
        "nc": len(class_names),
        "names": {i: name for i, name in enumerate(class_names)},
    }
    data_yaml_path = output_dir / "data.yaml"
    data_yaml_path.write_text(yaml.safe_dump(yaml_payload, sort_keys=False), encoding="utf-8")

    if staging_dir.exists():
        shutil.rmtree(staging_dir, ignore_errors=True)

    return {
        "data_yaml": str(data_yaml_path),
        "classes": class_names,
        "total_valid": len(valid_pairs),
        "rejected": rejected_count,
        "train": len(splits["train"]),
        "val": len(splits["val"]),
        "test": len(splits["test"]),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Prepare Roboflow or public Construction PPE dataset for YOLOv11."
    )
    parser.add_argument(
        "--raw-dir",
        type=Path,
        default=None,
        help="Path to extracted Roboflow/YOLO dataset directory",
    )
    parser.add_argument(
        "--roboflow-zip",
        type=Path,
        default=None,
        help="Path to downloaded Roboflow YOLOv11 .zip export",
    )
    parser.add_argument(
        "--roboflow-url",
        type=str,
        default=None,
        help="Direct Roboflow/public dataset ZIP download URL",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path("backend/datasets/prepared_ppe"),
    )
    parser.add_argument("--img-size", type=int, default=640)
    parser.add_argument("--max-samples", type=int, default=None)
    args = parser.parse_args()

    stats = prepare_dataset(
        raw_dir=args.raw_dir,
        output_dir=args.out_dir,
        roboflow_zip=args.roboflow_zip,
        roboflow_url=args.roboflow_url,
        img_size=args.img_size,
        max_samples=args.max_samples,
    )
    print("Dataset preparation complete:", stats)
