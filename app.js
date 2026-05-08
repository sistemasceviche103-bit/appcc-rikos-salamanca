/* ============================
   PDF Flipbook — app.js
   ============================ */

pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let pages       = [];
let totalPages  = 0;
let spread      = 0;
let isAnimating = false;

// DOM refs
const fileInput     = document.getElementById('fileInput');
const uploadZone    = document.getElementById('uploadZone');
const bookWrapper   = document.getElementById('bookWrapper');
const bookContainer = document.getElementById('bookContainer');
const loadingBar    = document.getElementById('loadingBar');
const barFill       = document.getElementById('barFill');
const loadingText   = document.getElementById('loadingText');
const headerTitle   = document.getElementById('headerTitle');
const controls      = document.getElementById('controls');

// Nodos del libro (creados dinámicamente)
let book, pageLeft, pageRight, flipLayer, flipFront, flipBack,
    flipFrontShadow, flipBackShadow, castShadowRight, castShadowLeft;

// ---- Construir DOM del libro ----
function buildBookDOM() {
  bookContainer.innerHTML = '';

  book = document.createElement('div');
  book.id = 'book';
  book.className = 'book cover-mode';

  pageLeft  = el('div', 'page-left');
  pageRight = el('div', 'page-right');

  // Sombras proyectadas (sobre páginas estáticas)
  castShadowRight = el('div', 'flip-cast-shadow on-right');
  castShadowLeft  = el('div', 'flip-cast-shadow on-left');
  pageRight.appendChild(castShadowRight);
  pageLeft.appendChild(castShadowLeft);

  // Capa animada
  flipLayer = el('div', 'flip-layer');
  flipFront = el('div', 'flip-front');
  flipBack  = el('div', 'flip-back');
  flipFrontShadow = el('div', 'flip-front-shadow');
  flipBackShadow  = el('div', 'flip-back-shadow');
  flipFront.appendChild(flipFrontShadow);
  flipBack.appendChild(flipBackShadow);
  flipLayer.appendChild(flipFront);
  flipLayer.appendChild(flipBack);

  book.appendChild(pageLeft);
  book.appendChild(pageRight);
  book.appendChild(flipLayer);
  bookContainer.appendChild(book);
}

function el(tag, cls) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
}

function cloneCanvas(src) {
  if (!src) return null;
  const d = document.createElement('canvas');
  d.width = src.width; d.height = src.height;
  d.getContext('2d').drawImage(src, 0, 0);
  return d;
}

// ---- Mostrar spread ----
function renderSpread() {
  const leftIdx  = spread === 0 ? -1 : 2 * spread - 1;
  const rightIdx = 2 * spread;

  // Izquierda
  pageLeft.innerHTML = '';
  pageLeft.appendChild(castShadowLeft); // re-añadir sombra
  if (leftIdx >= 0 && leftIdx < totalPages) {
    pageLeft.insertBefore(cloneCanvas(pages[leftIdx]), castShadowLeft);
  } else {
    pageLeft.insertBefore(el('div', 'page-empty'), castShadowLeft);
  }

  // Derecha
  pageRight.innerHTML = '';
  pageRight.appendChild(castShadowRight);
  if (rightIdx < totalPages) {
    pageRight.insertBefore(cloneCanvas(pages[rightIdx]), castShadowRight);
  } else {
    pageRight.insertBefore(el('div', 'page-empty'), castShadowRight);
  }

  // Modo portada
  if (spread === 0) {
    book.classList.add('cover-mode');
  } else {
    book.classList.remove('cover-mode');
  }
}

// ---- FLIP ADELANTE ----
function flipForward() {
  if (isAnimating) return;
  const maxSpread = Math.ceil((totalPages - 1) / 2);
  if (spread >= maxSpread) return;
  isAnimating = true;

  const outIdx = 2 * spread;       // página derecha que sale
  const inIdx  = 2 * spread + 1;   // página que entra por la izquierda (flip-back)

  // Preparar caras
  flipFront.innerHTML = ''; flipFront.appendChild(flipFrontShadow);
  if (outIdx < totalPages) flipFront.insertBefore(cloneCanvas(pages[outIdx]), flipFrontShadow);

  flipBack.innerHTML = ''; flipBack.appendChild(flipBackShadow);
  if (inIdx < totalPages) flipBack.insertBefore(cloneCanvas(pages[inIdx]), flipBackShadow);

  // Posición inicial: derecha, sin rotar
  flipLayer.style.transition = 'none';
  flipLayer.style.transform  = 'rotateY(0deg)';
  flipLayer.style.left       = '50%';
  flipLayer.classList.add('active');

  // Ocultar página derecha estática
  pageRight.querySelector('canvas, .page-empty') &&
    (pageRight.querySelector('canvas, .page-empty').style.opacity = '0');
  castShadowRight.classList.add('visible');

  // Forzar reflow
  flipLayer.getBoundingClientRect();

  // Animar: curva en tres fases con keyframes manuales
  animateFlip(
    flipLayer,
    [
      { transform: 'rotateY(0deg)',    offset: 0 },
      { transform: 'rotateY(-90deg)', offset: 0.45 },
      { transform: 'rotateY(-180deg)',offset: 1 }
    ],
    680,
    () => {
      // Al terminar
      spread++;
      renderSpread();
      flipLayer.classList.remove('active');
      flipLayer.style.transform = 'rotateY(0deg)';
      castShadowRight.classList.remove('visible');
      castShadowLeft.classList.remove('visible');
      updateControls();
      isAnimating = false;
    }
  );

  // Sombra sobre página izquierda aparece a mitad del giro
  setTimeout(() => castShadowLeft.classList.add('visible'), 300);
}

