import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { Product, CatalogProduct, Customer, Document, BusinessSettings, DocumentType, StaffUser, PermissionKey, FieldDispatch, Supplier, Purchase, SalesReturn, Expense } from './types';
import { 
  DEFAULT_SETTINGS, 
  INITIAL_STAFF_USERS,
  INITIAL_CATALOG_PRODUCTS
} from './initialData';

import { generateNextDocNumber } from './lib/documentNumber';

// Component imports
import PublicCatalogManager from './components/PublicCatalogManager';
import AdminLogin from './components/AdminLogin';
import PrintDocument from './components/PrintDocument';
import DashboardOverview from './components/DashboardOverview';
import InventoryManager from './components/InventoryManager';
import PurchasesView from './components/PurchasesView';
import DocumentCreator from './components/DocumentCreator';
import DocumentList from './components/DocumentList';
import ReportsHub from './components/ReportsHub';
import DueLedger from './components/DueLedger';
import ExpenseManager from './components/ExpenseManager';
import OwnerDrawManager from './components/OwnerDrawManager';
import StaffManagement from './components/StaffManagement';
import FieldDispatchManager from './components/FieldDispatchManager';
import CompanyProfileManager from './components/CompanyProfileManager';
import CustomerList from './components/CustomerList';
import SqlExportModal from './components/SqlExportModal';
import ErrorBoundary from './components/ErrorBoundary';

import { 
  BarChart3, 
  ShoppingCart, 
  FileSpreadsheet, 
  Globe, 
  FileText, 
  Sliders, 
  Save, 
  ShieldCheck, 
  UserCheck, 
  Trash2, 
  RotateCcw, 
  Database, 
  FolderLock, 
  Zap, 
  Truck, 
  Building2,
  Users,
  LogOut,
  Activity,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Server,
  HardDrive,
  Wallet,
  X,
  Upload,
  Image as ImageIcon,
  Sparkles,
  Eye,
  Layers,
  PenTool
} from 'lucide-react';
import { 
  apiGetCatalogProducts,
  apiSaveCatalogProduct,
  apiDeleteCatalogProduct,
  apiGetProducts,
  apiSaveProduct,
  apiDeleteProduct,
  apiGetCustomers,
  apiSaveCustomer,
  apiDeleteCustomer,
  apiGetDocuments,
  apiSaveDocument,
  apiDeleteDocument,
  apiGetStaff,
  apiSaveStaff,
  apiDeleteStaff,
  apiGetSettings,
  apiSaveSettings,
  apiUploadImage,
  readFileAsDataUrl,
  apiGetFieldDispatches,
  apiSaveFieldDispatch,
  apiDeleteFieldDispatch,
  apiGetSuppliers,
  apiSaveSupplier,
  apiDeleteSupplier,
  apiGetPurchases,
  apiSavePurchase,
  apiDeletePurchase,
  apiGetReturns,
  apiSaveReturn,
  apiDeleteReturn,
  apiGetExpenses,
  apiSaveExpense,
  apiDeleteExpense,
  apiClearDatabase,
  apiSeedDemoData,
  apiCheckDatabaseHealth,
  DbHealthResult
} from './lib/api';
import Logo from './components/Logo';

