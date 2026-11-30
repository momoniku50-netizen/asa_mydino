const ocrImageInput = document.getElementById('ocr-image-input');
const ocrCameraInput = document.getElementById('ocr-camera-input');
const ocrPreview = document.getElementById('ocr-image-preview');
const cameraDialog = document.getElementById('camera-capture-dialog');
const cameraPreview = document.getElementById('camera-preview');
const cameraStatus = document.getElementById('camera-capture-status');
const captureCameraButton = document.getElementById('capture-camera-image-btn');
const cameraFallbackLabel = document.getElementById('camera-fallback-label');
const runOcrButton = document.getElementById('run-ocr-btn');
const ocrStatus = document.getElementById('ocr-status');
const ocrForm = document.getElementById('ocr-entry-form');
const ocrRegistration = document.getElementById('ocr-registration');
const imageCropControls = document.getElementById('image-crop-controls');
const imageCropImage = document.getElementById('image-crop-image');
const imageCropEditor = document.getElementById('image-crop-editor');
const imageCropDialogStatus = document.getElementById('image-crop-dialog-status');
const colorCropControls = document.getElementById('color-crop-controls');
const colorCropImage = document.getElementById('color-crop-image');
const colorCropEditor = document.getElementById('color-crop-editor');
const colorCropDialogStatus = document.getElementById('color-crop-dialog-status');
const colorCropPreview = document.getElementById('color-crop-preview');
const clearColorCropButton = document.getElementById('clear-color-crop-btn');
let ocrWorkerPromise = null;
let cropperLibraryPromise = null;
let cropperInstance = null;
let previewUrl = null;
let selectedOcrFile = null;
let cameraStream = null;
let cameraRequestId = 0;
let colorCropSourceUrl = null;
let ocrImageCanvas = null;
let colorCropCanvas = null;
let ocrResultText = '';
let backCameraDevices = [];
let currentBackCameraIndex = 0;
const NUMERIC_OCR_MARKER = '[NUMERIC OCR]';

function setOcrStatus(message, isError = false) {
  ocrStatus.textContent = message;
  ocrStatus.classList.toggle('error', isError);
}

function loadOcrLibrary() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('OCRライブラリを読み込めません。インターネット接続を確認してください。'));
    document.head.appendChild(script);
  });
}

function loadCropperLibrary() {
  if (window.Cropper) return Promise.resolve();
  if (!cropperLibraryPromise) {
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = 'https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.css';
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.js';
    cropperLibraryPromise = Promise.all([
      new Promise((resolve, reject) => {
        stylesheet.onload = resolve;
        stylesheet.onerror = () => reject(new Error('画像切り出し用のスタイルを読み込めませんでした。'));
        document.head.appendChild(stylesheet);
      }),
      new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => reject(new Error('Cropper.jsを読み込めません。インターネット接続を確認してください。'));
        document.head.appendChild(script);
      })
    ]).then(() => {
      if (!window.Cropper) throw new Error('Cropper.jsを初期化できませんでした。');
    }).catch(error => {
      stylesheet.remove();
      script.remove();
      cropperLibraryPromise = null;
      throw error;
    });
  }
  return cropperLibraryPromise;
}

function closeColorCropEditor() {
  destroyCropperInstance();
  if (colorCropEditor.open) colorCropEditor.close();
}

function destroyCropperInstance() {
  if (!cropperInstance) return;
  cropperInstance.destroy();
  cropperInstance = null;
}

function resetColorCrop(message = '') {
  if (colorCropEditor.open) closeColorCropEditor();
  colorCropCanvas = null;
  colorCropPreview.removeAttribute('src');
  colorCropPreview.hidden = true;
  document.getElementById('color-crop-status').textContent = message;
  document.getElementById('open-color-crop-btn').textContent = 'カラーID欄を切り出す';
  clearColorCropButton.disabled = true;
}

function closeImageCropEditor() {
  destroyCropperInstance();
  if (imageCropEditor.open) imageCropEditor.close();
}

imageCropEditor.addEventListener('close', destroyCropperInstance);
colorCropEditor.addEventListener('close', destroyCropperInstance);

function openImageCropEditor() {
  closeColorCropEditor();
  closeImageCropEditor();
  imageCropEditor.showModal();
  const sourceUrl = ocrImageCanvas
    ? ocrImageCanvas.toDataURL('image/png')
    : previewUrl;
  const initializeCropper = () => {
    if (cropperInstance || !imageCropEditor.open) return;
    cropperInstance = new window.Cropper(imageCropImage, {
      viewMode: 1,
      autoCropArea: 1,
      background: false,
      dragMode: 'crop',
      guides: true,
      zoomable: true,
      zoomOnTouch: true,
      zoomOnWheel: true,
      wheelZoomRatio: 0.05,
      cropBoxResizable: true,
      ready: () => {
        imageCropDialogStatus.textContent =
          'OCRに使う範囲を選択してください。スマートフォンはピンチ、PCはホイールで拡大できます。';
      }
    });
  };
  imageCropImage.onload = initializeCropper;
  imageCropImage.onerror = () => {
    imageCropDialogStatus.textContent = 'トリミング用の画像を開けませんでした。';
  };
  imageCropImage.src = sourceUrl;
  if (imageCropImage.complete && imageCropImage.naturalWidth) initializeCropper();
}

function openColorCropEditor() {
  closeImageCropEditor();
  closeColorCropEditor();
  colorCropEditor.showModal();
  colorCropSourceUrl = ocrImageCanvas
    ? ocrImageCanvas.toDataURL('image/png')
    : previewUrl;
  const initializeCropper = () => {
    if (cropperInstance || !colorCropEditor.open) return;
    cropperInstance = new window.Cropper(colorCropImage, {
      viewMode: 1,
      autoCropArea: 0.85,
      background: false,
      dragMode: 'crop',
      guides: true,
      zoomable: true,
      zoomOnTouch: true,
      zoomOnWheel: true,
      wheelZoomRatio: 0.05,
      cropBoxResizable: true,
      ready: () => {
        colorCropDialogStatus.textContent =
          'カラーIDの行全体を囲んでください。スマートフォンはピンチ、PCはホイールで拡大できます。';
      }
    });
  };
  colorCropImage.onload = initializeCropper;
  colorCropImage.onerror = () => {
    colorCropDialogStatus.textContent = '切り出し用の画像を開けませんでした。';
  };
  if (colorCropImage.src === colorCropSourceUrl &&
    colorCropImage.complete && colorCropImage.naturalWidth) {
    initializeCropper();
  } else {
    colorCropImage.src = colorCropSourceUrl;
  }
}

function getOcrWorker() {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = loadOcrLibrary()
      .then(() => window.Tesseract.createWorker('jpn+eng', 1, {
        logger: message => {
          if (message.status === 'loading language traineddata') {
            setOcrStatus('日本語・英語のOCRデータを読み込み中...');
          } else if (message.status === 'recognizing text' && message.progress) {
            setOcrStatus(`画像を読み取り中... ${Math.round(message.progress * 100)}%`);
          }
        }
      }))
      .catch(error => {
        ocrWorkerPromise = null;
        throw error;
      });
  }
  return ocrWorkerPromise;
}

