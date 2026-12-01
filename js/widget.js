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

  let modelVolume = null;
  let modelSize = null;
  let fileReadSequence = 0;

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

    const material = getMaterial();
    els.materialLabel.textContent = `(${material})`;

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
    els.liveStatus.textContent = "Попередню вартість оновлено.";
  }

  function parseBinaryStl(buffer) {
    const view = new DataView(buffer);
    if (buffer.byteLength < 84) return null;
    const triangleCount = view.getUint32(80, true);
    if (84 + triangleCount * 50 !== buffer.byteLength) return null;

    let volume = 0;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let i = 0; i < triangleCount; i += 1) {
      const offset = 84 + i * 50;
      const vertices = [];
      for (let vertex = 0; vertex < 3; vertex += 1) {
        const pointOffset = offset + 12 + vertex * 12;
        const x = view.getFloat32(pointOffset, true);
        const y = view.getFloat32(pointOffset + 4, true);
        const z = view.getFloat32(pointOffset + 8, true);
        vertices.push([x, y, z]);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      }
      const [a, b, c] = vertices;
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1])
        - a[1] * (b[0] * c[2] - b[2] * c[0])
        + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }

    return {
      volumeCm3: Math.abs(volume) / 1000,
      sizeMm: [maxX - minX, maxY - minY, maxZ - minZ],
    };
  }

  function parseAsciiStl(text) {
    const vertices = [];
    const matches = text.matchAll(/vertex\s+([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*/gi);
    for (const match of matches) {
      vertices.push(match.slice(1, 4).map(Number));
    }
    if (vertices.length < 3 || vertices.length % 3 !== 0) return null;

    let volume = 0;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    vertices.forEach(([x, y, z]) => {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    });

    for (let i = 0; i < vertices.length; i += 3) {
      const [a, b, c] = vertices.slice(i, i + 3);
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1])
        - a[1] * (b[0] * c[2] - b[2] * c[0])
        + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }

    return {
      volumeCm3: Math.abs(volume) / 1000,
      sizeMm: [maxX - minX, maxY - minY, maxZ - minZ],
    };
  }

  function renderModelAnalysis(result) {
    modelVolume = result.volumeCm3;
    modelSize = result.sizeMm;

    if (!Number.isFinite(modelVolume) || modelVolume < 0.1 || modelVolume > 3000) {
      els.volume.textContent = `${formatter.format(modelVolume)} см³`;
      els.fileError.textContent = "Введіть коректний об’єм моделі від 0.1 до 3000 см³";
      els.fileError.classList.remove("hidden");
      if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
      els.liveStatus.textContent = "Розрахунок заблоковано через некоректний об’єм.";
      clearOutputs();
      return;
    }

    els.volume.textContent = `${formatter.format(modelVolume)} см³`;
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
    const file = els.fileInput.files?.[0];
    if (!file) {
      els.fileError.textContent = "Оберіть файл STL, OBJ або 3MF.";
      els.fileError.classList.remove("hidden");
      if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
      return;
    }

    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["stl", "obj", "3mf"].includes(extension)) {
      els.fileError.textContent = "Оберіть файл формату STL, OBJ або 3MF.";
      els.fileError.classList.remove("hidden");
      if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
      modelVolume = null;
      calculate();
      return;
    }

    try {
      if (extension === "stl") {
        const buffer = await file.arrayBuffer();
        if (currentReadSequence !== fileReadSequence) return;
        let result = parseBinaryStl(buffer);
        if (!result) {
          result = parseAsciiStl(new TextDecoder("utf-8").decode(buffer));
        }
        if (!result) throw new Error("Не вдалося прочитати STL");
        renderModelAnalysis(result);
      } else {
        els.geometryStatus.textContent = "Файл завантажено. Точний об’єм у цьому формати буде розраховано після завантаження моделі.";
        els.fileError.classList.add("hidden");
        els.fileError.textContent = "";
        if (els.dropZone) els.dropZone.classList.remove("border-rose-400", "ring-2", "ring-rose-400/40");
        modelVolume = Math.max(0.1, file.size / 1000);
        if (!Number.isFinite(modelVolume) || modelVolume < 0.1 || modelVolume > 3000) {
          els.fileError.textContent = "Введіть коректний об’єм моделі від 0.1 до 3000 см³";
          els.fileError.classList.remove("hidden");
          if (els.dropZone) els.dropZone.classList.add("border-rose-400", "ring-2", "ring-rose-400/40");
          clearOutputs();
          return;
        }
        els.volume.textContent = "— см³";
        els.sizeX.textContent = "— мм";
        els.sizeY.textContent = "— мм";
        els.sizeZ.textContent = "— мм";
        calculate();
      }
    } catch (error) {
      els.fileError.textContent = "Не вдалося прочитати файл. Завантажте коректний STL, OBJ або 3MF.";
      els.fileError.classList.remove("hidden");
      modelVolume = null;
      calculate();
    }
  });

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
        els.fileError.textContent = "Спочатку завантажте 3D-модель.";
        els.fileError.classList.remove("hidden");
        els.fileInput.focus();
        return;
      }

      els.liveStatus.textContent = "Замовлення додано до кошика. Фінальна ціна підтвердиться менеджером.";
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
