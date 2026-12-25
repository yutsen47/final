
let cardIndex = 0;

// 建立單一商品卡片

function buildCard(p) {

    const card = document.createElement('div');

    card.className = 'card';
    card.id = `product-${p.id}`;

    card.style.animationDelay = `${cardIndex * 0.05}s`;
    cardIndex++;

    card.innerHTML = `
        <a href="product.html?id=${p.id}" class="card-img-link">
            <div class="card-img">
                <img src="${p.img}" alt="${p.name}" loading="lazy">
            </div>
        </a>

        <div class="card-body">
            <div class="card-name">${p.name}</div>

            <div class="card-footer">
                <span class="price">${p.price}</span>

                <button class="add-cart-btn"
                    data-id="${p.id}"
                    data-name="${p.name}"
                    data-price="${p.price}"
                    data-img="${p.img}">
                    加入
                </button>
            </div>
        </div>
    `;

    return card;
}


// 將資料庫商品放進對應分類
function organizeProducts(apiProducts) {

    CATEGORIES.forEach(cat => {

        cat.subs.forEach(sub => {

            // 找出屬於目前分類及子分類的商品
            const matchedProducts = apiProducts.filter(p =>
                p.category === cat.name &&
                p.subcategory === sub.name
            );

            // 將資料庫資料轉換成原本前端使用的格式
            sub.products = matchedProducts.map(p => ({
                id: p.id,
                img: p.image,
                name: p.name,
                price: `NT$ ${Number(p.price).toLocaleString('en-US')}`,
                stock: p.stock,
                description: p.description
            }));

        });

    });

}

// 顯示所有商品分類
function renderAll() {

    const container = document.getElementById('product-sections');

    // 清空原本內容，避免重複產生
    container.innerHTML = '';

    CATEGORIES.forEach(cat => {

        const section = document.createElement('section');
        section.className = 'category-section';
        section.id = `cat-${cat.id}`;

        const catTitle = document.createElement('h2');
        catTitle.className = 'category-title';
        catTitle.textContent = cat.name;

        section.appendChild(catTitle);

        cat.subs.forEach(sub => {

            const subDiv = document.createElement('div');
            subDiv.className = 'subcategory';
            subDiv.id = `sub-${cat.id}-${sub.id}`;

            const subTitle = document.createElement('h3');
            subTitle.className = 'subcategory-title';
            subTitle.textContent = sub.name;

            subDiv.appendChild(subTitle);

            const grid = document.createElement('div');
            grid.className = 'product-grid';

            sub.products.forEach(p => {
                grid.appendChild(buildCard(p));
            });

            subDiv.appendChild(grid);
            section.appendChild(subDiv);

        });

        container.appendChild(section);

    });

}

// 從 JSP API 載入商品
async function initShop() {

    const container = document.getElementById('product-sections');

    try {

        const response = await fetch('products_api.jsp');

        if (!response.ok) {
            throw new Error(`HTTP 錯誤：${response.status}`);
        }

        const apiProducts = await response.json();

        // 將資料庫商品分類
        organizeProducts(apiProducts);

        // 顯示商品
        renderAll();

        console.log('商品資料載入成功！');
        console.log('商品總數：', apiProducts.length);

        // 商品載入完成後，再處理網址錨點
        if (location.hash) {

            const el = document.querySelector(location.hash);

            if (el) {
                setTimeout(() => {
                    el.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                }, 100);
            }

        }

    } catch (error) {

        console.error('商品資料載入失敗：', error);

        container.innerHTML = `
            <p>商品資料載入失敗，請稍後再試。</p>
        `;

    }

}

// 導覽列點擊事件
document.querySelector('nav').addEventListener('click', e => {

    const subItem = e.target.closest('li[data-sub-id]');

    if (subItem) {

        const catItem = subItem.closest('li[data-cat-id]');

        const catId = catItem.dataset.catId;
        const subId = subItem.dataset.subId;

        window.location.href = `shop.html#sub-${catId}-${subId}`;

        return;
    }

    const catItem = e.target.closest('li[data-cat-id]');

    if (catItem) {

        window.location.href = `shop.html#cat-${catItem.dataset.catId}`;

    }

});

// 開始載入商品
initShop();
