const ocrImageInput = document.getElementById('ocr-image-input');
const ocrCameraInput = document.getElementById('ocr-camera-input');
const ocrPreview = document.getElementById('ocr-image-preview');
const runOcrButton = document.getElementById('run-ocr-btn');
const ocrStatus = document.getElementById('ocr-status');
const ocrForm = document.getElementById('ocr-entry-form');
const ocrRegistration = document.getElementById('ocr-registration');
const ocrMethodSelect = document.getElementById('ocr-method');
const maturityPercentInput = ocrForm.elements.namedItem('babyAgePercent');
const maturitySliderInput = ocrForm.elements.namedItem('babyAgeSlider');
const geminiApiKeyField = document.getElementById('gemini-api-key-field');
const geminiApiKeyInput = document.getElementById('gemini-api-key');
const GEMINI_API_KEY_STORAGE_KEY = 'asa_gemini_api_key_v1';
const GEMINI_REQUEST_TIMEOUT_MS = 20_000;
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
let colorCropSourceUrl = null;
let ocrImageCanvas = null;
let colorCropCanvas = null;
let ocrResultText = '';
const NUMERIC_OCR_MARKER = '[NUMERIC OCR]';

function getDefaultMaturityPercent(stage) {
  return ({ BABY: 5, JUVENILE: 30, ADOLESCENT: 75 })[stage] ?? 100;
}

function setMaturityPercent(value) {
  maturityPercentInput.value = value;
  maturitySliderInput.value = value;
}

maturityPercentInput.addEventListener('input', () => {
  maturitySliderInput.value = maturityPercentInput.value;
});
maturitySliderInput.addEventListener('input', () => {
  maturityPercentInput.value = maturitySliderInput.value;
});

function isGeminiMode() {
  return ocrMethodSelect.value === 'gemini';
}

function updateOcrModeControls() {
  const geminiMode = isGeminiMode();
  geminiApiKeyField.hidden = !geminiMode;
  geminiApiKeyInput.required = geminiMode;
  colorCropControls.hidden = geminiMode || !ocrImageCanvas;
  runOcrButton.disabled = !selectedOcrFile ||
    (geminiMode && !geminiApiKeyInput.value.trim());
}

function setOcrStatus(message, isError = false) {
  ocrStatus.textContent = message;
  ocrStatus.classList.toggle('error', isError);
}

function loadImageFile(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('画像を開けませんでした。別の画像を選択してください。'));
    };
    image.src = url;
  });
}

