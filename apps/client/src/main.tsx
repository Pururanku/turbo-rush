import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/orbitron/600.css';
import '@fontsource/orbitron/700.css';
import '@fontsource/orbitron/800.css';
import '@fontsource/orbitron/900.css';
import './styles/index.css';

import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isWebGL2Available } from './game/rendering/webgl';
import { WebGLError } from './pages/WebGLError';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RootErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[turbo-rush] render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex h-full w-full items-center justify-center bg-[#080B14] p-6">
          <div className="glass-panel max-w-lg rounded-2xl p-8 text-center">
            <h1 className="font-display text-xl font-bold text-[#FF6B35]">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[#F5F7FA]/80">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg bg-[#00E5FF] px-5 py-2 text-sm font-semibold text-[#080B14]"
            >
              Reload
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <RootErrorBoundary>
        {isWebGL2Available() ? <App /> : <WebGLError />}
      </RootErrorBoundary>
    </StrictMode>,
  );
}
