import { db, CATEGORIAS, cargarCategorias, fmt, getImageUrl, esc } from './supabase.js'

let productos = []
let editandoId = null
let borrandoId = null
let imagenPath = null // path en storage

/* ══════════════════════════════════════════════════════════
   AUTENTICACIÓN
══════════════════════════════════════════════════════════ */
async function initAuth() {
  const recovery = esLinkRecuperacion()
  showLogin()

  db.auth.onAuthStateChange(async (_event, authSession) => {
    if (recovery) {
      showResetForm()
    } else if (authSession) {
      await verifyAdmin(authSession.user)
    } else {
      showLogin()
    }
  })
}

function esLinkRecuperacion() {
  const params = new URLSearchParams(location.hash.slice(1) || location.search.slice(1))
  return params.get('type') === 'recovery'
}

function showResetForm() {
  document.getElementById('login-overlay').classList.remove('hidden')
  document.getElementById('admin-wrap').classList.add('hidden')
  document.querySelectorAll('.login-box').forEach(b => b.classList.add('hidden'))
  document.getElementById('reset-box').classList.remove('hidden')
  document.getElementById('reset-pass').focus()
}

function clearLoginFields() {
  document.getElementById('login-user').value = ''
  document.getElementById('login-pass').value = ''
}

function showLogin(message = '') {
  document.getElementById('login-overlay').classList.remove('hidden')
  document.getElementById('admin-wrap').classList.add('hidden')
  document.getElementById('recovery-box').classList.add('hidden')
  document.getElementById('reset-box').classList.add('hidden')
  clearLoginFields()
  setTimeout(clearLoginFields, 200)
  const errorEl = document.getElementById('login-error')
  if (message) {
    errorEl.textContent = message
    errorEl.classList.remove('hidden')
  } else {
    errorEl.classList.add('hidden')
  }
}

async function activateAdmin() {
  document.getElementById('login-overlay').classList.add('hidden')
  document.getElementById('admin-wrap').classList.remove('hidden')
  await cargarCategorias()
  await cargarProductos()
  refrescarOpcionesCategorias()
}

document.getElementById('login-btn').addEventListener('click', loginWithEmail)
document.getElementById('register-btn').addEventListener('click', registerWithEmail)

async function verifyAdmin(user) {
  const userId = user?.id
  if (!userId) {
    await db.auth.signOut()
    showLogin('No se detectó sesión válida.')
    return
  }

  const { data, error } = await db.from('profiles')
    .select('role')
    .eq('id', userId)
    .single()

  if (error || !data || data.role !== 'admin') {
    await db.auth.signOut()
    showLogin('No tenés permisos de administrador.')
    return
  }

  activateAdmin()
}

document.getElementById('login-pass').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('login-btn').click()
})

document.getElementById('logout-btn').addEventListener('click', async () => {
  await db.auth.signOut()
  showLogin()
})

document.getElementById('toggle-pass').addEventListener('click', () => {
  const input = document.getElementById('login-pass')
  const btn = document.getElementById('toggle-pass')
  const isPassword = input.type === 'password'
  input.type = isPassword ? 'text' : 'password'
  btn.textContent = isPassword ? '🙈' : '👁️'
})

async function loginWithEmail() {
  const email = document.getElementById('login-user').value.trim()
  const password = document.getElementById('login-pass').value
  if (!email || !password) {
    document.getElementById('login-error').textContent = 'Completá correo electrónico y contraseña'
    document.getElementById('login-error').classList.remove('hidden')
    return
  }

  const { error, data } = await db.auth.signInWithPassword({ email, password })
  if (error) {
    document.getElementById('login-error').textContent = translateAuthError(error)
    document.getElementById('login-error').classList.remove('hidden')
    return
  }

  await verifyAdmin(data.user || data.session?.user)
}

function translateAuthError(error) {
  const message = (error?.message || '').toLowerCase()
  if (message.includes('already registered') || message.includes('already exists') || message.includes('duplicate') || message.includes('user already')) {
    return 'Ese correo ya está registrado.'
  }
  if (message.includes('invalid email') || message.includes('email address is not valid') || message.includes('invalid login credentials')) {
    return 'Correo electrónico inválido.'
  }
  if (message.includes('invalid password') || message.includes('password')) {
    return 'Contraseña inválida.'
  }
  return error?.message || 'Ocurrió un error. Intentá nuevamente.'
}

