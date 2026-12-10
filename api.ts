import { Product, StockRequest, WhatsAppConfig, SecurityConfig, CatalogMeta, ProductQueryParams, PaginatedProductsResponse, CreateOrderPayload, RequestStatus, AdminAuthChallenge } from './types';
import { firebaseService, DEFAULT_WHATSAPP_CONFIG, DEFAULT_CATALOG_META, DEFAULT_VENDEDORES, DEFAULT_SECURITY_CONFIG } from './firebaseService';
import { parseCatalogBatch } from './catalogParser';
import { localCatalogService } from './localCatalogService';

let inFlightSyncPromise: Promise<CatalogMeta> | null = null;

function buildCatalogMeta(items: Product[], partialMeta?: Partial<CatalogMeta>, fallbackSource = 'Catálogo Marsil'): CatalogMeta {
  let comMarsil = 0;
  let comBoraceia = 0;
  let zerados = 0;
  for (const p of items) {
    if (p.estoqueMarsil > 0) comMarsil++;
    if (p.estoqueBoraceia > 0) comBoraceia++;
    if (p.estoqueMarsil <= 0 && p.estoqueBoraceia <= 0) zerados++;
  }
  return {
    totalProducts: items.length,
    lastUpdated: partialMeta?.lastUpdated || new Date().toISOString(),
    sourceName: partialMeta?.sourceName || fallbackSource,
    syncUrl: partialMeta?.syncUrl || '',
    itensComEstoqueMarsil: partialMeta?.itensComEstoqueMarsil ?? comMarsil,
    itensComEstoqueBoraceia: partialMeta?.itensComEstoqueBoraceia ?? comBoraceia,
    itensZerados: partialMeta?.itensZerados ?? zerados
  };
}

