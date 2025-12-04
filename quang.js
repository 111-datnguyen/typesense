const express = require("express");
const sql = require("mssql");
const path = require("path");
const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.static('public')); // chứa index.html

// Cấu hình kết nối SQL
const config = {
    user: "sa",
    password: "123456",
    server: "DATNGUYEN\\SQLEXPRESS",
    database: "Quangminh",
    options: { encrypt: false, trustServerCertificate: true }
};

// ⭐ Kết nối SQL + in lỗi nếu thất bại
sql.connect(config)
    .then(() => console.log("✅ Kết nối SQL thành công"))
    .catch(err => console.log("❌ Kết nối SQL thất bại:", err.message));


// Route chính trả về index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// API SEARCH
app.get('/api/search', async (req, res) => {
    const keyword = req.query.q;

    if (!keyword) {
        return res.json({ error: 'Vui lòng nhập từ khóa' });
    }

    try {
        const pool = await sql.connect(config);

        // Tách từ khóa thành mảng
        const keywords = keyword.split(/[\s\n\r\t,;]+/)
            .filter(k => k.trim().length > 0);

        if (keywords.length === 0) {
            return res.json({ error: 'Từ khóa không hợp lệ' });
        }

        const conditions = [];
        const request = pool.request();

        keywords.forEach((kw, index) => {
            const p = 'kw' + index;
            request.input(p, sql.NVarChar, kw);

            // Các cột được tìm kiếm: uid, phone, dpn, avt1
            conditions.push(
                `(idd LIKE '%' + @${p} + '%' OR 
                  sodienthoai LIKE '%' + @${p} + '%' OR 
                  ten LIKE N'%' + @${p} + '%' OR
                  avt1 LIKE N'%' + @${p} + '%')`
            );
        });

        // ⭐ dùng đúng bảng: Quangminh.dbo.quang
        const sqlQuery = `
            SELECT * FROM Quangminh.dbo.quang
            WHERE ${conditions.join(" OR ")}
        `;

        const result = await request.query(sqlQuery);

        res.json({
            success: true,
            count: result.recordset.length,
            keywordCount: keywords.length,
            data: result.recordset
        });

    } catch (err) {
        console.log("❌ Lỗi SQL Query:", err.message);
        res.json({ error: "Lỗi truy vấn SQL: " + err.message });
    }
});


// Xử lý route không tồn tại
app.use((req, res) => {
    res.status(404).send("404 - Không tìm thấy trang");
});

// Start server
const PORT = 3001;
app.listen(PORT, () => {
    console.log(`🚀 Server chạy tại: http://localhost:${PORT}`);
    console.log(`📄 File giao diện: public/index.html`);
});
