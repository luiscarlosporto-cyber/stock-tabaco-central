/* Contar · códigos que não estão na lista (20/12/2026, dono: «funcionária ao ler código... se não existe... obriga a descrever artigo
   e foto»).
   - Funcionário: ao ler um código desconhecido abre «Artigo que não está na lista»: nome e fotografia da etiqueta obrigatórios, maço ou
     volume. Grava em msb_stock_codigos_novos (msb_stock_codigo_novo) e conta. O mesmo código volta a contar sem perguntar.
   - Na lista da contagem aparece «🆕 nome · por confirmar» em vez de «Código desconhecido».
   - Administrador: recebe aviso; aqui vê os códigos por confirmar com a fotografia e associa a um artigo (product_barcodes) ou ignora
     (msb_stock_codigo_decidir). O administrador, ao ler, continua com a associação direta de sempre.
   Usa as variáveis do index.html (sb, company, currentRole, products, esc, flash, toast, renderCount, cntAdd, volSz). */
"use strict";
const CN = {lista: {}, est: null, urls: {}};

function cnLigado() { return !!(typeof sb !== "undefined" && sb && typeof cloudOn === "function" && cloudOn()); }
window.cnConhecido = function (code) { return !!CN.lista[String(code).trim()]; };
window.cnNome = function (code) { const r = CN.lista[String(code).trim()]; return r ? "🆕 " + r.descricao + " · por confirmar (não segue no envio)" : currentRole !== "admin" && cnLigado() ? "Código desconhecido · toque para registar" : null; };
window.cnPrecisa = function (code) { return cnLigado() && currentRole !== "admin" && !CN.lista[String(code).trim()]; };

window.cnCarregar = async function () {
  if (!cnLigado()) return;
  const est = company;
  try {
    const {data, error} = await sb.from("msb_stock_codigos_novos").select("id,codigo,descricao,unidade,foto,criado_em,criado_por").eq("estacao", est).eq("estado", "por_confirmar").order("criado_em");
    if (error || est !== company) return;
    CN.lista = {}; (data || []).forEach(function (r) { CN.lista[r.codigo] = r; }); CN.est = est;
    if (typeof renderCount === "function") renderCount();
    cnAdmin();
  } catch (e) { /* sem rede: fica como estava */ }
};

/* reduz a fotografia (1280 px, JPEG) antes de subir */
function cnReduzir(f) {
  return new Promise(function (ok, ko) {
    const img = new Image(), u = URL.createObjectURL(f);
    img.onload = function () {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(function (b) { b ? ok(b) : ko(new Error("Não foi possível ler a fotografia.")); }, "image/jpeg", 0.82);
    };
    img.onerror = function () { URL.revokeObjectURL(u); ko(new Error("Não foi possível ler a fotografia.")); };
    img.src = u;
  });
}

