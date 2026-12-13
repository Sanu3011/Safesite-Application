import { HardHat } from 'lucide-react';
import { useState } from 'react';

const OBJECTIVES = [
  'Automate construction-site PPE inspection across static images and recorded site videos using real-time object detection.',
  'Detect five essential safety items — Helmet, Safety Vest, Safety Goggles, Gloves, and Safety Boots — with confidence scores.',
  'Associate detected PPE items spatially with individual worker bounding boxes rather than assuming global scene compliance.',
  'Generate structured worker-wise compliance tables and downloadable PDF and CSV safety audit reports without external databases.',
];

const METHODOLOGY_STEPS = [
  {
    step: '01. Dataset Preparation',
    detail:
      'Resize site imagery to 640x640 letterbox frames, verify YOLO annotation syntax, validate bounding boxes within [0, 1], and split into train, validation, and test sets.',
  },
  {
    step: '02. YOLOv11 Fine-Tuning',
    detail:
      'Train Ultralytics YOLOv11 with mosaic, HSV jitter, scale, and horizontal flip augmentations to export verified PPE weights at backend/models/best.pt.',
  },
  {
    step: '03. Media Inference',
    detail:
      'Process uploaded JPG/PNG images and MP4/AVI/MOV video frames via Flask, OpenCV, and Ultralytics YOLO.',
  },
  {
    step: '04. Spatial Association',
    detail:
      'Map each PPE detection to anatomical head, torso, hand, and footwear regions of localized workers to classify Compliant, Non-Compliant, or Inconclusive.',
  },
  {
    step: '05. Audit Reporting',
    detail:
      'Render annotated bounding boxes and export session-scoped PDF and CSV compliance reports stored locally in temporary folders.',
  },
];

const PPE_CATEGORIES = [
  {
    name: 'Helmet',
    zone: 'Head & Cranial Zone',
    purpose: 'Protects workers from falling debris, overhead tools, and structural impact hazards.',
  },
  {
    name: 'Safety Vest',
    zone: 'Upper Torso Zone',
    purpose: 'Ensures high-visibility worker contrast near cranes, excavators, and haul routes.',
  },
  {
    name: 'Safety Goggles',
    zone: 'Facial & Eye Zone',
    purpose: 'Shields eyes against dust, concrete particulates, sparks, and chemical splashes.',
  },
  {
    name: 'Gloves',
    zone: 'Hand & Wrist Reach',
    purpose: 'Guards against abrasions, sharp rebar edges, pinch points, and thermal contact.',
  },
  {
    name: 'Safety Boots',
    zone: 'Lower Foot Zone',
    purpose: 'Provides toe crush protection, puncture resistance, and slip control on uneven slabs.',
  },
];

const TECH_STACK = [
  { layer: 'Frontend UI', stack: 'React 19, Vite, TypeScript, Tailwind CSS' },
  { layer: 'Visualization', stack: 'Recharts, Lucide React Icons' },
  { layer: 'Backend API', stack: 'Python Flask, Werkzeug, Flask-CORS' },
  { layer: 'AI & Vision', stack: 'Ultralytics YOLOv11, PyTorch, OpenCV, FFmpeg' },
  { layer: 'Report Export', stack: 'ReportLab (PDF), Python CSV Module' },
  { layer: 'Storage Model', stack: 'Ephemeral local folders (uploads/, outputs/, reports/)' },
];

