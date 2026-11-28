// src/utils/exportReports.js
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

/**
 * Format snake_case or lowercase labels into readable Title Case.
 */
export const formatExportLabel = (value, fallback = 'N/A') => {
  if (value === null || value === undefined || String(value).trim() === '') {
    return fallback;
  }
  const str = String(value).trim();
  const known = {
    failed_login: 'Failed Login',
    failed_login_threshold: 'Threshold Exceeded',
    successful_login: 'Successful Login',
    blocked_ip_attempt: 'Blocked IP',
    unauthorized_access: 'Unauthorized Access',
    inactive_account_login: 'Inactive Account',
    super_admin: 'Super Admin',
    guide_editor: 'Guide / Editor',
    business_owner: 'Business Owner',
    admin_login: 'Admin Login',
    backup_created: 'Backup Created',
  };
  const lower = str.toLowerCase();
  if (known[lower]) return known[lower];

  return str
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

/**
 * Normalize status strings consistently for exported reports.
 */
export const formatExportStatus = (status, fallback = 'Unknown') => {
  if (!status || String(status).trim() === '') return fallback;
  return String(status)
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

/**
 * Format ISO/date strings cleanly for human-readable exports.
 */
export const formatExportDateTime = (value, fallback = 'N/A') => {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString();
};

const getStatusBadgeColors = (rawValue) => {
  const val = String(rawValue || '').trim().toLowerCase();
  if (['active', 'completed', 'approved', 'confirmed', 'published', 'acknowledged', 'paid', 'successful login'].includes(val)) {
    return { text: [4, 120, 87], fill: [236, 253, 245] }; // Emerald
  }
  if (['pending', 'upcoming', 'scheduled', 'draft', 'under review'].includes(val)) {
    return { text: [180, 83, 9], fill: [255, 251, 235] }; // Amber
  }
  if (['active alert', 'inactive', 'cancelled', 'suspended', 'rejected', 'failed', 'failed login', 'threshold exceeded', 'blocked ip', 'unauthorized access'].includes(val)) {
    return { text: [190, 18, 60], fill: [255, 241, 242] }; // Rose
  }
  return null;
};

const drawPageOneHeader = (doc, { title, subtitle, summaryCards, totalRows, generatedLabel }) => {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top Royal Navy Header Banner
  doc.setFillColor(0, 62, 131); // #003E83
  doc.rect(0, 0, pageWidth, 21, 'F');

  // Emerald Accent Rule
  doc.setFillColor(16, 185, 129); // #10B981
  doc.rect(0, 21, pageWidth, 1.2, 'F');

  // Brand Title & Tagline
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ANGKORVERSES', 14, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('SMART TOURISM MANAGEMENT SYSTEM  •  OFFICIAL REPORT', 14, 16);

  // Right-aligned Generated Timestamp & Document Ref
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`Generated: ${generatedLabel}`, pageWidth - 14, 10.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(203, 213, 225);
  const docCode = `AV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(totalRows).padStart(3, '0')}`;
  doc.text(`Document Ref: ${docCode}`, pageWidth - 14, 16, { align: 'right' });

  // Report Title & Subtitle
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(String(title || 'SYSTEM REPORT').toUpperCase(), 14, 30.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const subText = subtitle || `Comprehensive dataset report containing ${totalRows} records.`;
  doc.text(subText, 14, 36.2, { maxWidth: pageWidth - 28 });

  // Summary KPI Cards Strip
  const cards = Array.isArray(summaryCards) && summaryCards.length > 0
    ? summaryCards.slice(0, 4)
    : [
        { label: 'TOTAL RECORDS', value: String(totalRows) },
        { label: 'EXPORT DATE', value: new Date().toLocaleDateString() },
        { label: 'PORTAL', value: 'AngkorVerses Admin' },
      ];

  const stripY = 41.5;
  const cardGap = 4;
  const usableWidth = pageWidth - 28;
  const cardWidth = (usableWidth - cardGap * (cards.length - 1)) / cards.length;
  const cardHeight = 13.5;

  cards.forEach((card, idx) => {
    const x = 14 + idx * (cardWidth + cardGap);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, stripY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    // Left vertical accent stripe
    const accent = Array.isArray(card.accent) ? card.accent : [0, 62, 131];
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(x, stripY + 1.5, 1.1, cardHeight - 3, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(String(card.label || '').toUpperCase(), x + 4, stripY + 4.8, { maxWidth: cardWidth - 6 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(card.value ?? '—'), x + 4, stripY + 10.6, { maxWidth: cardWidth - 6 });
  });

  return stripY + cardHeight + 4.5; // Table startY (~59.5mm)
};

const drawContinuationHeader = (doc, { title, generatedLabel }) => {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(0, 62, 131);
  doc.rect(0, 0, pageWidth, 12.5, 'F');

  doc.setFillColor(16, 185, 129);
  doc.rect(0, 12.5, pageWidth, 0.8, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`ANGKORVERSES  —  ${String(title || 'SYSTEM REPORT').toUpperCase()}`, 14, 8.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated: ${generatedLabel}`, pageWidth - 14, 8.2, { align: 'right' });
};

const drawPageFooter = (doc, pageNum, totalPages) => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const footerLineY = pageHeight - 13;
  const footerTextY = pageHeight - 8;

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(14, footerLineY, pageWidth - 14, footerLineY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('AngkorVerses Management System  •  Confidential Comprehensive Report', 14, footerTextY);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - 14, footerTextY, { align: 'right' });
};

/**
 * Export report dataset to a stylized PDF file
 * @param {Object} options
 * @param {string} options.title - Title of the report
 * @param {string} [options.subtitle] - Subtitle or scope description
 * @param {Array<string>} options.headers - Column titles for PDF table
 * @param {Array<Array<any>>} options.rows - Row data matching headers
 * @param {string} options.filename - File name for PDF download
 * @param {Object} [options.columnStyles] - Optional column-specific styles
 * @param {Array<{ label: string, value: string, accent?: number[] }>} [options.summaryCards] - Optional summary KPI cards on page 1
 * @returns {{ success: boolean, filename: string, error?: any }}
 */
export const exportToPDF = ({
  title,
  subtitle,
  headers,
  rows,
  filename,
  columnStyles,
  summaryCards,
}) => {
  try {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const generatedLabel = new Date().toLocaleString();
    const safeRows = Array.isArray(rows) ? rows : [];
    const safeHeaders = Array.isArray(headers) ? headers : [];

    const startY = drawPageOneHeader(doc, {
      title,
      subtitle,
      summaryCards,
      totalRows: safeRows.length,
      generatedLabel,
    });

    // Build automatic alignment hints from header names while respecting caller overrides
    const autoColumnStyles = {};
    safeHeaders.forEach((h, idx) => {
      const lower = String(h || '').trim().toLowerCase();
      if (lower === '#' || lower === 'id' || lower.endsWith(' id')) {
        autoColumnStyles[idx] = { halign: 'center' };
      } else if (
        lower.includes('amount') ||
        lower.includes('price') ||
        lower === 'attendees' ||
        lower === 'total places' ||
        lower === 'reviews' ||
        lower === 'reviews written' ||
        lower === 'rating'
      ) {
        autoColumnStyles[idx] = { halign: 'right' };
      } else if (lower === 'status' || lower === 'incident status' || lower === 'failed attempts') {
        autoColumnStyles[idx] = { halign: 'center' };
      }
    });

    const mergedColumnStyles = { ...autoColumnStyles };
    if (columnStyles && typeof columnStyles === 'object') {
      Object.entries(columnStyles).forEach(([key, val]) => {
        mergedColumnStyles[key] = { ...(mergedColumnStyles[key] || {}), ...val };
      });
    }

    autoTable(doc, {
      startY,
      head: [safeHeaders],
      body: safeRows,
      theme: 'grid',
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      headStyles: {
        fillColor: [0, 62, 131],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        halign: 'left',
        valign: 'middle',
        cellPadding: { top: 2.8, right: 3, bottom: 2.8, left: 3 },
        lineColor: [0, 50, 108],
        lineWidth: 0.2,
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [51, 65, 85],
        cellPadding: { top: 2.4, right: 3, bottom: 2.4, left: 3 },
        valign: 'middle',
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: mergedColumnStyles,
      margin: { top: 19, left: 14, right: 14, bottom: 18 },
      didParseCell: (data) => {
        if (data.section === 'head') {
          const h = String(safeHeaders[data.column.index] || '').trim().toLowerCase();
          if (h === '#' || h === 'id' || h.endsWith(' id') || h === 'status' || h === 'incident status' || h === 'failed attempts') {
            data.cell.styles.halign = 'center';
          } else if (
            h.includes('amount') ||
            h.includes('price') ||
            h === 'attendees' ||
            h === 'total places' ||
            h === 'reviews' ||
            h === 'reviews written' ||
            h === 'rating'
          ) {
            data.cell.styles.halign = 'right';
          }
          return;
        }

        if (data.section === 'body') {
          const headerName = String(safeHeaders[data.column.index] || '').trim().toLowerCase();
          if (['status', 'incident status', 'type', 'alert type'].includes(headerName)) {
            const colors = getStatusBadgeColors(data.cell.raw);
            if (colors) {
              data.cell.styles.textColor = colors.text;
              data.cell.styles.fillColor = colors.fill;
              data.cell.styles.fontStyle = 'bold';
            }
          }
        }
      },
    });

    // Draw continuation headers & accurate "Page X of Y" footers after pagination settles
    const totalPages = doc.internal.getNumberOfPages();
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      doc.setPage(pageNum);
      if (pageNum > 1) {
        drawContinuationHeader(doc, { title, generatedLabel });
      }
      drawPageFooter(doc, pageNum, totalPages);
    }

    const safeFilename = filename
      ? (filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
      : `Report_${new Date().toISOString().slice(0, 10)}.pdf`;

    doc.save(safeFilename);
    return { success: true, filename: safeFilename };
  } catch (error) {
    console.error('Error generating PDF report:', error);
    return { success: false, error };
  }
};

const buildStyledWorksheet = ({ sheetTitle, sheetSubtitle, data }) => {
  const cleanData = Array.isArray(data) ? data : [];
  const generatedStr = new Date().toLocaleString();
  const keys = cleanData.length > 0 ? Object.keys(cleanData[0]) : ['Message'];
  const colCount = Math.max(1, keys.length);

  const headerBanner = [
    [`ANGKORVERSES — ${String(sheetTitle || 'Report Data').toUpperCase()}`],
    [sheetSubtitle || `Generated on ${generatedStr}  |  Total Records: ${cleanData.length}`],
    [],
  ];

  const tableHeader = keys;
  const tableRows = cleanData.length > 0
    ? cleanData.map((row) => keys.map((k) => (row[k] !== null && row[k] !== undefined ? row[k] : '')))
    : [['No records available for this export.']];

  const aoa = [...headerBanner, tableHeader, ...tableRows];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  // Merge banner title & subtitle across all table columns
  if (colCount > 1) {
    worksheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
    ];
  }

  // Row heights for banner & header
  worksheet['!rows'] = [
    { hpt: 24 },
    { hpt: 18 },
    { hpt: 8 },
    { hpt: 20 },
  ];

  // Auto-filter on table header row (row index 3 -> Excel row 4)
  if (cleanData.length > 0) {
    const lastColLetter = XLSX.utils.encode_col(colCount - 1);
    const lastRowNumber = 4 + cleanData.length;
    worksheet['!autofilter'] = { ref: `A4:${lastColLetter}${lastRowNumber}` };
  }

  // Auto-fit column widths
  worksheet['!cols'] = keys.map((key) => {
    const maxLen = Math.max(
      String(key).length,
      ...cleanData.map((row) => (row[key] !== null && row[key] !== undefined ? String(row[key]).length : 0))
    );
    return { wch: Math.min(Math.max(maxLen + 4, 12), 48) };
  });

  return worksheet;
};

/**
 * Export dataset to Excel file (.xlsx) with structured report banner, auto-filter, and multi-sheet support
 * @param {Object} options
 * @param {Array<Object>} [options.data] - Flat JSON object array for single-sheet export
 * @param {Array<{ name: string, title?: string, subtitle?: string, data: Array<Object> }>} [options.sheets] - Multiple sheets for master export
 * @param {string} [options.sheetName] - Sheet tab name for single-sheet
 * @param {string} [options.title] - Banner title inside single-sheet export
 * @param {string} [options.subtitle] - Subtitle metadata inside single-sheet export
 * @param {string} options.filename - File name for Excel download
 * @returns {{ success: boolean, filename: string, error?: any }}
 */
export const exportToExcel = ({ data, sheets, sheetName = 'Report Data', title, subtitle, filename }) => {
  try {
    const workbook = XLSX.utils.book_new();

    if (Array.isArray(sheets) && sheets.length > 0) {
      sheets.forEach(({ name, title: sTitle, subtitle: sSubtitle, data: sheetData }) => {
        const worksheet = buildStyledWorksheet({
          sheetTitle: sTitle || name || 'Report Sheet',
          sheetSubtitle: sSubtitle,
          data: sheetData,
        });
        const validName = (name || 'Sheet').replace(/[:\\/?*[\]]/g, '').slice(0, 31);
        XLSX.utils.book_append_sheet(workbook, worksheet, validName);
      });
    } else {
      const worksheet = buildStyledWorksheet({
        sheetTitle: title || sheetName,
        sheetSubtitle: subtitle,
        data,
      });
      const validName = (sheetName || 'Report Data').replace(/[:\\/?*[\]]/g, '').slice(0, 31);
      XLSX.utils.book_append_sheet(workbook, worksheet, validName);
    }

    const safeFilename = filename
      ? (filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
      : `Report_${new Date().toISOString().slice(0, 10)}.xlsx`;

    XLSX.writeFile(workbook, safeFilename);
    return { success: true, filename: safeFilename };
  } catch (error) {
    console.error('Error exporting Excel file:', error);
    return { success: false, error };
  }
};
