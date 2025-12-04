const express = require("express");
const cors = require("cors");
const path = require("path");
const client = require("./typesenseClient");

const app = express();
app.use(cors());
app.use(express.json());

// Phục vụ file html
app.use(express.static(path.join(__dirname, "public")));

/**
 * Chuẩn hóa số điện thoại về format 84xxxxxxxxx
 * KHÔNG validate prefix - chỉ chuẩn hóa format
 * @param {string} input - Số điện thoại người dùng nhập
 * @returns {string|null} - Số đã chuẩn hóa hoặc null nếu không hợp lệ
 */
function normalizeVietnamesePhone(input) {
  if (!input) return null;

  // Bước 1: Loại bỏ tất cả ký tự không phải số (trừ dấu +)
  let cleaned = input.trim().replace(/[\s\.\-\(\)]/g, '');

  // Bước 2: Xử lý các trường hợp prefix
  
  // Case 1: +84xxxxxxxxx → 84xxxxxxxxx
  if (cleaned.startsWith('+84')) {
    cleaned = cleaned.substring(1); // Bỏ dấu +
  }
  
  // Case 2: 0084xxxxxxxxx → 84xxxxxxxxx
  else if (cleaned.startsWith('0084')) {
    cleaned = '84' + cleaned.substring(4);
  }
  
  // Case 3: 0xxxxxxxxx → 84xxxxxxxxx (thay số 0 đầu tiên thành 84)
  else if (cleaned.startsWith('0') && cleaned.length === 10) {
    cleaned = '84' + cleaned.substring(1);
  }
  
  // Case 4: 84xxxxxxxxx → giữ nguyên
  // (đã đúng format)

  // Bước 3: Validate chỉ kiểm tra format, KHÔNG kiểm tra prefix
  
  // Phải có đúng 11 số và bắt đầu bằng 84
  if (!/^84\d{9}$/.test(cleaned)) {
    return null;
  }

  return cleaned;
}

/**
 * Kiểm tra xem chuỗi có phải số điện thoại không
 * @param {string} input 
 * @returns {boolean}
 */
function isPotentialPhone(input) {
  if (!input) return false;
  
  // Loại bỏ ký tự phụ
  const cleaned = input.replace(/[\s\.\-\(\)\+]/g, '');
  
  // Chỉ chứa số và có độ dài phù hợp (9-13 ký tự)
  // 9: thiếu prefix
  // 10: format 0xxxxxxxxx
  // 11: format 84xxxxxxxxx
  // 12: format +84xxxxxxxxx
  // 13: format 0084xxxxxxxxx
  if (!/^\d{9,13}$/.test(cleaned)) {
    return false;
  }
  
  // QUAN TRỌNG: Kiểm tra các pattern phổ biến của số điện thoại VN
  // - Bắt đầu bằng 0 (10 số): 0352969016
  // - Bắt đầu bằng 84 (11 số): 84352969016, 84900000991
  // - Bắt đầu bằng 0084
  return (
    /^0\d{9}$/.test(cleaned) ||           // 0xxxxxxxxx
    /^84\d{9}$/.test(cleaned) ||          // 84xxxxxxxxx ✅ FIXED
    /^0084\d{9}$/.test(cleaned)           // 0084xxxxxxxxx
  );
}

/* ═══════════════════════════════════════════════════════════════════
 * 📋 PHÂN LOẠI INPUT
 * ═══════════════════════════════════════════════════════════════════ */

function normalizeInputLine(line) {
  if (!line) return null;

  let raw = line.trim();
  if (raw === "") return null;

  // Nếu có khả năng là số điện thoại
  if (isPotentialPhone(raw)) {
    const normalized = normalizeVietnamesePhone(raw);
    
    if (normalized) {
      return { type: "phone", value: normalized };
    }
    
    // Nếu không phải phone hợp lệ nhưng chỉ có số → ID list
    const cleaned = raw.replace(/[\s\.\-\(\)\+]/g, '');
    if (/^\d+$/.test(cleaned)) {
      return { type: "id_list", value: raw.split(/\s+/) };
    }
  }

  // Nếu chứa chữ → text search
  if (/[a-zA-ZÀ-Ỹà-ỹ]/.test(raw)) {
    return { type: "text", value: raw };
  }

  // Mặc định: text search
  return { type: "text", value: raw };
}

/* ═══════════════════════════════════════════════════════════════════
 * 🔍 HÀM TÌM KIẾM
 * ═══════════════════════════════════════════════════════════════════ */

async function searchPhone(phone) {
  console.log(`🔍 Searching phone: ${phone}`);
  
  try {
    return await client.collections("aquang1tr").documents().search({
      q: phone,
      query_by: "phone",
      prefix: false,
      num_typos: 0,
      per_page: 250
    });
  } catch (error) {
    console.error(`❌ Error searching phone ${phone}:`, error.message);
    return { hits: [] };
  }
}

