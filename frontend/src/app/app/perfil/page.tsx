"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/context/AuthContext";
import { UsuarioService, UpdateProfilePayload } from "@/services/UsuarioService";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/DateInput";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { useModalAccessibility } from "@/hooks/useModalAccessibility";
import { ExportPlanDropdown } from "@/components/ExportPlanDropdown";
import { usePlanLogic } from "@/hooks/usePlanLogic";
import {
  User,
  Mail,
  Calendar,
  Save,
  Loader2,
  Trash2,
  KeyRound,
  ShieldCheck,
  MailCheck,
  ArrowRight,
  LogOut,
  X,
  Download,
} from "lucide-react";

export default function PerfilPage() {
  const { user, updateUser, deleteAccount, forgotPassword, logout } = useAuth();
  const planLogic = usePlanLogic();
  const hasSimulacaoParaExportar = Boolean(planLogic.backendData?.detalhesMensais?.length);
  const nomePlanoAtivo = planLogic.objetivo?.nomePlano?.trim() || "";
  const [saving, setSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(!user);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useModalAccessibility(() => !deleting && setShowDeleteModal(false), deleting || !showDeleteModal);

  // Redefinicao de senha via email
  const [sendingResetEmail, setSendingResetEmail] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Renderização instantânea: inicializa diretamente com os dados já presentes no usuário
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [dataNascimento, setDataNascimento] = useState(user?.dataNascimento || "");

  const userId = user?.id;
  const updateUserRef = useRef(updateUser);
  const userSnapshotRef = useRef(user);

  useEffect(() => {
    updateUserRef.current = updateUser;
    userSnapshotRef.current = user;
  }, [updateUser, user]);

  useEffect(() => {
    if (!userId) return;

    let active = true;

    async function loadProfile() {
      try {
        const profile = await UsuarioService.getProfile(userId!);
        if (active) {
          setName(profile.name || "");
          setEmail(profile.email || "");
          setDataNascimento(profile.dataNascimento || "");
          updateUserRef.current(profile);
        }
      } catch {
        const fallback = userSnapshotRef.current;
        if (active && fallback) {
          setName(fallback.name || "");
          setEmail(fallback.email || "");
          setDataNascimento(fallback.dataNascimento || "");
        }
      } finally {
        if (active) {
          setLoadingProfile(false);
        }
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [userId]);

  const getInitials = (n: string) => {
    return n
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);

    try {
      const payload: UpdateProfilePayload = {
        name: name.trim(),
        dataNascimento: dataNascimento ? dataNascimento.trim() : "",
      };

      const updated = await UsuarioService.updateProfile(user.id, payload);
      updateUser(updated);
      toast.success("Perfil atualizado com sucesso!");
    } catch (error: any) {
      const message = error?.response?.data?.message || "Erro ao salvar perfil. Tente novamente.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  // Envia o mesmo link de recuperacao que o "Esqueci minha senha"
  const handleSendResetLink = async () => {
    if (!email) return;
    setSendingResetEmail(true);
    try {
      const result = await forgotPassword(email);
      if (result.success) {
        setResetEmailSent(true);
        toast.success("Link de redefinição enviado! Verifique seu e-mail.");
      } else if (result.provider === "google") {
        toast.error("Esta conta usa autenticação pelo Google. Não é possível definir senha aqui.");
      } else {
        toast.error(result.error || "Não foi possível enviar o e-mail. Tente novamente.");
      }
    } finally {
      setSendingResetEmail(false);
    }
  };

  const handleExportarDados = async () => {
    setIsExporting(true);
    const toastId = toast.loading("Preparando exportação dos dados...");

    try {
      const response = await api.get("/plano/exportar-dados");
      const json = JSON.stringify(response.data, null, 2);
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const data = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `imov-plan-dados-${data}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Dados exportados com sucesso!", { id: toastId });
    } catch (error) {
      console.error("[PerfilPage] Erro ao exportar dados:", error);
      toast.error("Não foi possível exportar os dados.", { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  if (!user && loadingProfile) {
    return (
      <div className="max-w-4xl mx-auto space-y-8 animate-fade-in-up pb-12">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 rounded-2xl bg-secondary/60 animate-shimmer" />
          <div className="space-y-2">
            <div className="h-4 w-24 bg-secondary/60 rounded animate-shimmer" />
            <div className="h-7 w-48 bg-secondary/80 rounded animate-shimmer" />
            <div className="h-4 w-36 bg-secondary/50 rounded animate-shimmer" />
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          <div className="h-64 rounded-2xl bg-secondary/40 animate-shimmer border border-border/40" />
          <div className="h-64 rounded-2xl bg-secondary/40 animate-shimmer border border-border/40" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in-up pb-12">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row items-center sm:items-center justify-between gap-4 rounded-2xl border border-border/60 bg-card/80 p-5 shadow-soft">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left min-w-0">
          <div className="h-16 w-16 rounded-2xl bg-gradient-warm shadow-glow flex items-center justify-center shrink-0">
            <span className="font-display text-xl font-medium text-white">
              {getInitials(name || "U")}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-widest text-accent font-medium mb-0.5 flex items-center justify-center sm:justify-start gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> Meu Perfil
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-normal text-foreground truncate">{name || "Usuário"}</h1>
            <p className="text-sm text-muted-foreground truncate">{email}</p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void logout()}
          className="shrink-0 border-border/70 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 font-medium gap-2 transition-all"
        >
          <LogOut className="h-4 w-4" />
          <span>Sair da conta</span>
        </Button>
      </div>

      {/* Grid 2x2 equilibrado */}
      <div className="grid md:grid-cols-2 gap-5 items-stretch">
        {/* Informações Pessoais */}
        <Card className="p-5 sm:p-6 border-border/60 shadow-soft flex flex-col">
          <h2 className="text-base font-display text-foreground flex items-center gap-2 mb-4">
            <User className="h-4 w-4 text-accent" /> Informações Pessoais
          </h2>

          <div className="space-y-3.5 flex-1">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name" className="text-xs text-muted-foreground flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" /> Nome completo
              </Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome"
                className="h-10 text-sm bg-secondary/10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email" className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" /> Endereço de e-mail
              </Label>
              <Input
                id="profile-email"
                value={email}
                disabled
                className="h-10 text-sm bg-muted/40 cursor-not-allowed opacity-80"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-nascimento" className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> Data de nascimento
              </Label>
              <div className="border border-border/60 rounded-md overflow-hidden bg-secondary/10 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent transition-all">
                <DateInput
                  id="profile-nascimento"
                  value={dataNascimento}
                  onChange={(v) => setDataNascimento(v)}
                />
              </div>
            </div>
          </div>

          <Button
            onClick={handleSave}
            disabled={saving || !name}
            className="w-full bg-gradient-warm text-accent-foreground mt-5 shadow-sm hover:opacity-95"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin-smooth mr-2" /> : <Save className="h-4 w-4 mr-2" />}
            {saving ? "Salvando..." : "Salvar Alterações"}
          </Button>
        </Card>

        {/* Segurança e Senha */}
        <Card className="p-5 sm:p-6 border-border/60 shadow-soft flex flex-col">
          <h2 className="text-base font-display text-foreground flex items-center gap-2 mb-4">
            <KeyRound className="h-4 w-4 text-accent" /> Segurança e Senha
          </h2>

          {resetEmailSent ? (
            <div className="flex-1 flex flex-col items-center justify-center space-y-3 text-center animate-fade-in py-2">
              <div className="h-12 w-12 rounded-full bg-accent/10 grid place-items-center">
                <MailCheck className="h-6 w-6 text-accent" />
              </div>
              <p className="text-sm font-medium">Verifique seu e-mail</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Enviamos um link de redefinição para <strong>{email}</strong>. Confira sua caixa
                de entrada (e a pasta de spam). O link é válido por <strong>30 minutos</strong>.
              </p>
              <button
                type="button"
                onClick={() => setResetEmailSent(false)}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4 mt-1"
              >
                Reenviar link
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="space-y-3.5 flex-1">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Enviaremos um link por e-mail para você criar ou redefinir sua senha com segurança.
                  Depois disso, poderá entrar tanto pelo Google quanto por e-mail e senha.
                </p>

                <div className="rounded-lg bg-accent/5 border border-accent/20 p-3 text-xs text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground text-xs">Como funciona:</p>
                  <ol className="list-decimal list-inside space-y-0.5 pl-1">
                    <li>Clique no botão abaixo</li>
                    <li>Acesse o link enviado para <span className="text-foreground font-medium inline-block max-w-full break-words">{email}</span></li>
                    <li>Escolha uma nova senha (mínimo 8 caracteres)</li>
                  </ol>
                </div>
              </div>

              <Button
                id="perfil-enviar-link-senha"
                className="w-full bg-gradient-warm text-accent-foreground mt-5 hover:opacity-95"
                onClick={handleSendResetLink}
                disabled={sendingResetEmail}
              >
                {sendingResetEmail ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin-smooth" />Enviando...</>
                ) : (
                  <><Mail className="h-4 w-4 mr-2" />Enviar link de redefinição<ArrowRight className="h-4 w-4 ml-2" /></>
                )}
              </Button>
            </div>
          )}
        </Card>

        {/* Exportar Planilhas e Dados */}
        <Card className="p-5 sm:p-6 border-border/60 shadow-soft flex flex-col">
          <div className="flex-1 space-y-2 mb-5">
            <h2 className="text-base font-display text-foreground flex items-center gap-2">
              <Download className="h-4 w-4 text-accent" /> Exportar Planilhas e Dados
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Baixe a planilha do plano ativo (Excel ou CSV) ou uma cópia em JSON com todos os dados da conta.
            </p>
            {nomePlanoAtivo && (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-accent/10 border border-accent/20 px-2.5 py-0.5 text-[11px] font-medium text-accent">
                Plano ativo: {nomePlanoAtivo}
              </p>
            )}
            {!hasSimulacaoParaExportar && !planLogic.isDraftLoading && !planLogic.calculating && (
              <p className="text-[11px] text-muted-foreground leading-snug pt-0.5">
                Calcule um plano na etapa de Planejamento ou Resultado para liberar a planilha.
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <ExportPlanDropdown
              objetivo={planLogic.objetivo}
              pessoas={planLogic.pessoas}
              backendData={planLogic.backendData}
              cenario={planLogic.cenario}
              aportesExtras={planLogic.aportesExtras}
              label="Baixar planilha (Excel / CSV)"
              size="default"
              align="left"
              className="w-full justify-center"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportarDados()}
              disabled={isExporting}
              className="w-full border-border/70 hover:bg-secondary/60 font-medium shadow-sm gap-2 transition-all"
            >
              <Download className={`h-4 w-4 ${isExporting ? "animate-pulse" : ""}`} />
              <span>{isExporting ? "Exportando..." : "Exportar backup (JSON)"}</span>
            </Button>
          </div>
        </Card>

        {/* Zona de Risco */}
        <Card className="p-5 sm:p-6 border-destructive/25 bg-destructive/5 shadow-soft flex flex-col">
          <div className="flex-1 space-y-2 mb-5">
            <h2 className="text-base font-display text-destructive flex items-center gap-2">
              <Trash2 className="h-4 w-4" /> Zona de Risco
            </h2>
            <p className="text-xs text-destructive/80 leading-relaxed">
              A exclusão da conta é permanente e apagará todos os seus planejamentos e históricos salvos no ImovPlan.
            </p>
          </div>

          <Button
            variant="destructive"
            className="w-full shadow-sm"
            onClick={() => setShowDeleteModal(true)}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Excluir Minha Conta
          </Button>
        </Card>
      </div>

      {/* Modal de exclusao */}
      {showDeleteModal && typeof document !== "undefined" && createPortal(
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          onMouseDown={(event) => event.target === event.currentTarget && !deleting && setShowDeleteModal(false)}
        >
          <Card className="relative w-full max-w-md p-6 space-y-4 shadow-2xl border-destructive/20 animate-in zoom-in-95 overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-destructive" />
            <button
              type="button"
              onClick={() => !deleting && setShowDeleteModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
              title="Fechar"
              disabled={deleting}
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="text-lg font-display text-destructive flex items-center gap-2 pr-6">
              <Trash2 className="h-5 w-5" />
              Excluir Conta
            </h3>
            <p className="text-sm text-muted-foreground">
              Tem certeza que deseja apagar sua conta? Esta ação não pode ser desfeita e todos os seus planos serão excluídos.
            </p>
            <div className="flex gap-3 justify-end pt-4">
              <Button
                variant="outline"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
              >
                Cancelar
              </Button>
              <Button
                variant="destructive"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await deleteAccount();
                  } finally {
                    setDeleting(false);
                    setShowDeleteModal(false);
                  }
                }}
              >
                {deleting && <Loader2 className="h-4 w-4 mr-2 animate-spin-smooth" />}
                Excluir Conta
              </Button>
            </div>
          </Card>
        </div>,
        document.body
      )}
    </div>
  );
}
