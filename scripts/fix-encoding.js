const fs = require('fs');
const path = require('path');

const filePath = path.join('d:', 'CTIN-SRM', 'ctin-srm', 'src', 'features', 'projects', 'pages', 'listPage', 'ListPage.tsx');
const buf = fs.readFileSync(filePath);

// The file was written by PowerShell which double-encoded UTF-8.
// The Vietnamese strings in the PowerShell here-string block (lines ~231-332)
// were UTF-8 bytes interpreted as Latin-1 and then written as UTF-8 again.
// We need to find these garbled sequences and replace them.

let content = buf.toString('utf8');

// Fix specific garbled aria-label values
// These are the only 4 garbled strings in the file
const replacements = [
  // "Kiểu lọc thời gian" 
  [/aria-label="[^"]*"\s*\n(\s*>)/g, null], // Skip - we'll do specific
];

// Line-by-line approach
const lines = content.split('\n');
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Fix line 265 (0-indexed 264): aria-label for time filter mode
  if (line.includes('aria-label=') && line.includes('gian')) {
    lines[i] = '          aria-label="Ki\u1ec3u l\u1ecdc th\u1eddi gian"';
  }
  // Fix line 290: aria-label for month
  if (line.includes('aria-label=') && line.includes('th') && line.includes('ng') && !line.includes('gian') && i > 280 && i < 295) {
    lines[i] = '            aria-label="Ch\u1ecdn th\u00e1ng"';
  }
  // Fix line 305: aria-label for quarter  
  if (line.includes('aria-label=') && line.includes('qu') && i > 295 && i < 310) {
    lines[i] = '            aria-label="Ch\u1ecdn qu\u00fd"';
  }
  // Fix line 327: aria-label for year
  if (line.includes('aria-label=') && line.includes('n') && i > 320 && i < 330 && !line.includes('gian')) {
    lines[i] = '            aria-label="Ch\u1ecdn n\u0103m"';
  }
  
  // Fix garbled box-drawing chars in comments
  if (line.includes('\u00e2\u0080\u0093\u00e2\u0080\u0093') || line.includes('\u00e2\u0080\u009c')) {
    lines[i] = line.replace(/\u00e2\u0080\u0093/g, '\u2500');
  }
}

content = lines.join('\n');
fs.writeFileSync(filePath, content, 'utf8');
console.log('Fixed encoding issues.');
