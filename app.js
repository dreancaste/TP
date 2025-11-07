/* app.js - Lógica de la SPA LaburApp
   - Menú lateral SPA
   - Mapa Leaflet + marcadores
   - Geolocalización cliente (marcador draggable)
   - Búsqueda y filtros
   - Modales: registro, detalle, reserva
   - Perfil, Chats (por solicitud/servicio), Pedidos
*/

/* ---------- Datos de ejemplo (reemplazar por API en producción) ---------- */
const providersData = [
  {
    id: "p1",
    name: "Plomero Alvarez",
    category: "plomeria",
    rating: 4.7,
    priceBase: 3500,
    lat: -34.603722,
    lng: -58.381592,
    thumbnail: "https://picsum.photos/400/300?random=1",
    description: "Reparación de caños, destape y cambio de grifería."
  },
  {
    id: "p2",
    name: "ElectroPro SRL",
    category: "electricidad",
    rating: 4.9,
    priceBase: 4200,
    lat: -34.609722,
    lng: -58.380000,
    thumbnail: "https://picsum.photos/400/300?random=2",
    description: "Instalaciones y arreglos eléctricos."
  },
  {
    id: "p3",
    name: "Limpieza Express",
    category: "limpieza",
    rating: 4.4,
    priceBase: 2800,
    lat: -34.607000,
    lng: -58.385000,
    thumbnail: "https://picsum.photos/400/300?random=3",
    description: "Limpieza profesional por hora."
  },
  {
    id: "p4",
    name: "Pintor García",
    category: "pintura",
    rating: 4.8,
    priceBase: 3900,
    lat: -34.605200,
    lng: -58.390000,
    thumbnail: "https://picsum.photos/400/300?random=4",
    description: "Pintura interior y exterior."
  },
  {
    id: "p5",
    name: "Gasista Pedro",
    category: "gasista",
    rating: 4.6,
    priceBase: 4500,
    lat: -34.608500,
    lng: -58.388000,
    thumbnail: "https://picsum.photos/400/300?random=5",
    description: "Instalaciones de gas certificadas."
  }
];


/* ---------- Helpers DOM ---------- */
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

/* ---------- Elementos principales ---------- */
const sideMenu = $('#sideMenu');
const overlay = $('#overlay');
const menuToggle = $('#menuToggle');
const closeMenu = $('#closeMenu');
const menuItems = $$('.side-menu-list li');
const views = $$('.view');
const splash = $('#splash');

/* Modales y componentes */
const registerModal = $('#registerModal');
const registerForm = $('#registerForm');
const detailModal = $('#detailModal');
const detailContent = $('#detailContent');
const reserveModal = $('#reserveModal');
const reserveForm = $('#reserveForm');
const providersListEl = $('#providersList');
const searchInput = $('#searchInput');
const searchBtn = $('#searchBtn');

/* Perfil */
const avatarFile = $('#avatarFile');
const avatarImg = $('#avatarImg');
const editAvatarBtn = $('#editAvatarBtn');
const profileForm = $('#profileForm');

/* Chats */
const chatListEl = $('#chatList');
const chatWindow = $('#chatWindow');
const chatMessages = $('#chatMessages');
const chatTitle = $('#chatTitle');
const msgInput = $('#msgInput');
const sendMsgBtn = $('#sendMsg');
const closeChatBtn = $('#closeChat');

/* Reserva helpers */
const costEstimateEl = $('#costEstimate');

/* Estado */
let clientCoords = null;
let clientAddress = null;
let clientMarker = null;
let map = null;
let markers = {}; // por provider id
let currentReserveProviderId = null;

/* ---------- MENÚ ---------- */
function toggleMenu(show) {
  sideMenu.classList.toggle('show', show);
  overlay.classList.toggle('show', show);
  sideMenu.setAttribute('aria-hidden', !show);
  overlay.setAttribute('aria-hidden', !show);
}
menuToggle.addEventListener('click', () => toggleMenu(true));
closeMenu.addEventListener('click', () => toggleMenu(false));
overlay.addEventListener('click', () => toggleMenu(false));

menuItems.forEach(item => {
  item.addEventListener('click', () => {
    const view = item.dataset.view;
    showView(view);
  });
});

