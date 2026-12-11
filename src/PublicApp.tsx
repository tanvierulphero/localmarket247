import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { CatalogProduct, Customer, Document, BusinessSettings } from './types';
import { DEFAULT_SETTINGS, INITIAL_CATALOG_PRODUCTS } from './initialData';
import PublicCatalog from './components/PublicCatalog';
import {
  apiGetCatalogProducts,
  apiGetCustomers,
  apiSaveCustomer,
  apiGetDocuments,
  apiSaveDocument,
  apiGetSettings,
} from './lib/api';

export default function PublicApp() {
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>(INITIAL_CATALOG_PRODUCTS);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);

  const loadPublicData = async () => {
    try {
      const [catProds, setts, custs, docs] = await Promise.all([
        apiGetCatalogProducts().catch(() => []),
        apiGetSettings().catch(() => DEFAULT_SETTINGS),
        apiGetCustomers().catch(() => []),
        apiGetDocuments().catch(() => []),
      ]);

      if (Array.isArray(catProds) && catProds.length > 0) {
        setCatalogProducts(catProds);
      }
      if (setts) {
        setSettings(setts);
      }
      if (Array.isArray(custs)) {
        setCustomers(custs);
      }
      if (Array.isArray(docs)) {
        setDocuments(docs);
      }
    } catch (e) {
      console.error('Public catalog load warning:', e);
    }
  };

  useEffect(() => {
    loadPublicData();

    let socket: any = null;
    try {
      socket = io();
      socket.on('db_change', (change: any) => {
        if (change.entity === 'catalog_products') {
          apiGetCatalogProducts()
            .then((cp) => {
              if (Array.isArray(cp) && cp.length > 0) setCatalogProducts(cp);
            })
            .catch(() => {});
        } else if (change.entity === 'settings') {
          apiGetSettings()
            .then((s) => {
              if (s) setSettings(s);
            })
            .catch(() => {});
        } else if (change.entity === 'database') {
          loadPublicData();
        }
      });
    } catch {
      // Socket not available on static PHP hosting
    }

    const onWindowFocus = () => {
      loadPublicData();
    };
    window.addEventListener('focus', onWindowFocus);

    return () => {
      window.removeEventListener('focus', onWindowFocus);
      if (socket) socket.disconnect();
    };
  }, []);

  // Dynamically synchronize browser tab favicon with settings
  useEffect(() => {
    const iconUrl = settings?.faviconUrl || '/favicon.svg';
    const link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (link) {
      link.href = iconUrl;
    }
  }, [settings?.faviconUrl]);

  const handleSaveCustomer = async (c: Customer) => {
    setCustomers((prev) => {
      const exists = prev.some((cust) => cust.id === c.id);
      return exists ? prev.map((cust) => (cust.id === c.id ? c : cust)) : [c, ...prev];
    });
    try {
      await apiSaveCustomer(c);
    } catch (e) {
      console.warn('Public customer save warning:', e);
    }
  };

  const handleSaveDocument = async (doc: Document) => {
    setDocuments((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      return exists ? prev.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...prev];
    });
    try {
      await apiSaveDocument(doc);
    } catch (e) {
      console.warn('Public quotation save warning:', e);
    }
  };

  return (
    <div className="font-sans antialiased text-slate-800 bg-slate-50 min-h-screen">
      <PublicCatalog
        catalogProducts={catalogProducts}
        customers={customers}
        documents={documents}
        settings={settings}
        onSaveDocument={handleSaveDocument}
        onSaveCustomer={handleSaveCustomer}
      />
    </div>
  );
}
