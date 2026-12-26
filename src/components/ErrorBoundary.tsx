import React from 'react';
import { AlertTriangle, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { logOut } from '../lib/firebase';
import { signOutUser } from '../lib/auth';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isPermissionError: boolean;
  rawDetails?: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare state: ErrorBoundaryState;
  declare props: { children: React.ReactNode };

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || String(error);
    let parsedError = raw;
    let isPerm = raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('insufficient');
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj.error === 'string') {
        parsedError = `${obj.error} (Op: ${obj.operationType || 'unknown'}, Path: ${obj.path || 'unknown'})`;
        isPerm = obj.error.toLowerCase().includes('permission') || obj.error.toLowerCase().includes('insufficient');
      }
    } catch {
      // keep raw message
    }
    return {
      hasError: true,
      errorMessage: parsedError,
      isPermissionError: isPerm,
      rawDetails: raw,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('GBELS Portal ErrorBoundary caught error:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
              {this.state.isPermissionError ? <ShieldAlert size={22} /> : <AlertTriangle size={22} />}
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {this.state.isPermissionError
                  ? 'Access or Cloud Permission Notice'
                  : 'Unexpected Application Error'}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {this.state.isPermissionError
                  ? 'Your current account does not have permission for that cloud action, or the session expired. Your local records remain safe.'
                  : 'Something went wrong while synchronizing or rendering this view. Your saved records remain intact.'}
              </p>
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-rose-300 break-words max-h-40 overflow-y-auto">
            {this.state.errorMessage}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} />
              Reload Portal
            </button>
            <button
              type="button"
              onClick={() => {
                signOutUser();
                logOut().catch(() => {}).finally(() => window.location.reload());
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut size={14} />
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }
}
