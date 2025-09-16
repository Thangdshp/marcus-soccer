const express = require('express');
const path = require('path');
const app = express();
const PORT = 3000;

// Serve static files từ thư mục hiện tại
app.use(express.static(__dirname));

// Serve dist folder
app.use('/dist', express.static(path.join(__dirname, 'dist')));

// Route cho index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Fallback cho React Router
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Avada Soccer đang chạy tại http://localhost:${PORT}`);
  console.log(`📁 Serving từ: ${__dirname}`);
  console.log(`📦 Bundle path: ${path.join(__dirname, 'dist', 'bundle.js')}`);
  
  // Test bundle.js existence
  const fs = require('fs');
  const bundlePath = path.join(__dirname, 'dist', 'bundle.js');
  if (fs.existsSync(bundlePath)) {
    const stats = fs.statSync(bundlePath);
    console.log(`✅ Bundle.js exists: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
  } else {
    console.log(`❌ Bundle.js NOT found at: ${bundlePath}`);
  }
});