async function registerWithEmail() {
  const email = document.getElementById('login-user').value.trim()
  const password = document.getElementById('login-pass').value
  if (!email || !password) {
    document.getElementById('login-error').textContent = 'Completá correo electrónico y contraseña para registrarte.'
    document.getElementById('login-error').classList.remove('hidden')
    return
  }

  const { error } = await db.auth.signUp({ email, password })
  if (error) {
    document.getElementById('login-error').textContent = translateAuthError(error)
    document.getElementById('login-error').classList.remove('hidden')
    return
  }

  showLogin('Te registraste correctamente. Pedí el cambio de rol admin con quien administra el proyecto.')
}

/* ── Recuperar contraseña ────────────────────────────── */
document.getElementById('forgot-pass').addEventListener('click', () => {
  document.querySelectorAll('.login-box').forEach(b => b.classList.add('hidden'))
  document.getElementById('recovery-box').classList.remove('hidden')
  document.getElementById('login-error').classList.add('hidden')
  document.getElementById('recovery-error').classList.add('hidden')
  document.getElementById('recovery-msg').classList.add('hidden')
  document.getElementById('recovery-email').focus()
})

document.getElementById('recovery-back').addEventListener('click', showLogin)

document.getElementById('recovery-email').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('recovery-btn').click()
})

document.getElementById('recovery-btn').addEventListener('click', async () => {
  const email = document.getElementById('recovery-email').value.trim()
  const msgEl = document.getElementById('recovery-msg')
  const errorEl = document.getElementById('recovery-error')
  msgEl.classList.add('hidden')
  errorEl.classList.add('hidden')

  if (!email) {
    errorEl.textContent = 'Ingresá tu correo electrónico.'
    errorEl.classList.remove('hidden')
    return
  }

  // El link del correo vuelve a admin.html, donde se detecta type=recovery
  const redirectTo = location.origin + location.pathname
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo })

  if (error) {
    errorEl.textContent = 'No pudimos enviar el link. Revisá que el correo sea correcto.'
    errorEl.classList.remove('hidden')
    return
  }

  msgEl.textContent = 'Si el correo existe, te enviamos el link de recuperación. Revisá tu bandeja de entrada.'
  msgEl.classList.remove('hidden')
})

document.getElementById('toggle-reset').addEventListener('click', () => {
  const input = document.getElementById('reset-pass')
  const btn = document.getElementById('toggle-reset')
  const isPassword = input.type === 'password'
  input.type = isPassword ? 'text' : 'password'
  btn.textContent = isPassword ? '🙈' : '👁️'
})

document.getElementById('reset-pass2').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('reset-btn').click()
})

document.getElementById('reset-btn').addEventListener('click', async () => {
  const pass = document.getElementById('reset-pass').value
  const pass2 = document.getElementById('reset-pass2').value
  const errorEl = document.getElementById('reset-error')
  errorEl.classList.add('hidden')

  if (!pass || pass.length < 6) {
    errorEl.textContent = 'La contraseña tiene que tener al menos 6 caracteres.'
    errorEl.classList.remove('hidden')
    return
  }
  if (pass !== pass2) {
    errorEl.textContent = 'Las contraseñas no coinciden.'
    errorEl.classList.remove('hidden')
    return
  }

  const btn = document.getElementById('reset-btn')
  btn.disabled = true
  const { error } = await db.auth.updateUser({ password: pass })
  btn.disabled = false

  if (error) {
    errorEl.textContent = 'Ocurrió un error al guardar. Intentá de nuevo.'
    errorEl.classList.remove('hidden')
    return
  }

  // Limpiar el hash para que un refresh no vuelva a mostrar el formulario
  history.replaceState(null, '', location.pathname)
  await db.auth.signOut()
  showLogin('✅ Contraseña actualizada. Ingresá con tu nueva contraseña.')
})

