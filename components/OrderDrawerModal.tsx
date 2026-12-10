import React, { useState, useMemo } from 'react';
import { 
  ShoppingBag, 
  X, 
  Trash2, 
  Plus, 
  Minus, 
  Send, 
  Copy, 
  Check, 
  AlertTriangle, 
  MessageSquare, 
  User, 
  FileText, 
  Layers, 
  CheckCircle2, 
  Clock, 
  ArrowRight,
  Package,
  Loader2,
  Building2,
  CreditCard,
  Hash
} from 'lucide-react';
import { OrderItem, UnitType, RequestType, WhatsAppConfig, CreateOrderPayload, StockRequest } from '../types';
import { Tooltip } from './Tooltip';

interface OrderDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderItems: OrderItem[];
  onUpdateItemQty: (productId: string, delta: number) => void;
  onSetItemQty: (productId: string, qty: number) => void;
  onSetItemUnit: (productId: string, unit: UnitType) => void;
  onSetItemTipo: (productId: string, tipo: RequestType) => void;
  onToggleItemValidade: (productId: string) => void;
  onSetItemNotes: (productId: string, notes: string) => void;
  onRemoveItem: (productId: string) => void;
  onClearOrder: () => void;
  vendedores: string[];
  activeVendor: string;
  onSelectVendor: (vendor: string) => void;
  whatsappConfig: WhatsAppConfig;
  onSubmitOrder: (payload: CreateOrderPayload, sendWhatsApp: boolean) => Promise<StockRequest[]>;
  onViewRequests?: () => void;
}

const UNIT_OPTIONS: UnitType[] = ['CX', 'UN', 'DP', 'PCT', 'PT', 'SC', 'FD'];

const PAYMENT_PRESETS = ['À Vista', 'PIX', '7 DDL', '14 DDL', '21 DDL', '28 DDL', 'Boleto 14/28'];

