if (!customElements.get('figma-product-card')) {
  class FigmaProductCard extends HTMLElement {
    constructor() {
      super();
      this.onDocumentClick = this.onDocumentClick.bind(this);
    }

    connectedCallback() {
      this.dotsBtn = this.querySelector('[data-dots-toggle]');
      this.shopBar = this.querySelector('[data-shop-bar]');
      this.imageEl = this.querySelector('.figma-card__img');
      this.priceEl = this.querySelector('[data-card-price]');
      this.productLinks = this.querySelectorAll('[data-product-link]');
      this.swatchBtns = this.querySelectorAll('[data-swatch-btn]');

      if (this.dotsBtn) {
        this.dotsBtn.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          const isOpen = this.classList.toggle('is-shop-open');
          this.dotsBtn.setAttribute('aria-expanded', String(isOpen));
          this.shopBar?.setAttribute('aria-hidden', String(!isOpen));

          if (isOpen) {
            document.querySelectorAll('figma-product-card.is-shop-open').forEach((other) => {
              if (other !== this) other.closeShopBar();
            });
            document.addEventListener('click', this.onDocumentClick);
          } else {
            document.removeEventListener('click', this.onDocumentClick);
          }
        });
      }

      this.swatchBtns.forEach((btn) => {
        btn.addEventListener('click', (event) => {
          event.preventDefault();
          this.selectSwatch(btn);
        });
      });
    }

    disconnectedCallback() {
      document.removeEventListener('click', this.onDocumentClick);
    }

    onDocumentClick(event) {
      if (!this.contains(event.target)) {
        this.closeShopBar();
      }
    }

    closeShopBar() {
      this.classList.remove('is-shop-open');
      this.dotsBtn?.setAttribute('aria-expanded', 'false');
      this.shopBar?.setAttribute('aria-hidden', 'true');
      document.removeEventListener('click', this.onDocumentClick);
    }

    selectSwatch(activeBtn) {
      this.swatchBtns.forEach((btn) => {
        const isCurrent = btn === activeBtn;
        btn.classList.toggle('is-active', isCurrent);
        btn.setAttribute('aria-pressed', String(isCurrent));
      });

      const nextImg = activeBtn.dataset.variantImg;
      const nextSrcset = activeBtn.dataset.variantSrcset;
      const nextAlt = activeBtn.dataset.variantAlt;
      const nextUrl = activeBtn.dataset.variantUrl;
      const nextPrice = activeBtn.dataset.variantPrice;

      if (this.imageEl && nextImg) {
        this.imageEl.classList.add('is-switching');
        this.imageEl.src = nextImg;
        if (nextSrcset) {
          this.imageEl.srcset = nextSrcset;
        }
        if (nextAlt) {
          this.imageEl.alt = nextAlt;
        }
        requestAnimationFrame(() => {
          this.imageEl?.classList.remove('is-switching');
        });
      }

      if (nextUrl) {
        this.productLinks.forEach((link) => {
          link.setAttribute('href', nextUrl);
        });
      }

      if (this.priceEl && nextPrice) {
        this.priceEl.textContent = nextPrice;
      }
    }
  }

  customElements.define('figma-product-card', FigmaProductCard);
}

if (!customElements.get('figma-countdown')) {
  class FigmaCountdown extends HTMLElement {
    connectedCallback() {
      this.endDateStr = this.dataset.endDate;
      this.timerId = null;
      this.digitEls = {
        d1: this.querySelector('[data-digit="d1"]'),
        d2: this.querySelector('[data-digit="d2"]'),
        h1: this.querySelector('[data-digit="h1"]'),
        h2: this.querySelector('[data-digit="h2"]'),
        m1: this.querySelector('[data-digit="m1"]'),
        m2: this.querySelector('[data-digit="m2"]'),
        s1: this.querySelector('[data-digit="s1"]'),
        s2: this.querySelector('[data-digit="s2"]'),
      };

      if (!this.endDateStr) return;
      const parsed = Date.parse(this.endDateStr.replace(' ', 'T'));
      if (Number.isNaN(parsed)) return;

      this.targetMs = parsed;
      this.tick();
      this.timerId = setInterval(() => this.tick(), 1000);
    }

    disconnectedCallback() {
      if (this.timerId) clearInterval(this.timerId);
    }

    tick() {
      const diff = Math.max(0, this.targetMs - Date.now());
      const totalSeconds = Math.floor(diff / 1000);
      const days = Math.min(99, Math.floor(totalSeconds / 86400));
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const mins = Math.floor((totalSeconds % 3600) / 60);
      const secs = totalSeconds % 60;

      const pad = (val) => String(val).padStart(2, '0');
      const d = pad(days);
      const h = pad(hours);
      const m = pad(mins);
      const s = pad(secs);

      this.setDigits('d', d);
      this.setDigits('h', h);
      this.setDigits('m', m);
      this.setDigits('s', s);

      if (diff === 0 && this.timerId) {
        clearInterval(this.timerId);
      }
    }

    setDigits(prefix, pair) {
      if (this.digitEls[`${prefix}1`]) this.digitEls[`${prefix}1`].textContent = pair[0];
      if (this.digitEls[`${prefix}2`]) this.digitEls[`${prefix}2`].textContent = pair[1];
    }
  }

  customElements.define('figma-countdown', FigmaCountdown);
}