/* ══════════════════════════════════════════════════════════
   NAVEGACIÓN
══════════════════════════════════════════════════════════ */
function showView(viewName) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'))
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'))
  document.getElementById(`view-${viewName}`).classList.add('active')
  document.querySelector(`[data-view="${viewName}"]`)?.classList.add('active')
}

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.view === 'nuevo') nuevoProducto()
    else if (btn.dataset.view === 'categorias') {
      showView('categorias')
      renderCategoriasTabla()
    } else showView(btn.dataset.view)
  })
})

/* ══════════════════════════════════════════════════════════
   CARGAR PRODUCTOS
══════════════════════════════════════════════════════════ */
async function cargarProductos() {
  document.getElementById('admin-loading').classList.remove('hidden')
  document.getElementById('productos-tbody').innerHTML = ''

  const { data, error } = await db.from('productos').select('*').order('categoria').order('nombre')
  document.getElementById('admin-loading').classList.add('hidden')

  if (error) { alert('Error cargando productos: ' + error.message); return }
  productos = data || []
  filtrarTabla()
  document.getElementById('productos-count').textContent = `${productos.length} productos en total`
}

/* ── Valores raros para revisar ──────────────────────── */
const PRECIO_MINIMO = 100

function problemas(p) {
  const lista = []
  const precio = Number(p.precio)
  if (!Number.isFinite(precio) || precio <= 0) lista.push('Sin precio')
  else if (precio < PRECIO_MINIMO) lista.push(`Precio muy bajo ($${fmt(precio)})`)
  if (p.promo_cantidad && p.promo_precio && Number(p.promo_precio) >= precio) lista.push('La promo no es más barata')
  if (!(p.marca || '').trim()) lista.push('Sin marca')
  if (!(p.unidad || '').trim()) lista.push('Sin unidad')
  if (!p.imagen) lista.push('Sin imagen')
  return lista
}

function actualizarBotonRevisar() {
  const btn = document.getElementById('revisar-btn')
  const n = productos.filter(p => problemas(p).length).length
  if (!n) soloRevisar = false
  btn.classList.toggle('hidden', !n)
  btn.classList.toggle('active', soloRevisar)
  btn.setAttribute('aria-pressed', String(soloRevisar))
  btn.textContent = soloRevisar
    ? '✕ Ver todos'
    : `⚠️ ${n} producto${n !== 1 ? 's' : ''} para revisar`
}

/* ── Orden por columna (click en el encabezado) ──────── */
let orden = { col: null, dir: 1 } // dir: 1 = menor a mayor, -1 = mayor a menor
let soloRevisar = false
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

function valorOrden(p, col) {
  if (col === 'precio') return Number.isFinite(Number(p.precio)) ? Number(p.precio) : null
  if (col === 'categoria') return CATEGORIAS[p.categoria]?.nombre || p.categoria || ''
  return (p[col] || '').trim()
}

function ordenar(lista) {
  if (!orden.col) return lista
  const { col, dir } = orden
  return [...lista].sort((a, b) => {
    const va = valorOrden(a, col), vb = valorOrden(b, col)
    // Los vacíos siempre al final
    const vaVacio = va === null || va === '', vbVacio = vb === null || vb === ''
    if (vaVacio || vbVacio) return vaVacio - vbVacio
    const r = col === 'precio' ? va - vb : collator.compare(va, vb)
    return r * dir || collator.compare(a.nombre || '', b.nombre || '')
  })
}

document.getElementById('productos-thead').addEventListener('click', e => {
  const th = e.target.closest('th[data-sort]')
  if (!th) return
  const col = th.dataset.sort
  // 1er click: menor→mayor · 2do: mayor→menor · 3ro: orden original
  if (orden.col !== col) orden = { col, dir: 1 }
  else if (orden.dir === 1) orden.dir = -1
  else orden = { col: null, dir: 1 }
  filtrarTabla()
})

function actualizarEncabezados() {
  document.querySelectorAll('#productos-thead th[data-sort]').forEach(th => {
    const activa = th.dataset.sort === orden.col
    th.classList.toggle('sorted', activa)
    th.setAttribute('aria-sort', activa ? (orden.dir === 1 ? 'ascending' : 'descending') : 'none')
    th.querySelector('.sort-ico').textContent = activa ? (orden.dir === 1 ? '▲' : '▼') : '↕'
  })
}

