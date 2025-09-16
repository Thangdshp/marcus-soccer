const express = require('express');
const path = require('path');

const app = express();
const PORT = 3001;

// Serve static files
app.use(express.static(path.join(__dirname)));

// Serve bundle.js from dist folder
app.use('/dist', express.static(path.join(__dirname, 'dist')));

// Fallback to index.html for SPA routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Test Server running at http://localhost:${PORT}`);
  console.log('📁 Serving files from:', __dirname);
  console.log('📦 Bundle.js path:', path.join(__dirname, 'dist', 'bundle.js'));
});