// ---- FLIP ATRÁS ----
function flipBackward() {
  if (isAnimating || spread <= 0) return;
  isAnimating = true;

  const inIdx  = 2 * (spread - 1);     // página que volverá a la derecha (flip-front)
  const outIdx = 2 * spread - 1;       // página izquierda actual (flip-back)

  flipFront.innerHTML = ''; flipFront.appendChild(flipFrontShadow);
  if (inIdx < totalPages) flipFront.insertBefore(cloneCanvas(pages[inIdx]), flipFrontShadow);

  flipBack.innerHTML = ''; flipBack.appendChild(flipBackShadow);
  if (outIdx < totalPages) flipBack.insertBefore(cloneCanvas(pages[outIdx]), flipBackShadow);

  // Posición inicial: girada a -180° (izquierda)
  flipLayer.style.transition = 'none';
  flipLayer.style.transform  = 'rotateY(-180deg)';
  flipLayer.style.left       = '50%';
  flipLayer.classList.add('active');

  // Ocultar izquierda estática
  const leftContent = pageLeft.querySelector('canvas, .page-empty');
  if (leftContent) leftContent.style.opacity = '0';
  castShadowLeft.classList.add('visible');

  flipLayer.getBoundingClientRect();

  animateFlip(
    flipLayer,
    [
      { transform: 'rotateY(-180deg)', offset: 0 },
      { transform: 'rotateY(-90deg)', offset: 0.55 },
      { transform: 'rotateY(0deg)',   offset: 1 }
    ],
    680,
    () => {
      spread--;
      renderSpread();
      flipLayer.classList.remove('active');
      flipLayer.style.transform = 'rotateY(0deg)';
      castShadowRight.classList.remove('visible');
      castShadowLeft.classList.remove('visible');
      updateControls();
      isAnimating = false;
    }
  );

  setTimeout(() => castShadowRight.classList.add('visible'), 300);
}

// ---- Animación con Web Animations API para curva más natural ----
function animateFlip(element, keyframes, duration, onDone) {
  const anim = element.animate(keyframes, {
    duration,
    easing: 'cubic-bezier(0.4, 0.0, 0.2, 1)',
    fill: 'forwards'
  });
  anim.onfinish = () => {
    element.style.transform = keyframes[keyframes.length - 1].transform;
    anim.cancel();
    onDone();
  };
}

// ---- Controles ----
function flipPage(dir) {
  if (dir ===  1) flipForward();
  if (dir === -1) flipBackward();
}

function updateControls() {
  const maxSpread = Math.ceil((totalPages - 1) / 2);
  document.getElementById('prevBtn').disabled = spread <= 0;
  document.getElementById('nextBtn').disabled = spread >= maxSpread;

  const leftIdx  = spread === 0 ? -1 : 2 * spread - 1;
  const rightIdx = 2 * spread;
  let label;
  if (spread === 0) {
    label = `1 / ${totalPages}`;
  } else {
    const l = leftIdx + 1;
    const r = Math.min(rightIdx + 1, totalPages);
    label = l === r ? `${l} / ${totalPages}` : `${l}-${r} / ${totalPages}`;
  }
  document.getElementById('pageIndicator').textContent = label;
}

// ---- Carga ----
async function loadPDFFromURL(url, title) {
  if (title) headerTitle.textContent = title;
  await prepareLoad();
  const pdf = await pdfjsLib.getDocument(url).promise;
  await renderAll(pdf);
}

async function loadPDF(file) {
  await prepareLoad();
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  await renderAll(pdf);
}

async function prepareLoad() {
  uploadZone.style.display   = 'none';
  bookWrapper.style.display  = 'none';
  controls.style.display     = 'none';
  loadingBar.style.display   = 'block';
  pages = []; spread = 0; isAnimating = false;
  buildBookDOM();
}

async function renderAll(pdf) {
  totalPages = pdf.numPages;
  for (let i = 1; i <= totalPages; i++) {
    loadingText.textContent = `Renderizando página ${i} de ${totalPages}...`;
    barFill.style.width = ((i / totalPages) * 100) + '%';
    const pdfPage  = await pdf.getPage(i);
    const viewport = pdfPage.getViewport({ scale: 1.5 });
    const canvas   = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    await pdfPage.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    pages.push(canvas);
  }
  loadingBar.style.display  = 'none';
  bookWrapper.style.display = 'flex';
  controls.style.display    = 'flex';
  renderSpread();
  updateControls();
}

// ---- Eventos ----
window.addEventListener('load', () => {
  loadPDFFromURL('Rikos_salamanca.pdf', 'Rikos Salamanca — A.P.P.C.C.');
});

fileInput.addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) { headerTitle.textContent = f.name.replace(/\.pdf$/i, ''); loadPDF(f); }
});

document.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') flipPage(1);
  if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')   flipPage(-1);
});