/* ---------- VISTAS SPA ---------- */
function showView(name) {
  views.forEach(v => {
    const is = v.dataset.viewname === name;
    v.classList.toggle('active', is);
    v.setAttribute('aria-hidden', !is);
  });
  toggleMenu(false);
}

/* atajo botones de header */
$('#profileBtn').addEventListener('click', () => showView('perfil'));

/* ---------- SPLASH HIDE ---------- */
window.addEventListener('load', () => {
  setTimeout(() => {
    splash.style.display = 'none';
    splash.setAttribute('aria-hidden', 'true');
  }, 2800);
});

/* ---------- MAPA y GEOLOCALIZACIÓN ---------- */
function initMap() {
  map = L.map('map', { zoomControl: true }).setView([-34.6037, -58.3816], 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  // intentar obtener geolocalización del cliente
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async pos => {
      clientCoords = [pos.coords.latitude, pos.coords.longitude];
      clientAddress = await reverseGeocode(clientCoords[0], clientCoords[1]);
      addClientMarker(clientCoords);
      applyFilters(); // actualizar proximidad si hace falta
    }, () => {
      // no permitido o error: dejar centro por defecto
      clientCoords = null;
    });
  }
  renderProviders(providersData);
}

/* Añadir marcador cliente draggable */
function addClientMarker([lat, lng]) {
  if (clientMarker) clientMarker.remove();
  clientMarker = L.marker([lat, lng], { draggable: true }).addTo(map)
    .bindPopup(`Tu ubicación: ${clientAddress || 'Sin dirección'}`).openPopup();
  clientMarker.on('dragend', async e => {
    const p = e.target.getLatLng();
    clientCoords = [p.lat, p.lng];
    clientAddress = await reverseGeocode(p.lat, p.lng);
    clientMarker.setPopupContent(`Tu ubicación: ${clientAddress || 'Sin dirección'}`).openPopup();
    applyFilters();
  });
  map.setView([lat, lng], 14);
}

/* Reverse geocoding con Nominatim */
async function reverseGeocode(lat, lon) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
    const data = await res.json();
    return data.display_name || '';
  } catch (e) {
    return '';
  }
}

/* ---------- PROVEEDORES: render & mapa ---------- */
function clearMarkers() {
  Object.values(markers).forEach(m => map.removeLayer(m));
  markers = {};
}