function detectGenderFromIcon(image) {
  if (image.width / image.height >= 0.9) return '';
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(
    Math.floor(image.width * 0.04),
    Math.floor(image.height * 0.02),
    Math.ceil(image.width * 0.16),
    Math.ceil(image.height * 0.10)
  ).data;
  let pink = 0, blue = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [red, green, blueChannel] = pixels.slice(i, i + 3);
    if (red > 110 && blueChannel > 80 && red > green * 1.35 && blueChannel > green * 1.25) pink++;
    if (blueChannel > 100 && blueChannel > red * 1.25 && blueChannel > green * 1.05) blue++;
  }
  if (pink > 50 && pink > blue * 2) return 'F';
  if (blue > 50 && blue > pink * 2) return 'M';
  return '';
}

function hasColorPatch(image, cropX, cropWidth) {
  const x = Math.floor(cropX * image.width / 192);
  const y = Math.floor(250 * image.height / 302);
  const width = Math.ceil(cropWidth * image.width / 192);
  const height = Math.ceil(18 * image.height / 302);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(image, x, y, width, height, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  let visiblePixels = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const luminance = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
    if (luminance > 50) visiblePixels++;
  }
  return visiblePixels >= width * height * 0.2;
}

function hasVisibleColorId(image) {
  const context = image.getContext('2d');
  const pixels = context.getImageData(0, 0, image.width, image.height).data;
  let visiblePixels = 0;
  for (let pixel = 0; pixel < pixels.length; pixel += 4) {
    const red = pixels[pixel], green = pixels[pixel + 1], blue = pixels[pixel + 2];
    const luminance = red * 0.299 + green * 0.587 + blue * 0.114;
    if (luminance > 50 || Math.max(red, green, blue) - Math.min(red, green, blue) > 20) {
      visiblePixels++;
    }
  }
  return visiblePixels >= pixels.length / 4 * 0.05;
}

function getSwatchRgb(image, slotIndex, slotWidth) {
  const left = slotIndex * slotWidth + slotWidth * 0.08;
  const top = image.height * 0.08;
  const width = slotWidth * 0.84;
  const height = image.height * 0.84;
  const x = Math.floor(left);
  const y = Math.floor(top);
  const sampleWidth = Math.ceil(width);
  const sampleHeight = Math.ceil(height);
  const stepX = Math.max(1, Math.floor(sampleWidth / 40));
  const stepY = Math.max(1, Math.floor(sampleHeight / 40));
  const pixels = image.getContext('2d')
    .getImageData(x, y, sampleWidth, sampleHeight).data;
  const samples = [[], [], []];
  for (let sampleY = 0; sampleY < sampleHeight; sampleY += stepY) {
    for (let sampleX = 0; sampleX < sampleWidth; sampleX += stepX) {
      const pixel = (sampleY * sampleWidth + sampleX) * 4;
      for (let channel = 0; channel < 3; channel++) {
        samples[channel].push(pixels[pixel + channel]);
      }
    }
  }
  const median = values => {
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  };
  return samples.map(median);
}

function isColorIdConsistentWithSwatch(image, slotIndex, slotWidth, colorId) {
  const color = getAllArkColors().find(candidate =>
    candidate.id === Number(colorId) && /^#[0-9a-f]{6}$/i.test(candidate.hex)
  );
  if (!color) return false;
  const rgb = getSwatchRgb(image, slotIndex, slotWidth);
  const distance = Math.hypot(...color.hex.slice(1).match(/.{2}/g)
    .map((value, index) => parseInt(value, 16) - rgb[index]));
  return distance <= 25;
}

function guessColorIdFromSwatch(image, slotIndex, slotWidth) {
  const rgb = getSwatchRgb(image, slotIndex, slotWidth);
  const closest = getAllArkColors()
    .filter(color => /^#[0-9a-f]{6}$/i.test(color.hex))
    .map(color => ({
      id: color.id,
      distance: Math.hypot(...color.hex.slice(1).match(/.{2}/g)
        .map((value, index) => parseInt(value, 16) - rgb[index]))
    }))
    .sort((a, b) => a.distance - b.distance);
  if (!closest[0] || closest[0].distance > 25 ||
    closest[1].distance - closest[0].distance < 3.5) return '';
  return String(closest[0].id);
}

async function recognizeColorCrop(worker, cropCanvas) {
  const colorIds = Array(6).fill('');
  const slotWidth = cropCanvas.width / 6;
  for (let index = 0; index < colorIds.length; index++) {
    const insetX = slotWidth * 0.08;
    const insetY = cropCanvas.height * 0.08;
    const sourceWidth = slotWidth - insetX * 2;
    const sourceHeight = cropCanvas.height - insetY * 2;
    const scale = Math.max(4, Math.min(12, 420 / sourceWidth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sourceWidth * scale);
    canvas.height = Math.round(sourceHeight * scale);
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      cropCanvas,
      index * slotWidth + insetX,
      insetY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      canvas.width,
      canvas.height
    );
    if (!hasVisibleColorId(canvas)) {
      colorIds[index] = '0';
      continue;
    }
    const candidates = [];
    const recognizeCandidate = async (candidateCanvas, pageSegMode, requireSwatchMatch = false) => {
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: pageSegMode
      });
      const result = await worker.recognize(candidateCanvas);
      const text = result.data.text.normalize('NFKC')
        .trim()
        .replace(/\s/g, '')
        .replace(/[OoQqDd]/g, '0')
        .replace(/[Il]/g, '1')
        .replace(/[Zz]/g, '2')
        .replace(/[Ss]/g, '5')
        .replace(/[Bb]/g, '8');
      if (/^\d{1,3}$/.test(text) && result.data.confidence >= 15 &&
        (text === '0' || getAllArkColors().some(color => color.id === Number(text)))) {
        if (requireSwatchMatch &&
          !isColorIdConsistentWithSwatch(cropCanvas, index, slotWidth, text)) return;
        candidates.push({ text, confidence: result.data.confidence || 0 });
      }
    };
    for (const threshold of [null, 170, 195, 220, 235, 245]) {
      let candidateCanvas = canvas;
      if (threshold !== null) {
        candidateCanvas = document.createElement('canvas');
        candidateCanvas.width = canvas.width;
        candidateCanvas.height = canvas.height;
        const candidateContext = candidateCanvas.getContext('2d');
        candidateContext.drawImage(canvas, 0, 0);
        const pixels = candidateContext.getImageData(0, 0, candidateCanvas.width, candidateCanvas.height);
        for (let pixel = 0; pixel < pixels.data.length; pixel += 4) {
          const luminance = pixels.data[pixel] * 0.299 +
            pixels.data[pixel + 1] * 0.587 + pixels.data[pixel + 2] * 0.114;
          const value = luminance > threshold ? 0 : 255;
          pixels.data[pixel] = value;
          pixels.data[pixel + 1] = value;
          pixels.data[pixel + 2] = value;
        }
        candidateContext.putImageData(pixels, 0, 0);
      }
      for (const pageSegMode of ['7', '8', '10', '13']) {
        await recognizeCandidate(candidateCanvas, pageSegMode);
      }
    }
    const sourcePixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let channel = 0; channel < 3; channel++) {
      const channelCanvas = document.createElement('canvas');
      channelCanvas.width = canvas.width;
      channelCanvas.height = canvas.height;
      const channelContext = channelCanvas.getContext('2d');
      const channelPixels = channelContext.createImageData(canvas.width, canvas.height);
      for (let pixel = 0; pixel < sourcePixels.data.length; pixel += 4) {
        const value = sourcePixels.data[pixel + channel];
        channelPixels.data[pixel] = value;
        channelPixels.data[pixel + 1] = value;
        channelPixels.data[pixel + 2] = value;
        channelPixels.data[pixel + 3] = sourcePixels.data[pixel + 3];
      }
      channelContext.putImageData(channelPixels, 0, 0);
      for (const pageSegMode of ['7', '8', '10', '13']) {
        await recognizeCandidate(channelCanvas, pageSegMode);
      }
    }
    for (const insetRatio of [0.02, 0.04, 0.06]) {
      const tekInsetX = slotWidth * insetRatio;
      const tekInsetY = cropCanvas.height * insetRatio;
      const tekSourceWidth = slotWidth - tekInsetX * 2;
      const tekSourceHeight = cropCanvas.height - tekInsetY * 2;
      const tekScale = Math.max(8, Math.min(16, 3072 / tekSourceWidth));
      const tekCanvas = document.createElement('canvas');
      tekCanvas.width = Math.round(tekSourceWidth * tekScale);
      tekCanvas.height = Math.round(tekSourceHeight * tekScale);
      const tekContext = tekCanvas.getContext('2d');
      tekContext.imageSmoothingEnabled = false;
      tekContext.filter = 'grayscale(1) contrast(2) brightness(1.1)';
      tekContext.drawImage(
        cropCanvas,
        index * slotWidth + tekInsetX,
        tekInsetY,
        tekSourceWidth,
        tekSourceHeight,
        0,
        0,
        tekCanvas.width,
        tekCanvas.height
      );
      for (const pageSegMode of ['7', '8', '10', '13']) {
        await recognizeCandidate(tekCanvas, pageSegMode);
      }
    }
    const smoothCanvas = document.createElement('canvas');
    smoothCanvas.width = canvas.width;
    smoothCanvas.height = canvas.height;
    const smoothContext = smoothCanvas.getContext('2d');
    smoothContext.imageSmoothingEnabled = true;
    smoothContext.imageSmoothingQuality = 'high';
    smoothContext.drawImage(
      cropCanvas,
      index * slotWidth + insetX,
      insetY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      smoothCanvas.width,
      smoothCanvas.height
    );
    const smoothPixels = smoothContext.getImageData(
      0, 0, smoothCanvas.width, smoothCanvas.height
    );
    for (let pixel = 0; pixel < smoothPixels.data.length; pixel += 4) {
      const luminance = smoothPixels.data[pixel] * 0.299 +
        smoothPixels.data[pixel + 1] * 0.587 + smoothPixels.data[pixel + 2] * 0.114;
      const value = luminance > 245 ? 255 : 0;
      smoothPixels.data[pixel] = value;
      smoothPixels.data[pixel + 1] = value;
      smoothPixels.data[pixel + 2] = value;
    }
    smoothContext.putImageData(smoothPixels, 0, 0);
    for (const pageSegMode of ['7', '10']) {
      await recognizeCandidate(smoothCanvas, pageSegMode, true);
    }
    const guessedId = guessColorIdFromSwatch(cropCanvas, index, slotWidth);
    candidates.sort((a, b) => {
      const aMatchesSwatch = guessedId && a.text === guessedId;
      const bMatchesSwatch = guessedId && b.text === guessedId;
      if (aMatchesSwatch !== bMatchesSwatch) return aMatchesSwatch ? -1 : 1;
      return b.confidence - a.confidence;
    });
    if (guessedId) {
      colorIds[index] = candidates.find(candidate => candidate.text === guessedId)?.text ||
        guessedId;
    } else {
      colorIds[index] = candidates[0]?.text || '';
    }
  }
  return colorIds;
}

