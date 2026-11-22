import React, { useState } from 'react';
import { X, Upload, FileText, CheckCircle2, AlertTriangle, Download, Loader2 } from 'lucide-react';
import { api } from '../services/api';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface ParsedProduct {
  name: string;
  sku: string;
  barcode: string;
  category: string;
  sellingPrice: number;
  currentCostPrice: number;
  initialStock: number;
  lowStockThreshold: number;
  isValid: boolean;
  error?: string;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [csvText, setCsvText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedProduct[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [importResult, setImportResult] = useState<{
    insertedCount: number;
    skippedCount: number;
    skipped: Array<{ name: string; sku: string; reason: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    const headers = 'name,sku,barcode,category,sellingPrice,currentCostPrice,initialStock,lowStockThreshold';
    const sampleRow1 = 'Coca-Cola 500ml,BEV-COKE-500,890103000001,Beverages,35.00,25.00,50,10';
    const sampleRow2 = 'Local Teff Flour 1kg,GROC-TEFF-1KG,890103000002,Grains,120.00,95.00,100,20';
    const csv = `${headers}\n${sampleRow1}\n${sampleRow2}`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'retail_product_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const parseCsvData = (text: string) => {
    setError(null);
    setImportResult(null);
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) {
      setError('CSV must contain a header row and at least one data row.');
      setParsedRows([]);
      return;
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const nameIdx = headers.indexOf('name');
    const skuIdx = headers.indexOf('sku');
    const barcodeIdx = headers.indexOf('barcode');
    const catIdx = headers.indexOf('category');
    const sellIdx = headers.findIndex((h) => h.includes('selling') || h === 'price');
    const costIdx = headers.findIndex((h) => h.includes('cost'));
    const stockIdx = headers.findIndex((h) => h.includes('stock') || h.includes('qty'));
    const lowIdx = headers.findIndex((h) => h.includes('low') || h.includes('threshold'));

    if (nameIdx === -1 || skuIdx === -1 || barcodeIdx === -1 || sellIdx === -1) {
      setError('CSV header must include at least: name, sku, barcode, sellingPrice');
      return;
    }

    const rows: ParsedProduct[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const cols = line.split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));

      const name = cols[nameIdx] || '';
      const sku = cols[skuIdx] || '';
      const barcode = cols[barcodeIdx] || '';
      const category = catIdx > -1 && cols[catIdx] ? cols[catIdx] : 'General';
      const sellingPrice = parseFloat(cols[sellIdx]) || 0;
      const currentCostPrice = costIdx > -1 ? parseFloat(cols[costIdx]) || 0 : 0;
      const initialStock = stockIdx > -1 ? parseInt(cols[stockIdx], 10) || 0 : 0;
      const lowStockThreshold = lowIdx > -1 ? parseInt(cols[lowIdx], 10) || 5 : 5;

      let isValid = true;
      let rowError = '';

      if (!name) {
        isValid = false;
        rowError = 'Missing name';
      } else if (!sku) {
        isValid = false;
        rowError = 'Missing SKU';
      } else if (!barcode) {
        isValid = false;
        rowError = 'Missing barcode';
      } else if (sellingPrice <= 0) {
        isValid = false;
        rowError = 'Price must be > 0';
      }

      rows.push({
        name,
        sku,
        barcode,
        category,
        sellingPrice,
        currentCostPrice,
        initialStock,
        lowStockThreshold,
        isValid,
        error: rowError,
      });
    }

    setParsedRows(rows);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setCsvText(content);
      parseCsvData(content);
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async () => {
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setError('No valid rows found to import.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const payload = validRows.map((r) => ({
        name: r.name,
        sku: r.sku,
        barcode: r.barcode,
        category: r.category,
        sellingPrice: r.sellingPrice,
        currentCostPrice: r.currentCostPrice,
        initialStock: r.initialStock,
        lowStockThreshold: r.lowStockThreshold,
      }));

      const res = await api.bulkImportProducts(payload);
      setImportResult(res);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Bulk import failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;
  const invalidCount = parsedRows.length - validCount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center space-x-2.5">
            <Upload className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white">Bulk CSV Product Import</h3>
              <p className="text-xs text-slate-400">Import hundreds of items in seconds via spreadsheet</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handleDownloadTemplate}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Download Template</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3.5 bg-rose-950/80 border border-rose-800 text-rose-200 rounded-xl text-xs flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {importResult ? (
            <div className="p-6 bg-slate-950 rounded-2xl border border-emerald-500/30 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h4 className="text-lg font-bold text-white">Import Complete!</h4>
              <p className="text-sm text-slate-300">
                Successfully created <span className="font-bold text-emerald-400 font-mono">{importResult.insertedCount}</span> new products.
              </p>
              {importResult.skippedCount > 0 && (
                <div className="text-xs text-amber-300 bg-amber-950/60 p-3 rounded-xl border border-amber-800 max-h-40 overflow-y-auto text-left space-y-1">
                  <p className="font-bold">{importResult.skippedCount} items skipped (already in store):</p>
                  {importResult.skipped.map((s, idx) => (
                    <div key={idx} className="font-mono">
                      • {s.name} ({s.sku}): {s.reason}
                    </div>
                  ))}
                </div>
              )}
              <button
                onClick={() => {
                  setImportResult(null);
                  onClose();
                }}
                className="mt-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              {/* File Dropzone & Paste Area */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="border-2 border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-950 rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer transition-colors text-center group">
                  <Upload className="w-8 h-8 text-slate-500 group-hover:text-emerald-400 transition-colors mb-2" />
                  <span className="text-xs font-bold text-slate-200">Upload CSV file</span>
                  <span className="text-[11px] text-slate-500 mt-1">.csv or .txt from Excel / Google Sheets</span>
                  <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
                </label>

                <div className="flex flex-col">
                  <span className="text-xs font-medium text-slate-400 mb-1.5">Or paste comma-separated values:</span>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => {
                      setCsvText(e.target.value);
                      parseCsvData(e.target.value);
                    }}
                    placeholder={`name,sku,barcode,category,sellingPrice,currentCostPrice,initialStock,lowStockThreshold\nItem 1,SKU01,BAR01,Groceries,45,30,20,5`}
                    className="flex-1 w-full bg-slate-950 border border-slate-700 rounded-2xl p-3 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>
              </div>

              {/* Preview Table */}
              {parsedRows.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300">
                      Parsed Preview: <span className="text-emerald-400 font-mono">{validCount} valid</span>
                      {invalidCount > 0 && <span className="text-rose-400 font-mono ml-2">({invalidCount} errors)</span>}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">Showing first 20 items</span>
                  </div>

                  <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-slate-800/80 text-slate-400 text-[10px] uppercase font-bold sticky top-0">
                        <tr>
                          <th className="py-2 px-3">STATUS</th>
                          <th className="py-2 px-3">NAME</th>
                          <th className="py-2 px-3">SKU</th>
                          <th className="py-2 px-3">BARCODE</th>
                          <th className="py-2 px-3">CATEGORY</th>
                          <th className="py-2 px-3 text-right">SELL PRICE</th>
                          <th className="py-2 px-3 text-right">STOCK</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-[11px]">
                        {parsedRows.slice(0, 20).map((row, idx) => (
                          <tr key={idx} className={row.isValid ? 'hover:bg-slate-900/60' : 'bg-rose-950/20 text-rose-300'}>
                            <td className="py-2 px-3">
                              {row.isValid ? (
                                <span className="text-emerald-400 font-bold">OK</span>
                              ) : (
                                <span className="text-rose-400 font-bold" title={row.error}>
                                  ERR: {row.error}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 truncate max-w-[120px] font-sans font-medium text-white">{row.name}</td>
                            <td className="py-2 px-3 text-slate-300">{row.sku}</td>
                            <td className="py-2 px-3 text-slate-400">{row.barcode}</td>
                            <td className="py-2 px-3 text-slate-400">{row.category}</td>
                            <td className="py-2 px-3 text-right text-emerald-400 font-bold">{row.sellingPrice.toFixed(2)}</td>
                            <td className="py-2 px-3 text-right text-slate-300">{row.initialStock}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!importResult && (
          <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {validCount > 0 ? `Ready to import ${validCount} products` : 'Select or paste CSV to begin'}
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={validCount === 0 || isSubmitting}
                onClick={handleImportSubmit}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-md transition-colors flex items-center space-x-1.5"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>Import {validCount} Products</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
