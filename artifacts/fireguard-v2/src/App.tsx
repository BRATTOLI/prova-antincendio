import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import LoginPage from "@/pages/login";
import DashboardPage from "@/pages/dashboard";
import ClientiPage from "@/pages/clienti";
import ClienteDetailPage from "@/pages/cliente-detail";
import PresidiPage from "@/pages/presidi";
import PresidioDetailPage from "@/pages/presidio-detail";
import SchedePage from "@/pages/schede";
import SchedaNuovaPage from "@/pages/scheda-nuova";
import SchedaDetailPage from "@/pages/scheda-detail";
import ScadenzarioPage from "@/pages/scadenzario";
import QRCodePage from "@/pages/qrcode";
import SchedeBianchePage from "@/pages/schede-bianche";
import ImportExcelPage from "@/pages/import-excel";
import ImpostazioniPage from "@/pages/impostazioni";
import GiroTecnicoPage from "@/pages/giro-tecnico";
import RicambiPage from "@/pages/ricambi";
import PreventiviPage from "@/pages/preventivi";
import PreventivoDetailPage from "@/pages/preventivo-detail";
import ScannerPage from "@/pages/scanner";
import BIPage from "@/pages/bi";
import ManualePage from "@/pages/manuale";
import TarghettePage from "@/pages/targhette";
import RegistroPage from "@/pages/registro";
import StoricoPage from "@/pages/storico";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function ProtectedRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-sidebar flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-sidebar-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sidebar-foreground/60 text-sm">Caricamento...</p>
        </div>
      </div>
    );
  }

  if (!user) return <LoginPage />;

  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={() => <Redirect to="/dashboard" />} />
        <Route path="/dashboard" component={DashboardPage} />
        <Route path="/clienti" component={ClientiPage} />
        <Route path="/clienti/:id" component={ClienteDetailPage} />
        <Route path="/presidi" component={PresidiPage} />
        <Route path="/presidi/:id" component={PresidioDetailPage} />
        <Route path="/registro" component={RegistroPage} />
        <Route path="/storico" component={StoricoPage} />
        <Route path="/schede" component={SchedePage} />
        <Route path="/schede/nuova" component={SchedaNuovaPage} />
        <Route path="/schede/:id" component={SchedaDetailPage} />
        <Route path="/scadenzario" component={ScadenzarioPage} />
        <Route path="/qrcode" component={QRCodePage} />
        <Route path="/schede-bianche" component={SchedeBianchePage} />
        <Route path="/import-excel" component={ImportExcelPage} />
        <Route path="/giro-tecnico" component={GiroTecnicoPage} />
        <Route path="/ricambi" component={RicambiPage} />
        <Route path="/preventivi" component={PreventiviPage} />
        <Route path="/preventivi/:id" component={PreventivoDetailPage} />
        <Route path="/scanner" component={ScannerPage} />
        <Route path="/targhette" component={TarghettePage} />
        <Route path="/la-mia-ditta" component={ImpostazioniPage} />
        <Route path="/bi" component={BIPage} />
        <Route path="/impostazioni" component={ImpostazioniPage} />
        <Route path="/manuale" component={ManualePage} />
        <Route component={NotFound} />
      </Switch>
    </AppLayout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <ProtectedRoutes />
          </WouterRouter>
        </AuthProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
