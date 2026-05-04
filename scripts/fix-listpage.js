const fs = require('fs');
const filePath = 'd:\\CTIN-SRM\\ctin-srm\\src\\features\\projects\\pages\\listPage\\ListPage.tsx';

let content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

// Find line with "    ];" followed by "  }, [ctx]);" — this is the broken part
// Need to restore: return statement, hasAnyFilter, handleTimeModeChange
for (let i = 0; i < lines.length - 1; i++) {
  const line = lines[i].trimEnd();
  const nextLine = lines[i + 1].trimEnd();
  
  if (line === '    ];' && nextLine === '  }, [ctx]);') {
    // Insert missing code after "];"
    const insertLines = [
      '    ];',
      '    return fieldKeys.filter((key) => !!filters[key]).length;',
      '  }, [filters]);',
      '',
      '  const hasAnyFilter = activeFilterCount > 0;',
      '',
      '  // \u2500\u2500 Time filter controls (wired to VM) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500',
      '  const handleTimeModeChange = React.useCallback((mode: ProjectTimeFilterMode) => {',
      '    ctx.setTimeFilterMode(mode);',
      '    const now = new Date();',
      '    if (mode === "month") ctx.setCurrentMonth(now.getMonth() + 1);',
      '    if (mode === "quarter") ctx.setCurrentQuarter(Math.floor(now.getMonth() / 3) + 1);',
      '  }, [ctx]);',
    ];
    
    // Replace lines[i] and lines[i+1] with insertLines
    lines.splice(i, 2, ...insertLines);
    console.log(`Fixed at line ${i + 1}`);
    break;
  }
}

content = lines.join('\n');
fs.writeFileSync(filePath, content, 'utf8');
console.log('Done. Total lines:', lines.length);
