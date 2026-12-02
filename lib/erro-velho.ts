/** Erro típico de quem estava com a página aberta enquanto o site foi atualizado: recarregar resolve. */
export function ehErroDeVersaoAntiga(error: unknown): boolean {
  const e = error as { name?: string; message?: string } | null;
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Failed to find Server Action|Server Action .* not found/i.test(`${e?.name ?? ""} ${e?.message ?? ""}`);
}

/** Recarrega a página uma única vez por aba (evita ficar recarregando sem parar). Devolve true se recarregou. */
export function recarregarUmaVez(): boolean {
  try {
    if (sessionStorage.getItem("dm_recarregou")) return false;
    sessionStorage.setItem("dm_recarregou", "1");
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