function getColorPalette() {
  const colors = getAllArkColors()
    .filter(color => /^#[0-9a-f]{6}$/i.test(color.hex));
  const unique = new Map();
  for (const color of colors) {
    const key = color.hex.toUpperCase();
    if (!unique.has(key)) {
      unique.set(key, {
        id: color.id,
        ids: [color.id],
        rgb: [
          parseInt(key.slice(1, 3), 16),
          parseInt(key.slice(3, 5), 16),
          parseInt(key.slice(5, 7), 16)
        ]
      });
    } else {
      unique.get(key).ids.push(color.id);
    }
  }
  return Array.from(unique.values());
}

function findCryopodColorSwatches(image, expectedCount) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth || image.width;
  canvas.height = image.naturalHeight || image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const analysisScale = Math.min(1, 1000 / Math.max(canvas.width, canvas.height));
  const analysisCanvas = document.createElement('canvas');
  analysisCanvas.width = Math.max(1, Math.round(canvas.width * analysisScale));
  analysisCanvas.height = Math.max(1, Math.round(canvas.height * analysisScale));
  const analysisContext = analysisCanvas.getContext('2d', { willReadFrequently: true });
  analysisContext.drawImage(canvas, 0, 0, analysisCanvas.width, analysisCanvas.height);
  const pixels = analysisContext.getImageData(
    0, 0, analysisCanvas.width, analysisCanvas.height
  ).data;
  const palette = getColorPalette();
  const minRunWidth = Math.max(8, Math.round(analysisCanvas.width * 0.018));
  const left = Math.round(analysisCanvas.width * 0.025);
  const right = analysisCanvas.width - left;
  let best = null;

  for (let y = Math.floor(analysisCanvas.height * 0.34);
    y < analysisCanvas.height * 0.44; y++) {
    const runs = [];
    let activeId = -1;
    let activeStart = left;
    let distanceTotal = 0;
    let activeDistance = 0;
    for (let x = left; x < right; x++) {
      const pixel = (y * analysisCanvas.width + x) * 4;
      const red = pixels[pixel], green = pixels[pixel + 1], blue = pixels[pixel + 2];
      let closest = -1, closestDistanceSquared = Infinity;
      for (let colorIndex = 0; colorIndex < palette.length; colorIndex++) {
        const rgb = palette[colorIndex].rgb;
        const redDelta = red - rgb[0], greenDelta = green - rgb[1], blueDelta = blue - rgb[2];
        const distanceSquared = redDelta * redDelta +
          greenDelta * greenDelta + blueDelta * blueDelta;
        if (distanceSquared < closestDistanceSquared) {
          closest = colorIndex;
          closestDistanceSquared = distanceSquared;
        }
      }
      const colorId = closestDistanceSquared <= 784 ? palette[closest].id : -1;
      if (colorId !== activeId) {
        if (activeId >= 0 && x - activeStart >= minRunWidth) {
          runs.push({ id: activeId, x: activeStart, width: x - activeStart });
          distanceTotal += activeDistance;
        }
        activeId = colorId;
        activeStart = x;
        activeDistance = 0;
      }
      if (colorId >= 0) activeDistance += Math.sqrt(closestDistanceSquared);
    }
    if (activeId >= 0 && right - activeStart >= minRunWidth) {
      runs.push({ id: activeId, x: activeStart, width: right - activeStart });
      distanceTotal += activeDistance;
    }
    if (runs.length !== expectedCount) continue;

    const coveredWidth = runs.reduce((total, run) => total + run.width, 0);
    const coverage = coveredWidth / (right - left);
    if (coverage < 0.65) continue;
    const score = coveredWidth - distanceTotal / Math.max(1, coveredWidth);
    if (!best || score > best.score) best = { y, runs, score };
  }

  if (!best) return null;
  const top = Math.max(0, Math.floor(best.y / analysisScale) - 2);
  const bandHeight = Math.max(16, Math.round(canvas.height * 0.05));
  const bottom = Math.min(canvas.height, top + bandHeight);
  return {
    canvas,
    y: top,
    height: bottom - top,
    runs: best.runs.map(run => ({
      id: run.id,
      x: Math.floor(run.x / analysisScale),
      width: Math.ceil(run.width / analysisScale)
    }))
  };
}