export function AboutPage() {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [ppeImgFailed, setPpeImgFailed] = useState(false);

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-xl overflow-hidden border border-slate-200 bg-[#0B1E3B]">
        {!heroImgFailed ? (
          <img
            src="/src/assets/images/safesite_hero_banner_1796996719717.jpg"
            alt="Construction engineers wearing hard hats, safety vests, goggles, and gloves inspecting structural framing"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="w-full h-64 sm:h-80 object-cover"
          />
        ) : (
          <div className="w-full h-64 sm:h-80 bg-gradient-to-br from-[#0B1E3B] to-[#1E3A8A] flex items-center justify-center">
            <HardHat className="w-16 h-16 text-white/30" aria-hidden="true" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3B]/95 via-[#0B1E3B]/55 to-transparent flex flex-col justify-end p-6 sm:p-8">
          <div className="max-w-3xl space-y-2 text-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Intelligent Worker Safety Compliance System
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              SafeSite AI — Automated PPE Detection Using YOLOv11
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Computer-vision safety inspection for construction images and video feeds with worker-level spatial compliance evaluation.
            </p>
          </div>
        </div>
      </section>

      {/* Problem Statement & Objectives */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h3 className="text-lg font-semibold text-[#0B1E3B]">
            Problem Statement
          </h3>
          <p className="text-sm text-slate-700 leading-relaxed">
            Construction sites face safety risks when workers fail to wear appropriate personal protective equipment. Manual safety monitoring is time-consuming and may fail to identify violations consistently. This project proposes an AI-based PPE detection system using YOLOv11 to analyze images and videos and identify PPE compliance.
          </p>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h3 className="text-lg font-semibold text-[#0B1E3B]">
            Project Objectives
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {OBJECTIVES.map((obj, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[#1E3A8A] mt-0.5 shrink-0">
                  0{idx + 1}.
                </span>
                <span className="leading-relaxed">{obj}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Proposed Methodology */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-[#0B1E3B]">
            Proposed Methodology
          </h3>
          <p className="text-xs text-slate-500">
            End-to-end pipeline from dataset preparation and YOLOv11 training to spatial compliance analysis
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {METHODOLOGY_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-lg p-4 space-y-2 bg-slate-50"
            >
              <div className="text-xs font-semibold text-[#1D4ED8]">
                {item.step}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* YOLOv11 Architecture Overview & PPE Categories */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-lg font-semibold text-[#0B1E3B]">
            YOLOv11 Architecture Overview
          </h3>
          <p className="text-sm text-slate-700 leading-relaxed">
            YOLOv11 advances single-stage object detection with refined multi-scale feature extraction, ideal for detecting small PPE items such as goggles and gloves alongside full-body worker silhouettes.
          </p>
          <div className="divide-y divide-slate-200 text-sm">
            <div className="py-3 space-y-1">
              <div className="font-semibold text-[#0B1E3B]">
                Backbone (C3k2 + SPPF + C2PSA)
              </div>
              <p className="text-xs text-slate-600">
                Cross-stage partial blocks with C3k2 kernels, Spatial Pyramid Pooling Fast (SPPF), and Cross-Stage Partial with Spatial Attention (C2PSA) improve sensitivity to small PPE objects.
              </p>
            </div>
            <div className="py-3 space-y-1">
              <div className="font-semibold text-[#0B1E3B]">
                Neck (PAN-FPN Multi-Scale Fusion)
              </div>
              <p className="text-xs text-slate-600">
                Bidirectional feature aggregation combines high-resolution spatial detail with deep semantic context across P3, P4, and P5 detection scales.
              </p>
            </div>
            <div className="py-3 space-y-1">
              <div className="font-semibold text-[#0B1E3B]">
                Anchor-Free Decoupled Detection Head
              </div>
              <p className="text-xs text-slate-600">
                Separates bounding-box regression from class probability prediction for precise localization and calibrated confidence scoring.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-video bg-slate-100 border-b border-slate-200">
            {!ppeImgFailed ? (
              <img
                src="/src/assets/images/ppe_equipment_overview_1796996719436.jpg"
                alt="Five PPE categories: safety helmet, high-visibility vest, safety goggles, work gloves, and safety boots"
                referrerPolicy="no-referrer"
                onError={() => setPpeImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-slate-100 flex items-center justify-center text-xs text-slate-500">
                PPE Equipment Reference
              </div>
            )}
          </div>
          <div className="p-6 space-y-3 flex-1">
            <h3 className="text-base font-semibold text-[#0B1E3B]">
              Five Target PPE Categories
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              {PPE_CATEGORIES.map((cat) => (
                <div key={cat.name} className="py-2 flex items-start justify-between gap-4">
                  <div>
                    <span className="font-semibold text-slate-900">{cat.name}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500">{cat.zone}</span>
                    <p className="text-slate-600 mt-0.5">{cat.purpose}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      
         
    </div>
  );
}