export const OrderDrawerModal: React.FC<OrderDrawerModalProps> = ({
  isOpen,
  onClose,
  orderItems,
  onUpdateItemQty,
  onSetItemQty,
  onSetItemUnit,
  onSetItemTipo,
  onToggleItemValidade,
  onSetItemNotes,
  onRemoveItem,
  onClearOrder,
  vendedores,
  activeVendor,
  onSelectVendor,
  whatsappConfig,
  onSubmitOrder,
  onViewRequests
}) => {
  const [solicitante, setSolicitante] = useState(activeVendor || '');
  const [tipoGeral, setTipoGeral] = useState<RequestType>('Aposta na Venda');
  const [observacoesGerais, setObservacoesGerais] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Client Data Pop-up State (shown before order confirmation / success screen)
  const [showClientModal, setShowClientModal] = useState(false);
  const [codigoCliente, setCodigoCliente] = useState('');
  const [nomeCliente, setNomeCliente] = useState('');
  const [condicoesPagamento, setCondicoesPagamento] = useState('');
  const [clientFormError, setClientFormError] = useState('');
  const [drawerError, setDrawerError] = useState('');

  const [submittedOrderInfo, setSubmittedOrderInfo] = useState<{
    pedidoNumero: string;
    count: number;
    messageText: string;
    codigoCliente: string;
    nomeCliente: string;
    condicoesPagamento: string;
  } | null>(null);
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  // Sync solicitante when activeVendor changes
  React.useEffect(() => {
    setSolicitante(activeVendor || '');
  }, [activeVendor]);

  // Totals calculation
  const totals = useMemo(() => {
    const totalItens = orderItems.length;
    const totalVolumes = orderItems.reduce((acc, item) => acc + (Number(item.quantidade) || 0), 0);
    return { totalItens, totalVolumes };
  }, [orderItems]);

  // Apply general type to all items
  const handleApplyTipoToAll = (newTipo: RequestType) => {
    setTipoGeral(newTipo);
    orderItems.forEach(item => {
      onSetItemTipo(item.productId, newTipo);
    });
  };

  // Build formatted WhatsApp message (including client info and ordered items)
  const buildWhatsAppMessage = (clientInfo: { codigoCliente: string; nomeCliente: string; condicoesPagamento: string }): string => {
    const today = new Date();
    const day = String(today.getDate()).padStart(2, '0');
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const year = today.getFullYear();
    const dateStr = `${day}/${month}/${year}`;

    const vendedorName = (solicitante || '').trim().toUpperCase();
    const codCli = clientInfo.codigoCliente.trim().toUpperCase();
    const nomCli = clientInfo.nomeCliente.trim().toUpperCase();
    const condPag = clientInfo.condicoesPagamento.trim().toUpperCase();

    let msg = `📦 PEDIDO MARSIL\n`;
    msg += `📅 Data do Pedido: ${dateStr}\n`;
    msg += `👤 Vendedor: ${vendedorName}\n`;
    if (codCli || nomCli) {
      msg += `🏢 Cliente: ${codCli}${codCli && nomCli ? ' - ' : ''}${nomCli}\n`;
    }
    if (condPag) {
      msg += `💳 Cond. Pagamento: ${condPag}\n`;
    }
    msg += `\n`;

    orderItems.forEach((item) => {
      const qtd = item.quantidade;
      const rawUnit = String(item.unidade || 'CX');
      const unit = (rawUnit === 'Caixa' || rawUnit === 'CX') 
        ? 'CX' 
        : (rawUnit === 'Unidade' || rawUnit === 'UN')
        ? 'UN'
        : rawUnit.toUpperCase();
      
      const code = item.productCode || item.productNovoCodigo || '';
      
      let desc = (item.productSabor && item.productSabor.trim() !== '-' && item.productSabor.trim() !== 'PADRAO')
        ? item.productSabor.trim()
        : (item.productName || '').trim();
      desc = desc.toUpperCase();

      const situacao = (item.productSituacao || 'NO').trim().toUpperCase();

      msg += `QTD: ${qtd} ${unit} - Cód: ${code} (${desc}) [${situacao}]\n`;
    });

    const obs = observacoesGerais?.trim() ? observacoesGerais.trim() : 'Pedido Extra Boracéia';
    msg += `\n${obs}`;

    return msg;
  };

  // Step 1: Open Client Data Pop-up before final submission
  const handleOpenClientStep = () => {
    if (orderItems.length === 0) return;
    if (!solicitante) {
      setDrawerError('Por favor, selecione o vendedor / solicitante antes de finalizar.');
      return;
    }
    setDrawerError('');
    setClientFormError('');
    setShowClientModal(true);
  };

  // Step 2: Confirm Client Data and Submit Order
  const handleConfirmSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (orderItems.length === 0) return;

    const cleanCodigo = codigoCliente.trim();
    const cleanNome = nomeCliente.trim();
    const cleanCondicao = condicoesPagamento.trim();

    if (!cleanCodigo) {
      setClientFormError('Informe o Código do Cliente.');
      return;
    }
    if (!cleanNome) {
      setClientFormError('Informe o Nome do Cliente.');
      return;
    }
    if (!cleanCondicao) {
      setClientFormError('Informe as Condições de Pagamento.');
      return;
    }

    setClientFormError('');
    setIsSubmitting(true);
    try {
      const generatedOrderNum = `PED-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
      const messageText = buildWhatsAppMessage({
        codigoCliente: cleanCodigo,
        nomeCliente: cleanNome,
        condicoesPagamento: cleanCondicao
      });

      const payload: CreateOrderPayload = {
        pedidoNumero: generatedOrderNum,
        solicitante,
        codigoCliente: cleanCodigo.toUpperCase(),
        nomeCliente: cleanNome.toUpperCase(),
        condicoesPagamento: cleanCondicao.toUpperCase(),
        tipoGeral,
        observacoesGerais: observacoesGerais.trim(),
        items: orderItems.map(item => ({
          productId: item.productId || item.productCode,
          productCode: item.productCode || '',
          productNovoCodigo: item.productNovoCodigo || '',
          productName: item.productName || '',
          productSabor: item.productSabor || '',
          productSituacao: item.productSituacao || 'NO',
          fornecedor: item.fornecedor || 'GERAL',
          embalagem: item.embalagem || item.unidade || 'CX',
          quantidade: Number(item.quantidade) || 1,
          unidade: item.unidade || 'CX',
          tipo: item.tipo || tipoGeral || 'Aposta na Venda',
          isValidadeCurta: !!item.isValidadeCurta,
          observacoes: item.observacoes || '',
          estoqueMarsilMomento: typeof item.estoqueMarsilMomento === 'number' ? item.estoqueMarsilMomento : 0,
          estoqueBoraceiaMomento: typeof item.estoqueBoraceiaMomento === 'number' ? item.estoqueBoraceiaMomento : 0,
        }))
      };

      await onSubmitOrder(payload, false);
      onSelectVendor(solicitante);

      setShowClientModal(false);
      setSubmittedOrderInfo({
        pedidoNumero: generatedOrderNum,
        count: orderItems.length,
        messageText,
        codigoCliente: cleanCodigo.toUpperCase(),
        nomeCliente: cleanNome.toUpperCase(),
        condicoesPagamento: cleanCondicao.toUpperCase()
      });

      // Clear local cart and client inputs for next order
      onClearOrder();
      setCodigoCliente('');
      setNomeCliente('');
      setCondicoesPagamento('');
      setObservacoesGerais('');
    } catch (err: any) {
      setClientFormError(`Erro ao registrar pedido: ${err.message || 'Falha de conexão'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyMessage = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        
        {/* SUCCESS SCREEN */}
        {submittedOrderInfo ? (
          <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-5 overflow-y-auto">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-2 max-w-md">
              <span className="inline-flex px-3 py-1 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-bold uppercase tracking-wider">
                Pedido Registrado com Sucesso!
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                Pedido #{submittedOrderInfo.pedidoNumero}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Os <strong>{submittedOrderInfo.count} itens</strong> foram gravados com o mesmo código de pedido no servidor e já aparecem em tempo real no painel administrativo e em "Minhas Solicitações".
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold">
                  <Building2 className="w-3.5 h-3.5 text-blue-500" />
                  <span>{submittedOrderInfo.codigoCliente} - {submittedOrderInfo.nomeCliente}</span>
                </span>
                <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-bold">
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{submittedOrderInfo.condicoesPagamento}</span>
                </span>
              </div>
            </div>

            {/* WhatsApp Card Box */}
            <div className="w-full bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-left space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center space-x-1.5">
                  <MessageSquare className="w-4 h-4 text-emerald-500" />
                  <span>Mensagem Formatada para WhatsApp</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyMessage(submittedOrderInfo.messageText)}
                  className="flex items-center space-x-1 text-blue-600 hover:text-blue-700 font-bold"
                >
                  {copiedSuccess ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSuccess ? 'Copiado!' : 'Copiar Texto'}</span>
                </button>
              </div>
              <pre className="text-xs bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-700 max-h-44 overflow-y-auto font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {submittedOrderInfo.messageText}
              </pre>
            </div>

            {/* Actions */}
            <div className="w-full flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleCopyMessage(submittedOrderInfo.messageText)}
                className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center space-x-2 transition-colors"
              >
                {copiedSuccess ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedSuccess ? 'Mensagem Copiada!' : 'Copiar Pedido para o WhatsApp'}</span>
              </button>
              {onViewRequests && (
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedOrderInfo(null);
                    onClose();
                    onViewRequests();
                  }}
                  className="py-3 px-4 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 font-bold text-sm rounded-xl transition-colors flex items-center justify-center space-x-1.5"
                >
                  <span>Ver em Minhas Solicitações</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSubmittedOrderInfo(null);
                  onClose();
                }}
                className="py-3 px-4 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 font-bold text-sm rounded-xl transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* MODAL HEADER */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      Pedido de Transferência
                    </h2>
                    <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold rounded-full">
                      {totals.totalItens} {totals.totalItens === 1 ? 'item' : 'itens'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Selecione produtos do catálogo e envie todos em um único pedido consolidado.
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* MODAL BODY (SCROLLABLE) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              
              {/* VENDOR & GENERAL CONFIG */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                {/* Vendedor */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center space-x-1">
                      <User className="w-3.5 h-3.5 text-blue-500" />
                      <span>Vendedor / Solicitante *</span>
                    </label>
                    <Tooltip content="O nome selecionado identifica quem gerou a solicitação na mensagem do WhatsApp e no histórico." iconOnly />
                  </div>
                  <select
                    value={solicitante}
                    onChange={(e) => {
                      setSolicitante(e.target.value);
                      onSelectVendor(e.target.value);
                      if (e.target.value) setDrawerError('');
                    }}
                    className={`w-full px-3 py-2 bg-white dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 ${
                      !solicitante ? 'border-amber-400 dark:border-amber-500 ring-1 ring-amber-400' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <option value="">Selecione seu usuário/vendedor...</option>
                    {vendedores.map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </div>

                {/* Tipo Geral */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center space-x-1">
                      <Layers className="w-3.5 h-3.5 text-blue-500" />
                      <span>Tipo do Pedido</span>
                    </label>
                    <Tooltip content="Aposta na Venda: Reposição para estoque de giro. Venda Garantida: Pedido confirmado com cliente." iconOnly />
                  </div>
                  <div className="flex rounded-xl bg-slate-200 dark:bg-slate-700 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleApplyTipoToAll('Aposta na Venda')}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                        tipoGeral === 'Aposta na Venda'
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Aposta na Venda
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyTipoToAll('Venda Garantida')}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                        tipoGeral === 'Venda Garantida'
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Venda Garantida
                    </button>
                  </div>
                </div>

                {/* Observações Gerais */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center space-x-1">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>Observação Geral do Pedido (opcional)</span>
                  </label>
                  <input
                    type="text"
                    value={observacoesGerais}
                    onChange={(e) => setObservacoesGerais(e.target.value)}
                    placeholder="Ex: Urgente para entrega de amanhã; separar com prioridade; cliente X..."
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* LIST OF SELECTED ITEMS */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center space-x-1.5">
                    <Package className="w-4 h-4 text-blue-500" />
                    <span>Produtos Selecionados ({totals.totalItens})</span>
                  </h3>
                  {orderItems.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearOrder}
                      className="text-xs text-rose-500 hover:text-rose-600 font-bold flex items-center space-x-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Limpar Tudo</span>
                    </button>
                  )}
                </div>

                {orderItems.length === 0 ? (
                  <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                    <ShoppingBag className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-sm font-bold text-slate-600 dark:text-slate-400">
                      Nenhum item selecionado ainda
                    </p>
                    <p className="text-xs text-slate-400">
                      Volte na busca de produtos e clique em <strong>"+ Adicionar ao Pedido"</strong> nos itens desejados.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orderItems.map((item, index) => (
                      <div
                        key={item.productId}
                        className="bg-white dark:bg-slate-800/80 p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-3"
                      >
                        {/* Item Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start space-x-2.5">
                            <span className="w-5 h-5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                              {index + 1}
                            </span>
                            <div>
                              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                <span className="font-mono text-xs font-black bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded">
                                  #{item.productCode}
                                </span>
                                {item.productNovoCodigo && item.productNovoCodigo !== item.productCode && (
                                  <span className="font-mono text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800" title="Novo Código">
                                    Novo: {item.productNovoCodigo}
                                  </span>
                                )}
                                <span className="text-xs text-slate-500 uppercase font-bold">
                                  {item.fornecedor}
                                </span>
                                {item.isValidadeCurta && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 rounded">
                                    Validade Curta
                                  </span>
                                )}
                              </div>
                              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                                {item.productName}
                              </h4>
                              {item.productSabor && (
                                <p className="text-xs text-slate-500 font-medium">
                                  Sabor: {item.productSabor}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                            title="Remover do pedido"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Controls Row */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-700/50">
                          
                          {/* Estoques de Referência */}
                          <div className="flex items-center space-x-2 text-[11px] font-semibold text-slate-500">
                            <span>Marsil: <strong className="text-blue-600 dark:text-blue-400 font-mono">{item.estoqueMarsilMomento ?? 0}</strong></span>
                            <span>•</span>
                            <span>Boracéia: <strong className="text-purple-600 dark:text-purple-400 font-mono">{item.estoqueBoraceiaMomento ?? 0}</strong></span>
                          </div>

                          {/* Quantidade e Unidade */}
                          <div className="flex items-center space-x-2">
                            {/* Stepper */}
                            <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onUpdateItemQty(item.productId, -1)}
                                className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="number"
                                min="1"
                                value={item.quantidade}
                                onChange={(e) => onSetItemQty(item.productId, Math.max(1, parseInt(e.target.value, 10) || 1))}
                                className="w-12 text-center text-xs font-black bg-transparent border-none focus:outline-none text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => onUpdateItemQty(item.productId, 1)}
                                className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Unidade */}
                            <select
                              value={item.unidade}
                              onChange={(e) => onSetItemUnit(item.productId, e.target.value as UnitType)}
                              className="px-2 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white"
                            >
                              {UNIT_OPTIONS.map(u => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* MODAL FOOTER */}
            <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 space-y-3">
              {drawerError && (
                <div className="flex items-center space-x-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{drawerError}</span>
                </div>
              )}

              {/* Totals Summary */}
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-500 font-medium">Resumo do Pedido:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {totals.totalItens} produtos diferentes • <strong className="text-blue-600 dark:text-blue-400 font-mono text-base">{totals.totalVolumes}</strong> volumes totais
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={orderItems.length === 0 || isSubmitting}
                  onClick={handleOpenClientStep}
                  className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-blue-600/20 flex items-center justify-center space-x-2 transition-all"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>{isSubmitting ? 'Gravando Pedido...' : 'Finalizar Pedido'}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="py-3 px-5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs sm:text-sm rounded-xl transition-colors"
                >
                  Continuar Escolhendo
                </button>
              </div>
            </div>
          </>
        )}

      </div>

      {/* CLIENT DATA POP-UP MODAL (BEFORE REGISTERING ORDER & SUCCESS SCREEN) */}
      {showClientModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fade-in"
          onClick={() => !isSubmitting && setShowClientModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Pop-up Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-blue-50/60 dark:bg-slate-800/60">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Dados do Cliente
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Preencha para concluir o pedido ({totals.totalItens} {totals.totalItens === 1 ? 'item' : 'itens'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowClientModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pop-up Form */}
            <form onSubmit={handleConfirmSubmit} className="p-4 sm:p-5 space-y-4">
              {clientFormError && (
                <div className="flex items-center space-x-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{clientFormError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center space-x-1.5">
                  <Hash className="w-3.5 h-3.5 text-blue-500" />
                  <span>Código do Cliente *</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={codigoCliente}
                  onChange={(e) => {
                    setCodigoCliente(e.target.value);
                    if (clientFormError) setClientFormError('');
                  }}
                  placeholder="Ex: 10452"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center space-x-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-500" />
                  <span>Nome do Cliente *</span>
                </label>
                <input
                  type="text"
                  value={nomeCliente}
                  onChange={(e) => {
                    setNomeCliente(e.target.value);
                    if (clientFormError) setClientFormError('');
                  }}
                  placeholder="Ex: Supermercado Boracéia Ltda"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center space-x-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-blue-500" />
                  <span>Condições de Pagamento *</span>
                </label>
                <input
                  type="text"
                  value={condicoesPagamento}
                  onChange={(e) => {
                    setCondicoesPagamento(e.target.value);
                    if (clientFormError) setClientFormError('');
                  }}
                  placeholder="Ex: 28 DDL, Boleto 14/28, À Vista..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {PAYMENT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setCondicoesPagamento(preset);
                        if (clientFormError) setClientFormError('');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        condicoesPagamento.toUpperCase() === preset.toUpperCase()
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowClientModal(false)}
                  className="py-2.5 px-4 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs sm:text-sm rounded-xl transition-colors"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center space-x-2 transition-all"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>{isSubmitting ? 'Registrando Pedido...' : 'Confirmar e Registrar Pedido'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
