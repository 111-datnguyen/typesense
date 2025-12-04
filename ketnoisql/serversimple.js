const express = require("express");
const sql = require("mssql");
const path = require("path");

const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ===== CẤU HÌNH SQL SERVER =====
const config = {
    user: "sa",
    password: "123456",  // Thay đổi password của bạn
    server: "DATNGUYEN\\CUGIAI",
    database: "thuchanh",
    pool: {
        max: 30,
        min: 10,
        idleTimeoutMillis: 30000
    },
    options: { 
        encrypt: false, 
        trustServerCertificate: true,
        enableArithAbort: true
    },
    connectionTimeout: 30000,
    requestTimeout: 30000
};

// Kết nối SQL Server
let poolPromise = sql.connect(config)
    .then(pool => {
        console.log("✅ Kết nối SQL Server thành công");
        return pool;
    })
    .catch(err => {
        console.log("❌ Kết nối SQL Server thất bại:", err.message);
        process.exit(1);
    });

// ===== TRANG CHỦ =====
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ===== API SEARCH =====
app.get('/api/search', async (req, res) => {
    const keyword = req.query.q;

    if (!keyword) {
        return res.json({ error: "Vui lòng nhập từ khóa" });
    }

    const startTime = Date.now();
    const timestamps = {
        start: new Date().toISOString(),
        queryExecution: 0,
        total: 0
    };

    try {
        const pool = await poolPromise;
        const request = pool.request();

        const queryStart = Date.now();
        
        // UNION ALL để tối ưu tốc độ
        const sqlQuery = `
            WITH SearchResults AS (
                SELECT TOP 500 * FROM aquang1tr WHERE uid LIKE @keyword
                UNION ALL
                SELECT TOP 500 * FROM aquang1tr WHERE phone LIKE @keyword
                UNION ALL
                SELECT TOP 500 * FROM aquang1tr WHERE dpn LIKE @keyword
                UNION ALL
                SELECT TOP 500 * FROM aquang1tr WHERE avt1 LIKE @keyword
            )
            SELECT DISTINCT TOP 2000 *
            FROM SearchResults
        `;

        request.input('keyword', sql.NVarChar, `%${keyword}%`);
        const result = await request.query(sqlQuery);

        timestamps.queryExecution = Date.now() - queryStart;
        timestamps.total = Date.now() - startTime;
        timestamps.end = new Date().toISOString();

        res.json({
            success: true,
            count: result.recordset.length,
            keyword: keyword,
            timestamps,
            performance: {
                queryExecution: `${timestamps.queryExecution}ms`,
                total: `${timestamps.total}ms`
            },
            data: result.recordset
        });

    } catch (err) {
        timestamps.total = Date.now() - startTime;
        timestamps.end = new Date().toISOString();
        
        console.error("❌ Lỗi truy vấn:", err);
        res.json({ 
            error: "Lỗi truy vấn: " + err.message,
            timestamps
        });
    }
});

// ===== API THỐNG KÊ =====
app.get('/api/stats', async (req, res) => {
    try {
        const pool = await poolPromise;
        
        const result = await pool.request().query(`
            SELECT 
                COUNT(*) as total_records,
                COUNT(DISTINCT uid) as unique_uid,
                COUNT(DISTINCT phone) as unique_phone
            FROM aquang1tr
        `);

        res.json({
            success: true,
            stats: result.recordset[0]
        });

    } catch (err) {
        console.error("❌ Lỗi thống kê:", err);
        res.json({ 
            error: "Lỗi lấy thống kê: " + err.message 
        });
    }
});

// ===== API HEALTH CHECK =====
app.get('/api/health', async (req, res) => {
    try {
        const pool = await poolPromise;
        await pool.request().query('SELECT 1');
        
        res.json({ 
            status: 'OK',
            database: 'thuchanh',
            table: 'aquang1tr',
            server: 'DATNGUYEN\\CUGIAI'
        });

    } catch (err) {
        res.status(500).json({ 
            status: 'ERROR', 
            message: err.message 
        });
    }
});

// ===== 404 =====
app.use((req, res) => {
    res.status(404).send("404 - Không tìm thấy trang");
});

// ===== GRACEFUL SHUTDOWN =====
process.on('SIGTERM', async () => {
    console.log('SIGTERM received, closing connections...');
    await sql.close();
    process.exit(0);
});

// ===== SERVER =====
const PORT = 3002;
app.listen(PORT, "0.0.0.0", () => {
    console.log("═══════════════════════════════════════════════════════");
    console.log("🚀 Server đang chạy");
    console.log("═══════════════════════════════════════════════════════");
    console.log(`   Database: thuchanh`);
    console.log(`   Table:    aquang1tr`);
    console.log(`   Server:   DATNGUYEN\\CUGIAI`);
    console.log("───────────────────────────────────────────────────────");
    console.log(`   URL:      http://localhost:${PORT}`);
    console.log(`   Network:  http://YOUR_IP:${PORT}`);
    console.log("═══════════════════════════════════════════════════════");
});