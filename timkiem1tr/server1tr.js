const express = require("express");
const sql = require("mssql");
const path = require("path");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Static folder
app.use(express.static(path.join(__dirname, "public")));

const config = {
    user: "sa",
    password: "123456",
    server: "DATNGUYEN\\SQLEXPRESS",
    database: "Quangvlog",
    pool: {
        max: 30,
        min: 10,
        idleTimeoutMillis: 30000,
        acquireTimeoutMillis: 30000
    },
    options: { 
        encrypt: false, 
        trustServerCertificate: true,
        enableArithAbort: true
    },
    connectionTimeout: 30000,
    requestTimeout: 30000
};

// Connection pool
let poolPromise = sql.connect(config)
    .then(pool => {
        console.log("Kết nối SQL thành công");
        return pool;
    })
    .catch(err => console.log("Kết nối thất bại:", err.message));

// Cache đơn giản
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 phút

function getCacheKey(keywords) {
    return keywords.sort().join('|').toLowerCase();
}

// Trang index
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index1tr.html'));
});

// API SEARCH - ĐÃ TỐI ƯU
app.get('/api/search', async (req, res) => {
    const keyword = req.query.q;

    if (!keyword) return res.json({ error: "Vui lòng nhập từ khóa" });

    const totalStartTime = Date.now();
    const timestamps = {
        start: new Date().toISOString(),
        parsing: 0,
        cacheCheck: 0,
        queryExecution: 0,
        total: 0
    };

    try {
        // Bước 1: Parsing keywords
        const parseStart = Date.now();
        const keywords = keyword.split(/[\s\n\r\t,;]+/)
            .filter(k => k.trim().length > 0)
            .slice(0, 5);
        timestamps.parsing = Date.now() - parseStart;

        if (keywords.length === 0)
            return res.json({ error: "Từ khóa không hợp lệ" });

        // Bước 2: Kiểm tra cache
        const cacheStart = Date.now();
        const cacheKey = getCacheKey(keywords);
        const cached = cache.get(cacheKey);
        timestamps.cacheCheck = Date.now() - cacheStart;

        if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
            timestamps.total = Date.now() - totalStartTime;
            timestamps.end = new Date().toISOString();
            return res.json({
                ...cached.data,
                fromCache: true,
                timestamps
            });
        }

        // Bước 3: Thực thi query
        const queryStart = Date.now();
        const pool = await poolPromise;
        const request = pool.request();

        const queries = [];
        
        keywords.forEach((kw, i) => {
            const p = "kw" + i;
            request.input(p, sql.NVarChar, `%${kw}%`);
            
            queries.push(`
                SELECT TOP 500 * FROM aquang17 WHERE uid LIKE @${p}
                UNION ALL
                SELECT TOP 500 * FROM aquang17 WHERE phone LIKE @${p}
                UNION ALL
                SELECT TOP 500 * FROM aquang17 WHERE dpn LIKE @${p}
                UNION ALL
                SELECT TOP 500 * FROM aquang17 WHERE avt1 LIKE @${p}
            `);
        });

        const sqlQuery = `
            WITH SearchResults AS (
                ${queries.join(' UNION ALL ')}
            )
            SELECT DISTINCT TOP 2000 *
            FROM SearchResults
            ORDER BY uid
        `;

        const result = await request.query(sqlQuery);
        timestamps.queryExecution = Date.now() - queryStart;
        timestamps.total = Date.now() - totalStartTime;
        timestamps.end = new Date().toISOString();

        const response = {
            success: true,
            count: result.recordset.length,
            keywords,
            fromCache: false,
            timestamps,
            performance: {
                parsing: `${timestamps.parsing}ms`,
                cacheCheck: `${timestamps.cacheCheck}ms`,
                queryExecution: `${timestamps.queryExecution}ms`,
                total: `${timestamps.total}ms`
            },
            data: result.recordset
        };

        // Lưu vào cache
        cache.set(cacheKey, {
            data: response,
            timestamp: Date.now()
        });

        // Dọn cache cũ
        if (cache.size > 1000) {
            const oldestKey = cache.keys().next().value;
            cache.delete(oldestKey);
        }

        res.json(response);

    } catch (err) {
        timestamps.total = Date.now() - totalStartTime;
        timestamps.end = new Date().toISOString();
        console.error("Query error:", err);
        res.json({ 
            error: "Lỗi truy vấn: " + err.message,
            timestamps
        });
    }
});

// API SEARCH V2 - Phương án thay thế với Full-Text Search
app.get('/api/search-fts', async (req, res) => {
    const keyword = req.query.q;

    if (!keyword) return res.json({ error: "Vui lòng nhập từ khóa" });

    const totalStartTime = Date.now();
    const timestamps = {
        start: new Date().toISOString(),
        queryExecution: 0,
        total: 0
    };

    try {
        const queryStart = Date.now();
        const pool = await poolPromise;
        const request = pool.request();

        // Yêu cầu: Phải tạo Full-Text Index trước
        const sqlQuery = `
            SELECT TOP 2000 * 
            FROM aquang17 
            WHERE CONTAINS((uid, phone, dpn, avt1), @keyword)
            ORDER BY uid
        `;

        request.input('keyword', sql.NVarChar, keyword);

        const result = await request.query(sqlQuery);
        timestamps.queryExecution = Date.now() - queryStart;
        timestamps.total = Date.now() - totalStartTime;
        timestamps.end = new Date().toISOString();

        res.json({
            success: true,
            count: result.recordset.length,
            timestamps,
            performance: {
                queryExecution: `${timestamps.queryExecution}ms`,
                total: `${timestamps.total}ms`
            },
            data: result.recordset
        });

    } catch (err) {
        timestamps.total = Date.now() - totalStartTime;
        timestamps.end = new Date().toISOString();
        res.json({ 
            error: "Lỗi truy vấn. Có thể chưa cấu hình Full-Text Search: " + err.message,
            timestamps
        });
    }
});

// Health check
app.get('/health', async (req, res) => {
    try {
        const pool = await poolPromise;
        await pool.request().query('SELECT 1');
        res.json({ status: 'OK', cache_size: cache.size });
    } catch (err) {
        res.status(500).json({ status: 'ERROR', message: err.message });
    }
});

// Clear cache endpoint
app.post('/api/clear-cache', (req, res) => {
    cache.clear();
    res.json({ success: true, message: "Cache đã được xóa" });
});

// 404
app.use((req, res) => {
    res.status(404).send("404 - Không tìm thấy trang");
});

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('SIGTERM received, closing connections...');
    await sql.close();
    process.exit(0);
});

// Server
const PORT = 3002;
app.listen(PORT, "0.0.0.0", () => {
    console.log("═══════════════════════════════════════════════════════");
    console.log("Server chạy: http://localhost:" + PORT);
    console.log("Mobile truy cập: http://IP_MAY_BAN:" + PORT);
    console.log("═══════════════════════════════════════════════════════");
});