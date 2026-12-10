import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  X,
  Package,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LayoutGrid,
  List,
  Sparkles,
  CheckCircle2,
  SlidersHorizontal
} from 'lucide-react';
import { PaginatedProductsResponse } from '../types';
import { api } from '../api';
import { parseSearchQueryWithGemini } from './geminiService';
import { Tooltip } from './Tooltip';

interface StockLookupPortalProps {
  lastUpdated?: string;
}

const SITUACAO_BADGES: Record<string, { label: string; color: string; border: string }> = {
  'PR': { label: 'Promoção', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800' },
  'DV': { label: 'Validade Curta', color: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800' },
  'FT': { label: 'Falta Temporária', color: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', border: 'border-rose-200 dark:border-rose-800' },
  'PC': { label: 'Proibida Compra', color: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300', border: 'border-red-200 dark:border-red-800' },
  'NO': { label: 'Normal', color: 'bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-300', border: 'border-slate-200 dark:border-slate-700' },
  'EX': { label: 'Preço Externo', color: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-800' },
  'FL': { label: 'Fora de Linha', color: 'bg-gray-50 text-gray-700 dark:bg-gray-800 dark:text-gray-300', border: 'border-gray-200 dark:border-gray-700' }
};

export const StockLookupPortal: React.FC<StockLookupPortalProps> = ({ lastUpdated }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFornecedor, setSelectedFornecedor] = useState('');
  const [selectedSituacao, setSelectedSituacao] = useState('');
  const [selectedEstoque, setSelectedEstoque] = useState<'todos' | 'marsil' | 'boraceia' | 'ambos' | 'zerado'>('todos');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [showFilters, setShowFilters] = useState(false);

  const [showAiSearch, setShowAiSearch] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  const [queryResult, setQueryResult] = useState<PaginatedProductsResponse>({
    items: [],
    total: 0,
    page: 1,
    totalPages: 1,
    totalMarsilSum: 0,
    totalBoraceiaSum: 0,
    fornecedores: [],
    situacoes: [],
    lastUpdated: lastUpdated || new Date().toISOString()
  });
  const [isSearching, setIsSearching] = useState(false);

  const runSearch = useCallback(async (pageToLoad = 1) => {
    setIsSearching(true);
    try {
      const res = await api.queryProducts({
        search: searchTerm,
        fornecedor: selectedFornecedor,
        situacao: selectedSituacao,
        estoque: selectedEstoque,
        page: pageToLoad,
        limit: 40
      });
      setQueryResult(res);
      setCurrentPage(res.page);
    } catch (err) {
      console.error('Erro ao consultar estoque:', err);
    } finally {
      setIsSearching(false);
    }
  }, [searchTerm, selectedFornecedor, selectedSituacao, selectedEstoque, lastUpdated]);

  useEffect(() => {
    const timer = setTimeout(() => {
      runSearch(1);
    }, 180);
    return () => clearTimeout(timer);
  }, [runSearch]);

  useEffect(() => {
    const handleRefreshed = () => {
      runSearch(currentPage || 1);
    };
    window.addEventListener('marsil_catalog_refreshed', handleRefreshed);
    return () => window.removeEventListener('marsil_catalog_refreshed', handleRefreshed);
  }, [runSearch, currentPage]);

  const handleAiSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setIsAiLoading(true);
    try {
      const filters = await parseSearchQueryWithGemini(aiPrompt);
      if (filters.codigo) {
        setSearchTerm(filters.codigo);
      } else if (filters.descricao) {
        setSearchTerm(filters.descricao);
      }
      if (filters.fornecedor) {
        setSelectedFornecedor(filters.fornecedor.toUpperCase());
      }
      if (filters.situacao) {
        setSelectedSituacao(filters.situacao.toUpperCase());
      }
      setShowAiSearch(false);
      setAiPrompt('');
    } catch (err) {
      console.warn('Erro na busca inteligente:', err);
    } finally {
      setIsAiLoading(false);
    }
  };

  const hasActiveFilters = Boolean(searchTerm || selectedFornecedor || selectedSituacao || selectedEstoque !== 'todos');

  return (
    <div className="space-y-5">

      {/* HERO DESTACADO: CONSULTE AQUI (SEM NECESSIDADE DE CÓDIGO DE VENDEDOR) */}
      <div className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 dark:from-blue-900 dark:via-slate-900 dark:to-indigo-950 rounded-3xl p-5 sm:p-7 text-white shadow-xl shadow-blue-600/15 border border-blue-500/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="space-y-1">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 text-xs font-black tracking-wider uppercase">
              <Search className="w-3.5 h-3.5 text-emerald-300" />
              <span>Consulte Aqui</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Consulta Rápida de Estoque
            </h1>
            <p className="text-xs sm:text-sm text-blue-100">
              Pesquise saldos de Marsil e Boracéia na hora — sem precisar selecionar vendedor.
            </p>
          </div>

          <div className="flex items-center space-x-2 self-start sm:self-center bg-white/10 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-white/15 text-xs font-bold text-blue-50">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{queryResult.total.toLocaleString('pt-BR')} itens disponíveis</span>
          </div>
        </div>

        {/* Barra de Pesquisa Principal em Destaque */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-blue-600 dark:text-blue-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="CONSULTE AQUI: código, produto, sabor ou fornecedor..."
              className="w-full pl-12 pr-11 py-3.5 sm:py-4 bg-white dark:bg-slate-900 border-2 border-white/80 dark:border-slate-700 rounded-2xl text-sm sm:text-base font-bold text-slate-900 dark:text-white placeholder-slate-400 shadow-lg focus:outline-none focus:ring-4 focus:ring-emerald-400/40 transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                title="Limpar busca"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAiSearch(!showAiSearch)}
            className={`inline-flex items-center justify-center space-x-2 px-4 py-3.5 rounded-2xl font-bold text-xs sm:text-sm transition-all border ${
              showAiSearch
                ? 'bg-emerald-500 text-white border-emerald-400 shadow-lg'
                : 'bg-white/15 hover:bg-white/25 text-white border-white/25 backdrop-blur-sm'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Busca Inteligente</span>
          </button>
        </div>

        {showAiSearch && (
          <form onSubmit={handleAiSearch} className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/20 space-y-2.5">
            <div className="flex items-center space-x-2 text-xs font-bold text-blue-50">
              <Sparkles className="w-4 h-4 text-emerald-300" />
              <span>Descreva o que procura em linguagem natural:</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ex: 'Chocolates em promoção' ou 'Biscoito com estoque em Boracéia'..."
                className="flex-1 px-3.5 py-2 bg-white dark:bg-slate-900 border border-white/30 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <button
                type="submit"
                disabled={isAiLoading || !aiPrompt.trim()}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center space-x-1.5 transition-colors"
              >
                {isAiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Buscar</span>}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* BARRA SIMPLES DE FILTROS & VISUALIZAÇÃO */}
      <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center space-x-1.5 overflow-x-auto py-0.5 max-w-full custom-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedEstoque('todos')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                selectedEstoque === 'todos'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
              }`}
            >
              Todos ({queryResult.total})
            </button>

            <button
              type="button"
              onClick={() => setSelectedEstoque('marsil')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                selectedEstoque === 'marsil'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100'
              }`}
            >
              Estoque Marsil
            </button>

            <button
              type="button"
              onClick={() => setSelectedEstoque('boraceia')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                selectedEstoque === 'boraceia'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
              }`}
            >
              Estoque Boracéia
            </button>

            <button
              type="button"
              onClick={() => setSelectedEstoque('ambos')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                selectedEstoque === 'ambos'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
              }`}
            >
              Em Ambos
            </button>

            <button
              type="button"
              onClick={() => setSelectedEstoque('zerado')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                selectedEstoque === 'zerado'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100'
              }`}
            >
              Zerados
            </button>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setShowFilters(prev => !prev)}
              className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                showFilters || selectedFornecedor || selectedSituacao
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Mais Filtros</span>
            </button>

            <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                title="Visualização em Cards"
                className={`p-1.5 rounded ${viewMode === 'cards' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Visualização em Tabela Compacta"
                className={`p-1.5 rounded ${viewMode === 'table' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {(showFilters || selectedFornecedor || selectedSituacao) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Marca / Fornecedor
              </label>
              <select
                value={selectedFornecedor}
                onChange={(e) => setSelectedFornecedor(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Todos os Fornecedores ({queryResult.fornecedores.length})</option>
                {queryResult.fornecedores.map(f => (
                  <option key={f.name} value={f.name}>
                    {f.name} ({f.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Situação
                </label>
                <Tooltip
                  content="NO = Normal | DV = Validade Curta / Devolução | PR = Promoção | FT = Falta Temporária | FL = Fora de Linha"
                  iconOnly
                />
              </div>
              <select
                value={selectedSituacao}
                onChange={(e) => setSelectedSituacao(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Todas as Situações</option>
                {queryResult.situacoes.map(s => (
                  <option key={s.code} value={s.code}>
                    {s.code} - {s.label} ({s.count})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {hasActiveFilters && (
          <div className="flex items-center justify-between text-xs bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-lg text-slate-600 dark:text-slate-400">
            <span>Filtros ativos aplicados</span>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedFornecedor('');
                setSelectedSituacao('');
                setSelectedEstoque('todos');
              }}
              className="text-rose-600 dark:text-rose-400 hover:underline font-bold"
            >
              Limpar Filtros
            </button>
          </div>
        )}
      </div>

      {/* RESUMO NUMÉRICO */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
        <div className="flex items-center space-x-3">
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isSearching ? 'Consultando estoque...' : `${queryResult.total.toLocaleString('pt-BR')} produtos encontrados`}
          </span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden sm:inline text-blue-600 dark:text-blue-400 font-semibold">
            Marsil: {queryResult.totalMarsilSum.toLocaleString('pt-BR')}
          </span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400 font-semibold">
            Boracéia: {queryResult.totalBoraceiaSum.toLocaleString('pt-BR')}
          </span>
        </div>

        <span className="font-medium">
          Página {queryResult.page} de {queryResult.totalPages}
        </span>
      </div>

      {/* LISTAGEM SOMENTE DE CONSULTA */}
      {isSearching ? (
        <div className="p-16 text-center space-y-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Consultando estoque em tempo real...</p>
        </div>
      ) : queryResult.items.length === 0 ? (
        <div className="p-16 text-center space-y-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <Package className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-base font-bold text-slate-700 dark:text-slate-300">Nenhum produto encontrado</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Digite outro código, nome ou sabor no campo "Consulte Aqui" acima.
          </p>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {queryResult.items.map(prod => {
            const situacaoBadge = SITUACAO_BADGES[prod.situacao] || {
              label: prod.situacao,
              color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
              border: 'border-slate-200 dark:border-slate-700'
            };

            const marsilZero = prod.estoqueMarsil <= 0;
            const boraceiaZero = prod.estoqueBoraceia <= 0;

            return (
              <div
                key={prod.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700/80 transition-all flex flex-col justify-between space-y-3.5 shadow-sm"
              >
                <div className="space-y-3">
                  {/* Código + Situação */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs font-extrabold px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-blue-400 rounded-lg">
                        CÓD: {prod.codigo}
                      </span>
                      {prod.novoCodigo && prod.novoCodigo !== prod.codigo && (
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded-md border border-indigo-200 dark:border-indigo-800">
                          NOVO: {prod.novoCodigo}
                        </span>
                      )}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${situacaoBadge.color} ${situacaoBadge.border}`}>
                      {prod.situacao} - {situacaoBadge.label}
                    </span>
                  </div>

                  {/* Nome, Fornecedor e Sabor */}
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {prod.produto}
                    </h3>
                    <div className="flex items-center space-x-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{prod.fornecedor}</span>
                      {prod.sabor && (
                        <>
                          <span>•</span>
                          <span>{prod.sabor}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Saldos Marsil & Boracéia */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-center">
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="block text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                        Estoque Marsil
                      </span>
                      <span className={`text-lg sm:text-xl font-black ${marsilZero ? 'text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {prod.estoqueMarsil.toLocaleString('pt-BR')}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">{prod.embalagem || 'UN'}</span>
                    </div>

                    <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="block text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                        Estoque Boracéia
                      </span>
                      <span className={`text-lg sm:text-xl font-black ${boraceiaZero ? 'text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {prod.estoqueBoraceia.toLocaleString('pt-BR')}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">{prod.embalagem || 'UN'}</span>
                    </div>
                  </div>

                  {/* Balanço Rápido */}
                  <div className="flex items-center justify-between text-xs px-1 text-slate-500">
                    <span>Disponibilidade:</span>
                    {prod.estoqueMarsil > 0 && prod.estoqueBoraceia <= 0 ? (
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        Somente em Marsil ({prod.estoqueMarsil} {prod.embalagem || 'CX'})
                      </span>
                    ) : prod.estoqueMarsil > prod.estoqueBoraceia ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        +{prod.percentualDiferenca}% em Marsil
                      </span>
                    ) : prod.estoqueMarsil === 0 && prod.estoqueBoraceia === 0 ? (
                      <span className="font-bold text-rose-500">Esgotado em ambos</span>
                    ) : (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">Disponível em Boracéia</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Tabela Compacta Somente Consulta */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Produto / Sabor</th>
                  <th className="py-3 px-4">Fornecedor</th>
                  <th className="py-3 px-4">Situação</th>
                  <th className="py-3 px-4 text-center text-blue-600 dark:text-blue-400">Marsil</th>
                  <th className="py-3 px-4 text-center text-emerald-600 dark:text-emerald-400">Boracéia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {queryResult.items.map(prod => (
                  <tr key={prod.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {prod.codigo}
                      </span>
                      {prod.novoCodigo && prod.novoCodigo !== prod.codigo && (
                        <span className="block font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                          Novo: {prod.novoCodigo}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{prod.produto}</div>
                      {prod.sabor && <div className="text-xs text-slate-400">{prod.sabor}</div>}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 font-medium">
                      {prod.fornecedor}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {prod.situacao}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-extrabold text-blue-700 dark:text-blue-400">
                      {prod.estoqueMarsil.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-4 text-center font-extrabold text-emerald-700 dark:text-emerald-400">
                      {prod.estoqueBoraceia.toLocaleString('pt-BR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Paginação */}
      {queryResult.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => runSearch(currentPage - 1)}
            disabled={currentPage <= 1 || isSearching}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center space-x-1.5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Anterior</span>
          </button>

          <span className="text-xs text-slate-500 font-medium">
            Página {currentPage} de {queryResult.totalPages}
          </span>

          <button
            type="button"
            onClick={() => runSearch(currentPage + 1)}
            disabled={currentPage >= queryResult.totalPages || isSearching}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center space-x-1.5 transition-colors"
          >
            <span>Próxima</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