if (!customElements.get('figma-dots-slider')) {
  class FigmaDotsSlider extends HTMLElement {
    connectedCallback() {
      this.track = this.querySelector('[data-slider-track]');
      this.slides = Array.from(this.querySelectorAll('[data-slider-slide]'));
      this.dots = Array.from(this.querySelectorAll('[data-slider-dot]'));
      this.prevBtn = this.querySelector('[data-slider-prev]');
      this.nextBtn = this.querySelector('[data-slider-next]');
      this.currentIndex = 0;
      this.autoplayTimer = null;
      this.centerMobile = this.dataset.centerMobile === 'true';

      if (!this.track || this.slides.length === 0) return;

      this.dots.forEach((dot, idx) => {
        dot.addEventListener('click', () => this.goTo(idx));
      });

      this.prevBtn?.addEventListener('click', () => this.stepBy(-1));
      this.nextBtn?.addEventListener('click', () => this.stepBy(1));

      let scrollTick;
      this.track.addEventListener(
        'scroll',
        () => {
          clearTimeout(scrollTick);
          scrollTick = setTimeout(() => this.syncFromScroll(), 60);
        },
        { passive: true }
      );

      window.addEventListener('resize', () => this.updateArrows());

      const autoplaySeconds = parseInt(this.dataset.autoplay || '0', 10);
      if (autoplaySeconds > 0 && this.slides.length > 1) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced) {
          this.autoplayTimer = setInterval(() => {
            const nextIdx = (this.currentIndex + 1) % this.slides.length;
            this.goTo(nextIdx);
          }, autoplaySeconds * 1000);
          this.addEventListener('mouseenter', () => clearInterval(this.autoplayTimer));
        }
      }

      this.updateArrows();
    }

    disconnectedCallback() {
      if (this.autoplayTimer) clearInterval(this.autoplayTimer);
    }

    getTargetOffset(index) {
      const target = this.slides[index];
      if (!target || !this.track) return 0;
      const trackRect = this.track.getBoundingClientRect();
      const slideRect = target.getBoundingClientRect();
      const maxScroll = Math.max(0, this.track.scrollWidth - this.track.clientWidth);

      let targetLeft;
      if (this.centerMobile && window.innerWidth < 990) {
        targetLeft =
          this.track.scrollLeft +
          (slideRect.left - trackRect.left) -
          (this.track.clientWidth - slideRect.width) / 2;
      } else {
        const padLeft = parseFloat(getComputedStyle(this.track).paddingLeft) || 0;
        targetLeft = this.track.scrollLeft + (slideRect.left - trackRect.left) - padLeft;
      }
      return Math.max(0, Math.min(maxScroll, Math.round(targetLeft)));
    }

    stepBy(direction) {
      if (!this.track) return;
      const currentScroll = Math.round(this.track.scrollLeft);
      const maxScroll = Math.max(0, this.track.scrollWidth - this.track.clientWidth);

      if (direction > 0) {
        if (currentScroll >= maxScroll - 2) {
          this.goTo(0);
          return;
        }
        let nextIdx = this.currentIndex + 1;
        while (nextIdx < this.slides.length && this.getTargetOffset(nextIdx) <= currentScroll + 2) {
          nextIdx++;
        }
        this.goTo(Math.min(this.slides.length - 1, nextIdx));
      } else {
        if (currentScroll <= 2) {
          this.track.scrollTo({ left: maxScroll, behavior: 'smooth' });
          return;
        }
        let prevIdx = Math.max(0, this.currentIndex - 1);
        while (prevIdx > 0 && this.getTargetOffset(prevIdx) >= currentScroll - 2) {
          prevIdx--;
        }
        this.goTo(prevIdx);
      }
    }

    goTo(index) {
      if (!this.track || !this.slides[index]) return;
      const offset = this.getTargetOffset(index);
      this.track.scrollTo({
        left: offset,
        behavior: 'smooth',
      });
      this.setActive(index);
    }

    syncFromScroll() {
      if (!this.track || this.slides.length === 0) return;
      const maxScroll = Math.max(0, this.track.scrollWidth - this.track.clientWidth);

      if (this.centerMobile && window.innerWidth < 990) {
        const trackCenter = this.track.scrollLeft + this.track.clientWidth / 2;
        let closestIdx = 0;
        let minDistance = Infinity;
        this.slides.forEach((slide, idx) => {
          const slideCenter = slide.offsetLeft - this.track.offsetLeft + slide.offsetWidth / 2;
          const distance = Math.abs(trackCenter - slideCenter);
          if (distance < minDistance) {
            minDistance = distance;
            closestIdx = idx;
          }
        });
        this.setActive(closestIdx);
        return;
      }

      if (this.track.scrollLeft >= maxScroll - 2 && maxScroll > 0) {
        this.setActive(this.slides.length - 1);
        return;
      }

      const padLeft = parseFloat(getComputedStyle(this.track).paddingLeft) || 0;
      const anchor = this.track.scrollLeft + padLeft;
      let closestIdx = 0;
      let minDistance = Infinity;
      this.slides.forEach((slide, idx) => {
        const distance = Math.abs(slide.offsetLeft - anchor);
        if (distance < minDistance) {
          minDistance = distance;
          closestIdx = idx;
        }
      });
      this.setActive(closestIdx);
    }

    updateArrows() {
      if (!this.track) return;
      const hasOverflow = this.track.scrollWidth > this.track.clientWidth + 4;
      this.classList.toggle('is-at-start', this.track.scrollLeft <= 2);
      if (this.prevBtn) this.prevBtn.hidden = !hasOverflow;
      if (this.nextBtn) this.nextBtn.hidden = !hasOverflow;
    }

    setActive(index) {
      this.currentIndex = index;
      this.dots.forEach((dot, idx) => {
        const active = idx === index;
        dot.classList.toggle('is-active', active);
        dot.setAttribute('aria-current', active ? 'true' : 'false');
      });
      this.updateArrows();
    }
  }

  customElements.define('figma-dots-slider', FigmaDotsSlider);
}

