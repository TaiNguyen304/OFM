// Đọc file Excel câu hỏi sử dụng SheetJS toàn cục (window.XLSX từ ./js/vendor/xlsx.full.min.js).

function cellToString(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).trim();
  return String(val).trim();
}

function findSheetByNames(workbook, candidates) {
  const normalizedMap = new Map();
  for (const name of workbook.SheetNames) {
    normalizedMap.set(name.trim().toLowerCase(), name);
  }
  for (const cand of candidates) {
    const matched = normalizedMap.get(cand.trim().toLowerCase());
    if (matched) {
      return workbook.Sheets[matched];
    }
  }
  return null;
}

function sheetToRows(sheet) {
  if (!sheet || !window.XLSX) return [];
  return window.XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
}

function findHeaderRowIndex(rows, matchFn) {
  const limit = Math.min(rows.length, 5);
  for (let i = 0; i < limit; i += 1) {
    const r = rows[i] ?? [];
    if (matchFn(r.map(cellToString))) {
      return i;
    }
  }
  return 0;
}

function parseKhoiDong(workbook) {
  const result = {
    player1: [],
    player2: [],
    player3: [],
    player4: [],
    player5: [],
    common: [],
  };

  const sheet = findSheetByNames(workbook, ['Khởi động', 'Khoi dong', 'KhoiDong']);
  if (!sheet) return result;

  const rows = sheetToRows(sheet);
  if (rows.length <= 1) return result;

  const headerIdx = findHeaderRowIndex(rows, (cells) =>
    cells.some((c) => c.toLowerCase().includes('câu hỏi')),
  );

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const q1 = cellToString(row[0]);
    const a1 = cellToString(row[1]);
    if (q1 || a1) result.player1.push({ question: q1, answer: a1 });

    const q2 = cellToString(row[2]);
    const a2 = cellToString(row[3]);
    if (q2 || a2) result.player2.push({ question: q2, answer: a2 });

    const q3 = cellToString(row[4]);
    const a3 = cellToString(row[5]);
    if (q3 || a3) result.player3.push({ question: q3, answer: a3 });

    const q4 = cellToString(row[6]);
    const a4 = cellToString(row[7]);
    if (q4 || a4) result.player4.push({ question: q4, answer: a4 });

    const q5 = cellToString(row[8]);
    const a5 = cellToString(row[9]);
    if (q5 || a5) result.player5.push({ question: q5, answer: a5 });

    const qc = cellToString(row[10]);
    const ac = cellToString(row[11]);
    if (qc || ac) result.common.push({ question: qc, answer: ac });
  }

  return result;
}

function parseVcnv(workbook) {
  const items = [];
  let vcnvImageLink = '';

  const sheet = findSheetByNames(workbook, [
    'Vượt chướng ngại vật',
    'Vuot chuong ngai vat',
    'VCNV',
  ]);
  if (!sheet) return { items, vcnvImageLink };

  const rows = sheetToRows(sheet);
  if (rows.length <= 1) return { items, vcnvImageLink };

  const headerIdx = findHeaderRowIndex(rows, (cells) =>
    cells.some((c) => c.toLowerCase().includes('câu số') || c.toLowerCase().includes('số ký tự')),
  );

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const questionNumber = cellToString(row[0]);
    const rawCountStr = cellToString(row[1]);
    const parsedCount = rawCountStr !== '' ? Number(rawCountStr) : NaN;
    const question = cellToString(row[2]);
    const answer = cellToString(row[3]);
    const imageLink = cellToString(row[4]);

    if (!vcnvImageLink && imageLink) {
      vcnvImageLink = imageLink;
    }

    if (!questionNumber && !question && !answer) continue;

    const charCount =
      Number.isFinite(parsedCount) && parsedCount > 0
        ? Math.floor(parsedCount)
        : answer.replace(/\s+/g, '').length;

    items.push({
      questionNumber,
      charCount,
      question,
      answer,
      imageLink,
    });
  }

  return { items, vcnvImageLink };
}

function parseTangToc(workbook) {
  const items = [];
  const sheet = findSheetByNames(workbook, ['Tăng tốc', 'Tang toc', 'TangToc']);
  if (!sheet) return items;

  const rows = sheetToRows(sheet);
  if (rows.length <= 1) return items;

  const headerIdx = findHeaderRowIndex(rows, (cells) =>
    cells.some((c) => c.toLowerCase().includes('câu hỏi')),
  );

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const questionNumber = cellToString(row[0]);
    const question = cellToString(row[1]);
    const answer = cellToString(row[2]);
    const mediaLink = cellToString(row[3]);

    if (!questionNumber && !question && !answer && !mediaLink) continue;

    items.push({
      questionNumber,
      question,
      answer,
      mediaLink,
    });
  }

  return items;
}

function parseVeDich(workbook) {
  const items = [];
  const sheet = findSheetByNames(workbook, ['Về đích', 'Ve dich', 'VeDich']);
  if (!sheet) return items;

  const rows = sheetToRows(sheet);
  if (rows.length <= 1) return items;

  const headerIdx = findHeaderRowIndex(rows, (cells) =>
    cells.some((c) => c.toLowerCase().includes('mức điểm') || c.toLowerCase().includes('lĩnh vực')),
  );

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const questionNumber = cellToString(row[0]);
    const category = cellToString(row[1]);
    const points = cellToString(row[2]);
    const question = cellToString(row[3]);
    const answer = cellToString(row[4]);
    const mediaLink = cellToString(row[5]);

    if (!questionNumber && !category && !points && !question && !answer && !mediaLink) {
      continue;
    }

    items.push({
      questionNumber,
      category,
      points,
      question,
      answer,
      mediaLink,
    });
  }

  return items;
}

function parseChp(workbook) {
  const items = [];
  const sheet = findSheetByNames(workbook, ['CHP', 'Câu hỏi phụ', 'Cau hoi phu']);
  if (!sheet) return items;

  const rows = sheetToRows(sheet);
  if (rows.length <= 1) return items;

  const headerIdx = findHeaderRowIndex(rows, (cells) =>
    cells.some((c) => c.toLowerCase().includes('câu hỏi')),
  );

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const question = cellToString(row[0]);
    const answer = cellToString(row[1]);

    if (!question && !answer) continue;
    items.push({ question, answer });
  }

  return items;
}

export async function parseQuestionExcel(file) {
  if (!window.XLSX) {
    throw new Error('Thư viện đọc Excel chưa sẵn sàng.');
  }
  const buffer = await file.arrayBuffer();
  const workbook = window.XLSX.read(buffer, { type: 'array' });

  const khoiDong = parseKhoiDong(workbook);
  const { items: vuotChuongNgaiVat, vcnvImageLink } = parseVcnv(workbook);
  const tangToc = parseTangToc(workbook);
  const veDich = parseVeDich(workbook);
  const chp = parseChp(workbook);

  return {
    fileName: file.name,
    importedAt: Date.now(),
    khoiDong,
    vuotChuongNgaiVat,
    vcnvImageLink: vcnvImageLink || undefined,
    tangToc,
    veDich,
    chp,
  };
}