function renderProviders(list) {
  // mapa + lista
  clearMarkers();
  providersListEl.innerHTML = '';
  if (!list.length) {
    providersListEl.innerHTML = `<div class="card">No se encontraron prestadores.</div>`;
    return;
  }

  list.forEach(p => {
    // tarjeta
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div style="display:flex;gap:10px;align-items:center">
        <img src="${p.thumbnail}" alt="${p.name}" style="width:64px;height:64px;border-radius:10px;object-fit:cover" />
        <div style="flex:1">
          <h4 style="margin:0">${p.name}</h4>
          <div style="color:#666;font-size:.9rem">${p.category} • ⭐ ${p.rating} • Desde $${p.priceBase}</div>
          <div style="margin-top:6px;color:#444;font-size:.9rem">${p.description}</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">
        <button class="btn-outline" data-action="ver" data-id="${p.id}">Ver</button>
        <button class="btn-primary" data-action="reservar" data-id="${p.id}">Reservar</button>
      </div>`;

    providersListEl.appendChild(card);

    // marker
    const color = p.category === 'plomeria' ? '#1fa67a' : p.category === 'electricidad' ? '#6a4fb0' : '#ffa94d';
    const icon = L.divIcon({ html: `<div style="background:${color};width:14px;height:14px;border-radius:50%"></div>`, className: '' });
    const m = L.marker([p.lat, p.lng], { icon }).addTo(map);
    m.bindPopup(`<strong>${p.name}</strong><br>${p.description}<br><em>Desde $${p.priceBase}</em><br><button onclick="window.openDetailFromMap('${p.id}')">Ver detalle</button>`);
    markers[p.id] = m;
  });
}

/* Exponer para popups (evitar errores scoping) */
window.openDetailFromMap = function (id) { openDetail(id); };

/* ---------- BÚSQUEDA, FILTROS y ORDENAMIENTO ---------- */
function applyFilters() {
  const term = searchInput.value.trim().toLowerCase();
  let filtered = providersData.slice();

  // búsqueda por término
  if (term) {
    filtered = filtered.filter(p => (p.name + ' ' + p.description + ' ' + p.category).toLowerCase().includes(term));
  }

  // opción: filtrar por proximidad si clientCoords disponible (5km)
  if (clientCoords) {
    const R = 6371; // km
    filtered = filtered.filter(p => {
      const dLat = (p.lat - clientCoords[0]) * Math.PI / 180;
      const dLon = (p.lng - clientCoords[1]) * Math.PI / 180;
      const a = Math.sin(dLat/2)**2 + Math.cos(clientCoords[0]*Math.PI/180)*Math.cos(p.lat*Math.PI/180)*Math.sin(dLon/2)**2;
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      const dist = R * c;
      return dist <= 50; // limite generoso (50km) — ajustalo si querés 5km
    });
  }

  renderProviders(filtered);
}

/* eventos búsqueda */
searchBtn.addEventListener('click', applyFilters);
searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') applyFilters(); });

/* servicios destacados (click por categoría) */
document.getElementById('featuredServices').addEventListener('click', e => {
  const card = e.target.closest('.serv-card');
  if (!card) return;
  const cat = card.dataset.category;
  searchInput.value = cat;
  applyFilters();
});

/* ---------- MODALES: abrir/cerrar (delegación) ---------- */
document.addEventListener('click', e => {
  const actionBtn = e.target.closest('[data-action]');
  if (actionBtn) {
    const act = actionBtn.dataset.action;
    const id = actionBtn.dataset.id;
    if (act === 'ver') openDetail(id);
    if (act === 'reservar') openReserve(id);
  }
});

$$('.close-modal').forEach(btn => btn.addEventListener('click', e => {
  const closeId = btn.dataset.close;
  if (closeId) toggleModal(`#${closeId}`, false);
}));

/* util modal toggle */
function toggleModal(selector, show = true) {
  const el = typeof selector === 'string' ? document.querySelector(selector) : selector;
  if (!el) return;
  el.classList.toggle('hidden', !show);
  el.setAttribute('aria-hidden', String(!show));
}

/* Abrir registro desde menú */
$('#openRegister').addEventListener('click', () => {
  toggleModal(registerModal, true);
  toggleMenu(false);
});

/* Mostrar / ocultar campos prestador */
$('#regType').addEventListener('change', e => {
  $('#prestadorFields').style.display = e.target.value === 'prestador' ? 'block' : 'none';
});

/* Registro submit (simulado) */
registerForm.addEventListener('submit', e => {
  e.preventDefault();
  alert('Registro simulado. Datos recibidos.');
  toggleModal(registerModal, false);
});

/* ---------- DETALLE PRESTADOR ---------- */
function openDetail(id) {
  const p = providersData.find(x => x.id === id);
  if (!p) return;
  detailContent.innerHTML = `
    <button class="close-modal" data-close="detailModal" aria-label="Cerrar"><i class="fa fa-times"></i></button>
    <div style="display:flex;gap:12px;align-items:center">
      <img src="${p.thumbnail}" style="width:96px;height:96px;border-radius:12px;object-fit:cover" alt="${p.name}"/>
      <div style="flex:1">
        <h3 style="margin:0">${p.name}</h3>
        <div style="color:#666">⭐ ${p.rating} • ${p.category}</div>
        <div style="margin-top:8px;color:#444">${p.description}</div>
        <div style="margin-top:8px;color:#666">Certificaciones: ${p.certifications && p.certifications.length ? p.certifications.join(', ') : 'No registra'}</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
      <button class="btn-outline" onclick="openChatWith('${p.id}')">Contactar</button>
      <button class="btn-primary" onclick="openReserve('${p.id}')">Reservar</button>
    </div>`;
  toggleModal(detailModal, true);
  
}

// Cerrar modal detalle haciendo click fuera del contenido
detailModal.addEventListener('click', (e) => {
  if (e.target === detailModal) {
    toggleModal(detailModal, false);
  }
});