export default function App() {
  // Authentication & Layout Views ("login" | "dashboard" - served via admin.html)
  const [currentView, setCurrentView] = useState<'login' | 'dashboard'>(() => {
    try {
      if (sessionStorage.getItem('jm_admin_authenticated') === 'true' && localStorage.getItem('jm_current_user')) {
        return 'dashboard';
      }
    } catch {}
    return 'login';
  });
  const [activeTab, setActiveTab] = useState<string>('overview'); // "overview", "inventory", "docs", "reports", "due_ledger", "staff_management", "settings"

  // Staff Sub-Accounts & Current Active User
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>(INITIAL_STAFF_USERS);
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(() => {
    try {
      if (sessionStorage.getItem('jm_admin_authenticated') === 'true') {
        const saved = localStorage.getItem('jm_current_user');
        if (saved) return JSON.parse(saved);
      }
    } catch {}
    return null;
  });
  const isAdmin = !currentUser || currentUser?.role === 'ADMIN';

  // Core Database lists
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>(INITIAL_CATALOG_PRODUCTS);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [dispatches, setDispatches] = useState<FieldDispatch[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [salesReturns, setSalesReturns] = useState<SalesReturn[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);

  // Focus workflows
  const [viewingDocument, setViewingDocument] = useState<Document | null>(null);
  const [editingDocument, setEditingDocument] = useState<Document | null>(null);
  const [isCreatingDoc, setIsCreatingDoc] = useState<DocumentType | null>(null);
  const [isSqlModalOpen, setIsSqlModalOpen] = useState(false);

  // Temporary Settings Edit Form State
  const [settingsForm, setSettingsForm] = useState<BusinessSettings>(DEFAULT_SETTINGS);
  const [settingsSavedFeedback, setSettingsSavedFeedback] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingPublicLogo, setIsUploadingPublicLogo] = useState(false);
  const [isUploadingWatermark, setIsUploadingWatermark] = useState(false);
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);
  const [isUploadingChallanSignature, setIsUploadingChallanSignature] = useState(false);
  const [brandingPreviewMode, setBrandingPreviewMode] = useState<'public' | 'document'>('public');

  // Explicit input refs for 100% reliable click triggers across all browsers & iframes
  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const publicLogoFileInputRef = useRef<HTMLInputElement>(null);
  const watermarkFileInputRef = useRef<HTMLInputElement>(null);
  const faviconFileInputRef = useRef<HTMLInputElement>(null);
  const challanSignatureFileInputRef = useRef<HTMLInputElement>(null);

  // Logo & Watermark & Favicon File Upload Handlers (Uploads strictly to cPanel Server)
  const handleLogoFileUpload = async (file: File) => {
    setIsUploadingLogo(true);
    try {
      // 1. Upload exclusively to server
      const res = await apiUploadImage(file);
      const serverUrl = (res?.url || '').trim();
      if (!serverUrl) {
        throw new Error('No valid file path returned from the server.');
      }

      // 2. Persist to database/settings
      const updated = { ...settings, ...settingsForm, logoUrl: serverUrl };
      setSettingsForm(updated);
      setSettings(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, logoUrl: serverUrl });
        setSettingsForm({ ...saved, logoUrl: serverUrl });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to upload logo to server:', err);
      alert('Failed to upload company logo: ' + (err?.message || 'Upload error'));
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handlePublicLogoFileUpload = async (file: File) => {
    setIsUploadingPublicLogo(true);
    try {
      // 1. Upload exclusively to server disk
      const res = await apiUploadImage(file);
      const serverUrl = (res?.url || '').trim();
      if (!serverUrl) {
        throw new Error('No valid file path returned from the server.');
      }

      // 2. Persist server URL to database
      const updated = { ...settings, ...settingsForm, publicLogoUrl: serverUrl };
      setSettingsForm(updated);
      setSettings(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, publicLogoUrl: serverUrl });
        setSettingsForm({ ...saved, publicLogoUrl: serverUrl });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to upload public logo:', err);
      alert('Failed to upload public logo: ' + (err?.message || 'Upload error'));
    } finally {
      setIsUploadingPublicLogo(false);
    }
  };

  const handleSavePublicLogoOnly = async () => {
    try {
      const finalUrl = (settingsForm.publicLogoUrl || '').trim();
      const updated = { ...settings, ...settingsForm, publicLogoUrl: finalUrl };
      setSettings(updated);
      setSettingsForm(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, publicLogoUrl: finalUrl });
        setSettingsForm({ ...saved, publicLogoUrl: finalUrl });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to save public logo:', err);
      alert('Failed to save public logo: ' + (err?.message || 'Error saving settings'));
    }
  };

  const handleWatermarkFileUpload = async (file: File) => {
    setIsUploadingWatermark(true);
    try {
      const res = await apiUploadImage(file);
      const serverUrl = (res?.url || '').trim();
      if (!serverUrl) {
        throw new Error('No valid file path returned from the server.');
      }

      const updated = { ...settings, ...settingsForm, watermarkUrl: serverUrl, showWatermark: 1 };
      setSettingsForm(updated);
      setSettings(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, watermarkUrl: serverUrl, showWatermark: 1 });
        setSettingsForm({ ...saved, watermarkUrl: serverUrl, showWatermark: 1 });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to upload watermark:', err);
      alert('Failed to upload watermark: ' + (err?.message || 'Upload error'));
    } finally {
      setIsUploadingWatermark(false);
    }
  };


  const handleFaviconFileUpload = async (file: File) => {
    setIsUploadingFavicon(true);
    try {
      const uploadFile = file.name.toLowerCase().includes('favicon')
        ? file
        : new File([file], `favicon_${file.name}`, { type: file.type });
      const res = await apiUploadImage(uploadFile);
      const serverUrl = (res?.url || '').trim();
      if (!serverUrl) {
        throw new Error('No valid file path returned from the server.');
      }

      const updated = { ...settings, ...settingsForm, faviconUrl: serverUrl };
      setSettingsForm(updated);
      setSettings(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, faviconUrl: serverUrl });
        setSettingsForm({ ...saved, faviconUrl: serverUrl });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to upload favicon:', err);
      alert('Failed to upload favicon to cPanel: ' + (err?.message || 'Upload error'));
    } finally {
      setIsUploadingFavicon(false);
    }
  };

  const handleClearFavicon = async () => {
    try {
      const updated = { ...settings, ...settingsForm, faviconUrl: '' };
      setSettingsForm(updated);
      setSettings(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, faviconUrl: '' });
        setSettingsForm({ ...saved, faviconUrl: '' });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to reset favicon:', err);
      alert('Failed to reset favicon: ' + (err?.message || 'Save error'));
    }
  };

  const handleChallanSignatureFileUpload = async (file: File) => {
    setIsUploadingChallanSignature(true);
    try {
      const res = await apiUploadImage(file);
      const serverUrl = (res?.url || '').trim();
      if (!serverUrl) {
        throw new Error('No valid file path returned from the server.');
      }

      const updated = { ...settings, ...settingsForm, challanSignatureUrl: serverUrl };
      setSettingsForm(updated);
      setSettings(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, challanSignatureUrl: serverUrl });
        setSettingsForm({ ...saved, challanSignatureUrl: serverUrl });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to upload Challan signature icon:', err);
      alert('Failed to upload Challan signature icon: ' + (err?.message || 'Upload error'));
    } finally {
      setIsUploadingChallanSignature(false);
    }
  };

  const handleClearChallanSignature = async () => {
    try {
      const updated = { ...settings, ...settingsForm, challanSignatureUrl: '' };
      setSettingsForm(updated);
      setSettings(updated);
      const saved = await apiSaveSettings(updated);
      if (saved) {
        setSettings({ ...saved, challanSignatureUrl: '' });
        setSettingsForm({ ...saved, challanSignatureUrl: '' });
      }
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 4000);
    } catch (err: any) {
      console.error('Failed to remove Challan signature icon:', err);
      alert('Failed to remove Challan signature icon: ' + (err?.message || 'Save error'));
    }
  };

  // Database Diagnostics & Health Check State
  const [isDbHealthModalOpen, setIsDbHealthModalOpen] = useState(false);
  const [dbHealthData, setDbHealthData] = useState<DbHealthResult | null>(null);
  const [isCheckingDb, setIsCheckingDb] = useState(false);

  const handleCheckDatabase = async () => {
    setIsCheckingDb(true);
    setIsDbHealthModalOpen(true);
    try {
      const res = await apiCheckDatabaseHealth();
      setDbHealthData(res);
    } catch (err: any) {
      setDbHealthData({
        status: 'error',
        database: 'Database',
        connected: false,
        error: err.message || 'Check failed',
        timestamp: new Date().toISOString()
      });
    } finally {
      setIsCheckingDb(false);
    }
  };

  // Helper: Permission check
  const hasPermission = (perm: PermissionKey) => {
    if (!currentUser) return false;
    if (currentUser.role === 'ADMIN') return true;
    return currentUser.permissions.includes(perm);
  };

  // Helper: Sanitize document to guarantee total, paidAmount, and dueAmount follow strict accounting rules
  const sanitizeDoc = (doc: Document): Document => {
    if (!doc) return doc;
    const total = Math.max(0, Number(doc.total) || 0);
    let paid = typeof doc.paidAmount === 'number' && !isNaN(doc.paidAmount)
      ? Math.max(0, doc.paidAmount)
      : (doc.status === 'Paid' ? total : 0);
    
    let due = Math.max(0, total - paid);
    let status = doc.status || 'Unpaid';

    if (due === 0 && total >= 0) {
      status = 'Paid';
    } else if (paid > 0 && due > 0) {
      status = 'Partially Paid';
    } else if (paid === 0 && due > 0 && status === 'Paid') {
      status = 'Unpaid';
    }

    if (doc.type === 'CHALLAN' && status !== 'Paid' && (!doc.paidAmount || Number(doc.paidAmount) === 0)) {
      due = 0;
    }

    return {
      ...doc,
      total,
      paidAmount: paid,
      dueAmount: due,
      status
    };
  };

  // Fetch all data from Cloud SQL Database on load
  const loadCloudSqlData = async () => {
    try {
      const [prods, catProds, custs, docs, staff, setts, disps, sups, purs, rets, exps] = await Promise.all([
        apiGetProducts().catch(() => []),
        apiGetCatalogProducts().catch(() => []),
        apiGetCustomers().catch(() => []),
        apiGetDocuments().catch(() => []),
        apiGetStaff().catch(() => INITIAL_STAFF_USERS),
        apiGetSettings().catch(() => DEFAULT_SETTINGS),
        apiGetFieldDispatches().catch(() => []),
        apiGetSuppliers().catch(() => []),
        apiGetPurchases().catch(() => []),
        apiGetReturns().catch(() => []),
        apiGetExpenses().catch(() => []),
      ]);

      const safeProds = Array.isArray(prods) ? prods : [];
      setProducts(safeProds);

      if (Array.isArray(catProds) && catProds.length > 0) {
        setCatalogProducts(catProds);
      }

      const safeCusts = Array.isArray(custs) ? custs : [];
      setCustomers(safeCusts);

      const safeDocs = Array.isArray(docs) ? docs : [];
      setDocuments(safeDocs.map(sanitizeDoc));

      const safeDisps = Array.isArray(disps) ? disps : [];
      setDispatches(safeDisps);

      const safeSups = Array.isArray(sups) ? sups : [];
      setSuppliers(safeSups);

      const safePurs = Array.isArray(purs) ? purs : [];
      setPurchases(safePurs);

      const safeRets = Array.isArray(rets) ? rets : [];
      setSalesReturns(safeRets);

      const safeExps = Array.isArray(exps) ? exps : [];
      setExpenses(safeExps);

      setStaffUsers(staff && staff.length > 0 ? staff : INITIAL_STAFF_USERS);
      if (setts) {
        setSettings(setts);
        setSettingsForm(setts);
      }
    } catch (e) {
      console.error('Initial fetch warning:', e);
    }
  };

  useEffect(() => {
    loadCloudSqlData();

    // Establish Real-Time Socket Connection (if Node environment available)
    let socket: any = null;
    try {
      socket = io();
      socket.on('db_change', (change: any) => {
        if (change.entity === 'catalog_products') {
          apiGetCatalogProducts().then(cp => { if (Array.isArray(cp) && cp.length > 0) setCatalogProducts(cp); }).catch(() => {});
        } else if (change.entity === 'products') {
          apiGetProducts().then(setProducts).catch(() => {});
        } else if (change.entity === 'customers') {
          apiGetCustomers().then(setCustomers).catch(() => {});
        } else if (change.entity === 'documents') {
          apiGetDocuments().then(setDocuments).catch(() => {});
        } else if (change.entity === 'staff') {
          apiGetStaff().then(setStaffUsers).catch(() => {});
        } else if (change.entity === 'settings') {
          apiGetSettings().then(s => {
            if (s) {
              setSettings(s);
              setSettingsForm(s);
            }
          }).catch(() => {});
        } else if (change.entity === 'dispatches' || change.entity === 'field_dispatches') {
          apiGetFieldDispatches().then(setDispatches).catch(() => {});
        } else if (change.entity === 'suppliers') {
          apiGetSuppliers().then(setSuppliers).catch(() => {});
        } else if (change.entity === 'purchases') {
          apiGetPurchases().then(setPurchases).catch(() => {});
        } else if (change.entity === 'returns') {
          apiGetReturns().then(setSalesReturns).catch(() => {});
        } else if (change.entity === 'expenses') {
          apiGetExpenses().then(setExpenses).catch(() => {});
        } else if (change.entity === 'database') {
          loadCloudSqlData();
        }
      });
    } catch {
      // Socket not available on static PHP hosting
    }

    // Live Server Background Auto-Sync Polling (Every 6 seconds)
    // Ensures quotation requests submitted on mobile/other browsers instantly appear in Admin Panel!
    const pollTimer = setInterval(() => {
      apiGetDocuments().then(freshDocs => {
        if (Array.isArray(freshDocs) && freshDocs.length > 0) {
          setDocuments(freshDocs.map(sanitizeDoc));
        }
      }).catch(() => {});

      apiGetCustomers().then(freshCusts => {
        if (Array.isArray(freshCusts) && freshCusts.length > 0) {
          setCustomers(freshCusts);
        }
      }).catch(() => {});
    }, 6000);

    const onWindowFocus = () => {
      loadCloudSqlData();
    };
    window.addEventListener('focus', onWindowFocus);

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener('focus', onWindowFocus);
      if (socket) socket.disconnect();
    };
  }, []);

  // Dynamically synchronize browser tab favicon with settings
  useEffect(() => {
    const iconUrl = (settings?.faviconUrl || '').trim() || '/favicon.svg';
    const lower = iconUrl.toLowerCase().split('?')[0];
    const mimeType = lower.endsWith('.svg')
      ? 'image/svg+xml'
      : lower.endsWith('.ico')
      ? 'image/x-icon'
      : lower.endsWith('.webp')
      ? 'image/webp'
      : (lower.endsWith('.jpg') || lower.endsWith('.jpeg'))
      ? 'image/jpeg'
      : 'image/png';

    const iconLinks = document.querySelectorAll<HTMLLinkElement>(
      "link[rel~='icon'], link[rel='shortcut icon'], link[rel='apple-touch-icon']"
    );
    if (iconLinks.length > 0) {
      iconLinks.forEach((link) => {
        link.href = iconUrl;
        if (link.rel !== 'apple-touch-icon') {
          link.type = mimeType;
        }
      });
    } else {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = mimeType;
      link.href = iconUrl;
      document.head.appendChild(link);
    }
  }, [settings?.faviconUrl]);

  // Suppress browser default page header (site title/URL) when printing
  useEffect(() => {
    let originalTitle = document.title;
    const handleBeforePrint = () => {
      originalTitle = document.title;
      document.title = '';
    };
    const handleAfterPrint = () => {
      document.title = originalTitle || 'Hitachi Air Solution Center';
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  // Staff Account Handlers
  const handleAddStaff = async (newStaff: StaffUser) => {
    const updated = [newStaff, ...staffUsers];
    setStaffUsers(updated);
    try {
      await apiSaveStaff(newStaff);
    } catch (e) {
      console.error('Failed to save staff to Cloud SQL:', e);
    }
  };

  const handleUpdateStaff = async (updatedStaff: StaffUser) => {
    const updated = staffUsers.map(s => s.id === updatedStaff.id ? updatedStaff : s);
    setStaffUsers(updated);
    if (currentUser?.id === updatedStaff.id) {
      setCurrentUser(updatedStaff);
    }
    try {
      await apiSaveStaff(updatedStaff);
    } catch (e) {
      console.error('Failed to update staff in Cloud SQL:', e);
    }
  };

  const handleDeleteStaff = async (id: string) => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Only Administrator can delete staff accounts.');
      return;
    }
    const updated = staffUsers.filter(s => s.id !== id);
    setStaffUsers(updated);
    try {
      await apiDeleteStaff(id);
    } catch (e) {
      console.error('Failed to delete staff from Cloud SQL:', e);
    }
  };

  const handleLoginUser = (user: StaffUser) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('jm_current_user', JSON.stringify(user));
      sessionStorage.setItem('jm_admin_authenticated', 'true');
    } catch {}
    setCurrentView('dashboard');
    
    // Auto redirect to permitted default tab
    if (user.role === 'ADMIN' || user.permissions.includes('view_overview')) setActiveTab('overview');
    else if (user.permissions.includes('view_inventory')) setActiveTab('inventory');
    else if (user.permissions.includes('view_documents')) setActiveTab('docs');
    else if (user.permissions.includes('view_due_ledger')) setActiveTab('due_ledger');
    else if (user.permissions.includes('view_reports')) setActiveTab('reports');
    else if (user.permissions.includes('view_staff_management')) setActiveTab('staff_management');
    else if (user.permissions.includes('manage_settings')) setActiveTab('settings');
  };

  // Security Guard: Prevent non-admin users from viewing or remaining on Owner's Draw
  useEffect(() => {
    if ((activeTab === 'owner_draw' || activeTab === 'owner_drawings') && currentUser && currentUser.role !== 'ADMIN') {
      const fallbackTab = currentUser.permissions?.includes('view_overview') ? 'overview' : 'inventory';
      setActiveTab(fallbackTab);
    }
  }, [activeTab, currentUser]);

  // Clear All Data Handler (for fresh entry)
  const handleClearAllData = async () => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Only Administrator can clear database data.');
      return;
    }
    if (window.confirm("Are you sure you want to clear all products, customers, invoices, purchases, challans, and expenses from the database? This allows setting up fresh data.")) {
      try {
        await apiClearDatabase();
        setProducts([]);
        setCustomers([]);
        setDocuments([]);
        setDispatches([]);
        setSuppliers([]);
        setPurchases([]);
        setSalesReturns([]);
        setExpenses([]);
        alert("Database successfully cleared! You can now start with fresh data.");
      } catch (e: any) {
        console.error('Error clearing database:', e);
        alert("Error clearing database: " + (e.message || ''));
      }
    }
  };

  // Restore Sample Demo Data Handler
  const handleRestoreSampleData = async () => {
    if (window.confirm("Are you sure you want to restore demo sample data to the database?")) {
      try {
        await apiSeedDemoData();
        await loadCloudSqlData();
        alert("Demo data restored successfully!");
      } catch (e: any) {
        console.error('Error restoring sample data:', e);
        alert('Error restoring demo data.');
      }
    }
  };

  // HANDLERS FOR PUBLIC SHOWCASE CATALOG (Completely separate from inventory)
  const handleSaveCatalogProduct = async (p: CatalogProduct) => {
    const exists = catalogProducts.some(item => item.id === p.id);
    const updated = exists
      ? catalogProducts.map(item => item.id === p.id ? p : item)
      : [p, ...catalogProducts];
    setCatalogProducts(updated);
    try {
      await apiSaveCatalogProduct(p);
    } catch (e: any) {
      console.warn('Backend catalog sync warning:', e);
    }
  };

  const handleDeleteCatalogProduct = async (id: string) => {
    const updated = catalogProducts.filter(p => p.id !== id);
    setCatalogProducts(updated);
    try {
      await apiDeleteCatalogProduct(id);
    } catch (e: any) {
      console.warn('Backend catalog delete warning:', e);
    }
  };

  const handleSaveSettingsDirect = async (updatedSettings: BusinessSettings) => {
    setSettings(updatedSettings);
    setSettingsForm(updatedSettings);
    try {
      await apiSaveSettings(updatedSettings);
    } catch (e: any) {
      console.warn('Backend settings save warning:', e);
    }
  };

  // HANDLERS FOR INVENTORY / PRODUCTS
  const handleAddProduct = async (p: Product) => {
    const list = [p, ...products];
    setProducts(list);
    try {
      const saved = await apiSaveProduct(p);
      if (saved && saved.id) {
        setProducts(prev => prev.map(item => item.id === (saved.id || p.id) ? { ...item, ...saved } : item));
      }
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
  };

  const handleUpdateProduct = async (p: Product) => {
    const list = products.map(item => item.id === p.id ? p : item);
    setProducts(list);
    try {
      const saved = await apiSaveProduct(p);
      if (saved && saved.id) {
        setProducts(prev => prev.map(item => item.id === (saved.id || p.id) ? { ...item, ...saved } : item));
      }
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (currentUser && currentUser.role !== 'ADMIN') {
      alert('Only Administrator can delete products.');
      return;
    }
    const list = products.filter(p => p.id !== id);
    setProducts(list);
    try {
      await apiDeleteProduct(id);
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
  };

  // HANDLERS FOR CUSTOMERS
  const handleAddCustomer = async (c: Customer) => {
    const list = [c, ...customers];
    setCustomers(list);
    try {
      await apiSaveCustomer(c);
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
  };

  const handleSaveCustomer = async (c: Customer) => {
    const exists = customers.some(cust => cust.id === c.id);
    let list: Customer[];
    if (exists) {
      list = customers.map(cust => cust.id === c.id ? c : cust);
    } else {
      list = [c, ...customers];
    }
    setCustomers(list);
    try {
      await apiSaveCustomer(c);
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    if (currentUser && currentUser.role !== 'ADMIN') {
      alert('Only Administrator can delete customers.');
      return;
    }
    const list = customers.filter(c => c.id !== id);
    setCustomers(list);
    try {
      await apiDeleteCustomer(id);
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
  };

  // HANDLERS FOR DOCUMENTS
  const handleSaveDocument = async (doc: Document) => {
    const cleanDoc = sanitizeDoc(doc);
    let list = [...documents];
    const exists = documents.some(d => d.id === cleanDoc.id);
    if (exists) {
      list = documents.map(d => d.id === cleanDoc.id ? cleanDoc : d);
    } else {
      list = [cleanDoc, ...documents];
    }

    // Bidirectional document cross-linking:
    // If invoice created from challan, update challan to mark it invoiced
    if ((cleanDoc.type === 'INVOICE' || cleanDoc.type === 'BILL') && cleanDoc.notes) {
      const origChallan = list.find(d => d.type === 'CHALLAN' && cleanDoc.notes?.includes(d.docNumber));
      if (origChallan && !origChallan.notes?.includes(cleanDoc.docNumber)) {
        const updatedChallan = {
          ...origChallan,
          notes: (origChallan.notes ? `${origChallan.notes}\n` : '') + `Invoiced under: ${cleanDoc.docNumber}`
        };
        list = list.map(d => d.id === updatedChallan.id ? updatedChallan : d);
        apiSaveDocument(updatedChallan).catch(() => {});
      }
    }
    // If challan created from invoice, update invoice to mark challan issued
    if (cleanDoc.type === 'CHALLAN' && cleanDoc.notes) {
      const origInvoice = list.find(d => (d.type === 'INVOICE' || d.type === 'BILL') && cleanDoc.notes?.includes(d.docNumber));
      if (origInvoice && !origInvoice.notes?.includes(cleanDoc.docNumber)) {
        const updatedInvoice = {
          ...origInvoice,
          notes: (origInvoice.notes ? `${origInvoice.notes}\n` : '') + `Delivery Challan: ${cleanDoc.docNumber}`
        };
        list = list.map(d => d.id === updatedInvoice.id ? updatedInvoice : d);
        apiSaveDocument(updatedInvoice).catch(() => {});
      }
    }

    setDocuments(list);

    try {
      await apiSaveDocument(cleanDoc);
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
    
    // Inventory Stock Management for Goods Sales:
    // Creating a challan or quotation does not deduct inventory stock.
    // Stock is deducted when a Bill or Invoice is created, and adjusted by delta if an existing document is edited or converted.
    // Custom items (isCustom) have ZERO inventory impact.
    const oldDoc = documents.find(d => d.id === cleanDoc.id);
    const wasStockDeducted = Boolean(oldDoc && (oldDoc.type === 'BILL' || oldDoc.type === 'INVOICE'));
    const isStockDeducted = Boolean(cleanDoc.type === 'BILL' || cleanDoc.type === 'INVOICE');

    if (wasStockDeducted || isStockDeducted) {
      const getProductQtyInDoc = (targetDoc: Document | undefined, prod: Product): number => {
        if (!targetDoc || !Array.isArray(targetDoc.items)) return 0;
        const prodSku = String(prod.sku || '').trim().toLowerCase();
        return targetDoc.items.reduce((sum, it) => {
          if (!it || it.isCustom) return sum;
          const itProdId = String(it.productId || '').trim();
          const itSku = String(it.brand || '').trim().toLowerCase();
          const matched = (itProdId && itProdId === prod.id) || (!itProdId && prodSku && itSku === prodSku);
          return matched ? sum + (Number(it.quantity) || 0) : sum;
        }, 0);
      };

      const updatedProducts = products.map(prod => {
        const oldQty = wasStockDeducted ? getProductQtyInDoc(oldDoc, prod) : 0;
        const newQty = isStockDeducted ? getProductQtyInDoc(cleanDoc, prod) : 0;
        const deltaQty = newQty - oldQty;
        if (deltaQty !== 0) {
          const updatedProd = {
            ...prod,
            stock: Math.max(0, (Number(prod.stock) || 0) - deltaQty)
          };
          apiSaveProduct(updatedProd).catch(() => {});
          return updatedProd;
        }
        return prod;
      });
      setProducts(updatedProducts);
    }

    setEditingDocument(null);
    setIsCreatingDoc(null);
    setActiveTab('docs');
    setViewingDocument(doc); // View the printable layout immediately!
  };

  // Quick update document without redirecting view (used for marking Paid, payment collection in lists, etc.)
  const handleUpdateDocumentOnly = async (updatedDoc: Document) => {
    const cleanDoc = sanitizeDoc(updatedDoc);
    const list = documents.map(d => d.id === cleanDoc.id ? cleanDoc : d);
    setDocuments(list);
    try {
      await apiSaveDocument(cleanDoc);
    } catch (e: any) {
      console.warn('Backend sync warning:', e);
    }
  };

  // Convert an existing Delivery Challan into a Sales Invoice
  const handleCreateInvoiceFromChallan = (challan: Document) => {
    const nextInvoiceDocNumber = generateNextDocNumber('INVOICE', documents, settings);
    const mappedItems = challan.items.map(it => {
      const isCustomItem = Boolean(it.isCustom || !it.productId);
      const prod = isCustomItem ? null : products.find(p => p.id === it.productId);
      const unitPrice = it.price > 0 ? it.price : (prod?.price || 0);
      return {
        ...it,
        productId: isCustomItem ? '' : (it.productId || ''),
        isCustom: isCustomItem,
        price: unitPrice,
        total: unitPrice * it.quantity
      };
    });

    const subtotal = mappedItems.reduce((acc, it) => acc + it.total, 0);
    const taxRate = settings.taxRate || 0;
    const taxAmount = Math.round((subtotal * taxRate) / 100);
    const total = subtotal + taxAmount;

    const newInvoice: Document = {
      id: `doc-${Date.now()}`,
      type: 'INVOICE',
      docNumber: nextInvoiceDocNumber,
      date: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      customerId: challan.customerId,
      customerName: challan.customerName,
      customerCompany: challan.customerCompany,
      customerPhone: challan.customerPhone,
      customerEmail: challan.customerEmail,
      customerAddress: challan.customerAddress,
      subject: `Sales Invoice against Delivery Challan: ${challan.docNumber}`,
      salutation: challan.salutation || 'Dear Sir,',
      openingParagraph: 'Please find our formal Sales Invoice for the goods delivered under the referenced delivery challan.',
      closingParagraph: 'Thank you for your business.',
      items: mappedItems,
      subtotal,
      taxRate,
      taxAmount,
      discount: 0,
      total,
      paidAmount: challan.status === 'Paid' ? total : (challan.paidAmount || 0),
      dueAmount: challan.status === 'Paid' ? 0 : total,
      status: challan.status === 'Paid' ? 'Paid' : 'Unpaid',
      terms: challan.terms || settings.terms,
      notes: `Generated against Delivery Challan: ${challan.docNumber}`,
      signatureName: currentUser?.name || settings.signatureName || 'MD MAHI UDDIN',
      signatureLabel: currentUser?.designation || (
        currentUser?.role === 'ADMIN' ? 'Managing Director & Owner' :
        currentUser?.role === 'MANAGER' ? 'Operations Manager' :
        currentUser?.role === 'SALESMAN' ? 'Senior Sales Executive' :
        'Authorized Signatory'
      ) || settings.signatureLabel || 'Authorized Signatory',
      vatEnabled: true
    };

    setViewingDocument(null);
    setEditingDocument(newInvoice);
    setIsCreatingDoc('INVOICE');
    setActiveTab('docs');
  };

  // Convert an existing Delivery Challan into a Sales Bill
  const handleCreateBillFromChallan = (challan: Document) => {
    const nextBillDocNumber = generateNextDocNumber('BILL', documents, settings);
    const mappedItems = challan.items.map(it => {
      const isCustomItem = Boolean(it.isCustom || !it.productId);
      const prod = isCustomItem ? null : products.find(p => p.id === it.productId);
      const unitPrice = it.price > 0 ? it.price : (prod?.price || 0);
      return {
        ...it,
        productId: isCustomItem ? '' : (it.productId || ''),
        isCustom: isCustomItem,
        price: unitPrice,
        total: unitPrice * it.quantity
      };
    });

    const subtotal = mappedItems.reduce((acc, it) => acc + it.total, 0);
    const taxRate = settings.taxRate || 0;
    const taxAmount = Math.round((subtotal * taxRate) / 100);
    const total = subtotal + taxAmount;

    const newBill: Document = {
      id: `doc-${Date.now()}`,
      type: 'BILL',
      docNumber: nextBillDocNumber,
      date: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      customerId: challan.customerId,
      customerName: challan.customerName,
      customerCompany: challan.customerCompany,
      customerPhone: challan.customerPhone,
      customerEmail: challan.customerEmail,
      customerAddress: challan.customerAddress,
      subject: `Bill against Delivery Challan: ${challan.docNumber}`,
      salutation: challan.salutation || 'Dear Sir,',
      openingParagraph: 'Please find our formal bill for the goods delivered under the referenced delivery challan.',
      closingParagraph: 'Thank you for your business.',
      items: mappedItems,
      subtotal,
      taxRate,
      taxAmount,
      discount: 0,
      total,
      paidAmount: 0,
      dueAmount: total,
      status: 'Unpaid',
      terms: challan.terms || settings.terms,
      notes: `Generated against Delivery Challan: ${challan.docNumber}`,
      signatureName: currentUser?.name || settings.signatureName || 'MD MAHI UDDIN',
      signatureLabel: currentUser?.designation || (
        currentUser?.role === 'ADMIN' ? 'Managing Director & Owner' :
        currentUser?.role === 'MANAGER' ? 'Operations Manager' :
        currentUser?.role === 'SALESMAN' ? 'Senior Sales Executive' :
        'Authorized Signatory'
      ) || settings.signatureLabel || 'Authorized Signatory',
      vatEnabled: true
    };

    setViewingDocument(null);
    setEditingDocument(newBill);
    setIsCreatingDoc('BILL');
    setActiveTab('docs');
  };

  // Convert an existing Sales Invoice or Bill into a Delivery Challan
  const handleCreateChallanFromInvoice = (invoice: Document) => {
    const nextChallanDocNumber = generateNextDocNumber('CHALLAN', documents, settings);
    const mappedItems = invoice.items.map(it => ({
      ...it,
      price: it.price || 0,
      total: (it.price || 0) * (it.quantity || 1)
    }));

    const newChallan: Document = {
      id: `doc-${Date.now()}`,
      type: 'CHALLAN',
      docNumber: nextChallanDocNumber,
      date: new Date().toISOString().split('T')[0],
      dueDate: undefined,
      customerId: invoice.customerId,
      customerName: invoice.customerName,
      customerCompany: invoice.customerCompany,
      customerPhone: invoice.customerPhone,
      customerEmail: invoice.customerEmail,
      customerAddress: invoice.customerAddress,
      subject: settings.challanDefaultSubject?.trim()
        ? `${settings.challanDefaultSubject.trim()} (${invoice.type === 'INVOICE' ? 'Invoice' : 'Bill'}: ${invoice.docNumber})`
        : `Delivery Challan against ${invoice.type === 'INVOICE' ? 'Sales Invoice' : 'Bill'}: ${invoice.docNumber}`,
      salutation: invoice.salutation || 'Dear Sir,',
      openingParagraph: settings.challanOpeningParagraph?.trim() || 'Please receive the following genuine machinery spare parts and equipment in sound condition.',
      closingParagraph: settings.challanClosingParagraph?.trim() || 'Received the above goods in sound and complete condition.',
      items: mappedItems,
      subtotal: invoice.subtotal || 0,
      taxRate: invoice.taxRate || 0,
      taxAmount: invoice.taxAmount || 0,
      discount: invoice.discount || 0,
      total: invoice.total || 0,
      paidAmount: invoice.paidAmount || 0,
      dueAmount: invoice.dueAmount || 0,
      status: settings.challanDefaultStatus === 'Draft' ? 'Draft' : 'Active',
      terms: settings.challanTerms?.trim() || invoice.terms || settings.terms,
      termsEnabled: settings.challanTermsEnabled !== undefined && settings.challanTermsEnabled !== null
        ? (settings.challanTermsEnabled !== false && settings.challanTermsEnabled !== 0)
        : true,
      notes: `Generated against ${invoice.type === 'INVOICE' ? 'Sales Invoice' : 'Bill'}: ${invoice.docNumber}`,
      signatureName: currentUser?.name || settings.signatureName || 'MD MAHI UDDIN',
      signatureLabel: currentUser?.designation || (
        currentUser?.role === 'ADMIN' ? 'Managing Director & Owner' :
        currentUser?.role === 'MANAGER' ? 'Operations Manager' :
        currentUser?.role === 'SALESMAN' ? 'Senior Sales Executive' :
        'Authorized Signatory'
      ) || settings.signatureLabel || 'Authorized Signatory',
      vatEnabled: false
    };

    setViewingDocument(null);
    setEditingDocument(newChallan);
    setIsCreatingDoc('CHALLAN');
    setActiveTab('docs');
  };

  const handleDeleteDocument = async (id: string) => {
    if (currentUser && currentUser.role !== 'ADMIN' && !currentUser.permissions?.includes('delete_documents')) {
      alert('Only Administrator can delete documents.');
      return;
    }
    const deletedDoc = documents.find(d => d.id === id);
    const list = documents.filter(d => d.id !== id);
    setDocuments(list);

    // If a Sales Invoice or Bill is deleted, restore its deducted inventory stock
    if (deletedDoc && (deletedDoc.type === 'INVOICE' || deletedDoc.type === 'BILL') && Array.isArray(deletedDoc.items)) {
      const updatedProducts = products.map(prod => {
        const prodSku = String(prod.sku || '').trim().toLowerCase();
        const restoredQty = deletedDoc.items.reduce((sum, it) => {
          if (!it || it.isCustom) return sum;
          const itProdId = String(it.productId || '').trim();
          const itSku = String(it.brand || '').trim().toLowerCase();
          const matched = (itProdId && itProdId === prod.id) || (!itProdId && prodSku && itSku === prodSku);
          return matched ? sum + (Number(it.quantity) || 0) : sum;
        }, 0);

        if (restoredQty > 0) {
          const updatedProd = {
            ...prod,
            stock: (Number(prod.stock) || 0) + restoredQty
          };
          apiSaveProduct(updatedProd).catch(() => {});
          return updatedProd;
        }
        return prod;
      });
      setProducts(updatedProducts);
    }

    try {
      await apiDeleteDocument(id);
    } catch (e) {
      console.error('Failed to delete document:', e);
    }
  };

  // HANDLERS FOR FIELD DISPATCHES / SERVICE LOGS
  const handleSaveDispatch = async (dispatch: FieldDispatch) => {
    let list = [...dispatches];
    const existingIndex = dispatches.findIndex(d => d.id === dispatch.id);
    if (existingIndex >= 0) {
      list[existingIndex] = dispatch;
    } else {
      list = [dispatch, ...dispatches];
    }
    setDispatches(list);

    try {
      const saved = await apiSaveFieldDispatch(dispatch);
      if (saved && saved.id) {
        setDispatches(prev => prev.map(d => d.id === saved.id ? { ...d, ...saved } : d));
      }
    } catch (e: any) {
      console.error('Backend sync warning for dispatch:', e);
      throw e;
    }
  };

  const handleDeleteDispatch = async (id: string) => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Only Administrator can delete dispatch records.');
      return;
    }
    const list = dispatches.filter(d => d.id !== id);
    setDispatches(list);
    try {
      await apiDeleteFieldDispatch(id);
    } catch (e) {
      console.error('Failed to delete dispatch:', e);
    }
  };

  // Supplier CRUD Handlers
  const handleSaveSupplier = async (supplier: Supplier) => {
    const existingIndex = suppliers.findIndex(s => s.id === supplier.id);
    let list: Supplier[];
    if (existingIndex >= 0) {
      list = [...suppliers];
      list[existingIndex] = supplier;
    } else {
      list = [supplier, ...suppliers];
    }
    setSuppliers(list);
    try {
      await apiSaveSupplier(supplier);
    } catch (e) {
      console.warn('Backend sync warning for supplier:', e);
    }
  };

  const handleDeleteSupplier = async (id: string) => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Only Administrator can delete suppliers.');
      return;
    }
    const list = suppliers.filter(s => s.id !== id);
    setSuppliers(list);
    try {
      await apiDeleteSupplier(id);
    } catch (e) {
      console.warn('Backend sync warning for delete supplier:', e);
    }
  };

  // Purchase Entry & Stock Inward Handlers
  const handleSavePurchase = async (purchase: Purchase, updateStock: boolean) => {
    const existingIndex = purchases.findIndex(p => p.id === purchase.id);
    let list: Purchase[];
    if (existingIndex >= 0) {
      list = [...purchases];
      list[existingIndex] = purchase;
    } else {
      list = [purchase, ...purchases];
    }
    setPurchases(list);

    // Automatically update or create products in inventory
    let updatedProducts = [...products];
    if (updateStock && purchase.status === 'Received') {
      for (let idx = 0; idx < purchase.items.length; idx++) {
        const item = purchase.items[idx];
        const itemQty = Number(item.quantity) || 1;
        const itemUnitCost = Number(item.unitCost) || 0;
        
        // Find existing product by exact SKU first, or by productId (when SKU matches or is not overridden), or by Name only if SKU is empty
        const cleanItemSku = String(item.sku || '').trim().toLowerCase();
        const cleanItemName = String(item.productName || '').trim().toLowerCase();
        const existingIdx = updatedProducts.findIndex(p => {
          const pSku = String(p.sku || '').trim().toLowerCase();
          if (cleanItemSku && pSku && pSku === cleanItemSku) return true;
          if (item.productId && p.id === item.productId && (!cleanItemSku || pSku === cleanItemSku)) return true;
          if (!cleanItemSku && !pSku && p.name.trim().toLowerCase() === cleanItemName) return true;
          return false;
        });

        if (existingIdx >= 0) {
          const matchedProd = updatedProducts[existingIdx];
          // Ensure purchase item always stores the matched inventory product's ID
          item.productId = matchedProd.id;
          const prevPurchase = existingIndex >= 0 ? purchases[existingIndex] : null;
          const prevItemQty = (prevPurchase && prevPurchase.status === 'Received')
            ? (prevPurchase.items || [])
                .filter(pi => pi.productId === matchedProd.id || (cleanItemSku && String(pi.sku || '').trim().toLowerCase() === cleanItemSku))
                .reduce((s, pi) => s + (Number(pi.quantity) || 0), 0)
            : 0;
          const deltaQty = itemQty - prevItemQty;
          const newStock = Math.max(0, (Number(matchedProd.stock) || 0) + deltaQty);
          const updatedProd: Product = {
            ...matchedProd,
            stock: newStock,
            costPrice: itemUnitCost > 0 ? itemUnitCost : (matchedProd.costPrice || Math.round(matchedProd.price * 0.75)),
            brand: item.brand?.trim() || matchedProd.brand,
            sku: item.sku?.trim() || matchedProd.sku,
            unit: item.unit?.trim() || matchedProd.unit
          };
          updatedProducts[existingIdx] = updatedProd;
          try {
            await apiSaveProduct(updatedProd);
          } catch (e) {
            console.warn('Backend sync warning for updating product stock:', e);
          }
        } else {
          // BRAND NEW PRODUCT - Automatically create in inventory!
          const newId = item.productId && item.productId.startsWith('prod-')
            ? item.productId
            : `prod-${Date.now()}-${idx}`;
          item.productId = newId;

          const newProduct: Product = {
            id: newId,
            name: item.productName.trim() || 'New Purchased Spare Part',
            sku: item.sku?.trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
            category: 'Spare Parts & Consumables',
            brand: item.brand?.trim() || 'Hitachi',
            price: itemUnitCost > 0 ? Math.round(itemUnitCost * 1.35) : 1000,
            costPrice: itemUnitCost,
            stock: itemQty,
            unit: item.unit?.trim() || 'Pcs',
            description: `Auto-added from purchase voucher #${purchase.purchaseNumber}`,
            specs: [],
            imageUrl: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=400&auto=format&fit=crop&q=60'
          };
          updatedProducts = [newProduct, ...updatedProducts];
          try {
            await apiSaveProduct(newProduct);
          } catch (e) {
            console.warn('Backend sync warning for new purchase product:', e);
          }
        }
      }

      setProducts(updatedProducts);
    }

    try {
      await apiSavePurchase(purchase);
    } catch (e) {
      console.warn('Backend sync warning for purchase:', e);
    }
  };

  const handleDeletePurchase = async (id: string) => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Only Administrator can delete purchases.');
      return;
    }
    const list = purchases.filter(p => p.id !== id);
    setPurchases(list);
    try {
      await apiDeletePurchase(id);
    } catch (e) {
      console.warn('Backend sync warning for delete purchase:', e);
    }
  };

  // Sales Returns & Restock Handlers
  const handleSaveReturn = async (ret: SalesReturn) => {
    const existingIndex = salesReturns.findIndex(r => r.id === ret.id);
    let list: SalesReturn[];
    if (existingIndex >= 0) {
      list = [...salesReturns];
      list[existingIndex] = ret;
    } else {
      list = [ret, ...salesReturns];
    }
    setSalesReturns(list);

    // 1. If restocked, increase inventory product stock immediately!
    if (ret.restocked && ret.quantity > 0) {
      const updatedProducts = products.map(prod => {
        if (prod.id === ret.productId || (ret.sku && prod.sku.toLowerCase() === ret.sku.toLowerCase())) {
          const updated = {
            ...prod,
            stock: prod.stock + ret.quantity
          };
          apiSaveProduct(updated).catch(() => {});
          return updated;
        }
        return prod;
      });
      setProducts(updatedProducts);
    }

    // 2. If deductFromDue, adjust customer's invoice/bill due amount
    if (ret.deductFromDue && ret.refundAmount > 0 && ret.originalDocId) {
      const doc = documents.find(d => d.id === ret.originalDocId);
      if (doc) {
        const currentDue = doc.dueAmount !== undefined ? doc.dueAmount : doc.total;
        const newDue = Math.max(0, currentDue - ret.refundAmount);
        const newPaid = Math.max(0, doc.total - newDue);
        const updatedDoc: Document = {
          ...doc,
          dueAmount: newDue,
          paidAmount: newPaid,
          status: newDue === 0 ? 'Paid' : 'Partially Paid',
          notes: (doc.notes || '') + `\n[Sales Return #${ret.returnNumber}: Tk. ${ret.refundAmount.toLocaleString()} adjusted against due on ${ret.returnDate}]`
        };
        const updatedDocs = documents.map(d => d.id === updatedDoc.id ? updatedDoc : d);
        setDocuments(updatedDocs);
        apiSaveDocument(updatedDoc).catch(() => {});
      }
    }

    try {
      await apiSaveReturn(ret);
    } catch (e) {
      console.warn('Backend sync warning for sales return:', e);
    }
  };

  const handleDeleteReturn = async (id: string) => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Only Administrator can delete return records.');
      return;
    }
    const list = salesReturns.filter(r => r.id !== id);
    setSalesReturns(list);
    try {
      await apiDeleteReturn(id);
    } catch (e) {
      console.warn('Backend sync warning for delete sales return:', e);
    }
  };

  // Daily Expense Handlers
  const handleSaveExpense = async (expense: Expense) => {
    const existingIndex = expenses.findIndex(e => e.id === expense.id);
    let list: Expense[];
    if (existingIndex >= 0) {
      list = [...expenses];
      list[existingIndex] = expense;
    } else {
      list = [expense, ...expenses];
    }
    setExpenses(list);
    try {
      await apiSaveExpense(expense);
    } catch (e) {
      console.warn('Backend sync warning for expense:', e);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Only Administrator can delete expenses.');
      return;
    }
    const list = expenses.filter(e => e.id !== id);
    setExpenses(list);
    try {
      await apiDeleteExpense(id);
    } catch (e) {
      console.warn('Backend sync warning for delete expense:', e);
    }
  };

  // Batch Update Documents Handler (for Company-wide Payment Allocation)
  const handleBatchUpdateDocuments = async (docsToUpdate: Document[]) => {
    const cleanDocs = docsToUpdate.map(sanitizeDoc);
    const updatedMap = new Map(cleanDocs.map(d => [d.id, d]));
    const list = documents.map(doc => updatedMap.has(doc.id) ? updatedMap.get(doc.id)! : doc);
    setDocuments(list);

    for (const doc of cleanDocs) {
      try {
        await apiSaveDocument(doc);
      } catch (e) {
        console.warn('Backend sync warning for document update:', e);
      }
    }
  };

  const handleUpdateProductStock = async (productId: string, quantityDelta: number) => {
    const updatedProducts = products.map(prod => {
      if (prod.id === productId) {
        const updated = {
          ...prod,
          stock: Math.max(0, prod.stock + quantityDelta)
        };
        apiSaveProduct(updated).catch(() => {});
        return updated;
      }
      return prod;
    });
    setProducts(updatedProducts);
  };

  // HANDLER FOR SETTINGS SAVE
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettings(settingsForm);
    try {
      await apiSaveSettings(settingsForm);
      setSettingsSavedFeedback(true);
      setTimeout(() => setSettingsSavedFeedback(false), 3000);
    } catch (err) {
      console.error('Failed to save settings:', err);
      alert('Error saving settings to database.');
    }
  };

  // Quick helper to logout / return to Public Catalog
  const handleLogout = () => {
    setCurrentUser(null);
    try {
      sessionStorage.removeItem('jm_admin_authenticated');
      localStorage.removeItem('jm_current_user');
    } catch {}
    setViewingDocument(null);
    setEditingDocument(null);
    setIsCreatingDoc(null);
    window.location.href = 'index.html';
  };

  // Render printable document layout if selected
  if (currentView === 'dashboard' && viewingDocument) {
    return (
      <PrintDocument 
        document={viewingDocument}
        documents={documents}
        settings={settings}
        currentUser={currentUser}
        staffUsers={staffUsers}
        onBack={() => setViewingDocument(null)}
        onViewDocument={(doc) => setViewingDocument(doc)}
        onCreateInvoice={(challan) => {
          handleCreateInvoiceFromChallan(challan);
        }}
        onCreateBill={(challan) => {
          handleCreateBillFromChallan(challan);
        }}
        onCreateChallan={(invoice) => {
          handleCreateChallanFromInvoice(invoice);
        }}
        onSaveDocument={handleSaveDocument}
      />
    );
  }

  // RENDER MAIN APPLICATION WRAPPERS
  return (
    <div className="font-sans antialiased text-slate-800 bg-slate-50 min-h-screen">
      
      {/* 1. ADMIN PORTAL SECURE ACCESS PAGE */}
      {currentView === 'login' && (
        <AdminLogin 
          staffUsers={staffUsers}
          onLoginSuccess={handleLoginUser}
          onBackToCatalog={() => {
            window.location.href = 'index.html';
          }}
          logoUrl={settings.logoUrl}
          companyName={settings.name}
        />
      )}

      {/* 3. CORE SECURE EXECUTIVE DASHBOARD */}
      {currentView === 'dashboard' && (
        <div className="min-h-screen flex flex-col md:flex-row animate-fade-in">
          
          {/* Dashboard Left Sidebar */}
          <aside className="w-full md:w-64 bg-slate-900 text-slate-300 flex flex-col justify-between border-r border-slate-950 flex-shrink-0 z-30 no-print">
            <div>
              {/* Brand Header */}
              <div className="p-5 border-b border-slate-950 flex items-center justify-center min-h-[4rem]">
                {settings.logoUrl ? (
                  <Logo className="h-full w-auto text-white" light={true} logoUrl={settings.logoUrl} alt={settings.name} />
                ) : (
                  <div className="text-center font-black text-white text-sm sm:text-base tracking-wider uppercase">
                    {settings.name || 'Jubayer Machineries'}
                  </div>
                )}
              </div>

              {/* Sidebar Tabs Links */}
              <nav className="p-4 space-y-1.5 text-xs font-bold uppercase tracking-wider">
                {/* Switch to Public Website & Logout */}
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-800/80 hover:bg-rose-950/70 text-slate-200 hover:text-white border border-slate-700/70 hover:border-rose-800 rounded-xl transition-all text-left mb-4 font-extrabold cursor-pointer group shadow-2xs"
                  title="Logout and visit Public Website"
                >
                  <span className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-blue-400 group-hover:text-rose-400" />
                    Public Website
                  </span>
                  <span className="text-[9px] bg-slate-700 group-hover:bg-rose-900 text-slate-300 group-hover:text-rose-200 px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                    Logout
                  </span>
                </button>

                <div className="text-[10px] text-slate-500 tracking-widest uppercase font-black px-3 pb-2">
                  Management Hub
                </div>

                {/* Tab: Overview */}
                {hasPermission('view_overview') && (
                  <button
                    onClick={() => { setActiveTab('overview'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'overview' && !editingDocument && !isCreatingDoc
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4" />
                    Overview Stats
                  </button>
                )}

                {/* Tab: Public Showcase Catalog (Custom Showcase completely separate from Inventory) */}
                {(currentUser?.role === 'ADMIN' || hasPermission('manage_public_catalog')) && (
                  <button
                    onClick={() => { setActiveTab('public_catalog'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'public_catalog' && !editingDocument && !isCreatingDoc
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                      <span>Public Showcase</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activeTab === 'public_catalog' && !editingDocument && !isCreatingDoc
                        ? 'bg-blue-800 text-blue-100'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {catalogProducts.length}
                    </span>
                  </button>
                )}

                {/* Tab: Inventory */}
                {hasPermission('view_inventory') && (
                  <button
                    onClick={() => { setActiveTab('inventory'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'inventory'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <ShoppingCart className="w-4 h-4" />
                    Stock Inventory
                  </button>
                )}

                {/* Tab: Customer List */}
                {(currentUser?.role === 'ADMIN' || hasPermission('view_customers') || hasPermission('view_company_profiles') || hasPermission('view_due_ledger')) && (
                  <button
                    onClick={() => { setActiveTab('customers'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'customers' && !editingDocument && !isCreatingDoc
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-cyan-400" />
                      Customer List
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activeTab === 'customers' && !editingDocument && !isCreatingDoc
                        ? 'bg-blue-800 text-blue-100'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {customers.length}
                    </span>
                  </button>
                )}

                {/* Tab: Purchases / Stock Inward */}
                {hasPermission('view_purchases') && (
                  <button
                    onClick={() => { setActiveTab('purchases'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'purchases'
                        ? 'bg-emerald-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <ShoppingCart className="w-4 h-4 text-emerald-400" />
                    Purchase Entry
                  </button>
                )}

                {/* Tab: Documents */}
                {hasPermission('view_documents') && (
                  <button
                    onClick={() => { setActiveTab('docs'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'docs'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    Documents Hub
                  </button>
                )}

                {/* Tab: Reports */}
                {hasPermission('view_reports') && (
                  <button
                    onClick={() => { setActiveTab('reports'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'reports'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Reports Hub
                  </button>
                )}

                {/* Tab: Due Ledger */}
                {hasPermission('view_due_ledger') && (
                  <button
                    onClick={() => { setActiveTab('due_ledger'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'due_ledger'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <FileText className="w-4 h-4 text-rose-400" />
                    Due Ledger
                  </button>
                )}

                {/* Tab: Daily Expenses */}
                {hasPermission('view_expenses') && (
                  <button
                    onClick={() => { setActiveTab('expenses'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'expenses'
                        ? 'bg-rose-700 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <Wallet className="w-4 h-4 text-rose-400" />
                    Daily Expenses
                  </button>
                )}

                {/* Tab: Owner's Personal Drawings - Strictly Admin Only */}
                {currentUser?.role === 'ADMIN' && (
                  <button
                    onClick={() => { setActiveTab('owner_draw'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'owner_draw'
                        ? 'bg-rose-800 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 text-rose-300" />
                    Owner's Draw
                  </button>
                )}

                {/* Tab: Field Service & Dispatches */}
                {hasPermission('view_field_dispatch') && (
                  <button
                    onClick={() => { setActiveTab('dispatch'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'dispatch'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <Truck className="w-4 h-4 text-amber-400" />
                    Field Service & Dispatches
                  </button>
                )}

                {/* Tab: Company Profiles */}
                {hasPermission('view_company_profiles') && (
                  <button
                    onClick={() => { setActiveTab('company_profiles'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'company_profiles'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-teal-400" />
                    Company Profiles
                  </button>
                )}

                {/* Tab: Staff Sub-Accounts */}
                {hasPermission('view_staff_management') && (
                  <button
                    onClick={() => { setActiveTab('staff_management'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'staff_management'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-purple-400" />
                    Staff Sub-Accounts
                  </button>
                )}

                {/* Tab: Business Settings */}
                {hasPermission('manage_settings') && (
                  <button
                    onClick={() => { setActiveTab('settings'); setEditingDocument(null); setIsCreatingDoc(null); }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg transition-all text-left cursor-pointer ${
                      activeTab === 'settings'
                        ? 'bg-blue-600 text-white font-extrabold shadow-sm'
                        : 'hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <Sliders className="w-4 h-4" />
                    Showroom Settings
                  </button>
                )}
              </nav>
            </div>

            {/* Sidebar Active User Profile Card */}
            {currentUser && (
              <div className="p-4 border-t border-slate-950 bg-slate-950/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center flex-shrink-0 text-xs">
                      {currentUser.name.charAt(0)}
                    </div>
                    <div className="overflow-hidden">
                      <span className="font-bold text-xs text-white block truncate">{currentUser.name}</span>
                      <span className="text-[10px] text-slate-400 font-semibold block truncate">{currentUser.designation || currentUser.role}</span>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                    currentUser.role === 'ADMIN' ? 'bg-purple-900 text-purple-200 border border-purple-700' : 'bg-blue-900 text-blue-200'
                  }`}>
                    {currentUser.role}
                  </span>
                </div>

                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-1.5 py-2 bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-900/60 rounded-lg text-[10px] font-bold uppercase transition-colors cursor-pointer"
                  title="Logout from Admin Panel"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-400" />
                  Logout
                </button>
              </div>
            )}
          </aside>

          {/* Core workspace content */}
          <main className="flex-1 bg-slate-50 min-h-screen flex flex-col justify-between">
            {/* Render Tab panels */}
            <div className="p-6 md:p-8 flex-1">
              
              {/* Document Creation Forms takes priority */}
              {editingDocument || isCreatingDoc ? (
                <DocumentCreator 
                  products={products}
                  customers={customers}
                  settings={settings}
                  onSaveDocument={handleSaveDocument}
                  onAddCustomer={handleAddCustomer}
                  editingDocument={editingDocument}
                  initialDocType={isCreatingDoc}
                  documents={documents}
                  currentUser={currentUser}
                  staffUsers={staffUsers}
                  onCancel={() => { setEditingDocument(null); setIsCreatingDoc(null); }}
                />
              ) : (
                <>
                  {/* TAB PANEL 1: Overview */}
                  {activeTab === 'overview' && hasPermission('view_overview') && (
                    <DashboardOverview 
                      documents={documents}
                      products={products}
                      customers={customers}
                      expenses={expenses}
                      purchases={purchases}
                      onNavigateToTab={(tab) => setActiveTab(tab)}
                      onViewDocument={(doc) => setViewingDocument(doc)}
                    />
                  )}

                  {/* TAB PANEL: Public Showcase Catalog (Custom Showcase completely separate from Inventory) */}
                  {activeTab === 'public_catalog' && (currentUser?.role === 'ADMIN' || hasPermission('manage_public_catalog')) && (
                    <ErrorBoundary fallbackTitle="Public Showcase Manager">
                      <PublicCatalogManager
                        catalogProducts={catalogProducts}
                        settings={settings}
                        currentUser={currentUser}
                        onSaveProduct={handleSaveCatalogProduct}
                        onDeleteProduct={isAdmin ? handleDeleteCatalogProduct : undefined}
                        onSaveSettings={handleSaveSettingsDirect}
                        onVisitPublicSite={() => {
                          window.location.href = 'index.html';
                        }}
                      />
                    </ErrorBoundary>
                  )}

                  {/* TAB PANEL 2: Inventory Stock */}
                  {activeTab === 'inventory' && hasPermission('view_inventory') && (
                    <ErrorBoundary fallbackTitle="Stock Inventory">
                      <InventoryManager 
                        products={products}
                        documents={documents}
                        purchases={purchases}
                        onAddProduct={handleAddProduct}
                        onUpdateProduct={handleUpdateProduct}
                        onDeleteProduct={isAdmin ? handleDeleteProduct : undefined}
                        currentUser={currentUser}
                        onViewDocument={(doc) => setViewingDocument(doc)}
                      />
                    </ErrorBoundary>
                  )}

                  {/* TAB PANEL: Customer List */}
                  {activeTab === 'customers' && (currentUser?.role === 'ADMIN' || hasPermission('view_customers') || hasPermission('view_company_profiles') || hasPermission('view_due_ledger')) && (
                    <ErrorBoundary fallbackTitle="Customer Directory">
                      <CustomerList 
                        customers={customers || []}
                        documents={documents || []}
                        dispatches={dispatches || []}
                        settings={settings}
                        onSaveCustomer={handleSaveCustomer}
                        onDeleteCustomer={isAdmin ? handleDeleteCustomer : undefined}
                        onViewDocument={(doc) => setViewingDocument(doc)}
                        onCreateDocumentForCustomer={(customer, type) => {
                          const nextDocNumber = generateNextDocNumber(type, documents, settings);
                          const newDoc: Document = {
                            id: `doc-${Date.now()}`,
                            type,
                            docNumber: nextDocNumber,
                            date: new Date().toISOString().split('T')[0],
                            dueDate: (type === 'INVOICE' || type === 'BILL') ? new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0] : undefined,
                            customerId: customer.id,
                            customerName: customer.name,
                            customerCompany: customer.company || customer.name,
                            customerPhone: customer.phone,
                            customerEmail: customer.email,
                            customerAddress: customer.address,
                            items: [],
                            subtotal: 0,
                            taxRate: settings.taxRate || 0,
                            taxAmount: 0,
                            discount: 0,
                            total: 0,
                            paidAmount: 0,
                            dueAmount: 0,
                            status: type === 'CHALLAN' ? 'Active' : 'Unpaid',
                            terms: settings.terms || '',
                            signatureName: type === 'QUOTATION'
                              ? (settings.signatureName || staffUsers.find(s => s.role === 'ADMIN')?.name || 'MD MAHI UDDIN')
                              : (currentUser?.name || settings.signatureName || 'MD MAHI UDDIN'),
                            signatureLabel: type === 'QUOTATION'
                              ? (settings.signatureLabel || staffUsers.find(s => s.role === 'ADMIN')?.designation || 'Managing Director')
                              : (currentUser?.designation || settings.signatureLabel || 'Authorized Signatory'),
                            vatEnabled: true
                          };
                          setEditingDocument(newDoc);
                          setIsCreatingDoc(type);
                        }}
                        onUpdateDocument={handleUpdateDocumentOnly}
                        onBatchUpdateDocuments={handleBatchUpdateDocuments}
                      />
                    </ErrorBoundary>
                  )}

                  {/* TAB PANEL 2b: Purchases & Inward Stock Management */}
                  {activeTab === 'purchases' && hasPermission('view_purchases') && (
                    <PurchasesView 
                      purchases={purchases}
                      suppliers={suppliers}
                      products={products}
                      settings={settings}
                      currentUser={currentUser}
                      onSavePurchase={handleSavePurchase}
                      onDeletePurchase={isAdmin ? handleDeletePurchase : undefined}
                      onSaveSupplier={handleSaveSupplier}
                      onDeleteSupplier={isAdmin ? handleDeleteSupplier : undefined}
                      onUpdateProductStock={handleUpdateProductStock}
                    />
                  )}

                  {/* TAB PANEL 3: Documents List Log */}
                  {activeTab === 'docs' && hasPermission('view_documents') && (
                    <DocumentList 
                      documents={documents}
                      onAddDocumentClick={(type) => setIsCreatingDoc(type)}
                      onEditDocument={(doc) => setEditingDocument(doc)}
                      onDeleteDocument={isAdmin ? handleDeleteDocument : undefined}
                      onViewDocument={(doc) => setViewingDocument(doc)}
                      onCreateInvoiceFromChallan={handleCreateInvoiceFromChallan}
                      onCreateBillFromChallan={handleCreateBillFromChallan}
                      onCreateChallanFromInvoice={handleCreateChallanFromInvoice}
                      onUpdateDocument={handleUpdateDocumentOnly}
                      settings={settings}
                    />
                  )}

                  {/* TAB PANEL 4: Reports Hub */}
                  {activeTab === 'reports' && hasPermission('view_reports') && (
                    <ReportsHub 
                      documents={documents}
                      products={products}
                      customers={customers}
                      returns={salesReturns}
                      expenses={expenses}
                      purchases={purchases}
                      onSaveReturn={handleSaveReturn}
                      onDeleteReturn={isAdmin ? handleDeleteReturn : undefined}
                    />
                  )}

                  {/* TAB PANEL 4b: Due Ledger */}
                  {activeTab === 'due_ledger' && hasPermission('view_due_ledger') && (
                    <DueLedger 
                      documents={documents}
                      customers={customers}
                      suppliers={suppliers}
                      purchases={purchases}
                      settings={settings}
                      currentUser={currentUser}
                      onUpdateDocument={handleUpdateDocumentOnly}
                      onBatchUpdateDocuments={handleBatchUpdateDocuments}
                      onSavePurchase={handleSavePurchase}
                      onViewDocument={(doc) => setViewingDocument(doc)}
                    />
                  )}

                  {/* TAB PANEL 4c: Daily Expenses Management */}
                  {activeTab === 'expenses' && hasPermission('view_expenses') && (
                    <ExpenseManager 
                      expenses={expenses}
                      staffUsers={staffUsers}
                      currentUser={currentUser}
                      settings={settings}
                      onSaveExpense={handleSaveExpense}
                      onDeleteExpense={isAdmin ? handleDeleteExpense : undefined}
                    />
                  )}

                  {/* TAB PANEL 4c2: Owner's Personal Expenses & Drawings - Strictly Admin Only */}
                  {(activeTab === 'owner_draw' || activeTab === 'owner_drawings') && currentUser?.role === 'ADMIN' && (
                    <OwnerDrawManager 
                      expenses={expenses}
                      documents={documents}
                      purchases={purchases}
                      staffUsers={staffUsers}
                      currentUser={currentUser}
                      settings={settings}
                      onSaveExpense={handleSaveExpense}
                      onDeleteExpense={isAdmin ? handleDeleteExpense : undefined}
                    />
                  )}

                  {/* TAB PANEL 4d: Field Service & Work Logs Hub */}
                  {activeTab === 'dispatch' && hasPermission('view_field_dispatch') && (
                    <FieldDispatchManager 
                      dispatches={dispatches}
                      customers={customers}
                      staffUsers={staffUsers}
                      settings={settings}
                      currentUser={currentUser}
                      onSaveDispatch={handleSaveDispatch}
                      onDeleteDispatch={isAdmin ? handleDeleteDispatch : undefined}
                    />
                  )}

                  {/* TAB PANEL 4e: Company Profiles & Unique ID Directory */}
                  {activeTab === 'company_profiles' && hasPermission('view_company_profiles') && (
                    <CompanyProfileManager 
                      customers={customers}
                      documents={documents}
                      dispatches={dispatches}
                      products={products}
                      onSaveCustomer={handleAddCustomer}
                      onViewDocument={(doc) => setViewingDocument(doc)}
                    />
                  )}

                  {/* TAB PANEL 4c: Staff Sub-Accounts & Role Rules */}
                  {activeTab === 'staff_management' && hasPermission('view_staff_management') && (
                    <StaffManagement 
                      staffUsers={staffUsers}
                      currentUser={currentUser}
                      onAddStaff={handleAddStaff}
                      onUpdateStaff={handleUpdateStaff}
                      onDeleteStaff={isAdmin ? handleDeleteStaff : undefined}
                    />
                  )}

                  {/* TAB PANEL 5: Business Settings Editor */}
                  {activeTab === 'settings' && (
                    <div className="max-w-4xl space-y-6">
                      
                      {/* 1. BRANDING, LOGO & WATERMARK MANAGEMENT CARD */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-6">
                        <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <ImageIcon className="w-5 h-5 text-blue-900" />
                              <h3 className="text-sm sm:text-base font-bold text-slate-900 font-display">
                                Logo & Watermark Branding Settings
                              </h3>
                            </div>
                            <p className="text-slate-500 text-[11px] mt-0.5">
                              Upload your company logo and print watermark. These are permanently saved to your database and storage.
                            </p>
                          </div>
                          <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-1 rounded-lg">
                            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                            cPanel Synced
                          </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                          {/* Left Column: Logo & Watermark Controls */}
                          <div className="space-y-5">
                            
                            {/* SECTION A: COMPANY MAIN LOGO */}
                            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3">
                              <div className="flex justify-between items-center">
                                <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                                  <ImageIcon className="w-3.5 h-3.5 text-blue-700" />
                                  Company Main Logo (Invoices & ERP)
                                </label>
                              </div>

                              {/* Upload Button & File Input */}
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => logoFileInputRef.current?.click()}
                                  disabled={isUploadingLogo}
                                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:border-blue-700 rounded-xl text-xs font-bold text-slate-700 hover:text-blue-900 cursor-pointer shadow-2xs transition-all active:scale-98 ${isUploadingLogo ? 'opacity-60 pointer-events-none' : ''}`}
                                >
                                  <Upload className={`w-4 h-4 text-blue-700 ${isUploadingLogo ? 'animate-bounce' : ''}`} />
                                  <span>{isUploadingLogo ? 'Uploading logo...' : 'Upload New Logo'}</span>
                                </button>
                                <input
                                  ref={logoFileInputRef}
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) handleLogoFileUpload(file);
                                  }}
                                  className="hidden"
                                  disabled={isUploadingLogo}
                                />
                              </div>

                              {/* Manual Image URL Input */}
                              <div className="space-y-1">
                                <span className="text-[10px] text-slate-500 font-semibold">Or Direct Image URL:</span>
                                <input
                                  type="text"
                                  placeholder="e.g. /api/uploads/logo.png or https://example.com/logo.png"
                                  value={settingsForm.logoUrl || ''}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })}
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                                />
                              </div>

                              {/* Live Logo Preview Box */}
                              <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-xl">
                                <div className="w-24 h-12 flex items-center justify-center bg-slate-100/80 rounded-lg border border-slate-200 p-1 flex-shrink-0">
                                  {settingsForm.logoUrl ? (
                                    <Logo logoUrl={settingsForm.logoUrl} className="max-h-full max-w-full text-blue-900" alt="Logo Preview" />
                                  ) : (
                                    <span className="text-[10px] text-slate-400 font-bold italic text-center">
                                      No Logo
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-600 space-y-0.5">
                                  <div className="font-bold text-slate-800 flex items-center gap-1">
                                    <CheckCircle2 className={`w-3.5 h-3.5 ${settingsForm.logoUrl ? 'text-emerald-600' : 'text-slate-400'}`} />
                                    <span>{settingsForm.logoUrl ? 'Custom Logo Active' : 'No Logo Uploaded'}</span>
                                  </div>
                                  <p className="text-[10px] text-slate-400">
                                    {settingsForm.logoUrl ? 'Displayed on invoices, quotations, challans, and navigation.' : 'Upload a logo to appear on print documents.'}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* SECTION A2: PUBLIC WEBSITE LOGO */}
                            <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-4 space-y-3.5 shadow-2xs">
                              <div className="flex justify-between items-center">
                                <div>
                                  <label className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                    <Globe className="w-4 h-4 text-blue-700" />
                                    <span>Public Website Header Logo</span>
                                  </label>
                                  <p className="text-[10px] text-slate-500 mt-0.5">
                                    Logo displayed on the public website showcase header and footer.
                                  </p>
                                </div>
                              </div>

                              {/* Upload Button & File Input */}
                              <div className="space-y-1">
                                <span className="text-[10px] text-slate-600 font-bold">Upload new logo from computer/phone:</span>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => publicLogoFileInputRef.current?.click()}
                                    disabled={isUploadingPublicLogo}
                                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-50/80 hover:bg-blue-100/80 border-2 border-dashed border-blue-400 hover:border-blue-600 rounded-xl text-xs font-bold text-blue-950 cursor-pointer shadow-2xs transition-all active:scale-98 ${isUploadingPublicLogo ? 'opacity-60 pointer-events-none' : ''}`}
                                  >
                                    <Upload className={`w-4 h-4 text-blue-700 ${isUploadingPublicLogo ? 'animate-bounce' : ''}`} />
                                    <span>{isUploadingPublicLogo ? 'Uploading & saving...' : 'Upload Public Site Logo'}</span>
                                  </button>
                                  <input
                                    ref={publicLogoFileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      e.target.value = '';
                                      if (file) handlePublicLogoFileUpload(file);
                                    }}
                                    className="hidden"
                                    disabled={isUploadingPublicLogo}
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 pt-0.5">
                                  <span className="font-semibold text-blue-950 bg-blue-100/70 border border-blue-200 px-2 py-0.5 rounded-md">
                                    Recommended: <strong>300 × 75 px</strong> (or <strong>400 × 100 px</strong>)
                                  </span>
                                  <span className="text-slate-400">|</span>
                                  <span>Height: <strong>48px</strong> (Auto width)</span>
                                  <span className="text-slate-400">|</span>
                                  <span>Format: <strong>Transparent PNG or SVG</strong></span>
                                </div>
                                <p className="text-[9px] text-blue-900 font-semibold bg-blue-100/60 p-1.5 rounded-lg border border-blue-200">
                                  Automatically uploaded to your server <code>/uploads/</code> folder and synced with your database.
                                </p>
                              </div>

                              {/* Manual Image URL Input */}
                              <div className="space-y-1">
                                <span className="text-[10px] text-slate-600 font-bold">Or Direct Image URL:</span>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    placeholder="e.g. /uploads/public_logo.png or https://example.com/logo.png"
                                    value={settingsForm.publicLogoUrl || ''}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, publicLogoUrl: e.target.value })}
                                    className="flex-1 bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                                  />
                                  <button
                                    type="button"
                                    onClick={handleSavePublicLogoOnly}
                                    className="px-3.5 py-2 bg-blue-900 hover:bg-blue-950 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    Save
                                  </button>
                                </div>
                              </div>

                              {/* Live Logo Preview Box */}
                              <div className="flex items-center gap-3 p-3 bg-white border border-blue-200 rounded-xl shadow-2xs">
                                <div className="w-32 h-14 flex items-center justify-center bg-slate-50 rounded-lg border border-slate-200 p-1.5 flex-shrink-0">
                                  {settingsForm.publicLogoUrl ? (
                                    <Logo 
                                      logoUrl={settingsForm.publicLogoUrl} 
                                      forPublic={true} 
                                      className="max-h-full max-w-full text-blue-900 object-contain" 
                                      alt="Public Logo Preview" 
                                    />
                                  ) : (
                                    <span className="text-[10px] text-slate-400 font-bold italic text-center">
                                      No Logo
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-600 space-y-1">
                                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                                    <CheckCircle2 className={`w-3.5 h-3.5 ${settingsForm.publicLogoUrl ? 'text-emerald-600' : 'text-slate-400'} flex-shrink-0`} />
                                    <span>
                                      {settingsForm.publicLogoUrl ? 'Custom Public Logo Active' : 'No Public Logo Uploaded'}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-500 leading-snug">
                                    This custom logo appears across the public website header and footer.
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* SECTION B: DOCUMENT BACKGROUND WATERMARK */}
                            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3">
                              <div className="flex justify-between items-center">
                                <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                                  <Layers className="w-3.5 h-3.5 text-indigo-700" />
                                  Print Background Watermark
                                </label>
                              </div>

                              {/* Enable/Disable Watermark Toggle */}
                              <label className="flex items-center gap-2.5 p-2.5 bg-white border border-slate-200 rounded-xl cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={settingsForm.showWatermark !== 0 && settingsForm.showWatermark !== false}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, showWatermark: e.target.checked ? 1 : 0 })}
                                  className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 accent-blue-900 cursor-pointer"
                                />
                                <div className="text-xs">
                                  <span className="font-bold text-slate-900 block">Display Background Watermark on Print Documents</span>
                                  <span className="text-[10px] text-slate-500 block">Subtle watermark centered on invoices, quotations, bills, and customer ledgers.</span>
                                </div>
                              </label>

                              {(settingsForm.showWatermark !== 0 && settingsForm.showWatermark !== false) && (
                                <div className="space-y-3 pt-2 animate-fade-in">
                                  {/* Watermark Opacity Slider */}
                                  <div className="space-y-1.5 bg-white border border-slate-200 p-3 rounded-xl">
                                    <div className="flex justify-between items-center text-xs">
                                      <span className="font-bold text-slate-700">Watermark Opacity:</span>
                                      <span className="font-mono font-black text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-xs">
                                        {Math.round((settingsForm.watermarkOpacity ?? 0.04) * 100)}%
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min="0.01"
                                      max="0.25"
                                      step="0.01"
                                      value={settingsForm.watermarkOpacity ?? 0.04}
                                      onChange={(e) => setSettingsForm({ ...settingsForm, watermarkOpacity: parseFloat(e.target.value) })}
                                      className="w-full accent-blue-900 cursor-pointer h-2 bg-slate-200 rounded-lg appearance-none"
                                    />
                                    <div className="flex justify-between text-[9px] text-slate-400 font-semibold px-0.5">
                                      <span>1% (Very faint)</span>
                                      <span>4% (Recommended)</span>
                                      <span>25% (Darker)</span>
                                    </div>
                                  </div>

                                  {/* Custom Watermark Image Upload / URL (Optional) */}
                                  <div className="space-y-2 bg-white border border-slate-200 p-3 rounded-xl">
                                    <div className="flex justify-between items-center">
                                      <span className="text-[11px] font-bold text-slate-700">Custom Watermark Image (Optional):</span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => watermarkFileInputRef.current?.click()}
                                        disabled={isUploadingWatermark}
                                        className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-slate-50 border border-slate-300 hover:border-indigo-600 rounded-lg text-[11px] font-bold text-slate-700 hover:text-indigo-900 cursor-pointer transition-all active:scale-98 ${isUploadingWatermark ? 'opacity-60 pointer-events-none' : ''}`}
                                      >
                                        <Upload className={`w-3.5 h-3.5 text-indigo-700 ${isUploadingWatermark ? 'animate-bounce' : ''}`} />
                                        <span>{isUploadingWatermark ? 'Uploading...' : 'Upload Watermark Image'}</span>
                                      </button>
                                      <input
                                        ref={watermarkFileInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          e.target.value = '';
                                          if (file) handleWatermarkFileUpload(file);
                                        }}
                                        className="hidden"
                                        disabled={isUploadingWatermark}
                                      />
                                    </div>

                                    <input
                                      type="text"
                                      placeholder="Custom watermark URL (leave empty to use main logo)"
                                      value={settingsForm.watermarkUrl || ''}
                                      onChange={(e) => setSettingsForm({ ...settingsForm, watermarkUrl: e.target.value })}
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-[11px] font-mono focus:border-blue-900 focus:outline-hidden"
                                    />
                                    <p className="text-[9px] text-slate-400">
                                      * If left empty, your main custom logo is automatically used as the centered watermark.
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* SECTION C: BROWSER FAVICON SETTINGS */}
                            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3">
                              <div className="flex justify-between items-center gap-2">
                                <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                                  <Globe className="w-3.5 h-3.5 text-blue-700" />
                                  Browser Favicon (Tab Icon &bull; cPanel Upload)
                                </label>
                                {settingsForm.faviconUrl && (
                                  <button
                                    type="button"
                                    onClick={handleClearFavicon}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2 py-0.5 rounded-lg cursor-pointer transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Reset Default
                                  </button>
                                )}
                              </div>

                              {/* Live Browser Tab Preview */}
                              <div className="bg-slate-200/80 rounded-xl p-2.5 border border-slate-300">
                                <div className="text-[10px] font-semibold text-slate-500 mb-1.5 flex items-center justify-between">
                                  <span>Live Tab Preview</span>
                                  <span className="text-[9px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-bold">
                                    {settingsForm.faviconUrl ? 'Synced to cPanel /uploads/' : 'Default Icon'}
                                  </span>
                                </div>
                                <div className="bg-white rounded-t-lg border-t border-x border-slate-300 px-3 py-1.5 flex items-center gap-2 max-w-[280px] shadow-2xs">
                                  <img 
                                    src={settingsForm.faviconUrl || '/favicon.svg'} 
                                    alt="Favicon preview" 
                                    className="h-4 w-4 object-contain rounded-xs shrink-0"
                                    onError={(e) => {
                                      const img = e.target as HTMLImageElement;
                                      const cur = img.getAttribute('src') || '';
                                      if (cur.startsWith('/uploads/')) {
                                        img.src = cur.substring(1);
                                      } else {
                                        img.src = '/favicon.svg';
                                      }
                                    }}
                                  />
                                  <span className="text-[11px] font-medium text-slate-700 truncate">
                                    {settingsForm.name || 'Hitachi Air Solution Center'}
                                  </span>
                                  <span className="text-slate-400 text-[10px] ml-auto">×</span>
                                </div>
                              </div>

                              {/* Upload Favicon Button */}
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => faviconFileInputRef.current?.click()}
                                  disabled={isUploadingFavicon}
                                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-300 hover:border-blue-700 rounded-xl text-xs font-bold text-slate-700 hover:text-blue-900 cursor-pointer shadow-2xs transition-all active:scale-98 ${isUploadingFavicon ? 'opacity-60 pointer-events-none' : ''}`}
                                >
                                  <Upload className={`w-4 h-4 text-blue-700 ${isUploadingFavicon ? 'animate-bounce' : ''}`} />
                                  <span>{isUploadingFavicon ? 'Uploading to cPanel...' : 'Upload Favicon to cPanel'}</span>
                                </button>
                                <input
                                  ref={faviconFileInputRef}
                                  type="file"
                                  accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,image/jpeg,image/webp,.ico,.png,.svg"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) handleFaviconFileUpload(file);
                                  }}
                                  className="hidden"
                                  disabled={isUploadingFavicon}
                                />
                              </div>

                              {/* Direct Favicon URL */}
                              <div className="space-y-1">
                                <span className="text-[10px] text-slate-500 font-semibold">Or Direct Favicon URL:</span>
                                <input
                                  type="text"
                                  placeholder="e.g. /uploads/favicon_xxx.png or /favicon.svg"
                                  value={settingsForm.faviconUrl || ''}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, faviconUrl: e.target.value })}
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                                />
                                <p className="text-[9px] text-slate-400">
                                  Recommended: Square 512×512 px or 64×64 px (PNG, SVG, ICO, WEBP) &bull; Stored in cPanel <code>/uploads/</code>.
                                </p>
                              </div>
                            </div>

                          </div>

                          {/* Right Column: Live Interactive Simulation Switcher */}
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <Eye className="w-4 h-4 text-blue-900" />
                                <span>Live Visual Preview</span>
                              </span>
                              <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() => setBrandingPreviewMode('public')}
                                  className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${brandingPreviewMode === 'public' ? 'bg-blue-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                                >
                                  🌐 Public Site Header
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setBrandingPreviewMode('document')}
                                  className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${brandingPreviewMode === 'document' ? 'bg-blue-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                                >
                                  📄 Invoice Sheet
                                </button>
                              </div>
                            </div>

                            {/* 1. PUBLIC WEBSITE HEADER SIMULATION (Matching User's Screenshot) */}
                            {brandingPreviewMode === 'public' && (
                              <div className="border border-slate-300 rounded-2xl bg-slate-100 p-3 sm:p-4 flex flex-col gap-3 shadow-inner">
                                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                                  <span className="flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-blue-800" />
                                    Public Website Header Simulation
                                  </span>
                                  <span className="text-[9px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">
                                    Live Simulator
                                  </span>
                                </div>

                                {/* Mock Browser Window */}
                                <div className="bg-white rounded-xl border border-slate-300 shadow-md overflow-hidden select-none">
                                  {/* Top Dark Blue Bar */}
                                  <div className="bg-blue-900 text-slate-100 text-[9px] font-semibold py-1.5 px-3 flex justify-between items-center">
                                    <div className="flex items-center gap-2 truncate">
                                      <span className="bg-blue-800 text-blue-100 font-extrabold px-1.5 py-0.5 rounded text-[8px] border border-blue-700">
                                        Technical support by {settingsForm.name || 'Jubayer Machineries'}
                                      </span>
                                      <span className="hidden sm:inline text-blue-200 text-[8px]">
                                        {settingsForm.phone1 || '01715-994956'}
                                      </span>
                                    </div>
                                    <span className="bg-blue-800 text-slate-200 font-bold px-2 py-0.5 rounded text-[8px]">
                                      Admin Dashboard
                                    </span>
                                  </div>

                                  {/* White Navigation Bar with the Marked Logo */}
                                  <div className="p-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      {/* THE MARKED LOGO IN A HIGHLIGHT BOX */}
                                      <div className="relative group">
                                        <div className="h-10 sm:h-11 w-auto min-w-[70px] max-w-[190px] flex-shrink-0 flex items-center justify-center p-1 border-2 border-dashed border-amber-500 bg-amber-50/50 rounded-lg shadow-2xs">
                                          {settingsForm.publicLogoUrl ? (
                                            <Logo 
                                              logoUrl={settingsForm.publicLogoUrl} 
                                              forPublic={true} 
                                              className="h-full w-auto max-w-full text-blue-900 object-contain" 
                                              alt="Public Website Logo"
                                            />
                                          ) : (
                                            <span className="text-[9px] text-amber-800 font-bold italic px-1.5 whitespace-nowrap">
                                              [ No Logo ]
                                            </span>
                                          )}
                                        </div>
                                        <span className="absolute -top-2.5 -right-2 bg-amber-500 text-white text-[7px] font-black uppercase px-1.5 py-0.2 rounded shadow-xs">
                                          Header Logo
                                        </span>
                                      </div>

                                      {/* Technical Support Partner text */}
                                      <div className="hidden sm:flex flex-col justify-center border-l border-slate-200 pl-2">
                                        <span className="text-[7px] font-extrabold text-slate-400 uppercase tracking-widest leading-none">
                                          Technical Support
                                        </span>
                                        <span className="text-[9px] font-bold text-slate-800 tracking-tight mt-0.5">
                                          {settingsForm.name || 'Jubayer Machineries'}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Mock Navigation Links */}
                                    <div className="hidden md:flex items-center gap-2 text-[9px] font-semibold text-slate-500">
                                      <span>Products</span>
                                      <span>Brands</span>
                                      <span>About</span>
                                      <span>Contact</span>
                                    </div>

                                    {/* Action button */}
                                    <div className="px-2.5 py-1 bg-blue-900 text-white font-bold text-[8px] uppercase tracking-wider rounded-md">
                                      Get a Quote
                                    </div>
                                  </div>

                                  {/* Mock Hero Snippet */}
                                  <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-blue-950 text-white p-3 text-center space-y-1">
                                    <span className="text-[7px] bg-blue-800/80 text-blue-200 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider inline-block">
                                      Industrial Machinery &amp; Spares
                                    </span>
                                    <p className="text-[10px] font-bold">Premium Screw Air Compressors &amp; Genuine Spare Parts</p>
                                    <p className="text-[8px] text-slate-300">Your Problem Solution is Sustainable Partner.</p>
                                  </div>
                                </div>

                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[10px] text-amber-900 flex items-start gap-2">
                                  <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                                  <div>
                                    <span className="font-bold">The highlighted yellow dashed section is your public website's header logo.</span>
                                    <p className="text-amber-800 text-[9px] mt-0.5">
                                      Click the "Upload Public Site Logo" button on the left to upload your logo and it will be saved directly to your site.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* 2. DOCUMENT LETTERHEAD SIMULATION */}
                            {brandingPreviewMode === 'document' && (
                              <div className="border border-slate-300 rounded-2xl bg-slate-100 p-3 sm:p-4 flex items-center justify-center shadow-inner">
                                {/* Simulated A4 Mini Page */}
                                <div className="w-full max-w-[340px] bg-white rounded-lg shadow-md border border-slate-200 p-4 relative overflow-hidden select-none space-y-3 min-h-[380px] flex flex-col justify-between">
                                  
                                  {/* Background Watermark behind text */}
                                  {(settingsForm.showWatermark !== 0 && settingsForm.showWatermark !== false) && (
                                    <div 
                                      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[220px] pointer-events-none select-none z-0 flex items-center justify-center transition-opacity duration-150"
                                      style={{ 
                                        opacity: typeof settingsForm.watermarkOpacity === 'number' ? settingsForm.watermarkOpacity : 0.04 
                                      }}
                                    >
                                      {settingsForm.watermarkUrl ? (
                                        <img 
                                          src={settingsForm.watermarkUrl} 
                                          alt="Watermark Preview" 
                                          className="w-full max-h-[160px] object-contain grayscale" 
                                        />
                                      ) : settingsForm.logoUrl ? (
                                        <img 
                                          src={settingsForm.logoUrl} 
                                          alt="Watermark Preview" 
                                          className="w-full max-h-[160px] object-contain grayscale" 
                                        />
                                      ) : null}
                                    </div>
                                  )}

                                  {/* Letterhead Header */}
                                  <div className="relative z-10 border-b border-blue-900/30 pb-2 flex justify-between items-center gap-2">
                                    {settingsForm.logoUrl && (
                                      <div className="h-8 w-auto flex-shrink-0">
                                        <Logo logoUrl={settingsForm.logoUrl} className="h-full w-auto text-blue-900" alt="Logo" />
                                      </div>
                                    )}
                                    <div className="text-right text-[8px] text-slate-500 font-sans leading-tight ml-auto">
                                      <span className="font-bold text-slate-800 block text-[9px]">{settingsForm.name || 'Jubayer Machineries'}</span>
                                      <span>{settingsForm.phone1 || '01715-994956'}</span>
                                      <span className="block text-blue-800 font-semibold">{settingsForm.website || 'jubayermachineries.com'}</span>
                                    </div>
                                  </div>

                                  {/* Mock Document Content */}
                                  <div className="relative z-10 space-y-2 flex-1 pt-1 text-[9px]">
                                    <div className="bg-slate-100/90 p-1.5 rounded flex justify-between items-center border-l-2 border-blue-900 font-bold">
                                      <span className="text-blue-950 font-display uppercase tracking-wider text-[9px]">INVOICE</span>
                                      <span className="text-slate-600 font-mono text-[8px]">INV-2026-001</span>
                                    </div>

                                    <div className="text-slate-600 space-y-0.5 text-[8px]">
                                      <p className="font-bold text-slate-800">Bill To: Apex Holdings Ltd.</p>
                                      <p>Address: Konabari, Gazipur</p>
                                    </div>

                                    <div className="border border-slate-200 rounded overflow-hidden">
                                      <table className="w-full text-left text-[8px]">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                                          <tr>
                                            <th className="p-1">Item Description</th>
                                            <th className="p-1 text-right">Amount (BDT)</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 text-slate-600">
                                          <tr>
                                            <td className="p-1">Hitachi VRF Inverter 10 HP</td>
                                            <td className="p-1 text-right font-mono font-bold">Tk. 450,000</td>
                                          </tr>
                                          <tr>
                                            <td className="p-1">Copper Pipe 1/2" (100 RFT)</td>
                                            <td className="p-1 text-right font-mono font-bold">Tk. 25,000</td>
                                          </tr>
                                        </tbody>
                                      </table>
                                    </div>

                                    <div className="flex justify-between items-center pt-1 font-bold text-[9px] border-t border-slate-200">
                                      <span>Total Payable:</span>
                                      <span className="text-blue-900 font-black font-mono">Tk. 475,000</span>
                                    </div>
                                  </div>

                                  {/* Mock Footer Signatures */}
                                  <div className="relative z-10 pt-2 border-t border-slate-200 flex justify-between text-[7px] text-slate-400">
                                    <div>
                                      <p className="border-t border-slate-400 pt-0.5 font-bold text-slate-600">Customer Signature</p>
                                    </div>
                                    <div className="text-right">
                                      <p className="border-t border-blue-900 pt-0.5 font-bold text-blue-900">{settingsForm.signatureName || 'MD ZUBAIR HOSSEN'}</p>
                                      <p className="text-[6px] text-slate-500">{settingsForm.signatureLabel || 'Authorized Signatory'}</p>
                                    </div>
                                  </div>

                                </div>
                              </div>
                            )}
                          </div>

                        </div>

                        {/* Direct Save Button for Branding Card */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100">
                          <p className="text-[11px] text-slate-500">
                            {settingsForm.publicLogoUrl ? '✓ Custom public logo is active.' : 'Note: Upload your custom logo above to brand the public site.'}
                          </p>
                          <button
                            type="button"
                            onClick={handleSavePublicLogoOnly}
                            className="w-full sm:w-auto px-6 py-2.5 bg-blue-900 hover:bg-blue-950 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-2 transition-all active:scale-95"
                          >
                            <Save className="w-4 h-4" />
                            Save Branding & Logos
                          </button>
                        </div>
                      </div>

                      {/* 2. BUSINESS SHOWROOM METADATA & PREFERENCES */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-6">
                        <div className="border-b border-slate-100 pb-4">
                          <h3 className="text-sm font-bold text-slate-900 font-display">Showroom & Business Details</h3>
                          <p className="text-slate-400 text-[11px] mt-0.5">Update company name, address, hotline numbers, prefixes, and default terms.</p>
                        </div>

                      <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
                        {/* Row 1: Company Name & Slogan */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Company Brand Name</label>
                            <input
                              type="text"
                              value={settingsForm.name}
                              onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Corporate Vision Slogan</label>
                            <input
                              type="text"
                              value={settingsForm.slogan}
                              onChange={(e) => setSettingsForm({ ...settingsForm, slogan: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                        </div>

                        {/* Row 2: Address */}
                        <div className="space-y-1">
                          <label className="font-bold text-slate-700">Office / Showroom Physical Address</label>
                          <textarea
                            rows={2}
                            value={settingsForm.address}
                            onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                          />
                        </div>

                        {/* Row 3: Phones & Contacts */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Direct Hotline 1</label>
                            <input
                              type="text"
                              value={settingsForm.phone1}
                              onChange={(e) => setSettingsForm({ ...settingsForm, phone1: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Direct Hotline 2</label>
                            <input
                              type="text"
                              value={settingsForm.phone2}
                              onChange={(e) => setSettingsForm({ ...settingsForm, phone2: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Corporate Email</label>
                            <input
                              type="email"
                              value={settingsForm.email}
                              onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                        </div>

                        {/* Row 4: Website & Tax Rate */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="sm:col-span-2 space-y-1">
                            <label className="font-bold text-slate-700">Company Website</label>
                            <input
                              type="text"
                              value={settingsForm.website}
                              onChange={(e) => setSettingsForm({ ...settingsForm, website: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Standard VAT Rate (%)</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={settingsForm.taxRate === 0 ? '' : settingsForm.taxRate}
                              onChange={(e) => setSettingsForm({ ...settingsForm, taxRate: e.target.value === '' ? 0 : Number(e.target.value) })}
                              placeholder="0"
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                        </div>

                        {/* Row 5: Comprehensive Document, Voucher & Receipt Serial Settings */}
                        <div className="border-t border-slate-200 pt-4 mt-2 space-y-4">
                          <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                              <div>
                                <h4 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider">
                                  Serial Numbers &amp; Prefixes Settings (সিরিয়াল ও প্রিফিক্স সেটিংস)
                                </h4>
                                <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                                  Configure prefix &amp; starting serial number for Challans (9100+), Invoices, Quotations, Purchases, Daily Expenses, Owner Draw, and Money Receipts.
                                </p>
                              </div>
                            </div>

                            {/* Part A: Sales & Delivery Documents (Prefix + Starting Serial) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              {/* Quotation */}
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                                <label className="font-bold text-slate-800 block text-[11px]">Quotation</label>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Prefix</span>
                                  <input
                                    type="text"
                                    value={settingsForm.quotePrefix}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, quotePrefix: e.target.value })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono text-[10px]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Start Serial</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={settingsForm.quoteStartNumber ?? ''}
                                    placeholder="1"
                                    onChange={(e) => setSettingsForm({ ...settingsForm, quoteStartNumber: e.target.value === '' ? undefined : Math.max(1, Math.floor(Number(e.target.value))) })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono font-bold text-[10px]"
                                  />
                                </div>
                                <p className="text-[9px] font-mono text-slate-400 truncate">
                                  e.g. {settingsForm.quotePrefix || 'JM/QT/2026/'}{String(settingsForm.quoteStartNumber || 1).padStart(4, '0')}
                                </p>
                              </div>

                              {/* Challan (Default Start 9100) */}
                              <div className="bg-emerald-50/50 border border-emerald-200 rounded-lg p-2.5 space-y-2">
                                <label className="font-bold text-emerald-950 block text-[11px]">Challan (চালান)</label>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-emerald-700 font-semibold uppercase">Prefix</span>
                                  <input
                                    type="text"
                                    value={settingsForm.challanPrefix || ''}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, challanPrefix: e.target.value })}
                                    placeholder="JM/CH/2026/"
                                    className="w-full bg-white border border-emerald-200 rounded-md p-1.5 focus:border-emerald-700 focus:outline-hidden font-mono text-[10px]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-emerald-700 font-semibold uppercase">Start Serial</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={settingsForm.challanStartNumber ?? ''}
                                    placeholder="9100"
                                    onChange={(e) => setSettingsForm({ ...settingsForm, challanStartNumber: e.target.value === '' ? undefined : Math.max(1, Math.floor(Number(e.target.value))) })}
                                    className="w-full bg-white border border-emerald-200 rounded-md p-1.5 focus:border-emerald-700 focus:outline-hidden font-mono font-bold text-emerald-900 text-[10px]"
                                  />
                                </div>
                                <p className="text-[9px] font-mono text-emerald-700 font-semibold truncate">
                                  e.g. {settingsForm.challanPrefix || 'JM/CH/2026/'}{String(settingsForm.challanStartNumber || 9100).padStart(4, '0')}
                                </p>
                              </div>

                              {/* Invoice */}
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                                <label className="font-bold text-slate-800 block text-[11px]">Sales Invoice</label>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Prefix</span>
                                  <input
                                    type="text"
                                    value={settingsForm.invoicePrefix}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, invoicePrefix: e.target.value })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono text-[10px]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Start Serial</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={settingsForm.invoiceStartNumber ?? ''}
                                    placeholder="1"
                                    onChange={(e) => setSettingsForm({ ...settingsForm, invoiceStartNumber: e.target.value === '' ? undefined : Math.max(1, Math.floor(Number(e.target.value))) })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono font-bold text-[10px]"
                                  />
                                </div>
                                <p className="text-[9px] font-mono text-slate-400 truncate">
                                  e.g. {settingsForm.invoicePrefix || 'JM/INV/2026/'}{String(settingsForm.invoiceStartNumber || 1).padStart(4, '0')}
                                </p>
                              </div>
                            </div>

                            {/* Part B: Purchase, Daily Expenses, Owner Draw & Money Receipt Serial Settings */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                              {/* 1. Purchase Serial */}
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                                <label className="font-bold text-slate-900 block text-[11px]">Purchase Serial (PUR)</label>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Prefix</span>
                                  <input
                                    type="text"
                                    value={settingsForm.purchasePrefix ?? 'PUR/2026/'}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, purchasePrefix: e.target.value })}
                                    placeholder="PUR/2026/"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono text-[10px]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Start Serial</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={settingsForm.purchaseStartNumber ?? ''}
                                    placeholder="1"
                                    onChange={(e) => setSettingsForm({ ...settingsForm, purchaseStartNumber: e.target.value === '' ? undefined : Math.max(1, Math.floor(Number(e.target.value))) })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono font-bold text-[10px]"
                                  />
                                </div>
                                <p className="text-[9px] font-mono text-emerald-700 font-semibold truncate">
                                  e.g. {settingsForm.purchasePrefix ?? 'PUR/2026/'}{String(settingsForm.purchaseStartNumber || 1).padStart(3, '0')}
                                </p>
                              </div>

                              {/* 2. Daily Expenses Serial */}
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                                <label className="font-bold text-slate-900 block text-[11px]">Daily Expenses (EXP)</label>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Prefix</span>
                                  <input
                                    type="text"
                                    value={settingsForm.expensePrefix ?? 'EXP/2026/'}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, expensePrefix: e.target.value })}
                                    placeholder="EXP/2026/"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono text-[10px]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Start Serial</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={settingsForm.expenseStartNumber ?? ''}
                                    placeholder="1"
                                    onChange={(e) => setSettingsForm({ ...settingsForm, expenseStartNumber: e.target.value === '' ? undefined : Math.max(1, Math.floor(Number(e.target.value))) })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono font-bold text-[10px]"
                                  />
                                </div>
                                <p className="text-[9px] font-mono text-rose-700 font-semibold truncate">
                                  e.g. {settingsForm.expensePrefix ?? 'EXP/2026/'}{String(settingsForm.expenseStartNumber || 1).padStart(3, '0')}
                                </p>
                              </div>

                              {/* 3. Owner Draw Serial */}
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                                <label className="font-bold text-slate-900 block text-[11px]">Owner Draw (DRAW)</label>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Prefix</span>
                                  <input
                                    type="text"
                                    value={settingsForm.ownerDrawPrefix ?? 'DRAW/2026/'}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, ownerDrawPrefix: e.target.value })}
                                    placeholder="DRAW/2026/"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono text-[10px]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">Start Serial</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={settingsForm.ownerDrawStartNumber ?? ''}
                                    placeholder="1"
                                    onChange={(e) => setSettingsForm({ ...settingsForm, ownerDrawStartNumber: e.target.value === '' ? undefined : Math.max(1, Math.floor(Number(e.target.value))) })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-md p-1.5 focus:bg-white focus:outline-hidden font-mono font-bold text-[10px]"
                                  />
                                </div>
                                <p className="text-[9px] font-mono text-rose-800 font-semibold truncate">
                                  e.g. {settingsForm.ownerDrawPrefix ?? 'DRAW/2026/'}{String(settingsForm.ownerDrawStartNumber || 1).padStart(3, '0')}
                                </p>
                              </div>

                              {/* 4. Money Receipt Serial */}
                              <div className="bg-indigo-50/50 border border-indigo-200 rounded-lg p-2.5 space-y-2">
                                <label className="font-bold text-indigo-950 block text-[11px]">Money Receipt (MR)</label>
                                <div className="space-y-1">
                                  <span className="text-[9px] text-indigo-700 font-semibold uppercase">Prefix</span>
                                  <input
                                    type="text"
                                    value={settingsForm.moneyReceiptPrefix ?? 'MR-'}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, moneyReceiptPrefix: e.target.value })}
                                    placeholder="MR-"
                                    className="w-full bg-white border border-indigo-200 rounded-md p-1.5 focus:border-indigo-700 focus:outline-hidden font-mono text-[10px]"
                                  />
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 items-end">
                                  <div className="space-y-1">
                                    <span className="text-[9px] text-indigo-700 font-semibold uppercase">Start Serial</span>
                                    <input
                                      type="number"
                                      min={1}
                                      value={settingsForm.moneyReceiptStartNumber ?? ''}
                                      placeholder="1001"
                                      onChange={(e) => setSettingsForm({ ...settingsForm, moneyReceiptStartNumber: e.target.value === '' ? undefined : Math.max(1, Math.floor(Number(e.target.value))) })}
                                      className="w-full bg-white border border-indigo-200 rounded-md p-1.5 focus:border-indigo-700 focus:outline-hidden font-mono font-bold text-indigo-900 text-[10px]"
                                    />
                                  </div>
                                  <label className="flex items-center gap-1 bg-white border border-indigo-200 rounded-md px-1.5 py-1.5 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={settingsForm.moneyReceiptIncludeDate !== false && settingsForm.moneyReceiptIncludeDate !== 0}
                                      onChange={(e) => setSettingsForm({ ...settingsForm, moneyReceiptIncludeDate: e.target.checked ? 1 : 0 })}
                                      className="w-3.5 h-3.5 accent-indigo-700 cursor-pointer"
                                    />
                                    <span className="text-[9px] font-bold text-indigo-900">+Date</span>
                                  </label>
                                </div>
                                <p className="text-[9px] font-mono text-indigo-700 font-semibold truncate">
                                  e.g. {settingsForm.moneyReceiptPrefix ?? 'MR-'}{(settingsForm.moneyReceiptIncludeDate !== false && settingsForm.moneyReceiptIncludeDate !== 0) ? `${new Date().toISOString().split('T')[0].replace(/-/g, '')}-` : ''}{String(settingsForm.moneyReceiptStartNumber || 1001).padStart(4, '0')}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Default terms and condition block */}
                        <div className="space-y-1 border-t border-slate-100 pt-3">
                          <label className="font-bold text-slate-700">Default Terms & Conditions on Printouts</label>
                          <textarea
                            rows={3}
                            value={settingsForm.terms}
                            onChange={(e) => setSettingsForm({ ...settingsForm, terms: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-mono text-[10px] leading-relaxed"
                          />
                        </div>

                        {/* Signatures */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-3">
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Default Signing Authority Name</label>
                            <input
                              type="text"
                              value={settingsForm.signatureName}
                              onChange={(e) => setSettingsForm({ ...settingsForm, signatureName: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-700">Authority Title Designation</label>
                            <input
                              type="text"
                              value={settingsForm.signatureLabel}
                              onChange={(e) => setSettingsForm({ ...settingsForm, signatureLabel: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 focus:bg-white focus:outline-hidden font-semibold"
                            />
                          </div>
                        </div>

                        {/* Quotation Maker Default Settings */}
                        <div className="border-t border-slate-200 pt-5 mt-2 space-y-4">
                          <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl p-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/70 pb-2.5">
                              <div className="flex items-center gap-2">
                                <FileText className="w-4 h-4 text-blue-900 shrink-0" />
                                <div>
                                  <h4 className="font-extrabold text-xs text-blue-950 uppercase tracking-wider">
                                    Quotation Maker Settings
                                  </h4>
                                  <p className="text-[10px] text-slate-600 font-medium">
                                    Configure default prefix, validity, VAT, subject, paragraphs, and terms automatically applied when creating a new Quotation.
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* Row A: Prefix, Default Status, Validity Days, Default VAT Rate */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                              <div className="space-y-1">
                                <label className="font-bold text-slate-700">Quotation Prefix</label>
                                <input
                                  type="text"
                                  value={settingsForm.quotePrefix || ''}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, quotePrefix: e.target.value })}
                                  placeholder="JM/QT/2026/"
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden font-mono text-[11px]"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="font-bold text-slate-700">Default Status</label>
                                <select
                                  value={settingsForm.quoteDefaultStatus || 'Sent'}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, quoteDefaultStatus: e.target.value as 'Sent' | 'Draft' })}
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden font-semibold text-slate-800 cursor-pointer"
                                >
                                  <option value="Sent">Sent</option>
                                  <option value="Draft">Draft</option>
                                </select>
                              </div>

                              <div className="space-y-1">
                                <label className="font-bold text-slate-700">Validity Period (Days)</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={365}
                                  value={settingsForm.quoteValidityDays ?? 15}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, quoteValidityDays: Math.max(1, Number(e.target.value) || 15) })}
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden font-mono font-bold text-slate-900"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="font-bold text-slate-700">Quotation VAT (%)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="any"
                                  value={settingsForm.quoteTaxRate === undefined || settingsForm.quoteTaxRate === null ? settingsForm.taxRate : settingsForm.quoteTaxRate}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, quoteTaxRate: e.target.value === '' ? 0 : Number(e.target.value) })}
                                  placeholder="0"
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden font-mono font-bold text-slate-900"
                                />
                              </div>
                            </div>

                            {/* Row B: Default VAT toggle & Salutation */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                              <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={settingsForm.quoteVatEnabled !== false && settingsForm.quoteVatEnabled !== 0}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, quoteVatEnabled: e.target.checked ? 1 : 0 })}
                                  className="w-4 h-4 rounded border-slate-300 text-blue-900 accent-blue-900 cursor-pointer"
                                />
                                <span className="font-bold text-slate-800 text-[11px]">
                                  Include VAT by Default on Quotations
                                </span>
                              </label>

                              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                  <label className="font-bold text-slate-700">Default Salutation</label>
                                  <input
                                    type="text"
                                    value={settingsForm.quoteDefaultSalutation ?? 'Dear Sir,'}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, quoteDefaultSalutation: e.target.value })}
                                    placeholder="Dear Sir,"
                                    className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden font-semibold"
                                  />
                                </div>
                                <div className="sm:col-span-2 space-y-1">
                                  <label className="font-bold text-slate-700">Default Quotation Subject Line</label>
                                  <input
                                    type="text"
                                    value={settingsForm.quoteDefaultSubject ?? ''}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, quoteDefaultSubject: e.target.value })}
                                    placeholder="Quotation for Supply and Commissioning of Screw Air Compressor System"
                                    className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden font-semibold"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Row C: Default Opening & Closing Paragraphs */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="font-bold text-slate-700">Default Opening Paragraph</label>
                                <textarea
                                  rows={3}
                                  value={settingsForm.quoteOpeningParagraph ?? ''}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, quoteOpeningParagraph: e.target.value })}
                                  placeholder="Introductory paragraph shown above the Quotation table..."
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden text-[11px] leading-relaxed"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="font-bold text-slate-700">Default Closing Paragraph</label>
                                <textarea
                                  rows={3}
                                  value={settingsForm.quoteClosingParagraph ?? ''}
                                  onChange={(e) => setSettingsForm({ ...settingsForm, quoteClosingParagraph: e.target.value })}
                                  placeholder="Closing note shown below the Quotation items..."
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden text-[11px] leading-relaxed"
                                />
                              </div>
                            </div>

                            {/* Row D: Default Quotation Terms & Conditions */}
                            <div className="space-y-1">
                              <label className="font-bold text-slate-700">Default Quotation Terms &amp; Conditions</label>
                              <textarea
                                rows={3}
                                value={settingsForm.quoteTerms ?? ''}
                                onChange={(e) => setSettingsForm({ ...settingsForm, quoteTerms: e.target.value })}
                                placeholder="Leave blank to use the global Default Terms & Conditions above..."
                                className="w-full bg-white border border-slate-200 rounded-lg p-2 focus:border-blue-900 focus:outline-hidden font-mono text-[10px] leading-relaxed"
                              />
                            </div>

                            {/* Row E: Quotation Admin Signature Icon / Stamp (Uploaded to cPanel) */}
                            <div className="bg-white border border-blue-200/80 rounded-xl p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                <div className="flex items-center gap-2">
                                  <PenTool className="w-4 h-4 text-blue-800 shrink-0" />
                                  <div>
                                    <h5 className="font-bold text-slate-800 text-xs">
                                      Quotation Admin Signature Icon / Stamp (কোটিশনে অ্যাডমিনের স্বাক্ষরের আইকন)
                                    </h5>
                                    <p className="text-[10px] text-slate-500">
                                      Upload a PNG/SVG/JPG signature image directly to cPanel <code>/uploads/</code> to display automatically above the Admin Signature on Quotations.
                                    </p>
                                  </div>
                                </div>
                                {settingsForm.challanSignatureUrl && (
                                  <button
                                    type="button"
                                    onClick={handleClearChallanSignature}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Remove Icon
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                                <div className="space-y-2.5">
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => challanSignatureFileInputRef.current?.click()}
                                      disabled={isUploadingChallanSignature}
                                      className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-900 hover:bg-blue-950 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-all active:scale-98 ${isUploadingChallanSignature ? 'opacity-60 pointer-events-none' : ''}`}
                                    >
                                      <Upload className={`w-4 h-4 ${isUploadingChallanSignature ? 'animate-bounce' : ''}`} />
                                      <span>{isUploadingChallanSignature ? 'Uploading to cPanel...' : 'Upload Signature Icon to cPanel'}</span>
                                    </button>
                                    <input
                                      ref={challanSignatureFileInputRef}
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = '';
                                        if (file) handleChallanSignatureFileUpload(file);
                                      }}
                                      className="hidden"
                                      disabled={isUploadingChallanSignature}
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <span className="text-[10px] text-slate-500 font-semibold">Or Direct Signature Image URL:</span>
                                    <input
                                      type="text"
                                      placeholder="e.g. /uploads/img_signature.png or https://example.com/sign.png"
                                      value={settingsForm.challanSignatureUrl || ''}
                                      onChange={(e) => setSettingsForm({ ...settingsForm, challanSignatureUrl: e.target.value })}
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-[11px] font-mono focus:bg-white focus:border-blue-900 focus:outline-hidden"
                                    />
                                  </div>
                                  <p className="text-[9px] text-slate-400 leading-relaxed">
                                    * Transparent background PNG works best. Automatically synced to cPanel server storage &amp; database.
                                  </p>
                                </div>

                                {/* Live Quotation Admin Signature Preview */}
                                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 flex flex-col items-end justify-end min-h-[116px]">
                                  <span className="text-[9px] uppercase tracking-wider font-bold text-slate-400 self-start mb-1">
                                    Quotation Signature Preview
                                  </span>
                                  <div className="w-44 text-right mt-auto">
                                    <div className="h-12 w-full flex items-end justify-end pb-1 border-b-2 border-slate-900 mb-1">
                                      {settingsForm.challanSignatureUrl ? (
                                        <Logo
                                          logoUrl={settingsForm.challanSignatureUrl}
                                          alt="Admin Signature Icon"
                                          className="max-h-11 max-w-[150px] ml-auto mix-blend-multiply"
                                        />
                                      ) : (
                                        <span className="text-[10px] italic text-slate-400">No signature icon uploaded</span>
                                      )}
                                    </div>
                                    <p className="font-black text-slate-900 text-[11px] leading-none">
                                      {settingsForm.signatureName || 'MD MAHI UDDIN'}
                                    </p>
                                    <p className="text-[9px] text-slate-700 font-mono font-bold mt-0.5">
                                      Mob: {staffUsers.find(s => s.role === 'ADMIN')?.phone || settingsForm.phone1 || '01715-994956'}
                                    </p>
                                    <p className="text-[9px] text-slate-500 uppercase font-bold mt-0.5">
                                      {settingsForm.signatureLabel || 'Managing Director'}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Feedback messages */}
                        {settingsSavedFeedback && (
                          <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-center flex items-center justify-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Company logo, watermark, and settings saved successfully!
                          </p>
                        )}

                        <div className="flex justify-end gap-3 pt-3">
                          <button
                            type="button"
                            onClick={() => setSettingsForm(settings)}
                            className="px-4 py-2 text-slate-500 font-semibold cursor-pointer"
                          >
                            Reset Form
                          </button>
                          
                          <button
                            type="submit"
                            className="px-6 py-2.5 bg-blue-900 hover:bg-blue-950 text-white font-bold uppercase tracking-wider rounded-xl shadow-xs cursor-pointer flex items-center gap-2 transition-all active:scale-95"
                          >
                            <Save className="w-4 h-4" />
                            Save & Sync to cPanel
                          </button>
                        </div>
                      </form>
                      </div>
                  </div>
                )}
                </>
              )}

            </div>

            {/* Admin page copyright */}
            <footer className="bg-white border-t border-slate-200 py-4 px-8 flex justify-between items-center text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono no-print">
              <span>Jubayer Machineries Dashboard</span>
              <span>"Your Problem Solution is Sustainable Partner"</span>
            </footer>
          </main>
        </div>
      )}

      {/* DATABASE HEALTH DIAGNOSTICS MODAL */}
      {isDbHealthModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[85vh] sm:max-h-[88vh] flex flex-col overflow-hidden border border-slate-200 my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold font-display">Database & Server Health Check</h3>
                  <span className="text-[10px] text-slate-400 font-mono">Jubayer Machineries Diagnostics</span>
                </div>
              </div>
              <button
                onClick={() => setIsDbHealthModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 flex-1 overflow-y-auto">
              {isCheckingDb ? (
                <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                  <RefreshCw className="w-10 h-10 text-blue-600 animate-spin" />
                  <span className="text-sm font-bold text-slate-800">Testing Database Connection...</span>
                  <span className="text-xs text-slate-500">Verifying database connection and table records...</span>
                </div>
              ) : dbHealthData ? (
                <div className="space-y-4">
                  {/* Status Banner */}
                  <div className={`p-4 rounded-xl border flex items-start gap-3 ${
                    dbHealthData.connected && dbHealthData.status === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}>
                    {dbHealthData.connected && dbHealthData.status === 'ok' ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-6 h-6 text-rose-600 flex-shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h4 className="font-bold text-sm">
                        {dbHealthData.connected ? 'Database Connected & Fully Functional' : 'Database Connection Issue'}
                      </h4>
                      <p className="text-xs mt-0.5 opacity-90">
                        {dbHealthData.connected 
                          ? 'Database is connected and real-time sync is active.' 
                          : (dbHealthData.error || 'Could not reach database server.')}
                      </p>
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Database Engine</span>
                      <span className="font-bold text-slate-800 block truncate flex items-center gap-1.5">
                        <Server className="w-3.5 h-3.5 text-blue-600" />
                        {dbHealthData.database || 'SQL Database'}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Response Latency</span>
                      <span className="font-bold text-emerald-700 block flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {dbHealthData.latencyMs !== undefined ? `${dbHealthData.latencyMs} ms (Fast)` : 'Active'}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Uploads Storage</span>
                      <span className="font-bold text-slate-800 block flex items-center gap-1.5">
                        <HardDrive className="w-3.5 h-3.5 text-teal-600" />
                        {dbHealthData.uploadsFolderWritable !== false ? 'Writable (/uploads/)' : 'Restricted'}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Last Verified</span>
                      <span className="font-mono text-[11px] text-slate-600 block">
                        {new Date(dbHealthData.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>

                  {/* Table Record Counts */}
                  {dbHealthData.tables && (
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">
                        Database Tables & Row Counts:
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        <div className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between items-center">
                          <span className="text-slate-600 font-medium">Products:</span>
                          <span className="font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded text-xs">
                            {dbHealthData.tables.products ?? 0}
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between items-center">
                          <span className="text-slate-600 font-medium">Customers:</span>
                          <span className="font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded text-xs">
                            {dbHealthData.tables.customers ?? 0}
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between items-center">
                          <span className="text-slate-600 font-medium">Documents:</span>
                          <span className="font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded text-xs">
                            {dbHealthData.tables.documents ?? 0}
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between items-center">
                          <span className="text-slate-600 font-medium">Staff Accounts:</span>
                          <span className="font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded text-xs">
                            {dbHealthData.tables.staff_users ?? 0}
                          </span>
                        </div>
                        {dbHealthData.tables.field_dispatches !== undefined && (
                          <div className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between items-center">
                            <span className="text-slate-600 font-medium">Dispatches:</span>
                            <span className="font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded text-xs">
                              {dbHealthData.tables.field_dispatches ?? 0}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex justify-between items-center">
              <button
                type="button"
                onClick={handleCheckDatabase}
                disabled={isCheckingDb}
                className="px-4 py-2 bg-blue-900 hover:bg-blue-950 text-white rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingDb ? 'animate-spin' : ''}`} />
                Re-Test Connection
              </button>
              <button
                type="button"
                onClick={() => setIsDbHealthModalOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SQL Live Database Export & Sync Modal */}
      <SqlExportModal
        isOpen={isSqlModalOpen}
        onClose={() => setIsSqlModalOpen(false)}
        products={products}
        customers={customers}
        documents={documents}
        staffUsers={staffUsers}
        settings={settings}
        dispatches={dispatches}
        suppliers={suppliers}
        purchases={purchases}
        salesReturns={salesReturns}
        expenses={expenses}
      />

    </div>
  );
}
