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

  it("only closes the top modal with Escape", () => {
    const closeBase = vi.fn();
    const closeTop = vi.fn();
    render(<><Modal open onClose={closeBase} title="Base"><button>Base</button></Modal><Modal open onClose={closeTop} title="Top"><button>Top</button></Modal></>);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(closeTop).toHaveBeenCalledOnce();
    expect(closeBase).not.toHaveBeenCalled();
  });

  it("closes on backdrop click but not on content click", () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="Title"><button>Content</button></Modal>);
    const dialog = screen.getByRole("dialog");
    const backdrop = dialog.parentElement!;
    fireEvent.mouseDown(dialog);
    fireEvent.mouseUp(dialog);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(backdrop);
    fireEvent.mouseUp(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps scrolling locked until the last modal closes", () => {
    const onClose = vi.fn();
    const { rerender } = render(<><Modal open onClose={onClose} title="Base"><button>Base</button></Modal><Modal open onClose={onClose} title="Top"><button>Top</button></Modal></>);
    expect(document.body.style.overflow).toBe("hidden");
    rerender(<Modal open onClose={onClose} title="Base"><button>Base</button></Modal>);
    expect(document.body.style.overflow).toBe("hidden");
    rerender(<Modal open={false} onClose={onClose} title="Base"><button>Base</button></Modal>);
    expect(document.body.style.overflow).toBe("");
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

  it("clears typed confirmation when reopened", async () => {
    const props = { onClose: vi.fn(), title: "Excluir", description: "AÃ§Ã£o irreversÃ­vel", confirmLabel: "Excluir", requireText: "EXCLUIR", onConfirm: vi.fn() };
    const { rerender } = render(<ConfirmDialog open {...props} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "EXCLUIR" } });
    expect(screen.getByRole("button", { name: "Excluir" })).toHaveProperty("disabled", false);
    rerender(<ConfirmDialog open={false} {...props} />);
    rerender(<ConfirmDialog open {...props} />);
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveProperty("value", ""));
    expect(screen.getByRole("button", { name: "Excluir" })).toHaveProperty("disabled", true);
  });
});