function getSwatchRgbFromRegion(imageData, imageWidth, x, y, width, height) {
  const channels = [[], [], []];
  const left = Math.max(0, Math.floor(x + width * 0.12));
  const right = Math.min(imageWidth, Math.ceil(x + width * 0.88));
  const top = Math.max(0, Math.floor(y + height * 0.12));
  const bottom = Math.ceil(y + height * 0.88);
  const centerTop = y + height * 0.34;
  const centerBottom = y + height * 0.66;
  for (let sampleY = top; sampleY < bottom; sampleY++) {
    if (sampleY >= centerTop && sampleY < centerBottom) continue;
    for (let sampleX = left; sampleX < right; sampleX++) {
      const pixel = (sampleY * imageWidth + sampleX) * 4;
      for (let channel = 0; channel < 3; channel++) {
        channels[channel].push(imageData[pixel + channel]);
      }
    }
  }
  return channels.map(values => {
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  });
}

function guessColorIdFromRegion(rgb) {
  const closest = getColorPalette().map(color => ({
    id: color.id,
    ids: color.ids,
    distance: Math.hypot(...color.rgb.map((value, index) => value - rgb[index]))
  })).sort((a, b) => a.distance - b.distance);
  if (!closest[0] || closest[0].ids.length > 1 || closest[0].distance > 35 ||
    closest[1].distance - closest[0].distance < 4) return '';
  return String(closest[0].id);
}

async function recognizeCryopodColorIds(worker, image, species, croppedColorImage = false) {
  const regionMap = typeof ASA_COLOR_REGIONS === 'undefined'
    ? null
    : ASA_COLOR_REGIONS[species.toUpperCase().replace(/\s+/g, ' ').trim()];
  if (!regionMap || !regionMap.length) {
    return {
      colorIds: Array(6).fill(''),
      warning: `「${species}」のカラーリージョン対応がありません。カラーIDを手入力してください。`
    };
  }

  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const swatches = croppedColorImage
    ? {
      canvas: image,
      y: 0,
      height: imageHeight,
      runs: Array.from({ length: regionMap.length }, (_, index) => {
        const x = Math.floor(index * imageWidth / regionMap.length);
        const right = Math.floor((index + 1) * imageWidth / regionMap.length);
        return { x, width: right - x };
      })
    }
    : findCryopodColorSwatches(image, regionMap.length);
  if (!swatches) {
    const colorIds = Array(6).fill('');
    regionMap.forEach(region => { colorIds[region] = ''; });
    regionMap.forEach(region => {
      for (let index = 0; index < 6; index++) {
        if (!regionMap.includes(index)) colorIds[index] = '0';
      }
    });
    return {
      colorIds,
      warning: `カラー枠を${regionMap.length}個として特定できませんでした。リージョン位置を確認してください。`
    };
  }

  const imageData = swatches.canvas.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, swatches.canvas.width, swatches.canvas.height).data;
  const colorIds = Array(6).fill('0');
  let unresolved = false;
  for (let index = 0; index < swatches.runs.length; index++) {
    const run = swatches.runs[index];
    const x = Math.max(0, run.x - 1);
    const width = Math.min(swatches.canvas.width - x, run.width + 2);
    const crop = document.createElement('canvas');
    crop.width = width;
    crop.height = swatches.height;
    crop.getContext('2d').drawImage(
      swatches.canvas,
      x,
      swatches.y,
      width,
      swatches.height,
      0,
      0,
      width,
      swatches.height
    );
    const scale = Math.max(2, Math.min(6, Math.floor(320 / width)));
    const enlarged = document.createElement('canvas');
    enlarged.width = crop.width * scale;
    enlarged.height = crop.height * scale;
    const enlargedContext = enlarged.getContext('2d');
    enlargedContext.imageSmoothingEnabled = false;
    enlargedContext.drawImage(crop, 0, 0, enlarged.width, enlarged.height);

    const candidates = [];
    for (const pageSegMode of ['7', '8', '10']) {
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: pageSegMode
      });
      const result = await worker.recognize(enlarged);
      const text = result.data.text.trim().replace(/\s/g, '');
      if (/^\d{1,3}$/.test(text) &&
        getAllArkColors().some(color => color.id === Number(text))) {
        candidates.push({ text, confidence: result.data.confidence || 0 });
      }
    }
    candidates.sort((a, b) => b.confidence - a.confidence);

    const rgb = getSwatchRgbFromRegion(
      imageData,
      swatches.canvas.width,
      run.x,
      swatches.y,
      run.width,
      swatches.height
    );
    const guessedId = guessColorIdFromRegion(rgb);
    let recognizedId = candidates.find(candidate => {
      const color = getAllArkColors().find(item => item.id === Number(candidate.text));
      if (!color) return false;
      const distance = Math.hypot(...color.hex.slice(1).match(/.{2}/g)
        .map((value, channel) => parseInt(value, 16) - rgb[channel]));
      return distance <= 35 && candidate.confidence >= (guessedId ? 15 : 25);
    })?.text;
    const colorId = recognizedId || guessedId;
    if (!colorId) unresolved = true;
    colorIds[regionMap[index]] = colorId;
  }

  return {
    colorIds,
    warning: unresolved
      ? '一部のカラーIDを特定できませんでした。空欄のカラーを確認してください。'
      : ''
  };
}

function detectCryopodGender(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth || image.width;
  canvas.height = image.naturalHeight || image.height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const x = Math.floor(canvas.width * 0.03);
  const y = Math.floor(canvas.height * 0.12);
  const width = Math.ceil(canvas.width * 0.05);
  const height = Math.ceil(canvas.height * 0.07);
  const pixels = context.getImageData(x, y, width, height).data;
  let pink = 0, cyan = 0;
  for (let pixel = 0; pixel < pixels.length; pixel += 4) {
    const red = pixels[pixel], green = pixels[pixel + 1], blueChannel = pixels[pixel + 2];
    if (red > 110 && blueChannel > 80 && red > green * 1.35 && blueChannel > green * 1.25) pink++;
    if (green > 100 && blueChannel > 100 &&
      green > red * 1.35 && blueChannel > red * 1.35) cyan++;
  }
  if (pink > 20 && pink > cyan * 1.5) return 'F';
  if (cyan > 20 && cyan > pink * 1.5) return 'M';
  return '';
}

