import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0B0D12] p-6 text-center text-white">
          <div className="max-w-md rounded-2xl border border-white/10 bg-[#131620] p-6">
            <h1 className="font-display text-xl font-bold text-white">حدث خطأ غير متوقع</h1>
            <p className="mt-2 text-sm text-slate-400">يرجى إعادة تحميل الصفحة للمتابعة.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-[#0B0D12]"
            >
              إعادة التحميل
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
