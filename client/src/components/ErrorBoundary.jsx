import React from 'react';
import { AlertTriangle } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// ERROR BOUNDARY - Ngăn trắng trang khi component crash
// ═══════════════════════════════════════════════════════════════════════════════

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    import('../utils/telemetry')
      .then(({ captureClientError }) => {
        captureClientError(error, { componentStack: errorInfo?.componentStack || '' });
      })
      .catch(() => {});
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      // Nếu có custom fallback UI từ props → dùng nó
      if (this.props.fallback) {
        return typeof this.props.fallback === 'function'
          ? this.props.fallback({ error: this.state.error, reset: this.handleReset })
          : this.props.fallback;
      }

      // Default fallback UI
      const isInline = this.props.inline;

      if (isInline) {
        return (
          <div style={{
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: '16px',
            padding: '1.5rem',
            color: '#991B1B',
            textAlign: 'center',
            fontSize: '0.875rem',
          }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.5rem', color: '#DC2626' }}><AlertTriangle size={28} /></div>
            <p style={{ fontWeight: 700, marginBottom: '0.25rem', color: '#0F172A' }}>Có lỗi xảy ra trong tính năng này</p>
            <p style={{ color: '#475569', marginBottom: '1rem', fontSize: '0.75rem' }}>
              {this.state.error?.message || 'Lỗi không xác định'}
            </p>
            <button
              onClick={this.handleReset}
              style={{
                background: '#DC2626',
                color: '#fff',
                border: 'none',
                borderRadius: '10px',
                padding: '0.45rem 1.1rem',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.8rem',
              }}
            >
              Thử lại
            </button>
          </div>
        );
      }

      // Full page error
      return (
        <div style={{
          minHeight: '100vh',
          background: '#F8FAFC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Helvetica, Arial, sans-serif',
        }}>
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #FECACA',
            borderRadius: '20px',
            padding: '2.5rem',
            maxWidth: '480px',
            width: '100%',
            textAlign: 'center',
            boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.08)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem', color: '#DC2626' }}><AlertTriangle size={48} /></div>
            <h2 style={{ color: '#0F172A', fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem' }}>
              Ứng dụng gặp lỗi không mong muốn
            </h2>
            <p style={{ color: '#475569', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
              {this.state.error?.message || 'Đã xảy ra lỗi. Vui lòng tải lại trang.'}
            </p>

            {/* Chi tiết lỗi (development only) */}
            {import.meta.env.DEV && this.state.errorInfo && (
              <pre style={{
                background: '#F1F5F9',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                padding: '1rem',
                fontSize: '0.7rem',
                color: '#334155',
                textAlign: 'left',
                overflow: 'auto',
                maxHeight: '200px',
                marginBottom: '1.5rem',
              }}>
                {this.state.errorInfo.componentStack}
              </pre>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button
                onClick={this.handleReset}
                style={{
                  background: '#DC2626',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '0.6rem 1.5rem',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                }}
              >
                Thử lại
              </button>
              <button
                onClick={() => window.location.reload()}
                style={{
                  background: '#F1F5F9',
                  color: '#334155',
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  padding: '0.6rem 1.5rem',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                }}
              >
                Tải lại trang
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