async function searchText(q) {
  console.log(`🔍 Searching text: ${q}`);
  
  try {
    return await client.collections("aquang1tr").documents().search({
      q,
      query_by: "dpn,username,uid,avt,avt1,avt2",
      prefix: true,
      num_typos: 2,
      per_page: 250
    });
  } catch (error) {
    console.error(`❌ Error searching text ${q}:`, error.message);
    return { hits: [] };
  }
}

async function searchMultiple(list) {
  console.log(`🔍 Searching multiple: ${list.length} items`);
  
  try {
    return await client.collections("aquang1tr").documents().search({
      q: list.join(" "),
      query_by: "Id,uid,phone,dpn,avt,avt1,avt2",
      prefix: true,
      per_page: 250
    });
  } catch (error) {
    console.error(`❌ Error searching multiple:`, error.message);
    return { hits: [] };
  }
}

/* ═══════════════════════════════════════════════════════════════════
 * 🎯 HÀM XỬ LÝ TÌM KIẾM CHUNG - OPTIMIZED FOR BATCH SEARCH
 * ═══════════════════════════════════════════════════════════════════ */

async function handleSearch(req, res) {
  const startTime = Date.now();

  try {
    const rawInput = req.query.q || "";
    console.log(`\n${'='.repeat(60)}`);
    console.log(`📥 [${new Date().toISOString()}] New search request`);
    console.log(`📝 Raw input length: ${rawInput.length} chars`);

    if (!rawInput.trim()) {
      console.log(`⚠️  Empty input`);
      return res.json({
        error: "Vui lòng nhập từ khóa tìm kiếm",
        count: 0,
        keywordCount: 0,
        data: []
      });
    }

    // Tách theo dòng (hỗ trợ paste nhiều hàng từ Excel)
    const lines = rawInput
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    console.log(`📋 Detected ${lines.length} line(s)`);

    // Phân loại từng dòng
    const normalized = lines.map(normalizeInputLine).filter(Boolean);
    console.log(`✅ Normalized ${normalized.length} items`);

    if (normalized.length === 0) {
      console.log(`❌ No valid input after normalization`);
      return res.json({
        error: "Không có input hợp lệ",
        count: 0,
        keywordCount: 0,
        data: []
      });
    }

    // Thu thập tất cả kết quả
    let allResults = [];
    const uniqueIds = new Set();

    /* ─────────────────────────────────────────────
     * XỬ LÝ TẤT CẢ CÁC TRƯỜNG HỢP
     * ───────────────────────────────────────────── */
    
    // Phân loại tất cả items
    let phoneList = [];
    let idList = [];
    let textList = [];

    for (let item of normalized) {
      if (!item) continue;
      
      if (item.type === "phone") {
        phoneList.push(item.value);
      } else if (item.type === "id_list") {
        idList.push(...item.value);
      } else if (item.type === "text") {
        textList.push(item.value);
      }
    }

    console.log(`📊 Classified: ${phoneList.length} phones, ${idList.length} IDs, ${textList.length} texts`);

    // Tạo promises cho TẤT CẢ tìm kiếm
    const searchPromises = [];

    // 1. Tìm từng số điện thoại riêng lẻ
    if (phoneList.length > 0) {
      console.log(`🔍 Searching ${phoneList.length} phones individually...`);
      phoneList.forEach(phone => {
        searchPromises.push(
          searchPhone(phone)
            .then(result => ({ type: 'phone', phone, result }))
            .catch(err => {
              console.error(`  ❌ Error phone ${phone}:`, err.message);
              return { type: 'phone', phone, result: { hits: [] } };
            })
        );
      });
    }

    // 2. Tìm từng ID
    if (idList.length > 0) {
      console.log(`🔍 Searching ${idList.length} IDs individually...`);
      idList.forEach(id => {
        searchPromises.push(
          searchText(id)
            .then(result => ({ type: 'id', id, result }))
            .catch(err => {
              console.error(`  ❌ Error ID ${id}:`, err.message);
              return { type: 'id', id, result: { hits: [] } };
            })
        );
      });
    }

    // 3. Tìm từng text
    if (textList.length > 0) {
      console.log(`🔍 Searching ${textList.length} texts individually...`);
      textList.forEach(text => {
        searchPromises.push(
          searchText(text)
            .then(result => ({ type: 'text', text, result }))
            .catch(err => {
              console.error(`  ❌ Error text ${text}:`, err.message);
              return { type: 'text', text, result: { hits: [] } };
            })
        );
      });
    }

    // Đợi TẤT CẢ kết quả
    console.log(`⏳ Executing ${searchPromises.length} parallel searches...`);
    const results = await Promise.all(searchPromises);

    // Gộp kết quả và loại bỏ duplicate
    let foundCount = 0;
    results.forEach((item, idx) => {
      const hitCount = item.result.hits?.length || 0;
      if (hitCount > 0) {
        foundCount++;
        console.log(`  ✓ Search ${idx + 1} (${item.type}): ${hitCount} hit(s)`);
      }
      
      item.result.hits?.forEach(hit => {
        const doc = hit.document;
        if (!uniqueIds.has(doc.Id)) {
          uniqueIds.add(doc.Id);
          allResults.push(doc);
        }
      });
    });

    const duration = Date.now() - startTime;
    console.log(`✅ Search completed in ${duration}ms:`);
    console.log(`   - Searched: ${searchPromises.length} keywords`);
    console.log(`   - Found in: ${foundCount} searches`);
    console.log(`   - Unique results: ${allResults.length}`);
    console.log(`${'='.repeat(60)}\n`);

    return res.json({
      success: true,
      count: allResults.length,
      keywordCount: normalized.length,
      searchedCount: searchPromises.length,
      foundInCount: foundCount,
      search_type: normalized.length === 1 ? normalized[0].type : "batch",
      duration_ms: duration,
      data: allResults
    });

  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`\n❌ CRITICAL ERROR after ${duration}ms:`);
    console.error(`   Type: ${error.constructor.name}`);
    console.error(`   Message: ${error.message}`);
    console.error(`   Stack:`, error.stack);
    console.log(`${'='.repeat(60)}\n`);

    res.status(500).json({
      error: "Lỗi tìm kiếm: " + error.message,
      errorType: error.constructor.name,
      count: 0,
      keywordCount: 0,
      data: [],
      duration_ms: duration
    });
  }
}