// Delegar click para cerrar modales en botones con clase close-modal (para botones dinámicos)
document.addEventListener('click', e => {
  const closeBtn = e.target.closest('.close-modal');
  if (closeBtn) {
    const closeId = closeBtn.dataset.close;
    if (closeId) toggleModal(`#${closeId}`, false);
  }
});

/* ---------- RESERVA ---------- */
function openReserve(id) {
  const p = providersData.find(x => x.id === id);
  if (!p) return;
  currentReserveProviderId = id;
  $('#resProvider').value = p.name;
  $('#reserveTitle').textContent = `Reservar a ${p.name}`;
  $('#costEstimate').textContent = `$${p.priceBase}`;
  toggleModal(reserveModal, true);
}

$('#resUrgency').addEventListener('change', updateEstimate);
$('#resBudget').addEventListener('input', updateEstimate);

function updateEstimate() {
  const id = currentReserveProviderId;
  if (!id) return;
  const p = providersData.find(x => x.id === id);
  let cost = p.priceBase;
  if ($('#resUrgency').value === 'urgente') cost = Math.round(cost * 1.5);
  const budget = parseFloat($('#resBudget').value);
  if (budget && budget < cost) cost = budget;
  $('#costEstimate').textContent = `$${cost}`;
}

reserveForm.addEventListener('submit', e => {
  e.preventDefault();
  const id = currentReserveProviderId;
  const p = providersData.find(x => x.id === id);
  const dt = $('#resDatetime').value;
  const urgency = $('#resUrgency').value;
  const costText = $('#costEstimate').textContent;
  const location = clientAddress || (clientCoords ? `${clientCoords[0].toFixed(5)}, ${clientCoords[1].toFixed(5)}` : 'Sin ubicación');
  // Simular guardar órden
  addOrder({ providerId: id, providerName: p.name, datetime: dt, urgency, cost: costText, location, status: 'Pendiente' });
  alert(`Reserva confirmada (simulada)\nPrestador: ${p.name}\nFecha: ${dt}\nUrge: ${urgency}\nCosto: ${costText}\nUbicación: ${location}`);
  toggleModal(reserveModal, false);
});

/* ---------- GESTIÓN DE PEDIDOS (simulado) ---------- */
const orders = [];
function addOrder(order) {
  orders.push(order);
  renderOrders();
}
function renderOrders() {
  const el = $('#ordersList');
  el.innerHTML = '';
  if (!orders.length) { el.innerHTML = '<div class="pedido-card">No tenés pedidos.</div>'; return; }
  orders.forEach(o => {
    const div = document.createElement('div');
    div.className = 'pedido-card';
    div.innerHTML = `<h4>${o.providerName}</h4><p>${o.datetime}</p><p>Estado: ${o.status}</p>`;
    el.appendChild(div);
  });
}

/* ---------- CHATS (por servicio/solicitud) ---------- */
// Modificar openChat para ocultar la lista y mostrar la ventana del chat correctamente
function openChat(id) {
  const chat = chatDataStore[id];
  if (!chat) return;
  chatTitle.textContent = chat.title;
  renderChatMessages(chat);
  chatWindow.classList.add('show');
  chatListEl.style.display = 'none';      // ocultar lista de chats
  chatWindow.style.display = 'flex';      // mostrar ventana de chat (ajustar según CSS)
  msgInput.focus();
  currentChatId = id;
}

// Modificar el cierre del chat para mostrar la lista otra vez y ocultar ventana chat
closeChatBtn.addEventListener('click', () => {
  chatWindow.classList.remove('show');
  chatListEl.style.display = 'block';     // mostrar lista de chats
  chatWindow.style.display = 'none';      // ocultar ventana de chat
  currentChatId = null;
});

// En sendMessage, asegurate que el scroll quede abajo luego de enviar mensaje
function sendMessage() {
  if (!currentChatId) return;
  const text = msgInput.value.trim();
  if (!text) return;
  const chat = chatDataStore[currentChatId];
  chat.messages.push({ from: 'cliente', text });
  renderChatMessages(chat);
  msgInput.value = '';
  chatMessages.scrollTop = chatMessages.scrollHeight;  // scroll al final
}

let currentChatId = null;

