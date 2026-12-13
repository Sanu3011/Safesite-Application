import { useCallback, useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { AboutPage } from './pages/AboutPage';
import { DashboardPage } from './pages/DashboardPage';
import { DetectionPage } from './pages/DetectionPage';
import { HomePage } from './pages/HomePage';
import { ResultsPage } from './pages/ResultsPage';
import { fetchHealth, fetchSessionResults } from './services/api';
import type {
  DashboardStats,
  DetectionRecord,
  HealthResponse,
  PageKey,
} from './types/safety';

const EMPTY_STATS: DashboardStats = {
  total_images_processed: 0,
  total_videos_processed: 0,
  total_workers_detected: 0,
  compliant_workers: 0,
  non_compliant_workers: 0,
  inconclusive_workers: 0,
  ppe_compliance_percentage: 0,
  ppe_violation_count: 0,
  ppe_breakdown: [
    { category: 'Helmet', detected: 0, missing: 0, not_identifiable: 0 },
    { category: 'Safety Vest', detected: 0, missing: 0, not_identifiable: 0 },
    { category: 'Safety Goggles', detected: 0, missing: 0, not_identifiable: 0 },
    { category: 'Gloves', detected: 0, missing: 0, not_identifiable: 0 },
    { category: 'Safety Boots', detected: 0, missing: 0, not_identifiable: 0 },
  ],
};

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>('home');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [results, setResults] = useState<DetectionRecord[]>([]);
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  const loadInitialState = useCallback(async () => {
    setLoadingSession(true);
    try {
      const [healthData, sessionData] = await Promise.all([
        fetchHealth().catch(() => null),
        fetchSessionResults().catch(() => null),
      ]);
      if (healthData) setHealth(healthData);
      if (sessionData) {
        setResults(sessionData.results);
        setStats(sessionData.stats);
        if (sessionData.results.length > 0) {
          setSelectedResultId((prev) => prev || sessionData.results[0].id);
        }
      }
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialState();
  }, [loadInitialState]);

  const handleDetectionComplete = (record: DetectionRecord) => {
    setSelectedResultId(record.id);
    void fetchSessionResults()
      .then((sessionData) => {
        setResults(sessionData.results);
        setStats(sessionData.stats);
      })
      .catch(() => {
        setResults((prev) => [record, ...prev]);
      });
  };

  const handleOpenResult = (id: string) => {
    setSelectedResultId(id);
    setActivePage('results');
  };

  const handleSessionCleared = () => {
    setResults([]);
    setStats(EMPTY_STATS);
    setSelectedResultId(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar activePage={activePage} onNavigate={setActivePage} />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 max-w-7xl w-full mx-auto">
        {activePage === 'home' && <HomePage onNavigate={setActivePage} />}

        {activePage === 'dashboard' && (
          <DashboardPage
            health={health}
            stats={stats}
            results={results}
            loading={loadingSession}
            onNavigate={setActivePage}
            onSelectResult={handleOpenResult}
            onModelUpdated={setHealth}
          />
        )}

        {activePage === 'detection' && (
          <DetectionPage
            health={health}
            onModelUpdated={setHealth}
            onDetectionComplete={handleDetectionComplete}
            onOpenResults={handleOpenResult}
          />
        )}

        {activePage === 'results' && (
          <ResultsPage
            results={results}
            selectedResultId={selectedResultId}
            onSelectResult={setSelectedResultId}
            onSessionCleared={handleSessionCleared}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'about' && <AboutPage />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>SafeSite AI — Worker Safety &amp; PPE Compliance Monitoring</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="hover:text-[#0B1E3B] transition-colors"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setActivePage('dashboard')}
              className="hover:text-[#0B1E3B] transition-colors"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActivePage('detection')}
              className="hover:text-[#0B1E3B] transition-colors"
            >
              PPE Detection
            </button>
            <button
              type="button"
              onClick={() => setActivePage('results')}
              className="hover:text-[#0B1E3B] transition-colors"
            >
              Results
            </button>
            <button
              type="button"
              onClick={() => setActivePage('about')}
              className="hover:text-[#0B1E3B] transition-colors"
            >
              About
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