function parseCryopodScreenshotText(text, gender = '') {
  const normalizedText = text.normalize('NFKC');
  const colorSection = normalizedText.split('[COLOR IDS OCR]')[1] || '';
  const sourceText = normalizedText.split('[COLOR IDS OCR]')[0]
    .replace('[CRYOPOD OCR]', '');
  const lines = sourceText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const title = lines.map(line => line.match(
    /^(.+?)\s*-\s*LVL\s*(\d{1,3})\s*\(([^)]+)\)/i
  )).find(Boolean);
  const result = {};
  if (title) {
    result.name = title[1].trim();
    result.species = title[3].trim().toUpperCase().replace(/\s+/g, ' ');
    result.level = Number(title[2]);
  }
  const genderSection = normalizedText.split('[GENDER OCR]')[1] || '';
  const detectedGender = gender ||
    genderSection.split(/\r?\n/).map(line => line.trim()).find(Boolean);
  if (detectedGender === 'F' || detectedGender === 'M') {
    result.gender = detectedGender;
  }

  const mutationText = sourceText.replace(/([OQ])\s*(?=Mutations?\b)/gi, '0');
  const mutationCounts = Array.from(mutationText.matchAll(/(\d+)\s*Mutations?/gi));
  if (mutationCounts.length >= 2) {
    result.mutFemale = Number(mutationCounts[0][1]);
    result.mutMale = Number(mutationCounts[1][1]);
  }
  const maternalMutation = mutationText.match(/(\d+)\s*Mutations?\s*\(Mat\.\)/i);
  const paternalMutation = mutationText.match(/(\d+)\s*Mutations?\s*\(Pat\.\)/i);
  if (maternalMutation) result.mutFemale = Number(maternalMutation[1]);
  if (paternalMutation) result.mutMale = Number(paternalMutation[1]);

  const statLines = lines.filter(line => !/Mutations?|Cryopod|重量\s*:/i.test(line));
  const pairGroups = statLines.map(line => {
    const pairs = [];
    const pairPattern = /(-?\d[\d,]*(?:\.\d+)?)\s*\/\s*(-?\d[\d,]*(?:\.\d+)?)/g;
    let match;
    while ((match = pairPattern.exec(line)) !== null) {
      pairs.push({
        value: Number(match[2].replace(/,/g, '')),
        left: Number(match[1].replace(/,/g, ''))
      });
    }
    return { line, pairs };
  }).filter(group => group.pairs.length);

  const firstPairGroup = pairGroups.find(group => group.pairs.length >= 2);
  if (firstPairGroup) {
    result.hp = firstPairGroup.pairs[0].value;
    result.stamina = firstPairGroup.pairs[1].value;
  }
  const weightGroup = pairGroups.find(group =>
    group !== firstPairGroup && group.pairs.length === 1 && /%/.test(group.line)
  ) || pairGroups.find(group => group !== firstPairGroup && group.pairs.length === 1);
  if (weightGroup) {
    result.weight = weightGroup.pairs[0].value;
    const melee = weightGroup.line.match(/(\d[\d,]*(?:\.\d+)?)\s*%/);
    if (melee) result.meleePct = Number(melee[1].replace(/,/g, ''));
  }

  const nextPairGroup = pairGroups.find(group =>
    group !== firstPairGroup && group !== weightGroup && group.pairs.length >= 2
  );
  const oxygenUnavailable = /\bN\s*\/\s*A\b/i.test(sourceText);
  if (oxygenUnavailable) {
    result.oxygen = 0;
    if (nextPairGroup) result.food = nextPairGroup.pairs[0].value;
  } else if (nextPairGroup) {
    result.oxygen = nextPairGroup.pairs[0].value;
    result.food = nextPairGroup.pairs[1].value;
  }

  const colorLine = colorSection.split(/\r?\n/).map(line => line.trim()).find(Boolean);
  if (colorLine) {
    result.colors = colorLine.split(',').map(value => {
      const trimmed = value.trim();
      return trimmed && /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : null;
    });
  }
  return result;
}

async function recognizeNumericText(image, originalImage, croppedColorCanvas) {
  const worker = await window.Tesseract.createWorker('eng', 1, {
    logger: message => {
      if (message.status === 'recognizing text' && message.progress) {
        setOcrStatus(`数字を読み取り中... ${Math.round(message.progress * 100)}%`);
      }
    }
  });
  try {
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789.,/%:()NA',
      tessedit_pageseg_mode: '6'
    });
    const statsCanvas = document.createElement('canvas');
    statsCanvas.width = image.width;
    statsCanvas.height = Math.round(image.height * 0.5);
    const statsContext = statsCanvas.getContext('2d');
    statsContext.drawImage(
      image,
      0,
      Math.round(image.height * 0.28),
      image.width,
      statsCanvas.height,
      0,
      0,
      statsCanvas.width,
      statsCanvas.height
    );
    const result = await worker.recognize(statsCanvas);
    const colorIds = Array(6).fill('');
    const gender = detectGenderFromIcon(originalImage);
    if (croppedColorCanvas) {
      colorIds.splice(0, colorIds.length, ...await recognizeColorCrop(worker, croppedColorCanvas));
    } else if (originalImage.width / originalImage.height < 0.9) {
      const positions = [
        [17, 25], [42, 25], [68, 25], [93, 27], [120, 25], [145, 30]
      ];
      const cropY = 250, cropHeight = 18, scale = Math.max(1, Math.min(16, 3072 / originalImage.width));
      for (let index = 0; index < positions.length; index++) {
        const [cropX, cropWidth] = positions[index];
        if (!hasColorPatch(originalImage, cropX, cropWidth)) {
          colorIds[index] = '0';
          continue;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(cropWidth * originalImage.width / 192 * scale);
        canvas.height = Math.round(cropHeight * originalImage.height / 302 * scale);
        const context = canvas.getContext('2d');
        context.filter = 'grayscale(1) contrast(2) brightness(1.1)';
        const x = cropX * originalImage.width / 192;
        const y = cropY * originalImage.height / 302;
        const width = cropWidth * originalImage.width / 192;
        const height = cropHeight * originalImage.height / 302;
        context.drawImage(originalImage, x, y, width, height, 0, 0, canvas.width, canvas.height);
        await worker.setParameters({
          tessedit_char_whitelist: '0123456789',
          tessedit_pageseg_mode: ['8', '8', '8', '10', '8', '10'][index]
        });
        const colorResult = (await worker.recognize(canvas)).data.text.trim();
        if (/^\d{1,3}$/.test(colorResult) && (colorResult === '0' ||
          getAllArkColors().some(color => color.id === Number(colorResult)))) {
          colorIds[index] = colorResult;
        }
      }
    }
    return { text: result.data.text.trim(), colorIds, gender };
  } finally {
    await worker.terminate();
  }
}

function prepareOcrImage(file, croppedImage = null) {
  const prepare = image => {
    // スマホの超高画質画像を適切なサイズ（横幅最大1400px）に抑えてメモリ落ちとモアレを防ぐ
    const targetWidth = 1400;
    const scale = image.width > targetWidth
      ? targetWidth / image.width
      : Math.min(2, targetWidth / image.width);

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('画像を処理できませんでした。');

    // context.filterを使わず普通に描画してからピクセル操作で白黒・コントラスト調整する
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const contrast = 1.5; // コントラスト倍率
    const intercept = 128 * (1 - contrast);

    for (let i = 0; i < data.length; i += 4) {
      // グレースケール化
      let gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      // コントラスト強調
      gray = Math.min(255, Math.max(0, gray * contrast + intercept));
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
    context.putImageData(imageData, 0, 0);

    return { canvas, originalImage: image };
  };

  if (croppedImage) {
    try {
      return Promise.resolve(prepare(croppedImage));
    } catch (error) {
      return Promise.reject(error);
    }
  }
  const image = new Image();
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    image.onload = () => {
      URL.revokeObjectURL(url);
      try {
        resolve(prepare(image));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('画像を開けませんでした。別の画像を選択してください。'));
    };
    image.src = url;
  });
}


