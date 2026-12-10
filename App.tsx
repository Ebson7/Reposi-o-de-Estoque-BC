import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { UserPortal } from './components/UserPortal';
import { AdminPortal } from './components/AdminPortal';
import { RequestsHistory } from './components/RequestsHistory';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LoginGate } from './components/LoginGate';
import { HelpModal } from './components/HelpModal';
import { PhoneEmulatorShell } from './components/PhoneEmulatorShell';
import { AdminWhatsAppAuthModal } from './components/AdminWhatsAppAuthModal';
import { PWAInstallModal } from './components/PWAInstallModal';
import { StockLookupPortal } from './components/StockLookupPortal';
import { AppState, StockRequest, CatalogMeta, WhatsAppConfig, SecurityConfig, CreateOrderPayload } from './types';
import { api } from './api';
import { firebaseService, DEFAULT_SECURITY_CONFIG } from './firebaseService';
import { fcmService, PushNotificationItem } from './fcmService';
import { forceAppFullUpdate, checkForAppUpdate } from './pwaManager';
import { KeyRound, X, ShieldAlert, Loader2, Bell, Sparkles, RefreshCw } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'consult' | 'user' | 'requests' | 'admin'>('consult');
  
  const [authRole, setAuthRole] = useState<'none' | 'vendor' | 'admin'>('none');

  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(DEFAULT_SECURITY_CONFIG);

  const [activeVendor, setActiveVendor] = useState<string>(() => {
    return localStorage.getItem('marsil_active_vendor') || '';
  });

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('marsil_dark_mode') === 'true';
  });

  // Server State
  const [catalogMeta, setCatalogMeta] = useState<CatalogMeta>({
    totalProducts: 0,
    lastUpdated: new Date().toISOString(),
    sourceName: 'Carregando...',
    syncUrl: '',
    itensComEstoqueMarsil: 0,
    itensComEstoqueBoraceia: 0,
    itensZerados: 0
  });

  const [requests, setRequests] = useState<StockRequest[]>([]);
  const [vendedores, setVendedores] = useState<string[]>([]);
  const [whatsappConfig, setWhatsappConfig] = useState<WhatsAppConfig>({
    enabled: true,
    phoneNumber: '5511999999999'
  });

  // Connection & Refresh State
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [appInitialized, setAppInitialized] = useState(false);

  // Login Modal
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginInitialRole, setLoginInitialRole] = useState<'vendor' | 'admin'>('vendor');

  // Help Modal
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Push Notification Toast State
  const [pushBanner, setPushBanner] = useState<{ title: string; body: string; count?: number } | null>(null);

  // PWA New Code Version Update State
  const [hasAppUpdate, setHasAppUpdate] = useState(false);

  // Phone Emulation (Mobile simulator) mode on desktop
  const [isPhoneEmulating, setIsPhoneEmulating] = useState<boolean>(() => {
    const saved = localStorage.getItem('marsil_phone_emulating');
    return saved !== null ? saved === 'true' : true;
  });

  const handleTogglePhoneEmulating = () => {
    setIsPhoneEmulating(prev => {
      const next = !prev;
      localStorage.setItem('marsil_phone_emulating', String(next));
      return next;
    });
  };

  // Dark mode effect
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('marsil_dark_mode', 'true');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('marsil_dark_mode', 'false');
    }
  }, [isDarkMode]);

  // Garantia de segurança: ninguém entra logado ao abrir a aplicação
  useEffect(() => {
    localStorage.removeItem('marsil_auth_role');
    sessionStorage.removeItem('marsil_auth_role');
  }, []);

  // Persist active vendor
  const handleSelectVendor = (vendor: string) => {
    setActiveVendor(vendor);
    if (vendor) {
      localStorage.setItem('marsil_active_vendor', vendor);
    } else {
      localStorage.removeItem('marsil_active_vendor');
    }
  };

  // Initial Fetch of Data
  const loadInitialData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [statusRes, reqsRes, vendsRes] = await Promise.all([
        api.getStatus(),
        api.getRequests(),
        api.getVendedores()
      ]);

      if (statusRes.catalogMeta && statusRes.catalogMeta.totalProducts > 0) {
        setCatalogMeta(statusRes.catalogMeta);
      }
      setWhatsappConfig(statusRes.whatsappConfig);
      setRequests(reqsRes);
      setVendedores(vendsRes);

      // Se o catálogo possui menos de 10 produtos ou ainda não carregou localmente, sincroniza sem sobrescrever meta válido com 0
      if (statusRes.productsCount <= 10) {
        const syncedMeta = await api.syncCatalog(false);
        if (syncedMeta && syncedMeta.totalProducts > 0) {
          setCatalogMeta(syncedMeta);
        }
      }
    } catch (err) {
      console.error("[App] Erro ao carregar dados iniciais:", err);
    } finally {
      setIsRefreshing(false);
      setAppInitialized(true);
    }
  }, []);

  // Setup Firebase Firestore Real-Time Subscriptions, SSE and Focus/Visibility listeners
  useEffect(() => {
    loadInitialData();

    console.log("[Firebase] Ativando assinaturas em tempo real do Firestore...");
    setIsRealtimeConnected(true);

    // 1. Escuta solicitações em tempo real no Firestore
    const unsubRequests = firebaseService.subscribeToRequests((liveRequests) => {
      setRequests(liveRequests);
      setIsRealtimeConnected(true);
      setAppInitialized(true);
    });

    // 2. Escuta lista de vendedores em tempo real no Firestore
    const unsubVendedores = firebaseService.subscribeToVendedores((liveVendors) => {
      if (liveVendors && liveVendors.length > 0) {
        setVendedores(liveVendors);
      }
    });

    // 3. Escuta configurações de WhatsApp em tempo real no Firestore
    const unsubWhatsApp = firebaseService.subscribeToWhatsAppConfig((liveCfg) => {
      if (liveCfg) {
        setWhatsappConfig(liveCfg);
      }
    });

    // 4. Escuta metadados do catálogo em tempo real no Firestore (reflete apenas versões mais novas)
    const unsubCatalogMeta = firebaseService.subscribeToCatalogMeta((liveMeta) => {
      if (liveMeta && liveMeta.lastUpdated && liveMeta.totalProducts > 0) {
        setCatalogMeta(prev => {
          const liveTime = new Date(liveMeta.lastUpdated).getTime();
          const prevTime = new Date(prev.lastUpdated || 0).getTime();
          const isNewer = !isNaN(liveTime) && (isNaN(prevTime) || liveTime > prevTime);

          if (prev.totalProducts > 10 && !isNewer) {
            return prev;
          }

          if (prev.totalProducts <= 10 || isNewer) {
            console.log("[App] Nova versão de catálogo detectada no Firestore! Atualizando produtos...");
            api.syncCatalog(true).then(newMeta => {
              if (newMeta && newMeta.totalProducts > 0) {
                setCatalogMeta(newMeta);
              }
            }).catch(() => {});
          }
          return { ...prev, ...liveMeta };
        });
      }
    });

    // 5. Escuta senhas de acesso em tempo real no Firestore
    const unsubSecurity = firebaseService.subscribeToSecurityConfig((liveSec) => {
      if (liveSec) {
        setSecurityConfig(liveSec);
      }
    });

    // 6. Escuta eventos locais de catálogo atualizado
    const handleLocalCatalogRefreshed = (e: any) => {
      if (e.detail && e.detail.totalProducts > 0) {
        setCatalogMeta(e.detail);
      }
    };
    window.addEventListener('marsil_catalog_refreshed', handleLocalCatalogRefreshed);

    // 7. Sincronização automática com throttle quando o usuário volta ao PWA / app
    let lastFocusCheckAt = 0;
    const handleVisibilityOrFocus = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && now - lastFocusCheckAt > 30000) {
        lastFocusCheckAt = now;
        api.getStatus().then(statusRes => {
          if (statusRes.catalogMeta && statusRes.catalogMeta.totalProducts > 0) {
            setCatalogMeta(statusRes.catalogMeta);
          }
        }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // 8. EventSource (SSE) do servidor Node para transmissão imediata
    let sse: EventSource | null = null;
    try {
      sse = new EventSource('/api/events');
      sse.addEventListener('catalog_updated', (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data);
          if (data.meta) {
            setCatalogMeta(data.meta);
            api.syncCatalog(true).catch(() => {});
          }
        } catch {}
      });

      sse.addEventListener('push_notification', (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data);
          setPushBanner({
            title: data.title || '📦 Catálogo Marsil Atualizado!',
            body: data.body || 'O estoque foi atualizado pelo administrador.',
            count: data.count
          });
          fcmService.triggerNativeNotification(data.title, data.body);
          api.syncCatalog(true).then(newMeta => {
            setCatalogMeta(newMeta);
          }).catch(() => {});
        } catch {}
      });
    } catch {}

    // 9. Assinatura em tempo real de Notificações Push via Firestore (universal para Web, Mobile e PWA)
    const unsubPush = fcmService.subscribeToPushNotifications((notif) => {
      setPushBanner({
        title: notif.title,
        body: notif.body,
        count: notif.totalProducts
      });
      api.syncCatalog(true).then(newMeta => {
        setCatalogMeta(newMeta);
      }).catch(() => {});
    });

    // 10. Escuta evento de nova versão do Service Worker / PWA
    const handlePwaUpdateAvailable = () => {
      console.log('[App] Notificação recebida: nova versão do aplicativo instalada!');
      setHasAppUpdate(true);
    };
    window.addEventListener('pwa_update_available', handlePwaUpdateAvailable);

    return () => {
      unsubRequests();
      unsubVendedores();
      unsubWhatsApp();
      unsubCatalogMeta();
      unsubSecurity();
      unsubPush();
      window.removeEventListener('marsil_catalog_refreshed', handleLocalCatalogRefreshed);
      window.removeEventListener('pwa_update_available', handlePwaUpdateAvailable);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      if (sse) sse.close();
    };
  }, [loadInitialData]);

  // Recarga manual completa de catálogo, pedidos e verificação de nova versão do aplicativo
  const handleManualFullRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.allSettled([
        loadInitialData(),
        api.syncCatalog(true),
        checkForAppUpdate()
      ]);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Garante restrições de abas conforme nível de acesso
  useEffect(() => {
    if (authRole === 'none' && activeTab !== 'consult') {
      setActiveTab('consult');
    } else if (authRole === 'vendor' && activeTab !== 'user' && activeTab !== 'consult') {
      setActiveTab('user');
    }
  }, [authRole, activeTab]);

  // Handle Submit Request (Single)
  const handleSubmitRequest = async (reqData: Omit<StockRequest, 'id' | 'dataSolicitacao' | 'status'>) => {
    const created = await api.createRequest(reqData);
    setRequests(prev => [created, ...prev]);
    return created;
  };

  // Handle Submit Multi-Item Order
  const handleSubmitOrder = async (payload: CreateOrderPayload, sendWhatsApp = false) => {
    const createdRequests = await api.createOrder(payload);
    setRequests(prev => [...createdRequests, ...prev]);
    return createdRequests;
  };

  // Handle Multi-Item Order Status Update
  const handleUpdateOrderStatus = async (pedidoId: string, status: 'Pendente' | 'Aprovado' | 'Recusado', respostaAdmin?: string) => {
    const result = await api.updateOrderStatus(pedidoId, status, respostaAdmin);
    setRequests(prev => prev.map(r => (r.pedidoId === pedidoId || r.id === pedidoId) ? { ...r, status, respostaAdmin: respostaAdmin || r.respostaAdmin } : r));
    return result;
  };

  // Handle Multi-Item Order Deletion
  const handleDeleteOrder = async (pedidoId: string) => {
    await api.deleteOrder(pedidoId);
    setRequests(prev => prev.filter(r => r.pedidoId !== pedidoId && r.id !== pedidoId));
  };

  // Handle Admin Request Decision
  const handleUpdateRequestStatus = async (id: string, status: 'Pendente' | 'Aprovado' | 'Recusado', resposta?: string) => {
    const updated = await api.updateRequestStatus(id, status, resposta);
    setRequests(prev => prev.map(r => r.id === id ? updated : r));
  };

  // Handle Request Deletion
  const handleDeleteRequest = async (id: string) => {
    await api.deleteRequest(id);
    setRequests(prev => prev.filter(r => r.id !== id));
  };

  // Handle Clear Requests
  const handleClearAllRequests = async () => {
    await api.clearRequests();
    setRequests([]);
  };

  // Handle Add Vendedor
  const handleAddVendedor = async (name: string) => {
    const updatedList = await api.addVendedor(name);
    setVendedores(updatedList);
  };

  // Handle Remove Vendedor
  const handleRemoveVendedor = async (name: string) => {
    const updatedList = await api.removeVendedor(name);
    setVendedores(updatedList);
  };

  // Handle WhatsApp Config
  const handleUpdateWhatsApp = async (config: Partial<WhatsAppConfig>) => {
    const updated = await api.updateWhatsAppConfig(config);
    setWhatsappConfig(updated);
  };

  // Handle Batch Upload Finish
  const handleBatchUploaded = (count: number, meta: CatalogMeta) => {
    setCatalogMeta(meta);
  };

  // Handle Security Passwords Config
  const handleUpdateSecurityConfig = async (cfg: Partial<SecurityConfig>) => {
    const updated = await api.updateSecurityConfig(cfg);
    setSecurityConfig(updated);
  };

  const handleLogout = () => {
    setAuthRole('none');
    localStorage.removeItem('marsil_auth_role');
    sessionStorage.removeItem('marsil_auth_role');
    setActiveTab('consult');
  };

  const handleOpenLoginModal = (role: 'vendor' | 'admin' = 'vendor') => {
    setLoginInitialRole(role);
    setShowLoginModal(true);
  };

  return (
    <PhoneEmulatorShell
      isEmulating={isPhoneEmulating}
      onToggleEmulating={handleTogglePhoneEmulating}
      isDarkMode={isDarkMode}
    >
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">
        
        {/* Executive Header */}
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          authRole={authRole}
          onOpenLogin={handleOpenLoginModal}
          onLogout={handleLogout}
          isDarkMode={isDarkMode}
          setIsDarkMode={setIsDarkMode}
          catalogMeta={catalogMeta}
          isRealtimeConnected={isRealtimeConnected}
          pendingRequestsCount={requests.filter(r => r.status === 'Pendente').length}
          onManualRefresh={handleManualFullRefresh}
          isRefreshing={isRefreshing}
          onOpenHelp={() => setIsHelpOpen(true)}
          isPhoneEmulating={isPhoneEmulating}
          onTogglePhoneEmulating={handleTogglePhoneEmulating}
          activeVendor={activeVendor}
        />

        {/* Banner de Nova Versão da Aplicação (PWA / Code Update) */}
        {hasAppUpdate && (
          <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white px-4 py-3 shadow-lg flex items-center justify-between animate-in slide-in-from-top duration-300">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white animate-spin" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold">Nova versão do aplicativo disponível!</p>
                <p className="text-[11px] sm:text-xs text-emerald-100">
                  Uma atualização do sistema foi detectada. Clique para carregar as melhorias agora.
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => forceAppFullUpdate()}
                className="px-3 py-1.5 bg-white text-emerald-700 text-xs font-black rounded-lg shadow-sm hover:bg-emerald-50 transition-colors flex items-center space-x-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Atualizar Agora</span>
              </button>
              <button
                onClick={() => setHasAppUpdate(false)}
                className="p-1 text-emerald-200 hover:text-white transition-colors"
                title="Fechar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Banner Flutuante de Notificação Push FCM em Tempo Real */}
        {pushBanner && (
          <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white px-4 py-3 shadow-lg flex items-center justify-between animate-in slide-in-from-top duration-300">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-white animate-bounce" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold">{pushBanner.title}</p>
                <p className="text-[11px] sm:text-xs text-blue-100">{pushBanner.body}</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => {
                  setActiveTab(authRole === 'none' ? 'consult' : 'user');
                  setPushBanner(null);
                  window.dispatchEvent(new CustomEvent('marsil_catalog_refreshed'));
                }}
                className="px-3 py-1 bg-white text-blue-700 text-xs font-black rounded-lg shadow-sm hover:bg-blue-50 transition-colors"
              >
                Ver Catálogo
              </button>
              <button
                onClick={() => setPushBanner(null)}
                className="p-1 text-blue-200 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-28 sm:pb-24">
        
        {/* TAB 0: CONSULTE AQUI (SOMENTE CONSULTA DE ESTOQUE) */}
        {activeTab === 'consult' && (
          <StockLookupPortal lastUpdated={catalogMeta.lastUpdated} />
        )}

        {/* TAB 1: CONSULTA E PEDIDOS (USUÁRIO / VENDEDOR) */}
        {activeTab === 'user' && (
          <UserPortal
            requests={requests}
            vendedores={vendedores}
            whatsappConfig={whatsappConfig}
            onSubmitRequest={handleSubmitRequest}
            onSubmitOrder={handleSubmitOrder}
            onViewRequests={authRole === 'admin' ? () => setActiveTab('requests') : undefined}
            activeVendor={activeVendor}
            onSelectVendor={handleSelectVendor}
            lastUpdated={catalogMeta.lastUpdated}
            onOpenHelp={() => setIsHelpOpen(true)}
          />
        )}

        {/* TAB 2: SOLICITAÇÕES (EXCLUSIVO ADMIN / EXPEDIÇÃO) */}
        {activeTab === 'requests' && (
          authRole === 'admin' ? (
            <RequestsHistory
              requests={requests}
              vendedores={vendedores}
              whatsappConfig={whatsappConfig}
              onDeleteRequest={handleDeleteRequest}
              onDeleteOrder={handleDeleteOrder}
              activeVendor={activeVendor}
              onSelectVendor={handleSelectVendor}
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 p-8 sm:p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center max-w-md mx-auto space-y-4 shadow-sm">
              <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto" />
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Acesso Exclusivo do Admin</h3>
                <p className="text-xs text-slate-500 mt-1">
                  O painel de acompanhamento e controle de solicitações pertence ao administrador.
                </p>
              </div>
              <button
                onClick={() => setActiveTab('user')}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
              >
                Voltar para a Tela de Consulta
              </button>
            </div>
          )
        )}

        {/* TAB 3: PAINEL ADMINISTRATIVO (EXCLUSIVO ADMIN) */}
        {activeTab === 'admin' && (
          authRole === 'admin' ? (
            <AdminPortal
              requests={requests}
              vendedores={vendedores}
              whatsappConfig={whatsappConfig}
              catalogMeta={catalogMeta}
              securityConfig={securityConfig}
              onUpdateRequestStatus={handleUpdateRequestStatus}
              onUpdateOrderGroupStatus={handleUpdateOrderStatus}
              onDeleteRequest={handleDeleteRequest}
              onDeleteOrderGroup={handleDeleteOrder}
              onClearAllRequests={handleClearAllRequests}
              onAddVendedor={handleAddVendedor}
              onRemoveVendedor={handleRemoveVendedor}
              onUpdateWhatsApp={handleUpdateWhatsApp}
              onUpdateSecurityConfig={handleUpdateSecurityConfig}
              onBatchUploaded={handleBatchUploaded}
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 p-8 sm:p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center max-w-md mx-auto space-y-4 shadow-sm">
              <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto" />
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Acesso Restrito ao Admin</h3>
                <p className="text-xs text-slate-500 mt-1">
                  O painel de administração e configurações pertence ao administrador.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setActiveTab('user')}
                  className="flex-1 py-2.5 px-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Ir para Consulta
                </button>
                <button
                  onClick={() => {
                    setShowLoginModal(true);
                  }}
                  className="flex-1 py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
                >
                  Entrar como Admin
                </button>
              </div>
            </div>
          )
        )}

      </main>

        {/* Barra de Navegação Inferior para Smartphones */}
        <MobileBottomNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          authRole={authRole}
          onOpenLogin={handleOpenLoginModal}
          pendingRequestsCount={requests.filter(r => r.status === 'Pendente').length}
          onOpenHelp={() => setIsHelpOpen(true)}
        />

        {/* Indicador de Status Offline / Reconexão */}
        <OfflineIndicator />

        {/* Login Modal (para Visitante entrar como Usuário ou Admin) */}
        {showLoginModal && authRole === 'none' && (
          <LoginGate
            securityConfig={securityConfig}
            whatsappConfig={whatsappConfig}
            initialRole={loginInitialRole}
            onClose={() => setShowLoginModal(false)}
            onLoginSuccess={(role) => {
              setAuthRole(role);
              setShowLoginModal(false);
              if (role === 'admin') {
                setActiveTab('admin');
              } else {
                setActiveTab('user');
              }
            }}
            isDarkMode={isDarkMode}
          />
        )}

        {/* Admin WhatsApp 2-Step Auth Modal (quando já logado como Usuário) */}
        <AdminWhatsAppAuthModal
          isOpen={showLoginModal && authRole !== 'none'}
          onClose={() => setShowLoginModal(false)}
          onSuccess={() => {
            setAuthRole('admin');
            setActiveTab('admin');
            setShowLoginModal(false);
          }}
          securityConfig={securityConfig}
          whatsappConfig={whatsappConfig}
        />

        {/* Help / Guide Modal */}
        <HelpModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          isAdmin={authRole === 'admin'}
        />

        {/* Pop-up de Instalar Aplicativo (PWA) */}
        <PWAInstallModal autoPromptDelay={2500} />

        {/* Footer */}
        <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-center text-xs text-slate-400 border-t border-slate-200 dark:border-slate-800 mt-auto">
          <p>Sistema de Gestão de Estoque Marsil & Boracéia • Arquitetura PWA Mobile de Alta Performance</p>
        </footer>

      </div>
    </PhoneEmulatorShell>
  );
}
