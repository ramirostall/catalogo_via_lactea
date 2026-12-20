import { db, CATEGORIAS, cargarCategorias, fmt, getImageUrl, esc } from './supabase.js'
import { initCarrito, controlCarritoHTML } from './carrito.js'

let todos = []

/* ── Icono placeholder ─────────────────────────────────── */
const iconoCat = categoria => CATEGORIAS[categoria]?.icono || '📦'

/* ── Fallback de imagen rota (llamado desde onerror) ───── */
window.imgFallback = img => {
  const ph = document.createElement('div')
  ph.className = 'ph'
  ph.textContent = iconoCat(img.dataset.categoria)
  img.replaceWith(ph)
}

/* ── Construir tarjeta ─────────────────────────────────── */
function buildCard(p) {
  const tags = p.tags ? p.tags.split(',').map(t => t.trim()).filter(Boolean) : []
  const tagsHTML = [
    `<span class="tag tag-marca">${esc(p.marca)}</span>`,
    ...tags.map(t => `<span class="tag tag-sintacc">${esc(t)}</span>`)
  ].join('')

  const imgUrl = getImageUrl(p.imagen)
  const imgHTML = imgUrl
    ? `<img src="${esc(imgUrl)}" alt="${esc(p.nombre)}" loading="lazy" data-categoria="${esc(p.categoria)}" onerror="imgFallback(this)">`
    : `<div class="ph">${esc(iconoCat(p.categoria))}</div>`

  const promoHTML = (p.promo_cantidad && p.promo_precio)
    ? `<div class="precio-promo">
         <span class="promo-badge">x${esc(p.promo_cantidad)}</span>
         $${fmt(p.promo_precio)} <span class="por-unidad">c/u</span>
       </div>`
    : ''

  const catName = (CATEGORIAS[p.categoria]?.nombre || p.categoria || '').toLowerCase()
  return `
    <div class="product-card"
         data-id="${p.id}"
         data-cat="${esc(p.categoria)}"
         data-cat-name="${esc(catName)}"
         data-nombre="${esc((p.nombre||'').toLowerCase())}"
         data-marca="${esc((p.marca||'').toLowerCase())}"
         data-promo="${p.promo_cantidad ? '1' : ''}">
      <div class="tags-row">${tagsHTML}</div>
      <div class="product-nombre">${esc(p.nombre)}</div>
      <div class="product-img-wrap">${imgHTML}</div>
      <div class="precios-wrap">
        <div class="precio-principal">$${fmt(p.precio)}<span class="unidad">/ ${esc(p.unidad)}</span></div>
        ${promoHTML}
      </div>
      ${controlCarritoHTML(p.id)}
    </div>`
}

/* ══════════════════════════════════════════════════════════
   VISTA POR CATEGORÍA
   - Se muestra UNA categoría a la vez (los botones de arriba son pestañas).
   - Si hay texto de búsqueda o marca elegida, se busca en TODAS las
     categorías (sin las secciones virtuales, para no repetir productos).
   - Dentro de cada categoría, chips para filtrar por subcategoría.
══════════════════════════════════════════════════════════ */
let catActiva = null
const subActiva = {}       // { [catId]: subcategoría elegida ('' = todas) }
const nombresVista = {}    // { [catId]: nombre para mostrar }

const esPromo = p => !!(p.promo_cantidad && p.promo_precio)
const esSinTacc = p => !!(p.tags && p.tags.includes('SIN TACC'))

function ordenCat(a, b) {
  return (CATEGORIAS[a]?.orden || 0) - (CATEGORIAS[b]?.orden || 0) || a.localeCompare(b)
}

/* grupos: [[nombreSubcategoria, productos[]], ...] */
function seccionHTML(id, icono, nombre, grupos, virtual = false) {
  const chips = grupos.length > 1
    ? `<div class="subcat-chips" role="group" aria-label="Subcategorías">
        <button type="button" class="subcat-chip active" data-sub="">Todas</button>
        ${grupos.map(([sub, prods]) =>
          `<button type="button" class="subcat-chip" data-sub="${esc(sub)}">${esc(sub)} <span>${prods.length}</span></button>`
        ).join('')}
      </div>`
    : ''

  const subsHTML = grupos.map(([sub, prods]) => `
    <div class="subcat-section" data-subcat="${esc(sub)}">
      <div class="subcat-title">${esc(sub)}</div>
      <div class="productos-grid">${prods.map(buildCard).join('')}</div>
    </div>`).join('')

  return `<section class="cat-section" id="cat-${esc(id)}" data-cat="${esc(id)}"${virtual ? ' data-virtual="1"' : ''}>
      <div class="cat-header">
        <span class="cat-icon">${esc(icono)}</span>
        <h2>${esc(nombre)}</h2>
        <div class="cat-line"></div>
      </div>
      ${chips}
      ${subsHTML}
    </section>`
}