function renderTabla(lista) {
  const tbody = document.getElementById('productos-tbody')
  if (!lista.length) {
    const msg = productos.length
      ? 'Ningún producto coincide con la búsqueda o el filtro.'
      : 'No hay productos todavía. ¡Agregá el primero!'
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">${msg}</td></tr>`
    return
  }
  tbody.innerHTML = lista.map(p => {
    const imgUrl = getImageUrl(p.imagen)
    const catLabel = CATEGORIAS[p.categoria]?.nombre || p.categoria
    const catEmoji = CATEGORIAS[p.categoria]?.icono || '📦'
    const probs = problemas(p)
    return `
      <tr data-id="${p.id}"${probs.length ? ' class="fila-revisar"' : ''}>
        <td class="td-img">
          ${imgUrl ? `<img src="${esc(imgUrl)}" alt="${esc(p.nombre)}" class="thumb">` : `<div class="thumb-ph">${esc(catEmoji)}</div>`}
        </td>
        <td>
          <div class="td-nombre">${esc(p.nombre)}</div>
          <div class="td-sub">${esc(p.subcategoria || '')}</div>
          ${probs.length ? `<div class="td-aviso">⚠️ ${probs.map(esc).join(' · ')}</div>` : ''}
        </td>
        <td>${esc(p.marca)}</td>
        <td><span class="cat-badge">${esc(catEmoji)} ${esc(catLabel)}</span></td>
        <td class="td-precio">$${fmt(p.precio)}<br><small>/ ${esc(p.unidad)}</small></td>
        <td>
          <div class="td-actions">
            <button class="btn-edit" data-id="${p.id}">Editar</button>
            <button class="btn-delete" data-id="${p.id}" data-nombre="${esc(p.nombre)}">Eliminar</button>
          </div>
        </td>
      </tr>`
  }).join('')

  // Eventos de tabla
  tbody.querySelectorAll('.btn-edit').forEach(btn =>
    btn.addEventListener('click', () => editarProducto(parseInt(btn.dataset.id))))
  tbody.querySelectorAll('.btn-delete').forEach(btn =>
    btn.addEventListener('click', () => confirmarBorrar(parseInt(btn.dataset.id), btn.dataset.nombre)))
}

/* ── Búsqueda admin ──────────────────────────────────── */
document.getElementById('admin-search').addEventListener('input', filtrarTabla)
document.getElementById('admin-filter-cat').addEventListener('change', filtrarTabla)

document.getElementById('revisar-btn').addEventListener('click', () => {
  soloRevisar = !soloRevisar
  filtrarTabla()
})

function filtrarTabla() {
  const q = document.getElementById('admin-search').value.toLowerCase()
  const cat = document.getElementById('admin-filter-cat').value
  const filtrados = productos.filter(p =>
    (!q || (p.nombre || '').toLowerCase().includes(q) || (p.marca || '').toLowerCase().includes(q)) &&
    (!cat || p.categoria === cat)
  )
  actualizarBotonRevisar()
  actualizarEncabezados()
  renderTabla(ordenar(soloRevisar ? filtrados.filter(p => problemas(p).length) : filtrados))
}

/* ══════════════════════════════════════════════════════════
   FORMULARIO NUEVO / EDITAR
══════════════════════════════════════════════════════════ */
function resetImagenUi() {
  imagenPath = null
  document.getElementById('img-input').value = ''
  document.getElementById('preview-img').src = ''
  document.getElementById('upload-preview').classList.add('hidden')
  document.getElementById('upload-placeholder').classList.remove('hidden')
}

function nuevoProducto() {
  editandoId = null
  limpiarForm()
  document.getElementById('form-title').textContent = 'Nuevo Producto'
  document.getElementById('btn-guardar-txt').textContent = 'Guardar producto'
  showView('nuevo')
}

