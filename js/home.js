function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

function flatProducts() {
  return CATEGORIES.flatMap(cat =>
    cat.subs.flatMap(sub =>
      sub.products.map(p => ({ ...p, catId: cat.id, subId: sub.id }))
    )
  );
}


const CAROUSEL_INTERVAL = 4000;
const carouselProducts = shuffle(flatProducts()).slice(0, 3);
let current = 0;
let autoTimer = null;

function buildSlide(p, index) {
  const div = document.createElement('div');
  div.className = 'carousel-slide' + (index === 0 ? ' active' : '');
  div.innerHTML = `
    <div class="carousel-info">
        <p>${p.name}</p>
        <span>精選推薦</span>
        <p>${p.price}</p>

        <a href="product.html?id=${p.id}" class="btn-accent">
            立即購買
        </a>
    </div>
  `;
  return div;
}

function goTo(index) {
  const slides = document.querySelectorAll('.carousel-slide');
  const dots = document.querySelectorAll('.carousel-dot');

  if (slides.length === 0 || dots.length === 0) return;

  slides[current].classList.remove('active');
  dots[current].classList.remove('active');

  current = (index + carouselProducts.length) % carouselProducts.length;

  slides[current].classList.add('active');
  dots[current].classList.add('active');

  resetProgress();
}

function startAuto() {
  autoTimer = setInterval(() => goTo(current + 1), CAROUSEL_INTERVAL);
}
function stopAuto() { clearInterval(autoTimer); }

function resetProgress() {
  const bar = document.getElementById('carousel-progress');
  if (!bar) return;
  bar.classList.remove('running');
  void bar.offsetWidth;
  bar.classList.add('running');
  bar.style.animationDuration = `${CAROUSEL_INTERVAL}ms`;
}

function renderCarousel() {
  const track = document.getElementById('carousel-track');
  const dots  = document.getElementById('carousel-dots');
  carouselProducts.forEach((p, i) => {
    track.appendChild(buildSlide(p, i));
    const dot = document.createElement('button');
    dot.className = 'carousel-dot' + (i === 0 ? ' active' : '');
    dot.setAttribute('aria-label', `切換至第 ${i + 1} 張`);
    dot.addEventListener('click', () => { stopAuto(); goTo(i); startAuto(); });
    dots.appendChild(dot);
  });
  document.getElementById('carousel-prev').addEventListener('click', () => { stopAuto(); goTo(current - 1); startAuto(); });
  document.getElementById('carousel-next').addEventListener('click', () => { stopAuto(); goTo(current + 1); startAuto(); });
  const hero = document.getElementById('hero-carousel');
  function startAuto() {
    stopAuto();
    autoTimer = setInterval(() => goTo(current + 1), CAROUSEL_INTERVAL);
  }

  function stopAuto() {
    clearInterval(autoTimer);
    autoTimer = null;
  }
  resetProgress();
  startAuto();
}

function renderBestsellers() {
  const all  = flatProducts();
  const grid = document.getElementById('bestsellers-grid');
  BESTSELLER_IDS.forEach((id, i) => {
    const p = all.find(x => x.id === id);
    if (!p) return;
    const card = document.createElement('div');
    card.className = 'card';
    card.id = `product-${p.id}`;
    card.style.animationDelay = `${i * 0.07}s`;
    card.innerHTML = `
      <a href="product.html?id=${p.id}" class="card-img-link">
          <div class="card-img-wrap">
              <img src="${p.img}" alt="${p.name}" loading="lazy">
          </div>
      </a>

      <div class="card-body">
          <p class="card-name">${p.name}</p>
          <p class="card-price">${p.price}</p>

          <button
              class="add-cart-btn"
              data-id="${p.id}"
              data-name="${p.name}"
              data-price="${p.price}"
              data-img="${p.img}">
              加入購物車
          </button>
      </div>
    `;
    grid.appendChild(card);
  });
}


document.querySelector('nav').addEventListener('click', e => {
  const subItem = e.target.closest('.submenu li');
  if (subItem) {
    const catId = subItem.closest('.type > li').dataset.catId;
    window.location.href = `shop.html#sub-${catId}-${subItem.dataset.subId}`;
    return;
  }
  const navLabel = e.target.closest('.nav-label');
  if (navLabel) {
    window.location.href = `shop.html#cat-${navLabel.closest('.type > li').dataset.catId}`;
  }
});

renderCarousel();
renderBestsellers();
