"""
SafeSite AI - Report Generator
Generates downloadable PDF and CSV compliance reports stored temporarily in backend/reports/.
"""

from __future__ import annotations

import csv
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_csv_report(records: List[Dict[str, Any]], output_path: Path) -> Path:
    """Writes structured worker-level and media-level compliance data to CSV."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "Result ID",
        "Timestamp",
        "Media Type",
        "Filename",
        "Worker ID",
        "Helmet",
        "Safety Vest",
        "Safety Goggles",
        "Gloves",
        "Safety Boots",
        "Overall Compliance Status",
        "Media Compliance %",
        "Average Model Confidence %",
        "Notes",
    ]

    with output_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for rec in records:
            summary = rec.get("summary", {})
            workers = rec.get("workers", [])
            if not workers:
                writer.writerow(
                    {
                        "Result ID": rec.get("id", ""),
                        "Timestamp": rec.get("created_at", ""),
                        "Media Type": rec.get("media_type", ""),
                        "Filename": rec.get("original_filename", ""),
                        "Worker ID": "N/A",
                        "Helmet": "Not identifiable",
                        "Safety Vest": "Not identifiable",
                        "Safety Goggles": "Not identifiable",
                        "Gloves": "Not identifiable",
                        "Safety Boots": "Not identifiable",
                        "Overall Compliance Status": "No Workers Detected",
                        "Media Compliance %": summary.get("compliance_percentage", 0.0),
                        "Average Model Confidence %": summary.get("average_confidence", 0.0),
                        "Notes": "No workers localized in media.",
                    }
                )
            else:
                for w in workers:
                    writer.writerow(
                        {
                            "Result ID": rec.get("id", ""),
                            "Timestamp": rec.get("created_at", ""),
                            "Media Type": rec.get("media_type", ""),
                            "Filename": rec.get("original_filename", ""),
                            "Worker ID": w.get("worker_id", ""),
                            "Helmet": w.get("helmet", "Not identifiable"),
                            "Safety Vest": w.get("safety_vest", "Not identifiable"),
                            "Safety Goggles": w.get("goggles", "Not identifiable"),
                            "Gloves": w.get("gloves", "Not identifiable"),
                            "Safety Boots": w.get("safety_boots", "Not identifiable"),
                            "Overall Compliance Status": w.get("overall_status", "Inconclusive"),
                            "Media Compliance %": summary.get("compliance_percentage", 0.0),
                            "Average Model Confidence %": summary.get("average_confidence", 0.0),
                            "Notes": w.get("notes") or "",
                        }
                    )

    return output_path


def generate_pdf_report(records: List[Dict[str, Any]], output_path: Path) -> Path:
    """Builds a formatted SafeSite AI compliance inspection report PDF via ReportLab."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=letter,
        rightMargin=0.6 * inch,
        leftMargin=0.6 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SafeSiteTitle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.HexColor("#0B1E3B"),
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "SafeSiteSub",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#475569"),
        spaceAfter=14,
    )
    section_style = ParagraphStyle(
        "SafeSiteSection",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=colors.HexColor("#0F294D"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "SafeSiteBody",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=6,
    )

    elements: List[Any] = [
        Paragraph("SafeSite AI — Worker Safety &amp; PPE Compliance Report", title_style),
        Paragraph(
            f"Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')} | Model Engine: Ultralytics YOLOv11 (best.pt)",
            subtitle_style,
        ),
    ]

    for rec in records:
        summary = rec.get("summary", {})
        elements.append(
            Paragraph(
                f"Inspection Record: {rec.get('original_filename', 'Media')} ({rec.get('media_type', 'image').upper()})",
                section_style,
            )
        )
        elements.append(
            Paragraph(
                f"Processed at {rec.get('created_at', '')} | Workers: {summary.get('total_workers', 0)} | "
                f"Compliant: {summary.get('compliant_workers', 0)} | Non-Compliant: {summary.get('non_compliant_workers', 0)} | "
                f"Compliance: {summary.get('compliance_percentage', 0.0)}% | Avg Confidence: {summary.get('average_confidence', 0.0)}%",
                body_style,
            )
        )

        # Worker compliance table
        workers = rec.get("workers", [])
        if workers:
            table_data = [
                ["Worker ID", "Helmet", "Safety Vest", "Goggles", "Gloves", "Safety Boots", "Status"]
            ]
            for w in workers:
                table_data.append(
                    [
                        w.get("worker_id", ""),
                        w.get("helmet", ""),
                        w.get("safety_vest", ""),
                        w.get("goggles", ""),
                        w.get("gloves", ""),
                        w.get("safety_boots", ""),
                        w.get("overall_status", ""),
                    ]
                )

            table = Table(table_data, repeatRows=1, colWidths=[0.75 * inch, 0.95 * inch, 0.95 * inch, 0.95 * inch, 0.95 * inch, 0.95 * inch, 1.15 * inch])
            style_cmds = [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0B1E3B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
            for row_idx, w in enumerate(workers, start=1):
                st = w.get("overall_status", "")
                if st == "Compliant":
                    style_cmds.append(("TEXTCOLOR", (-1, row_idx), (-1, row_idx), colors.HexColor("#15803D")))
                elif st == "Non-Compliant":
                    style_cmds.append(("TEXTCOLOR", (-1, row_idx), (-1, row_idx), colors.HexColor("#B91C1C")))
                else:
                    style_cmds.append(("TEXTCOLOR", (-1, row_idx), (-1, row_idx), colors.HexColor("#B45309")))

            table.setStyle(TableStyle(style_cmds))
            elements.append(table)
            elements.append(Spacer(1, 10))
        else:
            elements.append(Paragraph("No workers were localized in this media asset.", body_style))

        # PPE-wise summary
        ppe_summary = rec.get("ppe_summary", [])
        if ppe_summary:
            ppe_rows = [["PPE Category", "Model Support", "Detected", "Missing", "Not Identifiable"]]
            for p in ppe_summary:
                ppe_rows.append(
                    [
                        p.get("category", ""),
                        "Supported" if p.get("supported") else "Unsupported",
                        str(p.get("workers_detected", 0)),
                        str(p.get("workers_missing", 0)),
                        str(p.get("workers_not_identifiable", 0)),
                    ]
                )
            ptable = Table(ppe_rows, repeatRows=1, colWidths=[1.6 * inch, 1.4 * inch, 1.1 * inch, 1.1 * inch, 1.45 * inch])
            ptable.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E3A8A")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                        ("FONTSIZE", (0, 0), (-1, -1), 8),
                        ("ALIGN", (1, 0), (-1, -1), "CENTER"),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                        ("TOPPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ]
                )
            )
            elements.append(ptable)
            elements.append(Spacer(1, 14))

    doc.build(elements)
    return output_path
