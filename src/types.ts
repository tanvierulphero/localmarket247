export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category?: string;
  crossReference?: string;
  measurement?: string;
  warehouse?: string;
  rack?: string;
  shelf?: string;
  brand: string;
  price: number;
  costPrice?: number; // Cost Price / Buying Cost
  stock: number;
  unit: string;
  description: string;
  specs: ProductSpec[];
  imageUrl: string;
}

// Dedicated Custom Public Showcase Catalog Product (Completely separated from Inventory)
export interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  brand: string;
  price: number;
  callForPrice?: boolean; // If true, display "Call for Price / Negotiable"
  badge?: string;         // e.g. "Featured", "Hot Deal", "Best Seller", "New Arrival"
  description: string;
  specs: ProductSpec[];
  imageUrl: string;
  status: 'active' | 'hidden';
  displayOrder?: number;
  createdAt?: string;
}

export interface Customer {
  id: string;
  companyId?: string; // e.g. COMP-1001
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  createdAt?: string;
  notes?: string;
}

export type DocumentType = 'QUOTATION' | 'BILL' | 'INVOICE' | 'CHALLAN';

export type ExpensePaymentMethod = 'Cash' | 'Bank Transfer' | 'bKash/Nagad' | 'Cheque';

export interface Expense {
  id: string;
  expenseNumber: string; // e.g. EXP/2026/001
  date: string;          // YYYY-MM-DD
  category: string;
  title: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  paidBy: string;
  staffId?: string;
  referenceNo?: string;
  notes?: string;
  receiptUrl?: string;
  createdAt?: string;
}

export interface SalesReturn {
  id: string;
  returnNumber: string; // e.g. RET/2026/001
  returnDate: string;   // e.g. 2026-09-26
  originalDocId?: string;
  originalDocNumber?: string;
  customerId: string;
  customerName: string;
  customerCompany?: string;
  customerPhone?: string;
  productId: string;
  productName: string;
  sku?: string;
  partsNumber?: string;
  brand?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  refundAmount: number;
  deductFromDue: boolean;
  restocked: boolean;
  reason: string;
  notes?: string;
  createdAt?: string;
}

export type DocumentStatus = 
  | 'Draft' 
  | 'Sent' 
  | 'Paid' 
  | 'Partially Paid'
  | 'Unpaid' 
  | 'Overdue' 
  | 'Accepted' 
  | 'Declined'
  | 'Active';

export type UserRole = 'ADMIN' | 'MANAGER' | 'SALESMAN' | 'STAFF' | 'CUSTOM';

export type PermissionKey =
  | 'view_overview'
  | 'view_inventory'
  | 'manage_inventory'
  | 'view_purchases'
  | 'manage_purchases'
  | 'view_customers'
  | 'manage_customers'
  | 'view_documents'
  | 'create_documents'
  | 'edit_documents'
  | 'delete_documents'
  | 'view_reports'
  | 'view_due_ledger'
  | 'manage_due_ledger'
  | 'view_staff_management'
  | 'manage_settings'
  | 'view_field_dispatch'
  | 'manage_field_dispatch'
  | 'view_company_profiles'
  | 'manage_company_profiles'
  | 'view_expenses'
  | 'manage_expenses'
  | 'view_owner_draw'
  | 'manage_owner_draw'
  | 'manage_public_catalog';

export interface Supplier {
  id: string;
  supplierId?: string; // e.g. SUP-1001
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  contactPerson?: string;
  notes?: string;
  createdAt?: string;
}

export interface PurchaseItem {
  id: string;
  productId: string;
  productName: string;
  sku?: string;
  brand?: string;
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
}

export type PurchasePaymentStatus = 'Paid' | 'Partial' | 'Due';
export type PurchaseStatus = 'Received' | 'Ordered' | 'Pending' | 'Cancelled';

export interface Purchase {
  id: string;
  purchaseNumber: string; // e.g. PUR/2026/0001
  supplierInvoiceNo?: string; // e.g. INV-8849
  supplierId: string;
  supplierName: string;
  supplierCompany: string;
  supplierPhone: string;
  supplierEmail?: string;
  supplierAddress?: string;
  purchaseDate: string;
  items: PurchaseItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discount: number;
  shippingCost: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: PurchasePaymentStatus;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'bKash/Nagad' | 'Cheque';
  status: PurchaseStatus;
  notes?: string;
  createdAt?: string;
}

export interface FieldDispatchItem {
  id: string;
  productId: string;
  productName: string;
  brand: string;
  unit: string;
  issuedQty: number;   // Total items taken out by staff
  soldQty: number;     // Items sold/used on site
  returnedQty: number; // Items returned back to warehouse
  unitPrice: number;
  totalPrice: number;
}

export type FieldDispatchStatus = 'Completed' | 'Pending' | 'In Progress' | 'Cancelled';
export type FieldPaymentStatus = 'Paid' | 'Partial' | 'Due';