export const api = {
  /**
   * Status do sistema e metadados do catálogo
   */
  async getStatus(): Promise<{
    status: string;
    productsCount: number;
    catalogMeta: CatalogMeta;
    whatsappConfig: WhatsAppConfig;
    vendedores: string[];
    pendingRequestsCount: number;
  }> {
    let serverRes: any = null;
    try {
      const res = await fetch(`/api/status?_t=${Date.now()}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        serverRes = await res.json();
      }
    } catch {
      // Ambiente estático / Vercel: usa Firestore, snapshot ou armazenamento local
    }

    // Só consulta meta no Firestore se o servidor Node não retornou catálogo populado (economiza cota diária de leitura)
    let firestoreMeta: CatalogMeta | null = null;
    if (!serverRes || (serverRes.productsCount ?? 0) <= 10) {
      try {
        const fetched = await firebaseService.getCatalogMeta();
        if (fetched && fetched.totalProducts > 0) {
          firestoreMeta = fetched;
        }
      } catch {}
    }

    const localMeta = await localCatalogService.getMeta();
    const localProds = await localCatalogService.getProducts();

    const isNewerTimestamp = (candidateIso?: string, baselineIso?: string): boolean => {
      if (!candidateIso) return false;
      if (!baselineIso) return true;
      const cTime = new Date(candidateIso).getTime();
      const bTime = new Date(baselineIso).getTime();
      if (isNaN(cTime)) return false;
      if (isNaN(bTime)) return true;
      return cTime > bTime;
    };

    const serverMeta: CatalogMeta | null = (serverRes?.catalogMeta && serverRes.catalogMeta.totalProducts > 0)
      ? serverRes.catalogMeta
      : null;

    let latestMeta: CatalogMeta = serverMeta || (localMeta && localMeta.totalProducts > 0 ? localMeta : null) || DEFAULT_CATALOG_META;
    if (firestoreMeta && (latestMeta.totalProducts <= 10 || isNewerTimestamp(firestoreMeta.lastUpdated, latestMeta.lastUpdated))) {
      latestMeta = firestoreMeta;
    }
    if (localMeta && localMeta.totalProducts > 10 && isNewerTimestamp(localMeta.lastUpdated, latestMeta.lastUpdated)) {
      latestMeta = localMeta;
    }

    // Se o dispositivo novo (Edge, Firefox, anônimo) ainda não tem os produtos locais ou está desatualizado, sincroniza
    const needsSync = localProds.length <= 10 || (
      latestMeta.totalProducts > 0 &&
      isNewerTimestamp(latestMeta.lastUpdated, localMeta?.lastUpdated)
    );

    if (needsSync) {
      this.syncCatalog(false).catch(() => {});
    }

    return {
      status: 'online',
      productsCount: latestMeta.totalProducts || serverRes?.productsCount || localProds.length || 0,
      catalogMeta: latestMeta,
      whatsappConfig: serverRes?.whatsappConfig || DEFAULT_WHATSAPP_CONFIG,
      vendedores: serverRes?.vendedores || DEFAULT_VENDEDORES,
      pendingRequestsCount: serverRes?.pendingRequestsCount || 0
    };
  },

  /**
   * Sincronização resiliente do catálogo:
   * 1) Servidor Node (/api/products/all) - instantâneo e sem gasto de cota Firestore
   * 2) Firebase Firestore (fallback ou ambiente estático)
   * 3) Snapshot público estático (/catalog-snapshot.json) - garantia contra cota excedida em qualquer navegador
   */
  async syncCatalog(force = false): Promise<CatalogMeta> {
    if (inFlightSyncPromise) {
      return inFlightSyncPromise;
    }

    inFlightSyncPromise = (async (): Promise<CatalogMeta> => {
      const localMeta = await localCatalogService.getMeta();
      const localProds = await localCatalogService.getProducts();

      const shouldApplyRemote = (remoteMeta: CatalogMeta, remoteCount: number): boolean => {
        if (localProds.length <= 10) return remoteCount > 10 || remoteCount > localProds.length;
        const remoteTime = new Date(remoteMeta.lastUpdated || 0).getTime();
        const localTime = new Date(localMeta?.lastUpdated || 0).getTime();
        if (!isNaN(remoteTime) && !isNaN(localTime)) {
          if (remoteTime > localTime) return true;
          if (remoteTime < localTime) return false;
          return force && localProds.length !== remoteCount;
        }
        return force && localProds.length !== remoteCount;
      };

      // 1. Tenta baixar catálogo completo diretamente do servidor Node (/api/products/all)
      try {
        const res = await fetch(`/api/products/all?_t=${Date.now()}`);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (data && Array.isArray(data.items) && data.items.length > 10) {
            const fullMeta = buildCatalogMeta(data.items, data.meta, 'Servidor Marsil');
            if (shouldApplyRemote(fullMeta, data.items.length)) {
              await localCatalogService.setCatalog(data.items, fullMeta);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('marsil_catalog_refreshed', { detail: fullMeta }));
              }
            } else if (localProds.length > 10 && localMeta) {
              return localMeta;
            }
            return fullMeta;
          }
        }
      } catch {
        // Servidor indisponível (ex: ambiente estático)
      }

      // 2. Se for sincronização explícita e o servidor estava sem dados, tenta /api/sync
      if (force) {
        try {
          await fetch(`/api/sync?_t=${Date.now()}`, { method: 'POST' });
        } catch {}
      }

      // 3. Tenta sincronizar a partir do Firebase Firestore
      try {
        const meta = await firebaseService.getCatalogMeta();
        if (meta.totalProducts > 0 && shouldApplyRemote(meta, meta.totalProducts)) {
          const firestoreProds = await firebaseService.getProductsFromFirestore();
          if (firestoreProds && firestoreProds.length > 0) {
            const fullMeta = buildCatalogMeta(firestoreProds, meta, 'Firebase Firestore');
            await localCatalogService.setCatalog(firestoreProds, fullMeta);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('marsil_catalog_refreshed', { detail: fullMeta }));
            }
            return fullMeta;
          }
        }
      } catch (err) {
        console.warn('[API] Falha ao sincronizar do Firestore:', err);
      }

      // 4. Fallback universal: snapshot estático servido com a aplicação (/catalog-snapshot.json)
      try {
        const snapRes = await fetch(`/catalog-snapshot.json?_t=${Date.now()}`);
        const contentType = snapRes.headers.get('content-type') || '';
        if (snapRes.ok && contentType.includes('application/json')) {
          const snapData = await snapRes.json();
          if (snapData && Array.isArray(snapData.items) && snapData.items.length > 10) {
            const fullMeta = buildCatalogMeta(snapData.items, snapData.meta, 'Catálogo Marsil');
            if (shouldApplyRemote(fullMeta, snapData.items.length)) {
              await localCatalogService.setCatalog(snapData.items, fullMeta);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('marsil_catalog_refreshed', { detail: fullMeta }));
              }
              return fullMeta;
            }
          }
        }
      } catch (err) {
        console.warn('[API] Falha ao carregar snapshot estático:', err);
      }

      return localMeta || DEFAULT_CATALOG_META;
    })();

    try {
      return await inFlightSyncPromise;
    } finally {
      inFlightSyncPromise = null;
    }
  },

  /**
   * Consulta de produtos com busca, filtros e paginação
   * Funciona em qualquer navegador (Chrome, Edge, Firefox, Safari) mesmo sem cache prévio
   */
  async queryProducts(params: ProductQueryParams): Promise<PaginatedProductsResponse> {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.fornecedor) query.set('fornecedor', params.fornecedor);
    if (params.situacao) query.set('situacao', params.situacao);
    if (params.estoque) query.set('estoque', params.estoque);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    query.set('_t', String(Date.now())); // Anti-cache para PWA e links móveis

    try {
      const res = await fetch(`/api/products?${query.toString()}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json();
        const hasRealCatalog =
          json &&
          Array.isArray(json.items) &&
          ((json.catalogTotal ?? 0) > 10 || json.total > 10 || (Array.isArray(json.fornecedores) && json.fornecedores.length > 0));

        if (hasRealCatalog) {
          if (!localCatalogService.hasCatalog()) {
            this.syncCatalog(false).catch(() => {});
          }
          return json;
        }
      }
    } catch {
      // Backend não disponível (como na Vercel); prossegue para motor client-side
    }

    // Se já temos produtos no IndexedDB / memória local com quantidade real
    const localProds = await localCatalogService.getProducts();
    if (localProds.length > 10) {
      return localCatalogService.queryProducts(params);
    }

    // Se navegador novo ainda está vazio, sincroniza (Servidor -> Firestore -> Snapshot)
    try {
      await this.syncCatalog(false);
      if (localCatalogService.hasCatalog()) {
        return localCatalogService.queryProducts(params);
      }
    } catch (err) {
      console.warn('[API] Erro ao sincronizar catálogo local:', err);
    }

    // Retorno padrão vazio caso nenhuma fonte tenha carga ainda
    return {
      items: [],
      total: 0,
      catalogTotal: 0,
      page: params.page || 1,
      totalPages: 1,
      totalMarsilSum: 0,
      totalBoraceiaSum: 0,
      fornecedores: [],
      situacoes: [],
      lastUpdated: new Date().toISOString()
    };
  },

  /**
   * Busca produto pelo código
   */
  async getProductByCode(code: string): Promise<{ product: Product; recentRequests: StockRequest[] }> {
    try {
      const res = await fetch(`/api/products/code/${encodeURIComponent(code)}?_t=${Date.now()}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        return await res.json();
      }
    } catch {
      // Fallback local
    }

    if (!localCatalogService.hasCatalog()) {
      await this.syncCatalog(false).catch(() => {});
    }

    const prod = localCatalogService.getProductByCode(code);
    if (!prod) {
      throw new Error('Produto não encontrado');
    }
    return { product: prod, recentRequests: [] };
  },

  /**
   * Carga em lote de planilha / CSV / Excel
   * Processa imediatamente, salva no IndexedDB, sincroniza com Firebase Firestore
   * e envia TODOS os dados para o servidor Node
   */
  async uploadBatch(
    csvTextOrData: string | ArrayBuffer | { csvText?: string; items?: Product[]; sourceName?: string },
    sourceName: string = 'Upload de Planilha'
  ): Promise<{
    success: boolean;
    message: string;
    count: number;
    meta: CatalogMeta;
  }> {
    let parsedProducts: Product[] = [];
    let parsedMeta: CatalogMeta;

    if (typeof csvTextOrData === 'object' && 'items' in csvTextOrData && Array.isArray(csvTextOrData.items)) {
      parsedProducts = csvTextOrData.items;
      let comMarsil = 0;
      let comBoraceia = 0;
      let zerados = 0;
      for (const p of parsedProducts) {
        if (p.estoqueMarsil > 0) comMarsil++;
        if (p.estoqueBoraceia > 0) comBoraceia++;
        if (p.estoqueMarsil <= 0 && p.estoqueBoraceia <= 0) zerados++;
      }
      parsedMeta = {
        totalProducts: parsedProducts.length,
        lastUpdated: new Date().toISOString(),
        sourceName: csvTextOrData.sourceName || sourceName,
        itensComEstoqueMarsil: comMarsil,
        itensComEstoqueBoraceia: comBoraceia,
        itensZerados: zerados
      };
    } else {
      // Processa e normaliza colunas (FORNECEDOR, NOVO CODIGO, CODIGO, SITUACAO, COMPRADOR, etc.)
      const input = typeof csvTextOrData === 'object' && 'csvText' in csvTextOrData
        ? (csvTextOrData.csvText || '')
        : (csvTextOrData as string | ArrayBuffer);

      const res = parseCatalogBatch(input, sourceName);
      parsedProducts = res.products;
      parsedMeta = res.meta;
    }

    // 1. Salva imediatamente no IndexedDB local para busca sem latência no dispositivo atual
    await localCatalogService.setCatalog(parsedProducts, parsedMeta);

    // 2. Atualiza o backend Node primeiro (sem duplicar escrita no Firestore) para gravar database.json + snapshot
    if (typeof window !== 'undefined') {
      try {
        const bodyPayload = typeof csvTextOrData === 'string'
          ? { csvText: csvTextOrData, sourceName, skipFirestoreSync: true }
          : { items: parsedProducts, sourceName, skipFirestoreSync: true };

        const batchRes = await fetch('/api/products/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload)
        });
        if (!batchRes.ok) {
          console.warn('[Server] Servidor Node respondeu com erro ao gravar lote:', batchRes.status);
        }
      } catch (err: any) {
        console.warn('[Server] Aviso ao enviar produtos ao servidor Node:', err.message);
      }
    }

    // 3. Persiste no Firebase Firestore uma única vez para sincronização com outros dispositivos
    try {
      await firebaseService.saveProductsToFirestore(parsedProducts, parsedMeta);
    } catch (err: any) {
      console.warn('[Firebase] Aviso ao persistir no Firestore:', err.message);
    }

    // 4. Notifica a aplicação local para atualizar a visualização imediatamente
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('marsil_catalog_refreshed', { detail: parsedMeta }));
    }

    return {
      success: true,
      message: `Carga de ${parsedProducts.length.toLocaleString('pt-BR')} produtos processada e sincronizada com sucesso!`,
      count: parsedProducts.length,
      meta: parsedMeta
    };
  },

  /**
   * Sincronização via link público
   */
  async syncFromUrl(url: string): Promise<{
    success: boolean;
    message: string;
    count: number;
    meta: CatalogMeta;
  }> {
    // Tenta primeiro via endpoint backend se disponível
    try {
      const res = await fetch('/api/sync-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.meta) {
          await firebaseService.updateCatalogMeta(data.meta);
        }
        return data;
      }
    } catch {
      // Continua para tentativa direta
    }

    // Fallback: faz o download direto da URL pública no cliente (ex: Google Sheets export=csv)
    let fetchUrl = url.trim();
    if (fetchUrl.includes('docs.google.com/spreadsheets') && !fetchUrl.includes('export?format=csv')) {
      const idMatch = fetchUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
      if (idMatch && idMatch[1]) {
        fetchUrl = `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv`;
      }
    }

    const csvResponse = await fetch(fetchUrl);
    if (!csvResponse.ok) {
      throw new Error('Não foi possível obter dados da URL informada. Verifique se o link está público.');
    }

    const text = await csvResponse.text();
    return this.uploadBatch(text, 'Sincronização por Link');
  },

  // ========================================================
  // SOLICITAÇÕES E PEDIDOS: 100% PERSISTENTES NO FIREBASE
  // ========================================================

  async getRequests(status?: string, solicitante?: string): Promise<StockRequest[]> {
    try {
      const res = await fetch('/api/requests');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        return await res.json();
      }
    } catch {}
    return [];
  },

  async createRequest(reqData: Omit<StockRequest, 'id' | 'dataSolicitacao' | 'status'>): Promise<StockRequest> {
    const firestoreRequest = await firebaseService.createRequest(reqData);

    fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(firestoreRequest)
    }).catch(() => {});

    return firestoreRequest;
  },

  async createOrder(orderData: CreateOrderPayload): Promise<StockRequest[]> {
    const createdList = await firebaseService.createOrder(orderData);

    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData)
    }).catch(() => {});

    return createdList;
  },

  async updateOrderStatus(pedidoId: string, status: RequestStatus, resposta?: string): Promise<void> {
    await firebaseService.updateOrderStatus(pedidoId, status, resposta);

    fetch(`/api/orders/${encodeURIComponent(pedidoId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, resposta })
    }).catch(() => {});
  },

  async deleteOrder(pedidoId: string): Promise<boolean> {
    await firebaseService.deleteOrder(pedidoId);

    fetch(`/api/orders/${encodeURIComponent(pedidoId)}`, {
      method: 'DELETE'
    }).catch(() => {});

    return true;
  },

  async updateRequestStatus(id: string, status: RequestStatus, resposta?: string): Promise<StockRequest> {
    await firebaseService.updateRequestStatus(id, status, resposta);

    fetch(`/api/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, resposta })
    }).catch(() => {});

    return {
      id,
      status,
      respostaAdmin: resposta,
    } as any;
  },

  async deleteRequest(id: string): Promise<boolean> {
    await firebaseService.deleteRequest(id);

    fetch(`/api/requests/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }).catch(() => {});

    return true;
  },

  async clearRequests(): Promise<void> {
    await firebaseService.clearAllRequests();
    fetch('/api/requests', { method: 'DELETE' }).catch(() => {});
  },

  // ========================================================
  // VENDEDORES & CONFIGURAÇÃO (FIREBASE FIRESTORE)
  // ========================================================

  async getVendedores(): Promise<string[]> {
    try {
      const res = await fetch('/api/vendedores');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        return await res.json();
      }
    } catch {}
    return DEFAULT_VENDEDORES;
  },

  async addVendedor(name: string): Promise<string[]> {
    const list = await firebaseService.addVendedor(name);

    fetch('/api/vendedores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    }).catch(() => {});

    return list;
  },

  async removeVendedor(name: string): Promise<string[]> {
    const list = await firebaseService.removeVendedor(name);

    fetch(`/api/vendedores/${encodeURIComponent(name)}`, {
      method: 'DELETE'
    }).catch(() => {});

    return list;
  },

  async updateWhatsAppConfig(config: Partial<WhatsAppConfig>): Promise<WhatsAppConfig> {
    const updated = await firebaseService.updateWhatsAppConfig(config);

    fetch('/api/config/whatsapp', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    }).catch(() => {});

    return updated;
  },

  async getSecurityConfig(): Promise<SecurityConfig> {
    return await firebaseService.getSecurityConfig();
  },

  async updateSecurityConfig(config: Partial<SecurityConfig>): Promise<SecurityConfig> {
    return await firebaseService.updateSecurityConfig(config);
  },

  async createAdminAuthChallenge(): Promise<AdminAuthChallenge> {
    return await firebaseService.createAdminAuthChallenge();
  },

  async verifyAdminAuthCode(requestId: string, inputCode: string, fallbackCode?: string): Promise<boolean> {
    return await firebaseService.verifyAdminAuthCode(requestId, inputCode, fallbackCode);
  }
};