function editarProducto(id) {
  const p = productos.find(x => x.id === id)
  if (!p) return
  editandoId = id
  resetImagenUi()
  imagenPath = p.imagen || null

  document.getElementById('prod-id').value = p.id
  document.getElementById('prod-nombre').value = p.nombre || ''
  document.getElementById('prod-marca').value = p.marca || ''
  document.getElementById('prod-unidad').value = p.unidad || ''
  document.getElementById('prod-categoria').value = p.categoria || ''
  const catSelect = document.getElementById('prod-categoria')
  if (catSelect.value !== p.categoria) {
    catSelect.appendChild(new Option(p.categoria, p.categoria))
    catSelect.value = p.categoria
  }
  document.getElementById('prod-subcategoria').value = p.subcategoria || ''
  document.getElementById('prod-precio').value = p.precio || ''
  document.getElementById('tag-sintacc').checked = !!(p.tags && p.tags.includes('SIN TACC'))

  const tienePromo = !!(p.promo_cantidad && p.promo_precio)
  document.getElementById('tiene-promo').checked = tienePromo
  document.getElementById('promo-fields').classList.toggle('hidden', !tienePromo)
  if (tienePromo) {
    document.getElementById('prod-promo-cant').value = p.promo_cantidad
    document.getElementById('prod-promo-precio').value = p.promo_precio
  }

  // Imagen preview
  const imgUrl = getImageUrl(p.imagen)
  if (imgUrl) {
    document.getElementById('preview-img').src = imgUrl
    document.getElementById('upload-preview').classList.remove('hidden')
    document.getElementById('upload-placeholder').classList.add('hidden')
  } else {
    document.getElementById('upload-preview').classList.add('hidden')
    document.getElementById('upload-placeholder').classList.remove('hidden')
  }

  document.getElementById('form-title').textContent = 'Editar Producto'
  document.getElementById('btn-guardar-txt').textContent = 'Guardar cambios'
  showView('nuevo')
}

function limpiarForm() {
  ['prod-nombre', 'prod-marca', 'prod-unidad', 'prod-subcategoria', 'prod-precio', 'prod-promo-cant', 'prod-promo-precio', 'prod-id']
    .forEach(id => { document.getElementById(id).value = '' })
  document.getElementById('prod-categoria').value = ''
  document.getElementById('tiene-promo').checked = false
  document.getElementById('promo-fields').classList.add('hidden')
  document.getElementById('tag-sintacc').checked = false
  resetImagenUi()
  document.getElementById('form-msg').classList.add('hidden')
}

document.getElementById('tiene-promo').addEventListener('change', e => {
  document.getElementById('promo-fields').classList.toggle('hidden', !e.target.checked)
})

document.getElementById('btn-cancelar').addEventListener('click', () => showView('productos'))
document.getElementById('btn-cancelar2').addEventListener('click', () => showView('productos'))

/* ── Guardar ──────────────────────────────────────────── */
document.getElementById('btn-guardar').addEventListener('click', guardarProducto)

async function guardarProducto() {
  const nombre = document.getElementById('prod-nombre').value.trim()
  const marca = document.getElementById('prod-marca').value.trim()
  const unidad = document.getElementById('prod-unidad').value.trim()
  const categoria = document.getElementById('prod-categoria').value
  const subcategoria = document.getElementById('prod-subcategoria').value.trim()
  const precio = parseFloat(document.getElementById('prod-precio').value)
  const tienePromo = document.getElementById('tiene-promo').checked
  const sinTacc = document.getElementById('tag-sintacc').checked

  if (!nombre || !marca || !categoria || isNaN(precio)) {
    mostrarMsg('Completá todos los campos obligatorios (*)', 'error')
    return
  }

  const btn = document.getElementById('btn-guardar')
  btn.disabled = true
  document.getElementById('btn-guardar-txt').textContent = 'Guardando…'

  // Subir imagen si hay nueva
  const fileInput = document.getElementById('img-input')
  if (fileInput.files[0]) {
    const uploaded = await subirImagen(fileInput.files[0])
    if (uploaded) imagenPath = uploaded
  }

  const payload = {
    nombre, marca, unidad, categoria, subcategoria,
    precio,
    promo_cantidad: tienePromo ? parseInt(document.getElementById('prod-promo-cant').value) || null : null,
    promo_precio: tienePromo ? parseFloat(document.getElementById('prod-promo-precio').value) || null : null,
    tags: sinTacc ? 'SIN TACC' : '',
    imagen: imagenPath || ''
  }

  let error
  if (editandoId) {
    ; ({ error } = await db.from('productos').update(payload).eq('id', editandoId))
  } else {
    ; ({ error } = await db.from('productos').insert(payload))
  }

  btn.disabled = false
  document.getElementById('btn-guardar-txt').textContent = editandoId ? 'Guardar cambios' : 'Guardar producto'

  if (error) {
    mostrarMsg('Error al guardar: ' + error.message, 'error')
  } else {
    mostrarMsg(editandoId ? '✅ Producto actualizado!' : '✅ Producto creado!', 'ok')
    await cargarProductos()
    setTimeout(() => showView('productos'), 1200)
  }
}