async function createGeminiImagePart(file) {
  const image = ocrImageCanvas || await loadImageFile(file);
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const scale = Math.min(1, 2048 / Math.max(imageWidth, imageHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(imageWidth * scale));
  canvas.height = Math.max(1, Math.round(imageHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Geminiに送る画像を準備できませんでした。');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const [, data] = canvas.toDataURL('image/jpeg', 0.9).split(',');
  if (!data) throw new Error('Geminiに送る画像を変換できませんでした。');
  return { inlineData: { mimeType: 'image/jpeg', data } };
}

function validateGeminiResult(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Geminiの応答形式が正しくありません。');
  }
  const result = {};
  for (const key of ['species', 'name']) {
    if (typeof value[key] === 'string' && value[key].trim()) {
      result[key] = value[key].trim();
    }
  }
  if (value.gender === 'F' || value.gender === 'M') result.gender = value.gender;
  const babyStage = typeof value.babyStage === 'string'
    ? value.babyStage.trim().toUpperCase()
    : '';
  if (['BABY', 'JUVENILE', 'ADOLESCENT'].includes(babyStage)) {
    result.babyStage = babyStage;
  }

  const numericFields = {
    level: number => Number.isInteger(number) && number >= 1,
    hp: number => Number.isFinite(number) && number >= 0,
    stamina: number => Number.isFinite(number) && number >= 0,
    oxygen: number => Number.isFinite(number) && number >= 0,
    food: number => Number.isFinite(number) && number >= 0,
    weight: number => Number.isFinite(number) && number >= 0,
    meleePct: number => Number.isFinite(number) && number >= 0,
    mutMale: number => Number.isInteger(number) && number >= 0,
    mutFemale: number => Number.isInteger(number) && number >= 0
  };
  for (const [key, isValid] of Object.entries(numericFields)) {
    if (typeof value[key] === 'number' && isValid(value[key])) result[key] = value[key];
  }

  if (Array.isArray(value.colors) && value.colors.length === 6) {
    result.colors = value.colors.map(id => {
      if (id === 0) return 0;
      if (Number.isInteger(id) && getAllArkColors().some(color => color.id === id)) return id;
      return null;
    });
  }
  return result;
}

function applyGeminiRegionMap(value) {
  if (
    typeof value.species !== 'string' ||
    !Array.isArray(value.colors) ||
    value.colors.length !== 6 ||
    typeof getCreatureRegions !== 'function'
  ) {
    return value;
  }
  const activeRegions = new Set(getCreatureRegions(value.species));
  return {
    ...value,
    colors: value.colors.map((colorId, index) =>
      activeRegions.has(index) ? colorId : 0
    )
  };
}

function applyGeminiValues(value, models, usedModel) {
  const parsed = validateGeminiResult(value);
  ocrForm.reset();
  const fieldKeys = [
    'species', 'name', 'gender', 'level', 'hp', 'stamina', 'oxygen', 'food',
    'weight', 'meleePct', 'mutMale', 'mutFemale'
  ];
  const missingFields = [];
  const fieldLabels = {
    species: '種類名',
    name: '名前',
    gender: '性別',
    level: 'レベル',
    hp: '体力',
    stamina: 'スタミナ',
    oxygen: '酸素量',
    food: '食料',
    weight: '重量',
    meleePct: '近接攻撃力',
    mutMale: '父の変異数',
    mutFemale: '母の変異数'
  };
  for (const key of fieldKeys) {
    if (parsed[key] !== undefined) ocrForm.elements.namedItem(key).value = parsed[key];
    else missingFields.push(fieldLabels[key]);
  }
  setMaturityPercent(getDefaultMaturityPercent(parsed.babyStage));
  if (parsed.colors) {
    parsed.colors.forEach((id, index) => {
      if (id !== null) ocrForm.elements.namedItem(`color${index}`).value = id;
      else missingFields.push(`R${index}カラーID`);
    });
  } else {
    missingFields.push('カラーID（R0〜R5）');
  }
  const failedModels = models.slice(0, models.indexOf(usedModel));
  const fallbackNotice = failedModels.length
    ? `${failedModels.join('、')}で解析できなかったため、${usedModel}で解析しました。`
    : '';
  const notice = [
    fallbackNotice,
    missingFields.length
      ? `読み取れない項目があります（${missingFields.join('、')}）。登録前に確認してください。`
      : '読み取れた項目を入力欄に反映しました。登録前に内容を確認してください。'
  ].filter(Boolean).join(' ');
  setOcrStatus(notice, missingFields.length > 0);
}

async function requestGeminiModel(model, apiKey, prompt, imagePart) {
  const abortController = new AbortController();
  const timeoutId = window.setTimeout(
    () => abortController.abort(),
    GEMINI_REQUEST_TIMEOUT_MS
  );
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, imagePart] }],
          generationConfig: { responseMimeType: 'application/json' }
        }),
        signal: abortController.signal
      }
    );
    let payload;
    try {
      payload = await response.json();
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      payload = null;
    }
    if (!response.ok) {
      const detail = payload && payload.error && payload.error.message;
      throw new Error(detail || `Gemini APIでエラーが発生しました（HTTP ${response.status}）。`);
    }
    const responseText = payload && payload.candidates &&
      payload.candidates[0] && payload.candidates[0].content &&
      payload.candidates[0].content.parts &&
      payload.candidates[0].content.parts.find(part => typeof part.text === 'string')?.text;
    if (!responseText) {
      const blockReason = payload && payload.promptFeedback && payload.promptFeedback.blockReason;
      throw new Error(blockReason
        ? `Geminiが画像を処理できませんでした（${blockReason}）。`
        : 'Geminiから解析結果が返されませんでした。');
    }
    let parsed;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      throw new Error('Geminiの応答をJSONとして読み取れませんでした。');
    }
    validateGeminiResult(parsed);
    return parsed;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(`${model}への要求が20秒でタイムアウトしました。`);
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function recognizeWithGemini(file, apiKey) {
  const regionsHint = typeof ASA_COLOR_REGIONS !== 'undefined'
    ? JSON.stringify(ASA_COLOR_REGIONS)
    : '{}';
  const prompt = [
    '画像はARK: Survival Ascendedのクライオポッド内の恐竜情報画面です。',
    '最初に画面上部のタイトル行を確認してください。タイトルは「状態 名前 - LVL レベル (種類名)」または「名前 - LVL レベル (種類名)」の形式です。',
    'タイトルの名前部分にBABY、JUVENILE、ADOLESCENTがあれば、最初に現れた1つをbabyStageに設定し、nameからその状態語だけを取り除いてください。該当がなければbabyStageはnullです。',
    'nameは状態語を除いた「- LVL」より前、levelは「LVL」の直後の数値、speciesはレベルの後にある最後の括弧内だけから読み取ってください。',
    '例:「Rocky - LVL 135 (Rex)」ならnameは「Rocky」、levelは135、speciesは「REX」です。',
    '名前から種類を推測したり、種類名を別名に翻訳したりしないでください。英字の種類名は大文字にし、判読できない場合はnullにしてください。',
    '画像内で確認できる情報だけを読み取り、推測で補わず、次のJSONオブジェクトだけを返してください。',
    'キー: species (恐竜の種類名), name (恐竜の名前), babyStage (BABY/JUVENILE/ADOLESCENTまたはnull), gender (メスならF、オスならM、不明ならnull),',
    'level (レベル), hp, stamina, oxygen, food, weight, meleePct (近接攻撃力のパーセント数値),',
    'mutMale (父の変異数), mutFemale (母の変異数), colors (カラーIDをn個並べた配列)。',
    'カラー枠は画面に表示されているカラー枠の数字を左から順に読み取り、その恐竜の有効リージョン位置に配置してください。無効なリージョン（枠がない場所）は 0 を入れてください。',
    '有効なリージョンが少ない場合、１枠の幅が広くなっていることがあります。',
    '種名が有効リージョン定義にない場合は、R0からR5まですべて有効として扱ってください。',
    `有効リージョン定義: ${regionsHint}`,
    '読み取れない値はnullにし、数値に単位やカンマを含めないでください。',
    '酸素量が画面でN/Aの場合はoxygenを0にしてください。',
    'カラーIDが見えない場合はcolorsを[null,null,null,null,null,null]にしてください。'
  ].join(' ');
  const models = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-flash-latest'
  ];
  const imagePart = await createGeminiImagePart(file);
  let parsed;
  let usedModel;
  const errors = [];
  for (let index = 0; index < models.length; index++) {
    const model = models[index];
    try {
      parsed = await requestGeminiModel(model, apiKey, prompt, imagePart);
      parsed = applyGeminiRegionMap(parsed);
      usedModel = model;
      break;
    } catch (error) {
      errors.push(`${model}: ${error.message}`);
      if (index < models.length - 1) {
        setOcrStatus(`${model}で解析できなかったため、${models[index + 1]}で再試行しています。`);
      }
    }
  }
  if (!usedModel) {
    throw new Error(`Geminiの解析に失敗しました: ${errors.join('。')}`);
  }
  applyGeminiValues(parsed, models, usedModel);
  try {
    localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, apiKey);
  } catch (error) {
    setOcrStatus(
      `${ocrStatus.textContent} APIキーをこのブラウザーに保存できませんでした: ${error.message}`,
      true
    );
  }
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

