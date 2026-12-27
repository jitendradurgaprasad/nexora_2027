const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

const LOCAL_DB_PATH = process.env.VERCEL
  ? '/tmp/nexora-2k27-db.json'
  : path.join(__dirname, '..', '..', 'data', 'db.json');

function getStorageMode() {
  if (SUPABASE_URL && SUPABASE_KEY) return 'supabase';
  if (KV_URL && KV_TOKEN) return 'upstash-kv';
  return process.env.VERCEL ? 'vercel-ephemeral-tmp' : 'local-file';
}

function readLocalDb() {
  try {
    const dir = path.dirname(LOCAL_DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(LOCAL_DB_PATH)) {
      return { students: {}, passes: {}, otps: {} };
    }
    return JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf8'));
  } catch {
    return { students: {}, passes: {}, otps: {} };
  }
}

function writeLocalDb(db) {
  const dir = path.dirname(LOCAL_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

async function kvCommand(args) {
  const res = await fetch(KV_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`KV error ${res.status}`);
  return res.json();
}

async function supabaseFetch(endpoint, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Supabase error ${res.status}: ${txt}`);
  }
  return res.json();
}

// Unified Store Operations
async function getAllStudents() {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    const rows = await supabaseFetch('nexora_students?select=*');
    const map = {};
    for (const r of rows) {
      map[r.roll_no] = {
        rollNo: r.roll_no,
        email: r.email,
        name: r.name,
        department: r.department,
        year: r.year,
        feesStatus: r.fees_status,
        feeAmount: r.fee_amount,
        passId: r.pass_id,
        scanned: r.scanned,
        scannedAt: r.scanned_at,
        updatedAt: r.updated_at,
      };
    }
    return map;
  }
  if (mode === 'upstash-kv') {
    const data = await kvCommand(['GET', 'nexora:students']);
    return data.result ? JSON.parse(data.result) : {};
  }
  return readLocalDb().students || {};
}

async function saveStudentsMap(studentsMap) {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    const rows = Object.values(studentsMap).map((s) => ({
      roll_no: s.rollNo,
      email: s.email,
      name: s.name,
      department: s.department,
      year: s.year,
      fees_status: s.feesStatus,
      fee_amount: s.feeAmount,
      pass_id: s.passId || null,
      scanned: Boolean(s.scanned),
      scanned_at: s.scannedAt || null,
      updated_at: s.updatedAt || new Date().toISOString(),
    }));
    if (rows.length > 0) {
      await supabaseFetch('nexora_students?on_conflict=roll_no', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      });
    }
    return;
  }
  if (mode === 'upstash-kv') {
    await kvCommand(['SET', 'nexora:students', JSON.stringify(studentsMap)]);
    return;
  }
  const db = readLocalDb();
  db.students = studentsMap;
  writeLocalDb(db);
}

async function getStudent(rollNo) {
  const map = await getAllStudents();
  return map[rollNo] || null;
}

async function upsertStudent(student) {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    await saveStudentsMap({ [student.rollNo]: student });
    return student;
  }
  const map = await getAllStudents();
  map[student.rollNo] = student;
  await saveStudentsMap(map);
  return student;
}

// Atomic single-use scan check & lock
async function claimPassScan(rollNo, passId) {
  const mode = getStorageMode();
  const nowIso = new Date().toISOString();

  if (mode === 'supabase') {
    const existing = await supabaseFetch(`nexora_students?roll_no=eq.${encodeURIComponent(rollNo)}&select=*`);
    const row = existing[0];
    if (!row) return { outcome: 'NOT_FOUND' };
    if (row.pass_id && row.pass_id !== passId) return { outcome: 'PASS_MISMATCH' };
    if (row.fees_status !== 'PAID') return { outcome: 'UNPAID' };
    if (row.scanned) {
      return {
        outcome: 'ALREADY_SCANNED',
        scannedAt: row.scanned_at,
        student: {
          rollNo: row.roll_no,
          name: row.name,
          department: row.department,
          year: row.year,
          feeAmount: row.fee_amount,
          feesStatus: row.fees_status,
        },
      };
    }
    // Conditional atomic update: only update if scanned=false
    const updated = await supabaseFetch(
      `nexora_students?roll_no=eq.${encodeURIComponent(rollNo)}&scanned=eq.false`,
      {
        method: 'PATCH',
        body: JSON.stringify({ scanned: true, scanned_at: nowIso }),
      }
    );
    if (!updated || updated.length === 0) {
      const refetch = await supabaseFetch(`nexora_students?roll_no=eq.${encodeURIComponent(rollNo)}&select=*`);
      return {
        outcome: 'ALREADY_SCANNED',
        scannedAt: refetch[0]?.scanned_at || nowIso,
      };
    }
    return {
      outcome: 'GRANTED',
      scannedAt: nowIso,
      student: {
        rollNo: updated[0].roll_no,
        name: updated[0].name,
        department: updated[0].department,
        year: updated[0].year,
        feeAmount: updated[0].fee_amount,
        feesStatus: updated[0].fees_status,
      },
    };
  }

  if (mode === 'upstash-kv') {
    // Atomic lock key in Redis: SET nexora:scan:<passId> <timestamp> NX
    const student = await getStudent(rollNo);
    if (!student) return { outcome: 'NOT_FOUND' };
    if (student.passId && student.passId !== passId) return { outcome: 'PASS_MISMATCH' };
    if (student.feesStatus !== 'PAID') return { outcome: 'UNPAID' };

    const lockRes = await kvCommand(['SET', `nexora:scan:${passId}`, nowIso, 'NX']);
    if (lockRes.result !== 'OK') {
      const prev = await kvCommand(['GET', `nexora:scan:${passId}`]);
      return {
        outcome: 'ALREADY_SCANNED',
        scannedAt: prev.result || student.scannedAt || nowIso,
        student,
      };
    }
    student.scanned = true;
    student.scannedAt = nowIso;
    await upsertStudent(student);
    return { outcome: 'GRANTED', scannedAt: nowIso, student };
  }

  // Local / ephemeral JSON store
  const db = readLocalDb();
  const student = db.students?.[rollNo];
  if (!student) return { outcome: 'NOT_FOUND' };
  if (student.passId && student.passId !== passId) return { outcome: 'PASS_MISMATCH' };
  if (student.feesStatus !== 'PAID') return { outcome: 'UNPAID' };
  if (student.scanned) {
    return { outcome: 'ALREADY_SCANNED', scannedAt: student.scannedAt, student };
  }
  student.scanned = true;
  student.scannedAt = nowIso;
  db.students[rollNo] = student;
  writeLocalDb(db);
  return { outcome: 'GRANTED', scannedAt: nowIso, student };
}

async function saveOtp(email, codeHash, expiresAt) {
  const mode = getStorageMode();
  const record = { codeHash, expiresAt };
  if (mode === 'upstash-kv') {
    await kvCommand(['SET', `nexora:otp:${email}`, JSON.stringify(record), 'EX', '600']);
    return;
  }
  const db = readLocalDb();
  db.otps = db.otps || {};
  db.otps[email] = record;
  writeLocalDb(db);
}

async function getAndDeleteOtp(email) {
  const mode = getStorageMode();
  if (mode === 'upstash-kv') {
    const res = await kvCommand(['GET', `nexora:otp:${email}`]);
    if (res.result) await kvCommand(['DEL', `nexora:otp:${email}`]);
    return res.result ? JSON.parse(res.result) : null;
  }
  const db = readLocalDb();
  const rec = db.otps?.[email] || null;
  if (rec) {
    delete db.otps[email];
    writeLocalDb(db);
  }
  return rec;
}

module.exports = {
  getStorageMode,
  getAllStudents,
  saveStudentsMap,
  getStudent,
  upsertStudent,
  claimPassScan,
  saveOtp,
  getAndDeleteOtp,
};
