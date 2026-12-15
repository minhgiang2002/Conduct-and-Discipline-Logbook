import React, { useState } from 'react';
import { BookOpenCheck, ShieldCheck, FileSpreadsheet, Users, Eye, EyeOff, ExternalLink } from 'lucide-react';
import { FIREBASE_AUTH_PROVIDERS_URL } from '../firebase';

interface LoginScreenProps {
  loading: boolean;
  errorMessage: string | null;
  authProviderDisabled?: boolean;
  onLogin: (username: string, password: string) => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  loading,
  errorMessage,
  authProviderDisabled = false,
  onLogin,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setLocalError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }
    setLocalError(null);
    await onLogin(username.trim(), password);
  };

  const displayError = localError || errorMessage;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Institutional Overview */}
      <div className="lg:w-[54%] bg-slate-900 text-white px-8 py-12 lg:px-16 lg:py-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 text-white">
            <div className="w-9 h-9 rounded-lg bg-blue-800 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <span className="font-semibold text-lg tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              Sổ Nề Nếp
            </span>
          </div>

          <div className="mt-14 max-w-xl">
            <p className="text-sm font-medium text-blue-300">
              Hệ thống quản lý vi phạm học sinh theo lớp
            </p>
            <h1 className="mt-3 text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight">
              Ghi nhận nề nếp minh bạch, phân quyền theo từng lớp học
            </h1>
            <p className="mt-5 text-base text-slate-300 leading-relaxed">
              Quản trị nhà trường thiết lập năm học, học kì, khởi tạo tài khoản và phân công từng giáo viên chủ nhiệm.
              Giáo viên cập nhật danh sách lớp, theo dõi vi phạm theo nguyên lớp hoặc trích xuất riêng từng học sinh ra tệp Excel.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-slate-800 pt-8">
            <div className="space-y-2">
              <ShieldCheck className="w-5 h-5 text-blue-300" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Phân quyền chuẩn xác</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Admin quản trị năm học, học kì, lớp và tạo tài khoản đăng nhập riêng cho từng giáo viên.
              </p>
            </div>
            <div className="space-y-2">
              <Users className="w-5 h-5 text-blue-300" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Lưu trữ 2 góc nhìn</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Tra cứu sổ vi phạm theo toàn lớp và trích xuất hồ sơ vi phạm chi tiết theo từng học sinh.
              </p>
            </div>
            <div className="space-y-2">
              <FileSpreadsheet className="w-5 h-5 text-blue-300" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Xuất báo cáo Excel</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Tải xuống bảng tính chuẩn cột ngày tháng năm, nội dung vi phạm và ghi chú chỉ với một chạm.
              </p>
            </div>
          </div>
        </div>

        <p className="mt-12 text-xs text-slate-500">
          Dữ liệu được lưu trữ trực tiếp trên Firebase Cloud Firestore, đồng bộ đa thiết bị và sẵn sàng chạy trên Vercel.
        </p>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:w-[46%] flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <h2 className="text-2xl font-bold text-slate-900">Đăng nhập hệ thống</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Nhập tên đăng nhập và mật khẩu tài khoản quản trị hoặc tài khoản giáo viên do nhà trường cấp.
          </p>

          {authProviderDisabled && (
            <div
              role="alert"
              className="mt-5 p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2"
            >
              <p className="font-semibold text-amber-900">
                Cần bật đăng nhập Email/Password trên Firebase (chỉ làm 1 lần):
              </p>
              <ol className="list-decimal list-inside space-y-1 text-amber-900/90 leading-relaxed">
                <li>Mở trang cấu hình đăng nhập Firebase bên dưới.</li>
                <li>Nhấn <strong>Add new provider</strong> → chọn <strong>Email/Password</strong> → bật <strong>Enable</strong> → nhấn <strong>Save</strong>.</li>
                <li>Quay lại đây và đăng nhập <strong>admin</strong> / <strong>123456</strong>.</li>
              </ol>
              <a
                href={FIREBASE_AUTH_PROVIDERS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-1 font-semibold text-blue-900 underline hover:text-blue-700"
              >
                <span>Mở Firebase Authentication Providers</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          )}

          {!authProviderDisabled && displayError && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
            >
              {displayError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-xs font-medium text-slate-700 mb-1.5">
                Tên đăng nhập
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                placeholder="VD: admin hoặc gv10a1"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          <p className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
            Giáo viên chưa có tài khoản hoặc quên mật khẩu vui lòng liên hệ Quản trị viên (Admin) để được cấp mới hoặc đặt lại mật khẩu.
          </p>
        </div>
      </div>
    </div>
  );
};
