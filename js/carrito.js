import { fmt, esc, getImageUrl } from './supabase.js'

/* ══════════════════════════════════════════════════════════
   CARRITO → PEDIDO POR WHATSAPP
   - Todo vive en el navegador (localStorage). No se guarda nada en Supabase
     y no hay pagos: el pedido se manda armado por WhatsApp y el precio final
     se confirma por ahí.
   - En localStorage solo se guardan { id: cantidad }. Los precios se toman
     SIEMPRE de los productos recién cargados, nunca de lo guardado.
══════════════════════════════════════════════════════════ */

const WHATSAPP_NUMERO = '5492914043014'
const STORAGE_KEY = 'vialactea_carrito_v1'
const CLIENTE_KEY = 'vialactea_cliente_v1'
const MAX_CANT = 999

let productosPorId = new Map()
let items = {} // { [id]: cantidad }

/* ── Storage ───────────────────────────────────────────── */
function leer(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch { return {} }
}
function escribir(key, valor) {
  try { localStorage.setItem(key, JSON.stringify(valor)) } catch { /* modo privado / sin espacio */ }
}

function normalizarCant(n) {
  const c = Math.floor(Number(n))
  if (!Number.isFinite(c) || c < 0) return 0
  return Math.min(c, MAX_CANT)
}

/* ── Precios ───────────────────────────────────────────── */
function tienePromo(p) {
  return !!(p.promo_cantidad && p.promo_precio)
}
function precioUnitario(p, cant) {
  return tienePromo(p) && cant >= p.promo_cantidad ? Number(p.promo_precio) : Number(p.precio)
}
function lineas() {
  return Object.entries(items)
    .map(([id, cant]) => {
      const p = productosPorId.get(id)
      if (!p) return null
      const unit = precioUnitario(p, cant)
      return { id, p, cant, unit, subtotal: unit * cant }
    })
    .filter(Boolean)
}

/* ── Control de la tarjeta (Agregar / − n +) ───────────── */
function controlInterno(id) {
  const c = items[id] || 0
  if (!c) {
    return `<button type="button" class="btn-agregar" data-cart-op="add">+ Agregar</button>`
  }
  return `<div class="qty">
      <button type="button" class="qty-btn" data-cart-op="dec" aria-label="Quitar uno">−</button>
      <input class="qty-input" type="number" inputmode="numeric" min="0" max="${MAX_CANT}" value="${c}" aria-label="Cantidad">
      <button type="button" class="qty-btn" data-cart-op="inc" aria-label="Sumar uno">+</button>
    </div>`
}

export function controlCarritoHTML(id) {
  return `<div class="cart-ctrl" data-cart-id="${esc(id)}">${controlInterno(String(id))}</div>`
}

function refrescarControles(id) {
  document.querySelectorAll(`#catalogo .cart-ctrl[data-cart-id="${CSS.escape(id)}"]`)
    .forEach(el => { el.innerHTML = controlInterno(id) })
}

/* ── Cambiar cantidades ────────────────────────────────── */
function setCantidad(id, cant) {
  if (!productosPorId.has(id)) return
  const c = normalizarCant(cant)
  if (c) items[id] = c
  else delete items[id]
  escribir(STORAGE_KEY, items)
  refrescarControles(id)
  renderCarrito()
}

function manejarOperacion(id, op) {
  const actual = items[id] || 0
  if (op === 'add' || op === 'inc') setCantidad(id, actual + 1)
  else if (op === 'dec') setCantidad(id, actual - 1)
  else if (op === 'remove') setCantidad(id, 0)
}

/* ── Panel lateral ─────────────────────────────────────── */
function renderCarrito() {
  const ls = lineas()
  const totalItems = ls.reduce((a, l) => a + l.cant, 0)
  const total = ls.reduce((a, l) => a + l.subtotal, 0)

  document.getElementById('cart-badge').textContent = totalItems
  document.getElementById('cart-fab').classList.toggle('hidden', totalItems === 0)
  document.getElementById('cart-total').textContent = `$${fmt(total)}`
  document.getElementById('cart-enviar').disabled = totalItems === 0
  document.getElementById('cart-vaciar').classList.toggle('hidden', totalItems === 0)

  const cont = document.getElementById('cart-items')
  if (!ls.length) {
    cont.innerHTML = `<div class="cart-empty">
        <div class="cart-empty-ico">🛒</div>
        <p>Todavía no agregaste productos.</p>
      </div>`
    return
  }

  cont.innerHTML = ls.map(({ id, p, cant, unit, subtotal }) => {
    const imgUrl = getImageUrl(p.imagen)
    const img = imgUrl
      ? `<img src="${esc(imgUrl)}" alt="" loading="lazy">`
      : `<span class="cart-item-ph">📦</span>`
    let promo = ''
    if (tienePromo(p)) {
      promo = cant >= p.promo_cantidad
        ? `<div class="cart-item-promo ok">✓ Promo x${esc(p.promo_cantidad)} aplicada</div>`
        : `<div class="cart-item-promo">Llevando ${esc(p.promo_cantidad)}: $${fmt(p.promo_precio)} c/u</div>`
    }
    return `<div class="cart-item">
        <div class="cart-item-img">${img}</div>
        <div class="cart-item-info">
          <div class="cart-item-nombre">${esc(p.nombre)}</div>
          <div class="cart-item-precio">$${fmt(unit)} <span>/ ${esc(p.unidad)}</span></div>
          ${promo}
          <div class="cart-item-row">
            <div class="cart-ctrl" data-cart-id="${esc(id)}">${controlInterno(id)}</div>
            <strong class="cart-item-sub">$${fmt(subtotal)}</strong>
          </div>
        </div>
        <button type="button" class="cart-item-del" data-cart-id="${esc(id)}" data-cart-op="remove" aria-label="Quitar ${esc(p.nombre)}">✕</button>
      </div>`
  }).join('')
}

