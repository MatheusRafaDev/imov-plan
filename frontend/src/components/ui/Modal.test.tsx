import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";

describe("Modal", () => {
  it("fecha com ESC quando dispensável", () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="Título"><button>Primeiro</button></Modal>);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("não fecha com ESC quando não é dispensável", () => {
    const onClose = vi.fn();
    render(<Modal open dismissible={false} onClose={onClose} title="Título"><button>Primeiro</button></Modal>);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("devolve o foco ao gatilho ao fechar", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<><button>Gatilho</button><Modal open={false} onClose={onClose} title="Título"><button>Primeiro</button></Modal></>);
    const trigger = screen.getByRole("button", { name: "Gatilho" });
    trigger.focus();
    rerender(<><button>Gatilho</button><Modal open onClose={onClose} title="Título"><button>Primeiro</button></Modal></>);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Primeiro" })));
    rerender(<><button>Gatilho</button><Modal open={false} onClose={onClose} title="Título"><button>Primeiro</button></Modal></>);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Gatilho" })));
  });

  it("mantém o Tab dentro do modal", async () => {
    render(<Modal open onClose={vi.fn()} title="Título"><button>Primeiro</button><button>Último</button></Modal>);
    const first = screen.getByRole("button", { name: "Primeiro" });
    const last = screen.getByRole("button", { name: "Último" });
    const close = screen.getByRole("button", { name: "Fechar" });
    await waitFor(() => expect(document.activeElement).toBe(first));
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    close.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});

describe("ConfirmDialog", () => {
  it("só habilita a confirmação ao digitar o texto exato", () => {
    render(<ConfirmDialog open onClose={vi.fn()} title="Excluir" description="Ação irreversível" confirmLabel="Excluir" requireText="EXCLUIR" onConfirm={vi.fn()} />);
    const confirm = screen.getByRole("button", { name: "Excluir" });
    expect(confirm).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "excluir" } });
    expect(confirm).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "EXCLUIR" } });
    expect(confirm).toHaveProperty("disabled", false);
  });
});
