"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { caminhoSeguro, registrarAcesso } from "@/lib/acesso";
import { buscarUsuario } from "@/lib/perfil";
import { assinar, COOKIE_NOME, COOKIE_OK, OPCOES_COOKIE, OPCOES_COOKIE_NOME } from "@/lib/sessao";

export type Estado = { erro?: string; email?: string; detalhe?: string };

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Entra só com o e-mail: se estiver na lista de mentorados ativos, o servidor cria
 * a sessão na hora. Nenhum e-mail é enviado.
 */
export async function entrar(_antes: Estado, form: FormData): Promise<Estado> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const destino = caminhoSeguro(form.get("next"));
  if (!EMAIL_OK.test(email)) return { email, erro: "Digite um e-mail válido." };

  const admin = supabaseAdmin();

  // 1) Está na lista e ativo?
  let ativo: boolean | null = null;
  let nome: string | null = null;
  try {
    const { data, error } = await admin.from("mentorados").select("ativo, nome").eq("email", email).maybeSingle();
    if (error) throw error;
    ativo = data ? data.ativo : null;
    nome = data ? data.nome : null;
  } catch {
    return { email, erro: "Não foi possível verificar o acesso agora. Tente de novo em instantes." };
  }
  // Quem é admin sempre pode entrar: se ainda não está na lista (ou está inativo), já fica como mentorado ativo.
  if (ativo === null || ativo === false) {
    try {
      const { data: adm } = await admin.from("admins").select("email").eq("email", email).maybeSingle();
      if (adm) {
        const { error } = await admin.from("mentorados").upsert({ email, ativo: true, observacao: "Admin" }, { onConflict: "email" });
        if (!error) ativo = true;
      }
    } catch {
      // segue com a regra normal
    }
  }
  if (ativo === null) {
    return { email, erro: "Não encontramos esse e-mail entre os mentorados. Use o e-mail que você usou na compra." };
  }
  if (!ativo) {
    return { email, erro: "O seu acesso está inativo. Fale com a equipe no grupo da mentoria." };
  }

  // 2) Cria a sessão sem enviar e-mail (gera o token no servidor e já usa).
  const falha = (etapa: string, e: unknown): Estado => {
    const x = e as { message?: string; status?: number; code?: string } | null;
    const detalhe = etapa + ": " + (x?.message ?? "erro desconhecido") + (x?.status ? " (HTTP " + x.status + ")" : "") + (x?.code ? " [" + x.code + "]" : "");
    console.error("[login]", detalhe);
    return { email, erro: "Não foi possível entrar agora. Tente de novo em instantes.", detalhe };
  };

  let etapa = "generateLink";
  try {
    let { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !data?.properties?.hashed_token) {
      // primeira vez desta pessoa: cria o usuário e tenta de novo
      etapa = "createUser";
      const criado = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (criado.error && !/already|registered|exists/i.test(criado.error.message)) return falha(etapa, criado.error);
      etapa = "generateLink (2)";
      ({ data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email }));
    }
    const token = data?.properties?.hashed_token;
    if (error || !token) return falha(etapa, error ?? new Error("sem token"));

    etapa = "verifyOtp";
    const supabase = await createClient();
    // O tipo precisa ser o mesmo que o Supabase usou ao gerar o token (na 1ª vez
    // da pessoa costuma ser "signup", depois "magiclink").
    const tipo = (data?.properties?.verification_type ?? "magiclink") as EmailOtpType;
    const { error: erroSessao } = await supabase.auth.verifyOtp({ token_hash: token, type: tipo });
    if (erroSessao) return falha(etapa, erroSessao);
  } catch (e) {
    return falha(etapa, e);
  }

  await admin.from("mentorados").update({ ultimo_acesso: new Date().toISOString() }).eq("email", email);
  await registrarAcesso(email, "login");

  // Já deixa o acesso conferido: as próximas páginas não precisam consultar o Supabase.
  const jar = await cookies();
  jar.set(COOKIE_OK, await assinar({ email, nome, usuario: await buscarUsuario(email) }), OPCOES_COOKIE);
  if (nome) jar.set(COOKIE_NOME, nome, OPCOES_COOKIE_NOME);

  redirect(destino);
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const jar = await cookies();
  jar.delete(COOKIE_OK);
  jar.delete(COOKIE_NOME);
  redirect("/");
}