function parseDinoScreenshotText(text) {
  const normalizedText = text.normalize('NFKC');
  const [primaryText, numericText = ''] = normalizedText.split(NUMERIC_OCR_MARKER);
  const lines = primaryText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const allLines = normalizedText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const result = {};
  const headerPattern = /^(.+?)\s*(?:[-–—:：]\s*)?(?:Lv\.?|レベル)\s*[:：]?\s*(\d{1,3})\b/i;
  for (const line of lines) {
    const header = line.match(headerPattern);
    if (header) {
      result.species = header[1]
        .replace(/^\s*\d+\s+/, '')
        .replace(/^[\s、，,:：|{}【】-]+|[\s:：-]+$/g, '')
        .replace(/([\u3040-\u30ff\u3400-\u9fff])\s+([\u3040-\u30ff\u3400-\u9fff])/g, '$1$2')
        .trim();
      result.name = result.species;
      result.level = Number(header[2]);
      break;
    }
  }

  if (/\bFemale\b|♀|メス/i.test(normalizedText)) result.gender = 'F';
  else if (/\bMale\b|♂|オス/i.test(normalizedText)) result.gender = 'M';
  const genderSection = normalizedText.split('[GENDER OCR]')[1];
  if (!result.gender && genderSection) {
    const iconGender = genderSection.split(/\r?\n/).map(line => line.trim()).find(Boolean);
    if (iconGender === 'F' || iconGender === 'M') result.gender = iconGender;
  }

  const statKeys = ['hp', 'stamina', null, 'food', 'weight', 'oxygen'];
  const extractStatPairs = source => {
    const pairs = [];
    const pairPattern = /(-?\d[\d,]*(?:\.\d+)?)\s*[\/／]\s*(-?\d[\d,]*(?:\.\d+)?)/g;
    for (const rawLine of source.split(/\r?\n/)) {
      const line = rawLine.split('(')[0].split('[')[0];
      if (/mutation|変異/i.test(line)) continue;
      pairPattern.lastIndex = 0;
      let match;
      while ((match = pairPattern.exec(line)) !== null) {
        const left = match[1].replace(/,/g, '');
        const right = match[2].replace(/,/g, '');
        pairs.push({
          left: Number(left),
          right: Number(right),
          leftHasDecimal: /[.,]/.test(left),
          rightHasDecimal: /[.,]/.test(right)
        });
      }
    }
    return pairs;
  };
  const primaryPairs = extractStatPairs(primaryText);
  const numericPairs = extractStatPairs(numericText);
  const statPairs = numericPairs.length >= statKeys.length ? numericPairs : primaryPairs;
  const oxygenUnavailable = /\bN\s*\/\s*A\b/i.test(`${primaryText}\n${numericText}`);
  if (oxygenUnavailable) result.oxygen = 0;
  statKeys.forEach((key, index) => {
    if (!key || (key === 'oxygen' && oxygenUnavailable)) return;
    const candidate = statPairs[index];
    if (candidate && !candidate.rightHasDecimal && candidate.right >= 1000) {
      const decimalAdjusted = candidate.right / 10;
      if (candidate.left > 0 &&
        Math.abs(decimalAdjusted - candidate.left) / decimalAdjusted <= 0.2) {
        result[key] = decimalAdjusted;
        return;
      }
    }
    if (candidate) result[key] = candidate.rightHasDecimal
      ? candidate.right
      : (candidate.leftHasDecimal ? candidate.left : candidate.right);
  });
  const meleeMatch = numericText.match(/(-?\d[\d,]*(?:\.\d+)?)\s*%/) ||
    primaryText.match(/(-?\d[\d,]*(?:\.\d+)?)\s*%/);
  if (meleeMatch) result.meleePct = Number(meleeMatch[1].replace(/,/g, ''));

  const colorLines = allLines.map(line => ({
    line,
    values: (line.match(/\d+(?:[.,]\d+)?/g) || []).map(Number)
  })).filter(item => !item.line.includes('/') && !item.line.includes('%') &&
    item.values.length === 6 && item.values.every(value => Number.isInteger(value) && value >= 0 && value <= 254));
  if (colorLines.length) result.colors = colorLines[colorLines.length - 1].values;
  const colorSection = normalizedText.split('[COLOR IDS OCR]')[1];
  if (colorSection) {
    const colorLine = colorSection.split(/\r?\n/).map(line => line.trim()).find(Boolean);
    const colorValues = (colorLine || '').split(',').map(value => {
      const trimmed = value.trim();
      return trimmed && /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : null;
    });
    if (colorValues.length === 6 && colorValues.every(value => value === null ||
      value === 0 || getAllArkColors().some(color => color.id === value)) &&
      (colorValues.some(value => value !== null) || !result.colors)) {
      result.colors = colorValues;
    }
  }

  const mutationLine = lines.find(line => /mutations?|変異/i.test(line));
  if (mutationLine) {
    const male = mutationLine.match(/(?:♂|\bmale\b|父)\D*(\d+)/i);
    const female = mutationLine.match(/(?:♀|\bfemale\b|母)\D*(\d+)/i);
    const values = (mutationLine.match(/\d+/g) || []).map(Number);
    if (male) result.mutMale = Number(male[1]);
    if (female) result.mutFemale = Number(female[1]);
    if (!male && values.length >= 2) result.mutMale = values[0];
    if (!female && values.length >= 2) result.mutFemale = values[1];
  }
  return result;
}

function applyOcrValues() {
  const isCryopod = ocrResultText.includes('[CRYOPOD OCR]');
  const parsed = isCryopod
    ? parseCryopodScreenshotText(ocrResultText)
    : parseDinoScreenshotText(ocrResultText);
  ocrForm.reset();
  for (const key of ['species', 'name', 'gender', 'level', 'hp', 'stamina', 'oxygen', 'food', 'weight', 'meleePct', 'mutMale', 'mutFemale']) {
    if (parsed[key] !== undefined) ocrForm.elements.namedItem(key).value = parsed[key];
  }
  if (parsed.colors) parsed.colors.forEach((id, index) => {
    if (id !== null) ocrForm.elements.namedItem(`color${index}`).value = id;
  });
  const notices = [];
  if (isCryopod) {
    const notice = ocrResultText.split('[CRYOPOD NOTICE]')[1]?.trim();
    if (notice) notices.push(notice);
    if (!parsed.species) notices.push('種類名を認識できませんでした。手入力してください。');
    if (!parsed.gender) notices.push('性別を認識できませんでした。手入力してください。');
    if (['hp', 'stamina', 'oxygen', 'food', 'weight', 'meleePct', 'mutMale', 'mutFemale']
      .some(key => parsed[key] === undefined)) {
      notices.push('未認識の項目があります。登録前に確認してください。');
    }
  }
  setOcrStatus(
    `読み取れた項目を入力欄に反映しました。不足や誤りがあれば修正してください。${notices.length ? ` ${notices.join(' ')}` : ''}`,
    notices.length > 0
  );
}