/* ══════════════════════════════════════════════════════════
   SUBIR IMAGEN
══════════════════════════════════════════════════════════ */
async function subirImagen(file) {
  const ext = file.name.split('.').pop()
  const nombre = `producto_${Date.now()}.${ext}`

  document.getElementById('upload-progress').classList.remove('hidden')
  document.getElementById('progress-fill').style.width = '30%'
  document.getElementById('progress-text').textContent = 'Subiendo imagen…'

  const { data, error } = await db.storage.from('productos').upload(nombre, file, { upsert: true })

  document.getElementById('progress-fill').style.width = '100%'
  document.getElementById('progress-text').textContent = error ? '❌ Error al subir' : '✅ Imagen subida'
  setTimeout(() => document.getElementById('upload-progress').classList.add('hidden'), 2000)

  if (error) { alert('Error al subir imagen: ' + error.message); return null }
  return data.path
}

/* ── Upload UI ────────────────────────────────────────── */
const uploadArea = document.getElementById('upload-area')
const imgInput = document.getElementById('img-input')

uploadArea.addEventListener('click', e => {
  if (!e.target.closest('#remove-img')) imgInput.click()
})

const MAX_IMG_MB = 5
const MAX_IMG_SIZE = MAX_IMG_MB * 1024 * 1024

function validarImagen(file) {
  if (!file.type.startsWith('image/')) {
    alert('Formato no válido. Seleccioná un archivo de imagen.')
    imgInput.value = ''
    return false
  }
  if (file.size > MAX_IMG_SIZE) {
    alert(`La imagen supera el tamaño máximo de ${MAX_IMG_MB} MB.`)
    imgInput.value = ''
    return false
  }
  return true
}

uploadArea.addEventListener('dragover', e => { e.preventDefault(); uploadArea.classList.add('drag-over') })
uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('drag-over'))
uploadArea.addEventListener('drop', e => {
  e.preventDefault()
  uploadArea.classList.remove('drag-over')
  const file = e.dataTransfer.files[0]
  if (file && validarImagen(file)) previewFile(file)
})

imgInput.addEventListener('change', () => {
  if (imgInput.files[0] && validarImagen(imgInput.files[0])) previewFile(imgInput.files[0])
})

function previewFile(file) {
  const reader = new FileReader()
  reader.onload = e => {
    document.getElementById('preview-img').src = e.target.result
    document.getElementById('upload-preview').classList.remove('hidden')
    document.getElementById('upload-placeholder').classList.add('hidden')
  }
  reader.readAsDataURL(file)
}

document.getElementById('remove-img').addEventListener('click', e => {
  e.stopPropagation()
  resetImagenUi()
})

/* ══════════════════════════════════════════════════════════
   CATEGORÍAS
══════════════════════════════════════════════════════════ */
let editandoCatId = null
let borrandoCatId = null

function ordenCategorias() {
  return Object.entries(CATEGORIAS).sort((a, b) =>
    (a[1].orden || 0) - (b[1].orden || 0) || a[0].localeCompare(b[0]))
}

function refrescarOpcionesCategorias() {
  ;['prod-categoria', 'admin-filter-cat'].forEach(id => {
    const select = document.getElementById(id)
    const valor = select.value
    const allLabel = id === 'admin-filter-cat' ? 'Todas las categorías' : 'Seleccioná…'
    select.innerHTML = ''
    select.appendChild(new Option(allLabel, ''))
    ordenCategorias().forEach(([slug, info]) =>
      select.appendChild(new Option(`${info.icono} ${info.nombre}`, slug)))
    if (valor) select.value = valor
  })
}

