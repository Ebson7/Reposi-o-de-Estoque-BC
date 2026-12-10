import React, { useState, useEffect } from 'react';
import { Package, Search, ShieldCheck, Sun, Moon, LogOut, KeyRound, Radio, Clock, ShoppingCart, RefreshCw, User, HelpCircle, Smartphone, Monitor, Bell, BellRing, Check } from 'lucide-react';
import { CatalogMeta } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { fcmService } from '../fcmService';

interface HeaderProps {
  activeTab: 'consult' | 'user' | 'requests' | 'admin';
  setActiveTab: (tab: 'consult' | 'user' | 'requests' | 'admin') => void;
  authRole: 'none' | 'vendor' | 'admin';
  onOpenLogin: (role: 'vendor' | 'admin') => void;
  onLogout: () => void;
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean | ((prev: boolean) => boolean)) => void;
  catalogMeta: CatalogMeta;
  isRealtimeConnected: boolean;
  pendingRequestsCount: number;
  onManualRefresh: () => void;
  isRefreshing: boolean;
  onOpenHelp?: () => void;
  isPhoneEmulating?: boolean;
  onTogglePhoneEmulating?: () => void;
  activeVendor?: string;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  authRole,
  onOpenLogin,
  onLogout,
  isDarkMode,
  setIsDarkMode,
  catalogMeta,
  isRealtimeConnected,
  pendingRequestsCount,
  onManualRefresh,
  isRefreshing,
  onOpenHelp,
  isPhoneEmulating,
  onTogglePhoneEmulating,
  activeVendor
}) => {
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
  const [isRequestingNotif, setIsRequestingNotif] = useState(false);
  const [showNotifToast, setShowNotifToast] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(Notification.permission);
      if (Notification.permission === 'granted') {
        fcmService.initFCM(activeVendor || 'Vendedor').catch(() => {});
      }
    }
  }, [activeVendor]);

  const handleToggleNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      alert("Notificações push não são suportadas neste navegador.");
      return;
    }

    if (notificationPermission === 'granted') {
      fcmService.triggerNativeNotification(
        "📦 Notificações Marsil Ativas",
        "Você já está inscrito para receber alertas em tempo real quando o estoque for atualizado!"
      );
      setShowNotifToast(true);
      setTimeout(() => setShowNotifToast(false), 3000);
      return;
    }

    setIsRequestingNotif(true);
    try {
      const res = await fcmService.requestPushPermission(activeVendor || 'Vendedor');
      if (res.granted) {
        setNotificationPermission('granted');
        setShowNotifToast(true);
        setTimeout(() => setShowNotifToast(false), 3000);
        fcmService.triggerNativeNotification(
          "🎉 Notificações Ativadas!",
          "Você receberá alertas em tempo real sempre que o administrador subir um novo estoque!"
        );
      } else if (res.error) {
        alert(res.error);
      }
    } finally {
      setIsRequestingNotif(false);
    }
  };
  const formatTimeAgo = (isoString?: string) => {
    if (!isoString) return 'Desconhecido';
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);
      if (diffMinutes < 1) return 'Agora mesmo';
      if (diffMinutes === 1) return 'Há 1 minuto';
      if (diffMinutes < 60) return `Há ${diffMinutes} min`;
      const diffHours = Math.floor(diffMinutes / 60);
      if (diffHours === 1) return 'Há 1 hora';
      if (diffHours < 24) return `Há ${diffHours} horas`;
      return date.toLocaleDateString('pt-BR');
    } catch {
      return 'Recentemente';
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          
          {/* Logo & Brand Identity */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-tr from-slate-900 to-blue-700 dark:from-blue-600 dark:to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-500/10">
              <Package className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-base sm:text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  MARSIL <span className="text-blue-600 dark:text-blue-400 font-extrabold">•</span> BORACÉIA
                </span>
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                  Estoque v2.0
                </span>
              </div>
              
              {/* Status em Tempo Real & Metadados do Catálogo */}
              <div className="flex items-center space-x-3 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center space-x-1.5" title={isRealtimeConnected ? "Sincronizado na Nuvem via Firebase Firestore" : "Conectando ao Firebase..."}>
                  <span className={`w-2 h-2 rounded-full ${isRealtimeConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                  <span className="font-semibold text-[11px] text-slate-700 dark:text-slate-300">
                    {isRealtimeConnected ? 'Firebase Nuvem' : 'Conectando...'}
                  </span>
                </div>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className="hidden sm:inline text-[11px]">
                  {catalogMeta.totalProducts ? `${catalogMeta.totalProducts.toLocaleString('pt-BR')} itens` : 'Sem itens'}
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-700">•</span>
                <span className="hidden lg:flex items-center space-x-1 text-[11px]" title={`Última atualização: ${catalogMeta.lastUpdated}`}>
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>{formatTimeAgo(catalogMeta.lastUpdated)}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center space-x-1.5 sm:space-x-2">
            
            {/* Botão de Instalar PWA */}
            <PWAInstallButton variant="header" />

            {/* Botão de Notificações Push FCM */}
            <button
              onClick={handleToggleNotifications}
              disabled={isRequestingNotif}
              title={
                notificationPermission === 'granted'
                  ? 'Notificações push de estoque ativas (FCM)'
                  : 'Clique para ativar notificações push de atualização de estoque'
              }
              className={`relative flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                notificationPermission === 'granted'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700 hover:border-blue-300'
              }`}
            >
              {notificationPermission === 'granted' ? (
                <>
                  <BellRing className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden md:inline">Alertas Ativos</span>
                </>
              ) : (
                <>
                  <Bell className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden md:inline">Ativar Alertas</span>
                  <span className="w-2 h-2 rounded-full bg-blue-600 absolute -top-0.5 -right-0.5 animate-ping" />
                </>
              )}
            </button>

            {/* Nav Tabs */}
            {authRole === 'admin' ? (
              <div className="hidden sm:flex bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                <button
                  onClick={() => setActiveTab('consult')}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    activeTab === 'consult'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Search className="w-4 h-4" />
                  <span>Consulte Aqui</span>
                </button>

                <button
                  onClick={() => setActiveTab('user')}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    activeTab === 'user'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Package className="w-4 h-4" />
                  <span>Pedidos</span>
                </button>

                <button
                  onClick={() => setActiveTab('requests')}
                  className={`relative flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    activeTab === 'requests'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Solicitações</span>
                  {pendingRequestsCount > 0 && (
                    <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-white">
                      {pendingRequestsCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('admin')}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    activeTab === 'admin'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Admin</span>
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                <button
                  onClick={() => setActiveTab('consult')}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === 'consult'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Consulte Aqui</span>
                </button>
                <button
                  onClick={() => {
                    if (authRole === 'none') {
                      onOpenLogin('vendor');
                    } else {
                      setActiveTab('user');
                    }
                  }}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === 'user'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Fazer Pedido</span>
                </button>
              </div>
            )}

            {/* Quick Refresh Button */}
            <button
              onClick={onManualRefresh}
              disabled={isRefreshing}
              title="Recarregar dados do servidor"
              className="p-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            {/* Como Usar / Ajuda */}
            {onOpenHelp && (
              <button
                onClick={onOpenHelp}
                title="Como Usar / Guia de Operação e Dicas"
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-900/60 transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="hidden sm:inline">Como Usar</span>
              </button>
            )}

            {/* Botão de Alternar Modo Celular / Desktop (Exibido apenas em telas maiores) */}
            {onTogglePhoneEmulating && (
              <button
                onClick={onTogglePhoneEmulating}
                title={isPhoneEmulating ? "Alternar para Modo Tela Cheia (Desktop)" : "Alternar para Modo Celular (Simulador PWA)"}
                className="hidden md:flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors"
              >
                {isPhoneEmulating ? (
                  <>
                    <Monitor className="w-3.5 h-3.5 text-blue-500" />
                    <span>Expandir</span>
                  </>
                ) : (
                  <>
                    <Smartphone className="w-3.5 h-3.5 text-blue-500" />
                    <span>Modo Celular</span>
                  </>
                )}
              </button>
            )}

            {/* Theme Toggle */}
            <button
              onClick={() => setIsDarkMode(prev => !prev)}
              title="Alternar tema"
              className="p-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Role Indicator & Logout */}
            {authRole === 'admin' && (
              <div className="flex items-center space-x-1.5">
                <span className="hidden md:inline-flex items-center space-x-1 px-2 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </span>
                <button
                  onClick={onLogout}
                  title="Sair do modo Admin"
                  className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sair Admin</span>
                </button>
              </div>
            )}

            {authRole === 'vendor' && (
              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => onOpenLogin('admin')}
                  title="Acesso Administrativo (Senha Admin)"
                  className="flex items-center space-x-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Admin</span>
                </button>
                <span className="hidden md:inline-flex items-center space-x-1 px-2 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  <User className="w-3.5 h-3.5" />
                  <span>Usuário</span>
                </span>
                <button
                  onClick={onLogout}
                  title="Sair da conta"
                  className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            )}

            {authRole === 'none' && (
              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => onOpenLogin('vendor')}
                  title="Entrar para fazer pedidos"
                  className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors cursor-pointer"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Entrar</span>
                </button>
                <button
                  onClick={() => onOpenLogin('admin')}
                  title="Acesso Administrativo"
                  className="hidden sm:flex items-center space-x-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </button>
              </div>
            )}

          </div>

        </div>
      </div>
    </header>
  );
};
