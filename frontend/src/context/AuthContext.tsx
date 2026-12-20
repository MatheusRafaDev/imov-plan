"use client";

import { createContext, useState, useContext, useEffect, useCallback, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import Cookies from "js-cookie";
import { usePlanStore } from "@/store/usePlanStore";

function getCookieExpiryDays(): number {
  if (typeof navigator !== "undefined" && /mobi|android|iphone|ipad|ipod/i.test(navigator.userAgent)) {
    return 30;
  }
  return 7;
}

function isSameUser(a: User | null, b: User | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.email === b.email &&
    a.name === b.name &&
    a.dataNascimento === b.dataNascimento
  );
}

type User = {
  id: string;
  email: string;
  name: string;
  dataNascimento: string | null;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  error: string | null;
  register: (email: string, password: string, name: string, dataNascimento?: string) => Promise<{ success: boolean; error?: string }>;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: (token: string) => Promise<{ success: boolean; error?: string }>;
  forgotPassword: (email: string) => Promise<{ success: boolean; error?: string; provider?: string }>;
  validateResetToken: (token: string) => Promise<{ valid: boolean; error?: string }>;
  resetPassword: (token: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  deleteAccount: () => Promise<{ success: boolean; error?: string }>;
  isAuthenticated: () => boolean;
  updateUser: (data: Partial<User>) => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const resetPlan = usePlanStore((state) => state.reset);

  const linkStoredGuestPlan = async (userData: User) => {
    if (typeof window === "undefined") return;
    const planoId = usePlanStore.getState().planoId;
    const sessionId = window.localStorage.getItem("imovplan_session_id");
    if (!planoId || !sessionId) return;

    try {
      await api.post(`/plano/${planoId}/link-user`, null, { params: { usuarioId: userData.id, sessionId } });
    } catch (err: any) {
      // A falha é esperada para um plano já vinculado, inexistente ou de outra sessão.
      // Não pode impedir o login.
      if (err?.response?.status !== 404) console.warn("Não foi possível vincular o plano da sessão.", err);
    }
  };

  const dispatchAuthEvent = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("imovplan:auth-changed"));
    }
  };

  const setUserCookie = (userData: User) => {
    Cookies.set("user", JSON.stringify(userData), { expires: getCookieExpiryDays(), path: "/" });
  };

  const clearAllData = () => {
    setUser(null);
    resetPlan();
    queryClient.clear();
    const allCookies = Cookies.get();
    const cookieKeysToRemove = ["user"];
    for (const cookieName in allCookies) {
      if (cookieKeysToRemove.includes(cookieName) || cookieName.startsWith("imovplan_")) {
        Cookies.remove(cookieName);
        Cookies.remove(cookieName, { path: "/" });
      }
    }
  };

  useEffect(() => {
    async function initAuth() {
      if (typeof window === "undefined") return;

      const storedUser = Cookies.get("user");
      if (!storedUser) {
        // Sem cookie → garante limpeza e libera a tela imediatamente
        clearAllData();
        setLoading(false);
        return;
      }

      // 1. Renderização otimista: hidrata o estado imediatamente a partir do cookie
      //    → a UI já aparece sem esperar o round-trip ao banco
      try {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
      } catch {
        clearAllData();
        setLoading(false);
        return;
      }
      setLoading(false); // libera a tela antes da revalidação

      // 2. Revalidação em background: confirma com o banco se o token ainda é válido
      try {
        const parsedUser = JSON.parse(storedUser);
        const response = await api.get(`/usuario/${parsedUser.id}`);
        const dbUser = response.data;
        const updatedUser: User = {
          id: dbUser.id,
          email: dbUser.email,
          name: dbUser.name,
          dataNascimento: dbUser.dataNascimento,
        };
        setUser((prev) => (isSameUser(prev, updatedUser) ? prev : updatedUser));
        setUserCookie(updatedUser);
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 401 || status === 403 || status === 404) {
          // Token expirado/inválido ou usuário inexistente → desloga
          clearAllData();
        }
        // Erros de rede (5xx, timeout) são não-fatais: mantém o usuário logado
      }
    }
    initAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const register = async (email: string, password: string, name: string, dataNascimento?: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post("/auth/register", { email, password, name, dataNascimento });
      const { user: userData } = response.data;
      queryClient.clear();
      setUser(userData);
      setUserCookie(userData);
      await linkStoredGuestPlan(userData);

      dispatchAuthEvent();
      return { success: true };
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || "Erro ao registrar";
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post("/auth/login", { email, password });
      const { user: userData } = response.data;
      queryClient.clear();
      setUser(userData);
      setUserCookie(userData);
      await linkStoredGuestPlan(userData);
      dispatchAuthEvent();
      return { success: true };
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || "Email ou senha inválidos";
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async (token: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post("/auth/google", { token });
      const { user: userData } = response.data;
      queryClient.clear();
      setUser(userData);
      setUserCookie(userData);
      await linkStoredGuestPlan(userData);
      
      dispatchAuthEvent();
      return { success: true };
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || "Erro ao fazer login com Google";
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const forgotPassword = async (email: string) => {
    setLoading(true);
    setError(null);
    try {
      await api.post("/auth/forgot-password", { email });
      return { success: true };
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || "Erro ao solicitar recuperação de senha";
      const provider = err.response?.data?.provider as string | undefined;
      setError(errorMsg);
      return { success: false, error: errorMsg, provider };
    } finally {
      setLoading(false);
    }
  };

  const validateResetToken = async (token: string) => {
    try {
      await api.get(`/auth/validate-reset-token?token=${encodeURIComponent(token)}`);
      return { valid: true };
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || "Link de recuperação inválido ou expirado.";
      return { valid: false, error: errorMsg };
    }
  };

  const resetPassword = async (token: string, newPassword: string) => {
    setLoading(true);
    setError(null);
    try {
      await api.post("/auth/reset-password", { token, newPassword });
      return { success: true };
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || "Token inválido ou expirado.";
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setError(null);
    // Limpa a sessão local IMEDIATAMENTE para a tela não ficar travada aguardando o backend
    clearAllData();
    dispatchAuthEvent();
    
    try {
      // Envia requisição em background, o navegador tentará concluir antes do redirecionamento
      api.post("/auth/logout").catch(() => {});
    } catch {
      // Ignora erros
    }

    router.replace("/");
  };

  const deleteAccount = async () => {
    setLoading(true);
    setError(null);
    try {
      if (user) {
        // Needs import of UsuarioService, but we can just use api directly here to avoid circular dependencies if any, 
        // or just use api.delete
        await api.delete(`/usuario/${user.id}`);
      }
      clearAllData();
      router.replace("/auth");
      return { success: true };
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || "Erro ao deletar conta";
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const isAuthenticated = () => {
    return !!user;
  };

  const updateUser = useCallback((data: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next: User = { ...prev, ...data };
      if (isSameUser(prev, next)) {
        return prev;
      }
      Cookies.set("user", JSON.stringify(next), { expires: getCookieExpiryDays(), path: "/" });
      return next;
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, error, register, login, loginWithGoogle, forgotPassword, validateResetToken, resetPassword, logout, deleteAccount, isAuthenticated, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

