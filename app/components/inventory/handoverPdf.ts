import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import RobotoRegular from '../../assets/fonts/roboto/Roboto-Regular.ttf';
import RobotoBold from '../../assets/fonts/roboto/Roboto-Bold.ttf';
import type { ReportSnapshot } from '~/services/stockManagementService';

const LOGO_URL = 'https://yedihilal.org/wp-content/uploads/2023/12/yedihilal-yatayLogo.png';
let logoCache: string | null | undefined;

/** Kurum logosu (erişilemezse yalnızca kurum adı yazılır). */
async function loadLogo(): Promise<string | null> {
  if (logoCache !== undefined) return logoCache;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(LOGO_URL, { signal: ctrl.signal, mode: 'cors' });
    clearTimeout(t);
    if (!res.ok) throw new Error('logo');
    const blob = await res.blob();
    logoCache = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(blob); });
  } catch { logoCache = null; }
  return logoCache;
}

const fmt = (n?: number | null) => (n ?? 0).toLocaleString('tr-TR', { maximumFractionDigits: 3 });

/**
 * Malzeme Teslim / İade Tutanağı (A4, siyah-beyaz okunaklı). Bilgiler kesinleşme anında dondurulan anlık görüntüden gelir.
 * Tablo başlıkları her sayfada tekrarlanır; imza alanı son sayfadadır.
 */