/* Secciones virtuales (Promos, Sin TACC): agrupadas por categoría */
function gruposPorCategoria(prods) {
  const g = {}
  prods.forEach(p => { (g[p.categoria || 'otros'] ||= []).push(p) })
  return Object.keys(g).sort(ordenCat).map(cat => [CATEGORIAS[cat]?.nombre || cat, g[cat]])
}

function navBtn(id, icono, nombre) {
  return `<button class="nav-cat-btn" data-cat="${esc(id)}"><span>${esc(icono)}</span>${esc(nombre)}</button>`
}

/* ── Renderizar catálogo ───────────────────────────────── */
function renderCatalogo(productos) {
  todos = productos
  const catalogo = document.getElementById('catalogo')
  const navEl = document.getElementById('nav-cats')

  // Agrupar por categoria → subcategoria
  const grupos = {}
  productos.forEach(p => {
    const cat = p.categoria || 'otros'
    const sub = p.subcategoria || 'General'
    if (!grupos[cat]) grupos[cat] = {}
    if (!grupos[cat][sub]) grupos[cat][sub] = []
    grupos[cat][sub].push(p)
  })
  const catsOrdenadas = Object.keys(grupos).sort(ordenCat)

  const promos = productos.filter(esPromo)
  const sinTacc = productos.filter(esSinTacc)

  let navHTML = ''
  let seccionesHTML = ''

  if (promos.length) {
    nombresVista.promos = 'Promos'
    navHTML += navBtn('promos', '⭐', 'Promos')
    seccionesHTML += seccionHTML('promos', '⭐', 'Promos', gruposPorCategoria(promos), true)
  }

  catsOrdenadas.forEach(catId => {
    const info = CATEGORIAS[catId] || { nombre: catId, icono: '📦' }
    nombresVista[catId] = info.nombre
    navHTML += navBtn(catId, info.icono, info.nombre)
    seccionesHTML += seccionHTML(catId, info.icono, info.nombre, Object.entries(grupos[catId]))
  })

  if (sinTacc.length) {
    nombresVista['sin-tacc'] = 'Sin TACC'
    navHTML += navBtn('sin-tacc', '🌾', 'Sin TACC')
    seccionesHTML += seccionHTML('sin-tacc', '🌾', 'Sin TACC', gruposPorCategoria(sinTacc), true)
  }

  navEl.innerHTML = navHTML
  catalogo.innerHTML = seccionesHTML

  // Marcas en filtro
  const marcas = [...new Set(productos.map(p => p.marca).filter(Boolean))].sort()
  const sel = document.getElementById('filter-marca')
  marcas.forEach(m => {
    const o = document.createElement('option')
    o.value = m.toLowerCase()
    o.textContent = m
    sel.appendChild(o)
  })

  document.getElementById('loading').classList.add('hidden')

  // Categoría inicial: la del link (#quesos) si existe, si no Promos, si no la primera
  const desdeHash = decodeURIComponent(location.hash.slice(1))
  catActiva = nombresVista[desdeHash] ? desdeHash : (promos.length ? 'promos' : catsOrdenadas[0])

  bindEvents()
  actualizarVista()
  centrarBotonNav()
  initCarrito(productos)
}

/* ── Cambiar de categoría ──────────────────────────────── */
function setCategoria(catId) {
  catActiva = catId
  subActiva[catId] = ''
  document.getElementById('search-input').value = ''
  document.getElementById('filter-marca').value = ''
  document.getElementById('filter-promo').checked = false
  history.replaceState(null, '', `#${encodeURIComponent(catId)}`)
  actualizarVista()
  centrarBotonNav()

  // Si el usuario estaba abajo, subir hasta donde arranca el catálogo
  const hero = document.querySelector('.hero')
  const inicio = hero.offsetTop + hero.offsetHeight
  if (window.scrollY > inicio) window.scrollTo({ top: inicio, behavior: 'smooth' })
}

function centrarBotonNav() {
  const inner = document.getElementById('nav-cats')
  const btn = inner.querySelector(`.nav-cat-btn[data-cat="${CSS.escape(catActiva || '')}"]`)
  if (btn) inner.scrollTo({ left: btn.offsetLeft - inner.clientWidth / 2 + btn.offsetWidth / 2, behavior: 'smooth' })
}

