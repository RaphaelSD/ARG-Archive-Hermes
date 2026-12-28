'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { ChevronDown, LogOut, UserRound, ShieldCheck, KeyRound } from 'lucide-react';
import { Brand } from './brand';
import { useEscape } from './use-escape';
import { AuthModal, type AuthUser } from '@/components/auth-modal';

const nav = [
  { href: '/', label: 'Архив дел' },
  { href: '/detective', label: 'Детектив Келлер' },
  { href: '/city', label: 'Город' },
  { href: '/news', label: 'Новости' },
  { href: '/about', label: 'О проекте' },
] as const;

export function SiteHeader({ allowLogin }: { allowLogin: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const fetchCurrentUser = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoadingUser(false);
    }
  };

  useEffect(() => {
    if (allowLogin && !pathname?.startsWith('/cases')) {
      fetchCurrentUser();
    }
  }, [pathname, allowLogin]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEscape(isMenuOpen, () => setIsMenuOpen(false));
  // Early return ONLY after all hooks
  if (pathname?.startsWith('/cases')) {
    return null;
  }

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      setIsMenuOpen(false);
      router.refresh();
      window.location.reload();
    } catch (err) {
      console.error('Logout error', err);
    }
  };

  const handleAuthSuccess = (newUser: AuthUser) => {
    setUser(newUser);
    router.refresh();
    window.location.reload();
  };

  return (
    <>
      <header className="mast">
        <Brand />
        <nav aria-label="Разделы архива">
          {nav.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="mast-end">
          {!allowLogin && (
            <Link href="/about" aria-label="Как играть">
              Как играть <span aria-hidden>?</span>
            </Link>
          )}
          {allowLogin && (
            <div className="relative ml-auto lg:ml-0" ref={menuRef}>
              {user ? (
                <button
                  type="button"
                  onClick={() => setIsMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2 border border-primary/50 bg-primary/10 px-3 py-2 text-foreground transition-colors hover:border-primary hover:bg-primary/15"
                  title="Профиль оператора ОВР"
                >
                  <ShieldCheck className="size-4 text-primary" />
                  <span className="label-xs max-w-[120px] truncate sm:max-w-[180px]">
                    {user.name || 'Мой профиль'}
                  </span>
                  <span className="hidden sm:inline border border-primary/60 px-1 py-0.2 font-mono text-[9px] uppercase tracking-wider text-primary">
                    ОВР
                  </span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="flex items-center gap-2 border border-border/70 bg-secondary/30 px-3 py-2 text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
                  title="Войти в систему архива"
                >
                  <UserRound className="size-4" />
                  <span className="label-xs">Вход в архив</span>
                </button>
              )}

              {/* Dropdown Menu for Authenticated User */}
              {user && isMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 border border-border/80 bg-card p-3 shadow-2xl z-50 animate-in fade-in-50 zoom-in-95">
                  <div className="border-b border-border/60 pb-2.5">
                    <div className="flex items-center justify-between">
                      <span className="label-xs text-muted-foreground">УЧЕТНАЯ ЗАПИСЬ</span>
                      <span className="border border-stamp/50 px-1.5 py-0.5 font-mono text-[9px] uppercase text-stamp">
                        ДОПУСК
                      </span>
                    </div>
                    <div className="mt-1 font-display text-sm uppercase text-foreground">{user.name}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{user.email}</div>
                    <div className="mt-1 text-[11px] text-primary/80">
                      Статус: Оператор архива ({user.role})
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 border border-border/60 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:border-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <LogOut className="size-3.5" />
                      <span>Выйти из архива</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Auth modal */}
      {allowLogin && isAuthModalOpen && (
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}
    </>
  );
}
