import React, { useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { 
  Upload, 
  FileSpreadsheet, 
  RefreshCw, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Users, 
  Settings, 
  Download, 
  Database, 
  Trash2, 
  Clock, 
  Check, 
  MessageSquare, 
  Loader2, 
  Link as LinkIcon, 
  FileText, 
  ClipboardCheck, 
  Plus, 
  Phone, 
  Layers,
  ChevronDown,
  ChevronUp,
  List,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  Copy,
  Smartphone,
  Bell,
  SendHorizontal,
  Building2,
  CreditCard
} from 'lucide-react';
import { StockRequest, WhatsAppConfig, SecurityConfig, CatalogMeta } from '../types';
import { api } from '../api';
import { fcmService } from '../fcmService';

interface AdminPortalProps {
  requests: StockRequest[];
  vendedores: string[];
  whatsappConfig: WhatsAppConfig;
  catalogMeta: CatalogMeta;
  securityConfig: SecurityConfig;
  onUpdateRequestStatus: (id: string, status: 'Pendente' | 'Aprovado' | 'Recusado', resposta?: string) => Promise<void>;
  onUpdateOrderGroupStatus?: (pedidoId: string, status: 'Aprovado' | 'Recusado' | 'Pendente', respostaAdmin?: string) => Promise<any>;
  onDeleteRequest: (id: string) => Promise<void>;
  onDeleteOrderGroup?: (pedidoId: string) => Promise<any>;
  onClearAllRequests: () => Promise<void>;
  onAddVendedor: (name: string) => Promise<void>;
  onRemoveVendedor: (name: string) => Promise<void>;
  onUpdateWhatsApp: (config: Partial<WhatsAppConfig>) => Promise<void>;
  onUpdateSecurityConfig: (config: Partial<SecurityConfig>) => Promise<void>;
  onBatchUploaded: (count: number, meta: CatalogMeta) => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  requests,
  vendedores,
  whatsappConfig,
  catalogMeta,
  securityConfig,
  onUpdateRequestStatus,
  onUpdateOrderGroupStatus,
  onDeleteRequest,
  onDeleteOrderGroup,
  onClearAllRequests,
  onAddVendedor,
  onRemoveVendedor,
  onUpdateWhatsApp,
  onUpdateSecurityConfig,
  onBatchUploaded
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'upload' | 'requests' | 'vendedores' | 'config'>('upload');

  // Upload States
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ type: 'success' | 'error' | 'idle'; message: string }>({ type: 'idle', message: '' });
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Paste Text from Excel
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);

  // Sync URL State
  const [sheetUrl, setSheetUrl] = useState(catalogMeta.syncUrl || '');
  const [isSyncingUrl, setIsSyncingUrl] = useState(false);

  // Requests Tab Filter
  const [requestFilter, setRequestFilter] = useState<'Todos' | 'Pendente' | 'Aprovado' | 'Recusado'>('Pendente');
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [respostaTexto, setRespostaTexto] = useState('');

  // Vendedores Tab
  const [newVendorName, setNewVendorName] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');
  const [copiedAdminId, setCopiedAdminId] = useState<string | null>(null);

  // WhatsApp Config
  const [waNumber, setWaNumber] = useState(whatsappConfig.phoneNumber);
  const [isSavingWa, setIsSavingWa] = useState(false);
  const [waSavedSuccess, setWaSavedSuccess] = useState(false);

  // Senhas de Acesso e Aprovação 2FA (Segurança)
  const [adminPass, setAdminPass] = useState(securityConfig.adminPassword || '@adminmarsil2026');
  const [userPass, setUserPass] = useState(securityConfig.userPassword || '@marsil2026');
  const [adminWaPhone, setAdminWaPhone] = useState(securityConfig.adminWhatsAppPhone || whatsappConfig.phoneNumber || '5511986946245');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [showUserPass, setShowUserPass] = useState(false);
  const [isSavingSecurity, setIsSavingSecurity] = useState(false);
  const [securitySavedSuccess, setSecuritySavedSuccess] = useState(false);

  // Sync state if securityConfig updates from Firebase
  React.useEffect(() => {
    if (securityConfig.adminPassword) setAdminPass(securityConfig.adminPassword);
    if (securityConfig.userPassword) setUserPass(securityConfig.userPassword);
    if (securityConfig.adminWhatsAppPhone) setAdminWaPhone(securityConfig.adminWhatsAppPhone);
  }, [securityConfig.adminPassword, securityConfig.userPassword, securityConfig.adminWhatsAppPhone]);

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPass.trim()) {
      alert("A senha de administrador não pode ser vazia.");
      return;
    }
    if (!userPass.trim()) {
      alert("A senha de usuário não pode ser vazia.");
      return;
    }

    setIsSavingSecurity(true);
    try {
      await onUpdateSecurityConfig({
        adminPassword: adminPass.trim(),
        userPassword: userPass.trim(),
        adminWhatsAppPhone: adminWaPhone.trim(),
        requireWhatsAppOtpForAdmin: true
      });
      setSecuritySavedSuccess(true);
      setTimeout(() => setSecuritySavedSuccess(false), 4000);
    } catch (err) {
      console.error("Erro ao salvar senhas de acesso:", err);
      alert("Erro ao salvar novas senhas no Firebase.");
    } finally {
      setIsSavingSecurity(false);
    }
  };

  // Firebase Cloud Messaging (FCM) & Notificações Push
  const [fcmDevicesCount, setFcmDevicesCount] = useState<number>(0);
  const [isSendingTestPush, setIsSendingTestPush] = useState(false);
  const [pushSentSuccess, setPushSentSuccess] = useState(false);

  React.useEffect(() => {
    fcmService.getRegisteredDevicesCount().then(setFcmDevicesCount).catch(() => {});
  }, [activeSubTab]);

  const handleSendTestPush = async () => {
    setIsSendingTestPush(true);
    try {
      await fcmService.sendCatalogNotification(
        catalogMeta,
        catalogMeta.totalProducts,
        `🔔 Notificação aos Vendedores: Estoque atualizado com ${catalogMeta.totalProducts.toLocaleString('pt-BR')} itens disponíveis para consulta!`
      );
      setPushSentSuccess(true);
      setTimeout(() => setPushSentSuccess(false), 4000);
    } catch (e: any) {
      alert("Erro ao enviar notificação de teste: " + (e.message || "Falha"));
    } finally {
      setIsSendingTestPush(false);
    }
  };

  // View Mode for Requests tab
  const [adminViewMode, setAdminViewMode] = useState<'grouped' | 'individual'>('grouped');
  const [expandedAdminOrders, setExpandedAdminOrders] = useState<Record<string, boolean>>({});

  // ==========================================
  // CARGA EM LOTE VIA ARQUIVO (EXCEL / CSV / TSV / TXT)
  // ==========================================
  const handleFileProcess = async (file: File) => {
    if (!file) return;
    setIsProcessingBatch(true);
    setUploadStatus({ type: 'idle', message: '' });

    try {
      let csvContent = '';
      const isExcelFile = file.name.match(/\.(xlsx|xls)$/i) || 
                          file.type.includes('spreadsheet') || 
                          file.type.includes('excel');

      const arrayBuffer = await file.arrayBuffer();
      if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        throw new Error("O arquivo selecionado está vazio (0 bytes).");
      }

      // Checa assinatura ZIP (arquivos .xlsx modernos)
      const bytes = new Uint8Array(arrayBuffer.slice(0, 4));
      const hasZipSignature = bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04;

      if (isExcelFile || hasZipSignature) {
        // Leitura nativa de arquivo Excel (.xlsx ou .xls)
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          throw new Error("Nenhuma aba/planilha encontrada no arquivo Excel.");
        }
        // Usar a primeira aba da planilha
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        csvContent = XLSX.utils.sheet_to_csv(worksheet, { FS: ';' });
      } else {
        // Tenta decodificar como UTF-8
        let text = new TextDecoder('utf-8').decode(arrayBuffer);
        // Se houver caractere de substituição (indicando codificação ANSI / Windows-1252 / ISO-8859-1 típica de ERPs brasileiros)
        if (text.includes('\uFFFD')) {
          try {
            text = new TextDecoder('windows-1252').decode(arrayBuffer);
          } catch (e) {
            // Mantém decodificação original
          }
        }
        csvContent = text;
      }

      let res;
      if (isExcelFile || hasZipSignature) {
        res = await api.uploadBatch(arrayBuffer, file.name);
      } else {
        if (!csvContent || csvContent.trim().length === 0) {
          throw new Error("Nenhum dado legível foi extraído do arquivo selecionado.");
        }
        res = await api.uploadBatch(csvContent, file.name);
      }
      setUploadStatus({
        type: 'success',
        message: `Sucesso: ${res.count.toLocaleString('pt-BR')} produtos importados e sincronizados com sucesso!`
      });
      onBatchUploaded(res.count, res.meta);
      // Disparo automático de notificação push FCM aos vendedores
      fcmService.sendCatalogNotification(res.meta, res.count).catch((e) => {
        console.warn("[AdminPortal] Aviso ao enviar notificação FCM:", e);
      });
    } catch (err: any) {
      console.error("Erro na carga em lote:", err);
      setUploadStatus({
        type: 'error',
        message: err.message || "Erro ao processar o arquivo. Verifique se o formato é Excel (.xlsx/.xls) ou CSV válido."
      });
    } finally {
      setIsProcessingBatch(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Gerar e baixar modelo de exemplo Excel para o usuário com os cabeçalhos exatos da base
  const handleDownloadSampleSpreadsheet = () => {
    const sampleData = [
      {
        "FORNECEDOR": "NESTLE",
        "NOVO CODIGO": "1001",
        "CODIGO": "1001",
        "SITUACAO": "NO",
        "COMPRADOR": "MARCELO",
        "PRODUTO": "CHOCOLATE NESTLE CLASSIC AO LEITE 80G",
        "SABOR": "AO LEITE",
        "EMBALAGEM": "FD C/ 18",
        "ESTOQUE_MARSIL": 450,
        "ESTOQUE_BORACEIA": 60
      },
      {
        "FORNECEDOR": "MONDELEZ",
        "NOVO CODIGO": "1002",
        "CODIGO": "1002",
        "SITUACAO": "NO",
        "COMPRADOR": "CARLOS",
        "PRODUTO": "BISCOITO OREO ORIGINAL RECHEADO 90G",
        "SABOR": "BAUNILHA",
        "EMBALAGEM": "CX C/ 36",
        "ESTOQUE_MARSIL": 1200,
        "ESTOQUE_BORACEIA": 180
      },
      {
        "FORNECEDOR": "PEPSICO",
        "NOVO CODIGO": "1003",
        "CODIGO": "1003",
        "SITUACAO": "NO",
        "COMPRADOR": "MARCELO",
        "PRODUTO": "SALGADINHO DORITOS QUEIJO NACHO 140G",
        "SABOR": "QUEIJO NACHO",
        "EMBALAGEM": "CX C/ 20",
        "ESTOQUE_MARSIL": 800,
        "ESTOQUE_BORACEIA": 95
      },
      {
        "FORNECEDOR": "COCA-COLA FEMSA",
        "NOVO CODIGO": "1004",
        "CODIGO": "1004",
        "SITUACAO": "NO",
        "COMPRADOR": "ANA PAULA",
        "PRODUTO": "REFRIGERANTE COCA COLA LATA 350ML",
        "SABOR": "ORIGINAL",
        "EMBALAGEM": "FD C/ 12",
        "ESTOQUE_MARSIL": 2400,
        "ESTOQUE_BORACEIA": 350
      },
      {
        "FORNECEDOR": "JDE PEETS",
        "NOVO CODIGO": "1005",
        "CODIGO": "1005",
        "SITUACAO": "NO",
        "COMPRADOR": "CARLOS",
        "PRODUTO": "CAFE PILAO TRADICIONAL VACUO 500G",
        "SABOR": "TRADICIONAL",
        "EMBALAGEM": "FD C/ 20",
        "ESTOQUE_MARSIL": 620,
        "ESTOQUE_BORACEIA": 80
      }
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Estoque");
    XLSX.writeFile(wb, "modelo_estoque_marsil.xlsx");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  // Carga colada diretamente do Excel
  const handleProcessPastedText = async () => {
    if (!pasteText.trim()) return;
    setIsProcessingBatch(true);
    setUploadStatus({ type: 'idle', message: '' });

    try {
      const res = await api.uploadBatch(pasteText, "Colado do Excel");
      setUploadStatus({
        type: 'success',
        message: `Sucesso: ${res.count.toLocaleString('pt-BR')} produtos colados e importados com sucesso!`
      });
      setPasteText('');
      setShowPasteBox(false);
      onBatchUploaded(res.count, res.meta);
      fcmService.sendCatalogNotification(res.meta, res.count).catch(() => {});
    } catch (err: any) {
      setUploadStatus({
        type: 'error',
        message: err.message || "Erro ao processar os dados colados."
      });
    } finally {
      setIsProcessingBatch(false);
    }
  };

  // Sincronização via link pelo servidor
  const handleSyncUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetUrl.trim()) return;

    setIsSyncingUrl(true);
    setUploadStatus({ type: 'idle', message: '' });

    try {
      const res = await api.syncFromUrl(sheetUrl.trim());
      setUploadStatus({
        type: 'success',
        message: `Sucesso: ${res.count.toLocaleString('pt-BR')} produtos sincronizados pelo link!`
      });
      onBatchUploaded(res.count, res.meta);
      fcmService.sendCatalogNotification(res.meta, res.count).catch(() => {});
    } catch (err: any) {
      setUploadStatus({
        type: 'error',
        message: err.message || "Falha ao sincronizar link. Verifique se a planilha está pública."
      });
    } finally {
      setIsSyncingUrl(false);
    }
  };

  // Salvar WhatsApp
  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingWa(true);
    try {
      await onUpdateWhatsApp({ phoneNumber: waNumber });
      setWaSavedSuccess(true);
      setTimeout(() => setWaSavedSuccess(false), 2500);
    } catch (err) {
      alert("Erro ao salvar número");
    } finally {
      setIsSavingWa(false);
    }
  };

  // Adicionar Vendedor
  const handleAddVendedorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVendorName.trim()) return;
    try {
      await onAddVendedor(newVendorName);
      setNewVendorName('');
    } catch (err: any) {
      alert(err.message || "Erro ao adicionar vendedor");
    }
  };

  // Copiar feedback ao vendedor para WhatsApp
  const handleCopyVendorReturn = (req: StockRequest) => {
    const statusText = req.status === 'Aprovado' ? '✅ APROVADA' : '❌ NÃO APROVADA';
    const clientLine = (req.codigoCliente || req.nomeCliente)
      ? `🏢 *Cliente:* ${req.codigoCliente || ''}${req.codigoCliente && req.nomeCliente ? ' - ' : ''}${req.nomeCliente || ''}\n`
      : '';
    const paymentLine = req.condicoesPagamento ? `💳 *Cond. Pagamento:* ${req.condicoesPagamento}\n` : '';
    const msg = `*RETORNO DE SOLICITAÇÃO - BORACÉIA*\n` +
      `Olá *${req.solicitante}*, sua solicitação para o item:\n` +
      clientLine +
      paymentLine +
      `📦 *${req.productName}* (Cód: ${req.productCode})\n` +
      `📊 *Quantidade:* ${req.quantidade} ${req.unidade}\n\n` +
      `📌 *Status:* ${statusText}\n` +
      `${req.respostaAdmin ? `📝 *Observação da Expedição:* ${req.respostaAdmin}\n` : ''}`;

    navigator.clipboard.writeText(msg);
    setCopiedAdminId(req.id);
    setTimeout(() => setCopiedAdminId(null), 2500);
  };

  const filteredRequests = requests.filter(r => {
    if (requestFilter === 'Todos') return true;
    return r.status === requestFilter;
  });

  const adminOrderGroups = useMemo(() => {
    const map = new Map<string, StockRequest[]>();
    filteredRequests.forEach(req => {
      const key = req.pedidoId || `single_${req.id}`;
      const list = map.get(key) || [];
      list.push(req);
      map.set(key, list);
    });

    const groups: Array<{
      pedidoId: string;
      pedidoNumero: string;
      solicitante: string;
      codigoCliente?: string;
      nomeCliente?: string;
      condicoesPagamento?: string;
      dataSolicitacao: string;
      tipoGeral?: string;
      observacoesGerais?: string;
      items: StockRequest[];
      totalVolumes: number;
      status: 'Pendente' | 'Aprovado' | 'Recusado' | 'Parcial';
    }> = [];

    map.forEach(items => {
      const first = items[0];
      const pedidoNumero = first.pedidoNumero || (first.pedidoId ? `PED-${first.pedidoId.slice(-6)}` : `SOL-${first.id.slice(-6)}`);
      const totalVolumes = items.reduce((acc, it) => acc + (Number(it.quantidade) || 0), 0);

      const allApproved = items.every(it => it.status === 'Aprovado');
      const allRefused = items.every(it => it.status === 'Recusado');
      const allPending = items.every(it => it.status === 'Pendente');

      let status: 'Pendente' | 'Aprovado' | 'Recusado' | 'Parcial' = 'Pendente';
      if (allApproved) status = 'Aprovado';
      else if (allRefused) status = 'Recusado';
      else if (allPending) status = 'Pendente';
      else status = 'Parcial';

      groups.push({
        pedidoId: first.pedidoId || first.id,
        pedidoNumero,
        solicitante: first.solicitante,
        codigoCliente: first.codigoCliente,
        nomeCliente: first.nomeCliente,
        condicoesPagamento: first.condicoesPagamento,
        dataSolicitacao: first.dataSolicitacao,
        tipoGeral: first.tipo,
        observacoesGerais: first.observacoes,
        items,
        totalVolumes,
        status
      });
    });

    return groups.sort((a, b) => new Date(b.dataSolicitacao).getTime() - new Date(a.dataSolicitacao).getTime());
  }, [filteredRequests]);

  const toggleAdminOrderExpand = (pedidoId: string) => {
    setExpandedAdminOrders(prev => ({
      ...prev,
      [pedidoId]: !prev[pedidoId]
    }));
  };

  const handleApproveWholeOrder = async (pedidoId: string) => {
    if (onUpdateOrderGroupStatus) {
      await onUpdateOrderGroupStatus(pedidoId, 'Aprovado');
    } else {
      const group = adminOrderGroups.find(g => g.pedidoId === pedidoId);
      if (group) {
        for (const it of group.items) {
          await onUpdateRequestStatus(it.id, 'Aprovado');
        }
      }
    }
  };

  const handleRefuseWholeOrder = async (pedidoId: string) => {
    const motivo = prompt("Motivo da recusa do pedido (opcional):", "Sem saldo disponível no momento");
    if (onUpdateOrderGroupStatus) {
      await onUpdateOrderGroupStatus(pedidoId, 'Recusado', motivo || undefined);
    } else {
      const group = adminOrderGroups.find(g => g.pedidoId === pedidoId);
      if (group) {
        for (const it of group.items) {
          await onUpdateRequestStatus(it.id, 'Recusado', motivo || undefined);
        }
      }
    }
  };

  const handleCopyOrderReturn = (group: typeof adminOrderGroups[0]) => {
    const statusText = group.status === 'Aprovado' ? '✅ APROVADO' : group.status === 'Recusado' ? '❌ NÃO APROVADO' : '📋 ' + group.status.toUpperCase();
    let msg = `*RETORNO DE PEDIDO DE ESTOQUE - BORACÉIA*\n`;
    msg += `Olá *${group.solicitante}*,\n`;
    if (group.codigoCliente || group.nomeCliente) {
      msg += `🏢 *Cliente:* ${group.codigoCliente || ''}${group.codigoCliente && group.nomeCliente ? ' - ' : ''}${group.nomeCliente || ''}\n`;
    }
    if (group.condicoesPagamento) {
      msg += `💳 *Cond. Pagamento:* ${group.condicoesPagamento}\n`;
    }
    msg += `Seu pedido está: *${statusText}*\n\n`;
    msg += `*Itens (${group.items.length} produtos / ${group.totalVolumes} volumes):*\n`;
    group.items.forEach((it, idx) => {
      msg += `${idx + 1}) [${it.productCode}] ${it.productName} (${it.quantidade} ${it.unidade}) - Status: ${it.status}\n`;
      if (it.respostaAdmin) msg += `   Obs: ${it.respostaAdmin}\n`;
    });
    navigator.clipboard.writeText(msg);
    setCopiedAdminId(group.pedidoId);
    setTimeout(() => setCopiedAdminId(null), 2500);
  };

  const filteredVendors = vendedores.filter(v => 
    v.toLowerCase().includes(vendorSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      
      {/* Sub-Navigation Tabs */}
      <div className="flex items-center space-x-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto custom-scrollbar">
        <button
          onClick={() => setActiveSubTab('upload')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap ${
            activeSubTab === 'upload'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <Upload className="w-4 h-4" />
          <span>Carga em Lote (8.000+ Linhas)</span>
        </button>

        <button
          onClick={() => setActiveSubTab('requests')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap ${
            activeSubTab === 'requests'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Mural de Solicitações</span>
          {requests.filter(r => r.status === 'Pendente').length > 0 && (
            <span className="ml-1.5 px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-500 text-white">
              {requests.filter(r => r.status === 'Pendente').length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveSubTab('vendedores')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap ${
            activeSubTab === 'vendedores'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Equipe de Vendedores ({vendedores.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('config')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap ${
            activeSubTab === 'config'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Configurações</span>
        </button>
      </div>

      {/* ==========================================
          TAB 1: CARGA EM LOTE (A SOLUÇÃO DEFINITIVA)
          ========================================== */}
      {activeSubTab === 'upload' && (
        <div className="space-y-6">
          
          {/* Status Alert Banner */}
          {uploadStatus.message && (
            <div className={`p-4 rounded-xl border flex items-start space-x-3 ${
              uploadStatus.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
            }`}>
              {uploadStatus.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="text-sm font-semibold leading-relaxed flex-1">
                <p>{uploadStatus.message}</p>
                {uploadStatus.type === 'error' && (
                  <p className="text-xs font-normal mt-1 opacity-90">
                    Dica: Você pode baixar o <strong>Modelo Excel</strong> acima para conferir os nomes das colunas ou abrir sua planilha, selecionar as linhas, copiar (Ctrl+C) e usar a opção <strong>"Colar Diretamente do Excel"</strong> logo abaixo.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Current Catalog KPI Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-bold text-slate-400 uppercase">Produtos Ativos</span>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {catalogMeta.totalProducts.toLocaleString('pt-BR')}
              </p>
              <span className="text-[10px] text-slate-500">Origem: {catalogMeta.sourceName || 'Arquivo'}</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-blue-100 dark:border-blue-900/40">
              <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase">Com Estoque Marsil</span>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
                {catalogMeta.itensComEstoqueMarsil.toLocaleString('pt-BR')}
              </p>
              <span className="text-[10px] text-slate-500">Itens com saldo &gt; 0</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Com Estoque Boracéia</span>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {catalogMeta.itensComEstoqueBoraceia.toLocaleString('pt-BR')}
              </p>
              <span className="text-[10px] text-slate-500">Prontos p/ venda</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-rose-100 dark:border-rose-900/40">
              <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase">Itens Zerados</span>
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                {catalogMeta.itensZerados.toLocaleString('pt-BR')}
              </p>
              <span className="text-[10px] text-slate-500">Sem saldo em ambas</span>
            </div>
          </div>

          {/* FCM Push Notification Management Card */}
          <div className="bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 dark:from-blue-950/40 dark:via-indigo-950/40 dark:to-purple-950/40 p-4 sm:p-5 rounded-2xl border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start space-x-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
                <Bell className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Firebase Cloud Messaging (FCM) Ativo
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    Notificações Push
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-xl">
                  Ao atualizar a planilha, os vendedores recebem uma notificação push imediata na tela do celular e do computador, sincronizando o catálogo no mesmo instante.
                  {fcmDevicesCount > 0 && (
                    <span className="font-semibold text-blue-600 dark:text-blue-400 ml-1">
                      ({fcmDevicesCount} {fcmDevicesCount === 1 ? 'dispositivo conectado' : 'dispositivos conectados'})
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              <button
                type="button"
                onClick={handleSendTestPush}
                disabled={isSendingTestPush}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-slate-800 border border-blue-300 dark:border-blue-700 rounded-xl shadow-sm transition-all disabled:opacity-50"
              >
                {isSendingTestPush ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Enviando...</span>
                  </>
                ) : pushSentSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-600">Disparado!</span>
                  </>
                ) : (
                  <>
                    <SendHorizontal className="w-4 h-4 text-blue-600" />
                    <span>Enviar Notificação de Teste</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Direct File Drag & Drop Zone */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                  <span>1. Upload do Arquivo (Excel ou CSV)</span>
                  <span className="px-2 py-0.5 text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full">
                    Excel + CSV
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Arraste sua planilha Excel (.xlsx / .xls) ou arquivo CSV/TSV. O sistema lê as colunas automaticamente e sincroniza em tempo real.
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleDownloadSampleSpreadsheet}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg transition-colors border border-blue-200 dark:border-blue-900"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar Modelo Excel (.xlsx)</span>
                </button>

                <a
                  href="/api/products/export"
                  download
                  className="hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar Catálogo Atual</span>
                </a>
              </div>
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all ${
                dragOver 
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30' 
                  : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileProcess(e.target.files[0]);
                  }
                }}
              />

              {isProcessingBatch ? (
                <div className="space-y-3">
                  <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto" />
                  <p className="font-bold text-base text-slate-900 dark:text-white">Processando produtos e sincronizando...</p>
                  <p className="text-xs text-slate-500">Lendo planilhas, calculando diferenças e atualizando estoques em tempo real.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-14 h-14 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="font-bold text-base text-slate-900 dark:text-white">
                      Arraste seu arquivo Excel (.xlsx / .xls) ou CSV aqui
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Suporta <strong>Excel (.xlsx, .xls)</strong> nativo, <strong>.csv</strong>, <strong>.tsv</strong> ou <strong>.txt</strong> delimitado por ponto-e-vírgula, vírgula ou tabulação.
                    </p>
                  </div>
                  <span className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors">
                    Escolher Arquivo do Computador
                  </span>
                </div>
              )}
            </div>

            {/* Quick Helper on Columns */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Cabeçalhos padrão 100% integrados:
                </span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  ✓ Reconhecimento exato das 10 colunas da sua base
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  'FORNECEDOR',
                  'NOVO CODIGO',
                  'CODIGO',
                  'SITUACAO',
                  'COMPRADOR',
                  'PRODUTO',
                  'SABOR',
                  'EMBALAGEM',
                  'ESTOQUE_MARSIL',
                  'ESTOQUE_BORACEIA'
                ].map(col => (
                  <span key={col} className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-300">
                    {col}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Alternative 2: Paste from Excel */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Colar Diretamente do Excel (Ctrl+C e Ctrl+V)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Copie as linhas diretamente da sua planilha aberta no Excel e cole aqui.
                </p>
              </div>

              <button
                onClick={() => setShowPasteBox(!showPasteBox)}
                className="px-3 py-1.5 text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg transition-colors"
              >
                {showPasteBox ? 'Recolher' : 'Abrir Caixa de Texto'}
              </button>
            </div>

            {showPasteBox && (
              <div className="space-y-3 pt-2">
                <textarea
                  rows={6}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Selecione tudo no Excel (Ctrl+A), copie (Ctrl+C) e cole aqui com o cabeçalho..."
                  className="w-full p-3 font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                />

                <div className="flex justify-end">
                  <button
                    onClick={handleProcessPastedText}
                    disabled={isProcessingBatch || !pasteText.trim()}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm flex items-center space-x-2 transition-colors"
                  >
                    {isProcessingBatch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>Processar Dados Colados</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Alternative 3: Server-Side Sync URL */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                3. Sincronização por Link (Executada pelo Servidor)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                O backend baixa a planilha sem restrições de CORS do navegador.
              </p>
            </div>

            <form onSubmit={handleSyncUrl} className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
                className="flex-1 px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={isSyncingUrl || !sheetUrl.trim()}
                className="px-5 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-blue-600 dark:hover:bg-blue-500 dark:hover:text-white disabled:opacity-50 font-bold text-xs rounded-xl flex items-center justify-center space-x-2 transition-colors shadow-sm"
              >
                {isSyncingUrl ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>Sincronizar Link</span>
              </button>
            </form>
          </div>

        </div>
      )}

      {/* ==========================================
          TAB 2: MURAL DE SOLICITAÇÕES
          ========================================== */}
      {activeSubTab === 'requests' && (
        <div className="space-y-4">
          
          {/* Request Status Filter Bar */}
          <div className="flex items-center justify-between flex-wrap gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center space-x-2">
              {(['Pendente', 'Aprovado', 'Recusado', 'Todos'] as const).map(st => (
                <button
                  key={st}
                  onClick={() => setRequestFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    requestFilter === st
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {st === 'Todos' ? 'Todas' : `${st}s`} ({
                    st === 'Todos' ? requests.length : requests.filter(r => r.status === st).length
                  })
                </button>
              ))}
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                onClick={() => setAdminViewMode('grouped')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                  adminViewMode === 'grouped'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Por Pedido ({adminOrderGroups.length})</span>
              </button>
              <button
                onClick={() => setAdminViewMode('individual')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                  adminViewMode === 'individual'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Itens Individuais ({filteredRequests.length})</span>
              </button>
            </div>

            {requests.length > 0 && (
              <button
                onClick={() => {
                  if (confirm("Tem certeza de que deseja limpar todo o histórico de solicitações?")) {
                    onClearAllRequests();
                  }
                }}
                className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline"
              >
                Limpar Histórico
              </button>
            )}
          </div>

          {/* RENDER: GROUPED BY ORDER */}
          {adminViewMode === 'grouped' ? (
            <div className="space-y-4">
              {adminOrderGroups.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 p-12 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
                  <ClipboardCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-base font-bold text-slate-700 dark:text-slate-300">
                    Nenhum pedido {requestFilter !== 'Todos' ? `com status ${requestFilter}` : ''}
                  </p>
                </div>
              ) : (
                adminOrderGroups.map(group => {
                  const isExpanded = expandedAdminOrders[group.pedidoId] ?? true;

                  return (
                    <div
                      key={group.pedidoId}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden space-y-0 transition-all"
                    >
                      {/* Order Header */}
                      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/30">
                        <div className="space-y-1">
                          <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
                            <span className="font-mono text-xs font-black px-2.5 py-1 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded-lg">
                              #{group.pedidoNumero}
                            </span>
                            <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                              Pedido com {group.items.length} {group.items.length === 1 ? 'item' : 'itens'}
                            </span>
                            <span className="text-xs text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full font-bold">
                              {group.totalVolumes} volumes
                            </span>
                          </div>
                          <div className="flex items-center space-x-3 text-xs text-slate-500">
                            <span>Vendedor: <strong className="text-slate-700 dark:text-slate-300">{group.solicitante}</strong></span>
                            <span>•</span>
                            <span>{new Date(group.dataSolicitacao).toLocaleString('pt-BR')}</span>
                            {group.tipoGeral && (
                              <>
                                <span>•</span>
                                <span className="font-semibold text-blue-600 dark:text-blue-400">{group.tipoGeral}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center space-x-2 self-start sm:self-center">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            group.status === 'Aprovado'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : group.status === 'Recusado'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              : group.status === 'Parcial'
                              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}>
                            {group.status}
                          </span>

                          <button
                            type="button"
                            onClick={() => toggleAdminOrderExpand(group.pedidoId)}
                            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title={isExpanded ? 'Recolher itens' : 'Expandir itens'}
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Client & Payment Details Strip */}
                      {(group.codigoCliente || group.nomeCliente || group.condicoesPagamento) && (
                        <div className="px-4 py-2.5 bg-blue-50/50 dark:bg-blue-950/20 border-b border-blue-100 dark:border-blue-900/30 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                          {(group.codigoCliente || group.nomeCliente) && (
                            <div className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-200">
                              <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span className="text-slate-500 dark:text-slate-400">Cliente:</span>
                              {group.codigoCliente && (
                                <span className="font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-100/70 dark:bg-blue-900/50 px-1.5 py-0.5 rounded">
                                  {group.codigoCliente}
                                </span>
                              )}
                              {group.nomeCliente && <span className="font-bold">{group.nomeCliente}</span>}
                            </div>
                          )}
                          {group.condicoesPagamento && (
                            <div className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-200">
                              <CreditCard className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="text-slate-500 dark:text-slate-400">Condição de Pagamento:</span>
                              <span className="font-bold text-emerald-700 dark:text-emerald-300">{group.condicoesPagamento}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Optional General Notes */}
                      {group.observacoesGerais && (
                        <div className="px-4 py-2 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-slate-700 dark:text-slate-300 border-b border-amber-100 dark:border-amber-900/30">
                          <strong>Observação Geral do Pedido:</strong> {group.observacoesGerais}
                        </div>
                      )}

                      {/* Items List */}
                      {isExpanded && (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {group.items.map((item, idx) => (
                            <div
                              key={item.id}
                              className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                            >
                              <div className="flex items-start space-x-3">
                                <span className="font-mono text-slate-400 font-bold mt-0.5">
                                  {idx + 1}.
                                </span>
                                <div>
                                  <div className="flex items-center space-x-2 flex-wrap">
                                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                                      #{item.productCode}
                                    </span>
                                    <span className="font-bold text-slate-900 dark:text-white">
                                      {item.productName}
                                    </span>
                                    {item.productSabor && (
                                      <span className="text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded text-[11px]">
                                        {item.productSabor}
                                      </span>
                                    )}
                                    {item.isValidadeCurta && (
                                      <span className="text-[10px] font-bold text-amber-700 bg-amber-100 dark:bg-amber-950 px-1.5 py-0.5 rounded">
                                        Validade Curta
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center space-x-2 text-[11px] text-slate-500 mt-0.5">
                                    <span>Marsil: {item.estoqueMarsilMomento ?? '-'}</span>
                                    <span>•</span>
                                    <span>Boracéia: {item.estoqueBoraceiaMomento ?? '-'}</span>
                                    {item.observacoes && (
                                      <>
                                        <span>•</span>
                                        <span>Obs: {item.observacoes}</span>
                                      </>
                                    )}
                                  </div>

                                  {item.respostaAdmin && (
                                    <div className="mt-1 text-[11px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 p-1.5 rounded">
                                      <strong>Resposta:</strong> {item.respostaAdmin}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between sm:justify-end space-x-3 shrink-0">
                                <div className="text-right">
                                  <span className="font-black text-sm text-slate-900 dark:text-white">
                                    {item.quantidade} {item.unidade}
                                  </span>
                                  <span className="block text-[10px] text-slate-400 font-medium">
                                    {item.tipo}
                                  </span>
                                </div>

                                <div className="flex items-center space-x-1.5">
                                  <button
                                    onClick={() => onUpdateRequestStatus(item.id, 'Aprovado')}
                                    className={`p-1.5 rounded-lg text-xs font-bold transition-colors ${
                                      item.status === 'Aprovado'
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                    title="Aprovar este item"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>

                                  <button
                                    onClick={() => {
                                      const motivo = prompt("Motivo da recusa do item:", "Sem saldo disponível");
                                      onUpdateRequestStatus(item.id, 'Recusado', motivo || undefined);
                                    }}
                                    className={`p-1.5 rounded-lg text-xs font-bold transition-colors ${
                                      item.status === 'Recusado'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                    title="Recusar este item"
                                  >
                                    <XCircle className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Order Batch Actions Footer */}
                      <div className="p-3.5 sm:px-5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <button
                            onClick={() => handleApproveWholeOrder(group.pedidoId)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprovar Pedido Completo ({group.items.length} itens)</span>
                          </button>

                          <button
                            onClick={() => handleRefuseWholeOrder(group.pedidoId)}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-sm"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Recusar Pedido</span>
                          </button>

                          <button
                            onClick={() => handleCopyOrderReturn(group)}
                            className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors"
                          >
                            {copiedAdminId === group.pedidoId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-emerald-600" />}
                            <span>{copiedAdminId === group.pedidoId ? 'Retorno Copiado!' : 'Copiar Retorno p/ WhatsApp'}</span>
                          </button>
                        </div>

                        {onDeleteOrderGroup && (
                          <button
                            onClick={() => {
                              if (confirm(`Excluir o pedido #${group.pedidoNumero} do sistema?`)) {
                                onDeleteOrderGroup(group.pedidoId);
                              }
                            }}
                            title="Excluir pedido completo"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors flex items-center space-x-1 text-xs"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span className="hidden sm:inline">Excluir Pedido</span>
                          </button>
                        )}
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          ) : (

            /* RENDER: INDIVIDUAL ITEMS (FLAT LIST) */
            <div className="space-y-3">
              {filteredRequests.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 p-12 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
                  <ClipboardCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-base font-bold text-slate-700 dark:text-slate-300">
                    Nenhuma solicitação {requestFilter !== 'Todos' ? `com status ${requestFilter}` : ''}
                  </p>
                </div>
              ) : (
                filteredRequests.map(req => (
                  <div
                    key={req.id}
                    className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          {req.pedidoNumero && (
                            <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                              #{req.pedidoNumero}
                            </span>
                          )}
                          <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded">
                            CÓD: {req.productCode}
                          </span>
                          <span className="font-bold text-base text-slate-900 dark:text-white">
                            {req.productName}
                          </span>
                          {req.productSabor && (
                            <span className="text-xs text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                              {req.productSabor}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center space-x-3 text-xs text-slate-500 mt-1">
                          <span>Vendedor: <strong className="text-slate-700 dark:text-slate-300">{req.solicitante}</strong></span>
                          <span>•</span>
                          <span>{new Date(req.dataSolicitacao).toLocaleString('pt-BR')}</span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          req.status === 'Aprovado'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : req.status === 'Recusado'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}>
                          {req.status}
                        </span>
                      </div>
                    </div>

                    {/* Quantity & Type Info */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg text-xs">
                      <div>
                        <span className="text-slate-400 block font-medium">Quantidade</span>
                        <span className="font-black text-sm text-slate-900 dark:text-white">
                          {req.quantidade} {req.unidade}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Tipo</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400 mt-0.5 block">{req.tipo}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Estoque no Momento</span>
                        <span className="text-slate-700 dark:text-slate-300 font-semibold">
                          M: {req.estoqueMarsilMomento ?? '-'} | B: {req.estoqueBoraceiaMomento ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Validade Curta</span>
                        <span className={req.isValidadeCurta ? 'text-amber-600 font-bold' : 'text-slate-500'}>
                          {req.isValidadeCurta ? 'Sim (Atenção)' : 'Não'}
                        </span>
                      </div>
                    </div>

                    {(req.codigoCliente || req.nomeCliente || req.condicoesPagamento) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200/60 dark:border-blue-900/40 p-2.5 rounded-lg">
                        {(req.codigoCliente || req.nomeCliente) && (
                          <div className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-200">
                            <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="text-slate-500 dark:text-slate-400">Cliente:</span>
                            {req.codigoCliente && (
                              <span className="font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-100/70 dark:bg-blue-900/50 px-1.5 py-0.5 rounded">
                                {req.codigoCliente}
                              </span>
                            )}
                            {req.nomeCliente && <span className="font-bold">{req.nomeCliente}</span>}
                          </div>
                        )}
                        {req.condicoesPagamento && (
                          <div className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-200">
                            <CreditCard className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span className="text-slate-500 dark:text-slate-400">Pagamento:</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-300">{req.condicoesPagamento}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {req.observacoes && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 bg-amber-50/70 dark:bg-amber-950/20 p-2.5 rounded-lg border border-amber-200/40">
                        <strong>Obs do Vendedor:</strong> {req.observacoes}
                      </div>
                    )}

                    {req.respostaAdmin && (
                      <div className="text-xs text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 p-2.5 rounded-lg border border-blue-200/50">
                        <strong>Resposta da Expedição:</strong> {req.respostaAdmin}
                      </div>
                    )}

                    {/* Admin Decision Actions */}
                    <div className="flex items-center justify-between pt-2 flex-wrap gap-2">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => onUpdateRequestStatus(req.id, 'Aprovado')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aprovar Solicitação</span>
                        </button>

                        <button
                          onClick={() => {
                            const motivo = prompt("Motivo da recusa (opcional):", "Sem saldo disponível no momento");
                            onUpdateRequestStatus(req.id, 'Recusado', motivo || undefined);
                          }}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-sm"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Recusar</span>
                        </button>

                        <button
                          onClick={() => handleCopyVendorReturn(req)}
                          className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors"
                        >
                          {copiedAdminId === req.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-emerald-600" />}
                          <span>{copiedAdminId === req.id ? 'Retorno Copiado!' : 'Copiar Retorno p/ WhatsApp'}</span>
                        </button>
                      </div>

                      <button
                        onClick={() => onDeleteRequest(req.id)}
                        title="Excluir do sistema"
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

        </div>
      )}

      {/* ==========================================
          TAB 3: EQUIPE DE VENDEDORES
          ========================================== */}
      {activeSubTab === 'vendedores' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Vendedores Cadastrados ({vendedores.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Os nomes aqui configurados aparecem no menu de solicitação dos representantes.
              </p>
            </div>

            {/* Fast filter */}
            <input
              type="text"
              value={vendorSearch}
              onChange={(e) => setVendorSearch(e.target.value)}
              placeholder="Filtrar vendedor..."
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white"
            />
          </div>

          {/* Add Vendor Form */}
          <form onSubmit={handleAddVendedorSubmit} className="flex gap-2">
            <input
              type="text"
              value={newVendorName}
              onChange={(e) => setNewVendorName(e.target.value)}
              placeholder="Nome do novo vendedor (Ex: MARCOS PAULO)..."
              className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white uppercase focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={!newVendorName.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar</span>
            </button>
          </form>

          {/* Vendor Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {filteredVendors.map(v => (
              <div
                key={v}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                <span>{v}</span>
                {v !== 'OUTRO' && (
                  <button
                    onClick={() => {
                      if (confirm(`Remover o vendedor "${v}"?`)) {
                        onRemoveVendedor(v);
                      }
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                    title="Remover"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

        </div>
      )}

      {/* ==========================================
          TAB 4: CONFIGURAÇÕES E SEGURANÇA
          ========================================== */}
      {activeSubTab === 'config' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          
          {/* Informação sobre Envio pelo WhatsApp por Cópia */}
          <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
            <div className="flex items-center space-x-2 text-emerald-800 dark:text-emerald-300">
              <Copy className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold">
                Envio pelo WhatsApp via Cópia de Mensagem
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              O sistema não envia mensagens para um número fixo de WhatsApp. Tanto os vendedores quanto a equipe de expedição copiam as mensagens formatadas de pedidos e retornos com apenas 1 clique através dos botões <strong>"Copiar para WhatsApp"</strong> e colam livremente no WhatsApp no contato, conversa ou grupo desejado.
            </p>
          </div>

          {/* ========================================================
              SENHAS DE ACESSO (USUÁRIO E ADMINISTRADOR)
              ======================================================== */}
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <div className="flex items-center space-x-2">
                <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Senhas de Acesso do Sistema (Segurança)
                </h4>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Configure as senhas necessárias para os usuários (vendedores) e administradores acessarem o aplicativo. As novas senhas entram em vigor imediatamente para todos os dispositivos conectados.
              </p>
            </div>

            <form onSubmit={handleSaveSecurity} className="max-w-md space-y-4">
              {/* Senha de Usuário */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Senha de Usuário / Vendedor
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showUserPass ? 'text' : 'password'}
                    value={userPass}
                    onChange={(e) => setUserPass(e.target.value)}
                    placeholder="Defina a senha de usuário..."
                    required
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUserPass(!showUserPass)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showUserPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Utilizada pelos representantes e equipe para consultar o estoque e enviar pedidos.
                </span>
              </div>

              {/* Senha de Administrador */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Senha de Administrador
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                    placeholder="Defina a senha de admin..."
                    required
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass(!showAdminPass)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Permite o acesso à área de carga em lote de planilhas, aprovação de pedidos e configurações.
                </span>
              </div>

              {/* WhatsApp do Administrador para Aprovação de Acesso em 2 Etapas */}
              <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 space-y-2.5">
                <div className="flex items-center space-x-2 text-amber-900 dark:text-amber-300">
                  <Smartphone className="w-4 h-4 text-amber-600" />
                  <label className="text-xs font-bold">
                    WhatsApp do Administrador (para aprovação com código aleatório)
                  </label>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={adminWaPhone}
                    onChange={(e) => setAdminWaPhone(e.target.value)}
                    placeholder="Ex: 5511986946245"
                    required
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 font-mono"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Para entrar como admin, o sistema exige que uma mensagem seja enviada para este WhatsApp, e você aprova fornecendo o código aleatório de 6 dígitos gerado para aquela sessão. Formato: DDI + DDD + Número (ex: <strong>5511986946245</strong>).
                </p>
              </div>

              {securitySavedSuccess && (
                <div className="text-xs text-emerald-600 font-bold flex items-center space-x-1 animate-fade-in">
                  <Check className="w-4 h-4" />
                  <span>Configurações de segurança e senhas atualizadas com sucesso no Firebase!</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSavingSecurity}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                {isSavingSecurity ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>Salvar Configurações de Segurança no Firebase</span>
              </button>
            </form>
          </div>

          {/* Status do Banco de Dados Firebase */}
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Armazenamento em Nuvem (Firebase Cloud Firestore)
            </h4>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Banco de Dados Firestore Conectado e Ativo
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Todas as solicitações de transferência, pedidos agrupados, lista de vendedores e configurações ficam gravadas permanentemente na nuvem Google Firebase Firestore. Os pedidos atualizam instantaneamente em tempo real entre todos os celulares dos vendedores e computadores da expedição.
              </p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
