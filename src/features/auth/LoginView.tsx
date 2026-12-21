import { NexoraBrand } from '../../components/common/NexoraBrand';
import React, { useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { authApi } from '../../services/api/auth.api';
import { useAuthStore } from '../../store/auth.store';
import { Role, User } from '../../types';

interface LoginViewProps {
  notice?: string;
  onLoggedIn: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoggedIn, notice }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(notice || '');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const setCurrentUser = useAuthStore((state) => state.setCurrentUser);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const login = await authApi.login(email.trim(), password);
      sessionStorage.setItem('accessToken', login.accessToken || login.token || '');
      const user: User = {
        id: login.userId,
        full_name: login.fullName,
        name: login.fullName,
        email: login.email,
        department_id: login.departmentId ?? 0,
        departmentId: login.departmentId ?? 0,
        system_role: login.systemRole as Role,
        role: login.systemRole as Role,
        status: 'ACTIVE',
      };
      setCurrentUser(user);
      onLoggedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email hoặc mật khẩu không đúng');
      window.requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-dvh bg-white lg:grid-cols-2">
      <NexoraArtwork />
      <section className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-[396px]">
          <div className="mb-14"><NexoraBrand /></div>
          <form onSubmit={submit} className="space-y-7 animate-fade-in motion-reduce:animate-none" aria-label="Đăng nhập hệ thống">
            <div className="pb-2">
              <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-slate-900 sm:text-4xl">Chào mừng trở lại</h1>
            </div>

            {error && (
              <div ref={errorRef} tabIndex={-1} role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 outline-none focus:ring-2 focus:ring-red-300">
                {error}
              </div>
            )}

            <div className="space-y-5">
              <label htmlFor="login-email" className="block text-sm font-semibold text-slate-700">
                Email
                <div className="relative mt-2">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input
                    id="login-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    autoComplete="username"
                    required
                    placeholder="ten@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100"
                  />
                </div>
              </label>

              <label htmlFor="login-password" className="block text-sm font-semibold text-slate-700">
                Mật khẩu
                <div className="relative mt-2">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input
                    id="login-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    placeholder="Nhập mật khẩu"
                    className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-11 pr-12 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#204de5] hover:bg-[#153bc0] py-3.5 text-sm font-bold text-white transition-colors duration-200 disabled:pointer-events-none disabled:opacity-60 motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {loading ? (
                <>
                  <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  Đang đăng nhập...
                </>
              ) : (
                <>
                  Đăng nhập
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
};

function NexoraArtwork() {
  return (
    <div aria-hidden="true" className="relative hidden overflow-hidden bg-[#133fd4] lg:block">
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 800 900" fill="none">
        <g strokeWidth="3.5" strokeLinecap="round">
          {Array.from({ length: 32 }, (_, i) => {
            const t = i / 31;
            const left = 110 + 164 * t;
            const right = 526 + 164 * t;
            const top = 320 - 140 * t;
            const bottom = 720 - 140 * t;
            return (
              <path key={i} stroke={i === 31 ? '#baffd9' : '#eff6ff'} strokeOpacity={0.32 + 0.68 * t}
                d={`M${-480 + t * 350} 1600
                  C${-350 + t * 380} 850 ${left} 840 ${left} 550
                  V${top + 65} Q${left} ${top - 42} ${left + 73} ${top + 31}
                  L${right - 73} ${bottom - 31} Q${right} ${bottom + 42} ${right} ${bottom - 65}
                  V430`} />
            );
          })}
        </g>
        <path d="M608 145C619 239 629 249 723 260C629 271 619 281 608 375C597 281 587 271 493 260C587 249 597 239 608 145Z" fill="#baffd9" />
      </svg>
    </div>
  );
}
