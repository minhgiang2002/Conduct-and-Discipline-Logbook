import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Ứng dụng gặp sự cố khi xử lý dữ liệu. Vui lòng thử tải lại trang.';
      if (this.state.message.includes('Missing or insufficient permissions') || this.state.message.includes('quyền')) {
        friendly = 'Tài khoản của bạn chưa được cấp quyền truy cập vùng dữ liệu này. Vui lòng liên hệ quản trị viên nhà trường.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Hệ thống tạm thời vượt hạn mức truy vấn Firestore trong ngày. Hạn mức sẽ tự động đặt lại vào ngày hôm sau.';
      } else if (this.state.message.includes('Failed to fetch') || this.state.message.includes('NetworkError')) {
        friendly = 'Không thể kết nối đến cơ sở dữ liệu đám mây. Vui lòng kiểm tra kết nối mạng và thử lại.';
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-semibold text-slate-900">Không thể hoàn tất thao tác</h1>
            <p className="text-sm text-slate-600 leading-relaxed">{friendly}</p>
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors"
              >
                Tải lại ứng dụng
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Thử lại
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