window.cnAbrir = function (code, semContar) {
  code = String(code).trim();
  let ov = document.getElementById("cnModal"); if (ov) ov.remove();
  ov = document.createElement("div"); ov.id = "cnModal";
  ov.style.cssText = "position:fixed;inset:0;z-index:20;background:rgba(10,20,40,.55);display:flex;align-items:center;justify-content:center;padding:16px";
  ov.innerHTML = "<div class='card' style='width:100%;max-width:420px;margin:0;display:grid;gap:12px;max-height:92vh;overflow:auto'>" +
    "<h2 style='margin:0'>Artigo que não está na lista</h2>" +
    "<p class='notice' style='margin:0'>O código <b>" + esc(code) + "</b> não é de nenhum artigo. Para o contar, escreva o nome e tire uma fotografia da etiqueta. Se foi uma leitura mal feita, carregue em «Foi leitura errada».</p>" +
    "<label style='display:grid;gap:6px;font-weight:600'>Nome do artigo<input id='cnDesc' maxlength='120' placeholder='Ex.: Marlboro Crafted 22, volume' style='min-height:48px;font-size:16px'></label>" +
    "<div style='display:grid;gap:6px'><b>É um maço ou um volume?</b><div style='display:flex;gap:8px'>" +
    "<label class='btn alt' style='flex:1;justify-content:center'><input type='radio' name='cnUn' value='maco'> Maço / unidade</label>" +
    "<label class='btn alt' style='flex:1;justify-content:center'><input type='radio' name='cnUn' value='volume' checked> Volume</label></div></div>" +
    "<div style='display:grid;gap:6px'><b>Fotografia da etiqueta</b><label class='btn alt' style='justify-content:center;min-height:48px'>📷 Tirar fotografia<input id='cnFoto' type='file' accept='image/*' capture='environment' hidden></label>" +
    "<img id='cnPrev' alt='' style='display:none;max-width:100%;max-height:220px;border-radius:10px;object-fit:contain'></div>" +
    "<p id='cnMsg' class='notice' role='alert' style='margin:0;color:#B42318'></p>" +
    "<div class='actions' style='display:flex;gap:8px'><button class='btn alt' id='cnNao' type='button'>Foi leitura errada</button><button class='btn acc' id='cnSim' type='button' disabled>Gravar e contar</button></div></div>";
  document.body.appendChild(ov);
  let foto = null;
  const desc = ov.querySelector("#cnDesc"), sim = ov.querySelector("#cnSim"), msg = ov.querySelector("#cnMsg");
  const pronto = function () { sim.disabled = !(desc.value.trim().length >= 3 && foto); };
  desc.oninput = pronto;
  ov.querySelector("#cnFoto").onchange = function () {
    const f = this.files && this.files[0]; if (!f) return;
    foto = f; const pv = ov.querySelector("#cnPrev"); pv.src = URL.createObjectURL(f); pv.style.display = "block"; pronto();
  };
  ov.querySelector("#cnNao").onclick = function () { ov.remove(); flash(false, "Leitura não contada"); };
  sim.onclick = async function () {
    if (sim.disabled) return;
    sim.disabled = true; sim.textContent = "A gravar…"; msg.textContent = "";
    try {
      const est = company, b = await cnReduzir(foto), caminho = est + "/" + code.replace(/[^\w-]/g, "") + "-" + Date.now() + ".jpg";
      const up = await sb.storage.from("msb-stock-fotos").upload(caminho, b, {contentType: "image/jpeg"});
      if (up.error) throw up.error;
      const un = (ov.querySelector("input[name=cnUn]:checked") || {}).value || "volume";
      const {data, error} = await sb.rpc("msb_stock_codigo_novo", {p_estacao: est, p_codigo: code, p_descricao: desc.value.trim(), p_unidade: un, p_foto: caminho});
      if (error) throw error;
      CN.lista[code] = data; ov.remove();
      if (semContar) { if (typeof renderCount === "function") renderCount(); } else cntAdd(code);   // agora é conhecido: conta como uma leitura normal
      flash(true, "Registado e contado: " + data.descricao);
    } catch (e) { msg.textContent = "✖ " + (e.message || e); sim.textContent = "Gravar e contar"; pronto(); }
  };
  setTimeout(function () { desc.focus(); }, 50);
};

