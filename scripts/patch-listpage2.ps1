$f = 'd:\CTIN-SRM\ctin-srm\src\features\projects\pages\listPage\ListPage.tsx'
$content = [System.IO.File]::ReadAllText($f)

# 1. Remove matchesTimeFilter call from localFiltered
$content = $content.Replace(
    "    items = items.filter((p) => matchesTimeFilter(p, filters));`r`n",
    ""
)

# Also handle LF-only variant
$content = $content.Replace(
    "    items = items.filter((p) => matchesTimeFilter(p, filters));`n",
    ""
)

# 2. Fix clearAdvancedFilters calls - just reset to EMPTY_FILTERS
$content = $content.Replace(
    "const empty = clearAdvancedFilters(filters);`r`n                setPendingFilters(empty); setFilters(empty); setFilterCalloutOpen(false);",
    "setPendingFilters(EMPTY_FILTERS); setFilters(EMPTY_FILTERS); setFilterCalloutOpen(false);"
)
$content = $content.Replace(
    "const empty = clearAdvancedFilters(filters);`n                setPendingFilters(empty); setFilters(empty); setFilterCalloutOpen(false);",
    "setPendingFilters(EMPTY_FILTERS); setFilters(EMPTY_FILTERS); setFilterCalloutOpen(false);"
)

[System.IO.File]::WriteAllText($f, $content)
Write-Output "Done."
