import * as XLSX from 'xlsx';
import type {
  BasicQuestion,
  QuestionBank,
  TangTocItem,
  VeDichItem,
  VuotChuongNgaiVatItem,
} from './shared/views';

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function normalizeKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function findSheet(
  workbook: XLSX.WorkBook,
  expectedNames: string[],
  fallbackIndex: number,
): XLSX.WorkSheet | null {
  const normalizedTargets = expectedNames.map(normalizeKey);
  for (const sheetName of workbook.SheetNames) {
    const key = normalizeKey(sheetName);
    if (normalizedTargets.includes(key)) {
      return workbook.Sheets[sheetName] ?? null;
    }
  }
  const fallbackName = workbook.SheetNames[fallbackIndex];
  return fallbackName ? (workbook.Sheets[fallbackName] ?? null) : null;
}

function sheetToRows(sheet: XLSX.WorkSheet | null): unknown[][] {
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
}

export async function parseQuestionExcel(file: File): Promise<QuestionBank> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  if (!workbook.SheetNames.length) {
    throw new Error('File Excel không có sheet nào.');
  }

  const khoiDongSheet = findSheet(workbook, ['Khởi động', 'Khoi dong'], 0);
  const vcnvSheet = findSheet(
    workbook,
    ['Vượt chướng ngại vật', 'Vuot chuong ngai vat', 'VCNV'],
    1,
  );
  const tangTocSheet = findSheet(workbook, ['Tăng tốc', 'Tang toc'], 2);
  const veDichSheet = findSheet(workbook, ['Về đích', 'Ve dich'], 3);
  const chpSheet = findSheet(
    workbook,
    ['CHP', 'Câu hỏi phụ', 'Cau hoi phu'],
    4,
  );

  // Sheet 1: Khởi động
  // Row 0: Thí sinh 1 | "" | Thí sinh 2 | "" | Thí sinh 3 | "" | Thí sinh 4 | "" | Lượt chung (hoặc có thêm Thí sinh 5)
  // Row 1: Câu hỏi | Đáp án | ...
  const kdRows = sheetToRows(khoiDongSheet);
  const player1: BasicQuestion[] = [];
  const player2: BasicQuestion[] = [];
  const player3: BasicQuestion[] = [];
  const player4: BasicQuestion[] = [];
  const player5: BasicQuestion[] = [];
  const common: BasicQuestion[] = [];

  const headerRow0 = kdRows[0] ?? [];
  const kdGroups: Array<{ target: BasicQuestion[]; qCol: number; aCol: number }> = [];

  const maxCols = Math.max(headerRow0.length, 10);
  for (let col = 0; col < maxCols; col += 2) {
    const label = normalizeKey(cellToString(headerRow0[col]));
    if (label.includes('luot chung') || label.includes('chung')) {
      kdGroups.push({ target: common, qCol: col, aCol: col + 1 });
    } else if (label.includes('5')) {
      kdGroups.push({ target: player5, qCol: col, aCol: col + 1 });
    } else if (label.includes('4')) {
      kdGroups.push({ target: player4, qCol: col, aCol: col + 1 });
    } else if (label.includes('3')) {
      kdGroups.push({ target: player3, qCol: col, aCol: col + 1 });
    } else if (label.includes('2')) {
      kdGroups.push({ target: player2, qCol: col, aCol: col + 1 });
    } else if (label.includes('1')) {
      kdGroups.push({ target: player1, qCol: col, aCol: col + 1 });
    } else if (col === 0) {
      kdGroups.push({ target: player1, qCol: 0, aCol: 1 });
    } else if (col === 2) {
      kdGroups.push({ target: player2, qCol: 2, aCol: 3 });
    } else if (col === 4) {
      kdGroups.push({ target: player3, qCol: 4, aCol: 5 });
    } else if (col === 6) {
      kdGroups.push({ target: player4, qCol: 6, aCol: 7 });
    } else if (col === 8) {
      kdGroups.push({ target: common, qCol: 8, aCol: 9 });
    }
  }

  for (let r = 2; r < kdRows.length; r += 1) {
    const row = kdRows[r] ?? [];
    for (const group of kdGroups) {
      const question = cellToString(row[group.qCol]);
      const answer = cellToString(row[group.aCol]);
      if (question || answer) {
        group.target.push({ question, answer });
      }
    }
  }

  // Sheet 2: Vượt chướng ngại vật (Số câu hỏi | Số ký tự | Câu hỏi | Đáp án | Link ảnh ở ô E2)
  const vcnvE2Cell = vcnvSheet?.['E2'] as
    | { v?: unknown; w?: string; l?: { Target?: string } }
    | undefined;
  const vcnvRows = sheetToRows(vcnvSheet);
  const vcnvE2Raw =
    cellToString(vcnvE2Cell?.v) ||
    cellToString(vcnvE2Cell?.w) ||
    cellToString(vcnvE2Cell?.l?.Target) ||
    cellToString(vcnvRows[1]?.[4]);
  const vuotChuongNgaiVat: VuotChuongNgaiVatItem[] = [];
  for (let r = 1; r < vcnvRows.length; r += 1) {
    const row = vcnvRows[r] ?? [];
    const questionNumber = cellToString(row[0]);
    const charCountRaw = Number(cellToString(row[1]));
    const question = cellToString(row[2]);
    const answer = cellToString(row[3]);
    const imageLink = r === 1 ? vcnvE2Raw : cellToString(row[4]);

    if (question || answer || imageLink) {
      vuotChuongNgaiVat.push({
        questionNumber: questionNumber || String(r),
        charCount: Number.isFinite(charCountRaw)
          ? charCountRaw
          : answer.replace(/\s+/g, '').length,
        question,
        answer,
        imageLink,
      });
    }
  }

  // Sheet 3: Tăng tốc (Số câu hỏi | Câu hỏi | Đáp án | Link media)
  const ttRows = sheetToRows(tangTocSheet);
  const tangToc: TangTocItem[] = [];
  for (let r = 1; r < ttRows.length; r += 1) {
    const row = ttRows[r] ?? [];
    const questionNumber = cellToString(row[0]);
    const question = cellToString(row[1]);
    const answer = cellToString(row[2]);
    const mediaLink = cellToString(row[3]);

    if (question || answer || mediaLink) {
      tangToc.push({
        questionNumber: questionNumber || String(r),
        question,
        answer,
        mediaLink,
      });
    }
  }

  // Sheet 4: Về đích (Số câu hỏi | Lĩnh vực | Mức điểm | Câu hỏi | Đáp án | Link media)
  const vdRows = sheetToRows(veDichSheet);
  const veDich: VeDichItem[] = [];
  for (let r = 1; r < vdRows.length; r += 1) {
    const row = vdRows[r] ?? [];
    const questionNumber = cellToString(row[0]);
    const category = cellToString(row[1]);
    const points = cellToString(row[2]);
    const question = cellToString(row[3]);
    const answer = cellToString(row[4]);
    const mediaLink = cellToString(row[5]);

    if (category || points || question || answer || mediaLink) {
      veDich.push({
        questionNumber: questionNumber || String(r),
        category,
        points,
        question,
        answer,
        mediaLink,
      });
    }
  }

  // Sheet 5: CHP (Câu hỏi | Đáp án)
  const chpRows = sheetToRows(chpSheet);
  const chp: BasicQuestion[] = [];
  for (let r = 1; r < chpRows.length; r += 1) {
    const row = chpRows[r] ?? [];
    const question = cellToString(row[0]);
    const answer = cellToString(row[1]);

    if (question || answer) {
      chp.push({ question, answer });
    }
  }

  const totalItems =
    player1.length +
    player2.length +
    player3.length +
    player4.length +
    player5.length +
    common.length +
    vuotChuongNgaiVat.length +
    tangToc.length +
    veDich.length +
    chp.length;

  if (totalItems === 0) {
    throw new Error(
      'Không tìm thấy câu hỏi hợp lệ theo mẫu (Khởi động, Vượt chướng ngại vật, Tăng tốc, Về đích, CHP).',
    );
  }

  return {
    fileName: file.name,
    importedAt: Date.now(),
    khoiDong: {
      player1,
      player2,
      player3,
      player4,
      ...(player5.length > 0 ? { player5 } : {}),
      common,
    },
    vuotChuongNgaiVat,
    ...(vcnvE2Raw ? { vcnvImageLink: vcnvE2Raw } : {}),
    tangToc,
    veDich,
    chp,
  };
}