/* administrador: códigos por confirmar, com a fotografia */
async function cnFotoUrl(caminho) {
  if (CN.urls[caminho]) return CN.urls[caminho];
  const r = await sb.storage.from("msb-stock-fotos").createSignedUrl(caminho, 3600);
  return (CN.urls[caminho] = r.data ? r.data.signedUrl : "");
}
async function cnAdmin() {
  if (currentRole !== "admin") return;
  const ref = document.getElementById("cntServ"); if (!ref) return;
  let box = document.getElementById("cnLista");
  if (!box) { box = document.createElement("div"); box.id = "cnLista"; ref.parentNode.insertBefore(box, ref.nextSibling); }
  const L = Object.values(CN.lista);
  if (!L.length) { box.innerHTML = ""; return; }
  const lista = products.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "pt"); });
  box.innerHTML = "<div class='card' style='border:2px solid #E8590C;display:grid;gap:12px'><h3 style='margin:0'>🆕 Códigos novos por confirmar (" + L.length + ")</h3>" +
    L.map(function (r) {
      return "<div style='display:grid;gap:8px;border-top:1px solid #e3e8ef;padding-top:10px' data-cn='" + r.id + "'>" +
        "<div style='display:flex;gap:10px;align-items:flex-start'><img data-cnf='" + esc(r.foto) + "' alt='Etiqueta' style='width:88px;height:88px;object-fit:cover;border-radius:8px;background:#eef2f7'>" +
        "<div><b>" + esc(r.descricao) + "</b><div class='meta'>Código " + esc(r.codigo) + " · " + (r.unidade === "volume" ? "volume" : "maço") + " · " + new Date(r.criado_em).toLocaleString("pt-PT", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}) + "</div></div></div>" +
        "<select data-cns style='min-height:44px'><option value=''>— a que artigo pertence? —</option>" + lista.map(function (p) { return "<option value='" + esc(p.id) + "'>" + esc(p.name) + " (" + esc(p.category || "") + ")</option>"; }).join("") + "</select>" +
        "<div style='display:flex;gap:8px;flex-wrap:wrap'><button class='btn acc' data-cna='volume' type='button'>É o volume</button><button class='btn alt' data-cna='maco' type='button'>É 1 maço/unidade</button><button class='btn alt' data-cna='ignorar' type='button'>Ignorar (leitura errada)</button></div></div>";
    }).join("") + "</div>";
  box.querySelectorAll("img[data-cnf]").forEach(async function (im) {
    const u = await cnFotoUrl(im.dataset.cnf); if (u) { im.src = u; im.style.cursor = "zoom-in"; im.onclick = function () { window.open(u, "_blank"); }; }
  });
  box.querySelectorAll("[data-cna]").forEach(function (b) {
    b.onclick = async function () {
      const row = b.closest("[data-cn]"), id = +row.dataset.cn, ac = b.dataset.cna, sel = row.querySelector("[data-cns]").value;
      const p = products.find(function (x) { return x.id === sel; });
      if (ac !== "ignorar" && !p) return toast("Escolha primeiro o artigo.");
      b.disabled = true;
      const qty = ac === "volume" ? volSz(p) : 1;
      const {error} = await sb.rpc("msb_stock_codigo_decidir", {p_id: id, p_acao: ac === "ignorar" ? "ignorar" : "associar", p_product: p ? p.id : null, p_qty: ac === "ignorar" ? null : qty});
      if (error) { b.disabled = false; return toast("Erro: " + error.message); }
      flash(true, ac === "ignorar" ? "Código ignorado" : "Associado a " + p.name);
      setTimeout(function () { location.reload(); }, 700);   // recarrega artigos e códigos
    };
  });
}

/* Nunca enviar artigos desconhecidos (dono, 20/12/2026: «sempre que fazem esse stock tem de ficar garantido que não são enviados artigos
   desconhecidos»): com um «Código desconhecido» na lista, «Validar e enviar» fica bloqueado (tirar com − ou registar com nome e
   fotografia); os registados («por confirmar») não seguem na contagem enviada nem na proposta de encomenda: ficam para o administrador. */
(function () {
  if (typeof cntGroups !== "function" || typeof cntCSV !== "function") return;
  const grupos = cntGroups, csv = cntCSV, info = typeof sendInfoTxt === "function" ? sendInfoTxt : null;
  let filtrar = false;
  const semProduto = function () { return grupos().unk; };
  window.cntGroups = function () { const r = grupos(); if (filtrar) r.unk = []; return r; };
  window.cntCSV = function () {
    const u = semProduto();
    if (u.some(function (x) { return !cnConhecido(x.code); })) return null;
    filtrar = true; try { return csv(); } finally { filtrar = false; }
  };
  if (info) window.sendInfoTxt = function () {
    const u = semProduto(), desc = u.filter(function (x) { return !cnConhecido(x.code); }), pend = u.length - desc.length;
    if (desc.length) return "⛔ Há " + desc.length + " código(s) desconhecido(s). Não se pode enviar: tire-os com − ou toque neles para registar (nome e fotografia).";
    return info() + (pend ? " " + pend + " artigo(s) por confirmar ficam de fora: o administrador decide." : "");
  };
  // tocar num «Código desconhecido» abre o registo (sem contar outra vez)
  document.addEventListener("click", function (e) {
    const nm = e.target.closest && e.target.closest(".cntRow .pname.warn"); if (!nm || currentRole === "admin" || !cnLigado()) return;
    const b = nm.closest(".cntRow").querySelector("[data-c]"), code = b && b.dataset.c;
    if (code && !findCode(code) && !cnConhecido(code)) cnAbrir(code, true);
  });
})();