function renderCategoriasTabla() {
  const tbody = document.getElementById('categorias-tbody')
  const loading = document.getElementById('categorias-loading')
  loading.classList.remove('hidden')
  tbody.innerHTML = ''

  const conteo = {}
  productos.forEach(p => { conteo[p.categoria] = (conteo[p.categoria] || 0) + 1 })

  const filas = ordenCategorias().map(([slug, info]) => `
    <tr data-slug="${slug}">
      <td class="td-emoji">${esc(info.icono)}</td>
      <td>
        <div class="td-nombre">${esc(info.nombre)}</div>
      </td>
      <td><code class="slug-code">${esc(slug)}</code></td>
      <td>${info.orden || 0}</td>
      <td>${conteo[slug] || 0}</td>
      <td>
        <div class="td-actions">
          <button class="btn-edit" data-cat="${slug}">Editar</button>
          <button class="btn-delete" data-cat="${slug}" data-catnombre="${esc(info.nombre)}">Eliminar</button>
        </div>
      </td>
    </tr>`)

  tbody.innerHTML = filas.join('') || `<tr><td colspan="6" class="empty-row">No hay categorías todavía. ¡Creá la primera!</td></tr>`
  loading.classList.add('hidden')

  tbody.querySelectorAll('.btn-edit').forEach(btn =>
    btn.addEventListener('click', () => abrirModalCategoria(btn.dataset.cat)))
  tbody.querySelectorAll('.btn-delete').forEach(btn =>
    btn.addEventListener('click', () => confirmarBorrarCategoria(btn.dataset.cat, btn.dataset.catnombre)))
}

