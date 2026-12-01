(() => {
  const swiperStylesheet = "https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css";
  const swiperScript = "https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js";
  const fancyboxStylesheet = "https://cdn.jsdelivr.net/npm/@fancyapps/ui@5.0/dist/fancybox/fancybox.css";
  const fancyboxScript = "https://cdn.jsdelivr.net/npm/@fancyapps/ui@5.0/dist/fancybox/fancybox.umd.js";

  function loadStylesheet(href) {
    return new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.onload = resolve;
      link.onerror = () => reject(new Error(`Unable to load stylesheet: ${href}`));
      document.head.append(link);
    });
  }

  function loadScript(src, globalName) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => {
        if (window[globalName]) {
          resolve();
        } else {
          reject(new Error(`${globalName} did not initialize after loading ${src}`));
        }
      };
      script.onerror = () => reject(new Error(`Unable to load script: ${src}`));
      document.head.append(script);
    });
  }

  function initializeSwiper(element) {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    new window.Swiper(element, {
      slidesPerView: 1,
      spaceBetween: 16,
      speed: prefersReducedMotion ? 0 : 500,
      grabCursor: true,
      loop: true,
      autoplay: prefersReducedMotion ? false : { delay: 5000, disableOnInteraction: false },
      keyboard: { enabled: true },
      a11y: { enabled: true },
      pagination: {
        el: ".testimonials-swiper .swiper-pagination",
        clickable: true
      },
      navigation: {
        nextEl: ".testimonials-next",
        prevEl: ".testimonials-prev"
      },
      breakpoints: {
        640: { slidesPerView: 2 },
        1024: { slidesPerView: 3 }
      }
    });
  }

  function initializeWidgets() {
    const slider = document.querySelector(".testimonials-swiper");
    if (slider) {
      let sliderStarted = false;
      const startSlider = () => {
        if (sliderStarted) return;
        sliderStarted = true;
        Promise.all([
          loadStylesheet(swiperStylesheet),
          loadScript(swiperScript, "Swiper")
        ]).then(() => initializeSwiper(slider)).catch((error) => {
          console.error("Unable to initialize the testimonials carousel.", error);
        });
      };

      if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            startSlider();
          }
        }, { rootMargin: "800px 0px" });
        observer.observe(slider);
      } else {
        startSlider();
      }
    }

    const galleryLinks = document.querySelectorAll('[data-fancybox="modulon-gallery"]');
    if (!galleryLinks.length) return;

    let fancyboxPromise;
    const loadFancybox = () => {
      if (!fancyboxPromise) {
        fancyboxPromise = Promise.all([
          loadStylesheet(fancyboxStylesheet),
          loadScript(fancyboxScript, "Fancybox")
        ]).then(() => {
          window.Fancybox.bind('[data-fancybox="modulon-gallery"]', {
            animated: true,
            showClass: "fancybox__slide--fade",
            hideClass: "fancybox__slide--fade",
            zoom: true,
            Toolbar: {
              display: {
                left: [],
                middle: [],
                right: ["zoomIn", "zoomOut", "close"]
              }
            },
            Images: {
              zoom: true,
              Pan: {
                keepAspectRatio: true
              }
            },
            wheel: "zoom",
            captions: (fancybox, slide) => slide.triggerEl?.getAttribute("data-caption") || ""
          });
        });
      }
      return fancyboxPromise;
    };

    galleryLinks.forEach((link) => {
      link.addEventListener("click", (event) => {
        if (window.Fancybox) return;

        event.preventDefault();
        loadFancybox().then(() => link.click()).catch((error) => {
          console.error("Unable to open the image gallery.", error);
          window.location.assign(link.href);
        });
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeWidgets, { once: true });
  } else {
    initializeWidgets();
  }
})();