function handleOcrImageFile(file) {
  ocrImageInput.value = '';
  ocrCameraInput.value = '';
  selectedOcrFile = file || null;
  runOcrButton.disabled = !file;
  closeImageCropEditor();
  ocrImageCanvas = null;
  resetColorCrop();
  imageCropControls.hidden = !file;
  document.getElementById('image-crop-status').textContent = '';
  colorCropControls.hidden = true;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = file ? URL.createObjectURL(file) : null;
  ocrPreview.hidden = !file;
  if (file) ocrPreview.src = previewUrl;
  setOcrStatus(file ? '写真を選択しました。読み取りを開始できます。' : '');
}

function stopCameraStream() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  cameraPreview.srcObject = null;
  captureCameraButton.disabled = true;
}

function closeCameraDialog() {
  cameraRequestId++;
  stopCameraStream();
  if (cameraDialog.open) cameraDialog.close();
}

async function openCameraDialog(switchCamera = false) {
  cameraDialog.showModal();
  const requestId = ++cameraRequestId;
  cameraStatus.textContent = 'カメラを起動しています...';
  cameraFallbackLabel.hidden = true;
  captureCameraButton.disabled = true;

  try {
    if (!navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('ページ内カメラを利用できません。HTTPS接続をご確認ください。');
    }

    // 背面カメラの一覧を取得（初回のみ）
    if (backCameraDevices.length === 0) {
      // 権限取得のために一度仮起動
      const tempStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      tempStream.getTracks().forEach(t => t.stop());

      const devices = await navigator.mediaDevices.enumerateDevices();
      backCameraDevices = devices.filter(d =>
        d.kind === 'videoinput' &&
        (d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('rear') || d.label.includes('背面'))
      );
      // 背面カメラが複数ある場合、一番最後のIDがメイン（1x広角）であることが多い
      if (backCameraDevices.length > 1) {
        currentBackCameraIndex = backCameraDevices.length - 1;
      }
    }

    if (switchCamera && backCameraDevices.length > 1) {
      currentBackCameraIndex = (currentBackCameraIndex + 1) % backCameraDevices.length;
    }

    stopCameraStream();

    // カメラ指定（複数あればdeviceIdを直接指定）
    const videoConstraints = {
      width: { ideal: 3840 },
      height: { ideal: 2160 },
      focusMode: 'continuous'
    };

    if (backCameraDevices.length > 0) {
      videoConstraints.deviceId = { exact: backCameraDevices[currentBackCameraIndex].deviceId };
    } else {
      videoConstraints.facingMode = 'environment';
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: false
    });

    if (!cameraDialog.open || requestId !== cameraRequestId) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }

    cameraStream = stream;
    cameraPreview.srcObject = cameraStream;
    await cameraPreview.play();

    if (!cameraDialog.open || requestId !== cameraRequestId) {
      stopCameraStream();
      return;
    }

    // 複数カメラがある場合、ダイアログ内に切り替えボタンを自動追加
    let switchBtn = document.getElementById('switch-camera-lens-btn');
    if (backCameraDevices.length > 1) {
      if (!switchBtn) {
        switchBtn = document.createElement('button');
        switchBtn.id = 'switch-camera-lens-btn';
        switchBtn.type = 'button';
        switchBtn.textContent = 'レンズ切替';
        switchBtn.style.marginLeft = '8px';
        switchBtn.addEventListener('click', () => openCameraDialog(true));
        captureCameraButton.parentNode.insertBefore(switchBtn, captureCameraButton.nextSibling);
      }
      switchBtn.textContent = `レンズ切替 (${currentBackCameraIndex + 1}/${backCameraDevices.length})`;
    }

    captureCameraButton.disabled = false;
    cameraStatus.textContent =
      '枠は目安です。画面が枠内に収まらなくても構いません。中央線に合わせて傾きを整えてください。';
  } catch (error) {
    if (!cameraDialog.open || requestId !== cameraRequestId) return;
    stopCameraStream();
    cameraStatus.textContent =
      `カメラを起動できませんでした: ${error.message} 端末カメラを使うか、写真を選択してください。`;
    cameraFallbackLabel.hidden = false;
  }
}

async function captureCameraImage() {
  if (!cameraStream) {
    cameraStatus.textContent = 'カメラ映像を準備できません。少し待ってからお試しください。';
    return;
  }
  const requestId = cameraRequestId;
  captureCameraButton.disabled = true;
  cameraStatus.textContent = '高画質で撮影しています...';

  try {
    let blob = null;
    const track = cameraStream.getVideoTracks()[0];

    // 1. Android Chrome等で使える静止画直接撮影（超高画質）を試す
    if (track && 'ImageCapture' in window) {
      try {
        const imageCapture = new window.ImageCapture(track);
        // 最大解像度を取得して撮影
        const capabilities = await imageCapture.getPhotoCapabilities().catch(() => ({}));
        const photoSettings = {};
        if (capabilities.imageWidth && capabilities.imageWidth.max) {
          photoSettings.imageWidth = capabilities.imageWidth.max;
        }
        if (capabilities.imageHeight && capabilities.imageHeight.max) {
          photoSettings.imageHeight = capabilities.imageHeight.max;
        }
        blob = await imageCapture.takePhoto(photoSettings);
      } catch (e) {
        console.warn('ImageCaptureでの撮影に失敗したためvideoから切り出します:', e);
      }
    }

    // 2. 非対応端末・失敗時のみ従来のvideoキャプチャを使う（フォールバック）
    if (!blob) {
      if (!cameraPreview.videoWidth || !cameraPreview.videoHeight) {
        throw new Error('カメラ映像が取得できませんでした。');
      }
      const canvas = document.createElement('canvas');
      canvas.width = cameraPreview.videoWidth;
      canvas.height = cameraPreview.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('撮影画像を作成できませんでした。');
      context.drawImage(cameraPreview, 0, 0, canvas.width, canvas.height);
      blob = await new Promise((resolve, reject) => {
        canvas.toBlob(imageBlob => {
          if (imageBlob) resolve(imageBlob);
          else reject(new Error('撮影画像を保存できませんでした。'));
        }, 'image/jpeg', 0.95);
      });
    }

    if (!cameraDialog.open || requestId !== cameraRequestId) return;
    const file = new File([blob], `camera-${Date.now()}.jpg`, {
      type: blob.type || 'image/jpeg'
    });
    closeCameraDialog();
    handleOcrImageFile(file);
  } catch (error) {
    if (!cameraDialog.open || requestId !== cameraRequestId) return;
    cameraStatus.textContent = `撮影に失敗しました: ${error.message}`;
    captureCameraButton.disabled = !cameraStream;
  }
}


ocrImageInput.addEventListener('change', () => {
  handleOcrImageFile(ocrImageInput.files[0] || null);
});
ocrCameraInput.addEventListener('change', () => {
  const file = ocrCameraInput.files[0] || null;
  if (!file) return;
  closeCameraDialog();
  handleOcrImageFile(file);
});
document.getElementById('open-camera-btn').addEventListener('click', () => openCameraDialog(false));
document.getElementById('cancel-camera-btn').addEventListener('click', closeCameraDialog);
captureCameraButton.addEventListener('click', captureCameraImage);
cameraDialog.addEventListener('close', () => {
  cameraRequestId++;
  stopCameraStream();
});