function abrirCarrito() {
  const drawer = document.getElementById('cart-drawer')
  drawer.classList.add('open')
  drawer.removeAttribute('inert')
  drawer.setAttribute('aria-hidden', 'false')
  document.getElementById('cart-overlay').classList.remove('hidden')
  document.body.classList.add('cart-abierto')
  document.getElementById('cart-close').focus()
}

function cerrarCarrito() {
  const drawer = document.getElementById('cart-drawer')
  drawer.classList.remove('open')
  drawer.setAttribute('inert', '')
  drawer.setAttribute('aria-hidden', 'true')
  document.getElementById('cart-overlay').classList.add('hidden')
  document.body.classList.remove('cart-abierto')
}

/* ── Mensaje de WhatsApp ───────────────────────────────── */
function limpiarTexto(s, max) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function armarMensaje() {
  const ls = lineas()
  const total = ls.reduce((a, l) => a + l.subtotal, 0)
  const nombre = limpiarTexto(document.getElementById('cart-nombre').value, 80)
  const negocio = limpiarTexto(document.getElementById('cart-negocio').value, 120)
  const notas = limpiarTexto(document.getElementById('cart-notas').value, 300)

  const renglones = ls.map(({ p, cant, unit, subtotal }) => {
    const marca = p.marca ? ` (${p.marca})` : ''
    return `• ${cant} x ${p.nombre}${marca} — $${fmt(unit)} / ${p.unidad} = $${fmt(subtotal)}`
  })

  return [
    '¡Hola! Quiero hacer este pedido:',
    '',
    ...renglones,
    '',
    `*Total aproximado: $${fmt(total)}*`,
    nombre ? `Nombre: ${nombre}` : null,
    negocio ? `Negocio / dirección: ${negocio}` : null,
    notas ? `Notas: ${notas}` : null,
    '',
    '(Pedido armado desde el catálogo web. Espero confirmación de precios y disponibilidad.)',
  ].filter(l => l !== null).join('\n')
}

function enviarPedido() {
  if (!lineas().length) return
  escribir(CLIENTE_KEY, {
    nombre: limpiarTexto(document.getElementById('cart-nombre').value, 80),
    negocio: limpiarTexto(document.getElementById('cart-negocio').value, 120),
  })
  const url = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(armarMensaje())}`
  window.open(url, '_blank', 'noopener')
}

function vaciarCarrito() {
  if (!confirm('¿Vaciar el pedido?')) return
  const ids = Object.keys(items)
  items = {}
  escribir(STORAGE_KEY, items)
  ids.forEach(refrescarControles)
  renderCarrito()
}

/* ── Eventos ───────────────────────────────────────────── */
function bindEventos() {
  // Botones + / − / Agregar / Quitar, tanto en tarjetas como en el panel
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-cart-op]')
    if (!btn) return
    const id = btn.dataset.cartId || btn.closest('.cart-ctrl')?.dataset.cartId
    if (id) manejarOperacion(id, btn.dataset.cartOp)
  })

  // Cantidad escrita a mano (se aplica al salir del campo o con Enter)
  document.addEventListener('change', e => {
    if (!e.target.classList.contains('qty-input')) return
    const id = e.target.closest('.cart-ctrl')?.dataset.cartId
    if (id) setCantidad(id, e.target.value)
  })
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.classList.contains('qty-input')) e.target.blur()
    if (e.key === 'Escape' && document.getElementById('cart-drawer').classList.contains('open')) cerrarCarrito()
  })

  document.getElementById('cart-fab').addEventListener('click', abrirCarrito)
  document.getElementById('cart-close').addEventListener('click', cerrarCarrito)
  document.getElementById('cart-overlay').addEventListener('click', cerrarCarrito)
  document.getElementById('cart-enviar').addEventListener('click', enviarPedido)
  document.getElementById('cart-vaciar').addEventListener('click', vaciarCarrito)
}

/* ── Arranque (se llama con los productos ya cargados) ─── */
export function initCarrito(productos) {
  productosPorId = new Map(productos.map(p => [String(p.id), p]))

  // Restaurar carrito descartando productos que ya no existen o cantidades inválidas
  const guardado = leer(STORAGE_KEY)
  items = {}
  Object.entries(guardado).forEach(([id, cant]) => {
    const c = normalizarCant(cant)
    if (c && productosPorId.has(id)) items[id] = c
  })
  escribir(STORAGE_KEY, items)

  const cliente = leer(CLIENTE_KEY)
  document.getElementById('cart-nombre').value = limpiarTexto(cliente.nombre, 80)
  document.getElementById('cart-negocio').value = limpiarTexto(cliente.negocio, 120)

  bindEventos()
  Object.keys(items).forEach(refrescarControles)
  renderCarrito()
}
