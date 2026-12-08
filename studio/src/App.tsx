import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/app-shell";
import { ClusterProvider } from "@/context/cluster-context";
import { ClustersPage } from "@/pages/clusters";
import { ExplorerPage } from "@/pages/explorer";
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
            <Route path="playground" element={<PlaygroundPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ClusterProvider>
    </BrowserRouter>
  );
}