export interface FieldDispatch {
  id: string;
  date: string;              // Date of entry (YYYY-MM-DD)
  staffId?: string;          // Staff ID if linked
  staffName: string;         // Staff / Employee Name
  customerId?: string;       // Customer ID if linked
  companyName: string;       // Company / Client Name
  address: string;           // Address / Site Location
  phone?: string;            // Contact Phone Number
  description: string;       // Job / Service Details
  billNo: string;            // Bill / Memo / Voucher No
  billAmount: number;        // Total Bill Amount
  paidAmount: number;        // Paid / Received Amount
  dueAmount: number;         // Due Amount
  expenseAmount: number;     // Staff Field Expense / Conveyance
  expenseDetails?: string;   // Expense Details
  paymentStatus: FieldPaymentStatus; // Payment Status (Paid | Partial | Due)
  paymentMethod: 'Cash' | 'Bank Transfer' | 'bKash/Nagad' | 'Cheque'; // Payment Method
  status: FieldDispatchStatus; // Service Status (Completed | Pending | In Progress)
  notes?: string;            // Additional Notes
  createdAt?: string;

  // Backward compatibility fields
  dispatchNumber?: string;
  dispatchDate?: string;
  customerName?: string;
  customerCompany?: string;
  customerPhone?: string;
  purpose?: string;
  returnDate?: string | null;
  items?: FieldDispatchItem[];
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  passcode: string;
  role: UserRole;
  designation: string;
  status: 'Active' | 'Inactive';
  permissions: PermissionKey[];
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  productId?: string;
  name: string;
  brand: string;
  quantity: number;
  price: number;
  total: number;
  unit: string;
  warrantyMonths?: number; // e.g. 12, 18, 24
  warrantyExpiryDate?: string; // e.g. "2027-09-25"
  isCustom?: boolean; // If true, custom spare part or item row with zero inventory and zero purchase impact
}

export interface Document {
  id: string;
  type: DocumentType;
  docNumber: string; // e.g. JM-2026-0001
  date: string;
  dueDate?: string; // invoice/bill
  customerId: string;
  customerName: string;
  customerCompany: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  
  // Specific to Quotation / Challan
  subject?: string;
  salutation?: string;
  openingParagraph?: string;
  closingParagraph?: string;
  
  // General Document Fields
  items: DocumentItem[];
  subtotal: number;
  taxRate: number; // percentage
  taxAmount: number;
  discount: number; // flat amount
  total: number;
  paidAmount?: number; // Outstanding/Due Ledger tracking
  dueAmount?: number;  // Outstanding/Due Ledger tracking
  status: DocumentStatus;
  terms: string;
  notes?: string;
  signatureLabel: string;
  signatureName: string;
  vatEnabled?: boolean | number;
  termsEnabled?: boolean | number;
}

export interface BusinessSettings {
  name: string;
  slogan: string;
  address: string;
  phone1: string;
  phone2: string;
  email: string;
  website: string;
  invoicePrefix: string;
  quotePrefix: string;
  billPrefix: string;
  taxRate: number;
  terms: string;
  signatureName: string;
  signatureLabel: string;
  logoUrl?: string;
  publicLogoUrl?: string;
  watermarkUrl?: string;
  faviconUrl?: string;
  challanPrefix?: string;
  watermarkOpacity?: number; // e.g. 0.04 to 0.20
  showWatermark?: boolean | number;
  // 1-Click Social Media & Instant Contact Links for Public Website
  whatsapp?: string;     // e.g. 01715-994956 or +8801715994956
  messengerUrl?: string; // e.g. https://m.me/yourpage or page URL
  facebookUrl?: string;  // e.g. https://facebook.com/yourpage
  telegramUrl?: string;  // e.g. https://t.me/yourusername
  // Quotation Maker Default Settings (configured in Showroom Settings)
  quoteDefaultStatus?: 'Sent' | 'Draft';
  quoteValidityDays?: number;
  quoteVatEnabled?: boolean | number;
  quoteTaxRate?: number;
  quoteDefaultSubject?: string;
  quoteDefaultSalutation?: string;
  quoteOpeningParagraph?: string;
  quoteClosingParagraph?: string;
  quoteTerms?: string;
  // Delivery Challan Default Settings (configured in Showroom Settings)
  challanTitle?: string;
  challanDefaultStatus?: 'Active' | 'Draft';
  challanDefaultSubject?: string;
  challanOpeningParagraph?: string;
  challanClosingParagraph?: string;
  challanTerms?: string;
  challanTermsEnabled?: boolean | number;
  challanShowPrices?: boolean | number;
  challanReceiverLabel?: string;
  challanSignatureUrl?: string;
  // Document & Module Serial Number Configuration (Showroom Settings)
  invoiceStartNumber?: number;
  quoteStartNumber?: number;
  billStartNumber?: number;
  challanStartNumber?: number;
  purchasePrefix?: string;
  purchaseStartNumber?: number;
  expensePrefix?: string;
  expenseStartNumber?: number;
  ownerDrawPrefix?: string;
  ownerDrawStartNumber?: number;
  moneyReceiptPrefix?: string;
  moneyReceiptIncludeDate?: boolean | number;
  moneyReceiptStartNumber?: number;
}
