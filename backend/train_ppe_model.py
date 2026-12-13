"""
SafeSite AI - YOLOv11 PPE Model Training Script
Automatically prepares a public Construction PPE dataset (or a Roboflow YOLOv11 export),
fine-tunes YOLOv11 with construction-site data augmentation, evaluates on the test split,
and exports the trained weights to backend/models/best.pt.
"""

from __future__ import annotations

import argparse
import shutil
from pathlib import Path
from typing import Optional

from ultralytics import YOLO

from dataset_prep import prepare_dataset


def train_ppe_detector(
    data_yaml: Optional[Path] = None,
    roboflow_zip: Optional[Path] = None,
    roboflow_url: Optional[str] = None,
    raw_dir: Optional[Path] = None,
    base_weights: str = "yolo11n.pt",
    epochs: int = 50,
    imgsz: int = 640,
    batch: int = 16,
    device: str = "cpu",
    max_samples: Optional[int] = None,
    export_to_models: bool = True,
) -> Path:
    if data_yaml is None:
        prepared_dir = Path(__file__).resolve().parent / "datasets" / "prepared_ppe"
        prep_stats = prepare_dataset(
            raw_dir=raw_dir,
            output_dir=prepared_dir,
            roboflow_zip=roboflow_zip,
            roboflow_url=roboflow_url,
            img_size=imgsz,
            max_samples=max_samples,
        )
        print("[SafeSite Training] Prepared dataset:", prep_stats)
        data_yaml = Path(str(prep_stats["data_yaml"]))

    if not data_yaml.exists():
        raise FileNotFoundError(
            f"Dataset config '{data_yaml}' not found."
        )

    model = YOLO(base_weights)
    results = model.train(
        data=str(data_yaml),
        epochs=epochs,
        imgsz=imgsz,
        batch=batch,
        device=device,
        project=str(Path(__file__).resolve().parent / "runs"),
        name="yolov11_ppe",
        exist_ok=True,
        # Construction-site data augmentations
        hsv_h=0.015,
        hsv_s=0.65,
        hsv_v=0.45,
        degrees=10.0,
        translate=0.1,
        scale=0.5,
        shear=2.0,
        fliplr=0.5,
        mosaic=1.0,
        mixup=0.1,
        patience=15,
    )

    save_dir = Path(results.save_dir)
    trained_best = save_dir / "weights" / "best.pt"
    if not trained_best.exists():
        raise RuntimeError(f"Training completed but {trained_best} was not generated.")

    # Evaluate on held-out test split
    best_model = YOLO(str(trained_best))
    best_model.val(data=str(data_yaml), split="test", device=device)

    if export_to_models:
        target_weights = Path(__file__).resolve().parent / "models" / "best.pt"
        target_weights.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(trained_best, target_weights)
        print(f"Exported trained PPE model to {target_weights}")
        return target_weights

    return trained_best


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Prepare dataset and train YOLOv11 on Roboflow/Construction PPE dataset."
    )
    parser.add_argument(
        "--data",
        type=Path,
        default=None,
        help="Optional path to already-prepared data.yaml",
    )
    parser.add_argument(
        "--roboflow-zip",
        type=Path,
        default=None,
        help="Optional Roboflow YOLOv11 .zip dataset export",
    )
    parser.add_argument(
        "--roboflow-url",
        type=str,
        default=None,
        help="Optional Roboflow/public dataset ZIP download URL",
    )
    parser.add_argument(
        "--raw-dir",
        type=Path,
        default=None,
        help="Optional extracted Roboflow/YOLO dataset directory",
    )
    parser.add_argument("--weights", type=str, default="yolo11n.pt")
    parser.add_argument("--epochs", type=int, default=50)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--device", type=str, default="cpu")
    parser.add_argument("--max-samples", type=int, default=None)
    args = parser.parse_args()

    train_ppe_detector(
        data_yaml=args.data,
        roboflow_zip=args.roboflow_zip,
        roboflow_url=args.roboflow_url,
        raw_dir=args.raw_dir,
        base_weights=args.weights,
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        max_samples=args.max_samples,
    )
