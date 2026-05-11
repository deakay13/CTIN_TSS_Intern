$f = 'd:\CTIN-SRM\ctin-srm\src\features\projects\pages\listPage\ListPage.tsx'
$content = [System.IO.File]::ReadAllText($f, [System.Text.Encoding]::UTF8)

# Fix the garbled Vietnamese text from the here-string
$replacements = @{
    'Kiá»ƒu lá»c thá»i gian' = 'Kiểu lọc thời gian'
    'Chá»n thÃ¡ng' = 'Chọn tháng'
    'Chá»n quÃ½' = 'Chọn quý'
    'Chá»n nÄƒm' = 'Chọn năm'
    'â"€â"€' = '──'
}

foreach ($key in $replacements.Keys) {
    $content = $content.Replace($key, $replacements[$key])
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($f, $content, $utf8NoBom)
Write-Output "Fixed encoding."