const chatDataStore = {
  1: {
    id: 1,
    title: 'Plomería - Plomero Alvarez',
    providerId: 'p1',
    messages: [
      { from: 'prestador', text: 'Hola, voy en camino.' },
      { from: 'cliente', text: 'Perfecto, te espero.' }
    ]
  },
  2: {
    id: 2,
    title: 'Electricidad - ElectroPro SRL',
    providerId: 'p2',
    messages: [
      { from: 'prestador', text: 'Envié el presupuesto.' },
      { from: 'cliente', text: 'Gracias, lo reviso.' }
    ]
  },
  3: {
    id: 3,
    title: 'Limpieza - Limpieza Express',
    providerId: 'p3',
    messages: [
      { from: 'cliente', text: '¿Confirmás para mañana 10?' }
    ]
  }
};

function renderChatList() {
  chatListEl.innerHTML = '';
  Object.values(chatDataStore).forEach(chat => {
    const card = document.createElement('div');
    card.className = 'chat-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Chat con ${chat.title}`);
    card.innerHTML = `
      <div><strong>${chat.title}</strong></div>
      <div style="font-size:0.9rem;color:#555;">
        ${chat.messages.length ? chat.messages[chat.messages.length -1].text : 'Sin mensajes'}
      </div>`;
    card.addEventListener('click', () => openChat(chat.id));
    card.addEventListener('keydown', e => {
      if(e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openChat(chat.id);
      }
    });
    chatListEl.appendChild(card);
  });
}

function openChat(id) {
  const chat = chatDataStore[id];
  if (!chat) return;
  chatTitle.textContent = chat.title;
  chatMessages.innerHTML = '';
  chat.messages.forEach(m => {
    const div = document.createElement('div');
    div.className = m.from === 'cliente' ? 'chat-msg chat-msg-cliente' : 'chat-msg chat-msg-prestador';
    div.textContent = m.text;
    chatMessages.appendChild(div);
  });
  chatWindow.classList.add('show');
  msgInput.focus();
  currentChatId = id;
}



sendMsgBtn.addEventListener('click', sendMessage);
msgInput.addEventListener('keydown', e => {
  if(e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

function sendMessage() {
  if (!currentChatId) return;
  const text = msgInput.value.trim();
  if (!text) return;
  const chat = chatDataStore[currentChatId];
  chat.messages.push({ from: 'cliente', text });
  renderChatMessages(chat);
  msgInput.value = '';
}

function renderChatMessages(chat) {
  chatMessages.innerHTML = '';
  chat.messages.forEach(m => {
    const div = document.createElement('div');
    div.className = m.from === 'cliente' ? 'chat-msg chat-msg-cliente' : 'chat-msg chat-msg-prestador';
    div.textContent = m.text;
    chatMessages.appendChild(div);
  });
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

closeChatBtn.addEventListener('click', () => {
  chatWindow.classList.remove('show');
  currentChatId = null;
});

/* ---------- PERFIL ---------- */

avatarFile.addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    avatarImg.src = e.target.result;
  };
  reader.readAsDataURL(file);
});

profileForm.addEventListener('submit', e => {
  e.preventDefault();
  alert('Perfil actualizado (simulado)');
});

/* ---------- BOTONES DE FILTROS AVANZADOS ---------- */

/* Botón para mostrar todos los rubros */
const btnTodosRubros = $('#btnTodosRubros');
btnTodosRubros.addEventListener('click', () => {
  searchInput.value = '';
  applyFilters();
});

const btnAtencionCliente = document.getElementById('btnAtencionCliente');

btnAtencionCliente.addEventListener('click', () => {
  const id = 'atencionCliente'; // id especial para este chat

  if (!chatDataStore[id]) {
    chatDataStore[id] = {
      id,
      title: 'Atención al Cliente',
      providerId: null,
      messages: [
        { from: 'prestador', text: 'Hola! ¿En qué podemos ayudarte?' }
      ]
    };
  }

  openChat(id);
});


/* ---------- INICIALIZACIÓN ---------- */
function init() {
  initMap();
  renderChatList();
  renderOrders();
  showView('inicio');

  // Listener fijo para "Mostrar todos los rubros" (mejora que pediste)
  // Ya agregado arriba, pero lo dejamos aquí también para contexto
  // btnTodosRubros.addEventListener('click', () => {
  //   searchInput.value = '';
  //   applyFilters();
  // });
}

init();