function setCropRotationButtonsEnabled(editor, enabled) {
  editor.querySelectorAll('[data-crop-rotate]').forEach(button => {
    button.disabled = !enabled;
  });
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

imageCropEditor.addEventListener('close', () => {
  destroyCropperInstance();
  setCropRotationButtonsEnabled(imageCropEditor, false);
});
colorCropEditor.addEventListener('close', () => {
  destroyCropperInstance();
  setCropRotationButtonsEnabled(colorCropEditor, false);
});

function openImageCropEditor() {
  closeColorCropEditor();
  closeImageCropEditor();
  setCropRotationButtonsEnabled(imageCropEditor, false);
  imageCropEditor.showModal();
  const sourceUrl = ocrImageCanvas
    ? ocrImageCanvas.toDataURL('image/png')
    : previewUrl;
  const initializeCropper = () => {
    if (cropperInstance || !imageCropEditor.open) return;
    cropperInstance = new window.Cropper(imageCropImage, {
      viewMode: 1,
      autoCropArea: 0.36,
      background: false,
      dragMode: 'crop',
      guides: true,
      zoomable: true,
      zoomOnTouch: true,
      zoomOnWheel: true,
      wheelZoomRatio: 0.05,
      cropBoxResizable: true,
      ready: () => {
        const canvasData = cropperInstance.getCanvasData();
        const cropSize = Math.min(canvasData.width, canvasData.height) * 0.6;
        cropperInstance.setCropBoxData({
          left: canvasData.left + (canvasData.width - cropSize) / 2,
          top: canvasData.top + (canvasData.height - cropSize) / 2,
          width: cropSize,
          height: cropSize
        });
        setCropRotationButtonsEnabled(imageCropEditor, true);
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
  setCropRotationButtonsEnabled(colorCropEditor, false);
  colorCropEditor.showModal();
  colorCropSourceUrl = ocrImageCanvas
    ? ocrImageCanvas.toDataURL('image/png')
    : previewUrl;
  const initializeCropper = () => {
    if (cropperInstance || !colorCropEditor.open) return;
    cropperInstance = new window.Cropper(colorCropImage, {
      viewMode: 1,
      autoCropArea: 0.8,
      background: false,
      dragMode: 'crop',
      guides: true,
      zoomable: true,
      zoomOnTouch: true,
      zoomOnWheel: true,
      wheelZoomRatio: 0.05,
      cropBoxResizable: true,
      ready: () => {
        const canvasData = cropperInstance.getCanvasData();
        const cropWidth = canvasData.width * 0.8;
        const cropHeight = Math.min(20, canvasData.height);
        cropperInstance.setCropBoxData({
          left: canvasData.left + (canvasData.width - cropWidth) / 2,
          top: canvasData.top + (canvasData.height - cropHeight) / 2,
          width: cropWidth,
          height: cropHeight
        });
        setCropRotationButtonsEnabled(colorCropEditor, true);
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
  return distance <= 55;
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
  if (!closest[0] || closest[0].distance > 55 ||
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

    const edgeCanvas = document.createElement('canvas');
    edgeCanvas.width = canvas.width;
    edgeCanvas.height = canvas.height;
    const edgeContext = edgeCanvas.getContext('2d');
    edgeContext.drawImage(canvas, 0, 0);

    const edgeImgData = edgeContext.getImageData(0, 0, edgeCanvas.width, edgeCanvas.height);
    const src = edgeImgData.data;
    const w = edgeCanvas.width;
    const h = edgeCanvas.height;

    // まずグレースケール配列を作る
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      gray[i] = src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114;
    }

    // 周囲（上下左右数ピクセル）の平均明るさと比較し、一定以上暗い場所（文字の黒縁）を黒にする
    const radius = Math.max(3, Math.round(w * 0.04));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let count = 0;
        for (let dy = -radius; dy <= radius; dy += 2) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -radius; dx <= radius; dx += 2) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            sum += gray[ny * w + nx];
            count++;
          }
        }
        const localMean = sum / count;
        const current = gray[y * w + x];
        // 周囲の平均より 12 以上暗ければ文字の縁（黒）、そうでなければ背景（白）
        const val = (localMean - current) > 12 ? 0 : 255;
        const p = (y * w + x) * 4;
        src[p] = val;
        src[p + 1] = val;
        src[p + 2] = val;
      }
    }
    edgeContext.putImageData(edgeImgData, 0, 0);

    // 抽出した黒縁画像で認識を試す
    for (const pageSegMode of ['7', '8', '10']) {
      await recognizeCandidate(edgeCanvas, pageSegMode);
    }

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
  const regionMap = typeof getCreatureRegions === 'function'
    ? getCreatureRegions(species)
    : (typeof ASA_COLOR_REGIONS !== 'undefined'
      ? ASA_COLOR_REGIONS[species.toUpperCase().replace(/\s+/g, ' ').trim()]
      : null);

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
    for (let index = 0; index < 6; index++) {
      if (!regionMap.includes(index)) colorIds[index] = '0';
    }
    return {
      colorIds,
      warning: `カラー枠を${regionMap.length}個として特定できませんでした。「カラーID欄を切り出す」をお試しください。`
    };
  }

  const imageData = swatches.canvas.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, swatches.canvas.width, swatches.canvas.height).data;

  const colorIds = Array(6).fill('0');
  let unresolved = false;

  for (let index = 0; index < swatches.runs.length; index++) {
    const run = swatches.runs[index];
    // 左右の黒枠線を「1」や「3」と誤認識するのを防ぐため、左右16%・上下12%をカット
    const marginX = Math.max(3, Math.round(run.width * 0.16));
    const marginY = Math.max(2, Math.round(swatches.height * 0.12));
    const x = Math.max(0, run.x + marginX);
    const y = Math.max(0, swatches.y + marginY);
    const width = Math.max(8, run.width - marginX * 2);
    const height = Math.max(8, swatches.height - marginY * 2);

    const scale = Math.max(4, Math.min(8, Math.floor(320 / width)));
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = width * scale;
    baseCanvas.height = height * scale;
    const baseCtx = baseCanvas.getContext('2d');
    baseCtx.imageSmoothingEnabled = true;
    baseCtx.imageSmoothingQuality = 'high';
    baseCtx.drawImage(swatches.canvas, x, y, width, height, 0, 0, baseCanvas.width, baseCanvas.height);

    const srcImg = baseCtx.getImageData(0, 0, baseCanvas.width, baseCanvas.height);
    const d = srcImg.data;
    const w = baseCanvas.width;
    const h = baseCanvas.height;

    // 枠の四隅（背景部分）の平均輝度を取得
    let bgSum = 0, bgCount = 0;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (px < w * 0.15 || px > w * 0.85 || py < h * 0.15 || py > h * 0.85) {
          const p = (py * w + px) * 4;
          bgSum += d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114;
          bgCount++;
        }
      }
    }
    const bgLum = bgCount > 0 ? bgSum / bgCount : 128;

    // パターンA：暗い背景上の「白い文字」を抽出
    const brightTextCanvas = document.createElement('canvas');
    brightTextCanvas.width = w;
    brightTextCanvas.height = h;
    const brightCtx = brightTextCanvas.getContext('2d');
    const brightImg = brightCtx.createImageData(w, h);

    // パターンB：明るい背景（36の白など）上の「暗い文字/縁取り」を抽出
    const darkTextCanvas = document.createElement('canvas');
    darkTextCanvas.width = w;
    darkTextCanvas.height = h;
    const darkCtx = darkTextCanvas.getContext('2d');
    const darkImg = darkCtx.createImageData(w, h);

    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      const lum = d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114;

      const valA = (lum - bgLum) > 18 ? 0 : 255;
      brightImg.data[p] = brightImg.data[p + 1] = brightImg.data[p + 2] = valA;
      brightImg.data[p + 3] = 255;

      // 白背景(36)の薄いグレー縁取りも拾えるようしきい値を 16 に設定
      const valB = (bgLum - lum) > 16 ? 0 : 255;
      darkImg.data[p] = darkImg.data[p + 1] = darkImg.data[p + 2] = valB;
      darkImg.data[p + 3] = 255;
    }
    brightCtx.putImageData(brightImg, 0, 0);
    darkCtx.putImageData(darkImg, 0, 0);

    const candidates = [];
    const canvases = bgLum > 170
      ? [darkTextCanvas, baseCanvas, brightTextCanvas]
      : [brightTextCanvas, baseCanvas, darkTextCanvas];

    for (const targetCanvas of canvases) {
      for (const pageSegMode of ['7', '8']) {
        await worker.setParameters({
          tessedit_char_whitelist: '0123456789',
          tessedit_pageseg_mode: pageSegMode
        });
        const result = await worker.recognize(targetCanvas);
        const text = result.data.text.trim().replace(/\s/g, '');
        if (/^\d{1,3}$/.test(text) &&
          getAllArkColors().some(color => color.id === Number(text))) {
          candidates.push({ text, confidence: result.data.confidence || 0 });
        }
      }
    }
    candidates.sort((a, b) => b.confidence - a.confidence);

    // 枠の背景RGBを取得して、ARKのカラーデータと照合する
    const rgb = getSwatchRgbFromRegion(
      imageData,
      swatches.canvas.width,
      run.x,
      swatches.y,
      run.width,
      swatches.height
    );
    const guessedId = guessColorIdFromRegion(rgb);

    // 1. まず「OCRの候補」の中で、背景のRGB色と矛盾しないもの（色距離65以内）を探す
    let colorId = candidates.find(candidate => {
      const color = getAllArkColors().find(item => item.id === Number(candidate.text));
      if (!color || !/^#[0-9a-f]{6}$/i.test(color.hex)) return false;
      const distance = Math.hypot(...color.hex.slice(1).match(/.{2}/g)
        .map((value, channel) => parseInt(value, 16) - rgb[channel]));
      return distance <= 65 && candidate.confidence >= 15;
    })?.text;

    // 2. 色一致するOCR候補がなければ、背景色からの推測（guessedId）を使う
    if (!colorId && guessedId) {
      colorId = guessedId;
    }

    // 3. それでも決まらず、OCRが極めて高い自信（75以上）で読んだ数字があればそれを採用
    if (!colorId && candidates && candidates.confidence >= 75) {
      colorId = candidates.text;
    }

    if (!colorId) unresolved = true;
    colorIds[regionMap[index]] = colorId || '';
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
    let titleName = title[1].trim();
    const stage = titleName.match(/\b(BABY|JUVENILE|ADOLESCENT)\b/i);
    if (stage) {
      result.babyStage = stage[1].toUpperCase();
      titleName = titleName.replace(stage[0], ' ').replace(/^[\s|:：-]+|[\s|:：-]+$/g, '').trim();
    }
    result.name = titleName;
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
  setMaturityPercent(getDefaultMaturityPercent(parsed.babyStage));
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
  closeImageCropEditor();
  ocrImageCanvas = null;
  resetColorCrop();
  imageCropControls.hidden = !file;
  document.getElementById('image-crop-status').textContent = '';
  updateOcrModeControls();
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = file ? URL.createObjectURL(file) : null;
  ocrPreview.hidden = !file;
  if (file) ocrPreview.src = previewUrl;
  setOcrStatus(file ? '写真を選択しました。読み取りを開始できます。' : '');
}

ocrImageInput.addEventListener('change', () => {
  handleOcrImageFile(ocrImageInput.files[0] || null);
});
ocrCameraInput.addEventListener('change', () => {
  handleOcrImageFile(ocrCameraInput.files[0] || null);
});

document.querySelectorAll('[data-crop-rotate]').forEach(button => {
  button.addEventListener('click', () => {
    if (cropperInstance) cropperInstance.rotate(Number(button.dataset.cropRotate));
  });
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
  updateOcrModeControls();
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

ocrMethodSelect.addEventListener('change', updateOcrModeControls);
geminiApiKeyInput.addEventListener('input', updateOcrModeControls);
document.getElementById('ocr-method-help-btn').addEventListener('click', () => {
  document.getElementById('ocr-method-help').showModal();
});
document.getElementById('close-ocr-method-help-btn').addEventListener('click', () => {
  document.getElementById('ocr-method-help').close();
});
const captureHelpDialog = document.getElementById('ocr-capture-help');
const captureHelpButton = document.getElementById('ocr-capture-help-btn');
function closeCaptureHelpDialog() {
  if (captureHelpDialog.classList.contains('is-fallback-open')) {
    captureHelpDialog.classList.remove('is-fallback-open');
    captureHelpDialog.removeAttribute('open');
    captureHelpButton.focus();
  } else if (typeof captureHelpDialog.close === 'function') {
    captureHelpDialog.close();
  }
}

captureHelpButton.addEventListener('click', () => {
  if (typeof captureHelpDialog.showModal === 'function') {
    captureHelpDialog.showModal();
  } else {
    captureHelpDialog.classList.add('is-fallback-open');
    captureHelpDialog.setAttribute('open', '');
    document.getElementById('close-ocr-capture-help-btn').focus();
  }
});
document.getElementById('close-ocr-capture-help-btn').addEventListener('click', closeCaptureHelpDialog);
captureHelpDialog.addEventListener('keydown', event => {
  if (event.key === 'Escape' && captureHelpDialog.classList.contains('is-fallback-open')) {
    event.preventDefault();
    closeCaptureHelpDialog();
  }
});

try {
  geminiApiKeyInput.value = localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY) || '';
} catch (error) {
  setOcrStatus(`保存済みのGemini APIキーを読み込めませんでした: ${error.message}`, true);
}
updateOcrModeControls();

runOcrButton.addEventListener('click', async () => {
  const file = selectedOcrFile;
  if (!file || !file.type.startsWith('image/')) {
    setOcrStatus('画像ファイルを選択してください。', true);
    return;
  }
  const apiKey = geminiApiKeyInput.value.trim();
  if (isGeminiMode() && !apiKey) {
    setOcrStatus('Gemini APIキーを入力してください。', true);
    return;
  }
  ocrForm.reset();
  runOcrButton.disabled = true;
  if (isGeminiMode()) {
    setOcrStatus('Geminiで画像を解析しています。');
    try {
      await recognizeWithGemini(file, apiKey);
    } catch (error) {
      setOcrStatus(`Geminiの解析に失敗しました: ${error.message}`, true);
    } finally {
      updateOcrModeControls();
    }
    return;
  }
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
    updateOcrModeControls();
  }
});

ocrForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!ocrForm.reportValidity()) return;

  const values = Object.fromEntries(new FormData(ocrForm).entries());
  const colorIds = Array.from({ length: 6 }, (_, index) => Number(values[`color${index}`]));
  const colors = colorIds.map(arkColorRecordFromId);
  if (colors.some(color => color === null)) {
    setOcrStatus('カラーIDに登録されていない値があります。0〜100または128〜254から選んでください。', true);
    return;
  }

  const maleMutations = Number(values.mutMale);
  const femaleMutations = Number(values.mutFemale);
  const species = values.species.trim();
  const importedAt = Date.now();
  const dino = {
    id: `ocr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    fileName: 'スマートフォンOCR',
    source: 'ocr',
    importedAt,
    babyAge: Number(values.babyAgePercent) / 100,
    babyAgeAsOf: importedAt,
    name: values.name.trim(),
    species,
    entityId: getCreatureEntityIdByName(species),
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
