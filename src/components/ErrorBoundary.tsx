import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected application error occurred.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("TorqueLedger ErrorBoundary caught:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-50 dark:bg-[#0B0C0E] text-zinc-900 dark:text-[#F4F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
                Something went wrong
              </h2>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              TorqueLedger encountered an unexpected error while syncing data.
              Your saved records remain intact.
            </p>
            <div className="bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800/80 rounded-lg p-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 break-words max-h-28 overflow-auto">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.reload();
              }}
              className="w-full inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm px-4 py-2.5 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload TorqueLedger
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