// ===== API routes =====
app.get("/search", handleSearch);
app.get("/api/search", handleSearch);

/* ═══════════════════════════════════════════════════════════════════
 * 🧪 API TEST CHUẨN HÓA SỐ ĐIỆN THOẠI
 * ═══════════════════════════════════════════════════════════════════ */

app.post("/test/normalize-phone", (req, res) => {
  const { phones } = req.body;
  
  if (!phones || !Array.isArray(phones)) {
    return res.status(400).json({ 
      error: "Vui lòng cung cấp array phones" 
    });
  }

  const results = phones.map(phone => {
    const normalized = normalizeVietnamesePhone(phone);
    return {
      input: phone,
      normalized: normalized,
      valid: normalized !== null
    };
  });

  res.json({
    success: true,
    total: phones.length,
    valid_count: results.filter(r => r.valid).length,
    results: results
  });
});

/* ═══════════════════════════════════════════════════════════════════
 * 🏥 HEALTH CHECK & DEBUG
 * ═══════════════════════════════════════════════════════════════════ */

app.get("/health", async (req, res) => {
  try {
    const health = await client.health.retrieve();
    const collection = await client.collections("aquang1tr").retrieve();
    
    res.json({
      status: "OK",
      typesense: health,
      collection: {
        name: collection.name,
        num_documents: collection.num_documents,
        fields: collection.fields
      }
    });
  } catch (error) {
    res.status(500).json({ 
      status: "ERROR",
      error: error.message,
      details: error.toString()
    });
  }
});

// ===== DEBUG ENDPOINT =====
app.get("/debug/test-search", async (req, res) => {
  try {
    const testKeyword = req.query.q || "*";
    
    console.log(`\n🧪 DEBUG: Testing search with "${testKeyword}"`);
    
    const result = await client.collections("aquang1tr").documents().search({
      q: testKeyword,
      query_by: "Id,uid,phone",
      per_page: 5
    });
    
    res.json({
      success: true,
      found: result.found,
      hits: result.hits.length,
      sample: result.hits.slice(0, 3).map(hit => hit.document)
    });
    
  } catch (error) {
    res.status(500).json({
      error: error.message,
      code: error.httpStatus,
      details: error.toString()
    });
  }
});

/* ═══════════════════════════════════════════════════════════════════
 * 🚀 START SERVER
 * ═══════════════════════════════════════════════════════════════════ */

app.listen(3001, () => {
  console.log("═══════════════════════════════════════════════════════");
  console.log("🚀 Server chạy tại http://localhost:3001");
  console.log("✅ Hỗ trợ tìm kiếm số điện thoại:");
  console.log("   - 0973039747 → 84973039747");
  console.log("   - 84973039747 → 84973039747");
  console.log("   - +84973039747 → 84973039747");
  console.log("   - 0084973039747 → 84973039747");
  console.log("═══════════════════════════════════════════════════════");
});