import { ArrowRight, HardHat, ScanEye } from 'lucide-react';
import { useState } from 'react';
import type { PageKey } from '../types/safety';

interface HomePageProps {
  onNavigate: (page: PageKey) => void;
}

const PPE_ITEMS = [
  'Helmet',
  'Safety Vest',
  'Safety Goggles',
  'Gloves',
  'Safety Boots',
];

export function HomePage({ onNavigate }: HomePageProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="py-8 sm:py-14">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              SafeSite AI · Worker Safety Compliance
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold text-[#0B1E3B] tracking-tight leading-[1.12] text-balance">
              AI-Powered Worker Safety and PPE Compliance Monitoring
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Upload construction-site images or videos to detect Personal Protective Equipment using YOLOv11 and OpenCV. SafeSite AI verifies helmets, safety vests, goggles, gloves, and safety boots for each worker and generates compliance reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('detection')}
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#0B1E3B] text-white text-sm font-semibold shadow-sm transition-all duration-150 whitespace-nowrap shrink-0"
            >
              <ScanEye className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Detect PPE</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 hover:border-[#1D4ED8] hover:bg-blue-50/60 text-[#0B1E3B] hover:text-[#1D4ED8] text-sm font-semibold transition-all duration-150 whitespace-nowrap shrink-0"
            >
              <span>View Dashboard</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
            {PPE_ITEMS.map((item, idx) => (
              <span key={item} className="inline-flex items-center gap-3">
                <span className="font-medium text-[#0B1E3B]">{item}</span>
                {idx < PPE_ITEMS.length - 1 && (
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[280px] sm:min-h-[380px] rounded-xl overflow-hidden border border-slate-200 bg-[#0B1E3B]">
            {!imgFailed ? (
              <img
                src="/src/assets/images/safesite_hero_banner_1796996719717.jpg"
                alt="Construction site engineers wearing hard hats, high-visibility vests, safety goggles, and gloves"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-white bg-gradient-to-br from-[#0B1E3B] to-[#1D4ED8]">
                <HardHat className="w-14 h-14 text-white/40 mb-3" aria-hidden="true" />
                <div className="text-sm font-medium text-slate-200">
                  SafeSite AI Construction PPE Inspection
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
