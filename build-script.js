const fs = require('fs');
const path = require('path');

// Tạo thư mục build nếu chưa có
if (!fs.existsSync('build')) {
  fs.mkdirSync('build');
}

// Copy bundle.js
fs.copyFileSync('dist/bundle.js', 'build/bundle.js');

// Copy CSS folder
if (!fs.existsSync('build/css')) {
  fs.mkdirSync('build/css');
}
fs.copyFileSync('css/style.css', 'build/css/style.css');
if (fs.existsSync('css/main.7b8e7f01.css')) {
  fs.copyFileSync('css/main.7b8e7f01.css', 'build/css/main.7b8e7f01.css');
}

// Tạo _redirects file
fs.writeFileSync('build/_redirects', '/*    /index.html   200');

console.log('✅ Build completed! Folder build/ ready for Netlify deployment.');
console.log('📁 Files created:');
console.log('  - index.html');
console.log('  - bundle.js');
console.log('  - css/style.css');
console.log('  - _redirects');
console.log('🚀 Upload the build/ folder to Netlify!');
