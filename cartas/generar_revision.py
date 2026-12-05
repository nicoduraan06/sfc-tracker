"""Genera cartas/revision.html a partir de retratos.json y creditos.json.

Uso: python cartas/generar_revision.py
La página se abre directamente en el navegador (sin servidor) y guarda las
notas de la revisión en el propio navegador.
"""
import json
from pathlib import Path

aqui = Path(__file__).parent
datos = json.loads((aqui / "retratos.json").read_text(encoding="utf-8"))
creditos = json.loads((aqui / "creditos.json").read_text(encoding="utf-8"))
for c in datos["cartas"]:
    c["credito"] = creditos.get(c["clave"])

plantilla = r"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Revisión de cartas · PÍSALO</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b0b0d;color:#eee;font-family:system-ui,-apple-system,Segoe UI,sans-serif}
header{position:sticky;top:0;z-index:5;background:rgba(11,11,13,.92);backdrop-filter:blur(8px);padding:14px 20px;border-bottom:1px solid #222;display:flex;gap:14px;align-items:center;flex-wrap:wrap}
h1{font-size:18px;margin:0;font-weight:800}.cont{font-size:13px;color:#aaa}
button{font:inherit;cursor:pointer;border-radius:10px;border:1px solid #333;background:#18181b;color:#eee;padding:7px 12px}
button.on-bien{background:#14532d;border-color:#22c55e}button.on-cambiar{background:#713f12;border-color:#f59e0b}button.on-quitar{background:#7f1d1d;border-color:#ef4444}
main{max-width:1100px;margin:0 auto;padding:20px}
.item{display:grid;grid-template-columns:260px 1fr;gap:24px;padding:22px 0;border-bottom:1px solid #1f1f22}
@media(max-width:700px){.item{grid-template-columns:1fr}.mar{max-width:260px;margin:0 auto}}
.mar{width:100%;max-width:260px;perspective:900px;cursor:pointer;user-select:none;touch-action:pan-y}
.car{position:relative;aspect-ratio:5/7;transform-style:preserve-3d;transition:transform .5s cubic-bezier(.2,.8,.2,1)}
.cara{position:absolute;inset:0;border-radius:16px;backface-visibility:hidden;overflow:hidden;box-shadow:0 18px 40px rgba(0,0,0,.5)}
.det{transform:rotateY(180deg);padding:18px;display:flex;flex-direction:column;justify-content:center;gap:10px;font-size:13px;line-height:1.5}
.común{background:linear-gradient(160deg,#f5f5f3,#cfcfca);color:#222;border:3px solid #bdbdb6}
.rara{background:radial-gradient(circle at 50% 30%,#3b82f6,#1e3a8a 70%);color:#fff;border:3px solid #93c5fd}
.foto{position:absolute;left:0;right:0;top:34px;bottom:30%;display:flex;align-items:flex-end;justify-content:center}
.foto img{max-width:92%;max-height:100%;filter:drop-shadow(0 8px 10px rgba(0,0,0,.35))}
.chip{position:absolute;top:10px;left:50%;transform:translateX(-50%);font-size:10px;font-weight:800;letter-spacing:.12em;padding:3px 10px;border-radius:99px}
.común .chip{background:#d4d4cf;color:#444}.rara .chip{background:#1e3a8a;color:#bfdbfe;border:1px solid #93c5fd}
.pie{position:absolute;left:0;right:0;bottom:0;height:30%;padding:10px 12px;text-align:center;display:flex;flex-direction:column;justify-content:center}
.común .pie{background:linear-gradient(transparent,rgba(255,255,255,.85) 25%)}.rara .pie{background:linear-gradient(transparent,rgba(15,23,70,.9) 25%)}
.tit{font-size:19px;font-weight:900;line-height:1.05;margin:0}.nom{font-size:12px;margin:4px 0 0;opacity:.8}.eta{font-size:11px;margin:2px 0 0;opacity:.65}
.escudo{position:absolute;top:8px;right:10px;font-size:11px;font-weight:900;color:#c8102e}
.brillo{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at var(--x,50%) var(--y,30%),rgba(255,255,255,.4),transparent 45%);mix-blend-mode:overlay}
.rara .holo{position:absolute;inset:0;pointer-events:none;mix-blend-mode:color-dodge;opacity:.35;background:linear-gradient(115deg,transparent 30%,rgba(191,219,254,.9) calc(var(--x,50%) - 5%),transparent calc(var(--x,50%) + 15%))}
.info h2{margin:0 0 4px;font-size:20px}.meta{color:#aaa;font-size:13px;margin:0 0 12px}
.lbl{font-size:11px;letter-spacing:.08em;color:#888;text-transform:uppercase;margin:12px 0 4px}
.txt{margin:0;font-size:14px;line-height:1.55}.cred{font-size:12px;color:#888}.cred a{color:#93c5fd}
.aviso{display:inline-block;background:#713f12;color:#fde68a;font-size:12px;padding:3px 8px;border-radius:8px;margin-bottom:8px}
.acc{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}textarea{width:100%;margin-top:8px;min-height:54px;background:#121214;color:#eee;border:1px solid #2a2a2e;border-radius:10px;padding:8px;font:inherit;font-size:13px}
.sin{color:#aaa;font-size:14px;line-height:1.7}
#copiado{color:#22c55e;font-size:13px}
</style></head><body>
<header><h1>Revisión de cartas de retrato</h1><span class="cont" id="cont"></span>
<button id="copiar">Copiar mis notas</button><span id="copiado"></span></header>
<main>
<p class="cont">Toca cada carta para darle la vuelta. Marca cada una como <b>Bien</b>, <b>Cambiar</b> (escribe qué) o <b>Quitar</b>. Las notas se guardan en este navegador; al acabar pulsa "Copiar mis notas" y pégamelas en el chat.</p>
<div id="lista"></div>
<h2 style="margin-top:36px">Sin foto libre con la camiseta del Sevilla</h2>
<p class="sin" id="sin"></p>
</main>
<script>
const D = __DATOS__;
const notas = JSON.parse(localStorage.getItem("revision-cartas") || "{}");
const guardar = () => { localStorage.setItem("revision-cartas", JSON.stringify(notas)); contar(); };
const contar = () => {
  const v = Object.values(notas);
  document.getElementById("cont").textContent = `${D.cartas.length} cartas · ${v.filter(n=>n.estado==="bien").length} bien · ${v.filter(n=>n.estado==="cambiar").length} cambiar · ${v.filter(n=>n.estado==="quitar").length} quitar`;
};
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const lista = document.getElementById("lista");
D.cartas.forEach(c => {
  const n = notas[c.clave] ||= {estado: "", nota: ""};
  const cr = c.credito || {};
  const el = document.createElement("section");
  el.className = "item";
  el.innerHTML = `
  <div class="mar"><div class="car">
    <div class="cara ${c.rareza}">
      <span class="chip">${c.rareza.toUpperCase()}</span><span class="escudo">SFC</span>
      <div class="foto"><img src="img/${c.clave}.png" alt="${esc(c.jugador)}"></div>
      <div class="pie"><p class="tit">${esc(c.titulo)}</p><p class="nom">${esc(c.jugador)}</p><p class="eta">${esc(c.posicion)} · ${esc(c.etapa)}</p></div>
      <div class="holo"></div><div class="brillo"></div>
    </div>
    <div class="cara det ${c.rareza}">
      <strong style="font-size:15px">${esc(c.titulo)}</strong>
      <span>${esc(c.historia)}</span>
      <span style="font-size:10px;opacity:.6">Foto: ${esc(cr.autor)} · ${esc(cr.licencia)} · Wikimedia Commons</span>
      <div class="brillo"></div>
    </div>
  </div></div>
  <div class="info">
    ${c.foto_mejorable ? '<span class="aviso">Foto mejorable: se cuela otro jugador</span>' : ""}
    <h2>${esc(c.titulo)}</h2>
    <p class="meta">${esc(c.jugador)} · ${esc(c.posicion)} · ${esc(c.etapa)} · <b>${c.rareza}</b></p>
    <p class="lbl">Frase de delante</p><p class="txt">${esc(c.frente)}</p>
    <p class="lbl">Historia (detrás)</p><p class="txt">${esc(c.historia)}</p>
    <p class="lbl">Foto</p><p class="cred">${esc(cr.autor)} · ${esc(cr.licencia)} · <a href="${esc(cr.url)}" target="_blank" rel="noopener">ver en Wikimedia</a></p>
    <div class="acc">
      <button data-e="bien">✓ Bien</button><button data-e="cambiar">✎ Cambiar</button><button data-e="quitar">✗ Quitar</button>
    </div>
    <textarea placeholder="Qué cambiarías (título, rareza, texto, foto…)">${esc(n.nota)}</textarea>
  </div>`;
  lista.appendChild(el);
  const botones = el.querySelectorAll("[data-e]");
  const pintar = () => botones.forEach(b => b.className = b.dataset.e === n.estado ? "on-" + b.dataset.e : "");
  botones.forEach(b => b.onclick = () => { n.estado = n.estado === b.dataset.e ? "" : b.dataset.e; pintar(); guardar(); });
  el.querySelector("textarea").oninput = e => { n.nota = e.target.value; guardar(); };
  pintar();
  // carta 3D
  const mar = el.querySelector(".mar"), car = el.querySelector(".car");
  let vuelta = false, rx = 0, ry = 0;
  const giro = () => car.style.transform = `rotateY(${(vuelta ? 180 : 0) + ry}deg) rotateX(${rx}deg)`;
  mar.onpointermove = e => {
    const r = mar.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    ry = (px - .5) * 28; rx = (.5 - py) * 22; car.style.transition = "transform .08s";
    el.querySelectorAll(".cara").forEach(f => { f.style.setProperty("--x", px * 100 + "%"); f.style.setProperty("--y", py * 100 + "%"); });
    giro();
  };
  mar.onpointerleave = () => { rx = ry = 0; car.style.transition = "transform .5s cubic-bezier(.2,.8,.2,1)"; giro(); };
  mar.onclick = () => { vuelta = !vuelta; car.style.transition = "transform .6s cubic-bezier(.2,.8,.2,1)"; giro(); };
});
document.getElementById("sin").textContent = D.sin_foto_con_el_sevilla.join(" · ");
document.getElementById("copiar").onclick = async () => {
  const lineas = D.cartas.map(c => {
    const n = notas[c.clave] || {};
    return `${c.jugador} (${c.titulo}): ${n.estado || "sin revisar"}${n.nota ? " — " + n.nota : ""}`;
  });
  await navigator.clipboard.writeText(lineas.join("\n"));
  document.getElementById("copiado").textContent = "Copiado";
  setTimeout(() => document.getElementById("copiado").textContent = "", 2000);
};
contar();
</script></body></html>"""

html = plantilla.replace("__DATOS__", json.dumps(datos, ensure_ascii=False))
(aqui / "revision.html").write_text(html, encoding="utf-8")
print("revision.html con", len(datos["cartas"]), "cartas")
