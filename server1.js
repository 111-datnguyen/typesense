const express = require("express");
const sql = require("mssql");
const path = require("path");
const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.static('public')); // Phục vụ file tĩnh từ thư mục public

const config = {
    user: "sa",
    password: "123456",
    server: "DATNGUYEN\\SQLEXPRESS",
    database: "thucsv",
    options: { encrypt: false, trustServerCertificate: true }
};

sql.connect(config)
    .then(() => console.log("Kết nối SQL thành công"))
    .catch(err => console.log("Kết nối thất bại:", err.message));

// Route chính - Trả về file HTML
app.get('/', (req, res) => {
    res.sendFile(path.join(__diarnme, 'public', 'index.html'));
});

// API endpoint để tìm kiếm
app.get('/api/search', async (req, res) => {
    const keyword = req.query.q;
    
    if (!keyword) {
        return res.json({ error: 'Vui lòng nhập từ khóa' });
    }
    
    try {
        const pool = await sql.connect(config);
        
        // Tách chuỗi thành mảng các từ khóa
        const keywords = keyword.split(/[\s\n\r\t,;]+/).filter(k => k.trim().length > 0);
        
        if (keywords.length === 0) {
            return res.json({ error: 'Vui lòng nhập từ khóa hợp lệ' });
        }
        
        // Tạo điều kiện OR cho từng keyword
        const conditions = [];
        const request = pool.request();
        
        keywords.forEach((kw, index) => {
            const paramName = 'keyword' + index;
            request.input(paramName, sql.NVarChar, kw);

            // 🔥 Thêm avt1 vào điều kiện tìm kiếm
            conditions.push(
                '(' +
                    'uid LIKE \'%\' + @' + paramName + ' + \'%\' OR ' +
                    'phone LIKE \'%\' + @' + paramName + ' + \'%\' OR ' +
                    'dpn LIKE N\'%\' + @' + paramName + ' + \'%\' OR ' +
                    'avt1 LIKE N\'%\' + @' + paramName + ' + \'%\' ' +
                ')'
            );
        });
        
        const queryStr = 'SELECT * FROM thucsv.dbo.ahoan WHERE ' + conditions.join(' OR ');
        const result = await request.query(queryStr);
        
        res.json({
            success: true,
            count: result.recordset.length,
            keywordCount: keywords.length,
            data: result.recordset
        });
        
    } catch (err) {
        res.json({ error: 'Lỗi truy vấn: ' + err.message });
    }
});

// Xử lý route không tồn tại
app.use((req, res) => {
    res.status(404).send('404 - Không tìm thấy trang');
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log('═══════════════════════════════════════════════════════');
    console.log('Server đang chạy tại: http://localhost:' + PORT);
    console.log('Nhấn Ctrl+C để dừng server');
    console.log('═══════════════════════════════════════════════════════');
});
