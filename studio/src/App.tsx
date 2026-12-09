import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/app-shell";
import { ClusterProvider } from "@/context/cluster-context";
import { ClustersPage } from "@/pages/clusters";
import { DiagnosticsPage } from "@/pages/diagnostics";
import { ExplorerPage } from "@/pages/explorer";
import { GuidedInvestigationPage } from "@/pages/guided-investigation";
import { HistoryPage } from "@/pages/history";
import { OverviewPage } from "@/pages/overview";
import { PipelinesPage } from "@/pages/pipelines";
import { PlaygroundPage } from "@/pages/playground";
import { SettingsPage } from "@/pages/settings";

export default function App() {
  return (
    <BrowserRouter>
      <ClusterProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<OverviewPage />} />
            <Route path="clusters" element={<ClustersPage />} />
            <Route path="explorer" element={<ExplorerPage />} />
            <Route path="pipelines" element={<PipelinesPage />} />
            <Route path="investigate/logs" element={<GuidedInvestigationPage guideId="logs" />} />
            <Route path="investigate/events" element={<GuidedInvestigationPage guideId="events" />} />
            <Route path="investigate/health" element={<GuidedInvestigationPage guideId="health" />} />
            <Route path="investigate/predict" element={<GuidedInvestigationPage guideId="predict" />} />
            <Route
              path="investigate/certificates"
              element={<GuidedInvestigationPage guideId="certificates" />}
            />
            <Route path="playground" element={<PlaygroundPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="diagnostics" element={<DiagnosticsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ClusterProvider>
    </BrowserRouter>
  );
}