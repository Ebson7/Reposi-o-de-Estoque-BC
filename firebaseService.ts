import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  where,
  writeBatch,
  serverTimestamp,
  Unsubscribe
} from 'firebase/firestore';
import { db } from './firebase';
import { StockRequest, WhatsAppConfig, SecurityConfig, CatalogMeta, CreateOrderPayload, Product, UnitType, RequestType, RequestStatus, AdminAuthChallenge } from './types';

export const DEFAULT_VENDEDORES = [
  "ADALTON LUIZ",
  "AIRTON DONIZETTI",
  "ANA CAMARGO",
  "ANA PAULA",
  "CARLOS ROSEIRO",
  "DOUGLAS PITELLI",
  "EDMILSON LEAL",
  "FERNANDO APARECIDO",
  "GUSTAVO PAULINO",
  "JOAO JOSE",
  "JOAO MANUEL",
  "LEONARDO APARECIDO",
  "LUIS ALEXANDRE",
  "MARCELO SANTOS",
  "MARCO AURELIO",
  "MARCO AURELIO MARTINS FILHO",
  "LEANDRO CAETANO MAFORT",
  "JURACI SEBASTIÃO DOS REIS",
  "VALDINEI DA SILVA PEREIRA",
  "LEANDRO DA SILVA GREGIO",
  "GIANDERSON SARTORE",
  "GIAN CARLO DELVAZ",
  "NIVALDO NEVES",
  "ROSIMAR FREITAS",
  "ROZIMARA SOUZA",
  "TELMA CRISTINA",
  "WASHINGTON BELMIRO",
  "OUTRO"
];

export const DEFAULT_WHATSAPP_CONFIG: WhatsAppConfig = {
  enabled: true,
  phoneNumber: "5511986946245",
  mensagemPadrao: "Olá, segue nova solicitação de estoque para a Marsil Boracéia."
};

export const DEFAULT_SECURITY_CONFIG: SecurityConfig = {
  adminPassword: "@adminmarsil2026",
  userPassword: "@marsil2026",
  adminWhatsAppPhone: "5511986946245",
  requireWhatsAppOtpForAdmin: true
};

export const DEFAULT_CATALOG_META: CatalogMeta = {
  totalProducts: 0,
  lastUpdated: new Date().toISOString(),
  sourceName: "Catálogo Inicial Marsil Boracéia",
  itensComEstoqueMarsil: 0,
  itensComEstoqueBoraceia: 0,
  itensZerados: 0
};

