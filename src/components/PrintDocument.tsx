import { useState, useEffect } from 'react';
import { Document, BusinessSettings, StaffUser } from '../types';
import { Mail, Phone, Globe, MapPin, Printer, Download, ArrowLeft, Loader2, CheckCircle2, Receipt, FileText, UserCheck, Edit2, Check, Truck, Layers } from 'lucide-react';
import Logo from './Logo';
import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';
import { formatDateDMY } from '../lib/dateFormat';

interface PrintDocumentProps {
  document: Document;
  documents?: Document[];
  settings: BusinessSettings;
  currentUser?: StaffUser | null;
  staffUsers?: StaffUser[];
  onBack?: () => void;
  onViewDocument?: (doc: Document) => void;
  onCreateBill?: (challan: Document) => void;
  onCreateInvoice?: (challan: Document) => void;
  onCreateChallan?: (invoice: Document) => void;
  onSaveDocument?: (doc: Document) => void;
}

function getStaffDesignation(user?: StaffUser | null, settings?: BusinessSettings): string {
  if (!user) return settings?.signatureLabel || 'Authorized Signatory';
  if (user.designation) return user.designation;
  if (user.role === 'ADMIN') return 'Managing Director & Owner';
  if (user.role === 'MANAGER') return 'Operations Manager';
  if (user.role === 'SALESMAN') return 'Senior Sales Executive';
  if (user.role === 'STAFF') return 'Store & Inventory Keeper';
  return settings?.signatureLabel || 'Authorized Signatory';
}

// Convert numbers to Bangladeshi/Indian format words (Taka Only)
function numberToWords(num: number): string {
  const integerPart = Math.floor(num);
  if (integerPart === 0) return 'Zero Taka Only';

  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const grp = (n: number): string => {
    let s = '';
    const h = Math.floor(n / 100);
    const t = n % 100;
    if (h) {
      s += a[h] + ' Hundred ';
    }
    if (t) {
      if (s !== '') s += 'and ';
      if (t < 20) {
        s += a[t];
      } else {
        s += b[Math.floor(t / 10)] + (t % 10 ? '-' + a[t % 10] : '');
      }
    }
    return s.trim();
  };

  let rem = integerPart;
  let words = '';

  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;

  const lakh = Math.floor(rem / 100000);
  rem %= 100000;

  const thousand = Math.floor(rem / 1000);
  rem %= 1000;

  const hundred = Math.floor(rem / 100);
  rem %= 100;

  if (crore) {
    words += grp(crore) + ' Crore ';
  }
  if (lakh) {
    words += grp(lakh) + ' Lakh ';
  }
  if (thousand) {
    words += grp(thousand) + ' Thousand ';
  }
  if (hundred) {
    words += grp(hundred) + ' Hundred ';
  }
  if (rem) {
    if (words !== '') words += 'and ';
    if (rem < 20) {
      words += a[rem] + ' ';
    } else {
      words += b[Math.floor(rem / 10)] + (rem % 10 ? '-' + a[rem % 10] : '') + ' ';
    }
  }

  return words.trim() + ' Taka Only';
}

