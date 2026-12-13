(() => {
  const WISHLIST_KEY = 'vanya_wishlist_v1';
  const COLOR_HEX_MAP = {
    black: '#000000',
    white: '#f5f5f5',
    ivory: '#f5f5f5',
    cream: '#f5f5f5',
    beige: '#c9b99f',
    sand: '#c9b99f',
    tan: '#c9b99f',
    khaki: '#c9b99f',
    nude: '#c9b99f',
    brown: '#6e4e37',
    chocolate: '#6e4e37',
    camel: '#6e4e37',
    bronze: '#6e4e37',
    grey: '#8a8d91',
    gray: '#8a8d91',
    charcoal: '#8a8d91',
    silver: '#8a8d91',
    navy: '#1c355e',
    'dark blue': '#1c355e',
    blue: '#3a7ca5',
    'light blue': '#3a7ca5',
    denim: '#3a7ca5',
    teal: '#1f727c',
    'green-dark': '#1f727c',
    emerald: '#1f727c',
    olive: '#5e6b4f',
    'olive green': '#5e6b4f',
    green: '#5e6b4f',
    sage: '#5e6b4f',
    coral: '#ff8674',
    salmon: '#ff8674',
    red: '#9e2a2b',
    crimson: '#9e2a2b',
    burgundy: '#9e2a2b',
    maroon: '#9e2a2b',
    orange: '#d96b27',
    rust: '#d96b27',
    terracotta: '#d96b27',
    yellow: '#e3b53c',
    gold: '#e3b53c',
    mustard: '#e3b53c',
    pink: '#e2a3ad',
    rose: '#e2a3ad',
    blush: '#e2a3ad',
  };

  function isColorOptionName(name) {
    const clean = String(name || '').trim().toLowerCase();
    return clean === 'color' || clean === 'colour' || clean === 'колір';
  }

  function resolveSwatchHex(value) {
    return COLOR_HEX_MAP[String(value || '').trim().toLowerCase()] || '#1f727c';
  }

  function readWishlist() {
    try {
      const parsed = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeWishlist(items) {
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(items));
    } catch {
      /* ignore storage quota failures */
    }
    syncHeaderBadges(items.length);
    syncProductWishlistButtons(items);
  }

  function syncHeaderBadges(count) {
    document.querySelectorAll('[data-wishlist-count]').forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    });
  }

  function syncProductWishlistButtons(items) {
    const list = items || readWishlist();
    document.querySelectorAll('[data-wishlist-toggle]').forEach((btn) => {
      const pid = String(btn.dataset.productId || '');
      const vid = String(btn.dataset.variantId || '');
      const matched = list.some(
        (entry) => String(entry.id) === pid && (!vid || String(entry.selectedVariantId) === vid)
      );
      btn.setAttribute('aria-pressed', String(matched));
      btn.classList.toggle('is-in-wishlist', matched);
      const label = btn.querySelector('[data-wishlist-btn-label]');
      if (label) {
        label.textContent = matched ? 'ADDED TO WISHLIST' : 'ADD TO WISHLIST';
      }
    });
  }

  async function addToCartAjax(variantId, quantity = 1, triggerEl = null) {
    const cartDrawer = document.querySelector('cart-drawer') || document.querySelector('cart-notification');
    const sections = cartDrawer?.getSectionsToRender
      ? cartDrawer.getSectionsToRender().map((s) => s.id)
      : [];

    const payload = {
      items: [{ id: Number(variantId), quantity: Number(quantity) || 1 }],
    };
    if (sections.length > 0) {
      payload.sections = sections.join(',');
      payload.sections_url = window.location.pathname;
    }

    if (cartDrawer && triggerEl && typeof cartDrawer.setActiveElement === 'function') {
      cartDrawer.setActiveElement(triggerEl);
    }

    const res = await fetch(`${window.routes?.cart_add_url || '/cart/add'}.js`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok || data.status) {
      throw new Error(data.description || data.message || 'Unable to add item to cart');
    }

    if (typeof window.publish === 'function' && window.PUB_SUB_EVENTS?.cartUpdate) {
      window.publish(window.PUB_SUB_EVENTS.cartUpdate, {
        source: 'ei6-quick-add',
        productVariantId: variantId,
        cartData: data,
      });
    }

    if (cartDrawer && typeof cartDrawer.renderContents === 'function') {
      cartDrawer.classList.remove('is-empty');
      cartDrawer.renderContents(data);
    } else {
      window.location.href = window.routes?.cart_url || '/cart';
    }
    return data;
  }

  /* Toast notification for Wishlist add (5940:23815) */
  let toastTimer = null;
  function showWishlistToast(title, variantText) {
    const toast = document.getElementById('FigmaWishlistToast');
    if (!toast) return;
    const titleEl = toast.querySelector('[data-wl-toast-title]');
    const varEl = toast.querySelector('[data-wl-toast-variant]');
    if (titleEl) titleEl.textContent = title || '';
    if (varEl) varEl.textContent = variantText && variantText !== 'Default Title' ? variantText : '';
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 4500);
  }

  /* Wishlist Modal Controller */
  const WishlistUI = {
    modal: null,
    detailIndex: 0,
    init() {
      this.modal = document.getElementById('FigmaWishlistModal');
      if (!this.modal) return;

      this.gridView = this.modal.querySelector('[data-wl-grid-view]');
      this.gridEl = this.modal.querySelector('[data-wl-grid]');
      this.emptyEl = this.modal.querySelector('[data-wl-empty]');
      this.detailView = this.modal.querySelector('[data-wl-detail-view]');
      this.feedbackEl = this.modal.querySelector('[data-wl-feedback]');
      this.moreBtn = this.modal.querySelector('[data-wl-more-toggle]');
      this.moreMenu = this.modal.querySelector('[data-wl-more-menu]');

      this.modal.querySelectorAll('[data-wl-close]').forEach((el) => {
        el.addEventListener('click', () => this.close());
      });

      this.modal.querySelector('[data-wl-detail-back]')?.addEventListener('click', () => {
        this.showGridView();
      });

      this.modal.querySelector('[data-wl-detail-next]')?.addEventListener('click', () => {
        const items = readWishlist();
        if (items.length <= 1) return;
        this.detailIndex = (this.detailIndex + 1) % items.length;
        this.renderDetail(items, this.detailIndex);
      });

      this.modal.querySelector('[data-wl-share]')?.addEventListener('click', async () => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(window.location.href);
          }
          this.flashFeedback('Wishlist link copied to clipboard');
        } catch {
          this.flashFeedback('Share this page link to share your wishlist');
        }
      });

      this.moreBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = this.moreMenu.hidden;
        this.moreMenu.hidden = !isOpen;
        this.moreBtn.setAttribute('aria-expanded', String(isOpen));
      });

      this.modal.querySelector('[data-wl-clear]')?.addEventListener('click', () => {
        writeWishlist([]);
        this.moreMenu.hidden = true;
        this.moreBtn?.setAttribute('aria-expanded', 'false');
        this.renderGrid();
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.modal && !this.modal.hidden) {
          this.close();
        }
      });

      const toast = document.getElementById('FigmaWishlistToast');
      toast?.querySelector('[data-wl-toast-close]')?.addEventListener('click', () => {
        toast.hidden = true;
      });
      toast?.querySelector('[data-wl-toast-open]')?.addEventListener('click', () => {
        toast.hidden = true;
        this.open();
      });
    },

    flashFeedback(msg) {
      if (!this.feedbackEl) return;
      this.feedbackEl.textContent = msg;
      this.feedbackEl.hidden = false;
      setTimeout(() => {
        if (this.feedbackEl) this.feedbackEl.hidden = true;
      }, 2600);
    },

    open() {
      if (!this.modal) return;
      const openMenuDrawer = document.querySelector('#Details-menu-drawer-container[open]');
      if (openMenuDrawer) {
        openMenuDrawer.removeAttribute('open');
        openMenuDrawer.classList.remove('menu-opening');
        document.body.classList.remove('overflow-hidden-tablet');
      }
      this.showGridView();
      this.modal.hidden = false;
      document.body.classList.add('overflow-hidden');
    },

    close() {
      if (!this.modal) return;
      this.modal.hidden = true;
      if (this.moreMenu) this.moreMenu.hidden = true;
      document.body.classList.remove('overflow-hidden');
    },

    showGridView() {
      if (this.detailView) this.detailView.hidden = true;
      if (this.gridView) this.gridView.hidden = false;
      this.renderGrid();
    },

    renderGrid() {
      const items = readWishlist();
      if (!this.gridEl || !this.emptyEl) return;
      this.gridEl.innerHTML = '';

      if (items.length === 0) {
        this.emptyEl.hidden = false;
        this.gridEl.hidden = true;
        return;
      }

      this.emptyEl.hidden = true;
      this.gridEl.hidden = false;

      items.forEach((item, idx) => {
        const variant =
          item.variants?.find((v) => String(v.id) === String(item.selectedVariantId)) || item.variants?.[0];
        const imgUrl = variant?.image || item.featured_image || '';
        const priceText = variant?.price_formatted || item.price_formatted || '';
        const variantLabel = variant?.title && variant.title !== 'Default Title' ? variant.title : '';

        const card = document.createElement('article');
        card.className = 'figma-wl-card';
        card.innerHTML = `
          <div class="figma-wl-card__media">
            <button type="button" class="figma-wl-card__inspect" data-wl-inspect="${idx}" aria-label="View ${this.esc(item.title)}">
              ${imgUrl ? `<img src="${this.esc(imgUrl)}" alt="${this.esc(item.title)}" loading="lazy">` : ''}
            </button>
            <button type="button" class="figma-wl-card__remove" data-wl-remove="${idx}" aria-label="Remove ${this.esc(item.title)}">&times;</button>
          </div>
          <div class="figma-wl-card__body">
            <button type="button" class="figma-wl-card__title" data-wl-inspect="${idx}">${this.esc(item.title)}</button>
            ${variantLabel ? `<p class="figma-wl-card__variant">${this.esc(variantLabel)}</p>` : ''}
            <p class="figma-wl-card__price">${this.esc(priceText)}</p>
            <button type="button" class="figma-wl-card__atc button button--primary" data-wl-atc="${idx}" ${variant && !variant.available ? 'disabled' : ''}>
              ${variant && !variant.available ? 'SOLD OUT' : 'ADD TO CART'}
            </button>
          </div>
        `;
        this.gridEl.appendChild(card);
      });

      this.gridEl.querySelectorAll('[data-wl-remove]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = Number(btn.dataset.wlRemove);
          const next = readWishlist();
          next.splice(idx, 1);
          writeWishlist(next);
          this.renderGrid();
        });
      });

      this.gridEl.querySelectorAll('[data-wl-inspect]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.wlInspect);
          const itemsNow = readWishlist();
          if (!itemsNow[idx]) return;
          this.detailIndex = idx;
          this.gridView.hidden = true;
          this.detailView.hidden = false;
          this.renderDetail(itemsNow, idx);
        });
      });

      this.gridEl.querySelectorAll('[data-wl-atc]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.wlAtc);
          const itemsNow = readWishlist();
          const item = itemsNow[idx];
          if (!item) return;
          const variant =
            item.variants?.find((v) => String(v.id) === String(item.selectedVariantId)) || item.variants?.[0];
          if (!variant) return;
          btn.disabled = true;
          btn.textContent = 'ADDING...';
          try {
            await addToCartAjax(variant.id, 1, btn);
            this.close();
          } catch (err) {
            this.flashFeedback(err.message);
            btn.disabled = false;
            btn.textContent = 'ADD TO CART';
          }
        });
      });
    },

    renderDetail(items, idx) {
      const item = items[idx];
      if (!item || !this.detailView) return;

      let activeVariant =
        item.variants?.find((v) => String(v.id) === String(item.selectedVariantId)) || item.variants?.[0];

      const imgEl = this.detailView.querySelector('[data-wl-detail-img]');
      const thumbsEl = this.detailView.querySelector('[data-wl-detail-thumbs]');
      const titleEl = this.detailView.querySelector('[data-wl-detail-title]');
      const subEl = this.detailView.querySelector('[data-wl-detail-subtitle]');
      const skuEl = this.detailView.querySelector('[data-wl-detail-sku]');
      const priceEl = this.detailView.querySelector('[data-wl-detail-price]');
      const optionsEl = this.detailView.querySelector('[data-wl-detail-options]');
      const atcBtn = this.detailView.querySelector('[data-wl-detail-atc]');
      const linkEl = this.detailView.querySelector('[data-wl-detail-link]');
      const dotsEl = this.detailView.querySelector('[data-wl-detail-dots]');

      const updateDisplayedVariant = (v) => {
        activeVariant = v;
        if (v) {
          item.selectedVariantId = v.id;
          const list = readWishlist();
          if (list[idx]) {
            list[idx].selectedVariantId = v.id;
            writeWishlist(list);
          }
        }
        const imgSrc = v?.image || item.featured_image || '';
        if (imgEl && imgSrc) {
          imgEl.src = imgSrc;
          imgEl.alt = item.title || '';
        }
        if (skuEl) skuEl.textContent = v?.sku || '';
        if (priceEl) priceEl.textContent = v?.price_formatted || item.price_formatted || '';
        if (atcBtn) {
          atcBtn.disabled = !v || !v.available;
          atcBtn.textContent = !v ? 'UNAVAILABLE' : v.available ? 'ADD TO CART' : 'SOLD OUT';
        }
        if (linkEl) {
          linkEl.href = v ? `${item.url}?variant=${v.id}` : item.url;
        }
      };

      if (titleEl) titleEl.textContent = item.title || '';
      if (subEl) subEl.textContent = item.type || item.vendor || '';

      if (thumbsEl) {
        thumbsEl.innerHTML = '';
        const galleryUrls = item.media?.length ? item.media : [activeVariant?.image || item.featured_image].filter(Boolean);
        galleryUrls.slice(0, 5).forEach((url, tIdx) => {
          const tBtn = document.createElement('button');
          tBtn.type = 'button';
          tBtn.className = `figma-wl-detail__thumb${tIdx === 0 ? ' is-active' : ''}`;
          tBtn.innerHTML = `<img src="${this.esc(url)}" alt="">`;
          tBtn.addEventListener('click', () => {
            if (imgEl) imgEl.src = url;
            thumbsEl.querySelectorAll('.figma-wl-detail__thumb').forEach((b) => b.classList.remove('is-active'));
            tBtn.classList.add('is-active');
          });
          thumbsEl.appendChild(tBtn);
        });
      }

      if (optionsEl) {
        optionsEl.innerHTML = '';
        const optionNames = (item.options || []).filter((opt) => opt !== 'Title');
        if (optionNames.length > 0 && item.variants?.length > 1) {
          const selectedValues = [...(activeVariant?.options || [])];
          optionNames.forEach((optName, optIdx) => {
            const values = [...new Set(item.variants.map((v) => v.options[optIdx]).filter(Boolean))];
            const field = document.createElement('div');
            field.className = 'figma-wl-detail__field';
            const currentVal = selectedValues[optIdx] || values[0] || '';
            field.innerHTML = `
              <span class="figma-wl-detail__label">${this.esc(optName)}</span>
              <details class="figma-wl-dropdown">
                <summary class="figma-wl-dropdown__trigger" aria-label="${this.esc(optName)}">
                  <span data-wl-dropdown-val>${this.esc(currentVal)}</span>
                  <svg width="12" height="7" viewBox="0 0 12 7" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M1 1L6 6L11 1" />
                  </svg>
                </summary>
                <ul class="figma-wl-dropdown__menu list-unstyled" role="listbox">
                  ${values
                    .map(
                      (val) =>
                        `<li><button type="button" class="figma-wl-dropdown__opt${val === currentVal ? ' is-selected' : ''}" data-wl-opt-val="${this.esc(val)}" role="option" aria-selected="${val === currentVal ? 'true' : 'false'}">${this.esc(val)}</button></li>`
                    )
                    .join('')}
                </ul>
              </details>
            `;
            const detailsEl = field.querySelector('details');
            const valSpan = field.querySelector('[data-wl-dropdown-val]');
            detailsEl.querySelector('summary').addEventListener('click', () => {
              optionsEl.querySelectorAll('details.figma-wl-dropdown[open]').forEach((d) => {
                if (d !== detailsEl) d.removeAttribute('open');
              });
            });
            field.querySelectorAll('[data-wl-opt-val]').forEach((optBtn) => {
              optBtn.addEventListener('click', () => {
                const nextVal = optBtn.dataset.wlOptVal;
                selectedValues[optIdx] = nextVal;
                valSpan.textContent = nextVal;
                field.querySelectorAll('[data-wl-opt-val]').forEach((b) => {
                  const sel = b === optBtn;
                  b.classList.toggle('is-selected', sel);
                  b.setAttribute('aria-selected', sel ? 'true' : 'false');
                });
                detailsEl.removeAttribute('open');
                const match = item.variants.find((v) =>
                  v.options.every((val, i) => val === selectedValues[i])
                );
                updateDisplayedVariant(match || null);
              });
            });
            optionsEl.appendChild(field);
          });
        }
      }

      updateDisplayedVariant(activeVariant);

      if (atcBtn) {
        const freshBtn = atcBtn.cloneNode(true);
        atcBtn.parentNode.replaceChild(freshBtn, atcBtn);
        freshBtn.addEventListener('click', async () => {
          if (!activeVariant) return;
          freshBtn.disabled = true;
          freshBtn.textContent = 'ADDING...';
          try {
            await addToCartAjax(activeVariant.id, 1, freshBtn);
            this.close();
          } catch (err) {
            this.flashFeedback(err.message);
            freshBtn.disabled = false;
            freshBtn.textContent = 'ADD TO CART';
          }
        });
      }

      if (dotsEl) {
        dotsEl.innerHTML = '';
        items.forEach((_, dIdx) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = `figma-wl-detail__dot${dIdx === idx ? ' is-active' : ''}`;
          dot.setAttribute('aria-label', `Item ${dIdx + 1}`);
          dot.addEventListener('click', () => {
            this.detailIndex = dIdx;
            this.renderDetail(readWishlist(), dIdx);
          });
          dotsEl.appendChild(dot);
        });
      }
    },

    esc(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    },
  };

  /* Choose Options Popup Controller for Configurable Related Products */
  const ChooseOptionsUI = {
    modal: null,
    productData: null,
    selectedOptions: [],
    currentVariant: null,

    init() {
      this.modal = document.getElementById('FigmaChooseOptionsModal');
      if (!this.modal) return;

      this.imgEl = this.modal.querySelector('[data-choose-img]');
      this.vendorEl = this.modal.querySelector('[data-choose-vendor]');
      this.titleEl = this.modal.querySelector('[data-choose-title]');
      this.skuEl = this.modal.querySelector('[data-choose-sku]');
      this.priceEl = this.modal.querySelector('[data-choose-price]');
      this.compareEl = this.modal.querySelector('[data-choose-compare]');
      this.optionsEl = this.modal.querySelector('[data-choose-options]');
      this.errorEl = this.modal.querySelector('[data-choose-error]');
      this.submitBtn = this.modal.querySelector('[data-choose-submit]');
      this.linkEl = this.modal.querySelector('[data-choose-link]');

      this.modal.querySelectorAll('[data-choose-close]').forEach((el) => {
        el.addEventListener('click', () => this.close());
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.modal && !this.modal.hidden) {
          this.close();
        }
      });

      this.submitBtn?.addEventListener('click', async () => {
        if (!this.currentVariant || !this.currentVariant.available) return;
        this.setError('');
        this.submitBtn.disabled = true;
        const prevText = this.submitBtn.textContent;
        this.submitBtn.textContent = 'ADDING...';
        try {
          await addToCartAjax(this.currentVariant.id, 1, this.submitBtn);
          this.close();
        } catch (err) {
          this.setError(err.message);
          this.submitBtn.disabled = false;
          this.submitBtn.textContent = prevText;
        }
      });
    },

    open(productData) {
      if (!this.modal || !productData) return;
      this.productData = productData;
      const defaultVariant =
        productData.variants.find((v) => v.available) || productData.variants[0];
      this.selectedOptions = [...(defaultVariant?.options || [])];

      if (this.vendorEl) {
        this.vendorEl.textContent = productData.vendor || '';
        this.vendorEl.hidden = !productData.vendor;
      }
      if (this.titleEl) this.titleEl.textContent = productData.title || '';

      this.renderOptions();
      this.syncVariant();
      this.setError('');
      this.modal.hidden = false;
      document.body.classList.add('overflow-hidden');
    },

    close() {
      if (!this.modal) return;
      this.modal.hidden = true;
      document.body.classList.remove('overflow-hidden');
    },

    setError(msg) {
      if (!this.errorEl) return;
      this.errorEl.textContent = msg;
      this.errorEl.hidden = !msg;
    },

    renderOptions() {
      if (!this.optionsEl || !this.productData) return;
      this.optionsEl.innerHTML = '';

      (this.productData.options || []).forEach((opt, optIdx) => {
        const group = document.createElement('div');
        group.className = 'figma-choose-modal__group';

        const isColor = isColorOptionName(opt.name);
        const header = document.createElement('div');
        header.className = 'figma-choose-modal__opt-label';
        header.innerHTML = `${this.esc(opt.name)}: <span data-opt-val>${this.esc(this.selectedOptions[optIdx] || '')}</span>`;
        group.appendChild(header);

        const list = document.createElement('div');
        list.className = isColor ? 'figma-choose-modal__swatches' : 'figma-choose-modal__pills';

        (opt.values || []).forEach((val) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          const isSelected = this.selectedOptions[optIdx] === val;
          btn.className = isColor
            ? `figma-choose-modal__swatch${isSelected ? ' is-active' : ''}`
            : `figma-choose-modal__pill${isSelected ? ' is-active' : ''}`;
          btn.setAttribute('aria-pressed', String(isSelected));
          btn.dataset.value = val;

          if (isColor) {
            btn.style.setProperty('--swatch-color', resolveSwatchHex(val));
            btn.title = val;
            btn.setAttribute('aria-label', val);
          } else {
            btn.textContent = val;
          }

          btn.addEventListener('click', () => {
            this.selectedOptions[optIdx] = val;
            header.querySelector('[data-opt-val]').textContent = val;
            list.querySelectorAll('button').forEach((b) => {
              const active = b === btn;
              b.classList.toggle('is-active', active);
              b.setAttribute('aria-pressed', String(active));
            });
            this.syncVariant();
          });

          list.appendChild(btn);
        });

        group.appendChild(list);
        this.optionsEl.appendChild(group);
      });
    },

    syncVariant() {
      if (!this.productData) return;
      const match = this.productData.variants.find((v) =>
        v.options.every((val, idx) => val === this.selectedOptions[idx])
      );
      this.currentVariant = match || null;

      const imgSrc = match?.image || this.productData.featured_image || '';
      if (this.imgEl && imgSrc) {
        this.imgEl.src = imgSrc;
        this.imgEl.alt = this.productData.title || '';
      }

      if (this.skuEl) {
        this.skuEl.textContent = match?.sku ? `SKU: ${match.sku}` : '';
        this.skuEl.hidden = !match?.sku;
      }

      if (this.priceEl) {
        this.priceEl.textContent = match ? match.price_formatted : 'Unavailable';
      }

      if (this.compareEl) {
        const hasCompare = match && match.compare_at_price && match.compare_at_price > match.price;
        this.compareEl.hidden = !hasCompare;
        this.compareEl.textContent = hasCompare ? match.compare_at_price_formatted : '';
      }

      if (this.submitBtn) {
        if (!match) {
          this.submitBtn.disabled = true;
          this.submitBtn.textContent = 'UNAVAILABLE';
        } else if (!match.available) {
          this.submitBtn.disabled = true;
          this.submitBtn.textContent = 'SOLD OUT';
        } else {
          this.submitBtn.disabled = false;
          this.submitBtn.textContent = 'ADD TO CART';
        }
      }

      if (this.linkEl) {
        this.linkEl.href = match
          ? `${this.productData.url}?variant=${match.id}`
          : this.productData.url;
      }
    },

    esc(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    },
  };

  function handleWishlistToggleClick(btn) {
    const formScope = btn.closest('product-form') || btn.closest('product-info') || document;
    const jsonScript = formScope.querySelector('[data-ei6-wishlist-product]');
    if (!jsonScript) return;

    let productData;
    try {
      productData = JSON.parse(jsonScript.textContent);
    } catch {
      return;
    }

    const currentVariantId =
      formScope.querySelector('input[name="id"]')?.value || btn.dataset.variantId || productData.variants?.[0]?.id;

    const currentVariant =
      productData.variants?.find((v) => String(v.id) === String(currentVariantId)) || productData.variants?.[0];

    const list = readWishlist();
    const existingIdx = list.findIndex(
      (entry) =>
        String(entry.id) === String(productData.id) &&
        String(entry.selectedVariantId) === String(currentVariant?.id || '')
    );

    if (existingIdx >= 0) {
      list.splice(existingIdx, 1);
      writeWishlist(list);
    } else {
      const record = {
        ...productData,
        selectedVariantId: currentVariant?.id || null,
        price_formatted: currentVariant?.price_formatted || '',
      };
      list.unshift(record);
      writeWishlist(list);
      showWishlistToast(productData.title, currentVariant?.title || '');
    }
  }

  function initGlobalEvents() {
    document.addEventListener('click', async (event) => {
      const openWl = event.target.closest('[data-wishlist-open]');
      if (openWl) {
        event.preventDefault();
        WishlistUI.open();
        return;
      }

      const toggleWl = event.target.closest('[data-wishlist-toggle]');
      if (toggleWl) {
        event.preventDefault();
        handleWishlistToggleClick(toggleWl);
        return;
      }

      const quickAddBtn = event.target.closest('[data-ei6-quick-add]');
      if (quickAddBtn) {
        event.preventDefault();
        const variantId = quickAddBtn.dataset.ei6QuickAdd;
        if (!variantId || quickAddBtn.disabled) return;
        const originalText = quickAddBtn.textContent;
        quickAddBtn.disabled = true;
        quickAddBtn.textContent = 'ADDING...';
        try {
          await addToCartAjax(variantId, 1, quickAddBtn);
        } catch {
          /* feedback falls back gracefully if error */
        } finally {
          quickAddBtn.disabled = false;
          quickAddBtn.textContent = originalText;
        }
        return;
      }

      const chooseBtn = event.target.closest('[data-ei6-choose-options]');
      if (chooseBtn) {
        event.preventDefault();
        const card = chooseBtn.closest('figma-product-card') || chooseBtn.parentElement;
        const jsonEl = card?.querySelector('[data-ei6-product-json]');
        if (!jsonEl) return;
        try {
          const data = JSON.parse(jsonEl.textContent);
          ChooseOptionsUI.open(data);
        } catch {
          /* ignore malformed json */
        }
        return;
      }

      const openModalBtn = event.target.closest('[data-open-modal]');
      if (openModalBtn) {
        event.preventDefault();
        const modal = document.getElementById(openModalBtn.dataset.openModal);
        if (modal) {
          modal.hidden = false;
          document.body.classList.add('overflow-hidden');
        }
        return;
      }

      const closeModalEl = event.target.closest('[data-modal-close]');
      if (closeModalEl) {
        const modal = closeModalEl.closest('.figma-info-modal');
        if (modal) {
          modal.hidden = true;
          document.body.classList.remove('overflow-hidden');
        }
        return;
      }

      const completeNext = event.target.closest('[data-complete-next]');
      if (completeNext) {
        const wrap = completeNext.closest('[data-complete-look-slider]');
        const track = wrap?.querySelector('[data-complete-track]');
        if (track) {
          const maxScroll = track.scrollWidth - track.clientWidth;
          if (track.scrollLeft >= maxScroll - 4) {
            track.scrollTo({ left: 0, behavior: 'smooth' });
          } else {
            track.scrollBy({ left: 151, behavior: 'smooth' });
          }
        }
      }
    });

    document.addEventListener('submit', (event) => {
      const finderForm = event.target.closest('[data-size-finder-form]');
      if (!finderForm) return;
      event.preventDefault();
      const chest = Number(finderForm.querySelector('[name="chest"]')?.value || 92);
      const fitEl = finderForm.querySelector('[name="fit"]:checked') || finderForm.querySelector('[name="fit"]');
      const fitOffset = Number(fitEl?.value || 0);
      let idx = 2; // M
      if (chest < 86) idx = 0; // XS
      else if (chest < 92) idx = 1; // S
      else if (chest < 98) idx = 2; // M
      else if (chest < 105) idx = 3; // L
      else idx = 4; // XL
      const sizes = ['XS', 'S', 'M', 'L', 'XL'];
      const recommended = sizes[Math.max(0, Math.min(sizes.length - 1, idx + fitOffset))];
      const resultEl = finderForm.querySelector('[data-size-finder-result]');
      if (resultEl) {
        resultEl.textContent = `Recommended size: ${recommended}`;
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.figma-info-modal:not([hidden])').forEach((m) => {
          m.hidden = true;
          document.body.classList.remove('overflow-hidden');
        });
      }
    });

    if (typeof window.subscribe === 'function' && window.PUB_SUB_EVENTS?.variantChange) {
      window.subscribe(window.PUB_SUB_EVENTS.variantChange, ({ data }) => {
        const v = data?.variant;
        const scope = document.querySelector(`#MainProduct-${data?.sectionId || ''}`) || document;
        const btn = scope.querySelector('[data-wishlist-toggle]');
        if (btn && v) {
          btn.dataset.variantId = v.id;
          btn.dataset.variantTitle = v.title || '';
        }
        syncProductWishlistButtons();
        if (v?.featured_media?.id) {
          const mediaItem = scope.querySelector(`[data-media-id$="-${v.featured_media.id}"]`);
          const viewer = mediaItem?.closest('figma-dots-slider');
          if (viewer && typeof viewer.goTo === 'function' && viewer.slides) {
            const slideIdx = viewer.slides.indexOf(mediaItem);
            if (slideIdx >= 0 && window.innerWidth < 990) {
              viewer.goTo(slideIdx);
            }
          }
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    WishlistUI.init();
    ChooseOptionsUI.init();
    initGlobalEvents();
    const initial = readWishlist();
    syncHeaderBadges(initial.length);
    syncProductWishlistButtons(initial);
  });
})();