function slugificar(nombre) {
  return (nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const CAT_EMOJIS = ['🧀','🥩','🥛','🍯','🫒','🍿','❄️','🍝','🫙','🥤','🍫','🍪','🍬','🧈','🥚','🍞','🌭','🍔','🍕','🌮','🥟','🍚','🫘','🥜','🍇','🍎','🍓','🍰','🧃','☕','🧊','🥗','📦','🛒','✨','🔥','⭐','🎁','🌾']

function llenarPanelEmojis() {
  const panel = document.getElementById('cat-emoji-panel')
  panel.innerHTML = CAT_EMOJIS.map(e => `<button type="button" data-emoji="${e}">${e}</button>`).join('')
  panel.querySelectorAll('button').forEach(btn =>
    btn.addEventListener('click', () => {
      document.getElementById('cat-icono').value = btn.dataset.emoji
      panel.classList.add('hidden')
    }))
}
llenarPanelEmojis()

document.getElementById('cat-emoji-btn').addEventListener('click', e => {
  e.stopPropagation()
  const panel = document.getElementById('cat-emoji-panel')
  panel.classList.toggle('hidden')
})

document.addEventListener('click', e => {
  const panel = document.getElementById('cat-emoji-panel')
  if (!e.target.closest('#cat-emoji-btn') && !e.target.closest('#cat-emoji-panel')) {
    panel.classList.add('hidden')
  }
})

function abrirModalCategoria(slug = null) {
  editandoCatId = slug || null
  document.getElementById('cat-msg').classList.add('hidden')
  document.getElementById('cat-emoji-panel').classList.add('hidden')
  document.getElementById('cat-nombre').value = ''
  document.getElementById('cat-icono').value = ''
  document.getElementById('cat-orden').value = ''
  document.getElementById('cat-slug').value = ''

  if (slug) {
    const info = CATEGORIAS[slug]
    document.getElementById('cat-modal-title').textContent = 'Editar categoría'
    if (info) {
      document.getElementById('cat-nombre').value = info.nombre
      document.getElementById('cat-icono').value = info.icono || '📦'
      document.getElementById('cat-orden').value = info.orden || 0
      document.getElementById('cat-slug').value = slug
    }
  } else {
    document.getElementById('cat-modal-title').textContent = 'Nueva categoría'
    const maxOrden = Math.max(0, ...ordenCategorias().map(([, i]) => i.orden || 0))
    document.getElementById('cat-orden').value = maxOrden + 10
  }

  document.getElementById('modal-categoria').classList.remove('hidden')
  document.getElementById('cat-nombre').focus()
}

function cerrarModalCategoria() {
  document.getElementById('modal-categoria').classList.add('hidden')
  editandoCatId = null
}

function catMsg(txt, tipo) {
  const el = document.getElementById('cat-msg')
  el.textContent = txt
  el.className = `form-msg ${tipo}`
  el.classList.remove('hidden')
}

document.getElementById('btn-nueva-cat').addEventListener('click', () => abrirModalCategoria())
document.getElementById('cat-cancel').addEventListener('click', cerrarModalCategoria)
document.getElementById('cat-nombre').addEventListener('input', e => {
  document.getElementById('cat-slug').value = slugificar(e.target.value)
})
document.getElementById('cat-save').addEventListener('click', guardarCategoria)

async function guardarCategoria() {
  const nombre = document.getElementById('cat-nombre').value.trim()
  const icono = document.getElementById('cat-icono').value.trim() || '📦'
  const orden = parseInt(document.getElementById('cat-orden').value) || 0
  const slug = slugificar(nombre)

  if (!slug) { catMsg('Completá el nombre de la categoría.', 'error'); return }

  const duplicado = Object.entries(CATEGORIAS).find(([s, info]) => {
    if (editandoCatId && s === editandoCatId) return false
    return s === slug || info.nombre.toLowerCase() === nombre.toLowerCase()
  })
  if (duplicado) {
    catMsg('Ya existe una categoría con ese nombre o slug.', 'error')
    return
  }

  const btn = document.getElementById('cat-save')
  btn.disabled = true
  btn.textContent = 'Guardando…'

  const payload = { slug, nombre, icono, orden }
  const { error } = editandoCatId
    ? await db.from('categorias').update(payload).eq('slug', editandoCatId)
    : await db.from('categorias').insert(payload)

  btn.disabled = false
  btn.textContent = 'Guardar'

  if (error) { catMsg('Error al guardar: ' + error.message, 'error'); return }

  cerrarModalCategoria()
  await cargarCategorias()
  refrescarOpcionesCategorias()
  renderCategoriasTabla()
  await cargarProductos()
}

function confirmarBorrarCategoria(slug, nombre) {
  const enUso = productos.filter(p => p.categoria === slug).length
  if (enUso > 0) {
    alert(`No se puede eliminar "${nombre}": hay ${enUso} producto(s) usando esa categoría.`)
    return
  }
  borrandoCatId = slug
  document.getElementById('delcat-name').textContent = `"${nombre}" será eliminada.`
  document.getElementById('modal-delcat').classList.remove('hidden')
}

document.getElementById('delcat-cancel').addEventListener('click', () => {
  document.getElementById('modal-delcat').classList.add('hidden')
  borrandoCatId = null
})

document.getElementById('delcat-confirm').addEventListener('click', async () => {
  if (!borrandoCatId) return
  const { error } = await db.from('categorias').delete().eq('slug', borrandoCatId)
  document.getElementById('modal-delcat').classList.add('hidden')
  borrandoCatId = null
  if (error) alert('Error al eliminar: ' + error.message)
  else {
    await cargarCategorias()
    refrescarOpcionesCategorias()
    renderCategoriasTabla()
  }
})

/* ══════════════════════════════════════════════════════════
   BORRAR PRODUCTO
══════════════════════════════════════════════════════════ */
function confirmarBorrar(id, nombre) {
  borrandoId = id
  document.getElementById('modal-delete-name').textContent = `"${nombre}" será eliminado permanentemente.`
  document.getElementById('modal-delete').classList.remove('hidden')
}

document.getElementById('modal-cancel').addEventListener('click', () => {
  document.getElementById('modal-delete').classList.add('hidden')
  borrandoId = null
})

document.getElementById('modal-confirm').addEventListener('click', async () => {
  if (!borrandoId) return
  const { error } = await db.from('productos').delete().eq('id', borrandoId)
  document.getElementById('modal-delete').classList.add('hidden')
  borrandoId = null
  if (error) alert('Error al eliminar: ' + error.message)
  else await cargarProductos()
})

/* ── Helpers ──────────────────────────────────────────── */
function mostrarMsg(txt, tipo) {
  const el = document.getElementById('form-msg')
  el.textContent = txt
  el.className = `form-msg ${tipo}`
  el.classList.remove('hidden')
  setTimeout(() => el.classList.add('hidden'), 4000)
}

/* ── Init ─────────────────────────────────────────────── */
initAuth()
