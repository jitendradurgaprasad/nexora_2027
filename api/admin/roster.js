const crypto = require('crypto');
const XLSX = require('xlsx');
const {
  normalizeRollNo,
  extractRollFromMnrEmail,
  parseStrictNumericYear,
  feeForYear,
} = require('../_lib/crypto');
const { getSession, readJsonBody, sendJson } = require('../_lib/http');
const {
  getAllStudents,
  saveStudentsMap,
  deleteStudent,
  clearRoster,
  getUploadedSheets,
  saveUploadedSheet,
  getStorageMode,
} = require('../_lib/store');

function pickField(row, candidates) {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const found = keys.find((k) => k.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === cand);
    if (found !== undefined && row[found] !== undefined && String(row[found]).trim() !== '') {
      return String(row[found]).trim();
    }
  }
  return '';
}

function isValidRollFormat(roll) {
  return /^[a-z0-9]{5,18}$/.test(roll);
}

function normalizeFees(raw) {
  const up = String(raw || '').trim().toUpperCase();
  if (['PAID', 'YES', 'TRUE', '1', 'DONE', 'COMPLETED', 'SUCCESS'].includes(up)) return 'PAID';
  return String(raw || '').trim() || 'UNPAID';
}

function sortStudents(list) {
  return list.sort((a, b) => {
    const ya = Number(a.year) || 1;
    const yb = Number(b.year) || 1;
    if (ya !== yb) return ya - yb;
    return String(a.rollNo).localeCompare(String(b.rollNo), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET' && req.url && req.url.includes('template=1')) {
    const sampleRows = [
      {
        'Roll No': '26rbaim0001',
        Email: '26rbaim0001@mnruniversity.edu.in',
        'Student Name': 'Aarav Sharma',
        Department: 'SOET - CSE (AIML)',
        Year: 1,
        'Fees Status': 'PAID',
      },
      {
        'Roll No': '25rbaim0007',
        Email: '25rbaim0007@mnruniversity.edu.in',
        'Student Name': 'Priya Reddy',
        Department: 'SOET - CSE (AIML)',
        Year: 2,
        'Fees Status': 'PAID',
      },
      {
        'Roll No': '24rbaim0001',
        Email: '24rbaim0001@mnruniversity.edu.in',
        'Student Name': 'Rohan Verma',
        Department: 'SOET - CSE (AIML)',
        Year: 3,
        'Fees Status': 'UNPAID',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'NEXORA_2K27_Roster');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="NEXORA-2K27-Student-Roster-Template.xlsx"');
    res.end(buf);
    return;
  }

  // Strictly Admin-only
  const admin = getSession(req, 'nexora_admin');
  if (!admin || admin.role !== 'admin') {
    return sendJson(res, 401, { error: 'Admin authentication required.' });
  }

  if (req.method === 'GET') {
    const [map, sheets] = await Promise.all([getAllStudents(), getUploadedSheets()]);
    const list = sortStudents(Object.values(map));
    const stats = {
      total: list.length,
      paid: list.filter((s) => s.feesStatus === 'PAID').length,
      unpaid: list.filter((s) => s.feesStatus !== 'PAID').length,
      scanned: list.filter((s) => s.scanned).length,
      pendingRedownloads: list.filter((s) => s.redownloadStatus === 'PENDING').length,
    };
    return sendJson(res, 200, { students: list, stats, sheets, storageMode: getStorageMode() });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const map = await getAllStudents();

    if (body.action === 'toggleFee' && body.rollNo) {
      const roll = normalizeRollNo(body.rollNo);
      const existing = map[roll];
      if (!existing) return sendJson(res, 404, { error: 'Student not found in roster.' });
      existing.feesStatus = existing.feesStatus === 'PAID' ? 'UNPAID' : 'PAID';
      existing.updatedAt = new Date().toISOString();
      await saveStudentsMap(map);
      return sendJson(res, 200, { ok: true, student: existing });
    }

    if ((body.action === 'approveRedownload' || body.action === 'rejectRedownload') && body.rollNo) {
      const roll = normalizeRollNo(body.rollNo);
      const existing = map[roll];
      if (!existing) return sendJson(res, 404, { error: 'Student not found in roster.' });
      existing.redownloadStatus = body.action === 'approveRedownload' ? 'APPROVED' : 'REJECTED';
      existing.updatedAt = new Date().toISOString();
      await saveStudentsMap(map);
      return sendJson(res, 200, { ok: true, student: existing });
    }

    if (body.action === 'deleteStudent' && body.rollNo) {
      const roll = normalizeRollNo(body.rollNo);
      if (!map[roll]) return sendJson(res, 404, { error: 'Student not found in roster.' });
      await deleteStudent(roll);
      return sendJson(res, 200, { ok: true, deletedRollNo: roll });
    }

    if (body.action === 'clearRoster') {
      await clearRoster();
      return sendJson(res, 200, { ok: true });
    }

    if (body.action === 'upsert') {
      const rawEmail = String(body.email || '').trim();
      const emailCheck = extractRollFromMnrEmail(rawEmail);
      if (!rawEmail || !emailCheck.valid) {
        return sendJson(res, 400, {
          error: `Proper university email required (e.g. 26rbaim0001@mnruniversity.edu.in).`,
        });
      }

      const roll = normalizeRollNo(body.rollNo);
      if (!isValidRollFormat(roll)) {
        return sendJson(res, 400, {
          error: `Roll No "${body.rollNo || ''}" must be 5–18 alphanumeric characters without spaces.`,
        });
      }
      if (emailCheck.rollNo !== roll) {
        return sendJson(res, 400, {
          error: `Cross-verification failed: Email prefix "${emailCheck.rollNo}" must match Roll No "${roll}".`,
        });
      }

      const yearNum = parseStrictNumericYear(body.year);
      if (!yearNum) {
        return sendJson(res, 400, { error: 'Year must be a number only (1, 2, or 3).' });
      }

      const name = String(body.name || '').trim() || roll.toUpperCase();
      const department = String(body.department || '').trim() || 'SOET';
      const feesStatus = normalizeFees(body.feesStatus);

      const prev = map[roll] || {};
      map[roll] = {
        ...prev,
        rollNo: roll,
        email: emailCheck.email,
        name,
        department,
        year: yearNum,
        feesStatus,
        feeAmount: feeForYear(yearNum),
        passId: prev.passId || null,
        passDownloaded: Boolean(prev.passDownloaded),
        passDownloadedAt: prev.passDownloadedAt || null,
        redownloadStatus: prev.redownloadStatus || 'NONE',
        redownloadRequestedAt: prev.redownloadRequestedAt || null,
        scanned: Boolean(prev.scanned),
        scannedAt: prev.scannedAt || null,
        scannedBy: prev.scannedBy || null,
        updatedAt: new Date().toISOString(),
      };
      await saveStudentsMap(map);
      return sendJson(res, 200, { ok: true, student: map[roll] });
    }

    // Excel / CSV upload with strict Roll No, Numeric Year, Email validation & deduplication
    if (!body.fileBase64) {
      return sendJson(res, 400, { error: 'Excel fileBase64 is required.' });
    }

    const fileName = String(body.fileName || 'uploaded-roster.xlsx').trim();
    const buffer = Buffer.from(body.fileBase64, 'base64');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      return sendJson(res, 400, { error: 'Uploaded workbook has no sheets.' });
    }
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
    if (!rows.length) {
      return sendJson(res, 400, { error: 'Excel sheet is empty.' });
    }

    const errors = [];
    const seenRolls = new Set();
    const seenEmails = new Set();
    const validSheetRows = [];
    let imported = 0;
    let duplicatesSkipped = 0;

    rows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const rawEmail = pickField(row, ['email', 'universityemail', 'collegeemail', 'mail', 'mnremail']);
      const rawRoll = pickField(row, ['rollno', 'rollnumber', 'roll', 'regno', 'hallticket', 'id']);
      const rawYear = pickField(row, ['year', 'academicyear', 'batchyear', 'yr']);
      const name = pickField(row, ['studentname', 'name', 'fullname', 'student']) || rawRoll || 'Student';
      const department = pickField(row, ['department', 'dept', 'branch', 'course']) || 'SOET';
      const rawFees = pickField(row, ['feesstatus', 'feestatus', 'paymentstatus', 'status', 'paid', 'fees']);

      // 1. Strict Roll No
      const roll = normalizeRollNo(rawRoll);
      if (!roll || !isValidRollFormat(roll)) {
        errors.push(`Row ${rowNum}: Invalid or missing Roll No "${rawRoll}".`);
        return;
      }

      // 2. Strict Email (@mnruniversity.edu.in & prefix === Roll No)
      const emailCheck = extractRollFromMnrEmail(rawEmail);
      if (!rawEmail || !emailCheck.valid) {
        errors.push(`Row ${rowNum}: Invalid email "${rawEmail}" (must be <rollno>@mnruniversity.edu.in).`);
        return;
      }
      if (emailCheck.rollNo !== roll) {
        errors.push(
          `Row ${rowNum}: Cross-verification mismatch — Roll No "${roll}" does not match Email prefix "${emailCheck.rollNo}".`
        );
        return;
      }

      // 3. Strict Numeric Year (1, 2, or 3 only — no letters)
      const yearNum = parseStrictNumericYear(rawYear);
      if (!yearNum) {
        errors.push(`Row ${rowNum}: Year "${rawYear}" must be a number only (1, 2, or 3).`);
        return;
      }

      // 4. Duplicate check within sheet & against existing DB
      if (seenRolls.has(roll) || seenEmails.has(emailCheck.email)) {
        duplicatesSkipped += 1;
        errors.push(`Row ${rowNum}: Duplicate skipped in sheet (${roll}).`);
        return;
      }
      seenRolls.add(roll);
      seenEmails.add(emailCheck.email);

      const feesStatus = normalizeFees(rawFees);
      const prev = map[roll] || {};

      // Deduplicate against already stored students (update existing record instead of creating duplicates)
      const record = {
        ...prev,
        rollNo: roll,
        email: emailCheck.email,
        name,
        department,
        year: yearNum,
        feesStatus,
        feeAmount: feeForYear(yearNum),
        passId: prev.passId || null,
        passDownloaded: Boolean(prev.passDownloaded),
        passDownloadedAt: prev.passDownloadedAt || null,
        redownloadStatus: prev.redownloadStatus || 'NONE',
        redownloadRequestedAt: prev.redownloadRequestedAt || null,
        scanned: Boolean(prev.scanned),
        scannedAt: prev.scannedAt || null,
        scannedBy: prev.scannedBy || null,
        updatedAt: new Date().toISOString(),
      };

      map[roll] = record;
      validSheetRows.push({
        rollNo: record.rollNo,
        email: record.email,
        name: record.name,
        department: record.department,
        year: record.year,
        feesStatus: record.feesStatus,
      });
      imported += 1;
    });

    if (imported > 0) {
      await saveStudentsMap(map);
    }

    const sheetRecord = {
      sheetId: `SH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      fileName,
      uploadedBy: admin.username || 'admin',
      uploadedAt: new Date().toISOString(),
      totalRows: rows.length,
      importedCount: imported,
      duplicatesSkipped,
      errorCount: errors.length,
      rows: validSheetRows,
    };
    await saveUploadedSheet(sheetRecord);

    const list = sortStudents(Object.values(map));
    return sendJson(res, 200, {
      ok: true,
      imported,
      duplicatesSkipped,
      errorCount: errors.length,
      errors,
      total: list.length,
      paid: list.filter((s) => s.feesStatus === 'PAID').length,
      sheet: sheetRecord,
      storageMode: getStorageMode(),
    });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Failed to parse Excel roster.' });
  }
};