/* ── Mostrar / ocultar según categoría, subcategoría y filtros ── */
function actualizarVista() {
  const q = document.getElementById('search-input').value.trim().toLowerCase()
  const marca = document.getElementById('filter-marca').value
  const soloPromo = document.getElementById('filter-promo').checked
  const global = !!(q || marca)
  let visibles = 0

  document.querySelectorAll('.cat-section').forEach(sec => {
    const catId = sec.dataset.cat
    const enVista = global ? sec.dataset.virtual !== '1' : catId === catActiva
    if (!enVista) { sec.style.display = 'none'; return }

    const sub = global ? '' : (subActiva[catId] || '')
    let visSec = 0

    sec.querySelectorAll('.subcat-section').forEach(ss => {
      const subOk = !sub || ss.dataset.subcat === sub
      let visSub = 0
      ss.querySelectorAll('.product-card').forEach(card => {
        const ok = subOk &&
          (!q || card.dataset.nombre.includes(q) || card.dataset.marca.includes(q) || card.dataset.cat.includes(q) || card.dataset.catName.includes(q)) &&
          (!marca || card.dataset.marca === marca) &&
          (!soloPromo || card.dataset.promo === '1')
        card.style.display = ok ? '' : 'none'
        if (ok) visSub++
      })
      ss.style.display = visSub ? '' : 'none'
      visSec += visSub
    })

    const chips = sec.querySelector('.subcat-chips')
    if (chips) {
      chips.classList.toggle('hidden', global)
      chips.querySelectorAll('.subcat-chip').forEach(c => c.classList.toggle('active', c.dataset.sub === sub))
    }

    // En modo categoría la sección queda visible aunque no haya resultados (para poder cambiar el chip)
    sec.style.display = global && !visSec ? 'none' : ''
    visibles += visSec
  })

  document.querySelectorAll('.nav-cat-btn').forEach(b =>
    b.classList.toggle('active', !global && b.dataset.cat === catActiva))

  const plural = visibles !== 1 ? 's' : ''
  document.getElementById('results-count').innerHTML = global
    ? `<strong>${visibles}</strong> resultado${plural} en todas las categorías`
    : `<strong>${visibles}</strong> producto${plural} en ${esc(nombresVista[catActiva] || '')}`
  document.getElementById('no-results').classList.toggle('hidden', visibles > 0)
}

/* ── Eventos ───────────────────────────────────────────── */
function bindEvents() {
  document.getElementById('nav-cats').addEventListener('click', e => {
    const btn = e.target.closest('.nav-cat-btn')
    if (btn) setCategoria(btn.dataset.cat)
  })

  document.getElementById('catalogo').addEventListener('click', e => {
    const chip = e.target.closest('.subcat-chip')
    if (!chip) return
    subActiva[chip.closest('.cat-section').dataset.cat] = chip.dataset.sub
    actualizarVista()
  })

  // Link con #categoria (ej. compartido por WhatsApp) o atrás/adelante del navegador
  window.addEventListener('hashchange', () => {
    const cat = decodeURIComponent(location.hash.slice(1))
    if (nombresVista[cat] && cat !== catActiva) setCategoria(cat)
  })

  document.getElementById('search-input').addEventListener('input', actualizarVista)
  document.getElementById('filter-marca').addEventListener('change', actualizarVista)
  document.getElementById('filter-promo').addEventListener('change', actualizarVista)

  // Nav sticky + botón "volver arriba"
  const nav = document.getElementById('nav-cats-wrap')
  const topBtn = document.getElementById('top-btn')
  const onScroll = () => {
    nav.classList.toggle('sticky', window.scrollY > 200)
    topBtn.classList.toggle('hidden', window.scrollY < 900)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
  topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }))
}

/* ── Arranque ──────────────────────────────────────────── */
async function init() {
  await cargarCategorias()
  const { data, error } = await db.from('productos').select('*').order('categoria').order('nombre')
  if (error) {
    console.error('Error cargando productos:', error)
    document.getElementById('loading').innerHTML = `<p style="color:#e53e3e">⚠️ Error al cargar productos. Revisá la consola.</p>`
    return
  }
  if (!data || data.length === 0) {
    document.getElementById('loading').innerHTML = `<p style="color:#888">No hay productos cargados todavía.</p>`
    return
  }
  renderCatalogo(data)
}

init()