/**
 * Remove recursivamente campos com valor 'undefined' para compatibilidade estrita com a API do Firestore
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return null as any;
  }
  if (Array.isArray(data)) {
    return data.map(item => sanitizeForFirestore(item)) as any;
  }
  if (typeof data === 'object') {
    if (data && data.constructor && (data.constructor.name === 'FieldValue' || data.constructor.name === 'Timestamp')) {
      return data;
    }
    const clean: any = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        clean[key] = sanitizeForFirestore(value);
      }
    }
    return clean;
  }
  return data;
}

export const firebaseService = {
  // ========================================================
  // 1. SOLICITAÇÕES E PEDIDOS EM TEMPO REAL (FIRESTORE)
  // ========================================================

  /**
   * Assina em tempo real a coleção de solicitações no Firebase Firestore.
   * Notifica instantaneamente todos os navegadores/dispositivos conectados.
   */
  subscribeToRequests(callback: (requests: StockRequest[]) => void): Unsubscribe {
    const colRef = collection(db, 'requests');
    const q = query(colRef);

    return onSnapshot(q, (snapshot) => {
      const items: StockRequest[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as any;
        items.push({
          id: docSnap.id,
          pedidoId: data.pedidoId || docSnap.id,
          pedidoNumero: data.pedidoNumero || `SOL-${docSnap.id.slice(-6).toUpperCase()}`,
          observacoesGeraisPedido: data.observacoesGeraisPedido || '',
          codigoCliente: data.codigoCliente || '',
          nomeCliente: data.nomeCliente || '',
          condicoesPagamento: data.condicoesPagamento || '',
          productId: data.productId || data.productCode || docSnap.id,
          productCode: data.productCode || '',
          productNovoCodigo: data.productNovoCodigo || '',
          productName: data.productName || '',
          productSabor: data.productSabor || '',
          productSituacao: data.productSituacao || 'NO',
          fornecedor: data.fornecedor || 'GERAL',
          unidade: (data.unidade as UnitType) || 'CX',
          quantidade: Number(data.quantidade) || 1,
          tipo: (data.tipo as RequestType) || 'Aposta na Venda',
          solicitante: data.solicitante || 'Não Identificado',
          dataSolicitacao: data.dataSolicitacao || new Date().toISOString(),
          status: (data.status as RequestStatus) || 'Pendente',
          observacoes: data.observacoes || '',
          respostaAdmin: data.respostaAdmin || '',
          isValidadeCurta: !!data.isValidadeCurta,
          estoqueMarsilMomento: typeof data.estoqueMarsilMomento === 'number' ? data.estoqueMarsilMomento : 0,
          estoqueBoraceiaMomento: typeof data.estoqueBoraceiaMomento === 'number' ? data.estoqueBoraceiaMomento : 0
        });
      });

      // Ordenar localmente por data desc
      items.sort((a, b) => new Date(b.dataSolicitacao).getTime() - new Date(a.dataSolicitacao).getTime());
      callback(items);
    }, (error) => {
      console.error('[Firebase] Erro ao escutar solicitações em tempo real:', error);
    });
  },

  /**
   * Cria uma solicitação individual no Firestore
   */
  async createRequest(reqData: Omit<StockRequest, 'id' | 'dataSolicitacao' | 'status'>): Promise<StockRequest> {
    const colRef = collection(db, 'requests');
    const docRef = doc(colRef);
    const id = docRef.id;
    const now = new Date().toISOString();
    const pedidoNumero = `SOL-${Math.floor(100000 + Math.random() * 900000)}`;

    const newRequest: StockRequest = {
      ...reqData,
      id,
      pedidoId: id,
      pedidoNumero,
      codigoCliente: reqData.codigoCliente || '',
      nomeCliente: reqData.nomeCliente || '',
      condicoesPagamento: reqData.condicoesPagamento || '',
      status: 'Pendente',
      dataSolicitacao: now,
      observacoes: reqData.observacoes || '',
      respostaAdmin: '',
      productSituacao: reqData.productSituacao || 'NO',
      productNovoCodigo: reqData.productNovoCodigo || '',
      productSabor: reqData.productSabor || '',
      fornecedor: reqData.fornecedor || 'GERAL',
      estoqueMarsilMomento: typeof reqData.estoqueMarsilMomento === 'number' ? reqData.estoqueMarsilMomento : 0,
      estoqueBoraceiaMomento: typeof reqData.estoqueBoraceiaMomento === 'number' ? reqData.estoqueBoraceiaMomento : 0
    };

    await setDoc(docRef, sanitizeForFirestore({
      ...newRequest,
      serverTime: serverTimestamp()
    }));

    return newRequest;
  },

  /**
   * Cria um pedido com múltiplos itens de forma atômica no Firestore usando WriteBatch
   */
  async createOrder(payload: CreateOrderPayload): Promise<StockRequest[]> {
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    const pedidoId = `ped_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const pedidoNumero = payload.pedidoNumero || `${Math.floor(100000 + Math.random() * 900000)}`;

    const createdRequests: StockRequest[] = [];

    payload.items.forEach(item => {
      const docRef = doc(collection(db, 'requests'));
      const id = docRef.id;

      const fullItem: StockRequest = {
        id,
        pedidoId,
        pedidoNumero,
        observacoesGeraisPedido: payload.observacoesGerais || '',
        codigoCliente: payload.codigoCliente || '',
        nomeCliente: payload.nomeCliente || '',
        condicoesPagamento: payload.condicoesPagamento || '',
        productId: item.productId || item.productCode || id,
        productCode: item.productCode || '',
        productNovoCodigo: item.productNovoCodigo || '',
        productName: item.productName || '',
        productSabor: item.productSabor || '',
        productSituacao: item.productSituacao || 'NO',
        fornecedor: item.fornecedor || 'GERAL',
        unidade: item.unidade || 'CX',
        quantidade: Number(item.quantidade) || 1,
        tipo: item.tipo || payload.tipoGeral || 'Aposta na Venda',
        solicitante: payload.solicitante || 'Não Identificado',
        dataSolicitacao: now,
        status: 'Pendente',
        observacoes: item.observacoes || payload.observacoesGerais || '',
        respostaAdmin: '',
        isValidadeCurta: !!item.isValidadeCurta,
        estoqueMarsilMomento: typeof item.estoqueMarsilMomento === 'number' ? item.estoqueMarsilMomento : 0,
        estoqueBoraceiaMomento: typeof item.estoqueBoraceiaMomento === 'number' ? item.estoqueBoraceiaMomento : 0
      };

      createdRequests.push(fullItem);
      batch.set(docRef, sanitizeForFirestore({
        ...fullItem,
        serverTime: serverTimestamp()
      }));
    });

    await batch.commit();
    return createdRequests;
  },

  /**
   * Atualiza o status de uma solicitação individual no Firestore
   */
  async updateRequestStatus(id: string, status: RequestStatus, respostaAdmin?: string): Promise<void> {
    const docRef = doc(db, 'requests', id);
    const updateData: any = { status };
    if (respostaAdmin !== undefined) {
      updateData.respostaAdmin = respostaAdmin;
    }
    await updateDoc(docRef, updateData);
  },

  /**
   * Atualiza o status de todos os itens de um pedido agrupado no Firestore
   */
  async updateOrderStatus(pedidoId: string, status: RequestStatus, respostaAdmin?: string): Promise<void> {
    const colRef = collection(db, 'requests');
    const q = query(colRef, where('pedidoId', '==', pedidoId));
    const snapshot = await getDocs(q);

    const batch = writeBatch(db);
    let count = 0;

    snapshot.forEach(docSnap => {
      const updateData: any = { status };
      if (respostaAdmin !== undefined) {
        updateData.respostaAdmin = respostaAdmin;
      }
      batch.update(docSnap.ref, updateData);
      count++;
    });

    // Se nenhum encontrado com pedidoId, tentar por id direto
    if (count === 0) {
      const singleDocRef = doc(db, 'requests', pedidoId);
      const singleSnap = await getDoc(singleDocRef);
      if (singleSnap.exists()) {
        const updateData: any = { status };
        if (respostaAdmin !== undefined) {
          updateData.respostaAdmin = respostaAdmin;
        }
        batch.update(singleDocRef, updateData);
      }
    }

    await batch.commit();
  },

  /**
   * Exclui uma solicitação individual do Firestore
   */
  async deleteRequest(id: string): Promise<void> {
    await deleteDoc(doc(db, 'requests', id));
  },

  /**
   * Exclui todos os itens de um pedido no Firestore
   */
  async deleteOrder(pedidoId: string): Promise<void> {
    const colRef = collection(db, 'requests');
    const q = query(colRef, where('pedidoId', '==', pedidoId));
    const snapshot = await getDocs(q);

    const batch = writeBatch(db);
    snapshot.forEach(docSnap => {
      batch.delete(docSnap.ref);
    });

    const singleDocRef = doc(db, 'requests', pedidoId);
    batch.delete(singleDocRef);

    await batch.commit();
  },

  /**
   * Limpa todas as solicitações do Firestore
   */
  async clearAllRequests(): Promise<void> {
    const colRef = collection(db, 'requests');
    const snapshot = await getDocs(colRef);
    const batch = writeBatch(db);
    snapshot.forEach(docSnap => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
  },

  // ========================================================
  // 2. CONFIGURAÇÕES & VENDEDORES (FIRESTORE)
  // ========================================================

  /**
   * Assina em tempo real a lista de vendedores no Firestore
   */
  subscribeToVendedores(callback: (vendedores: string[]) => void): Unsubscribe {
    const docRef = doc(db, 'config', 'vendedores');

    return onSnapshot(docRef, async (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (Array.isArray(data.lista) && data.lista.length > 0) {
          callback(data.lista);
          return;
        }
      }
      try {
        await setDoc(docRef, { lista: DEFAULT_VENDEDORES }, { merge: true });
      } catch (err) {
        console.warn('[Firebase] Não foi possível gravar lista inicial de vendedores:', err);
      }
      callback(DEFAULT_VENDEDORES);
    }, (error) => {
      console.error('[Firebase] Erro ao escutar vendedores:', error);
      callback(DEFAULT_VENDEDORES);
    });
  },

  async addVendedor(name: string): Promise<string[]> {
    const docRef = doc(db, 'config', 'vendedores');
    const snap = await getDoc(docRef);
    let list: string[] = snap.exists() && Array.isArray(snap.data().lista) 
      ? snap.data().lista 
      : [...DEFAULT_VENDEDORES];

    const clean = name.trim().toUpperCase();
    if (!list.includes(clean)) {
      list.push(clean);
      list.sort((a, b) => a.localeCompare(b));
      await setDoc(docRef, { lista: list }, { merge: true });
    }
    return list;
  },

  async removeVendedor(name: string): Promise<string[]> {
    const docRef = doc(db, 'config', 'vendedores');
    const snap = await getDoc(docRef);
    let list: string[] = snap.exists() && Array.isArray(snap.data().lista) 
      ? snap.data().lista 
      : [...DEFAULT_VENDEDORES];

    const clean = name.trim().toUpperCase();
    list = list.filter(v => v !== clean);
    await setDoc(docRef, { lista: list }, { merge: true });
    return list;
  },

  /**
   * Assina em tempo real as configurações do WhatsApp
   */
  subscribeToWhatsAppConfig(callback: (cfg: WhatsAppConfig) => void): Unsubscribe {
    const docRef = doc(db, 'config', 'whatsapp');

    return onSnapshot(docRef, async (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as WhatsAppConfig;
        const validPhone = (data.phoneNumber && data.phoneNumber !== '5511999999999')
          ? data.phoneNumber
          : DEFAULT_WHATSAPP_CONFIG.phoneNumber;
        callback({
          ...data,
          phoneNumber: validPhone
        });
      } else {
        try {
          await setDoc(docRef, DEFAULT_WHATSAPP_CONFIG, { merge: true });
        } catch {}
        callback(DEFAULT_WHATSAPP_CONFIG);
      }
    }, (error) => {
      console.error('[Firebase] Erro ao escutar config WhatsApp:', error);
      callback(DEFAULT_WHATSAPP_CONFIG);
    });
  },

  async updateWhatsAppConfig(cfg: Partial<WhatsAppConfig>): Promise<WhatsAppConfig> {
    const docRef = doc(db, 'config', 'whatsapp');
    await setDoc(docRef, cfg, { merge: true });
    const snap = await getDoc(docRef);
    return snap.data() as WhatsAppConfig;
  },

  /**
   * Assina em tempo real metadados do catálogo no Firestore
   */
  subscribeToCatalogMeta(callback: (meta: CatalogMeta) => void): Unsubscribe {
    const docRef = doc(db, 'config', 'catalogMeta');

    return onSnapshot(docRef, (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data() as CatalogMeta);
      }
    }, (error) => {
      console.error('[Firebase] Erro ao escutar meta do catálogo:', error);
    });
  },

  async updateCatalogMeta(meta: Partial<CatalogMeta>): Promise<void> {
    const docRef = doc(db, 'config', 'catalogMeta');
    await setDoc(docRef, meta, { merge: true });
  },

  async getCatalogMeta(): Promise<CatalogMeta> {
    try {
      const docRef = doc(db, 'config', 'catalogMeta');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        return snap.data() as CatalogMeta;
      }
    } catch (err) {
      console.warn('[Firebase] Erro ao buscar meta do catálogo:', err);
    }
    return DEFAULT_CATALOG_META;
  },

  /**
   * Assina em tempo real as configurações de senhas (Usuário & Administrador)
   */
  subscribeToSecurityConfig(callback: (cfg: SecurityConfig) => void): Unsubscribe {
    const docRef = doc(db, 'config', 'security');

    return onSnapshot(docRef, async (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        const adminPass = (data.adminPassword && data.adminPassword !== '123') 
          ? data.adminPassword 
          : DEFAULT_SECURITY_CONFIG.adminPassword;
        const userPass = (data.userPassword && data.userPassword !== '1234') 
          ? data.userPassword 
          : DEFAULT_SECURITY_CONFIG.userPassword;
        const adminPhone = (data.adminWhatsAppPhone && data.adminWhatsAppPhone !== '5511999999999')
          ? data.adminWhatsAppPhone
          : DEFAULT_SECURITY_CONFIG.adminWhatsAppPhone;

        // Se no Firestore ainda estiver gravado os padrões antigos '123' ou '1234' ou placeholder, atualiza no banco
        if (data.adminPassword === '123' || data.userPassword === '1234' || data.adminWhatsAppPhone === '5511999999999') {
          try {
            await setDoc(docRef, { 
              adminPassword: adminPass, 
              userPassword: userPass, 
              adminWhatsAppPhone: adminPhone,
              requireWhatsAppOtpForAdmin: true,
              updatedAt: new Date().toISOString() 
            }, { merge: true });
          } catch {}
        }

        callback({
          adminPassword: adminPass,
          userPassword: userPass,
          adminWhatsAppPhone: adminPhone,
          requireWhatsAppOtpForAdmin: data.requireWhatsAppOtpForAdmin !== undefined ? data.requireWhatsAppOtpForAdmin : true,
          updatedAt: data.updatedAt
        });
      } else {
        try {
          await setDoc(docRef, DEFAULT_SECURITY_CONFIG, { merge: true });
        } catch {}
        callback(DEFAULT_SECURITY_CONFIG);
      }
    }, (error) => {
      console.error('[Firebase] Erro ao escutar senhas no Firestore:', error);
      callback(DEFAULT_SECURITY_CONFIG);
    });
  },

  async updateSecurityConfig(cfg: Partial<SecurityConfig>): Promise<SecurityConfig> {
    const docRef = doc(db, 'config', 'security');
    const updateData = {
      ...cfg,
      updatedAt: new Date().toISOString()
    };
    await setDoc(docRef, sanitizeForFirestore(updateData), { merge: true });
    const snap = await getDoc(docRef);
    const data = snap.exists() ? snap.data() : {};
    return {
      adminPassword: data.adminPassword || DEFAULT_SECURITY_CONFIG.adminPassword,
      userPassword: data.userPassword || DEFAULT_SECURITY_CONFIG.userPassword,
      adminWhatsAppPhone: data.adminWhatsAppPhone || DEFAULT_SECURITY_CONFIG.adminWhatsAppPhone,
      requireWhatsAppOtpForAdmin: data.requireWhatsAppOtpForAdmin !== undefined ? data.requireWhatsAppOtpForAdmin : true,
      updatedAt: data.updatedAt
    };
  },

  async getSecurityConfig(): Promise<SecurityConfig> {
    try {
      const docRef = doc(db, 'config', 'security');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        const adminPass = (data.adminPassword && data.adminPassword !== '123') 
          ? data.adminPassword 
          : DEFAULT_SECURITY_CONFIG.adminPassword;
        const userPass = (data.userPassword && data.userPassword !== '1234') 
          ? data.userPassword 
          : DEFAULT_SECURITY_CONFIG.userPassword;
        const adminPhone = (data.adminWhatsAppPhone && data.adminWhatsAppPhone !== '5511999999999')
          ? data.adminWhatsAppPhone
          : DEFAULT_SECURITY_CONFIG.adminWhatsAppPhone;
        return {
          adminPassword: adminPass,
          userPassword: userPass,
          adminWhatsAppPhone: adminPhone,
          requireWhatsAppOtpForAdmin: data.requireWhatsAppOtpForAdmin !== undefined ? data.requireWhatsAppOtpForAdmin : true,
          updatedAt: data.updatedAt
        };
      } else {
        try {
          await setDoc(docRef, DEFAULT_SECURITY_CONFIG, { merge: true });
        } catch {}
      }
    } catch {}
    return DEFAULT_SECURITY_CONFIG;
  },

  // ========================================================
  // 2.1. AUTORIZAÇÃO DE ADMIN EM 2 ETAPAS VIA WHATSAPP (OTP)
  // ========================================================

  async createAdminAuthChallenge(): Promise<AdminAuthChallenge> {
    const randomCode = Math.floor(100000 + Math.random() * 900000).toString();
    const requestId = `ADM-${Math.floor(1000 + Math.random() * 9000)}`;
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutos
    const challenge: AdminAuthChallenge = {
      requestId,
      code: randomCode,
      createdAt: new Date().toISOString(),
      expiresAt,
      status: 'pending'
    };

    try {
      const docRef = doc(db, 'admin_authorizations', requestId);
      await setDoc(docRef, sanitizeForFirestore(challenge));
    } catch (err) {
      console.warn('[Firebase] Não foi possível gravar challenge no Firestore, operando localmente:', err);
    }

    return challenge;
  },

  async verifyAdminAuthCode(requestId: string, inputCode: string, fallbackCode?: string): Promise<boolean> {
    const cleanInput = inputCode.trim().replace(/\D/g, '');
    if (!cleanInput || cleanInput.length !== 6) return false;

    // Se fornecido fallbackCode (em memória da sessão), compara diretamente
    if (fallbackCode && cleanInput === fallbackCode.trim().replace(/\D/g, '')) {
      try {
        const docRef = doc(db, 'admin_authorizations', requestId);
        await updateDoc(docRef, { status: 'approved', approvedAt: new Date().toISOString() });
      } catch {}
      return true;
    }

    try {
      const docRef = doc(db, 'admin_authorizations', requestId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        if (data.status === 'approved') return false; // Já utilizado
        if (data.expiresAt && Date.now() > data.expiresAt) return false; // Expirado
        if (data.code && data.code.trim().replace(/\D/g, '') === cleanInput) {
          await updateDoc(docRef, { status: 'approved', approvedAt: new Date().toISOString() });
          return true;
        }
      }
    } catch (err) {
      console.warn('[Firebase] Falha na verificação remota do código admin:', err);
    }

    return false;
  },

  // ========================================================
  // 3. PERSISTÊNCIA DO CATÁLOGO DE PRODUTOS NO FIRESTORE
  // ========================================================

  async saveProductsToFirestore(products: Product[], meta: CatalogMeta): Promise<void> {
    try {
      console.log(`[Firebase] Iniciando persistência ultrarrápida de ${products.length} produtos no Firestore...`);
      const nowIso = meta.lastUpdated || new Date().toISOString();

      // Chunk size otimizado de 400 produtos por documento
      const CHUNK_SIZE = 400;
      const totalChunks = Math.ceil(products.length / CHUNK_SIZE);

      // Busca meta anterior de chunks para remover sobras se houver redução de chunks
      let previousTotalChunks = 0;
      try {
        const prevMetaRef = doc(db, 'config', 'chunks_meta');
        const prevSnap = await getDoc(prevMetaRef);
        if (prevSnap.exists()) {
          previousTotalChunks = Number(prevSnap.data().totalChunks) || 0;
        }
      } catch {}

      const batch = writeBatch(db);

      // 1. Atualiza metadados do catálogo
      const metaDocRef = doc(db, 'config', 'catalogMeta');
      batch.set(metaDocRef, sanitizeForFirestore({
        ...meta,
        lastUpdated: nowIso
      }), { merge: true });

      // 2. Atualiza resumo de chunks
      const metaChunksRef = doc(db, 'config', 'chunks_meta');
      batch.set(metaChunksRef, sanitizeForFirestore({
        totalChunks,
        totalProducts: products.length,
        updatedAt: nowIso
      }), { merge: true });

      // 3. Grava cada chunk compacto
      for (let c = 0; c < totalChunks; c++) {
        const slice = products.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
        const chunkDocRef = doc(db, 'catalog_chunks', `chunk_${c}`);
        batch.set(chunkDocRef, sanitizeForFirestore({ 
          items: slice, 
          index: c, 
          count: slice.length,
          updatedAt: nowIso
        }));
      }

      // 4. Se a planilha anterior tinha mais chunks, exclui os excedentes para evitar dados fantasmas
      if (previousTotalChunks > totalChunks) {
        for (let c = totalChunks; c < previousTotalChunks; c++) {
          const obsoleteDocRef = doc(db, 'catalog_chunks', `chunk_${c}`);
          batch.delete(obsoleteDocRef);
        }
      }

      await batch.commit();
      console.log(`[Firebase] ✅ ${products.length} produtos persistidos com sucesso em ${totalChunks} chunks no Firestore em menos de 1 segundo!`);
    } catch (err) {
      console.error('[Firebase] Erro ao persistir produtos no Firestore:', err);
      throw err;
    }
  },

  async getProductsFromFirestore(): Promise<Product[]> {
    try {
      // 1. Lê metadados de chunks para saber a quantidade exata
      let targetChunks = 0;
      try {
        const metaChunksRef = doc(db, 'config', 'chunks_meta');
        const metaSnap = await getDoc(metaChunksRef);
        if (metaSnap.exists()) {
          targetChunks = Number(metaSnap.data().totalChunks) || 0;
        }
      } catch {}

      const chunksColRef = collection(db, 'catalog_chunks');
      const chunksSnap = await getDocs(chunksColRef);

      if (!chunksSnap.empty) {
        // Ordena por índice e filtra apenas até targetChunks (se definido) para evitar chunks órfãos
        let validDocs = chunksSnap.docs;
        if (targetChunks > 0) {
          validDocs = validDocs.filter(d => {
            const idx = d.data().index;
            return typeof idx === 'number' && idx < targetChunks;
          });
        }

        const sortedDocs = validDocs.sort((a, b) => {
          const idxA = a.data().index ?? 0;
          const idxB = b.data().index ?? 0;
          return idxA - idxB;
        });

        const allItems: Product[] = [];
        sortedDocs.forEach(d => {
          const data = d.data();
          if (Array.isArray(data.items)) {
            allItems.push(...data.items);
          }
        });

        if (allItems.length > 0) {
          return allItems;
        }
      }

      // 2. Fallback caso não haja chunks
      const colRef = collection(db, 'products');
      const snapshot = await getDocs(colRef);
      const list: Product[] = [];
      snapshot.forEach(docSnap => {
        list.push(docSnap.data() as Product);
      });
      return list;
    } catch (err) {
      console.error('[Firebase] Erro ao carregar produtos do Firestore:', err);
      return [];
    }
  }
};
