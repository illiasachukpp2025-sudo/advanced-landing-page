(() => {
  "use strict";

  function initModulonWidget(form) {
    if (!form || form.dataset.initialized === "true") return;
    form.dataset.initialized = "true";

  const els = {
    fileInput: form.querySelector("#quote-model-file"),
    volume: form.querySelector("#quote-volume"),
    sizeX: form.querySelector("#quote-size-x"),
    sizeY: form.querySelector("#quote-size-y"),
    sizeZ: form.querySelector("#quote-size-z"),
    geometryStatus: form.querySelector("#quote-geometry-status"),
    fileError: form.querySelector("#quote-file-error"),
    dimensionsWarning: form.querySelector("#quote-dimensions-warning"),
    infill: form.querySelector("#quote-infill"),
    infillValue: form.querySelector("#quote-infill-value"),
    quantity: form.querySelector("#quote-quantity"),
    quantityDecrease: form.querySelector("#quote-quantity-decrease"),
    quantityIncrease: form.querySelector("#quote-quantity-increase"),
    quantityError: form.querySelector("#quote-quantity-error"),
    materialLabel: form.querySelector("#price-material-label"),
    materialCost: form.querySelector("#price-material"),
    machineCost: form.querySelector("#price-machine"),
    finishCost: form.querySelector("#price-finish"),
    discount: form.querySelector("#quote-price-discount"),
    total: form.querySelector("#price-total"),
    liveStatus: form.querySelector("#quote-live-status"),
    materialNote: form.querySelector("#material-note"),
    dropZone: form.querySelector("#quote-drop-zone"),
    submit: form.querySelector("#quote-submit"),
  };

  const missingElements = Object.entries(els)
    .filter(([, element]) => element === null)
    .map(([name]) => name);

  if (missingElements.length > 0) {
    console.error(`Modulon Calculator: відсутні DOM-елементи: ${missingElements.join(", ")}`);
    return;
  }

  const materialRates = {
    PLA: 3,
    PETG: 4,
    ABS: 4.5,
    Resin: 12,
  };
  const materialNotes = {
    PLA: "PLA — декор та макети.",
    PETG: "PETG — міцні кріплення.",
    ABS: "ABS — термостійкі корпуси.",
    Resin: "Resin — високоточний друк фотополімерною смолою для деталей із високою деталізацією та ювелірних мікро-моделей.",
  };

  let modelVolume = null;
  let modelSize = null;
  let fileReadSequence = 0;
  let activeStlWorker = null;
  let cancelActiveStlWorker = null;

  const formatter = new Intl.NumberFormat("uk-UA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  function formatCurrency(value) {
    return `${formatter.format(value)} грн`;
  }

  function getTechnology() {
    const technology = form.querySelector('input[name="quote-technology"]:checked')?.value;
    return technology === "sla" ? "sla" : "fdm";
  }

  function getMaterial() {
    const material = form.querySelector('input[name="quote-material"]:checked')?.value;
    return Object.hasOwn(materialRates, material) ? material : "PLA";
  }

  function getLayerHeight() {
    const layerHeight = form.querySelector('input[name="quote-layer-height"]:checked')?.value;
    return layerHeight === "0.1" ? "0.1" : "0.2";
  }

  function getFinishOptions() {
    return Array.from(form.querySelectorAll('input[name="quote-finish"]:checked'))
      .map((input) => input.value);
  }

  function getQuantity() {
    const rawQuantity = els.quantity.value.trim();
    const quantity = Number(rawQuantity);

    if (rawQuantity === "") {
      els.quantity.setAttribute("aria-invalid", "true");
      els.quantity.classList.add("border", "border-rose-400", "ring-2", "ring-rose-400/40");
      els.quantityError.textContent = "Вкажіть кількість екземплярів.";
      els.quantityError.classList.remove("hidden");
      return null;
    }

    if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 1) {
      els.quantity.setAttribute("aria-invalid", "true");
      els.quantity.classList.add("border", "border-rose-400", "ring-2", "ring-rose-400/40");
      els.quantityError.textContent = "Введіть ціле число більше 0.";
      els.quantityError.classList.remove("hidden");
      return null;
    }

    if (quantity > 1000) {
      els.quantity.setAttribute("aria-invalid", "true");
      els.quantity.classList.add("border", "border-rose-400", "ring-2", "ring-rose-400/40");
      els.quantityError.textContent = "Вкажіть не більше 1000 екземплярів.";
      els.quantityError.classList.remove("hidden");
      return null;
    }

    els.quantity.removeAttribute("aria-invalid");
    els.quantity.classList.remove("border", "border-rose-400", "ring-2", "ring-rose-400/40");
    els.quantityError.textContent = "";
    els.quantityError.classList.add("hidden");
    return quantity;
  }

  function clearOutputs() {
    els.materialCost.textContent = "0,00 грн";
    els.machineCost.textContent = "0,00 грн";
    els.finishCost.textContent = "0,00 грн";
    els.discount.textContent = "0%";
    els.total.textContent = "0,00 грн";
  }

  function resetModelAnalysis() {
    modelVolume = null;
    modelSize = null;
    els.volume.textContent = "— см³";
    els.sizeX.textContent = "— мм";
    els.sizeY.textContent = "— мм";
    els.sizeZ.textContent = "— мм";
    els.geometryStatus.textContent = "Очікуємо на файл для аналізу.";
    els.fileInput.removeAttribute("aria-invalid");
    els.fileError.textContent = "";
    els.fileError.classList.add("hidden");
    els.dimensionsWarning.classList.add("hidden");
    els.dropZone.classList.remove(
      "border-rose-400",
      "ring-2",
      "ring-rose-400/40",
      "border-cyan-300/70"
    );
    calculate();
  }

  function syncTechnology() {
    const isSla = getTechnology() === "sla";
    const resin = form.querySelector("#quote-material-resin");
    const pla = form.querySelector("#quote-material-pla");
    if (!resin || !pla) return;
    const materialInputs = form.querySelectorAll('input[name="quote-material"]');

    materialInputs.forEach((input) => {
      const label = input.closest(".material-option");
      const isResin = input.value === "Resin";
      input.disabled = isSla ? !isResin : isResin;
      if (label) label.classList.toggle("opacity-50", input.disabled);
    });

    if (isSla) {
      resin.checked = true;
      els.infill.value = "100";
      els.infill.disabled = true;
    } else {
      if (form.querySelector('input[name="quote-material"]:checked')?.value === "Resin") {
        pla.checked = true;
      }
      els.infill.disabled = false;
    }
  }

  function calculate() {
    const material = getMaterial();
    els.materialLabel.textContent = `(${material})`;
    els.materialNote.textContent = materialNotes[material];

    const quantity = getQuantity();
    if (quantity === null) {
      clearOutputs();
      return;
    }

    const rawInfill = Number(els.infill.value);
    const infill = Number.isFinite(rawInfill) &&
      rawInfill >= 20 &&
      rawInfill <= 100 &&
      rawInfill % 10 === 0
      ? rawInfill
      : 20;
    els.infillValue.textContent = `${infill}%`;

    if (modelVolume === null) {
      clearOutputs();
      els.materialCost.textContent = "—";
      els.machineCost.textContent = "—";
      els.finishCost.textContent = "—";
      els.discount.textContent = "—";
      els.total.textContent = "—";
      els.liveStatus.textContent = "Підсумок оновиться після аналізу моделі.";
      return;
    }

    const technology = getTechnology();
    const effectiveVolume = technology === "sla" ? modelVolume : modelVolume * (infill / 100);
    const materialCostPerUnit = effectiveVolume * materialRates[material];

    const complexity = technology === "sla"
      ? 1.6
      : (getLayerHeight() === "0.1" ? 1.35 : 1);
    const machineCostPerUnit = modelVolume * 1.5 * complexity;

    const finishCostPerUnit = getFinishOptions().length * 50;
    const setupCostPerUnit = 50;
    const unitPrice = setupCostPerUnit + materialCostPerUnit + machineCostPerUnit + finishCostPerUnit;

    let discountRate = 0;
    if (quantity >= 20) discountRate = 0.20;
    else if (quantity >= 10) discountRate = 0.10;
    else if (quantity >= 5) discountRate = 0.05;

    const materialCostTotal = materialCostPerUnit * quantity;
    const machineCostTotal = machineCostPerUnit * quantity;
    const finishCostTotal = finishCostPerUnit * quantity;
    const subtotal = unitPrice * quantity;
    const total = subtotal * (1 - discountRate);

    if (![materialCostTotal, machineCostTotal, finishCostTotal, total].every(Number.isFinite)) {
      els.liveStatus.textContent = "Помилка обчислення вартості. Перевірте введені параметри.";
      clearOutputs();
      return;
    }

    els.materialCost.textContent = formatCurrency(materialCostTotal);
    els.machineCost.textContent = formatCurrency(machineCostTotal);
    els.finishCost.textContent = formatCurrency(finishCostTotal);
    els.discount.textContent = discountRate > 0
      ? `${Math.round(discountRate * 100)}%`
      : "0%";
    els.total.textContent = formatCurrency(total);
  }

  function parseStlInWorker(buffer) {
    return new Promise((resolve, reject) => {
      const worker = new Worker("js/stl-parser.worker.js");
      activeStlWorker = worker;

      const cleanup = () => {
        worker.terminate();
        if (activeStlWorker === worker) activeStlWorker = null;
        if (cancelActiveStlWorker === cancel) cancelActiveStlWorker = null;
      };
      const cancel = () => {
        cleanup();
        reject(new DOMException("Аналіз STL скасовано.", "AbortError"));
      };
      cancelActiveStlWorker = cancel;

      worker.addEventListener("message", (event) => {
        cleanup();
        if (event.data.error) {
          reject(new Error(event.data.error));
          return;
        }
        resolve(event.data.result);
      }, { once: true });

      worker.addEventListener("error", (event) => {
        cleanup();
        reject(event.error || new Error(event.message || "Не вдалося проаналізувати STL."));
      }, { once: true });

      try {
        worker.postMessage(buffer, [buffer]);
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
  }

  function renderModelAnalysis(result) {
    const volume = result.volumeCm3;
    const size = result.sizeMm;
    const hasValidSize = Array.isArray(size) &&
      size.length === 3 &&
      size.every((dimension) => Number.isFinite(dimension) && dimension >= 0);

    if (!Number.isFinite(volume) || volume < 0.1 || volume > 3000 || !hasValidSize) {
      modelVolume = null;
      modelSize = null;
      els.fileInput.setAttribute("aria-invalid", "true");
      els.volume.textContent = Number.isFinite(volume) ? `${formatter.format(volume)} см³` : "— см³";
      els.fileError.textContent = Number.isFinite(volume) && (volume < 0.1 || volume > 3000)
        ? "Об’єм STL має бути від 0.1 до 3000 см³."
        : "Не вдалося визначити коректну геометрію STL-моделі.";
      els.fileError.classList.remove("hidden");
      if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
      calculate();
      els.liveStatus.textContent = "Розрахунок заблоковано через некоректну геометрію.";
      return;
    }

    modelVolume = volume;
    modelSize = size;
    els.volume.textContent = `${formatter.format(modelVolume)} см³`;
    els.fileInput.removeAttribute("aria-invalid");
    els.sizeX.textContent = `${formatter.format(modelSize[0])} мм`;
    els.sizeY.textContent = `${formatter.format(modelSize[1])} мм`;
    els.sizeZ.textContent = `${formatter.format(modelSize[2])} мм`;
    els.geometryStatus.textContent = "Геометрію моделі успішно проаналізовано.";
    els.fileError.classList.add("hidden");
    els.fileError.textContent = "";
    if (els.dropZone) {
      els.dropZone.classList.remove("border-rose-400", "ring-2", "ring-rose-400/40");
      els.dropZone.classList.add("border-cyan-300/70");
    }

    const exceedsBuildArea = modelSize.some((size) => size > 300);
    els.dimensionsWarning.classList.toggle("hidden", !exceedsBuildArea);
    calculate();
  }

  els.fileInput.addEventListener("change", async () => {
    const currentReadSequence = ++fileReadSequence;
    if (cancelActiveStlWorker) cancelActiveStlWorker();
    resetModelAnalysis();
    const file = els.fileInput.files?.[0];
    if (!file) {
      els.fileInput.setAttribute("aria-invalid", "true");
      els.fileError.textContent = "Оберіть STL-файл для автоматичного розрахунку.";
      els.fileError.classList.remove("hidden");
      if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
      return;
    }

    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["stl", "obj", "3mf"].includes(extension)) {
      els.fileInput.setAttribute("aria-invalid", "true");
      els.fileError.textContent = "Оберіть STL, OBJ або 3MF.";
      els.fileError.classList.remove("hidden");
      if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
      return;
    }

    if (extension !== "stl") {
      els.fileInput.setAttribute("aria-invalid", "true");
      els.fileError.textContent = "Автоматичний розрахунок наразі підтримує лише STL. OBJ та 3MF можна передати для ручної оцінки.";
      els.fileError.classList.remove("hidden");
      els.geometryStatus.textContent = "Цей формат не аналізується автоматично.";
      if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      if (currentReadSequence !== fileReadSequence) return;
      const result = await parseStlInWorker(buffer);
      if (currentReadSequence !== fileReadSequence) return;
      if (!result) throw new Error("Не вдалося прочитати STL");
      renderModelAnalysis(result);
    } catch (error) {
      if (currentReadSequence !== fileReadSequence) return;
      els.fileInput.setAttribute("aria-invalid", "true");
      els.fileError.textContent = "Не вдалося прочитати STL. Перевірте файл і спробуйте ще раз.";
      els.fileError.classList.remove("hidden");
      els.geometryStatus.textContent = "Аналіз STL завершився помилкою.";
      els.liveStatus.textContent = "Розрахунок недоступний через помилку аналізу STL.";
    }
  });

  if (els.dropZone) {
    const clearDragState = () => {
      els.dropZone.classList.remove("border-cyan-300", "bg-[#0066FF]/10");
    };

    ["dragenter", "dragover"].forEach((eventName) => {
      els.dropZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        els.dropZone.classList.add("border-cyan-300", "bg-[#0066FF]/10");
      });
    });

    ["dragleave", "drop"].forEach((eventName) => {
      els.dropZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        clearDragState();
      });
    });

    els.dropZone.addEventListener("drop", (event) => {
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      const transfer = new DataTransfer();
      transfer.items.add(file);
      els.fileInput.files = transfer.files;
      els.fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  els.infill.addEventListener("input", calculate);
  els.quantity.addEventListener("input", calculate);
  els.quantityDecrease.addEventListener("click", () => {
    const quantity = getQuantity();
    if (quantity === null) return;
    els.quantity.value = String(Math.max(1, quantity - 1));
    calculate();
  });
  els.quantityIncrease.addEventListener("click", () => {
    const quantity = getQuantity();
    if (quantity === null) return;
    els.quantity.value = String(Math.min(1000, quantity + 1));
    calculate();
  });

  if (els.submit) {
    els.submit.addEventListener("click", () => {
      const quantity = getQuantity();
      if (quantity === null) {
        els.quantity.focus();
        return;
      }

      if (modelVolume === null) {
        els.fileError.textContent = "Спочатку завантажте коректну STL-модель.";
        els.fileError.classList.remove("hidden");
        els.fileInput.focus();
        return;
      }

      els.liveStatus.textContent = "Попередню оцінку підготовлено. Заповніть форму нижче, щоб продовжити.";
      const leadForm = document.querySelector("#lead-form");
      if (leadForm) {
        leadForm.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          block: "start",
        });
        leadForm.querySelector("#user_name")?.focus({ preventScroll: true });
      }
    });
  }

  form.querySelectorAll('input[name="quote-technology"], input[name="quote-material"], input[name="quote-layer-height"], input[name="quote-finish"]').forEach((input) => {
    input.addEventListener("change", () => {
      syncTechnology();
      calculate();
    });
  });

  syncTechnology();
  calculate();
  }

  function initAllModulonWidgets() {
    document.querySelectorAll("#quote-form[data-modulon-widget]").forEach(initModulonWidget);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAllModulonWidgets);
  } else {
    initAllModulonWidgets();
  }
})();