export default function PrintDocument({ 
  document, 
  documents,
  settings, 
  currentUser, 
  staffUsers, 
  onBack, 
  onViewDocument,
  onCreateBill, 
  onCreateInvoice,
  onCreateChallan,
  onSaveDocument
}: PrintDocumentProps) {
  const [isGeneratingWord, setIsGeneratingWord] = useState(false);
  const [wordSuccessNotice, setWordSuccessNotice] = useState(false);
  const [isCustomizingSignatory, setIsCustomizingSignatory] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const isQuotation = document.type === 'QUOTATION';
  const isInvoice = document.type === 'INVOICE';
  const isBill = document.type === 'BILL';
  const isChallan = document.type === 'CHALLAN';

  // MD (Managing Director) Signatory - always used for Quotations regardless of logged-in account
  const mdStaff = (staffUsers || []).find(s => s.role === 'ADMIN' && s.status !== 'Inactive') || (staffUsers || []).find(s => s.role === 'ADMIN');
  const mdSigName = settings.signatureName?.trim() || mdStaff?.name || 'MD MAHI UDDIN';
  const mdSigLabel = settings.signatureLabel?.trim() || (mdStaff ? getStaffDesignation(mdStaff, settings) : 'Managing Director');
  const mdPhone = mdStaff?.phone?.trim() || settings.phone1?.trim() || '01715-994956';

  // Dynamic signature state - Quotations always use MD's signature; other docs reflect currentUser
  const [signatureName, setSignatureName] = useState<string>(() => {
    if (isQuotation) return mdSigName;
    return currentUser?.name || document.signatureName || mdSigName;
  });
  const [signatureLabel, setSignatureLabel] = useState<string>(() => {
    if (isQuotation) return mdSigLabel;
    return (currentUser ? getStaffDesignation(currentUser, settings) : (document.signatureLabel || settings.signatureLabel || 'Authorized Signatory'));
  });
  const [selectedStaffId, setSelectedStaffId] = useState<string>(() => {
    if (isQuotation) return mdStaff?.id || 'custom';
    if (currentUser) return currentUser.id;
    return 'custom';
  });

  // Automatically enforce MD signature for Quotations or update from currentUser on other documents
  useEffect(() => {
    if (isQuotation) {
      setSelectedStaffId(mdStaff?.id || 'custom');
      setSignatureName(mdSigName);
      setSignatureLabel(mdSigLabel);
      setIsCustomizingSignatory(false);
    } else if (currentUser) {
      setSelectedStaffId(currentUser.id);
      setSignatureName(currentUser.name);
      setSignatureLabel(getStaffDesignation(currentUser, settings));
    } else if (document.signatureName) {
      setSelectedStaffId('doc');
      setSignatureName(document.signatureName);
      setSignatureLabel(document.signatureLabel || settings.signatureLabel || 'Authorized Signatory');
    }
  }, [currentUser, document.id, isQuotation, mdSigName, mdSigLabel]);

  const showMdPhone = Boolean(
    mdPhone && (
      isQuotation ||
      /mahi\s*uddin/i.test(signatureName) ||
      signatureName.trim().toLowerCase() === mdSigName.trim().toLowerCase()
    )
  );

  const handleSelectSignatory = (staffId: string) => {
    setSelectedStaffId(staffId);
    if (staffId === 'custom') {
      setIsCustomizingSignatory(true);
      return;
    }
    if (staffId === 'doc') {
      setSignatureName(document.signatureName || settings.signatureName || 'MD MAHI UDDIN');
      setSignatureLabel(document.signatureLabel || settings.signatureLabel || 'Authorized Signatory');
      return;
    }
    const staff = (staffUsers || []).find(s => s.id === staffId);
    if (staff) {
      setSignatureName(staff.name);
      setSignatureLabel(getStaffDesignation(staff, settings));
    }
  };

  const handleSaveSignatoryToDocument = () => {
    if (onSaveDocument) {
      onSaveDocument({
        ...document,
        signatureName,
        signatureLabel
      });
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    }
  };

  // Format document titles for presentation
  const getDocTitle = () => {
    switch (document.type) {
      case 'QUOTATION': return 'QUOTATION';
      case 'CHALLAN': return settings.challanTitle?.trim() || 'DELIVERY CHALLAN';
      case 'BILL': return 'BILL';
      case 'INVOICE': return 'INVOICE';
      default: return 'DOCUMENT';
    }
  };
  const showChallanPrices = settings.challanShowPrices === true || settings.challanShowPrices === 1;
  const hidePrices = isChallan && !showChallanPrices;
  const receiverSignatureLabel = settings.challanReceiverLabel?.trim() || "Receiver's Signature";

  const formatCurrentDateTime = () => {
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const timeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
    return `${dateStr}, ${timeStr}`;
  };

  const [printDateTime, setPrintDateTime] = useState<string>(formatCurrentDateTime);

  // Native high-fidelity print on the main window directly using exact A4 styles
  const handlePrint = () => {
    setPrintDateTime(formatCurrentDateTime());
    setTimeout(() => {
      window.print();
    }, 50);
  };

  // Helper function to dynamically generate a high-res PNG base64 representation of our exact Jubayer Machineries logo
  const getLogoBase64Png = (): Promise<string> => {
    return new Promise((resolve) => {
      const svgString = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">
          <rect width="200" height="200" fill="#ffffff" />
          <!-- 1. BACKGROUND: DIAGONAL INDUSTRIAL WRENCH -->
          <g opacity="0.18">
            <line x1="45" y1="155" x2="140" y2="60" stroke="#475569" stroke-width="14" stroke-linecap="round" />
            <line x1="45" y1="155" x2="140" y2="60" stroke="#ffffff" stroke-width="4" stroke-linecap="round" />
            <g transform="translate(142, 58) rotate(-45)">
              <circle cx="0" cy="0" r="16" fill="#475569" />
              <rect x="-16" y="-8" width="20" height="16" fill="#ffffff" />
              <polygon points="-6,-12 -6,12 16,0" fill="#ffffff" />
            </g>
            <g transform="translate(42, 158) rotate(-45)">
              <circle cx="0" cy="0" r="14" fill="#475569" />
              <circle cx="0" cy="0" r="7" fill="#ffffff" />
            </g>
          </g>
          <!-- 2. GEAR SEGMENTS -->
          <g stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round">
            <path d="M 100,20 A 75,75 0 0,1 175,95" fill="none" stroke="#1c3f94" stroke-width="11" stroke-linecap="square" />
            <g fill="#1c3f94">
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(0, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(18, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(36, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(54, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(72, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(90, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
            </g>
            <path d="M 25,105 A 75,75 0 0,0 100,180" fill="none" stroke="#1c3f94" stroke-width="11" stroke-linecap="square" />
            <g fill="#1c3f94">
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(180, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(198, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(216, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(234, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(252, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
              <rect x="94" y="10" width="12" height="10" rx="1.5" transform="rotate(270, 100, 100)" stroke="#ffffff" stroke-width="1.5" />
            </g>
          </g>
          <!-- 3. CENTER BRAND TYPOGRAPHY -->
          <g text-anchor="middle" font-family="Georgia, serif">
            <text x="100" y="93" font-size="25" font-weight="900" letter-spacing="0.06em" fill="#00a651" font-family="Impact, Arial Black, sans-serif">JUBAYER</text>
            <text x="100" y="119" font-size="23" font-weight="900" letter-spacing="0.02em" fill="#c1272d" font-family="Impact, Arial Black, sans-serif">MACHINERIES</text>
            <text x="100" y="136" font-size="10" font-weight="bold" font-style="italic" fill="#222222">Your Sustainable Partner</text>
          </g>
          <!-- 4. BOTTOM CROSSHAIR -->
          <g stroke="#000000" stroke-width="1.5">
            <line x1="50" y1="152" x2="150" y2="152" stroke-width="2" />
            <line x1="120" y1="140" x2="120" y2="170" />
            <rect x="113" y="145" width="14" height="14" fill="#ffffff" stroke="#000000" stroke-width="1.5" />
            <line x1="113" y1="152" x2="127" y2="152" stroke-width="1" />
            <line x1="120" y1="145" x2="120" y2="159" stroke-width="1" />
          </g>
        </svg>
      `;

      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const canvas = window.document.createElement('canvas');
          canvas.width = 400;
          canvas.height = 400;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, 400, 400);
            ctx.drawImage(img, 0, 0, 400, 400);
            resolve(canvas.toDataURL('image/png'));
          } else {
            resolve('');
          }
        };
        img.onerror = () => resolve('');
        img.src = reader.result as string;
      };
      reader.readAsDataURL(svgBlob);
    });
  };

  const getImageBase64Png = (imgUrl?: string): Promise<string> => {
    if (!imgUrl || !imgUrl.trim()) return Promise.resolve('');
    const trimmed = imgUrl.trim();
    const candidates = [trimmed];
    if (trimmed.startsWith('/uploads/')) candidates.push(trimmed.substring(1));
    else if (trimmed.startsWith('uploads/')) candidates.push('/' + trimmed);

    return new Promise((resolve) => {
      let idx = 0;
      const tryNext = () => {
        if (idx >= candidates.length) {
          resolve('');
          return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const canvas = window.document.createElement('canvas');
            const maxW = 360;
            const maxH = 140;
            const ratio = Math.min(maxW / (img.naturalWidth || maxW), maxH / (img.naturalHeight || maxH), 1);
            canvas.width = Math.max(1, Math.round((img.naturalWidth || 240) * ratio));
            canvas.height = Math.max(1, Math.round((img.naturalHeight || 90) * ratio));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              resolve(canvas.toDataURL('image/png'));
              return;
            }
          } catch {
            // Fall through to try next or resolve empty
          }
          resolve('');
        };
        img.onerror = () => {
          idx += 1;
          tryNext();
        };
        img.src = candidates[idx];
      };
      tryNext();
    });
  };

  // Export and download document directly as a Microsoft Word Document (.doc) with high-fidelity MHTML formatting
  const handleSaveWord = async () => {
    if (isGeneratingWord) return;
    setIsGeneratingWord(true);
    setWordSuccessNotice(false);

    try {
      // 1. Generate the Base64 PNG image string of our custom logo & optional Challan signature
      const logoPngBase64 = await getLogoBase64Png().catch(() => '');
      const rawBase64Logo = logoPngBase64 ? logoPngBase64.replace(/^data:image\/png;base64,/, '') : '';
      const sigPngBase64 = (isQuotation && settings.challanSignatureUrl)
        ? await getImageBase64Png(settings.challanSignatureUrl).catch(() => '')
        : '';
      const rawBase64Signature = sigPngBase64 ? sigPngBase64.replace(/^data:image\/png;base64,/, '') : '';

      const cleanCustomerName = document.customerName ? String(document.customerName).replace(/[^a-zA-Z0-9]/g, '_') : 'Customer';
      const filename = `${document.docNumber}_${cleanCustomerName}.doc`;

      // Build MHTML (MIME HTML) format so Microsoft Word embeds jubayer_logo.png natively
      const mhtmlDocument = `MIME-Version: 1.0
Content-Type: multipart/related; boundary="----=_NextPart_JUBAYER_DOC"

------=_NextPart_JUBAYER_DOC
Content-Type: text/html; charset="utf-8"
Content-Transfer-Encoding: 7bit
Content-Location: document.html

<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
  <title>${getDocTitle()}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page {
      size: A4;
      margin: 1.5cm;
    }
    body {
      font-family: "Segoe UI", "Arial", sans-serif;
      font-size: 11pt;
      line-height: 1.4;
      color: #1e293b;
    }
    .header-table {
      width: 100%;
      border-bottom: 3px solid #1e3a8a;
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    .company-name {
      font-size: 19pt;
      font-weight: bold;
      color: #1e3a8a;
      text-transform: uppercase;
      margin: 0;
    }
    .slogan {
      font-size: 10pt;
      font-weight: bold;
      font-style: italic;
      color: #dc2626;
      margin: 4px 0 0 0;
    }
    .contact-details {
      font-size: 9.5pt;
      color: #475569;
      text-align: right;
      line-height: 1.35;
    }
    .title-bar {
      background-color: #f1f5f9;
      border-left: 5px solid #1e3a8a;
      padding: 10px 15px;
      margin-bottom: 20px;
      width: 100%;
    }
    .title-text {
      font-size: 13pt;
      font-weight: bold;
      color: #1e3a8a;
      text-transform: uppercase;
    }
    .metadata-table {
      width: 100%;
      margin-bottom: 20px;
    }
    .metadata-cell {
      vertical-align: top;
      font-size: 11pt;
      color: #334155;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 25px;
    }
    .items-table th {
      background-color: #1e3a8a;
      color: #ffffff;
      font-weight: bold;
      padding: 10px;
      font-size: 11pt;
      border: 1px solid #1e3a8a;
      text-align: left;
    }
    .items-table td {
      padding: 12px 10px;
      border-bottom: 1px solid #cbd5e1;
      font-size: 11pt;
    }
    .item-name {
      font-weight: bold;
      color: #0f172a;
      white-space: pre-wrap;
      word-break: break-word;
      overflow-wrap: break-word;
      line-height: 1.5;
    }
    .totals-table {
      width: 100%;
      margin-bottom: 25px;
    }
    .amount-words-box {
      background-color: #f0f9ff;
      border: 1px solid #bae6fd;
      padding: 12px;
      font-size: 10.5pt;
      color: #0369a1;
    }
    .totals-breakdown {
      text-align: right;
      font-size: 11pt;
      color: #475569;
    }
    .total-payable {
      font-size: 12pt;
      font-weight: bold;
      color: #1e3a8a;
      border-top: 2px solid #94a3b8;
      padding-top: 8px;
    }
    .terms-box {
      background-color: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 12px;
      font-size: 10pt;
      color: #334155;
    }
    .signature-box {
      text-align: right;
      margin-top: 30px;
      font-size: 11pt;
    }
    .signature-line {
      border-top: 1px solid #475569;
      width: 180px;
      margin-left: auto;
      margin-bottom: 5px;
    }
    .footer-brands {
      border-top: 2px solid #1e3a8a;
      padding-top: 15px;
      margin-top: 40px;
      text-align: center;
      font-size: 8.5pt;
      font-weight: bold;
      color: #475569;
    }
  </style>
</head>
<body>
  <!-- Header Address Info block -->
  <table class="header-table" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td style="vertical-align: middle; width: 85px; padding-right: 15px;">
        <img src="jubayer_logo.png" width="75" height="75" alt="Jubayer Machineries Logo" style="display: block; width: 75px; height: 75px; border: 0;" />
      </td>
      <td style="vertical-align: middle;">
        <h1 class="company-name" style="font-size: 20pt; font-weight: 900; margin: 0; color: #0f172a; text-transform: uppercase;">${settings.name || 'Jubayer Machineries'}</h1>
      </td>
      <td class="contact-details" style="vertical-align: middle; text-align: right;">
        <p style="margin: 0; font-size: 15pt; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">${settings.name || 'Jubayer Machineries'}</p>
        <p style="margin: 4px 0 0 0; font-weight: bold; color: #1e293b; font-size: 10pt;">${settings.address}</p>
        <p style="margin: 3px 0 0 0; font-size: 9pt; color: #475569;">Hotline: ${settings.phone1}, ${settings.phone2}</p>
        <p style="margin: 3px 0 0 0; font-size: 9pt; color: #475569;">Email: ${settings.email || 'jubayermachineries@gmail.com'}${settings.website ? ` &bull; Web: ${settings.website}` : ' &bull; Web: www.hitachiairsolutioncenter.com'}</p>
      </td>
    </tr>
  </table>

  <!-- Document Title & No/Date Bar -->
  <table class="title-bar" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td class="title-text" style="vertical-align: middle;">
        ${getDocTitle()}
        ${document.status === 'Paid' ? '<span style="background-color: #059669; color: #ffffff; padding: 2px 8px; font-size: 9pt; font-weight: bold; border-radius: 4px; margin-left: 10px; display: inline-block;">✓ PAID IN FULL</span>' : ''}
      </td>
      <td style="text-align: right; font-weight: bold; color: #0f172a; font-size: 10pt; vertical-align: middle; line-height: 1.4;">
        Doc No: ${document.docNumber}<br/>
        Doc Date: ${formatDateDMY(document.date)}
      </td>
    </tr>
  </table>

  <!-- Recipient Details -->
  <table class="metadata-table" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td class="metadata-cell" width="55%">
        <p style="margin: 0 0 4px 0; font-size: 9.5pt; font-weight: bold; color: #94a3b8; text-transform: uppercase;">Recipient / Client:</p>
        ${document.customerCompany ? `
          <p style="margin: 0; font-size: 12.5pt; font-weight: bold; color: #0f172a; text-transform: uppercase;">${document.customerCompany}</p>
          <p style="margin: 2px 0 0 0; font-weight: bold;">Attention: ${document.customerName}</p>
        ` : `
          <p style="margin: 0; font-size: 12.5pt; font-weight: bold; color: #0f172a;">${document.customerName}</p>
        `}
        <p style="margin: 3px 0 0 0;">Phone: ${document.customerPhone}</p>
        ${document.customerEmail ? `<p style="margin: 3px 0 0 0;">Email: ${document.customerEmail}</p>` : ''}
      </td>
      <td class="metadata-cell" width="45%" style="text-align: right;">
        <p style="margin: 0 0 4px 0; font-size: 9.5pt; font-weight: bold; color: #94a3b8; text-transform: uppercase;">Address:</p>
        <p style="margin: 0; line-height: 1.4; color: #334155; font-weight: bold;">${String(document.customerAddress || '').replace(/\n/g, '<br/>')}</p>
      </td>
    </tr>
  </table>

  <!-- Subject and Salutations if Quotation/Challan -->
  ${(isQuotation || isChallan) && (document.subject || document.openingParagraph) ? `
    <div style="margin-bottom: 20px; font-size: 11pt; color: #1e293b;">
      ${document.subject ? `<p style="font-weight: bold; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 10px;"><span style="color: #1e3a8a;">Subject:</span> ${document.subject}</p>` : ''}
      ${(!isChallan && document.salutation) ? `<p style="font-weight: bold; margin-bottom: 10px;">${document.salutation}</p>` : ''}
      ${document.openingParagraph ? `<p style="line-height: 1.5; color: #334155; margin-bottom: 15px;">${String(document.openingParagraph || '').replace(/\n/g, '<br/>')}</p>` : ''}
    </div>
  ` : ''}

  <!-- Items list Table -->
  ${document.items && document.items.length > 0 ? `
    <table class="items-table">
      <thead>
        <tr>
          <th width="8%" style="text-align: center; color: #ffffff; background-color: #1e3a8a;">SL</th>
          <th width="${hidePrices ? '52%' : '42%'}" style="color: #ffffff; background-color: #1e3a8a;">Description of Goods / Spare Parts</th>
          <th width="${hidePrices ? '20%' : '15%'}" style="text-align: center; color: #ffffff; background-color: #1e3a8a;">Parts Number / Brand</th>
          <th width="10%" style="text-align: center; color: #ffffff; background-color: #1e3a8a;">Qty</th>
          <th width="10%" style="text-align: center; color: #ffffff; background-color: #1e3a8a;">Unit</th>
          ${!hidePrices ? `<th width="15%" style="text-align: right; color: #ffffff; background-color: #1e3a8a;">Price (BDT)</th>` : ''}
        </tr>
      </thead>
      <tbody>
        ${document.items.map((item, index) => `
          <tr>
            <td style="text-align: center; color: #64748b;">${index + 1}</td>
            <td class="item-name">${item.name}</td>
            <td style="text-align: center; font-family: monospace; font-weight: bold;">${item.brand || '—'}</td>
            <td style="text-align: center; font-weight: bold;">${item.quantity}</td>
            <td style="text-align: center; color: #64748b;">${item.unit || 'Pcs'}</td>
            ${!hidePrices ? `<td style="text-align: right; font-weight: bold;">${item.price.toLocaleString()}</td>` : ''}
          </tr>
        `).join('')}
      </tbody>
    </table>
  ` : ''}

  <!-- Calculation details table (Hidden for Delivery Challan unless enabled) -->
  ${!hidePrices ? `
    <table class="totals-table" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td width="55%" style="vertical-align: top;">
          <div class="amount-words-box">
            <span style="font-size: 8pt; font-weight: bold; text-transform: uppercase; display: block; margin-bottom: 3px; color: #0284c7;">Amount in Words</span>
            <strong>${numberToWords(document.total).toUpperCase()}</strong>
          </div>
        </td>
        <td width="45%" class="totals-breakdown" style="vertical-align: top;">
          <table width="100%" border="0" cellspacing="0" cellpadding="4">
            <tr>
              <td style="color: #64748b;">Sub-Total:</td>
              <td style="font-weight: bold; color: #1e293b;">${document.subtotal.toLocaleString()}</td>
            </tr>
            ${document.vatEnabled !== false && document.vatEnabled !== 0 ? `
              <tr>
                <td style="color: #64748b;">VAT / Tax (${document.taxRate}%):</td>
                <td style="font-weight: bold; color: #1e293b;">${document.taxAmount.toLocaleString()}</td>
              </tr>
            ` : ''}
            ${document.discount > 0 ? `
              <tr style="color: #dc2626; font-weight: bold;">
                <td>Special Discount:</td>
                <td>- ${document.discount.toLocaleString()}</td>
              </tr>
            ` : ''}
            <tr class="total-payable">
              <td style="font-weight: bold; color: #1e3a8a;">Total Payable:</td>
              <td style="font-weight: bold; color: #1e3a8a;">${document.total.toLocaleString()}</td>
            </tr>
            ${document.status === 'Paid' ? `
              <tr>
                <td style="color: #059669; font-weight: bold; padding-top: 5px;">Paid Amount:</td>
                <td style="color: #059669; font-weight: bold; padding-top: 5px;">${(document.paidAmount || document.total).toLocaleString()}</td>
              </tr>
              <tr>
                <td style="color: #059669; font-weight: bold;">Balance Due:</td>
                <td style="color: #059669; font-weight: bold;">0 (PAID IN FULL)</td>
              </tr>
            ` : ''}
          </table>
        </td>
      </tr>
    </table>
  ` : ''}

  <!-- Terms, signatures and footers -->
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
    <tr>
      <td width="50%" style="vertical-align: top; padding-right: 20px;">
        ${(document.termsEnabled !== false && document.terms) ? `
          <div class="terms-box">
            <h4 style="font-weight: bold; color: #1e293b; margin: 0 0 5px 0; text-transform: uppercase; font-size: 9pt; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;">Terms & Notes:</h4>
            <p style="margin: 0; line-height: 1.4; color: #475569; font-size: 9pt;">${String(document.terms || '').replace(/\n/g, '<br/>')}</p>
          </div>
        ` : ''}
        ${(isChallan || isBill || isInvoice) ? `
          <div style="margin-top: 40px; text-align: left;">
            ${isChallan && document.closingParagraph ? `<p style="font-style: italic; color: #475569; margin: 0 0 18px 0; font-size: 9pt;">${String(document.closingParagraph || '').replace(/\n/g, '<br/>')}</p>` : ''}
            <div style="border-top: 1px solid #475569; width: 160px; margin-bottom: 5px;"></div>
            <strong style="color: #0f172a; font-size: 10pt;">${receiverSignatureLabel}</strong><br/>
            <span style="font-size: 8.5pt; color: #64748b; font-weight: bold;">(Signature & Date / Seal)</span>
          </div>
        ` : ''}
      </td>
      <td width="50%" class="signature-box" style="vertical-align: bottom; text-align: right;">
        ${isQuotation && document.closingParagraph ? `
          <p style="font-style: italic; color: #64748b; margin-bottom: 20px; font-size: 9.5pt; text-align: right; line-height: 1.4;">${String(document.closingParagraph || '').replace(/\n/g, '<br/>')}</p>
        ` : ''}
        ${rawBase64Signature ? `
          <div style="text-align: right; margin-bottom: 4px;">
            <img src="challan_signature.png" alt="Authorized Signature" style="max-height: 50px; max-width: 160px; height: auto; width: auto; display: inline-block; border: 0;" />
          </div>
        ` : ''}
        <div style="border-top: 1px solid #475569; width: 180px; margin-left: auto; margin-bottom: 5px;"></div>
        <strong style="color: #0f172a; font-size: 11pt;">${signatureName}</strong><br/>
        ${showMdPhone ? `<span style="font-size: 9.5pt; color: #334155; font-weight: bold;">Mob: ${mdPhone}</span><br/>` : ''}
        <span style="font-size: 9.5pt; color: #64748b; font-weight: bold; text-transform: uppercase;">${signatureLabel}</span><br/>
        <span style="font-size: 8.5pt; color: #94a3b8; font-weight: bold; text-transform: uppercase;">${settings.name || 'JUBAYER MACHINERIES'}</span>
      </td>
    </tr>
  </table>

  <!-- Footer slogan and developer info -->
  <div class="footer-brands" style="border-top: none; padding-top: 10px; margin-top: 25px; text-align: center;">
    <p style="margin: 0; font-style: italic; color: #1e3a8a; font-size: 10pt; font-weight: bold;">
      "We supply all brand screw air compressor genuine spare parts"
    </p>
    <div style="margin-top: 12px; border-top: 1px solid #cbd5e1; padding-top: 6px; font-size: 8pt; color: #64748b; white-space: nowrap;">
      Print Date & Time: <strong>${printDateTime}</strong> &nbsp;|&nbsp; Page 1 of 1
    </div>
  </div>
</body>
</html>

${rawBase64Logo ? `------=_NextPart_JUBAYER_DOC
Content-Type: image/png
Content-Transfer-Encoding: base64
Content-Location: jubayer_logo.png

${rawBase64Logo}
` : ''}${rawBase64Signature ? `------=_NextPart_JUBAYER_DOC
Content-Type: image/png
Content-Transfer-Encoding: base64
Content-Location: challan_signature.png

${rawBase64Signature}
` : ''}------=_NextPart_JUBAYER_DOC--`;

      // Convert to blob with MIME type application/msword
      const blob = new Blob([mhtmlDocument], {
        type: 'application/msword;charset=utf-8'
      });

      const url = URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = filename;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setWordSuccessNotice(true);
      setTimeout(() => setWordSuccessNotice(false), 4000);
    } catch (err) {
      console.error('Word export error:', err);
      alert('An error occurred while generating the Word document. Please try again.');
    } finally {
      setIsGeneratingWord(false);
    }
  };

  return (
    <div className="bg-slate-100 min-h-screen py-6 px-2 sm:px-4 flex flex-col items-center">
      {/* Top action bar, hidden in print mode - sticky to ensure it is always accessible */}
      <div className="w-full max-w-4xl bg-white/95 backdrop-blur-xs rounded-xl shadow-md border border-slate-200 p-3 sm:p-4 mb-4 flex flex-wrap gap-3 items-center justify-between no-print sticky top-2 z-40">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-3 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer animate-fade-in"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to List
            </button>
          )}
          <span className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200">
            {getDocTitle()} : <span className="font-mono text-blue-900 font-extrabold">{document.docNumber}</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* If Sales Invoice, Bill, or Challan: Quick Paid Toggle Button (Optional for Challan) */}
          {(document.type === 'INVOICE' || document.type === 'BILL' || document.type === 'CHALLAN') && onSaveDocument && (
            document.status === 'Paid' ? (
              <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-300 text-emerald-800 px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>PAID IN FULL</span>
                <button
                  type="button"
                  onClick={() => onSaveDocument({ 
                    ...document, 
                    status: document.type === 'CHALLAN' ? 'Active' : 'Unpaid', 
                    paidAmount: 0, 
                    dueAmount: document.type === 'CHALLAN' ? 0 : document.total 
                  })}
                  className="ml-1 text-[10px] text-rose-600 hover:text-rose-800 underline font-semibold cursor-pointer"
                  title="Remove Paid status"
                >
                  ({document.type === 'CHALLAN' ? 'Remove Paid' : 'Mark Unpaid'})
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onSaveDocument({ ...document, status: 'Paid', paidAmount: document.total || 0, dueAmount: 0 })}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                title={document.type === 'CHALLAN' ? 'Mark this delivery challan as Paid (Optional)' : 'Mark this invoice as Paid'}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-100" />
                <span>Mark as Paid {document.type === 'CHALLAN' ? '(Optional)' : ''}</span>
              </button>
            )
          )}

          {/* If Challan: Create Sales Invoice only if NOT already invoiced! */}
          {document.type === 'CHALLAN' && (() => {
            const linkedInvoice = documents?.find(d => 
              (d.type === 'INVOICE' || d.type === 'BILL') && (
                (d.notes && d.notes.includes(document.docNumber)) ||
                (d.subject && d.subject.includes(document.docNumber)) ||
                (document.subject && document.subject.includes(d.docNumber)) ||
                (document.notes && document.notes.includes(d.docNumber))
              )
            );
            const isAlreadyInvoiced = !!linkedInvoice || 
              (document.notes && (document.notes.includes('Invoiced under') || document.notes.includes('INV/'))) ||
              (document.subject && document.subject.includes('INV/'));

            if (linkedInvoice) {
              return (
                <button
                  onClick={() => onViewDocument?.(linkedInvoice)}
                  className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold rounded-xl border border-emerald-300 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title={`Invoice already created: ${linkedInvoice.docNumber} (click to view)`}
                >
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>Invoiced ({linkedInvoice.docNumber.split('/').pop() || 'INV'})</span>
                </button>
              );
            }

            if (isAlreadyInvoiced) {
              return (
                <span className="px-3.5 py-2 bg-emerald-50 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-300 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>Invoiced</span>
                </span>
              );
            }

            if (onCreateInvoice) {
              return (
                <button
                  onClick={() => onCreateInvoice(document)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                  title="Create Sales Invoice directly from this delivery challan"
                >
                  <FileText className="w-4 h-4 text-emerald-100" />
                  <span>Create Invoice</span>
                </button>
              );
            }
            return null;
          })()}

          {/* If Invoice/Bill: Create Delivery Challan only if NOT already created! */}
          {(document.type === 'INVOICE' || document.type === 'BILL') && (() => {
            const linkedChallan = documents?.find(d => 
              d.type === 'CHALLAN' && (
                (document.notes && document.notes.includes(d.docNumber)) ||
                (document.subject && document.subject.includes(d.docNumber)) ||
                (d.subject && d.subject.includes(document.docNumber)) ||
                (d.notes && d.notes.includes(document.docNumber))
              )
            );
            const hasChallanCreated = !!linkedChallan || 
              (document.notes && (document.notes.includes('Delivery Challan') || document.notes.includes('Challan') || document.notes.includes('CH/'))) ||
              (document.subject && (document.subject.includes('Delivery Challan') || document.subject.includes('CH/')));

            if (linkedChallan) {
              return (
                <button
                  onClick={() => onViewDocument?.(linkedChallan)}
                  className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold rounded-xl border border-blue-200 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title={`Challan already issued: ${linkedChallan.docNumber} (click to view)`}
                >
                  <Truck className="w-4 h-4 text-blue-600" />
                  <span>Challan ({linkedChallan.docNumber.split('/').pop() || 'CH'})</span>
                </button>
              );
            }

            if (hasChallanCreated) {
              return (
                <span className="px-3.5 py-2 bg-blue-50 text-blue-800 text-xs font-bold rounded-xl border border-blue-200 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-blue-600" />
                  <span>Challan Issued</span>
                </span>
              );
            }

            if (onCreateChallan) {
              return (
                <button
                  onClick={() => onCreateChallan(document)}
                  className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                  title="Create Delivery Challan directly from this invoice"
                >
                  <Truck className="w-4 h-4 text-amber-100" />
                  <span>Create Challan</span>
                </button>
              );
            }
            return null;
          })()}

          {/* Print Button */}
          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xs transition-all hover:scale-[1.02] flex items-center gap-2 cursor-pointer"
            title="Open browser print preview dialog"
          >
            <Printer className="w-4 h-4 text-blue-300" />
            Print Document
          </button>

          {/* Download Word Button */}
          <button
            onClick={handleSaveWord}
            disabled={isGeneratingWord}
            className="px-4 py-2 bg-blue-900 hover:bg-blue-950 text-white text-xs font-bold rounded-xl shadow-xs transition-all hover:scale-[1.02] flex items-center gap-2 cursor-pointer disabled:opacity-50"
            title="Download MS Word (.doc) file directly to your device"
          >
            {isGeneratingWord ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-blue-300" />
                Downloading Word...
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-blue-300" />
                Download Word Document
              </>
            )}
          </button>
        </div>
      </div>

      {/* Success Notification Toast */}
      {wordSuccessNotice && (
        <div className="w-full max-w-4xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl mb-4 flex items-center justify-between text-xs font-bold shadow-xs animate-fade-in no-print">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Word Document (.doc) successfully generated and saved to downloads!</span>
          </div>
          <button onClick={() => setWordSuccessNotice(false)} className="text-emerald-600 hover:text-emerald-900 font-bold">&times;</button>
        </div>
      )}

      {/* Signatory Account Control Toolbar (Hidden in Print Mode) */}
      <div className="w-full max-w-4xl bg-white rounded-xl shadow-sm border border-slate-200 p-3 mb-4 no-print flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-extrabold text-slate-700 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-blue-900" />
            <span>Signatory:</span>
          </span>

          {isQuotation ? (
            <span className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-900 font-bold px-3 py-1.5 rounded-lg">
              Quotation Signatory Always Fixed to MD ({mdSigName})
            </span>
          ) : (
            <>
              {/* Quick Select Signatory Dropdown */}
              <select
                value={selectedStaffId}
                onChange={(e) => handleSelectSignatory(e.target.value)}
                className="bg-slate-50 hover:bg-slate-100 border border-slate-300 font-bold text-slate-900 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:border-blue-900 cursor-pointer"
                title="Select authorized signatory name and designation"
              >
                {currentUser && (
                  <option value={currentUser.id}>
                    👤 Active Account: {currentUser.name} ({getStaffDesignation(currentUser, settings)})
                  </option>
                )}
                {staffUsers && staffUsers.length > 0 && staffUsers.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.id === currentUser?.id ? '⭐ ' : ''}{staff.name} — {getStaffDesignation(staff, settings)} ({staff.role})
                  </option>
                ))}
                {document.signatureName && (
                  <option value="doc">
                    📄 Original Document Creator: {document.signatureName} ({document.signatureLabel || 'Authorized Signatory'})
                  </option>
                )}
                <option value="custom">✏️ Custom Signatory / Edit Name</option>
              </select>

              {/* Inline Edit Inputs if custom or toggled */}
              {isCustomizingSignatory && (
                <div className="flex items-center gap-2 flex-wrap animate-fade-in bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                  <input
                    type="text"
                    value={signatureName}
                    onChange={(e) => { setSignatureName(e.target.value); setSelectedStaffId('custom'); }}
                    placeholder="Name"
                    className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-bold text-slate-900 w-36"
                    title="Signature Name"
                  />
                  <input
                    type="text"
                    value={signatureLabel}
                    onChange={(e) => { setSignatureLabel(e.target.value); setSelectedStaffId('custom'); }}
                    placeholder="Designation"
                    className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-bold text-slate-900 w-40"
                    title="Signature Designation"
                  />
                  <button
                    type="button"
                    onClick={() => setIsCustomizingSignatory(false)}
                    className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[11px] font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}

              {!isCustomizingSignatory && (
                <button
                  type="button"
                  onClick={() => setIsCustomizingSignatory(true)}
                  className="px-2 py-1 text-slate-500 hover:text-blue-900 hover:bg-slate-100 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Edit name and designation manually"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Current Active Signatory Badge & Save to Doc Option */}
        <div className="flex items-center gap-2">
          <div className="text-right hidden sm:block">
            <span className="text-[10px] text-slate-400 block font-bold uppercase">Signing as</span>
            <span className="font-extrabold text-blue-950 block leading-tight">{signatureName} &bull; <span className="text-slate-600 font-medium">{signatureLabel}</span></span>
          </div>

          {onSaveDocument && !isQuotation && (
            <button
              type="button"
              onClick={handleSaveSignatoryToDocument}
              className="px-2.5 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-900 border border-slate-200 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
              title="Save this signatory name & designation to the document in database"
            >
              {savedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Saved!</span>
                </>
              ) : (
                <span>Save to Doc</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* RENDER STYLED LETTERHEAD SHEETS FOR PRINT AND DISPLAY */}
      <div className="w-full flex justify-center pb-8">
        <div 
          id="printable-area" 
          className="w-full max-w-[210mm] bg-white shadow-xl rounded-lg p-6 sm:p-10 md:p-12 text-slate-800 watermark-container flex flex-col justify-between border border-slate-200 relative print-container mx-auto box-border"
          style={{ minHeight: '297mm' }}
        >
          {/* Header Logo background watermark for crisp PDF/Print support */}
          {(settings.showWatermark !== 0 && settings.showWatermark !== false) && (
            <div 
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] max-w-[90%] pointer-events-none select-none z-0 flex items-center justify-center" 
              style={{ 
                color: '#1e3a8a', 
                opacity: typeof settings.watermarkOpacity === 'number' ? settings.watermarkOpacity : 0.04 
              }}
            >
              {settings.watermarkUrl ? (
                <img 
                  src={settings.watermarkUrl} 
                  alt="Watermark" 
                  className="w-full max-h-[420px] object-contain mx-auto grayscale" 
                />
              ) : settings.logoUrl ? (
                <img 
                  src={settings.logoUrl} 
                  alt="Watermark" 
                  className="w-full max-h-[420px] object-contain mx-auto grayscale" 
                />
              ) : null}
            </div>
          )}
          <div className="relative z-10 flex flex-col justify-between h-full space-y-6 flex-1">
            {/* Header Block matching uploaded image */}
            <div className="flex items-center justify-between pb-4 mb-2 border-b-2 border-[#1e3a8a]">
              {/* Left Brand Identity */}
              {settings.logoUrl && (
                <div className="flex items-center gap-3 h-14 sm:h-16 md:h-18 w-auto flex-shrink-0">
                  <Logo logoUrl={settings.logoUrl} className="h-full w-auto text-blue-900" alt={settings.name || "Company Logo"} />
                </div>
              )}

              {/* Right Contact Details - Header Bold text "Jubayer Machineries" then under address */}
              <div className="text-right space-y-1 font-sans flex-shrink-0 leading-normal max-w-[65%]">
                <h1 className="text-2xl sm:text-3xl font-black text-slate-950 font-display tracking-tight leading-none uppercase">
                  {settings.name || 'Jubayer Machineries'}
                </h1>
                <div className="flex items-start justify-end gap-1.5 font-bold text-slate-900 text-xs sm:text-[13px] pt-1">
                  <MapPin className="w-3.5 h-3.5 text-blue-900 flex-shrink-0 mt-0.5" />
                  <span className="font-extrabold text-slate-900">{(settings.address || '').replace(/corporate\s*office:?\s*/gi, '').trim()}</span>
                </div>
                <div className="flex items-center justify-end gap-2 text-[11px] sm:text-xs text-slate-600 font-medium flex-wrap">
                  <span className="flex items-center gap-1">
                    <Phone className="w-3 h-3 text-blue-800 flex-shrink-0" />
                    {settings.phone1}, {settings.phone2}
                  </span>
                  <span>&bull;</span>
                  <span className="flex items-center gap-1">
                    <Mail className="w-3 h-3 text-blue-800 flex-shrink-0" />
                    {settings.email || 'jubayermachineries@gmail.com'}
                  </span>
                  <span>&bull;</span>
                  <span className="flex items-center gap-1">
                    <Globe className="w-3 h-3 text-blue-800 flex-shrink-0" />
                    {settings.website || 'www.hitachiairsolutioncenter.com'}
                  </span>
                </div>
              </div>
            </div>

            {/* Document Title Bar */}
            <div className="flex justify-between items-center bg-slate-100 px-4 py-3 rounded border-l-4 border-[#1e3a8a] my-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-base sm:text-lg font-black text-blue-900 font-display uppercase tracking-wider">
                  {getDocTitle()}
                </span>
                {document.status === 'Paid' && (
                  <span className="inline-flex items-center gap-1 bg-emerald-600 text-white text-[10px] sm:text-xs font-black px-2.5 py-0.5 rounded uppercase tracking-wider shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[3]" /> PAID IN FULL
                  </span>
                )}
              </div>
              <div className="text-right text-xs sm:text-sm space-y-0.5 font-bold">
                <div><span className="font-semibold text-slate-500">Document No:</span> <span className="font-black text-slate-900">{document.docNumber}</span></div>
                <div><span className="font-semibold text-slate-500">Document Date:</span> <span className="font-black text-slate-900">{formatDateDMY(document.date)}</span></div>
              </div>
            </div>

            {/* Customer Metadata Block - Increased to 12pt (15px-16px) */}
            <div className="grid grid-cols-2 gap-4 text-sm sm:text-[15px] leading-relaxed pb-4 border-b border-slate-300">
              <div className="space-y-1">
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Recipient / Client:</h3>
                {document.customerCompany ? (
                  <>
                    <p className="text-base sm:text-[17px] font-black text-slate-950 font-display uppercase tracking-tight">{document.customerCompany}</p>
                    <p className="font-extrabold text-slate-800 text-sm sm:text-[15px]">Attention: {document.customerName}</p>
                  </>
                ) : (
                  <p className="text-base sm:text-[17px] font-black text-slate-950 font-display">{document.customerName}</p>
                )}
                <p className="text-slate-700 font-semibold flex items-center gap-1.5 text-sm sm:text-[15px]">
                  <Phone className="w-4 h-4 text-blue-800 inline" /> {document.customerPhone}
                </p>
                {document.customerEmail && (
                  <p className="text-slate-700 font-semibold flex items-center gap-1.5 text-sm sm:text-[15px]">
                    <Mail className="w-4 h-4 text-blue-800 inline" /> {document.customerEmail}
                  </p>
                )}
              </div>
              
              <div className="text-right space-y-1">
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Address:</h3>
                <p className="text-slate-800 font-bold whitespace-pre-line text-sm sm:text-[15px] leading-snug">{document.customerAddress}</p>
              </div>
            </div>

            {/* Quotation / Challan Header Note */}
            {(isQuotation || isChallan) && (document.subject || document.openingParagraph) && (
              <div className="space-y-2 text-sm sm:text-[15px] leading-relaxed text-slate-800 my-2">
                {document.subject && (
                  <p className="font-black text-slate-950 border-b border-slate-200 pb-1.5 text-sm sm:text-[15px]">
                    <span className="text-blue-900 font-black">Subject:</span> {document.subject}
                  </p>
                )}
                {!isChallan && document.salutation && (
                  <p className="font-extrabold text-slate-900 text-sm sm:text-[15px] pt-1">{document.salutation}</p>
                )}
                {document.openingParagraph && (
                  <p className="whitespace-pre-line text-slate-700 leading-relaxed text-sm sm:text-[15px]">{document.openingParagraph}</p>
                )}
              </div>
            )}

            {/* DOCUMENT ITEMS TABLE - Set to 12pt (15px-16px) and added extra padding to fill the page */}
            {document.items && document.items.length > 0 ? (
              <div className="w-full relative z-10 overflow-hidden my-3">
                <table className="w-full text-left text-sm sm:text-[15px] border-collapse table-fixed">
                  <thead>
                    <tr className="text-white print:!text-white uppercase text-xs sm:text-xs tracking-wider font-extrabold bg-[#1e3a8a]">
                      <th className="py-3 px-1 sm:px-2 text-center rounded-l w-[8%] text-white print:!text-white">SL</th>
                      <th className={`py-3 px-3 text-left text-white print:!text-white ${hidePrices ? 'w-[52%]' : 'w-[36%]'}`}>Description of Goods / Spare Parts</th>
                      <th className={`py-3 px-1 sm:px-2 text-center text-white print:!text-white ${hidePrices ? 'w-[20%]' : 'w-[16%]'}`}>Parts Number</th>
                      <th className="py-3 px-1 sm:px-2 text-center w-[10%] text-white print:!text-white">Qty</th>
                      <th className={`py-3 px-1 sm:px-2 text-center text-white print:!text-white ${hidePrices ? 'rounded-r w-[10%]' : 'w-[10%]'}`}>Unit</th>
                      {!hidePrices && <th className="py-3 px-2 sm:px-3 text-right w-[13%] text-white print:!text-white">Unit Price</th>}
                      {!hidePrices && <th className="py-3 px-2 sm:px-3 text-right rounded-r w-[13%] text-white print:!text-white">Total</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm sm:text-[15px]">
                    {document.items.map((item, index) => (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3.5 px-1 sm:px-2 text-center font-bold text-slate-500">{index + 1}</td>
                        <td className="py-3.5 px-3 font-extrabold text-slate-950 whitespace-pre-wrap leading-relaxed break-words text-sm sm:text-[15px]">
                          {item.name}
                        </td>
                        <td className="py-3.5 px-1 sm:px-2 text-center">
                          <span className="inline-block bg-slate-100 text-slate-900 font-extrabold px-2 py-0.5 rounded text-xs sm:text-sm font-mono max-w-full border border-slate-200">
                            {item.brand || '—'}
                          </span>
                        </td>
                        <td className="py-3.5 px-1 sm:px-2 text-center font-extrabold text-slate-950 text-sm sm:text-[15px]">{item.quantity}</td>
                        <td className="py-3.5 px-1 sm:px-2 text-center font-semibold text-slate-600 text-xs sm:text-sm">{item.unit || 'Pcs'}</td>
                        {!hidePrices && <td className="py-3.5 px-2 sm:px-3 text-right font-extrabold text-slate-950">{item.price.toLocaleString()}</td>}
                        {!hidePrices && <td className="py-3.5 px-2 sm:px-3 text-right font-black text-slate-950 text-sm sm:text-[16px]">{item.total.toLocaleString()}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400 text-sm sm:text-base italic bg-slate-50 rounded border border-dashed border-slate-200">
                No items listed in this document.
              </div>
            )}

            {/* Pricing Totals & Word Conversion - Hidden for Delivery Challans unless enabled */}
            {!hidePrices && (
              <div className="grid grid-cols-12 gap-3 sm:gap-4 items-start my-3 relative z-10">
                {/* Word Conversion (Left column) */}
                <div className="col-span-7 p-3 sm:p-4 rounded-xl bg-blue-50/80 border border-blue-200">
                  <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest block mb-1 text-blue-900">
                    Amount in Words
                  </span>
                  <p className="text-xs sm:text-sm font-black italic text-blue-950 leading-relaxed uppercase">
                    {numberToWords(document.total)}
                  </p>
                  {document.status === 'Paid' && (
                    <div className="mt-2.5 pt-2 border-t border-blue-200/60 flex items-center gap-1.5 text-emerald-800 font-extrabold text-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>PAID IN FULL</span>
                    </div>
                  )}
                </div>

                {/* Calculations Breakdown (Right column) */}
                <div className="col-span-5 text-xs sm:text-sm space-y-1.5 font-semibold">
                  <div className="flex justify-between text-slate-600">
                    <span>Sub-Total:</span>
                    <span className="text-slate-900 font-bold">{document.subtotal.toLocaleString()}</span>
                  </div>
                  {document.vatEnabled !== false && document.vatEnabled !== 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>VAT / Tax ({document.taxRate}%):</span>
                      <span className="text-slate-900 font-bold">{document.taxAmount.toLocaleString()}</span>
                    </div>
                  )}
                  {document.discount > 0 && (
                    <div className="flex justify-between text-rose-600 font-extrabold">
                      <span>Special Discount:</span>
                      <span>- {document.discount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm sm:text-base font-black border-t-2 border-slate-300 pt-2 text-blue-900">
                    <span>Total Payable:</span>
                    <span className="text-base sm:text-lg font-black text-blue-950">{document.total.toLocaleString()}</span>
                  </div>
                  {document.status === 'Paid' && (
                    <>
                      <div className="flex justify-between text-xs sm:text-sm font-bold text-emerald-700 pt-1">
                        <span>Paid Amount:</span>
                        <span>৳ {(document.paidAmount || document.total).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-xs sm:text-sm font-black text-emerald-800 border-t border-emerald-200 pt-1">
                        <span>Balance Due:</span>
                        <span>৳ 0 (PAID IN FULL)</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Terms, Conditions & Closing & Signatures */}
            <div className="grid grid-cols-2 gap-4 mt-3 border-t border-slate-200 pt-4 text-xs sm:text-sm relative z-10 flex-1">
              {/* Left side: Terms and Receiver Signature */}
              <div className="flex flex-col justify-between items-start text-left h-full min-h-[120px]">
                {(document.termsEnabled !== false && document.terms) ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-300 w-full mb-3">
                    <h4 className="font-black text-slate-800 uppercase tracking-widest mb-1.5 border-b border-slate-200 pb-1 text-[10px] sm:text-xs">
                      Terms & Notes:
                    </h4>
                    <p className="whitespace-pre-line text-xs sm:text-[13px] text-slate-700 leading-relaxed font-sans font-semibold">
                      {document.terms}
                    </p>
                  </div>
                ) : <div />}

                {(isChallan || isBill || isInvoice) && (
                  <div className="mt-auto pt-4 text-left inline-block w-max">
                    {isChallan && document.closingParagraph && (
                      <p className="text-[11px] sm:text-xs text-slate-600 italic font-semibold mb-3 leading-snug max-w-[220px]">
                        {document.closingParagraph}
                      </p>
                    )}
                    <div className="h-11 w-full min-w-[160px] mb-1 border-b-2 border-slate-900"></div>
                    <p className="font-black text-slate-950 text-xs sm:text-sm font-display uppercase tracking-wide leading-none whitespace-nowrap">{receiverSignatureLabel}</p>
                    <p className="text-[10px] sm:text-xs text-slate-500 mt-1 uppercase font-bold whitespace-nowrap">(Signature & Date / Seal)</p>
                  </div>
                )}
              </div>

              {/* Right side: Closing letter text & Authorized Signatures */}
              <div className="flex flex-col justify-between items-end text-right h-full min-h-[120px]">
                {isQuotation && document.closingParagraph && (
                  <p className="text-slate-600 font-bold italic text-xs sm:text-[13px] mb-3 leading-normal max-w-sm">
                    {document.closingParagraph}
                  </p>
                )}
                
                <div className="mt-auto pt-4 text-right inline-block w-max ml-auto">
                  <div className="h-12 w-full min-w-[160px] mb-1 border-b-2 border-slate-900 flex items-end justify-end pb-1">
                    {isQuotation && settings.challanSignatureUrl && (
                      <Logo
                        logoUrl={settings.challanSignatureUrl}
                        alt="Authorized Signature"
                        className="max-h-11 max-w-[160px] ml-auto mix-blend-multiply"
                      />
                    )}
                  </div>
                  <p className="font-black text-slate-950 text-xs sm:text-sm font-display leading-none whitespace-nowrap">{signatureName}</p>
                  {showMdPhone && (
                    <p className="text-[10px] sm:text-xs text-slate-700 mt-1 font-mono font-bold whitespace-nowrap">
                      Mob: {mdPhone}
                    </p>
                  )}
                  <p className="text-[10px] sm:text-xs text-slate-500 mt-1 uppercase font-bold whitespace-nowrap">{signatureLabel}</p>
                  <p className="text-[9px] sm:text-[10px] text-slate-400 font-extrabold uppercase tracking-widest mt-0.5 whitespace-nowrap">{settings.name || 'Jubayer Machineries'}</p>
                </div>
              </div>
            </div>

            {/* Footer Slogan & Developer Info */}
            <div className="pt-3 mt-auto text-center relative z-10 space-y-1.5">
              <p className="text-[10px] sm:text-xs font-black italic font-sans text-blue-900">
                "We supply all brand screw air compressor genuine spare parts"
              </p>

              {/* Single-line footer with print date & time */}
              <div className="pt-2 text-[9px] text-slate-500 font-medium flex items-center justify-between border-t border-slate-200 mt-2 whitespace-nowrap w-full">
                <span className="whitespace-nowrap flex-shrink-0">
                  Print Date & Time: <strong className="text-slate-900 font-mono font-bold">{printDateTime}</strong>
                </span>
                <span className="whitespace-nowrap flex-shrink-0 text-slate-400">
                  Page 1 of 1
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