if (!customElements.get('figma-track-slider')) {
  class FigmaTrackSlider extends HTMLElement {
    connectedCallback() {
      this.viewport = this.querySelector('[data-track-viewport]');
      this.track = this.querySelector('[data-track-list]');
      this.slides = Array.from(this.querySelectorAll('[data-track-slide]'));
      this.prevBtn = this.querySelector('[data-track-prev]');
      this.nextBtn = this.querySelector('[data-track-next]');
      this.counterEl = this.querySelector('[data-track-counter]');
      this.offsetIndex = 0;
      this.onResize = this.updateMetrics.bind(this);

      if (!this.viewport || !this.track || this.slides.length === 0) return;

      this.prevBtn?.addEventListener('click', () => this.step(-1));
      this.nextBtn?.addEventListener('click', () => this.step(1));

      let touchStartX = 0;
      this.viewport.addEventListener(
        'touchstart',
        (e) => {
          touchStartX = e.changedTouches[0]?.clientX || 0;
        },
        { passive: true }
      );
      this.viewport.addEventListener(
        'touchend',
        (e) => {
          const deltaX = (e.changedTouches[0]?.clientX || 0) - touchStartX;
          if (Math.abs(deltaX) > 36) {
            this.step(deltaX < 0 ? 1 : -1);
          }
        },
        { passive: true }
      );

      window.addEventListener('resize', this.onResize);
      this.updateMetrics();
    }

    disconnectedCallback() {
      window.removeEventListener('resize', this.onResize);
    }

    getPerView() {
      const desktopCols = parseInt(this.dataset.desktopCols || '4', 10);
      const mobileCols = parseInt(this.dataset.mobileCols || '2', 10);
      return window.innerWidth >= 990 ? desktopCols : mobileCols;
    }

    step(direction) {
      const maxIndex = Math.max(0, this.slides.length - this.getPerView());
      this.offsetIndex = Math.max(0, Math.min(maxIndex, this.offsetIndex + direction));
      this.applyTransform();
    }

    updateMetrics() {
      const maxIndex = Math.max(0, this.slides.length - this.getPerView());
      if (this.offsetIndex > maxIndex) this.offsetIndex = maxIndex;
      this.applyTransform();
    }

    applyTransform() {
      if (!this.track || this.slides.length === 0) return;
      const perView = this.getPerView();
      const maxIndex = Math.max(0, this.slides.length - perView);
      const targetSlide = this.slides[this.offsetIndex];
      const shiftX = targetSlide ? targetSlide.offsetLeft - this.slides[0].offsetLeft : 0;

      this.track.style.transform = `translate3d(-${shiftX}px, 0, 0)`;

      if (this.prevBtn) this.prevBtn.disabled = this.offsetIndex <= 0;
      if (this.nextBtn) this.nextBtn.disabled = this.offsetIndex >= maxIndex;

      if (this.counterEl) {
        this.counterEl.textContent = `${this.offsetIndex + 1} / ${maxIndex + 1}`;
      }
    }
  }

  customElements.define('figma-track-slider', FigmaTrackSlider);
}