export async function buildHandoverPdf(s: ReportSnapshot, opts: { cancelledBy?: string | null } = {}): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  try { doc.addFont(RobotoRegular, 'Roboto', 'normal'); doc.addFont(RobotoBold, 'Roboto', 'bold'); doc.setFont('Roboto', 'normal'); } catch { /* yerleşik yazı tipi */ }
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const black: [number, number, number] = [0, 0, 0];
  let y = 14;

  const logo = await loadLogo();
  if (logo) {
    try {
      const p = doc.getImageProperties(logo);
      const h = 14; const w = Math.min(70, (p.width / p.height) * h);
      doc.addImage(logo, 'PNG', (W - w) / 2, y, w, h); y += h + 3;
    } catch { /* logo atlanır */ }
  }
  doc.setTextColor(...black);
  doc.setFont('Roboto', 'bold'); doc.setFontSize(12);
  doc.text(s.orgName || 'YEDİ HİLAL', W / 2, y + 2, { align: 'center' }); y += 8;
  doc.setFontSize(15);
  doc.text(s.title, W / 2, y + 2, { align: 'center' }); y += 6;
  if (opts.cancelledBy) {
    doc.setFontSize(9); doc.setFont('Roboto', 'bold');
    doc.text(`Bu tutanak ${opts.cancelledBy} numaralı ters kayıtla düzeltilmiştir.`, W / 2, y + 2, { align: 'center' }); y += 5;
  }
  y += 2;

  const isReturn = s.reportType === 'return';
  const info: [string, string][] = [
    ['Tutanak No', s.reportNo],
    [isReturn ? 'İade Tarihi' : 'Teslim Tarihi', s.date],
    [s.warehouseLabel || 'Çıkış Deposu', s.warehouseText || '-'],
    ['İlgili Birim', s.unitName || '-'],
    ['Faaliyet / Amaç', [s.activity, s.purpose].filter(Boolean).join(' / ') || '-'],
  ];
  if (isReturn && s.relatedReportNos.length) info.push(['İlk Teslim Tutanağı', s.relatedReportNos.join(', ')]);
  autoTable(doc, {
    startY: y, body: info, theme: 'plain', margin: { left: M, right: M },
    styles: { font: 'Roboto', fontSize: 10, cellPadding: { top: 1.2, bottom: 1.2, left: 0, right: 2 }, textColor: black },
    columnStyles: { 0: { cellWidth: 45, fontStyle: 'bold' }, 1: { cellWidth: 'auto' } },
  });
  y = (doc as any).lastAutoTable.finalY + 4;

  const half = (W - 2 * M) / 2;
  const partyBlock = (yy: number, withSign: boolean) => {
    const rows = withSign
      ? [['Ad Soyad', s.deliveredByName || '', 'Ad Soyad', partyName()], ['İmza', '', 'İmza', '']]
      : [['Ad Soyad', s.deliveredByName || '', 'Ad Soyad', partyName()], ['Görev / Birim', s.deliveredByTitle || '', 'Kurum / Birim / Görev', s.recipientOrgTitle || '']];
    autoTable(doc, {
      startY: yy, head: [[{ content: 'TESLİM EDEN', colSpan: 2 }, { content: 'TESLİM ALAN', colSpan: 2 }]], body: rows, theme: 'grid', margin: { left: M, right: M },
      styles: { font: 'Roboto', fontSize: 10, textColor: black, lineColor: black, lineWidth: 0.2, cellPadding: 2, minCellHeight: withSign ? 9 : 7 },
      headStyles: { fillColor: [255, 255, 255], textColor: black, fontStyle: 'bold', halign: 'left' },
      columnStyles: { 0: { cellWidth: 26, fontStyle: 'bold' }, 1: { cellWidth: half - 26 }, 2: { cellWidth: 26, fontStyle: 'bold' }, 3: { cellWidth: half - 26 } },
      didParseCell: (d) => { if (withSign && d.section === 'body' && d.row.index === 1) d.cell.styles.minCellHeight = 20; },
    });
    return (doc as any).lastAutoTable.finalY as number;
  };
  function partyName() {
    if (s.actualReceiverName && s.actualReceiverName !== s.recipientName) return `${s.recipientName ?? ''} (teslim alan: ${s.actualReceiverName})`;
    return s.recipientName || '';
  }
  y = partyBlock(y, false) + 5;

  const head = ['Sıra', 'Ürün / Malzeme', 'Adet / Miktar', 'Birim', 'İşlem Türü', 'Açıklama'];
  if (isReturn) head.splice(5, 0, 'İlk Tutanak', 'Açık Kalan');
  if (s.showSource || isReturn) head.push(isReturn ? 'İade Konumu' : 'Kaynak Konum');
  const body = s.lines.map((l) => {
    const row: string[] = [String(l.no), l.item, fmt(l.quantity), l.unit, l.operation, l.description || ''];
    if (isReturn) row.splice(5, 0, l.originalReportNo || '', l.remainingQuantity == null ? '' : fmt(l.remainingQuantity));
    if (s.showSource || isReturn) row.push(l.source || '');
    return row;
  });
  autoTable(doc, {
    startY: y, head: [head], body, theme: 'grid', showHead: 'everyPage', margin: { left: M, right: M, top: 18, bottom: 18 },
    styles: { font: 'Roboto', fontSize: 9, textColor: black, lineColor: black, lineWidth: 0.2, cellPadding: 1.8, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: [230, 230, 230], textColor: black, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 11, halign: 'center' }, 2: { halign: 'right', cellWidth: 20 }, 3: { cellWidth: 15 } },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // Beyan + imza alanı son sayfada, gerekirse yeni sayfada birlikte
  doc.setFont('Roboto', 'normal'); doc.setFontSize(10);
  const stmt = doc.splitTextToSize(`"${s.statement}"`, W - 2 * M);
  const noteLines = s.note ? doc.splitTextToSize(`Not: ${s.note}`, W - 2 * M) : [];
  const need = stmt.length * 5 + noteLines.length * 5 + 45;
  if (y + need > H - 18) { doc.addPage(); y = 20; }
  doc.text(stmt, M, y); y += stmt.length * 5 + 2;
  if (noteLines.length) { doc.text(noteLines, M, y); y += noteLines.length * 5 + 2; }
  partyBlock(y + 2, true);

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFont('Roboto', 'normal'); doc.setFontSize(8); doc.setTextColor(...black);
    doc.text(`${s.title} · ${s.reportNo}`, M, H - 9);
    doc.text(`Sayfa ${i} / ${pages}`, W - M, H - 9, { align: 'right' });
    if (i > 1) { doc.setFontSize(9); doc.text(`${s.reportNo} (devam)`, M, 10); }
  }
  return doc;
}

export async function downloadHandoverPdf(s: ReportSnapshot, cancelledBy?: string | null) {
  const d = await buildHandoverPdf(s, { cancelledBy });
  d.save(`${s.reportNo}.pdf`);
}

export async function handoverPdfUrl(s: ReportSnapshot, cancelledBy?: string | null) {
  const d = await buildHandoverPdf(s, { cancelledBy });
  return URL.createObjectURL(d.output('blob'));
}

/** Yazdır: PDF gizli bir çerçevede açılır ve yazdırma penceresi çağrılır. */
export async function printHandoverPdf(s: ReportSnapshot, cancelledBy?: string | null) {
  const d = await buildHandoverPdf(s, { cancelledBy });
  d.autoPrint();
  const url = URL.createObjectURL(d.output('blob'));
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed'; frame.style.right = '0'; frame.style.bottom = '0'; frame.style.width = '0'; frame.style.height = '0'; frame.style.border = '0';
  frame.src = url;
  document.body.appendChild(frame);
  frame.onload = () => { try { frame.contentWindow?.focus(); frame.contentWindow?.print(); } catch { window.open(url, '_blank'); } };
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 120000);
}