document.getElementById('open-image-crop-btn').addEventListener('click', async () => {
  if (!previewUrl) return;
  const button = document.getElementById('open-image-crop-btn');
  button.disabled = true;
  try {
    await loadCropperLibrary();
    openImageCropEditor();
  } catch (error) {
    setOcrStatus(`画像トリミングの準備に失敗しました: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('use-image-crop-btn').addEventListener('click', () => {
  if (!cropperInstance) return;
  const croppedCanvas = cropperInstance.getCroppedCanvas({
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high'
  });
  if (!croppedCanvas) {
    imageCropDialogStatus.textContent =
      '画像をトリミングできませんでした。範囲を選び直してください。';
    return;
  }
  ocrImageCanvas = croppedCanvas;
  ocrPreview.src = croppedCanvas.toDataURL('image/png');
  colorCropControls.hidden = false;
  resetColorCrop('必要に応じてカラーIDの行を切り出してください。');
  document.getElementById('image-crop-status').textContent =
    'トリミングした画像を読み取りに使います。もう一度調整することもできます。';
  closeImageCropEditor();
});

document.getElementById('cancel-image-crop-btn').addEventListener('click', closeImageCropEditor);

document.getElementById('open-color-crop-btn').addEventListener('click', async () => {
  if (!previewUrl) return;
  const button = document.getElementById('open-color-crop-btn');
  button.disabled = true;
  try {
    await loadCropperLibrary();
    openColorCropEditor();
  } catch (error) {
    setOcrStatus(`画像切り出しの準備に失敗しました: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('use-color-crop-btn').addEventListener('click', () => {
  if (!cropperInstance) return;
  const cropData = cropperInstance.getData();
  if (cropData.height <= 0 || cropData.width / cropData.height < 4) {
    colorCropDialogStatus.textContent =
      'カラーIDの横一列だけを切り出してください（幅が高さの4倍以上）。';
    return;
  }
  const scale = cropData.width < 800 ? Math.ceil(800 / cropData.width) : 1;
  const croppedCanvas = cropperInstance.getCroppedCanvas({
  width: Math.round(cropData.width * scale),
  height: Math.round(cropData.height * scale),
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high'
  });
  if (!croppedCanvas) {
    colorCropDialogStatus.textContent =
      'カラー欄を切り出せませんでした。範囲を選び直してください。';
    return;
  }
  colorCropCanvas = croppedCanvas;
  colorCropPreview.src = croppedCanvas.toDataURL('image/png');
  colorCropPreview.hidden = false;
  clearColorCropButton.disabled = false;
  document.getElementById('color-crop-status').textContent =
    'カラーIDの範囲を設定しました。次の読み取りでこの範囲を使います。';
  document.getElementById('open-color-crop-btn').textContent = 'カラー範囲を調整する';
  closeColorCropEditor();
});

document.getElementById('cancel-color-crop-btn').addEventListener('click', closeColorCropEditor);
clearColorCropButton.addEventListener('click', () => {
  resetColorCrop('カラー範囲をクリアしました。全体画像からカラーを自動検出します。');
});

runOcrButton.addEventListener('click', async () => {
  const file = selectedOcrFile;
  if (!file || !file.type.startsWith('image/')) {
    setOcrStatus('画像ファイルを選択してください。', true);
    return;
  }
  ocrForm.reset();
  runOcrButton.disabled = true;
  setOcrStatus('OCRエンジンを準備中です。初回はデータの取得に時間がかかります。');
  try {
    const worker = await getOcrWorker();
    await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' });
    const image = await prepareOcrImage(file, ocrImageCanvas);
    const result = await worker.recognize(image.canvas);
    const gender = detectCryopodGender(image.originalImage);
    const initialData = parseCryopodScreenshotText(result.data.text, gender);
    const colorResult = initialData.species
      ? await recognizeCryopodColorIds(
        worker,
        colorCropCanvas || image.originalImage,
        initialData.species,
        Boolean(colorCropCanvas)
      )
      : {
        colorIds: Array(6).fill(''),
        warning: '種類名を認識できないためカラーリージョンを特定できませんでした。'
      };
    const notice = [
      colorResult.warning,
      !initialData.species ? 'タイトルの「- LVL 数値 (種名)」を認識できませんでした。' : ''
    ].filter(Boolean).join(' ');
    ocrResultText = `[CRYOPOD OCR]\n${result.data.text.trim()}\n[GENDER OCR]\n${gender}\n[COLOR IDS OCR]\n${colorResult.colorIds.join(',')}\n[CRYOPOD NOTICE]\n${notice}`;
    applyOcrValues();
  } catch (error) {
    setOcrStatus(`OCRに失敗しました: ${error.message}`, true);
  } finally {
    runOcrButton.disabled = false;
  }
});

function colorRecordFromId(id) {
  if (id === 0) return { id: 0, r: 0, g: 0, b: 0, rawR: 0, rawG: 0, rawB: 0, rawA: 1 };
  const color = getAllArkColors().find(item => item.id === id);
  if (!color) return null;
  const [rawR, rawG, rawB] = color.lin;
  return {
    id, r: linearToSrgb255(rawR), g: linearToSrgb255(rawG), b: linearToSrgb255(rawB),
    rawR, rawG, rawB, rawA: id >= 128 ? 1 : 0
  };
}

ocrForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!ocrForm.reportValidity()) return;

  const values = Object.fromEntries(new FormData(ocrForm).entries());
  const colorIds = Array.from({ length: 6 }, (_, index) => Number(values[`color${index}`]));
  const colors = colorIds.map(colorRecordFromId);
  if (colors.some(color => color === null)) {
    setOcrStatus('カラーIDに登録されていない値があります。0〜100または128〜254から選んでください。', true);
    return;
  }

  const maleMutations = Number(values.mutMale);
  const femaleMutations = Number(values.mutFemale);
  const dino = {
    id: `ocr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    fileName: 'スマートフォンOCR',
    source: 'ocr',
    importedAt: Date.now(),
    name: values.name.trim(),
    species: values.species.trim(),
    genderCode: values.gender,
    gender: values.gender === 'F' ? 'メス ♀' : 'オス ♂',
    level: Number(values.level),
    hp: Number(values.hp),
    stamina: Number(values.stamina),
    oxygen: Number(values.oxygen),
    food: Number(values.food),
    weight: Number(values.weight),
    meleePct: Number(values.meleePct),
    mutMale: maleMutations,
    mutFemale: femaleMutations,
    mutTotal: maleMutations + femaleMutations,
    colors
  };
  dinoList.push(dino);
  selectedSpecies = dino.species;
  saveToStorage();
  ensureSelectedSpecies();
  document.getElementById('reset-filters-btn').click();
  renderSpeciesTabs();
  refreshCurrentView();
  setOcrStatus(`${dino.name}（Lv${dino.level}）を恐竜一覧に登録しました。`);
  ocrRegistration.open = false;
});

window.parseDinoScreenshotText = parseDinoScreenshotText;
window.parseCryopodScreenshotText = parseCryopodScreenshotText;
