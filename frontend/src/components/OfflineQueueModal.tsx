import React from 'react';
import { X, RefreshCw, Trash2, WifiOff, AlertTriangle, Printer, Loader2, CheckCircle2 } from 'lucide-react';
import { QueuedOfflineOrder } from '../utils/offlinePos';
import { SalesOrder } from '../types';

interface OfflineQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  queue: QueuedOfflineOrder[];
  isOnline: boolean;
  isSyncing: boolean;
  currency: string;
  onSyncAll: () => void;
  onDiscard: (id: string) => void;
  onViewReceipt: (order: SalesOrder) => void;
}

export const OfflineQueueModal: React.FC<OfflineQueueModalProps> = ({
  isOpen,
  onClose,
  queue,
  isOnline,
  isSyncing,
  currency,
  onSyncAll,
  onDiscard,
  onViewReceipt,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center space-x-2.5">
            <WifiOff className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-bold text-white">Offline Sales Sync Queue</h3>
              <p className="text-xs text-slate-400">
                Sales recorded without internet are stored locally and uploaded once back online.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3">
          {queue.length === 0 ? (
            <div className="py-10 text-center text-slate-400 flex flex-col items-center space-y-2 bg-slate-950 rounded-2xl border border-slate-800">
              <CheckCircle2 className="w-9 h-9 text-emerald-400" />
              <p className="text-sm font-semibold text-white">All Sales Synced!</p>
              <p className="text-xs text-slate-500">No pending offline transactions in local queue.</p>
            </div>
          ) : (
            queue.map((entry) => (
              <div
                key={entry.id}
                className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-mono font-bold text-xs text-white">
                        {entry.receiptNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          entry.status === 'FAILED'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                      {new Date(entry.createdAt).toLocaleString()} • {entry.previewOrder.items.length} item(s) •{' '}
                      <span className="text-emerald-400 font-bold">
                        {entry.previewOrder.grandTotal.toFixed(2)} {currency}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center space-x-1.5 shrink-0">
                    <button
                      onClick={() => onViewReceipt(entry.previewOrder)}
                      title="Reprint receipt"
                      className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5 text-emerald-400" />
                    </button>
                    <button
                      onClick={() => onDiscard(entry.id)}
                      title="Remove from queue"
                      className="p-2 bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {entry.lastError && (
                  <div className="p-2.5 bg-rose-950/60 border border-rose-800/70 rounded-xl text-[11px] text-rose-200 flex items-start space-x-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    <span>Sync error: {entry.lastError}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            Connection:{' '}
            <strong className={isOnline ? 'text-emerald-400' : 'text-amber-400'}>
              {isOnline ? 'Online' : 'Offline'}
            </strong>
          </span>

          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl"
            >
              Close
            </button>
            {queue.length > 0 && (
              <button
                onClick={onSyncAll}
                disabled={isSyncing || !isOnline}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5"
              >
                {isSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{isSyncing ? 'Syncing...' : `Sync ${queue.length} Orders Now`}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
