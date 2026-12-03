import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Product } from '../types';
import {
  Printer,
  QrCode,
  CheckSquare,
  Square,
  Search,
  Layers,
  Tag,
  Building2,
  Hash,
  Loader2,
} from 'lucide-react';

export const PrintableQrPage: React.FC = () => {
  const { store } = useAuth();
  const currency = store?.currency || 'ETB';

  const [products, setProducts] = useState<Product[]>([]);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [customCopies, setCustomCopies] = useState<Record<string, number>>({});
  const [defaultCopies, setDefaultCopies] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [layoutMode, setLayoutMode] = useState<'a4' | 'roll58'>('a4');

  // Sticker display options
  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      try {
        const data = await api.getProducts({ activeOnly: true });
        setProducts(data);
        setSelectedIds(new Set(data.slice(0, 9).map((p) => p.id)));

        // Generate crisp offline QR Data URLs in-browser
        const generated: Record<string, string> = {};
        await Promise.all(
          data.map(async (prod) => {
            try {
              generated[prod.id] = await QRCode.toDataURL(prod.barcode || prod.sku, {
                width: 160,
                margin: 1,
                errorCorrectionLevel: 'M',
              });
            } catch {
              // ignore individual failure
            }
          }),
        );
        setQrDataUrls(generated);
      } catch (err) {
        console.error('Failed to load products for QR sheet:', err);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, searchQuery, selectedCategory]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredProducts.forEach((p) => next.add(p.id));
      return next;
    });
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const getCopiesForProduct = (id: string) => customCopies[id] ?? defaultCopies;

  const setProductCopies = (id: string, count: number) => {
    const clamped = Math.max(1, Math.min(100, count || 1));
    setCustomCopies((prev) => ({ ...prev, [id]: clamped }));
  };

  const printableList: Product[] = [];
  products.forEach((p) => {
    if (selectedIds.has(p.id)) {
      const count = getCopiesForProduct(p.id);
      for (let i = 0; i < count; i++) {
        printableList.push(p);
      }
    }
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-slate-900 p-5 rounded-3xl border border-slate-800">
        <div>
          <div className="flex items-center space-x-2 text-emerald-400">
            <QrCode className="w-6 h-6" />
            <h1 className="text-xl font-black text-white tracking-tight">
              Offline QR Sticker & Label Generator
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Generates crisp QR labels locally (works offline) for A4 sticker sheets or 58mm thermal label rolls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Format Switcher */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
            <button
              onClick={() => setLayoutMode('a4')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                layoutMode === 'a4'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              A4 3×8 Grid
            </button>
            <button
              onClick={() => setLayoutMode('roll58')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                layoutMode === 'roll58'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              58mm Label Roll
            </button>
          </div>

          <div className="flex items-center space-x-2 text-xs bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
            <span className="text-slate-400 font-medium">Default copies:</span>
            <input
              type="number"
              min="1"
              max="50"
              value={defaultCopies}
              onChange={(e) => {
                setDefaultCopies(Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)));
                setCustomCopies({});
              }}
              className="w-12 bg-slate-800 border border-slate-700 rounded-lg px-1.5 py-0.5 text-center font-mono font-bold text-white focus:outline-none"
            />
          </div>

          <button
            onClick={handlePrint}
            disabled={printableList.length === 0}
            className="flex items-center space-x-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-950/40 transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>Print {printableList.length} Stickers</span>
          </button>
        </div>
      </div>

      {/* Display Toggles & Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search + Category */}
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter items by name, SKU, barcode..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat === 'All' && <Layers className="w-3 h-3 mr-1" />}
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Label Field Toggles + Quick Select */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              onClick={() => setShowStoreName((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center space-x-1 ${
                showStoreName
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              <Building2 className="w-3 h-3" />
              <span>Store</span>
            </button>
            <button
              onClick={() => setShowPrice((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center space-x-1 ${
                showPrice
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              <Tag className="w-3 h-3" />
              <span>Price</span>
            </button>
            <button
              onClick={() => setShowSku((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center space-x-1 ${
                showSku
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              <Hash className="w-3 h-3" />
              <span>SKU</span>
            </button>

            <span className="text-slate-700">|</span>

            <button
              onClick={selectFiltered}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-semibold transition-colors"
            >
              Select Visible
            </button>
            <button
              onClick={deselectAll}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold transition-colors"
            >
              Clear All
            </button>
          </div>
        </div>

        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          Catalog Items ({selectedIds.size} selected • {printableList.length} total stickers queued)
        </h4>

        {isLoading ? (
          <div className="py-8 flex items-center justify-center text-slate-400 text-xs space-x-2">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <span>Generating offline QR labels...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto pr-1">
            {filteredProducts.map((prod) => {
              const isSelected = selectedIds.has(prod.id);
              const copies = getCopiesForProduct(prod.id);
              return (
                <div
                  key={prod.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all text-xs ${
                    isSelected
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <button
                    onClick={() => toggleSelect(prod.id)}
                    className="flex items-start space-x-2 text-left flex-1 min-w-0"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{prod.name}</div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {prod.sellingPrice.toFixed(2)} {currency}
                      </div>
                    </div>
                  </button>

                  {isSelected && (
                    <div className="flex items-center space-x-1 shrink-0">
                      <span className="text-[10px] text-slate-400">×</span>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={copies}
                        onChange={(e) => setProductCopies(prod.id, parseInt(e.target.value, 10))}
                        className="w-11 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-center font-mono text-[11px] font-bold text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Printable Sheet Preview */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-white">
            Print Preview ({layoutMode === 'a4' ? 'A4 3-Column Sheet' : '58mm Thermal Label Roll'})
          </h3>
          <span className="text-xs font-mono text-slate-400">
            100% Offline Vector/Bitmap QR Rendering
          </span>
        </div>

        {printableList.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs bg-slate-950 rounded-2xl border border-slate-800">
            Select at least one product above to preview printable QR stickers.
          </div>
        ) : (
          <div className={layoutMode === 'roll58' ? 'flex justify-center' : ''}>
            <div
              id="printable-sticker-sheet"
              data-layout={layoutMode}
              className={
                layoutMode === 'a4'
                  ? 'bg-white text-black p-6 rounded-2xl shadow-xl grid grid-cols-2 sm:grid-cols-3 gap-4'
                  : 'bg-white text-black p-3 rounded-xl shadow-xl w-[230px] flex flex-col gap-3'
              }
            >
              {printableList.map((prod, index) => {
                const qrSrc = qrDataUrls[prod.id];

                return (
                  <div
                    key={`${prod.id}-${index}`}
                    className="qr-sticker-card border border-dashed border-gray-400 p-2.5 rounded-lg flex items-center justify-between space-x-2 bg-white"
                  >
                    <div className="flex-1 pr-1 overflow-hidden">
                      {showStoreName && (
                        <div className="text-[9px] uppercase tracking-wider text-gray-500 font-bold truncate">
                          {store?.name}
                        </div>
                      )}
                      <h5 className="font-bold text-xs leading-tight text-gray-900 truncate">
                        {prod.name}
                      </h5>
                      {showSku && (
                        <div className="text-[10px] font-mono text-gray-600 mt-0.5 truncate">
                          SKU: {prod.sku}
                        </div>
                      )}
                      {showPrice && (
                        <div className="text-xs font-black font-mono text-gray-900 mt-1">
                          {prod.sellingPrice.toFixed(2)} {currency}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-col items-center">
                      {qrSrc ? (
                        <img
                          src={qrSrc}
                          alt={prod.barcode}
                          className={layoutMode === 'roll58' ? 'w-12 h-12 object-contain' : 'w-14 h-14 object-contain'}
                        />
                      ) : (
                        <div className="w-12 h-12 bg-gray-100 flex items-center justify-center text-[8px] text-gray-500">
                          QR
                        </div>
                      )}
                      <span className="text-[8px] font-mono font-semibold text-gray-700 mt-0.5">
                        {prod.barcode}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
