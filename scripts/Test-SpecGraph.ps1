#Requires -Version 7.4
[CmdletBinding()]
param(
    [Parameter()]
    [string]$SpecRoot = ".spec",

    [Parameter()]
    [string[]]$ChangedSpecIds = @(),

    [Parameter()]
    [string]$QuerySpecId = "",

    [Parameter()]
    [string[]]$ForPaths = @(),

    [Parameter()]
    [int]$MaxDepth = 10,

    [Parameter()]
    [switch]$WriteCompact,

    [Parameter()]
    [switch]$StrictStateOwnership,

    [Parameter()]
    [switch]$StrictCodePaths,

    [Parameter()]
    [switch]$ExpandArchitecture,

    [Parameter()]
    [switch]$IncludeArchFanOut,

    [Parameter()]
    [switch]$ExpandIndexes,

    [Parameter()]
    [switch]$NoConsumers,

    [Parameter()]
    [switch]$IncludeStateNeighbors,

    [Parameter()]
    [switch]$ExcludeStateNeighbors,

    [Parameter()]
    [switch]$RequireExternalSchemaValidator,

    [Parameter()]
    [switch]$VerifyContracts,

    [Parameter()]
    [string]$SourceRoot = "",

    [Parameter()]
    [switch]$SliceObjects,

    [Parameter()]
    [string[]]$ObjectNames = @(),

    [Parameter()]
    [switch]$Json
)

$ErrorActionPreference = "Stop"
$null = Test-Json -Json '{}' -ErrorAction SilentlyContinue

if (-not (Test-Path -LiteralPath $SpecRoot)) {
    throw "SpecRoot not found at '$SpecRoot'."
}

$resolvedSpecRoot = (Resolve-Path -LiteralPath $SpecRoot).Path
$repoRoot = Split-Path -Parent $resolvedSpecRoot
$effectiveSourceRoot = if ([string]::IsNullOrWhiteSpace($SourceRoot)) {
    $repoRoot
}
elseif (Test-Path -LiteralPath $SourceRoot) {
    (Resolve-Path -LiteralPath $SourceRoot).Path
}
else {
    throw "SourceRoot not found at '$SourceRoot'."
}

function New-OrdinalMap {
    return [System.Collections.Hashtable]::new([System.StringComparer]::Ordinal)
}

function New-OrdinalSet {
    $hs = New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::Ordinal)
    return ,$hs
}

function Get-RepoRelativeNormalizedPath {
    param([string]$BasePath, [string]$TargetPath)
    $baseFull = [System.IO.Path]::GetFullPath($BasePath).TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
    $targetFull = [System.IO.Path]::GetFullPath($TargetPath)
    if ($targetFull.StartsWith($baseFull, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $targetFull.Substring($baseFull.Length).Replace("\", "/")
    }
    return ([System.IO.Path]::GetRelativePath($baseFull, $targetFull)).Replace("\", "/")
}

function Test-IsJsonObject {
    param($Value)
    return ($Value -is [System.Collections.IDictionary]) -or ($Value -is [System.Management.Automation.PSCustomObject])
}

function Test-IsJsonArray {
    param($Value)
    if ($null -eq $Value -or $Value -is [string] -or $Value -is [System.Collections.IDictionary]) { return $false }
    return ($Value -is [System.Array] -or $Value -is [System.Collections.IList])
}

function Test-JsonObjectHasKey {
    param($Obj, [string]$Key)
    if ($null -eq $Obj) { return $false }
    if ($Obj -is [System.Collections.IDictionary]) {
        return $Obj.Contains($Key)
    }
    if ($Obj -is [System.Management.Automation.PSCustomObject]) {
        foreach ($p in $Obj.PSObject.Properties) {
            if ([string]::Equals($p.Name, $Key, [System.StringComparison]::Ordinal)) { return $true }
        }
    }
    return $false
}

function Get-JsonObjectValue {
    param($Obj, [string]$Key, $Default = $null)
    if ($null -eq $Obj) { return $Default }
    if ($Obj -is [System.Collections.IDictionary]) {
        if ($Obj.Contains($Key)) {
            $val = $Obj[$Key]
            if (Test-IsJsonArray -Value $val) { return ,$val }
            return $val
        }
        return $Default
    }
    if ($Obj -is [System.Management.Automation.PSCustomObject]) {
        foreach ($p in $Obj.PSObject.Properties) {
            if ([string]::Equals($p.Name, $Key, [System.StringComparison]::Ordinal)) {
                $val = $p.Value
                if (Test-IsJsonArray -Value $val) { return ,$val }
                return $val
            }
        }
    }
    return $Default
}

function Get-JsonObjectEntries {
    param($Obj)
    $list = New-Object System.Collections.Generic.List[object]
    if ($null -eq $Obj) { return @() }
    if ($Obj -is [System.Collections.IDictionary]) {
        foreach ($k in $Obj.Keys) {
            $list.Add([PSCustomObject]@{ Key = [string]$k; Value = $Obj[$k] })
        }
    }
    elseif ($Obj -is [System.Management.Automation.PSCustomObject]) {
        foreach ($p in $Obj.PSObject.Properties) {
            $list.Add([PSCustomObject]@{ Key = [string]$p.Name; Value = $p.Value })
        }
    }
    return $list.ToArray()
}

function ConvertTo-OrdinalJsonNode {
    param($Value)
    if ($null -eq $Value) { return $null }
    if ($Value -is [System.Collections.IDictionary]) {
        $map = New-OrdinalMap
        foreach ($k in $Value.Keys) {
            $map[[string]$k] = ConvertTo-OrdinalJsonNode -Value $Value[$k]
        }
        return $map
    }
    if (($Value -is [System.Array] -or $Value -is [System.Collections.IList]) -and $Value -isnot [string]) {
        $list = New-Object System.Collections.Generic.List[object]
        foreach ($item in $Value) {
            $null = $list.Add((ConvertTo-OrdinalJsonNode -Value $item))
        }
        $arrOut = $list.ToArray()
        return ,$arrOut
    }
    return $Value
}

function ConvertFrom-SpecJsonText {
    param([string]$RawJson)
    if ($null -eq $RawJson) {
        throw [System.FormatException]::new("JSON input is null.")
    }
    $text = $RawJson.TrimStart([char]0xFEFF)
    if ([string]::IsNullOrWhiteSpace($text)) {
        throw [System.FormatException]::new("Empty JSON input.")
    }
    $parsed = ConvertFrom-Json -InputObject $text -AsHashtable -DateKind String -Depth 64 -NoEnumerate
    $out = ConvertTo-OrdinalJsonNode -Value $parsed
    if (Test-IsJsonArray -Value $out) {
        return ,$out
    }
    return $out
}

function Get-SortedUniqueStrings {
    param([string[]]$Items)
    $set = New-OrdinalSet
    foreach ($it in $Items) {
        if (-not [string]::IsNullOrWhiteSpace($it)) { $null = $set.Add($it) }
    }
    $arr = [string[]]@($set)
    [Array]::Sort($arr, [System.StringComparer]::Ordinal)
    return ,$arr
}

function Get-FlatStringArray {
    param([string[]]$Items)
    $list = New-Object System.Collections.Generic.List[string]
    foreach ($it in $Items) {
        if (-not [string]::IsNullOrWhiteSpace($it)) { $list.Add($it) }
    }
    $arr = $list.ToArray()
    return ,$arr
}

function Resolve-SpecFilePath {
    param([string]$RawPath)
    if ([string]::IsNullOrWhiteSpace($RawPath)) { return $null }
    if ([System.IO.Path]::IsPathRooted($RawPath)) { return $RawPath }
    $normalized = $RawPath.Replace("/", [System.IO.Path]::DirectorySeparatorChar)
    $fromRepoRoot = Join-Path $repoRoot $normalized
    if (Test-Path -LiteralPath $fromRepoRoot) { return $fromRepoRoot }
    $fromSpecRoot = Join-Path $resolvedSpecRoot $normalized
    if (Test-Path -LiteralPath $fromSpecRoot) { return $fromSpecRoot }
    $slashNorm = $RawPath.Replace("\", "/")
    if ($slashNorm.StartsWith("./")) { $slashNorm = $slashNorm.Substring(2) }
    if ($slashNorm.StartsWith(".spec/", [System.StringComparison]::OrdinalIgnoreCase)) {
        $stripped = $slashNorm.Substring(6).Replace("/", [System.IO.Path]::DirectorySeparatorChar)
        $fromSpecStripped = Join-Path $resolvedSpecRoot $stripped
        if (Test-Path -LiteralPath $fromSpecStripped) { return $fromSpecStripped }
    }
    return $fromRepoRoot
}

function Resolve-SourceFilePath {
    param([string]$RawPath)
    if ([string]::IsNullOrWhiteSpace($RawPath)) { return $null }
    if ([System.IO.Path]::IsPathRooted($RawPath)) { return $RawPath }
    $normalized = $RawPath.Replace("/", [System.IO.Path]::DirectorySeparatorChar)
    $fromSource = Join-Path $effectiveSourceRoot $normalized
    if (Test-Path -LiteralPath $fromSource) { return $fromSource }
    $fromRepo = Join-Path $repoRoot $normalized
    if (Test-Path -LiteralPath $fromRepo) { return $fromRepo }
    return $fromSource
}

function Convert-GlobToRegex {
    param([string]$Glob)
    $g = $Glob.Replace("\", "/").Trim()
    if ($g.StartsWith("./")) { $g = $g.Substring(2) }
    $sb = New-Object System.Text.StringBuilder
    $null = $sb.Append("^")
    for ($i = 0; $i -lt $g.Length; $i++) {
        if ($i + 2 -lt $g.Length -and $g.Substring($i, 3) -eq "**/") {
            $null = $sb.Append("(?:.*/)?")
            $i += 2
            continue
        }
        if ($i + 1 -lt $g.Length -and $g.Substring($i, 2) -eq "**") {
            $null = $sb.Append(".*")
            $i += 1
            continue
        }
        $ch = $g[$i]
        switch ($ch) {
            '*' { $null = $sb.Append("[^/]*") }
            '?' { $null = $sb.Append("[^/]") }
            default { $null = $sb.Append([regex]::Escape([string]$ch)) }
        }
    }
    $null = $sb.Append("$")
    return $sb.ToString()
}

$script:GlobRegexCache = New-OrdinalMap

function Test-GlobMatch {
    param([string]$PathValue, [string[]]$Globs)
    $norm = $PathValue.Replace("\", "/").Trim()
    if ($norm.StartsWith("./")) { $norm = $norm.Substring(2) }
    foreach ($g in $Globs) {
        if ([string]::IsNullOrWhiteSpace($g)) { continue }
        $rxObj = $script:GlobRegexCache[$g]
        if ($null -eq $rxObj) {
            $rxPat = Convert-GlobToRegex -Glob $g
            $rxObj = [regex]::new($rxPat, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase -bor [System.Text.RegularExpressions.RegexOptions]::Compiled)
            $script:GlobRegexCache[$g] = $rxObj
        }
        if ($rxObj.IsMatch($norm)) { return $true }
    }
    return $false
}

function Get-GlobStaticPrefix {
    param([string]$Glob)
    $g = $Glob.Replace("\", "/").Trim()
    if ($g.StartsWith("./")) { $g = $g.Substring(2) }
    $idx = $g.IndexOfAny([char[]]@('*', '?'))
    if ($idx -lt 0) { return $g }
    return $g.Substring(0, $idx)
}

function Get-GlobStaticSuffix {
    param([string]$Glob)
    $g = $Glob.Replace("\", "/").Trim()
    if ($g.StartsWith("./")) { $g = $g.Substring(2) }
    $idx = $g.LastIndexOfAny([char[]]@('*', '?'))
    if ($idx -lt 0) { return $g }
    return $g.Substring($idx + 1)
}

function Get-GlobExtensionHint {
    param([string]$Glob)
    $g = $Glob.Replace("\", "/").Trim()
    $leaf = $g.Substring($g.LastIndexOf('/') + 1)
    if ($leaf -match '\.[A-Za-z0-9]+$' -and $leaf -notmatch '\*\*$') {
        $dot = $leaf.LastIndexOf('.')
        $ext = $leaf.Substring($dot)
        if ($ext -notmatch '[*?]') { return $ext.ToLowerInvariant() }
    }
    return $null
}

function Test-GlobPairMayOverlap {
    param([string]$GlobA, [string]$GlobB)
    $a = $GlobA.Replace("\", "/").Trim()
    $b = $GlobB.Replace("\", "/").Trim()
    if ($a.StartsWith("./")) { $a = $a.Substring(2) }
    if ($b.StartsWith("./")) { $b = $b.Substring(2) }
    $aHasWild = ($a.IndexOfAny([char[]]@('*', '?')) -ge 0)
    $bHasWild = ($b.IndexOfAny([char[]]@('*', '?')) -ge 0)
    if ((-not $aHasWild) -and (-not $bHasWild)) {
        return $a.Equals($b, [System.StringComparison]::OrdinalIgnoreCase)
    }
    if (-not $aHasWild) {
        return (Test-GlobMatch -PathValue $a -Globs @($b))
    }
    if (-not $bHasWild) {
        return (Test-GlobMatch -PathValue $b -Globs @($a))
    }
    if ((Test-GlobMatch -PathValue $a -Globs @($b)) -or (Test-GlobMatch -PathValue $b -Globs @($a))) {
        return $true
    }
    $prefA = Get-GlobStaticPrefix -Glob $a
    $prefB = Get-GlobStaticPrefix -Glob $b
    $prefixCompatible = ([string]::IsNullOrEmpty($prefA) -or [string]::IsNullOrEmpty($prefB) -or
        $prefA.StartsWith($prefB, [System.StringComparison]::OrdinalIgnoreCase) -or
        $prefB.StartsWith($prefA, [System.StringComparison]::OrdinalIgnoreCase))
    if (-not $prefixCompatible) { return $false }
    $suffA = Get-GlobStaticSuffix -Glob $a
    $suffB = Get-GlobStaticSuffix -Glob $b
    $suffixCompatible = ([string]::IsNullOrEmpty($suffA) -or [string]::IsNullOrEmpty($suffB) -or
        $suffA.EndsWith($suffB, [System.StringComparison]::OrdinalIgnoreCase) -or
        $suffB.EndsWith($suffA, [System.StringComparison]::OrdinalIgnoreCase))
    if (-not $suffixCompatible) { return $false }
    $extA = Get-GlobExtensionHint -Glob $a
    $extB = Get-GlobExtensionHint -Glob $b
    if ($extA -and $extB -and $extA -ne $extB) { return $false }
    if ($a -notmatch '\*\*' -and $b -notmatch '\*\*') {
        $segsA = $a -split '/'
        $segsB = $b -split '/'
        if ($segsA.Count -ne $segsB.Count) { return $false }
        for ($i = 0; $i -lt $segsA.Count; $i++) {
            $sa = $segsA[$i]
            $sb = $segsB[$i]
            $saWild = ($sa.IndexOfAny([char[]]@('*', '?')) -ge 0)
            $sbWild = ($sb.IndexOfAny([char[]]@('*', '?')) -ge 0)
            if ((-not $saWild) -and (-not $sbWild)) {
                if (-not $sa.Equals($sb, [System.StringComparison]::OrdinalIgnoreCase)) { return $false }
                continue
            }
            if (-not $saWild) {
                if (-not (Test-GlobMatch -PathValue $sa -Globs @($sb))) { return $false }
                continue
            }
            if (-not $sbWild) {
                if (-not (Test-GlobMatch -PathValue $sb -Globs @($sa))) { return $false }
                continue
            }
            $spA = Get-GlobStaticPrefix -Glob $sa
            $spB = Get-GlobStaticPrefix -Glob $sb
            $spOk = ([string]::IsNullOrEmpty($spA) -or [string]::IsNullOrEmpty($spB) -or
                $spA.StartsWith($spB, [System.StringComparison]::OrdinalIgnoreCase) -or
                $spB.StartsWith($spA, [System.StringComparison]::OrdinalIgnoreCase))
            if (-not $spOk) { return $false }
            $ssA = Get-GlobStaticSuffix -Glob $sa
            $ssB = Get-GlobStaticSuffix -Glob $sb
            $ssOk = ([string]::IsNullOrEmpty($ssA) -or [string]::IsNullOrEmpty($ssB) -or
                $ssA.EndsWith($ssB, [System.StringComparison]::OrdinalIgnoreCase) -or
                $ssB.EndsWith($ssA, [System.StringComparison]::OrdinalIgnoreCase))
            if (-not $ssOk) { return $false }
        }
    }
    return $true
}

function Normalize-StateKeyToken {
    param([string]$RawToken)
    if ([string]::IsNullOrWhiteSpace($RawToken)) { return "" }
    $clean = $RawToken.Trim().Trim(".,;")
    if ($clean -match '^\[([^\]]+)\]\.\[([^\]]+)\]$') {
        return "$($Matches[1]).$($Matches[2])"
    }
    if ($clean -match '^(\[[^\]]+\]|[A-Za-z0-9_*<>-]+)(\.(\[[^\]]+\]|[A-Za-z0-9_*<>-]+))+$') {
        $clean = $clean.Replace("[", "").Replace("]", "")
    }
    return $clean
}

function Test-IsGenericPlaceholderToken {
    param([string]$Token)
    return ($Token -match '^<[^>]+>(?:\.<[^>]+>)?$')
}

function Extract-StateKeysFromLineValue {
    param([string]$RawValue)
    $withoutParens = [regex]::Replace($RawValue, '\([^)]*\)', '')
    $trimmed = $withoutParens.Trim()
    if ([string]::IsNullOrWhiteSpace($trimmed) -or $trimmed -match '^(?i)(none|n/a|omit)\b') {
        return @()
    }
    $keys = New-Object System.Collections.Generic.List[string]
    foreach ($m in [regex]::Matches($withoutParens, '`([^`]+)`')) {
        $norm = Normalize-StateKeyToken -RawToken $m.Groups[1].Value
        if ($norm -and -not (Test-IsGenericPlaceholderToken -Token $norm) -and -not ($keys -contains $norm)) {
            $keys.Add($norm)
        }
    }
    if ($keys.Count -eq 0) {
        foreach ($part in ($trimmed -split ",")) {
            $norm = Normalize-StateKeyToken -RawToken $part
            if ($norm -match '^(/[A-Za-z0-9_.*<>-]+|[A-Za-z0-9_*<>-]+\.[A-Za-z0-9_*<>-]+)$' -and
                -not (Test-IsGenericPlaceholderToken -Token $norm) -and
                -not ($keys -contains $norm)) {
                $keys.Add($norm)
            }
        }
    }
    return @($keys)
}

function Parse-SpecMarkdownMetadata {
    param([string]$FilePath)
    $raw = Get-Content -LiteralPath $FilePath -Raw -Encoding UTF8
    $lines = $raw -split "`r?`n"

    $relFromSpec = ""
    try {
        $relFromSpec = Get-RepoRelativeNormalizedPath -BasePath $resolvedSpecRoot -TargetPath (Resolve-Path -LiteralPath $FilePath).Path
    }
    catch { $relFromSpec = "" }
    $currentDirLayer = if ($relFromSpec -match '^(standards|features|architecture|shared)/') { $Matches[1] } else { "" }

    $frontmatter = New-OrdinalMap
    $appliesTo = New-Object System.Collections.Generic.List[string]
    $dependsOnLinks = New-Object System.Collections.Generic.List[string]
    $mdDefinesSchema = New-Object System.Collections.Generic.List[string]
    $mdOwnsState = New-Object System.Collections.Generic.List[string]
    $mdSharedWrites = New-Object System.Collections.Generic.List[string]
    $mdReadsState = New-Object System.Collections.Generic.List[string]
    $declaredStateFields = New-OrdinalSet
    $sqlFencedBlocks = New-Object System.Collections.Generic.List[string]

    if ($lines.Count -gt 0 -and $lines[0].Trim() -eq "---") {
        $inAppliesList = $false
        for ($i = 1; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            if ($line.Trim() -eq "---") { break }
            if ($line -match '^\s*applies_to\s*:\s*\[(.*)\]\s*$') {
                $inAppliesList = $false
                foreach ($item in ($Matches[1] -split ",")) {
                    $clean = $item.Trim().Trim("'", '"')
                    if (-not [string]::IsNullOrWhiteSpace($clean)) { $appliesTo.Add($clean) }
                }
            }
            elseif ($line -match '^\s*applies_to\s*:\s*$') {
                $inAppliesList = $true
            }
            elseif ($inAppliesList -and $line -match '^\s*-\s*(.+?)\s*$') {
                $clean = $Matches[1].Trim().Trim("'", '"')
                if (-not [string]::IsNullOrWhiteSpace($clean)) { $appliesTo.Add($clean) }
            }
            elseif ($line -match '^\s*([A-Za-z0-9_]+)\s*:\s*(.+?)\s*$') {
                $inAppliesList = $false
                $frontmatter[$Matches[1]] = $Matches[2].Trim().Trim("'", '"')
            }
        }
    }

    $logicalId = if ($frontmatter.ContainsKey("id")) { $frontmatter["id"] } else { $null }
    $layerRefHints = New-Object System.Collections.Generic.List[string]
    $proseDownwardRefs = New-Object System.Collections.Generic.List[string]
    $inFence = $false
    $fenceLang = ""
    $fenceLines = New-Object System.Collections.Generic.List[string]
    $currentHeading = ""
    $inDependsHeadingSection = $false
    $inDependsInlineBullet = $false
    $inDependsBulletBlock = $false
    $inNonGoalsSection = $false
    $activeStateField = $null

    foreach ($line in $lines) {
        if ($line.TrimStart() -match '^```(.*)$') {
            if (-not $inFence) {
                $inFence = $true
                $fenceLang = $Matches[1].Trim().ToLowerInvariant()
                $fenceLines.Clear()
            }
            else {
                if ($fenceLang -eq "sql" -and $fenceLines.Count -gt 0) {
                    $sqlFencedBlocks.Add(($fenceLines -join "`n"))
                }
                $inFence = $false
                $fenceLang = ""
                $fenceLines.Clear()
            }
            continue
        }
        if ($inFence) {
            if ($fenceLang -eq "sql") { $fenceLines.Add($line) }
            continue
        }

        if ($line -match '^\s*#{1,6}\s+(.+?)\s*$') {
            $currentHeading = $Matches[1].Trim()
            $inDependsHeadingSection = ($currentHeading -match '^(?i)(Dependencies|Depends On|Related Shared Specs|Related Specs)\b')
            $inDependsInlineBullet = $false
            $inDependsBulletBlock = $inDependsHeadingSection
            $inNonGoalsSection = ($currentHeading -match '^(?i)(Explicit Non-Goals|Non-Goals|Scope Boundaries|Out of Scope)\b')
            $activeStateField = $null
        }
        elseif ($line -match '^\s*-\s*\*\*Depends On') {
            $inDependsInlineBullet = $true
            $inDependsBulletBlock = $true
            $activeStateField = $null
        }
        elseif ($line -match '^\s*-\s*\*\*' -and $line -notmatch '^\s*-\s*\*\*Depends On') {
            $inDependsInlineBullet = $false
            $inDependsBulletBlock = $inDependsHeadingSection
        }

        if (-not $logicalId -and $line -match '\*\*Logical ID:\*\*\s*`([^`]+)`') {
            $logicalId = $Matches[1].Trim()
        }

        if ($inDependsBulletBlock -and $line -match '^\s*(?:[-*]|\d+\.)\s+') {
            foreach ($m in [regex]::Matches($line, '`((?:architecture|shared)/[a-z0-9][a-z0-9-]*)`')) {
                $candidate = $m.Groups[1].Value
                if ($candidate -notmatch '<|>' -and $candidate -ne $logicalId -and -not ($dependsOnLinks -contains $candidate)) {
                    $dependsOnLinks.Add($candidate)
                }
            }
            foreach ($m in [regex]::Matches($line, '\[[^\]]+\]\(\.\./(architecture|shared)/([a-z0-9][a-z0-9-]*)\.md\)')) {
                $candidate = "$($m.Groups[1].Value)/$($m.Groups[2].Value)"
                if ($candidate -ne $logicalId -and -not ($dependsOnLinks -contains $candidate)) {
                    $dependsOnLinks.Add($candidate)
                }
            }
            if ($currentDirLayer -in @("architecture", "shared")) {
                foreach ($m in [regex]::Matches($line, '\[[^\]]+\]\(\./([a-z0-9][a-z0-9-]*)\.md\)')) {
                    $candidate = "$currentDirLayer/$($m.Groups[1].Value)"
                    if ($candidate -ne $logicalId -and -not ($dependsOnLinks -contains $candidate)) {
                        $dependsOnLinks.Add($candidate)
                    }
                }
            }
        }

        if ($line -match '^\s*-\s*(?:\*\*)?`?(defines_schema|owns_state|shared_writes|reads_state)`?(?:\*\*)?\s*(?:\([^)]*\))?\s*:\s*(.*)$') {
            $field = $Matches[1]
            $valPart = $Matches[2]
            $activeStateField = $field
            $null = $declaredStateFields.Add($field)
            $extracted = @(Extract-StateKeysFromLineValue -RawValue $valPart)
            foreach ($k in $extracted) {
                switch ($field) {
                    "defines_schema" { if (-not ($mdDefinesSchema -contains $k)) { $mdDefinesSchema.Add($k) } }
                    "owns_state"     { if (-not ($mdOwnsState -contains $k)) { $mdOwnsState.Add($k) } }
                    "shared_writes"  { if (-not ($mdSharedWrites -contains $k)) { $mdSharedWrites.Add($k) } }
                    "reads_state"    { if (-not ($mdReadsState -contains $k)) { $mdReadsState.Add($k) } }
                }
            }
        }
        elseif ($activeStateField -and $line -match '^(?:\s{2,}|\t)-\s+(.*)$') {
            $extracted = @(Extract-StateKeysFromLineValue -RawValue $Matches[1])
            foreach ($k in $extracted) {
                switch ($activeStateField) {
                    "defines_schema" { if (-not ($mdDefinesSchema -contains $k)) { $mdDefinesSchema.Add($k) } }
                    "owns_state"     { if (-not ($mdOwnsState -contains $k)) { $mdOwnsState.Add($k) } }
                    "shared_writes"  { if (-not ($mdSharedWrites -contains $k)) { $mdSharedWrites.Add($k) } }
                    "reads_state"    { if (-not ($mdReadsState -contains $k)) { $mdReadsState.Add($k) } }
                }
            }
        }
        elseif (-not [string]::IsNullOrWhiteSpace($line)) {
            $activeStateField = $null
        }

        if ($line.TrimStart().StartsWith(">")) { continue }

        foreach ($m in [regex]::Matches($line, '`(constitution|(?:standards|features|architecture|shared)/[a-z0-9][a-z0-9-]*)`')) {
            $refId = $m.Groups[1].Value
            if ($refId -ne $logicalId -and -not ($layerRefHints -contains $refId)) {
                $layerRefHints.Add($refId)
            }
            if (-not $inNonGoalsSection -and -not $inDependsBulletBlock -and $refId -match '^(architecture|shared)/' -and $refId -ne $logicalId -and -not ($proseDownwardRefs -contains $refId)) {
                $proseDownwardRefs.Add($refId)
            }
        }
        foreach ($m in [regex]::Matches($line, '\.\.?/(standards|features|architecture|shared)/([a-z0-9][a-z0-9-]*)\.md')) {
            $refId = "$($m.Groups[1].Value)/$($m.Groups[2].Value)"
            if ($refId -ne $logicalId -and -not ($layerRefHints -contains $refId)) {
                $layerRefHints.Add($refId)
            }
            if (-not $inNonGoalsSection -and -not $inDependsBulletBlock -and $refId -match '^(architecture|shared)/' -and $refId -ne $logicalId -and -not ($proseDownwardRefs -contains $refId)) {
                $proseDownwardRefs.Add($refId)
            }
        }
    }

    [PSCustomObject]@{
        LogicalId           = $logicalId
        AppliesTo           = @($appliesTo)
        DependsOnHints      = @($dependsOnLinks)
        LayerRefHints       = @($layerRefHints)
        ProseDownwardRefs   = @($proseDownwardRefs)
        DefinesSchema       = @($mdDefinesSchema)
        OwnsState           = @($mdOwnsState)
        SharedWrites        = @($mdSharedWrites)
        ReadsState          = @($mdReadsState)
        DeclaredStateFields = @($declaredStateFields)
        SqlFencedBlocks     = @($sqlFencedBlocks)
    }
}

$script:LoadedSchemaCache = New-OrdinalMap
$script:SchemaIdIndex = $null

function Get-CachedSchemaObject {
    param([string]$SchemaPath)
    $full = (Resolve-Path -LiteralPath $SchemaPath).Path
    if (-not $script:LoadedSchemaCache.ContainsKey($full)) {
        $raw = Get-Content -LiteralPath $full -Raw -Encoding UTF8
        $script:LoadedSchemaCache[$full] = ConvertFrom-SpecJsonText -RawJson $raw
    }
    return [PSCustomObject]@{
        Path = $full
        Obj  = $script:LoadedSchemaCache[$full]
    }
}

function Get-SpecSchemaIdIndex {
    if ($null -ne $script:SchemaIdIndex) { return $script:SchemaIdIndex }
    $idMap = New-OrdinalMap
    $prefixDirs = New-Object System.Collections.Generic.List[object]
    foreach ($sf in Get-ChildItem -LiteralPath $resolvedSpecRoot -Recurse -Filter "*.schema.json" -File -ErrorAction SilentlyContinue) {
        try {
            $loaded = Get-CachedSchemaObject -SchemaPath $sf.FullName
            $sc = $loaded.Obj
            if (Test-IsJsonObject -Value $sc) {
                $sid = Get-JsonObjectValue -Obj $sc -Key '$id' -Default $null
                if ($sid -is [string] -and -not [string]::IsNullOrWhiteSpace($sid)) {
                    $idMap[$sid] = [PSCustomObject]@{ Path = $loaded.Path; Obj = $sc }
                    $slash = $sid.LastIndexOf('/')
                    if ($slash -ge 0) {
                        $prefixDirs.Add([PSCustomObject]@{
                            Prefix = $sid.Substring(0, $slash + 1)
                            Dir    = (Split-Path -Parent $loaded.Path)
                        })
                    }
                }
            }
        }
        catch { }
    }
    $script:SchemaIdIndex = [PSCustomObject]@{
        IdMap      = $idMap
        PrefixDirs = $prefixDirs.ToArray()
    }
    return $script:SchemaIdIndex
}

function Resolve-JsonPointer {
    param($Root, [string]$Ref)
    if ($Ref -eq "#" -or $Ref -eq "") { return $Root }
    if (-not $Ref.StartsWith("#/")) { return $null }
    $parts = $Ref.Substring(2) -split "/"
    $curr = $Root
    foreach ($p in $parts) {
        $key = $p.Replace("~1", "/").Replace("~0", "~")
        if (Test-IsJsonObject -Value $curr) {
            if (-not (Test-JsonObjectHasKey -Obj $curr -Key $key)) { return $null }
            $curr = Get-JsonObjectValue -Obj $curr -Key $key
        }
        elseif (Test-IsJsonArray -Value $curr) {
            $idx = 0
            if (-not [int]::TryParse($key, [ref]$idx) -or $idx -lt 0 -or $idx -ge $curr.Count) { return $null }
            $curr = $curr[$idx]
        }
        else {
            return $null
        }
    }
    if (Test-IsJsonArray -Value $curr) { return ,$curr }
    return $curr
}

function Resolve-SpecJsonRef {
    param($CurrentRoot, [string]$CurrentSchemaPath, [string]$Ref)
    if ([string]::IsNullOrWhiteSpace($Ref)) { return $null }
    $hashIdx = $Ref.IndexOf("#")
    $baseUri = if ($hashIdx -ge 0) { $Ref.Substring(0, $hashIdx) } else { $Ref }
    $fragment = if ($hashIdx -ge 0) { $Ref.Substring($hashIdx) } else { "#" }

    if ([string]::IsNullOrEmpty($baseUri)) {
        $node = Resolve-JsonPointer -Root $CurrentRoot -Ref $fragment
        if ($null -eq $node) { return $null }
        return [PSCustomObject]@{
            Node       = $node
            RootSchema = $CurrentRoot
            SchemaPath = $CurrentSchemaPath
        }
    }

    $idIdx = Get-SpecSchemaIdIndex
    $specPrefix = $resolvedSpecRoot.TrimEnd("\", "/") + [System.IO.Path]::DirectorySeparatorChar

    if ($idIdx.IdMap.ContainsKey($baseUri)) {
        $entry = $idIdx.IdMap[$baseUri]
        $node = Resolve-JsonPointer -Root $entry.Obj -Ref $fragment
        if ($null -eq $node) { return $null }
        return [PSCustomObject]@{
            Node       = $node
            RootSchema = $entry.Obj
            SchemaPath = $entry.Path
        }
    }

    foreach ($pd in $idIdx.PrefixDirs) {
        if ($baseUri.StartsWith($pd.Prefix, [System.StringComparison]::Ordinal)) {
            $rel = $baseUri.Substring($pd.Prefix.Length)
            $cand = [System.IO.Path]::GetFullPath((Join-Path $pd.Dir ($rel.Replace("/", [System.IO.Path]::DirectorySeparatorChar))))
            if ($cand.StartsWith($specPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $cand -PathType Leaf)) {
                $loaded = Get-CachedSchemaObject -SchemaPath $cand
                $node = Resolve-JsonPointer -Root $loaded.Obj -Ref $fragment
                if ($null -eq $node) { return $null }
                return [PSCustomObject]@{
                    Node       = $node
                    RootSchema = $loaded.Obj
                    SchemaPath = $loaded.Path
                }
            }
        }
    }

    if ($baseUri -notmatch '^[a-zA-Z][a-zA-Z0-9+.-]*://' -and (Test-IsJsonObject -Value $CurrentRoot)) {
        $currId = Get-JsonObjectValue -Obj $CurrentRoot -Key '$id' -Default $null
        if ($currId -is [string] -and $currId -match '^[a-zA-Z][a-zA-Z0-9+.-]*://') {
            try {
                $resolvedUri = [System.Uri]::new([System.Uri]$currId, $baseUri).AbsoluteUri
                if ($idIdx.IdMap.ContainsKey($resolvedUri)) {
                    $entry = $idIdx.IdMap[$resolvedUri]
                    $node = Resolve-JsonPointer -Root $entry.Obj -Ref $fragment
                    if ($null -ne $node) {
                        return [PSCustomObject]@{
                            Node       = $node
                            RootSchema = $entry.Obj
                            SchemaPath = $entry.Path
                        }
                    }
                }
            }
            catch { }
        }
    }

    if ($baseUri -match '^[a-zA-Z][a-zA-Z0-9+.-]*://') { return $null }

    $baseDir = Split-Path -Parent $CurrentSchemaPath
    $combined = [System.IO.Path]::GetFullPath((Join-Path $baseDir ($baseUri.Replace("/", [System.IO.Path]::DirectorySeparatorChar))))
    if (-not $combined.StartsWith($specPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $null
    }
    if (-not (Test-Path -LiteralPath $combined -PathType Leaf)) { return $null }

    $loaded = Get-CachedSchemaObject -SchemaPath $combined
    $node = Resolve-JsonPointer -Root $loaded.Obj -Ref $fragment
    if ($null -eq $node) { return $null }
    return [PSCustomObject]@{
        Node       = $node
        RootSchema = $loaded.Obj
        SchemaPath = $loaded.Path
    }
}

$script:StrictDateTimeRegistered = $false
$script:JsonSchemaNetContext = $null

function ConvertTo-SafeFileUri {
    param([string]$FilePath)
    $full = [System.IO.Path]::GetFullPath($FilePath).Replace("\", "/")
    if (-not $full.StartsWith("/")) { $full = "/" + $full }
    $encoded = $full.Replace("%", "%25").Replace("#", "%23").Replace("?", "%3F")
    return [System.Uri]::new("file://$encoded")
}

function Import-JsonSchemaFromFileSafe {
    param([string]$FullPath)
    if ($FullPath.IndexOfAny([char[]]@('#', '?')) -ge 0) {
        $raw = Get-Content -LiteralPath $FullPath -Raw -Encoding UTF8
        return [Json.Schema.JsonSchema]::FromText($raw)
    }
    return [Json.Schema.JsonSchema]::FromFile($FullPath)
}

function Get-JsonSchemaNetContext {
    if ($null -ne $script:JsonSchemaNetContext) { return $script:JsonSchemaNetContext }

    if (-not $script:StrictDateTimeRegistered) {
        $dtPred = [System.Func[System.Text.Json.Nodes.JsonNode, bool]]{
            param($node)
            if ($null -eq $node -or $node.GetValueKind() -ne [System.Text.Json.JsonValueKind]::String) { return $true }
            $val = $node.GetValue[string]()
            if ($val -notmatch '^[0-9]{4}-[0-9]{2}-[0-9]{2}[Tt][0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?([Zz]|[+-][0-9]{2}:[0-9]{2})$') { return $false }
            $normDt = ($val -replace 't', 'T' -replace 'z', 'Z')
            try { $null = [System.Xml.XmlConvert]::ToDateTimeOffset($normDt); return $true } catch { return $false }
        }
        [Json.Schema.Formats]::Register([Json.Schema.PredicateFormat]::new("date-time", $dtPred))
        $script:StrictDateTimeRegistered = $true
    }

    $opts = [Json.Schema.EvaluationOptions]::new()
    $opts.RequireFormatValidation = $true
    $opts.OutputFormat = [Json.Schema.OutputFormat]::List

    $compiledByPath = [System.Collections.Hashtable]::new([System.StringComparer]::OrdinalIgnoreCase)
    $prefixDirEntries = New-Object System.Collections.Generic.List[object]
    $schemaFiles = [System.IO.Directory]::EnumerateFiles($resolvedSpecRoot, "*.schema.json", [System.IO.SearchOption]::AllDirectories)

    foreach ($sfPath in $schemaFiles) {
        $full = [System.IO.Path]::GetFullPath($sfPath)
        try {
            $js = Import-JsonSchemaFromFileSafe -FullPath $full
            $compiledByPath[$full] = $js
            $opts.SchemaRegistry.Register($js)
            $opts.SchemaRegistry.Register((ConvertTo-SafeFileUri -FilePath $full), $js)

            $loadedMeta = Get-CachedSchemaObject -SchemaPath $full
            if (Test-IsJsonObject -Value $loadedMeta.Obj) {
                $sid = Get-JsonObjectValue -Obj $loadedMeta.Obj -Key '$id' -Default $null
                if ($sid -is [string] -and $sid -match '^[a-zA-Z][a-zA-Z0-9+.-]*://') {
                    $slash = $sid.LastIndexOf('/')
                    if ($slash -ge 0) {
                        $prefixDirEntries.Add([PSCustomObject]@{
                            Prefix = $sid.Substring(0, $slash + 1)
                            Dir    = (Split-Path -Parent $full)
                        })
                    }
                }
            }
        }
        catch { }
    }

    foreach ($pd in $prefixDirEntries) {
        foreach ($sfPath in $compiledByPath.Keys) {
            $dirFull = Split-Path -Parent $sfPath
            if ($dirFull.Equals($pd.Dir, [System.StringComparison]::OrdinalIgnoreCase)) {
                $aliasUri = $null
                if ([System.Uri]::TryCreate(($pd.Prefix + [System.IO.Path]::GetFileName($sfPath)), [System.UriKind]::Absolute, [ref]$aliasUri)) {
                    $opts.SchemaRegistry.Register($aliasUri, $compiledByPath[$sfPath])
                }
            }
        }
    }

    $script:JsonSchemaNetContext = [PSCustomObject]@{
        Options        = $opts
        CompiledByPath = $compiledByPath
    }
    return $script:JsonSchemaNetContext
}

function Format-JsonSchemaEvaluationErrors {
    param($EvalResult)
    $msgs = New-Object System.Collections.Generic.List[string]
    if ($null -eq $EvalResult) { return @() }
    if ($EvalResult.HasErrors) {
        $loc = if ($EvalResult.InstanceLocation) { [string]$EvalResult.InstanceLocation } else { "$" }
        foreach ($kv in $EvalResult.Errors.GetEnumerator()) {
            $msgs.Add("${loc} [$($kv.Key)]: $($kv.Value)")
        }
    }
    if ($EvalResult.Details) {
        foreach ($det in $EvalResult.Details) {
            if ($det.HasErrors) {
                $loc = if ($det.InstanceLocation) { [string]$det.InstanceLocation } else { "$" }
                foreach ($kv in $det.Errors.GetEnumerator()) {
                    $entry = "${loc} [$($kv.Key)]: $($kv.Value)"
                    if (-not ($msgs -contains $entry)) { $msgs.Add($entry) }
                }
                if ($msgs.Count -ge 5) { break }
            }
        }
    }
    if ($msgs.Count -eq 0) { $msgs.Add("Schema evaluation failed.") }
    return $msgs.ToArray()
}

function Invoke-NativeSchemaValidation {
    param(
        [string]$SchemaPath,
        [string[]]$ValidFixtures = @(),
        [string[]]$InvalidFixtures = @(),
        [bool]$ValidateExamples = $true
    )
    $errs = New-Object System.Collections.Generic.List[string]
    $canonPath = [System.IO.Path]::GetFullPath($SchemaPath)
    $ctx = Get-JsonSchemaNetContext

    $schemaJsonNode = $null
    try {
        $rawSchemaText = Get-Content -LiteralPath $canonPath -Raw -Encoding UTF8
        $schemaJsonNode = [System.Text.Json.Nodes.JsonNode]::Parse($rawSchemaText)
    }
    catch {
        $errs.Add("Failed to parse JSON schema '$canonPath': $($_.Exception.Message)")
        return [PSCustomObject]@{ Mode = "pwsh-jsonschema-net-2020-12"; Ok = $false; Errors = $errs.ToArray() }
    }

    if (-not ($schemaJsonNode -is [System.Text.Json.Nodes.JsonObject]) -or -not $schemaJsonNode.ContainsKey('$schema')) {
        $errs.Add("#: root `$schema must be 'https://json-schema.org/draft/2020-12/schema'.")
    }
    else {
        $schemaVer = [string]$schemaJsonNode['$schema']
        if ($schemaVer -notmatch '^https://json-schema\.org/draft/2020-12/schema#?$') {
            $errs.Add("#: root `$schema must be 'https://json-schema.org/draft/2020-12/schema' (found '$schemaVer').")
        }
    }

    $js = $ctx.CompiledByPath[$canonPath]
    if ($null -eq $js) {
        try {
            $js = Import-JsonSchemaFromFileSafe -FullPath $canonPath
            $ctx.SchemaRegistryRegistered = $true
            $ctx.Options.SchemaRegistry.Register($js)
            $ctx.Options.SchemaRegistry.Register((ConvertTo-SafeFileUri -FilePath $canonPath), $js)
            $ctx.CompiledByPath[$canonPath] = $js
        }
        catch {
            $errs.Add("Invalid JSON Schema '$canonPath': $($_.Exception.Message)")
            return [PSCustomObject]@{ Mode = "pwsh-jsonschema-net-2020-12"; Ok = $false; Errors = $errs.ToArray() }
        }
    }

    if ($errs.Count -gt 0) {
        return [PSCustomObject]@{ Mode = "pwsh-jsonschema-net-2020-12"; Ok = $false; Errors = $errs.ToArray() }
    }

    foreach ($vf in $ValidFixtures) {
        try {
            $vNode = [System.Text.Json.Nodes.JsonNode]::Parse((Get-Content -LiteralPath $vf -Raw -Encoding UTF8))
            $res = $js.Evaluate($vNode, $ctx.Options)
            if (-not $res.IsValid) {
                $detailStr = (Format-JsonSchemaEvaluationErrors -EvalResult $res) -join '; '
                $errs.Add("Valid fixture '$(Split-Path -Leaf $vf)' failed schema: $detailStr")
            }
        }
        catch {
            $errs.Add("Valid fixture '$(Split-Path -Leaf $vf)' parse/eval error: $($_.Exception.Message)")
        }
    }

    foreach ($ivf in $InvalidFixtures) {
        try {
            $ivNode = [System.Text.Json.Nodes.JsonNode]::Parse((Get-Content -LiteralPath $ivf -Raw -Encoding UTF8))
            $res = $js.Evaluate($ivNode, $ctx.Options)
            if ($res.IsValid) {
                $errs.Add("Invalid fixture '$(Split-Path -Leaf $ivf)' unexpectedly passed schema.")
            }
        }
        catch {
            $errs.Add("Invalid fixture '$(Split-Path -Leaf $ivf)' parse/eval error: $($_.Exception.Message)")
        }
    }

    if ($ValidateExamples -and ($schemaJsonNode -is [System.Text.Json.Nodes.JsonObject]) -and $schemaJsonNode.ContainsKey("examples")) {
        $exArr = $schemaJsonNode["examples"]
        if ($exArr -is [System.Text.Json.Nodes.JsonArray]) {
            for ($exIdx = 0; $exIdx -lt $exArr.Count; $exIdx++) {
                try {
                    $res = $js.Evaluate($exArr[$exIdx], $ctx.Options)
                    if (-not $res.IsValid) {
                        $detailStr = (Format-JsonSchemaEvaluationErrors -EvalResult $res) -join '; '
                        $errs.Add("Schema example[$exIdx] failed validation: $detailStr")
                    }
                }
                catch {
                    $errs.Add("Schema example[$exIdx] evaluation error: $($_.Exception.Message)")
                }
            }
        }
    }

    return [PSCustomObject]@{
        Mode   = "pwsh-jsonschema-net-2020-12"
        Ok     = ($errs.Count -eq 0)
        Errors = $errs.ToArray()
    }
}

# --- Tier 1 Contract Parsers (SQL, C#, PowerShell) & Object Slicers ---

function Remove-SqlComments {
    param([string]$SqlText)
    $sb = New-Object System.Text.StringBuilder
    $i = 0
    $n = $SqlText.Length
    $inSingle = $false
    while ($i -lt $n) {
        $c = $SqlText[$i]
        if ($inSingle) {
            $null = $sb.Append($c)
            if ($c -eq "'") {
                if ($i + 1 -lt $n -and $SqlText[$i + 1] -eq "'") {
                    $null = $sb.Append("'")
                    $i += 2
                    continue
                }
                $inSingle = $false
            }
            $i++
            continue
        }
        if ($c -eq "'") {
            $inSingle = $true
            $null = $sb.Append($c)
            $i++
            continue
        }
        if ($c -eq '-' -and $i + 1 -lt $n -and $SqlText[$i + 1] -eq '-') {
            $i += 2
            while ($i -lt $n -and $SqlText[$i] -ne "`n") { $i++ }
            continue
        }
        if ($c -eq '/' -and $i + 1 -lt $n -and $SqlText[$i + 1] -eq '*') {
            $i += 2
            while ($i + 1 -lt $n -and -not ($SqlText[$i] -eq '*' -and $SqlText[$i + 1] -eq '/')) { $i++ }
            $i += 2
            $null = $sb.Append(' ')
            continue
        }
        $null = $sb.Append($c)
        $i++
    }
    return $sb.ToString()
}

function Split-TopLevelCommaList {
    param([string]$Text)
    $parts = New-Object System.Collections.Generic.List[string]
    if ([string]::IsNullOrWhiteSpace($Text)) { return @() }
    $depth = 0
    $inSingle = $false
    $inDouble = $false
    $start = 0
    for ($i = 0; $i -lt $Text.Length; $i++) {
        $c = $Text[$i]
        if ($inSingle) {
            if ($c -eq "'") {
                if ($i + 1 -lt $Text.Length -and $Text[$i + 1] -eq "'") { $i++; continue }
                $inSingle = $false
            }
            continue
        }
        if ($inDouble) {
            if ($c -eq '\' -and $i + 1 -lt $Text.Length) { $i++; continue }
            if ($c -eq '"') { $inDouble = $false }
            continue
        }
        if ($c -eq "'") { $inSingle = $true; continue }
        if ($c -eq '"') { $inDouble = $true; continue }
        if ($c -eq '(' -or $c -eq '[') { $depth++; continue }
        if ($c -eq ')' -or $c -eq ']') { if ($depth -gt 0) { $depth-- }; continue }
        if ($c -eq ',' -and $depth -eq 0) {
            $parts.Add($Text.Substring($start, $i - $start).Trim())
            $start = $i + 1
        }
    }
    if ($start -le $Text.Length) {
        $tail = $Text.Substring($start).Trim()
        if ($tail) { $parts.Add($tail) }
    }
    return @($parts)
}

function Find-BalancedDelimiterEnd {
    param([string]$Text, [int]$OpenIndex, [char]$OpenChar = '(', [char]$CloseChar = ')')
    $depth = 0
    $inSingle = $false
    $inDouble = $false
    for ($i = $OpenIndex; $i -lt $Text.Length; $i++) {
        $c = $Text[$i]
        if ($inSingle) {
            if ($c -eq "'") {
                if ($i + 1 -lt $Text.Length -and $Text[$i + 1] -eq "'") { $i++; continue }
                $inSingle = $false
            }
            continue
        }
        if ($inDouble) {
            if ($c -eq '\' -and $i + 1 -lt $Text.Length) { $i++; continue }
            if ($c -eq '"') { $inDouble = $false }
            continue
        }
        if ($c -eq "'") { $inSingle = $true; continue }
        if ($c -eq '"') { $inDouble = $true; continue }
        if ($c -eq $OpenChar) { $depth++ }
        elseif ($c -eq $CloseChar) {
            $depth--
            if ($depth -eq 0) { return $i }
        }
    }
    return -1
}

function Normalize-SqlIdentifier {
    param([string]$Raw)
    if ([string]::IsNullOrWhiteSpace($Raw)) { return "" }
    $clean = [regex]::Replace($Raw.Trim(), '\s*\.\s*', '.')
    return $clean.Replace("[", "").Replace("]", "").Replace('"', "")
}

function Test-SqlObjectNameMatch {
    param([string]$Expected, [string]$Actual)
    $a = (Normalize-SqlIdentifier -Raw $Expected).ToLowerInvariant()
    $b = (Normalize-SqlIdentifier -Raw $Actual).ToLowerInvariant()
    if ($a -eq $b) { return $true }
    $aLeaf = if ($a.Contains(".")) { $a.Substring($a.LastIndexOf(".") + 1) } else { $a }
    $bLeaf = if ($b.Contains(".")) { $b.Substring($b.LastIndexOf(".") + 1) } else { $b }
    if ((-not $a.Contains(".") -or -not $b.Contains(".")) -and $aLeaf -eq $bLeaf) { return $true }
    return $false
}

function Normalize-ContractTypeName {
    param([string]$TypeStr)
    if ([string]::IsNullOrWhiteSpace($TypeStr)) { return "" }
    $t = [regex]::Replace($TypeStr.Trim(), '\s+', ' ')
    $t = [regex]::Replace($t, '\s*\(\s*', '(')
    $t = [regex]::Replace($t, '(?i)\bAS\(', 'AS (')
    $t = [regex]::Replace($t, '\s*,\s*', ',')
    $t = [regex]::Replace($t, '\s*\)', ')')
    return $t.Trim()
}

function Extract-SqlTableColumns {
    param([string]$Content, [string]$TargetName)
    $clean = Remove-SqlComments -SqlText $Content
    $rx = [regex]::new('(?is)\bCREATE\s+TABLE\s+((?:\[[^\]]+\]|"[^"]+"|[A-Za-z_][A-Za-z0-9_]*)(?:\s*\.\s*(?:\[[^\]]+\]|"[^"]+"|[A-Za-z_][A-Za-z0-9_]*))?)\s*\(')
    foreach ($m in $rx.Matches($clean)) {
        $objName = $m.Groups[1].Value
        if (-not (Test-SqlObjectNameMatch -Expected $TargetName -Actual $objName)) { continue }
        $openIdx = $m.Index + $m.Length - 1
        $closeIdx = Find-BalancedDelimiterEnd -Text $clean -OpenIndex $openIdx -OpenChar '(' -CloseChar ')'
        if ($closeIdx -lt 0) { continue }
        $body = $clean.Substring($openIdx + 1, $closeIdx - $openIdx - 1)
        $cols = New-Object System.Collections.Generic.List[object]
        foreach ($entry in (Split-TopLevelCommaList -Text $body)) {
            $t = $entry.Trim()
            if (-not $t) { continue }
            if ($t -match '^(?i)(CONSTRAINT|PRIMARY\s+KEY|FOREIGN\s+KEY|UNIQUE|CHECK|INDEX|PERIOD\s+FOR)\b') { continue }
            if ($t -match '^(?:\[([^\]]+)\]|"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\s+(.+)$') {
                $colName = if ($Matches[1]) { $Matches[1] } elseif ($Matches[2]) { $Matches[2] } else { $Matches[3] }
                $rest = $Matches[4].Trim()
                if ($rest -match '^(?i)AS\b') {
                    $depth = 0
                    $inSingle = $false
                    $inBracket = $false
                    $exprEnd = $rest.Length
                    for ($ri = 0; $ri -lt $rest.Length; $ri++) {
                        $rc = $rest[$ri]
                        if ($inSingle) {
                            if ($rc -eq "'") {
                                if ($ri + 1 -lt $rest.Length -and $rest[$ri + 1] -eq "'") { $ri++; continue }
                                $inSingle = $false
                            }
                            continue
                        }
                        if ($inBracket) {
                            if ($rc -eq ']') { $inBracket = $false }
                            continue
                        }
                        if ($rc -eq "'") { $inSingle = $true; continue }
                        if ($rc -eq '[') { $inBracket = $true; continue }
                        if ($rc -eq '(') { $depth++; continue }
                        if ($rc -eq ')') { if ($depth -gt 0) { $depth-- }; continue }
                        if ($depth -eq 0 -and [char]::IsWhiteSpace($rc)) {
                            $tailSub = $rest.Substring($ri)
                            if ($tailSub -match '^\s+(?:NOT\s+NULL|NULL|PRIMARY\s+KEY|UNIQUE\b|CHECK\b|REFERENCES\b|CONSTRAINT\b)\b') {
                                $exprEnd = $ri
                                break
                            }
                        }
                    }
                    $rawType = $rest.Substring(0, $exprEnd).Trim()
                    $afterExpr = if ($exprEnd -lt $rest.Length) { $rest.Substring($exprEnd) } else { "" }
                    $isNotNull = ($afterExpr -match '(?i)\bNOT\s+NULL\b') -or ($afterExpr -match '(?i)\bPRIMARY\s+KEY\b' -and $afterExpr -notmatch '(?i)(?<!NOT\s)\bNULL\b')
                    $colType = Normalize-ContractTypeName -TypeStr $rawType
                }
                else {
                    $isNotNull = ($rest -match '(?i)\bNOT\s+NULL\b') -or ($rest -match '(?i)\bPRIMARY\s+KEY\b' -and $rest -notmatch '(?i)(?<!NOT\s)\bNULL\b')
                    $typeMatch = [regex]::Match($rest, '(?is)^(.*?)(?=\s+(?:NOT\s+NULL|NULL|IDENTITY\b|DEFAULT\b|PRIMARY\s+KEY|UNIQUE\b|CHECK\b|REFERENCES\b|COLLATE\b|GENERATED\b|SPARSE\b|MASKED\b|ROWGUIDCOL\b|CONSTRAINT\b)|$)')
                    $colType = Normalize-ContractTypeName -TypeStr $typeMatch.Groups[1].Value
                }
                $cols.Add([PSCustomObject]@{
                    name     = $colName
                    type     = $colType
                    nullable = (-not $isNotNull)
                })
            }
        }
        return [PSCustomObject]@{ Found = $true; Columns = $cols.ToArray() }
    }
    return [PSCustomObject]@{ Found = $false; Columns = @() }
}

function Extract-SqlSprocParams {
    param([string]$Content, [string]$TargetName)
    $clean = Remove-SqlComments -SqlText $Content
    $rx = [regex]::new('(?is)\bCREATE\s+(?:OR\s+ALTER\s+)?(?:PROCEDURE|PROC)\s+((?:\[[^\]]+\]|"[^"]+"|[A-Za-z_][A-Za-z0-9_]*)(?:\s*\.\s*(?:\[[^\]]+\]|"[^"]+"|[A-Za-z_][A-Za-z0-9_]*))?)')
    foreach ($m in $rx.Matches($clean)) {
        $objName = $m.Groups[1].Value
        if (-not (Test-SqlObjectNameMatch -Expected $TargetName -Actual $objName)) { continue }
        $after = $clean.Substring($m.Index + $m.Length)
        $asMatch = [regex]::Match($after, '(?is)^(.*?)(?<!\bEXECUTE\s+|\bEXEC\s+)\bAS\b')
        if (-not $asMatch.Success) { continue }
        $paramHeader = $asMatch.Groups[1].Value.Trim()
        # Strip optional WITH RECOMPILE / ENCRYPTION / EXECUTE AS
        $paramHeader = [regex]::Replace($paramHeader, '(?is)\bWITH\s+(?:RECOMPILE|ENCRYPTION|NATIVE_COMPILATION|SCHEMABINDING|EXECUTE\s+AS\s+(?:CALLER|SELF|OWNER|''[^'']+''))(?:\s*,\s*(?:RECOMPILE|ENCRYPTION|NATIVE_COMPILATION|SCHEMABINDING|EXECUTE\s+AS\s+(?:CALLER|SELF|OWNER|''[^'']+'')))*\s*$', '').Trim()
        if ($paramHeader.StartsWith("(") -and $paramHeader.EndsWith(")")) {
            $paramHeader = $paramHeader.Substring(1, $paramHeader.Length - 2).Trim()
        }
        $paramsList = New-Object System.Collections.Generic.List[object]
        foreach ($entry in (Split-TopLevelCommaList -Text $paramHeader)) {
            $t = $entry.Trim()
            if ($t -match '^(@[A-Za-z0-9_]+)\s+(.+)$') {
                $pName = $Matches[1]
                $rest = $Matches[2].Trim()
                $hasDefault = ($rest -match '=')
                $beforeEq = if ($hasDefault) { ($rest -split '=', 2)[0].Trim() } else { $rest }
                $beforeEq = [regex]::Replace($beforeEq, '(?i)\b(?:OUTPUT|OUT|READONLY|VARYING|NULL|NOT\s+NULL)\b', '').Trim()
                $pType = Normalize-ContractTypeName -TypeStr $beforeEq
                $paramsList.Add([PSCustomObject]@{
                    name        = $pName
                    type        = $pType
                    has_default = $hasDefault
                })
            }
        }
        return [PSCustomObject]@{ Found = $true; Parameters = $paramsList.ToArray() }
    }
    return [PSCustomObject]@{ Found = $false; Parameters = @() }
}

function Extract-SqlViewColumns {
    param([string]$Content, [string]$TargetName)
    $clean = Remove-SqlComments -SqlText $Content
    $rx = [regex]::new('(?is)\bCREATE\s+(?:OR\s+ALTER\s+)?VIEW\s+((?:\[[^\]]+\]|"[^"]+"|[A-Za-z_][A-Za-z0-9_]*)(?:\s*\.\s*(?:\[[^\]]+\]|"[^"]+"|[A-Za-z_][A-Za-z0-9_]*))?)\s*(?:\(([^)]*)\))?(?:\s+WITH\s+(?:SCHEMABINDING|ENCRYPTION|VIEW_METADATA)(?:\s*,\s*(?:SCHEMABINDING|ENCRYPTION|VIEW_METADATA))*)?\s+\bAS\b')
    foreach ($m in $rx.Matches($clean)) {
        $objName = $m.Groups[1].Value
        if (-not (Test-SqlObjectNameMatch -Expected $TargetName -Actual $objName)) { continue }
        $cols = New-Object System.Collections.Generic.List[object]
        if ($m.Groups[2].Success -and -not [string]::IsNullOrWhiteSpace($m.Groups[2].Value)) {
            foreach ($c in (Split-TopLevelCommaList -Text $m.Groups[2].Value)) {
                $cols.Add([PSCustomObject]@{ name = (Normalize-SqlIdentifier -Raw $c) })
            }
            return [PSCustomObject]@{ Found = $true; Columns = $cols.ToArray() }
        }
        $afterAs = $clean.Substring($m.Index + $m.Length)
        $selMatch = [regex]::Match($afterAs, '(?is)\bSELECT\s+(?:DISTINCT\s+|ALL\s+)?(?:TOP\s*\([^)]+\)\s*(?:PERCENT\s+)?|TOP\s+\d+\s*(?:PERCENT\s+)?)?')
        if ($selMatch.Success) {
            $scanStart = $selMatch.Index + $selMatch.Length
            $depth = 0
            $inSingle = $false
            $fromIdx = -1
            for ($i = $scanStart; $i -lt $afterAs.Length; $i++) {
                $ch = $afterAs[$i]
                if ($inSingle) {
                    if ($ch -eq "'") {
                        if ($i + 1 -lt $afterAs.Length -and $afterAs[$i + 1] -eq "'") { $i++; continue }
                        $inSingle = $false
                    }
                    continue
                }
                if ($ch -eq "'") { $inSingle = $true; continue }
                if ($ch -eq '(') { $depth++; continue }
                if ($ch -eq ')') { if ($depth -gt 0) { $depth-- }; continue }
                if ($depth -eq 0 -and $afterAs.Substring($i) -match '^(?i)\bFROM\b') {
                    $fromIdx = $i
                    break
                }
            }
            $selBody = if ($fromIdx -ge 0) { $afterAs.Substring($scanStart, $fromIdx - $scanStart) } else { $afterAs.Substring($scanStart) }
            foreach ($item in (Split-TopLevelCommaList -Text $selBody)) {
                $it = $item.Trim()
                if (-not $it) { continue }
                $colName = ""
                if ($it -match '(?is)\bAS\s+(?:\[([^\]]+)\]|"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\s*$') {
                    $colName = if ($Matches[1]) { $Matches[1] } elseif ($Matches[2]) { $Matches[2] } else { $Matches[3] }
                }
                elseif ($it -match '^(?:\[([^\]]+)\]|"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\s*=') {
                    $colName = if ($Matches[1]) { $Matches[1] } elseif ($Matches[2]) { $Matches[2] } else { $Matches[3] }
                }
                elseif ($it -match '(?:\.)?(?:\[([^\]]+)\]|"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\s*$') {
                    $colName = if ($Matches[1]) { $Matches[1] } elseif ($Matches[2]) { $Matches[2] } else { $Matches[3] }
                }
                if ($colName) { $cols.Add([PSCustomObject]@{ name = $colName }) }
            }
        }
        return [PSCustomObject]@{ Found = $true; Columns = $cols.ToArray() }
    }
    return [PSCustomObject]@{ Found = $false; Columns = @() }
}

function Remove-CSharpComments {
    param([string]$Code)
    $sb = New-Object System.Text.StringBuilder
    $i = 0
    $n = $Code.Length
    $inStr = $false
    $inChar = $false
    $inVerbatim = $false
    while ($i -lt $n) {
        $c = $Code[$i]
        if ($inVerbatim) {
            $null = $sb.Append($c)
            if ($c -eq '"') {
                if ($i + 1 -lt $n -and $Code[$i + 1] -eq '"') { $null = $sb.Append('"'); $i += 2; continue }
                $inVerbatim = $false
            }
            $i++; continue
        }
        if ($inStr) {
            $null = $sb.Append($c)
            if ($c -eq '\' -and $i + 1 -lt $n) { $null = $sb.Append($Code[$i + 1]); $i += 2; continue }
            if ($c -eq '"') { $inStr = $false }
            $i++; continue
        }
        if ($inChar) {
            $null = $sb.Append($c)
            if ($c -eq '\' -and $i + 1 -lt $n) { $null = $sb.Append($Code[$i + 1]); $i += 2; continue }
            if ($c -eq "'") { $inChar = $false }
            $i++; continue
        }
        if ($c -eq '@' -and $i + 1 -lt $n -and $Code[$i + 1] -eq '"') {
            $inVerbatim = $true
            $null = $sb.Append('@"')
            $i += 2; continue
        }
        if ($c -eq '"') { $inStr = $true; $null = $sb.Append($c); $i++; continue }
        if ($c -eq "'") { $inChar = $true; $null = $sb.Append($c); $i++; continue }
        if ($c -eq '/' -and $i + 1 -lt $n -and $Code[$i + 1] -eq '/') {
            $i += 2
            while ($i -lt $n -and $Code[$i] -ne "`n") { $i++ }
            continue
        }
        if ($c -eq '/' -and $i + 1 -lt $n -and $Code[$i + 1] -eq '*') {
            $i += 2
            while ($i + 1 -lt $n -and -not ($Code[$i] -eq '*' -and $Code[$i + 1] -eq '/')) { $i++ }
            $i += 2; $null = $sb.Append(' '); continue
        }
        $null = $sb.Append($c)
        $i++
    }
    return $sb.ToString()
}

function Remove-LeadingCSharpAttributes {
    param([string]$Text)
    $work = $Text.Trim()
    while ($work.StartsWith('[')) {
        $attrEnd = Find-BalancedDelimiterEnd -Text $work -OpenIndex 0 -OpenChar '[' -CloseChar ']'
        if ($attrEnd -lt 0) { break }
        $work = $work.Substring($attrEnd + 1).TrimStart()
    }
    return $work
}

function Extract-CSharpTypeMembers {
    param([string]$Content, [string]$TargetName)
    $clean = Remove-CSharpComments -Code $Content
    $leafTarget = if ($TargetName.Contains(".")) { $TargetName.Substring($TargetName.LastIndexOf(".") + 1) } else { $TargetName }
    $rx = [regex]::new('(?m)(?:^|[\r\n;{}\s])(?:(?:public|internal|private|protected|file|sealed|abstract|static|partial|readonly|ref)\s+)*(record(?:\s+(?:class|struct))?|class|struct|interface)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?')
    foreach ($m in $rx.Matches($clean)) {
        $typeKeyword = $m.Groups[1].Value
        $typeName = $m.Groups[2].Value
        if ($typeName -cne $leafTarget) { continue }
        $isRecord = ($typeKeyword -match '^record\b')
        $isInterface = ($typeKeyword -eq 'interface')
        $props = New-Object System.Collections.Generic.List[object]
        $methods = New-Object System.Collections.Generic.List[object]

        $scanIdx = $m.Index + $m.Length
        while ($scanIdx -lt $clean.Length -and [char]::IsWhiteSpace($clean[$scanIdx])) { $scanIdx++ }
        if ($scanIdx -lt $clean.Length -and $clean[$scanIdx] -eq '(') {
            $closeParenIdx = Find-BalancedDelimiterEnd -Text $clean -OpenIndex $scanIdx -OpenChar '(' -CloseChar ')'
            if ($closeParenIdx -gt $scanIdx) {
                if ($isRecord) {
                    $recParams = $clean.Substring($scanIdx + 1, $closeParenIdx - $scanIdx - 1)
                    foreach ($rp in (Split-TopLevelCommaList -Text $recParams)) {
                        $rpJsonName = $null
                        if ($rp -match '\[(?:property\s*:)?\s*JsonPropertyName\s*\(\s*"([^"]+)"\s*\)\]') {
                            $rpJsonName = $Matches[1]
                        }
                        $rpClean = Remove-LeadingCSharpAttributes -Text $rp
                        $hasDef = ($rpClean -match '=')
                        $declPart = if ($hasDef) { ($rpClean -split '=', 2)[0].Trim() } else { $rpClean }
                        if ($declPart -match '^(.+?)\s+([A-Za-z_][A-Za-z0-9_]*)$') {
                            $props.Add([PSCustomObject]@{
                                name      = $Matches[2]
                                type      = (Normalize-ContractTypeName -TypeStr $Matches[1])
                                required  = (-not $hasDef)
                                json_name = $rpJsonName
                            })
                        }
                    }
                }
                $scanIdx = $closeParenIdx + 1
            }
        }

        $tailIdx = $scanIdx
        $braceIdx = -1
        for ($i = $tailIdx; $i -lt $clean.Length; $i++) {
            if ($clean[$i] -eq ';') { break }
            if ($clean[$i] -eq '{') { $braceIdx = $i; break }
        }

        if ($braceIdx -ge 0) {
            $closeBrace = Find-BalancedDelimiterEnd -Text $clean -OpenIndex $braceIdx -OpenChar '{' -CloseChar '}'
            if ($closeBrace -gt $braceIdx) {
                $body = $clean.Substring($braceIdx + 1, $closeBrace - $braceIdx - 1)
                # Extract top-level member lines at brace depth 0 within the type body
                $topChunks = New-Object System.Collections.Generic.List[string]
                $sbChunk = New-Object System.Text.StringBuilder
                $bDepth = 0
                $pDepth = 0
                for ($i = 0; $i -lt $body.Length; $i++) {
                    $c = $body[$i]
                    if ($c -eq '(') { $pDepth++ }
                    elseif ($c -eq ')') { if ($pDepth -gt 0) { $pDepth-- } }
                    elseif ($c -eq '{') {
                        if ($bDepth -eq 0 -and $pDepth -eq 0) {
                            $topChunks.Add($sbChunk.ToString() + "{")
                            $null = $sbChunk.Clear()
                        }
                        $bDepth++
                        continue
                    }
                    elseif ($c -eq '}') {
                        if ($bDepth -gt 0) { $bDepth-- }
                        if ($bDepth -eq 0) { $null = $sbChunk.Clear() }
                        continue
                    }
                    if ($bDepth -eq 0) {
                        if ($c -eq ';' -and $pDepth -eq 0) {
                            $topChunks.Add($sbChunk.ToString() + ";")
                            $null = $sbChunk.Clear()
                        }
                        else {
                            $null = $sbChunk.Append($c)
                        }
                    }
                }

                $csKeywords = @("if", "for", "foreach", "while", "switch", "catch", "using", "lock", "return", "throw", "new", "var")
                foreach ($chunk in $topChunks) {
                    $propJsonName = $null
                    if ($chunk -match '\[(?:property\s*:)?\s*JsonPropertyName\s*\(\s*"([^"]+)"\s*\)\]') {
                        $propJsonName = $Matches[1]
                    }
                    $stmt = Remove-LeadingCSharpAttributes -Text $chunk
                    if (-not $stmt) { continue }
                    if ($stmt -match '^(?:(?:public|internal|protected|private|required|virtual|override|abstract|sealed|static|new|readonly|init)\s+)*') {
                        $modMatch = [regex]::Match($stmt, '^((?:(?:public|internal|protected|private|required|virtual|override|abstract|sealed|static|new|readonly|init|async|extern|partial)\s+)+)')
                        $modTokens = if ($modMatch.Success) { @($modMatch.Groups[1].Value.Trim() -split '\s+') } else { @() }
                        if (-not $isInterface) {
                            if (-not (($modTokens -contains "public") -or ($modTokens -contains "protected"))) { continue }
                        }
                        elseif (($modTokens -contains "private") -or (($modTokens -contains "internal") -and ($modTokens -notcontains "protected"))) {
                            continue
                        }
                        $hasRequired = ($modTokens -contains "required")
                        $stripped = if ($modMatch.Success) { $stmt.Substring($modMatch.Length).Trim() } else { $stmt }
                        if ($stripped -match '^([A-Za-z_][A-Za-z0-9_<>\[\].,?\s]*?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:\{|=>)') {
                            $rType = Normalize-ContractTypeName -TypeStr $Matches[1]
                            $pName = $Matches[2]
                            if ($csKeywords -notcontains $pName -and $csKeywords -notcontains $rType -and $rType -notmatch '^(class|struct|record|interface|enum|delegate)$') {
                                if (-not ($props | Where-Object { $_.name -ceq $pName })) {
                                    $props.Add([PSCustomObject]@{ name = $pName; type = $rType; required = $hasRequired; json_name = $propJsonName })
                                }
                            }
                        }
                        elseif ($stripped -match '^([A-Za-z_][A-Za-z0-9_<>\[\].,?\s]*?)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?\s*\(') {
                            $rType = Normalize-ContractTypeName -TypeStr $Matches[1]
                            $mName = $Matches[2]
                            if ($csKeywords -notcontains $mName -and $mName -cne $typeName -and $rType -notmatch '^(class|struct|record|interface|enum|delegate)$') {
                                $methods.Add([PSCustomObject]@{ name = $mName; return_type = $rType })
                            }
                        }
                    }
                }
            }
        }
        return [PSCustomObject]@{ Found = $true; Properties = $props.ToArray(); Methods = $methods.ToArray() }
    }
    return [PSCustomObject]@{ Found = $false; Properties = @(); Methods = @() }
}

function Extract-PsCmdletParams {
    param([string]$Content, [string]$TargetName, [string]$SourcePath = "")
    $parseErrors = $null
    $tokens = $null
    $ast = [System.Management.Automation.Language.Parser]::ParseInput($Content, [ref]$tokens, [ref]$parseErrors)
    $paramBlock = $null
    $fnAst = $ast.FindAll({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -ieq $TargetName }, $true) | Select-Object -First 1
    if ($null -ne $fnAst) {
        $paramBlock = if ($null -ne $fnAst.Body -and $null -ne $fnAst.Body.ParamBlock) { $fnAst.Body.ParamBlock } else { $null }
        $found = $true
    }
    else {
        $baseStem = if ($SourcePath) { [System.IO.Path]::GetFileNameWithoutExtension($SourcePath) } else { "" }
        if ($baseStem -ieq $TargetName -and $null -ne $ast.ParamBlock) {
            $paramBlock = $ast.ParamBlock
            $found = $true
        }
        else {
            $found = $false
        }
    }
    if (-not $found) {
        return [PSCustomObject]@{ Found = $false; Parameters = @() }
    }
    $paramsList = New-Object System.Collections.Generic.List[object]
    if ($null -ne $paramBlock) {
        foreach ($p in $paramBlock.Parameters) {
            $pName = $p.Name.VariablePath.UserPath
            $pType = ""
            foreach ($attr in $p.Attributes) {
                if ($attr -is [System.Management.Automation.Language.TypeConstraintAst]) {
                    $pType = $attr.TypeName.FullName
                }
            }
            $paramsList.Add([PSCustomObject]@{
                name        = $pName
                type        = (Normalize-ContractTypeName -TypeStr $pType)
                has_default = ($null -ne $p.DefaultValue)
            })
        }
    }
    return [PSCustomObject]@{ Found = $true; Parameters = $paramsList.ToArray() }
}

function Get-LiveSchemaObjectSignature {
    param($SchemaObject, [string]$ResolvedSourcePath)
    $content = Get-Content -LiteralPath $ResolvedSourcePath -Raw -Encoding UTF8
    $kind = [string](Get-JsonObjectValue -Obj $SchemaObject -Key "kind" -Default "")
    $name = [string](Get-JsonObjectValue -Obj $SchemaObject -Key "name" -Default "")
    switch ($kind) {
        "sql_table"        { return (Extract-SqlTableColumns -Content $content -TargetName $name) }
        "sql_sproc"        { return (Extract-SqlSprocParams -Content $content -TargetName $name) }
        "sql_view"         { return (Extract-SqlViewColumns -Content $content -TargetName $name) }
        "csharp_type"      { return (Extract-CSharpTypeMembers -Content $content -TargetName $name) }
        "csharp_dto"       { return (Extract-CSharpTypeMembers -Content $content -TargetName $name) }
        "csharp_service"   { return (Extract-CSharpTypeMembers -Content $content -TargetName $name) }
        "csharp_interface" { return (Extract-CSharpTypeMembers -Content $content -TargetName $name) }
        "ps_cmdlet"        { return (Extract-PsCmdletParams -Content $content -TargetName $name -SourcePath $ResolvedSourcePath) }
        default            { return $null }
    }
}

function Compare-ContractSignatureItems {
    param(
        [string]$ContextLabel,
        [array]$ExpectedItems,
        [array]$ActualItems,
        [bool]$CaseSensitiveNames,
        [string]$ItemKindLabel,
        [string[]]$CheckedAttributes,
        [System.Collections.Generic.List[string]]$OutErrors
    )
    $actualMap = if ($CaseSensitiveNames) { New-OrdinalMap } else { @{} }
    foreach ($a in $ActualItems) {
        $k = if ($CaseSensitiveNames) { [string]$a.name } else { ([string]$a.name).ToLowerInvariant() }
        if (-not $actualMap.ContainsKey($k)) { $actualMap[$k] = $a }
    }
    $expectedKeys = if ($CaseSensitiveNames) { New-OrdinalSet } else { New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::OrdinalIgnoreCase) }
    foreach ($exp in $ExpectedItems) {
        $eName = [string](Get-JsonObjectValue -Obj $exp -Key "name" -Default "")
        $k = if ($CaseSensitiveNames) { $eName } else { $eName.ToLowerInvariant() }
        $null = $expectedKeys.Add($k)
        if (-not $actualMap.ContainsKey($k)) {
            $OutErrors.Add("${ContextLabel}: missing expected $ItemKindLabel '$eName'.")
            continue
        }
        $act = $actualMap[$k]
        foreach ($attr in $CheckedAttributes) {
            if (-not (Test-JsonObjectHasKey -Obj $exp -Key $attr)) { continue }
            $expVal = Get-JsonObjectValue -Obj $exp -Key $attr
            if ($attr -eq "type" -or $attr -eq "return_type") {
                $eType = (Normalize-ContractTypeName -TypeStr ([string]$expVal)).Trim('[', ']')
                $aType = (Normalize-ContractTypeName -TypeStr ([string]($act.$attr))).Trim('[', ']')
                $matchType = if ($CaseSensitiveNames) { $eType -ceq $aType } else { $eType.Equals($aType, [System.StringComparison]::OrdinalIgnoreCase) }
                if (-not $matchType) {
                    $OutErrors.Add("${ContextLabel}: $ItemKindLabel '$eName' $attr mismatch (expected '$eType', found '$aType').")
                }
            }
            elseif ($attr -in @("nullable", "has_default", "required")) {
                if ([bool]$expVal -ne [bool]($act.$attr)) {
                    $OutErrors.Add("${ContextLabel}: $ItemKindLabel '$eName' $attr mismatch (expected $([bool]$expVal), found $([bool]($act.$attr))).")
                }
            }
        }
    }
    foreach ($act in $ActualItems) {
        $aName = [string]$act.name
        $k = if ($CaseSensitiveNames) { $aName } else { $aName.ToLowerInvariant() }
        if (-not $expectedKeys.Contains($k)) {
            $OutErrors.Add("${ContextLabel}: unexpected extra $ItemKindLabel '$aName' in live source.")
        }
    }
}

function Extract-MarkdownSectionSlice {
    param([string]$MdFilePath, [string]$ObjectName, [string]$SpecSection = "")
    if (-not (Test-Path -LiteralPath $MdFilePath -PathType Leaf)) { return $null }
    $lines = (Get-Content -LiteralPath $MdFilePath -Raw -Encoding UTF8) -split "`r?`n"
    $targetHeading = if (-not [string]::IsNullOrWhiteSpace($SpecSection)) {
        ($SpecSection -replace '^#+\s*', '').Trim().Trim('`')
    }
    else {
        $ObjectName.Trim().Trim('`')
    }
    $targetLeaf = if ($targetHeading.Contains(".")) { $targetHeading.Substring($targetHeading.LastIndexOf(".") + 1) } else { $targetHeading }

    $startIdx = -1
    $startLevel = 0
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match '^\s*(#{1,6})\s+(.+?)\s*$') {
            $lvl = $Matches[1].Length
            $hd = $Matches[2].Trim().Trim('`')
            $hdNorm = Normalize-SqlIdentifier -Raw $hd
            $hdLead = ($hd -split '\s+(?:—|--|-|\()\s*', 2)[0].Trim().Trim('`')
            $hdLeadNorm = Normalize-SqlIdentifier -Raw $hdLead
            if ($hd.Equals($targetHeading, [System.StringComparison]::OrdinalIgnoreCase) -or
                $hdNorm.Equals((Normalize-SqlIdentifier -Raw $targetHeading), [System.StringComparison]::OrdinalIgnoreCase) -or
                ([string]::IsNullOrWhiteSpace($SpecSection) -and (
                    $hdNorm.Equals($targetLeaf, [System.StringComparison]::OrdinalIgnoreCase) -or
                    $hdLeadNorm.Equals((Normalize-SqlIdentifier -Raw $targetHeading), [System.StringComparison]::OrdinalIgnoreCase) -or
                    $hdLeadNorm.Equals($targetLeaf, [System.StringComparison]::OrdinalIgnoreCase)
                ))) {
                $startIdx = $i
                $startLevel = $lvl
                break
            }
        }
    }
    if ($startIdx -lt 0) { return $null }
    $endIdx = $lines.Count
    for ($j = $startIdx + 1; $j -lt $lines.Count; $j++) {
        if ($lines[$j] -match '^\s*(#{1,6})\s+') {
            if ($Matches[1].Length -le $startLevel) {
                $endIdx = $j
                break
            }
        }
    }
    return (($lines[$startIdx..($endIdx - 1)] -join "`n").Trim())
}

function Get-NodeProp {
    param($Obj, [string]$Name, $Default = $null)
    return (Get-JsonObjectValue -Obj $Obj -Key $Name -Default $Default)
}

function Get-NodeListProp {
    param($Obj, [string]$Name)
    $val = Get-JsonObjectValue -Obj $Obj -Key $Name -Default $null
    if ($null -eq $val -or -not (Test-IsJsonArray -Value $val)) { return @() }
    $out = New-Object System.Collections.Generic.List[string]
    foreach ($el in $val) {
        if ($el -is [string] -and -not [string]::IsNullOrWhiteSpace($el)) {
            $out.Add($el)
        }
    }
    return @($out)
}

function Test-NodeStringArrayField {
    param($Node, [string]$SpecId, [string]$FieldName, [System.Collections.Generic.List[string]]$OutErrors)
    if (-not (Test-JsonObjectHasKey -Obj $Node -Key $FieldName)) { return }
    $val = Get-JsonObjectValue -Obj $Node -Key $FieldName
    if (-not (Test-IsJsonArray -Value $val)) {
        $OutErrors.Add("Spec '$SpecId' field '$FieldName' must be a flat array of strings.")
        return
    }
    foreach ($el in $val) {
        if ($el -isnot [string]) {
            $OutErrors.Add("Spec '$SpecId' field '$FieldName' must contain only strings (non-string or nested array rejected).")
            return
        }
    }
}

function Test-StateKeyPatternMatch {
    param([string]$KeyA, [string]$KeyB)
    if ([string]::Equals($KeyA, $KeyB, [System.StringComparison]::Ordinal)) { return $true }
    if ($KeyB -match '[*<>]') {
        $rxPat = "^" + ([regex]::Escape($KeyB) -replace '<[^>]+>', '[^.]+' -replace '\\\*', '[^.]+') + "$"
        if ([regex]::IsMatch($KeyA, $rxPat, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)) { return $true }
    }
    if ($KeyA -match '[*<>]') {
        $rxPat = "^" + ([regex]::Escape($KeyA) -replace '<[^>]+>', '[^.]+' -replace '\\\*', '[^.]+') + "$"
        if ([regex]::IsMatch($KeyB, $rxPat, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)) { return $true }
    }
    return $false
}

function Test-StateKeyMatchesSchemaDefiner {
    param([string]$StateKey, [System.Collections.Hashtable]$SchemaDefiners)
    if ($SchemaDefiners.ContainsKey($StateKey)) { return $true }
    foreach ($defKey in $SchemaDefiners.Keys) {
        if (Test-StateKeyPatternMatch -KeyA $StateKey -KeyB $defKey) {
            return $true
        }
    }
    return $false
}

function Get-RepoDiskFiles {
    if ($null -eq $script:repoDiskFiles) {
        $skipDirSet = New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::OrdinalIgnoreCase)
        foreach ($d in @('.git', '.spec', '.ai', '.claude', '.agents', 'bin', 'obj', 'node_modules')) {
            $null = $skipDirSet.Add($d)
        }
        $scanRoots = New-Object System.Collections.Generic.List[string]
        $scanRoots.Add($effectiveSourceRoot)
        if (-not [string]::Equals($effectiveSourceRoot, $repoRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
            $scanRoots.Add($repoRoot)
        }
        $filesSet = New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::OrdinalIgnoreCase)
        foreach ($scanRoot in $scanRoots) {
            $dirStack = New-Object System.Collections.Generic.Stack[string]
            $dirStack.Push($scanRoot)
            while ($dirStack.Count -gt 0) {
                $currDir = $dirStack.Pop()
                try {
                    foreach ($fPath in [System.IO.Directory]::EnumerateFiles($currDir)) {
                        $null = $filesSet.Add((Get-RepoRelativeNormalizedPath -BasePath $scanRoot -TargetPath $fPath))
                    }
                    foreach ($subDir in [System.IO.Directory]::EnumerateDirectories($currDir)) {
                        $leaf = [System.IO.Path]::GetFileName($subDir.TrimEnd('\', '/'))
                        if (-not $skipDirSet.Contains($leaf)) {
                            $dirStack.Push($subDir)
                        }
                    }
                }
                catch { }
            }
        }
        $arrOut = [string[]]@($filesSet)
        $script:repoDiskFiles = $arrOut
    }
    return ,$script:repoDiskFiles
}

$graphPath = Join-Path $resolvedSpecRoot "graph.json"
if (-not (Test-Path -LiteralPath $graphPath)) {
    throw "Spec graph not found at '$graphPath'."
}

$graph = ConvertFrom-SpecJsonText -RawJson (Get-Content -LiteralPath $graphPath -Raw -Encoding UTF8)
if (-not (Test-IsJsonObject -Value $graph) -or -not (Test-JsonObjectHasKey -Obj $graph -Key "specs") -or -not (Test-IsJsonObject -Value (Get-JsonObjectValue -Obj $graph -Key "specs"))) {
    throw "Invalid graph.json: missing top-level 'specs' object."
}

$layerRank = New-OrdinalMap
$layerRank["constitution"] = 0
$layerRank["standards"] = 1
$layerRank["features"] = 2
$layerRank["architecture"] = 3
$layerRank["shared"] = 4

$errors = New-Object System.Collections.Generic.List[string]
$warnings = New-Object System.Collections.Generic.List[string]
$schemaValidatorModes = New-OrdinalSet
if ($RequireExternalSchemaValidator) {
    $warnings.Add("Flag -RequireExternalSchemaValidator is deprecated; PowerShell 7.4+ uses native bundled JsonSchema.Net Draft 2020-12 validation.")
}

# Validate graph.json against graph.schema.json when present alongside SpecRoot
$graphSchemaPath = Join-Path $resolvedSpecRoot "graph.schema.json"
if (Test-Path -LiteralPath $graphSchemaPath -PathType Leaf) {
    try {
        $loadedGraphSchema = Get-CachedSchemaObject -SchemaPath $graphSchemaPath
        $nativeGraphRes = Invoke-NativeSchemaValidation -SchemaPath $loadedGraphSchema.Path -ValidFixtures @($graphPath) -InvalidFixtures @() -ValidateExamples:$true
        $null = $schemaValidatorModes.Add($nativeGraphRes.Mode)
        if (-not $nativeGraphRes.Ok) {
            foreach ($errMsg in $nativeGraphRes.Errors) {
                $errors.Add("graph.json failed graph.schema.json validation ($($nativeGraphRes.Mode)): $errMsg")
            }
        }
    }
    catch {
        $errors.Add("Invalid graph.schema.json: $($_.Exception.Message)")
    }
}

$specsMap = Get-JsonObjectValue -Obj $graph -Key "specs"
$specProps = @(Get-JsonObjectEntries -Obj $specsMap)
$specIds = @($specProps | ForEach-Object { $_.Key })
$idPattern = '^(constitution|(standards|features|architecture|shared)/[a-z0-9][a-z0-9-]*)$'
$registeredPaths = New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::OrdinalIgnoreCase)
$registeredSchemaPaths = New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::OrdinalIgnoreCase)
$registeredFixturePaths = New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::OrdinalIgnoreCase)
$effectiveAppliesTo = New-OrdinalMap
$mdMetadataById = New-OrdinalMap

$stringArrayFields = @("depends_on", "defines_schema", "owns_state", "shared_writes", "reads_state", "applies_to", "code_paths", "seed_only_tables")

# 1. Validate nodes, logical IDs, paths, schemas, fixtures, markdown parity, and layering rules
foreach ($prop in $specProps) {
    $id = $prop.Key
    $node = $prop.Value
    if (-not (Test-IsJsonObject -Value $node)) {
        $errors.Add("Spec '$id' must be a JSON object.")
        continue
    }

    foreach ($arrField in $stringArrayFields) {
        Test-NodeStringArrayField -Node $node -SpecId $id -FieldName $arrField -OutErrors $errors
    }

    $nodeLayer = [string](Get-NodeProp -Obj $node -Name "layer" -Default "")
    $nodePath = [string](Get-NodeProp -Obj $node -Name "path" -Default "")
    $nodeSchema = [string](Get-NodeProp -Obj $node -Name "schema" -Default "")
    $nodeKind = [string](Get-NodeProp -Obj $node -Name "kind" -Default "")
    $nodeExempt = [string](Get-NodeProp -Obj $node -Name "schema_exempt_reason" -Default "")
    $nodeDeps = @(Get-NodeListProp -Obj $node -Name "depends_on")
    $nodeApplies = @(Get-NodeListProp -Obj $node -Name "applies_to")
    $nodeDefines = @(Get-NodeListProp -Obj $node -Name "defines_schema")
    $nodeOwns = @(Get-NodeListProp -Obj $node -Name "owns_state")
    $nodeSharedWrites = @(Get-NodeListProp -Obj $node -Name "shared_writes")
    $nodeReads = @(Get-NodeListProp -Obj $node -Name "reads_state")

    if ($id -notmatch $idPattern) {
        $errors.Add("Spec '$id' violates canonical slash logical ID format (<layer>/<slug>).")
    }

    if (-not $nodeLayer -or -not $layerRank.ContainsKey($nodeLayer)) {
        $errors.Add("Spec '$id' has invalid or missing layer '$nodeLayer'.")
        continue
    }

    if ($id -ne "constitution" -and $id -notmatch "^$([regex]::Escape($nodeLayer))/") {
        $errors.Add("Spec '$id' prefix does not match declared layer '$nodeLayer'.")
    }

    if (Test-JsonObjectHasKey -Obj $node -Key "depended_on_by") {
        $warnings.Add("Spec '$id' persists derived 'depended_on_by' in graph.json; run -WriteCompact to strip redundant reverse edges.")
    }

    $mdMeta = $null
    $resolvedNodePath = Resolve-SpecFilePath -RawPath $nodePath
    if (-not $nodePath) {
        $errors.Add("Spec '$id' is missing 'path'.")
    }
    elseif (-not (Test-Path -LiteralPath $resolvedNodePath -PathType Leaf)) {
        $errors.Add("Spec '$id' references missing file '$nodePath'.")
    }
    else {
        $null = $registeredPaths.Add((Get-RepoRelativeNormalizedPath -BasePath $repoRoot -TargetPath (Resolve-Path -LiteralPath $resolvedNodePath).Path))
        $mdMeta = Parse-SpecMarkdownMetadata -FilePath $resolvedNodePath
        $mdMetadataById[$id] = $mdMeta
        if ($mdMeta.LogicalId -and $mdMeta.LogicalId -ne $id) {
            $errors.Add("Markdown Logical ID mismatch in '$nodePath': expected '$id', found '$($mdMeta.LogicalId)'.")
        }
        if ($nodeLayer -ne "standards" -and ($mdMeta.AppliesTo.Count -gt 0 -or $nodeApplies.Count -gt 0)) {
            $errors.Add("Spec '$id' (layer '$nodeLayer') MUST NOT declare 'applies_to'; only 'standards' specs support 'applies_to'.")
        }
        if ($mdMeta.AppliesTo.Count -gt 0 -and $nodeApplies.Count -gt 0) {
            $sortedMdApp = Get-SortedUniqueStrings -Items $mdMeta.AppliesTo
            $sortedNodeApp = Get-SortedUniqueStrings -Items $nodeApplies
            if (($sortedMdApp -join "|") -ne ($sortedNodeApp -join "|")) {
                $errors.Add("Markdown frontmatter 'applies_to' differs from graph.json on '$id'.")
            }
        }
        if ($nodeApplies.Count -gt 0) {
            $effectiveAppliesTo[$id] = $nodeApplies
        }
        elseif ($mdMeta.AppliesTo.Count -gt 0) {
            $effectiveAppliesTo[$id] = @($mdMeta.AppliesTo)
        }
        elseif ($nodeLayer -eq "standards") {
            $warnings.Add("Standard '$id' has no 'applies_to' globs in frontmatter or graph.json.")
        }

        foreach ($hint in $mdMeta.DependsOnHints) {
            if ($nodeDeps -notcontains $hint) {
                $errors.Add("Markdown in '$nodePath' references dependency '$hint' missing from graph.json depends_on for '$id'.")
            }
        }
        foreach ($dep in $nodeDeps) {
            if ($mdMeta.DependsOnHints -notcontains $dep) {
                $errors.Add("graph.json depends_on '$dep' on '$id' is missing from Markdown dependency bullets in '$nodePath'.")
            }
        }

        if ($mdMeta.DeclaredStateFields -contains "defines_schema" -or $nodeDefines.Count -gt 0) {
            $sMd = Get-SortedUniqueStrings -Items $mdMeta.DefinesSchema
            $sNode = Get-SortedUniqueStrings -Items $nodeDefines
            if (($sMd -join "|") -ne ($sNode -join "|")) {
                $errors.Add("Markdown 'defines_schema' differs from graph.json on '$id'.")
            }
        }
        if ($mdMeta.DeclaredStateFields -contains "owns_state" -or $nodeOwns.Count -gt 0) {
            $sMd = Get-SortedUniqueStrings -Items $mdMeta.OwnsState
            $sNode = Get-SortedUniqueStrings -Items $nodeOwns
            if (($sMd -join "|") -ne ($sNode -join "|")) {
                $errors.Add("Markdown 'owns_state' differs from graph.json on '$id'.")
            }
        }
        if ($mdMeta.DeclaredStateFields -contains "shared_writes" -or $nodeSharedWrites.Count -gt 0) {
            $sMd = Get-SortedUniqueStrings -Items $mdMeta.SharedWrites
            $sNode = Get-SortedUniqueStrings -Items $nodeSharedWrites
            if (($sMd -join "|") -ne ($sNode -join "|")) {
                $errors.Add("Markdown 'shared_writes' differs from graph.json on '$id'.")
            }
        }
        if ($mdMeta.DeclaredStateFields -contains "reads_state" -or $nodeReads.Count -gt 0) {
            $sMd = Get-SortedUniqueStrings -Items $mdMeta.ReadsState
            $sNode = Get-SortedUniqueStrings -Items $nodeReads
            if (($sMd -join "|") -ne ($sNode -join "|")) {
                $errors.Add("Markdown 'reads_state' differs from graph.json on '$id'.")
            }
        }

        foreach ($lref in $mdMeta.LayerRefHints) {
            $refLayer = ($lref -split "/")[0]
            if ($nodeLayer -eq "shared" -and $refLayer -ne "shared") {
                $errors.Add("Upward Markdown/inline reference forbidden in terminal leaf '$id': '$lref'.")
            }
            elseif ($nodeLayer -eq "architecture" -and $refLayer -in @("constitution", "standards", "features")) {
                $errors.Add("Upward Markdown/inline reference forbidden in architecture '$id': '$lref'.")
            }
            elseif ($nodeLayer -eq "features" -and $refLayer -eq "features") {
                $errors.Add("Feature-to-feature Markdown/inline reference forbidden in '$id': '$lref'.")
            }
            elseif ($nodeLayer -eq "standards" -and $refLayer -in @("constitution", "standards", "features")) {
                $errors.Add("Upward/lateral Markdown/inline reference forbidden in standard '$id': '$lref'.")
            }
        }

        if ($nodeLayer -ne "constitution") {
            foreach ($pref in $mdMeta.ProseDownwardRefs) {
                if ($specIds -contains $pref -and $pref -ne $id -and $nodeDeps -notcontains $pref) {
                    $pLayer = ($pref -split "/")[0]
                    $validDownward = ($nodeLayer -in @("standards", "features") -and $pLayer -in @("architecture", "shared")) -or
                        ($nodeLayer -in @("architecture", "shared") -and $pLayer -eq "shared")
                    if ($validDownward) {
                        $warnings.Add("Prose in '$nodePath' references downward spec '$pref' not listed in graph.json depends_on for '$id'.")
                    }
                }
            }
        }
    }

    $nodeCodePaths = @(Get-NodeListProp -Obj $node -Name "code_paths")
    if ($nodeCodePaths.Count -gt 0) {
        $diskFiles = Get-RepoDiskFiles
        foreach ($cpGlob in $nodeCodePaths) {
            $matchedAny = $false
            foreach ($rf in $diskFiles) {
                if (Test-GlobMatch -PathValue $rf -Globs @($cpGlob)) { $matchedAny = $true; break }
            }
            if (-not $matchedAny) {
                $msg = "Spec '$id' code_paths glob '$cpGlob' matched 0 files on disk."
                if ($StrictCodePaths) { $errors.Add($msg) } else { $warnings.Add($msg) }
            }
        }
    }

    if ($nodeLayer -eq "shared" -and [string]::IsNullOrWhiteSpace($nodeSchema)) {
        $isExempt = ($nodeKind -eq "concept") -or (-not [string]::IsNullOrWhiteSpace($nodeExempt))
        if (-not $isExempt) {
            $errors.Add("Shared spec '$id' must declare 1:1 'schema' (or set kind='concept' / 'schema_exempt_reason').")
        }
    }

    if ($nodeSchema) {
        $resolvedSchemaPath = Resolve-SpecFilePath -RawPath $nodeSchema
        if (-not (Test-Path -LiteralPath $resolvedSchemaPath -PathType Leaf)) {
            $errors.Add("Spec '$id' references missing sibling schema '$nodeSchema'.")
        }
        else {
            try {
                $loadedMain = Get-CachedSchemaObject -SchemaPath $resolvedSchemaPath
                $schemaObj = $loadedMain.Obj
                $canonSchemaPath = $loadedMain.Path
                $null = $registeredSchemaPaths.Add((Get-RepoRelativeNormalizedPath -BasePath $repoRoot -TargetPath $canonSchemaPath))

                $schemaDir = Split-Path -Parent $canonSchemaPath
                $schemaStem = ([System.IO.Path]::GetFileName($canonSchemaPath)) -replace '\.schema\.json$', ''
                $validFixtures = @(Get-ChildItem -LiteralPath $schemaDir -File -ErrorAction SilentlyContinue |
                    Where-Object { $_.Name -eq "$schemaStem.valid.json" -or $_.Name -like "$schemaStem.*.valid.json" } |
                    ForEach-Object { $_.FullName })
                $invalidFixtures = @(Get-ChildItem -LiteralPath $schemaDir -File -ErrorAction SilentlyContinue |
                    Where-Object { $_.Name -eq "$schemaStem.invalid.json" -or $_.Name -like "$schemaStem.*.invalid.json" } |
                    ForEach-Object { $_.FullName })

                foreach ($vf in $validFixtures) {
                    $null = $registeredFixturePaths.Add((Get-RepoRelativeNormalizedPath -BasePath $repoRoot -TargetPath $vf))
                }
                foreach ($ivf in $invalidFixtures) {
                    $null = $registeredFixturePaths.Add((Get-RepoRelativeNormalizedPath -BasePath $repoRoot -TargetPath $ivf))
                }

                $nativeResult = Invoke-NativeSchemaValidation -SchemaPath $canonSchemaPath -ValidFixtures $validFixtures -InvalidFixtures $invalidFixtures -ValidateExamples:$true
                $null = $schemaValidatorModes.Add($nativeResult.Mode)
                if (-not $nativeResult.Ok) {
                    foreach ($errMsg in $nativeResult.Errors) {
                        $errors.Add("Spec '$id' schema/fixture validation failed ($($nativeResult.Mode)): $errMsg")
                    }
                }
            }
            catch {
                $errors.Add("Spec '$id' has invalid JSON in '$nodeSchema': $($_.Exception.Message)")
            }
        }
    }

    foreach ($dep in $nodeDeps) {
        if ($specIds -notcontains $dep) {
            $errors.Add("Spec '$id' depends_on unknown spec ID '$dep'.")
            continue
        }
        $depLayer = [string](Get-NodeProp -Obj $specsMap[$dep] -Name "layer" -Default "")
        if (-not $layerRank.ContainsKey($depLayer)) { continue }

        if ($nodeLayer -eq "constitution") {
            $errors.Add("Constitution spec '$id' must not depend on individual spec '$dep'.")
        }
        elseif ($nodeLayer -eq "standards" -and ($depLayer -notin @("architecture", "shared"))) {
            $errors.Add("Standard '$id' may only depend on 'architecture' or 'shared', not '$dep' ($depLayer).")
        }
        elseif ($nodeLayer -eq "features" -and ($depLayer -notin @("architecture", "shared"))) {
            $errors.Add("Feature spec '$id' may only depend on 'architecture' or 'shared', not '$dep' ($depLayer).")
        }
        elseif ($nodeLayer -eq "architecture" -and $depLayer -ne "shared") {
            $errors.Add("Architecture spec '$id' may only depend on 'shared' specs, not '$dep' ($depLayer).")
        }
        elseif ($nodeLayer -eq "shared" -and $depLayer -ne "shared") {
            $errors.Add("Terminal leaf '$id' (shared) may only depend on acyclic 'shared' specs, not '$dep' ($depLayer).")
        }
    }
}

# 1b. Optional Tier 1 Contract Verification (-VerifyContracts)
if ($VerifyContracts) {
    foreach ($prop in $specProps) {
        $id = $prop.Key
        $node = $prop.Value
        if (-not (Test-IsJsonObject -Value $node)) { continue }
        $schemaObjs = Get-JsonObjectValue -Obj $node -Key "schema_objects" -Default $null
        if (-not (Test-IsJsonArray -Value $schemaObjs)) { continue }

        $liveSigsByName = New-OrdinalMap
        foreach ($so in $schemaObjs) {
            if (-not (Test-IsJsonObject -Value $so)) { continue }
            $oName = [string](Get-JsonObjectValue -Obj $so -Key "name" -Default "")
            $oKind = [string](Get-JsonObjectValue -Obj $so -Key "kind" -Default "")
            $oSource = [string](Get-JsonObjectValue -Obj $so -Key "source" -Default "")
            $resolvedSrc = Resolve-SourceFilePath -RawPath $oSource
            if (-not $resolvedSrc -or -not (Test-Path -LiteralPath $resolvedSrc -PathType Leaf)) {
                $errors.Add("Contract verification failed for '$id' object '$oName': missing source file '$oSource'.")
                continue
            }
            $sig = Get-LiveSchemaObjectSignature -SchemaObject $so -ResolvedSourcePath $resolvedSrc
            if ($null -eq $sig -or -not $sig.Found) {
                $errors.Add("Contract verification failed for '$id': $oKind '$oName' not found in source file '$oSource'.")
                continue
            }
            $liveSigsByName[$oName] = [PSCustomObject]@{ Obj = $so; Sig = $sig }
            $ctx = "Contract '$id' ($oKind '$oName' in '$oSource')"
            if ($oKind -eq "sql_table" -and (Test-JsonObjectHasKey -Obj $so -Key "columns")) {
                Compare-ContractSignatureItems -ContextLabel $ctx -ExpectedItems (Get-JsonObjectValue -Obj $so -Key "columns") -ActualItems $sig.Columns -CaseSensitiveNames $false -ItemKindLabel "column" -CheckedAttributes @("type", "nullable") -OutErrors $errors
            }
            elseif ($oKind -eq "sql_view" -and (Test-JsonObjectHasKey -Obj $so -Key "columns")) {
                Compare-ContractSignatureItems -ContextLabel $ctx -ExpectedItems (Get-JsonObjectValue -Obj $so -Key "columns") -ActualItems $sig.Columns -CaseSensitiveNames $false -ItemKindLabel "column" -CheckedAttributes @() -OutErrors $errors
            }
            elseif ($oKind -eq "sql_sproc" -and (Test-JsonObjectHasKey -Obj $so -Key "parameters")) {
                Compare-ContractSignatureItems -ContextLabel $ctx -ExpectedItems (Get-JsonObjectValue -Obj $so -Key "parameters") -ActualItems $sig.Parameters -CaseSensitiveNames $false -ItemKindLabel "parameter" -CheckedAttributes @("type", "has_default") -OutErrors $errors
            }
            elseif ($oKind -in @("csharp_type", "csharp_dto", "csharp_service", "csharp_interface")) {
                if (Test-JsonObjectHasKey -Obj $so -Key "properties") {
                    Compare-ContractSignatureItems -ContextLabel $ctx -ExpectedItems (Get-JsonObjectValue -Obj $so -Key "properties") -ActualItems $sig.Properties -CaseSensitiveNames $true -ItemKindLabel "property" -CheckedAttributes @("type", "required") -OutErrors $errors
                }
                if (Test-JsonObjectHasKey -Obj $so -Key "methods") {
                    Compare-ContractSignatureItems -ContextLabel $ctx -ExpectedItems (Get-JsonObjectValue -Obj $so -Key "methods") -ActualItems $sig.Methods -CaseSensitiveNames $true -ItemKindLabel "method" -CheckedAttributes @("return_type") -OutErrors $errors
                }
            }
            elseif ($oKind -eq "ps_cmdlet" -and (Test-JsonObjectHasKey -Obj $so -Key "parameters")) {
                Compare-ContractSignatureItems -ContextLabel $ctx -ExpectedItems (Get-JsonObjectValue -Obj $so -Key "parameters") -ActualItems $sig.Parameters -CaseSensitiveNames $false -ItemKindLabel "parameter" -CheckedAttributes @("type", "has_default") -OutErrors $errors
            }
        }

        # Cross-check bound csharp_dto / csharp_type DTOs against sibling .schema.json properties when matched by schema_def, $defs, or single-DTO root properties
        $nodeSchemaRel = [string](Get-NodeProp -Obj $node -Name "schema" -Default "")
        if (-not [string]::IsNullOrWhiteSpace($nodeSchemaRel)) {
            $resolvedNodeSchemaPath = Resolve-SpecFilePath -RawPath $nodeSchemaRel
            if ($resolvedNodeSchemaPath -and (Test-Path -LiteralPath $resolvedNodeSchemaPath -PathType Leaf)) {
                try {
                    $loadedDtoSchema = Get-CachedSchemaObject -SchemaPath $resolvedNodeSchemaPath
                    $dtoSchemaObj = $loadedDtoSchema.Obj
                    $csDtoEntries = @($schemaObjs | Where-Object {
                        if (-not (Test-IsJsonObject -Value $_)) { return $false }
                        $k = [string](Get-JsonObjectValue -Obj $_ -Key "kind" -Default "")
                        if ($k -eq "csharp_dto") { return $true }
                        if ($k -ne "csharp_type") { return $false }
                        $sdPtr = [string](Get-JsonObjectValue -Obj $_ -Key "schema_def" -Default "")
                        if (-not [string]::IsNullOrWhiteSpace($sdPtr)) { return $true }
                        $n = [string](Get-JsonObjectValue -Obj $_ -Key "name" -Default "")
                        $leaf = if ($n.Contains(".")) { $n.Substring($n.LastIndexOf(".") + 1) } else { $n }
                        return ($leaf -notmatch '(Service|Collector|Handler|Cmdlet|Server|Client|Worker|Provisioner|Dispatcher|Provider|Registry|Repository|Executor)$')
                    })
                    $hasRootProps = (Test-IsJsonObject -Value $dtoSchemaObj) -and (Test-JsonObjectHasKey -Obj $dtoSchemaObj -Key "properties") -and (-not (Test-JsonObjectHasKey -Obj $dtoSchemaObj -Key "oneOf")) -and (-not (Test-JsonObjectHasKey -Obj $dtoSchemaObj -Key "anyOf"))

                    foreach ($so in $csDtoEntries) {
                        $oName = [string](Get-JsonObjectValue -Obj $so -Key "name" -Default "")
                        $oKind = [string](Get-JsonObjectValue -Obj $so -Key "kind" -Default "")
                        $oSource = [string](Get-JsonObjectValue -Obj $so -Key "source" -Default "")
                        $schemaDefPtr = [string](Get-JsonObjectValue -Obj $so -Key "schema_def" -Default "")
                        $hasInlineProps = Test-JsonObjectHasKey -Obj $so -Key "properties"
                        if (-not $liveSigsByName.ContainsKey($oName)) { continue }
                        $liveSig = $liveSigsByName[$oName].Sig
                        if (($null -eq $liveSig) -or (($liveSig.Properties.Count -eq 0) -and [string]::IsNullOrWhiteSpace($schemaDefPtr) -and ($oKind -ne "csharp_dto"))) { continue }

                        $leafType = if ($oName.Contains(".")) { $oName.Substring($oName.LastIndexOf(".") + 1) } else { $oName }
                        $targetSchemaNode = $null

                        if (-not [string]::IsNullOrWhiteSpace($schemaDefPtr)) {
                            if ($schemaDefPtr.Equals("root", [System.StringComparison]::OrdinalIgnoreCase)) {
                                $targetSchemaNode = $dtoSchemaObj
                            }
                            elseif ($schemaDefPtr.StartsWith("#/")) {
                                $targetSchemaNode = Resolve-JsonPointer -Root $dtoSchemaObj -Ref $schemaDefPtr
                            }
                            else {
                                foreach ($defKw in @('$defs', 'definitions')) {
                                    if (Test-JsonObjectHasKey -Obj $dtoSchemaObj -Key $defKw) {
                                        $defsMap = Get-JsonObjectValue -Obj $dtoSchemaObj -Key $defKw
                                        if (Test-IsJsonObject -Value $defsMap) {
                                            foreach ($de in (Get-JsonObjectEntries -Obj $defsMap)) {
                                                if ($de.Key.Equals($schemaDefPtr, [System.StringComparison]::OrdinalIgnoreCase)) {
                                                    $targetSchemaNode = $de.Value; break
                                                }
                                            }
                                        }
                                    }
                                    if ($null -ne $targetSchemaNode) { break }
                                }
                            }
                            if ($null -eq $targetSchemaNode -or -not (Test-IsJsonObject -Value $targetSchemaNode) -or -not (Test-JsonObjectHasKey -Obj $targetSchemaNode -Key "properties")) {
                                $errors.Add("Contract '$id' ($oKind '$oName' in '$oSource'): schema_def '$schemaDefPtr' did not resolve to a JSON Schema object with 'properties' in '$nodeSchemaRel'.")
                                continue
                            }
                        }
                        else {
                            foreach ($defKw in @('$defs', 'definitions')) {
                                if (Test-JsonObjectHasKey -Obj $dtoSchemaObj -Key $defKw) {
                                    $defsMap = Get-JsonObjectValue -Obj $dtoSchemaObj -Key $defKw
                                    if (Test-IsJsonObject -Value $defsMap) {
                                        foreach ($de in (Get-JsonObjectEntries -Obj $defsMap)) {
                                            if ($de.Key.Equals($leafType, [System.StringComparison]::OrdinalIgnoreCase) -or
                                                $de.Key.Equals("${leafType}Payload", [System.StringComparison]::OrdinalIgnoreCase)) {
                                                $targetSchemaNode = $de.Value; break
                                            }
                                        }
                                    }
                                }
                                if ($null -ne $targetSchemaNode) { break }
                            }
                            if ($null -eq $targetSchemaNode -and $csDtoEntries.Count -eq 1 -and $hasRootProps -and ($oKind -eq "csharp_dto" -or -not $hasInlineProps)) {
                                $targetSchemaNode = $dtoSchemaObj
                            }
                        }

                        if ($null -ne $targetSchemaNode -and (Test-IsJsonObject -Value $targetSchemaNode) -and (Test-JsonObjectHasKey -Obj $targetSchemaNode -Key "properties")) {
                            $schemaPropsMap = Get-JsonObjectValue -Obj $targetSchemaNode -Key "properties"
                            if (Test-IsJsonObject -Value $schemaPropsMap) {
                                $schemaKeys = @(Get-JsonObjectEntries -Obj $schemaPropsMap | ForEach-Object { $_.Key })
                                $missingInCSharp = New-Object System.Collections.Generic.List[string]
                                $extraInCSharp = New-Object System.Collections.Generic.List[string]

                                foreach ($sk in $schemaKeys) {
                                    $matchedProp = $false
                                    foreach ($cp in $liveSig.Properties) {
                                        $effName = if ($cp.PSObject.Properties["json_name"] -and -not [string]::IsNullOrWhiteSpace([string]$cp.json_name)) { [string]$cp.json_name } else { [string]$cp.name }
                                        if ($cp.PSObject.Properties["json_name"] -and -not [string]::IsNullOrWhiteSpace([string]$cp.json_name)) {
                                            if ($effName -ceq $sk) { $matchedProp = $true; break }
                                        }
                                        elseif ($effName.Equals($sk, [System.StringComparison]::OrdinalIgnoreCase)) {
                                            $matchedProp = $true; break
                                        }
                                    }
                                    if (-not $matchedProp) { $missingInCSharp.Add($sk) }
                                }

                                foreach ($cp in $liveSig.Properties) {
                                    $hasJsonName = ($cp.PSObject.Properties["json_name"] -and -not [string]::IsNullOrWhiteSpace([string]$cp.json_name))
                                    $effName = if ($hasJsonName) { [string]$cp.json_name } else { [string]$cp.name }
                                    $matchedSchemaKey = $false
                                    foreach ($sk in $schemaKeys) {
                                        if ($hasJsonName) {
                                            if ($effName -ceq $sk) { $matchedSchemaKey = $true; break }
                                        }
                                        elseif ($effName.Equals($sk, [System.StringComparison]::OrdinalIgnoreCase)) {
                                            $matchedSchemaKey = $true; break
                                        }
                                    }
                                    if (-not $matchedSchemaKey) { $extraInCSharp.Add($effName) }
                                }

                                if ($missingInCSharp.Count -gt 0 -or $extraInCSharp.Count -gt 0) {
                                    $parts = New-Object System.Collections.Generic.List[string]
                                    if ($missingInCSharp.Count -gt 0) { $parts.Add("missing in C#: [$($missingInCSharp -join ', ')]") }
                                    if ($extraInCSharp.Count -gt 0) { $parts.Add("extra in C#: [$($extraInCSharp -join ', ')]") }
                                    $errors.Add("Contract '$id' ($oKind '$oName' in '$oSource' vs '$nodeSchemaRel'): JSON schema / C# DTO property mismatch ($($parts -join '; ')).")
                                }
                            }
                        }
                    }
                }
                catch { }
            }
        }

        # Verify fenced ```sql CREATE TABLE / CREATE PROCEDURE blocks in Markdown against live source
        if ($mdMetadataById.ContainsKey($id) -and $liveSigsByName.Count -gt 0) {
            $mdMeta = $mdMetadataById[$id]
            $nodePath = [string](Get-NodeProp -Obj $node -Name "path" -Default "")
            foreach ($sqlBlock in $mdMeta.SqlFencedBlocks) {
                foreach ($entry in $liveSigsByName.GetEnumerator()) {
                    $oName = $entry.Key
                    $so = $entry.Value.Obj
                    $liveSig = $entry.Value.Sig
                    $oKind = [string](Get-JsonObjectValue -Obj $so -Key "kind" -Default "")
                    $oSource = [string](Get-JsonObjectValue -Obj $so -Key "source" -Default "")
                    if ($oKind -eq "sql_table") {
                        $mdSig = Extract-SqlTableColumns -Content $sqlBlock -TargetName $oName
                        if ($mdSig.Found) {
                            Compare-ContractSignatureItems -ContextLabel "Markdown SQL block in '$nodePath' ($oName vs '$oSource')" -ExpectedItems $mdSig.Columns -ActualItems $liveSig.Columns -CaseSensitiveNames $false -ItemKindLabel "column" -CheckedAttributes @("type", "nullable") -OutErrors $errors
                        }
                    }
                    elseif ($oKind -eq "sql_sproc") {
                        $mdSig = Extract-SqlSprocParams -Content $sqlBlock -TargetName $oName
                        if ($mdSig.Found) {
                            Compare-ContractSignatureItems -ContextLabel "Markdown SQL block in '$nodePath' ($oName vs '$oSource')" -ExpectedItems $mdSig.Parameters -ActualItems $liveSig.Parameters -CaseSensitiveNames $false -ItemKindLabel "parameter" -CheckedAttributes @("type", "has_default") -OutErrors $errors
                        }
                    }
                }
            }
        }
    }
}

# 2. Detect cycles via DFS
$visitState = New-OrdinalMap
function Test-Cycle([string]$CurrentId) {
    if ($visitState[$CurrentId] -eq "visiting") { return $true }
    if ($visitState[$CurrentId] -eq "visited") { return $false }
    $visitState[$CurrentId] = "visiting"
    foreach ($dep in @(Get-NodeListProp -Obj $specsMap[$CurrentId] -Name "depends_on")) {
        if ($specIds -contains $dep) {
            if (Test-Cycle -CurrentId $dep) { return $true }
        }
    }
    $visitState[$CurrentId] = "visited"
    return $false
}

foreach ($id in $specIds) {
    if (Test-Cycle -CurrentId $id) {
        $errors.Add("Cycle detected involving spec '$id'.")
        break
    }
}

# 3. Check defines_schema + owns_state + shared_writes collisions and reads_state ownership
$schemaDefiners = New-OrdinalMap
$stateOwners = New-OrdinalMap
$sharedStateWriters = New-OrdinalMap
foreach ($prop in $specProps) {
    $id = $prop.Key
    foreach ($defKey in @(Get-NodeListProp -Obj $prop.Value -Name "defines_schema")) {
        if ($schemaDefiners.ContainsKey($defKey)) {
            $errors.Add("Schema definition collision on '$defKey': defined by both '$($schemaDefiners[$defKey])' and '$id'.")
        }
        else {
            $schemaDefiners[$defKey] = $id
        }
    }
    foreach ($stateKey in @(Get-NodeListProp -Obj $prop.Value -Name "owns_state")) {
        $collidingOwner = $null
        if ($stateOwners.ContainsKey($stateKey)) {
            $collidingOwner = $stateOwners[$stateKey]
        }
        else {
            foreach ($existingOwnKey in $stateOwners.Keys) {
                if (Test-StateKeyPatternMatch -KeyA $stateKey -KeyB $existingOwnKey) {
                    $collidingOwner = $stateOwners[$existingOwnKey]
                    break
                }
            }
        }
        if ($null -ne $collidingOwner -and $collidingOwner -ne $id) {
            $errors.Add("Write-write state collision on '$stateKey': owned by both '$collidingOwner' and '$id'.")
        }
        elseif (-not $stateOwners.ContainsKey($stateKey)) {
            $stateOwners[$stateKey] = $id
        }
    }
    foreach ($swKey in @(Get-NodeListProp -Obj $prop.Value -Name "shared_writes")) {
        if (-not $sharedStateWriters.ContainsKey($swKey)) {
            $sharedStateWriters[$swKey] = New-Object System.Collections.Generic.List[string]
        }
        if (-not ($sharedStateWriters[$swKey] -contains $id)) {
            $sharedStateWriters[$swKey].Add($id)
        }
    }
}

foreach ($swKey in $sharedStateWriters.Keys) {
    $conflictingOwner = $null
    if ($stateOwners.ContainsKey($swKey)) {
        $conflictingOwner = $stateOwners[$swKey]
    }
    else {
        foreach ($ownKey in $stateOwners.Keys) {
            if (Test-StateKeyPatternMatch -KeyA $swKey -KeyB $ownKey) {
                $conflictingOwner = $stateOwners[$ownKey]
                break
            }
        }
    }
    if ($null -ne $conflictingOwner) {
        $errors.Add("State ownership conflict on '$swKey': claimed exclusively in owns_state by '$conflictingOwner' and in shared_writes by '$($sharedStateWriters[$swKey] -join ', ')'.")
    }
}

$sqlStateKeyRegex = '^[A-Za-z0-9_*<>-]+\.[A-Za-z0-9_*<>-]+$'
foreach ($prop in $specProps) {
    $id = $prop.Key
    $seedOnly = @(Get-NodeListProp -Obj $prop.Value -Name "seed_only_tables")
    foreach ($defKey in @(Get-NodeListProp -Obj $prop.Value -Name "defines_schema")) {
        if ($seedOnly -contains $defKey) { continue }
        $hasWriter = (Test-StateKeyMatchesSchemaDefiner -StateKey $defKey -SchemaDefiners $stateOwners) -or (Test-StateKeyMatchesSchemaDefiner -StateKey $defKey -SchemaDefiners $sharedStateWriters)
        if (-not $hasWriter) {
            $msg = "Spec '$id' defines_schema '$defKey' which has zero owns_state or shared_writes writers across the graph."
            if ($StrictStateOwnership) { $errors.Add($msg) } else { $warnings.Add($msg) }
        }
    }
    if ($schemaDefiners.Count -gt 0) {
        foreach ($ownedKey in @(Get-NodeListProp -Obj $prop.Value -Name "owns_state")) {
            if ($ownedKey -match $sqlStateKeyRegex -and -not (Test-StateKeyMatchesSchemaDefiner -StateKey $ownedKey -SchemaDefiners $schemaDefiners)) {
                $msg = "Spec '$id' owns_state '$ownedKey' which has no defines_schema DDL owner in graph.json."
                if ($StrictStateOwnership) { $errors.Add($msg) } else { $warnings.Add($msg) }
            }
        }
        foreach ($swKey in @(Get-NodeListProp -Obj $prop.Value -Name "shared_writes")) {
            if ($swKey -match $sqlStateKeyRegex -and -not (Test-StateKeyMatchesSchemaDefiner -StateKey $swKey -SchemaDefiners $schemaDefiners)) {
                $msg = "Spec '$id' shared_writes '$swKey' which has no defines_schema DDL owner in graph.json."
                if ($StrictStateOwnership) { $errors.Add($msg) } else { $warnings.Add($msg) }
            }
        }
    }
    foreach ($readKey in @(Get-NodeListProp -Obj $prop.Value -Name "reads_state")) {
        $hasRuntimeOwner = (Test-StateKeyMatchesSchemaDefiner -StateKey $readKey -SchemaDefiners $stateOwners) -or (Test-StateKeyMatchesSchemaDefiner -StateKey $readKey -SchemaDefiners $sharedStateWriters)
        $hasSchemaDef = Test-StateKeyMatchesSchemaDefiner -StateKey $readKey -SchemaDefiners $schemaDefiners
        if (-not $hasRuntimeOwner -and -not $hasSchemaDef) {
            $msg = "Spec '$id' reads_state '$readKey' which has no owns_state, shared_writes, or defines_schema owner in graph.json."
            if ($StrictStateOwnership) { $errors.Add($msg) } else { $warnings.Add($msg) }
        }
        elseif ($schemaDefiners.Count -gt 0 -and $readKey -match $sqlStateKeyRegex -and -not $hasSchemaDef) {
            $msg = "Spec '$id' reads_state '$readKey' which has no defines_schema DDL owner in graph.json."
            if ($StrictStateOwnership) { $errors.Add($msg) } else { $warnings.Add($msg) }
        }
    }
}

# 4. Detect orphan spec markdown, schema, and fixture files on disk
foreach ($layerDir in @("standards", "features", "architecture", "shared")) {
    $dirPath = Join-Path $resolvedSpecRoot $layerDir
    if (-not (Test-Path -LiteralPath $dirPath -PathType Container)) { continue }
    foreach ($mdFile in Get-ChildItem -LiteralPath $dirPath -Filter "*.md" -File) {
        $rel = Get-RepoRelativeNormalizedPath -BasePath $repoRoot -TargetPath $mdFile.FullName
        if (-not $registeredPaths.Contains($rel)) {
            $errors.Add("Orphan spec file '$rel' is not registered in graph.json.")
        }
    }
}

foreach ($sf in Get-ChildItem -LiteralPath $resolvedSpecRoot -Recurse -Filter "*.schema.json" -File -ErrorAction SilentlyContinue) {
    $rel = Get-RepoRelativeNormalizedPath -BasePath $repoRoot -TargetPath $sf.FullName
    if ([System.IO.Path]::GetFullPath($sf.FullName).Equals([System.IO.Path]::GetFullPath($graphSchemaPath), [System.StringComparison]::OrdinalIgnoreCase)) {
        continue
    }
    if (-not $registeredSchemaPaths.Contains($rel)) {
        $errors.Add("Orphan schema file '$rel' is not registered by any node in graph.json.")
    }
}

foreach ($ff in Get-ChildItem -LiteralPath $resolvedSpecRoot -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "*.valid.json" -or $_.Name -like "*.invalid.json" }) {
    $rel = Get-RepoRelativeNormalizedPath -BasePath $repoRoot -TargetPath $ff.FullName
    if (-not $registeredFixturePaths.Contains($rel)) {
        $errors.Add("Orphan schema fixture '$rel' does not match any registered schema in graph.json.")
    }
}

# 5. Compute reverse index dynamically (never persisted to graph.json)
$reverseMap = New-OrdinalMap
foreach ($id in $specIds) { $reverseMap[$id] = New-Object System.Collections.Generic.List[string] }
foreach ($prop in $specProps) {
    $id = $prop.Key
    foreach ($dep in @(Get-NodeListProp -Obj $prop.Value -Name "depends_on")) {
        if ($reverseMap.ContainsKey($dep) -and -not ($reverseMap[$dep] -contains $id)) {
            $reverseMap[$dep].Add($id)
        }
    }
}

$orphanNodes = @($specProps | Where-Object { (Get-NodeProp -Obj $_.Value -Name "layer") -eq "shared" -and $reverseMap[$_.Key].Count -eq 0 } | ForEach-Object { $_.Key } | Sort-Object)
if ($orphanNodes.Count -gt 0) {
    $warnings.Add("Unreferenced shared spec(s) (0 incoming depends_on): $($orphanNodes -join ', ')")
}

# 6. Atomic compact serialization (ONLY when IsValid)
if ($WriteCompact) {
    if ($errors.Count -gt 0) {
        Write-Error ("Cannot write compact graph.json while Tier 1 validation has errors:`n - " + ($errors -join "`n - "))
    }

    $orderedLines = New-Object System.Collections.Generic.List[string]
    $rawVersion = Get-NodeProp -Obj $graph -Name "version" -Default 1
    $versionVal = if ($null -ne $rawVersion) { [int]$rawVersion } else { 1 }
    $orderedLines.Add("{`"version`":$versionVal,`"specs`":{")
    $sortedIds = @($specIds | Sort-Object)
    for ($idx = 0; $idx -lt $sortedIds.Count; $idx++) {
        $sid = $sortedIds[$idx]
        $node = $specsMap[$sid]
        $compactNode = [ordered]@{
            layer = [string](Get-NodeProp -Obj $node -Name "layer" -Default "")
            path  = [string](Get-NodeProp -Obj $node -Name "path" -Default "")
        }
        $nSchema = Get-NodeProp -Obj $node -Name "schema"
        $nKind = Get-NodeProp -Obj $node -Name "kind"
        $nExempt = Get-NodeProp -Obj $node -Name "schema_exempt_reason"
        $hasExpandProp = Test-JsonObjectHasKey -Obj $node -Key "expand_dependencies"
        $nExpandVal = if ($hasExpandProp) { Get-JsonObjectValue -Obj $node -Key "expand_dependencies" } else { $null }
        if ($nSchema) { $compactNode["schema"] = [string]$nSchema }
        if ($nKind) { $compactNode["kind"] = [string]$nKind }
        if ($nExempt) { $compactNode["schema_exempt_reason"] = [string]$nExempt }
        if ($hasExpandProp -and $null -ne $nExpandVal) {
            $compactNode["expand_dependencies"] = [bool]$nExpandVal
        }
        foreach ($sortedListField in @("depends_on", "defines_schema", "owns_state", "shared_writes", "reads_state", "seed_only_tables")) {
            $arr = Get-SortedUniqueStrings -Items @(Get-NodeListProp -Obj $node -Name $sortedListField)
            if ($arr.Count -gt 0) { $compactNode[$sortedListField] = $arr }
        }
        foreach ($orderedListField in @("applies_to", "code_paths")) {
            $arr = Get-FlatStringArray -Items @(Get-NodeListProp -Obj $node -Name $orderedListField)
            if ($arr.Count -gt 0) { $compactNode[$orderedListField] = $arr }
        }
        $schemaObjs = Get-JsonObjectValue -Obj $node -Key "schema_objects" -Default $null
        if ((Test-IsJsonArray -Value $schemaObjs) -and $schemaObjs.Count -gt 0) {
            $compactNode["schema_objects"] = $schemaObjs
        }

        $entryJson = ($sid | ConvertTo-Json -Compress) + ":" + ($compactNode | ConvertTo-Json -Compress -Depth 20)
        if ($idx -lt ($sortedIds.Count - 1)) { $entryJson += "," }
        $orderedLines.Add($entryJson)
    }
    $orderedLines.Add("}}")
    [System.IO.File]::WriteAllText($graphPath, ($orderedLines -join "`n") + "`n", (New-Object System.Text.UTF8Encoding $false))
}

# 7. Transitive N-hop blast radius + bounded state/sibling helpers
function Test-NodeIsIndexStop {
    param($Node)
    $k = [string](Get-NodeProp -Obj $Node -Name "kind" -Default "")
    $expVal = Get-JsonObjectValue -Obj $Node -Key "expand_dependencies" -Default $null
    $explicitNoExpand = ($null -ne $expVal -and -not [bool]$expVal)
    return ($k -eq "index" -or $explicitNoExpand)
}

function Get-TransitiveDependents {
    param(
        [string[]]$Roots,
        [int]$DepthLimit,
        [bool]$ExpandArchitectureNodes = $false,
        [bool]$ExpandIndexNodes = $false,
        [bool]$StopAtArchitectureAtRoot = $false
    )
    $visited = New-OrdinalMap
    $queue = New-Object System.Collections.Generic.Queue[object]
    foreach ($r in $Roots) {
        if ($specIds -contains $r) {
            $visited[$r] = 0
            $queue.Enqueue([PSCustomObject]@{ Id = $r; Hop = 0; Layer = [string](Get-NodeProp -Obj $specsMap[$r] -Name "layer" -Default "") })
        }
    }
    $hops = New-OrdinalMap
    while ($queue.Count -gt 0) {
        $curr = $queue.Dequeue()
        if ($curr.Hop -ge $DepthLimit) { continue }
        $currNode = $specsMap[$curr.Id]
        if ($StopAtArchitectureAtRoot -and $curr.Hop -eq 0 -and $curr.Layer -eq "architecture") {
            continue
        }
        # Stop upward blast-radius expansion at architecture/* unless --expand-architecture or architecture/* was a root
        if (-not $ExpandArchitectureNodes -and $curr.Hop -gt 0 -and $curr.Layer -eq "architecture") {
            continue
        }
        if (-not $ExpandIndexNodes -and $curr.Hop -gt 0 -and (Test-NodeIsIndexStop -Node $currNode)) {
            continue
        }
        foreach ($consumer in $reverseMap[$curr.Id]) {
            $nextHop = $curr.Hop + 1
            if (-not $visited.ContainsKey($consumer)) {
                $consLayer = [string](Get-NodeProp -Obj $specsMap[$consumer] -Name "layer" -Default "")
                $visited[$consumer] = $nextHop
                $hops[$consumer] = $nextHop
                $queue.Enqueue([PSCustomObject]@{ Id = $consumer; Hop = $nextHop; Layer = $consLayer })
            }
        }
    }
    return $hops
}

function Get-TransitiveDependencies {
    param(
        [string[]]$Roots,
        [int]$DepthLimit,
        [bool]$ExpandArchitectureNodes = $false,
        [bool]$ExpandIndexNodes = $false,
        [bool]$StopAtArchitectureAtRoot = $false
    )
    $visited = New-OrdinalMap
    $queue = New-Object System.Collections.Generic.Queue[object]
    foreach ($r in $Roots) {
        if ($specIds -contains $r) {
            $visited[$r] = 0
            $queue.Enqueue([PSCustomObject]@{ Id = $r; Hop = 0; Layer = [string](Get-NodeProp -Obj $specsMap[$r] -Name "layer" -Default "") })
        }
    }
    $hops = New-OrdinalMap
    while ($queue.Count -gt 0) {
        $curr = $queue.Dequeue()
        if ($curr.Hop -ge $DepthLimit) { continue }
        $currNode = $specsMap[$curr.Id]
        if ($StopAtArchitectureAtRoot -and $curr.Hop -eq 0 -and $curr.Layer -eq "architecture") {
            continue
        }
        if (-not $ExpandArchitectureNodes -and $curr.Hop -gt 0 -and $curr.Layer -eq "architecture") {
            continue
        }
        if (-not $ExpandIndexNodes -and $curr.Hop -gt 0 -and (Test-NodeIsIndexStop -Node $currNode)) {
            continue
        }
        foreach ($dep in @(Get-NodeListProp -Obj $currNode -Name "depends_on")) {
            if ($specIds -notcontains $dep) { continue }
            $nextHop = $curr.Hop + 1
            if (-not $visited.ContainsKey($dep)) {
                $depLayer = [string](Get-NodeProp -Obj $specsMap[$dep] -Name "layer" -Default "")
                $visited[$dep] = $nextHop
                $hops[$dep] = $nextHop
                $queue.Enqueue([PSCustomObject]@{ Id = $dep; Hop = $nextHop; Layer = $depLayer })
            }
        }
    }
    return $hops
}

function Get-StateNeighborsForSpec {
    param([string]$TargetId)
    $neighbors = New-OrdinalSet
    if ($specIds -notcontains $TargetId) { return $neighbors }
    $tNode = $specsMap[$TargetId]
    $tWriters = @(Get-NodeListProp -Obj $tNode -Name "owns_state") + @(Get-NodeListProp -Obj $tNode -Name "shared_writes")
    foreach ($wk in $tWriters) {
        foreach ($prop in $specProps) {
            if ($prop.Key -eq $TargetId) { continue }
            $oReads = @(Get-NodeListProp -Obj $prop.Value -Name "reads_state")
            $oShared = @(Get-NodeListProp -Obj $prop.Value -Name "shared_writes")
            $matchedOther = $false
            foreach ($k in ($oReads + $oShared)) {
                if (Test-StateKeyPatternMatch -KeyA $wk -KeyB $k) { $matchedOther = $true; break }
            }
            if ($matchedOther) { $null = $neighbors.Add($prop.Key) }
        }
        foreach ($defKey in $schemaDefiners.Keys) {
            if ($schemaDefiners[$defKey] -ne $TargetId -and (Test-StateKeyPatternMatch -KeyA $wk -KeyB $defKey)) {
                $null = $neighbors.Add($schemaDefiners[$defKey])
            }
        }
    }
    foreach ($def in @(Get-NodeListProp -Obj $tNode -Name "defines_schema")) {
        foreach ($prop in $specProps) {
            if ($prop.Key -eq $TargetId) { continue }
            $oAll = @(Get-NodeListProp -Obj $prop.Value -Name "owns_state") + @(Get-NodeListProp -Obj $prop.Value -Name "shared_writes") + @(Get-NodeListProp -Obj $prop.Value -Name "reads_state")
            foreach ($k in $oAll) {
                if (Test-StateKeyPatternMatch -KeyA $def -KeyB $k) {
                    $null = $neighbors.Add($prop.Key)
                    break
                }
            }
        }
    }
    foreach ($read in @(Get-NodeListProp -Obj $tNode -Name "reads_state")) {
        foreach ($ownKey in $stateOwners.Keys) {
            if ($stateOwners[$ownKey] -ne $TargetId -and (Test-StateKeyPatternMatch -KeyA $read -KeyB $ownKey)) {
                $null = $neighbors.Add($stateOwners[$ownKey])
            }
        }
        foreach ($swKey in $sharedStateWriters.Keys) {
            if (Test-StateKeyPatternMatch -KeyA $read -KeyB $swKey) {
                foreach ($swOwner in $sharedStateWriters[$swKey]) {
                    if ($swOwner -ne $TargetId) { $null = $neighbors.Add($swOwner) }
                }
            }
        }
        foreach ($defKey in $schemaDefiners.Keys) {
            if ($schemaDefiners[$defKey] -ne $TargetId -and (Test-StateKeyPatternMatch -KeyA $read -KeyB $defKey)) {
                $null = $neighbors.Add($schemaDefiners[$defKey])
            }
        }
    }
    return ,$neighbors
}

function Test-SpecMatchesStandardGlobs {
    param($SpecNode, [string[]]$StandardGlobs)
    $sPath = [string](Get-NodeProp -Obj $SpecNode -Name "path" -Default "")
    if ($sPath -and (Test-GlobMatch -PathValue $sPath -Globs $StandardGlobs)) {
        return $true
    }
    $cPaths = @(Get-NodeListProp -Obj $SpecNode -Name "code_paths")
    if ($cPaths.Count -eq 0) { return $false }
    $diskFiles = Get-RepoDiskFiles
    foreach ($cp in $cPaths) {
        $cpMatchedDisk = $false
        foreach ($rf in $diskFiles) {
            if (Test-GlobMatch -PathValue $rf -Globs @($cp)) {
                $cpMatchedDisk = $true
                if (Test-GlobMatch -PathValue $rf -Globs $StandardGlobs) {
                    return $true
                }
            }
        }
        if (-not $cpMatchedDisk) {
            foreach ($sg in $StandardGlobs) {
                if (Test-GlobPairMayOverlap -GlobA $cp -GlobB $sg) { return $true }
            }
        }
    }
    return $false
}

$script:GlobDiskMatchesCache = New-OrdinalMap

function Get-DiskFilesMatchingGlob {
    param([string]$Glob)
    if (-not $script:GlobDiskMatchesCache.ContainsKey($Glob)) {
        $matched = New-Object System.Collections.Generic.HashSet[string] ([System.StringComparer]::OrdinalIgnoreCase)
        foreach ($rf in (Get-RepoDiskFiles)) {
            if (Test-GlobMatch -PathValue $rf -Globs @($Glob)) {
                $null = $matched.Add($rf)
            }
        }
        $script:GlobDiskMatchesCache[$Glob] = $matched
    }
    return ,$script:GlobDiskMatchesCache[$Glob]
}

function Get-SharedCodePathSiblings {
    param([string]$TargetId)
    $siblings = New-OrdinalSet
    if ($specIds -notcontains $TargetId) { return $siblings }
    $tPaths = @(Get-NodeListProp -Obj $specsMap[$TargetId] -Name "code_paths")
    if ($tPaths.Count -eq 0) { return $siblings }
    $diskFiles = Get-RepoDiskFiles
    $hasDiskFiles = ($diskFiles.Count -gt 0)
    foreach ($prop in $specProps) {
        if ($prop.Key -eq $TargetId) { continue }
        $oPaths = @(Get-NodeListProp -Obj $prop.Value -Name "code_paths")
        if ($oPaths.Count -eq 0) { continue }
        foreach ($tp in $tPaths) {
            $matched = $false
            foreach ($op in $oPaths) {
                if (-not (Test-GlobPairMayOverlap -GlobA $tp -GlobB $op)) { continue }
                if ($hasDiskFiles) {
                    $tpFiles = Get-DiskFilesMatchingGlob -Glob $tp
                    $opFiles = Get-DiskFilesMatchingGlob -Glob $op
                    if ($tpFiles.Count -gt 0 -or $opFiles.Count -gt 0) {
                        if ($tpFiles.Count -eq 0 -or $opFiles.Count -eq 0) { continue }
                        $hasIntersection = $false
                        foreach ($tf in $tpFiles) {
                            if ($opFiles.Contains($tf)) { $hasIntersection = $true; break }
                        }
                        if (-not $hasIntersection) { continue }
                    }
                }
                $null = $siblings.Add($prop.Key)
                $matched = $true
                break
            }
            if ($matched) { break }
        }
    }
    return ,$siblings
}

function Extract-MarkdownNodeInvariants {
    param([string]$MdFilePath)
    if ([string]::IsNullOrWhiteSpace($MdFilePath) -or -not (Test-Path -LiteralPath $MdFilePath -PathType Leaf)) {
        return $null
    }
    $lines = (Get-Content -LiteralPath $MdFilePath -Raw -Encoding UTF8) -split "`r?`n"
    $sections = New-Object System.Collections.Generic.List[string]
    $capturing = $false
    $currentBuf = New-Object System.Collections.Generic.List[string]
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        if ($line -match '^\s*(#{1,2})\s+(.+?)\s*$') {
            $lvl = $Matches[1].Length
            $hd = $Matches[2].Trim()
            if ($capturing -and $lvl -le 2) {
                $text = ($currentBuf -join "`n").Trim()
                if (-not [string]::IsNullOrWhiteSpace($text)) { $sections.Add($text) }
                $currentBuf.Clear()
                $capturing = $false
            }
            if ($lvl -eq 2 -and $hd -match '(?i)\b(Rules\s*&\s*Schema Boundaries|Semantic Invariants|Rules|Schema Boundaries|Invariants|Constraints)\b') {
                $capturing = $true
                $currentBuf.Add($line)
                continue
            }
        }
        if ($capturing) {
            $currentBuf.Add($line)
        }
    }
    if ($capturing -and $currentBuf.Count -gt 0) {
        $text = ($currentBuf -join "`n").Trim()
        if (-not [string]::IsNullOrWhiteSpace($text)) { $sections.Add($text) }
    }
    if ($sections.Count -eq 0) { return $null }
    return ($sections -join "`n`n")
}

function Get-ObjectSlicesForSpecs {
    param(
        [string[]]$CandidateSpecIds,
        [string[]]$FilterObjectNames,
        [string[]]$TriggerPaths,
        [bool]$UseSliceByPaths,
        [bool]$SliceObjectsEnabled = $false
    )
    $slices = New-Object System.Collections.Generic.List[object]
    $slicedSpecPaths = New-OrdinalSet
    $nodeInvariants = New-Object System.Collections.Generic.List[object]
    $shouldSlice = $SliceObjectsEnabled -or ($FilterObjectNames.Count -gt 0)
    if (-not $shouldSlice) {
        return [PSCustomObject]@{ Slices = @(); SlicedSpecPaths = $slicedSpecPaths; NodeInvariants = @() }
    }

    $isScopedSliceQuery = ($FilterObjectNames.Count -gt 0) -or $UseSliceByPaths
    $includeExtractedSigs = $isScopedSliceQuery -or $VerifyContracts.IsPresent
    $uniqueCandidateIds = @($CandidateSpecIds | Sort-Object -Unique)

    if (-not $isScopedSliceQuery) {
        $totalCandidateObjects = 0
        foreach ($cid in $uniqueCandidateIds) {
            if ($specIds -notcontains $cid) { continue }
            $cObjs = Get-JsonObjectValue -Obj $specsMap[$cid] -Key "schema_objects" -Default $null
            if (Test-IsJsonArray -Value $cObjs) {
                $totalCandidateObjects += $cObjs.Count
            }
        }
        $maxUnscopedSlices = 10
        if ($totalCandidateObjects -gt $maxUnscopedSlices) {
            $warnings.Add("Skipped unscoped -SliceObjects expansion ($totalCandidateObjects schema_objects across context exceeds max $maxUnscopedSlices for unfiltered queries); pass -ObjectNames or use -ForPaths -SliceObjects to project specific objects.")
            return [PSCustomObject]@{ Slices = @(); SlicedSpecPaths = $slicedSpecPaths; NodeInvariants = @() }
        }
    }

    $normTriggers = @($TriggerPaths | ForEach-Object {
        $n = $_.Replace("\", "/").Trim()
        if ($n.StartsWith("./")) { $n.Substring(2) } else { $n }
    })

    $seenSliceKeys = New-OrdinalSet
    foreach ($sid in $uniqueCandidateIds) {
        if ($specIds -notcontains $sid) { continue }
        $sNode = $specsMap[$sid]
        $schemaObjs = Get-JsonObjectValue -Obj $sNode -Key "schema_objects" -Default $null
        if (-not (Test-IsJsonArray -Value $schemaObjs)) { continue }
        $sLayer = [string](Get-NodeProp -Obj $sNode -Name "layer" -Default "")
        $sPath = [string](Get-NodeProp -Obj $sNode -Name "path" -Default "")
        $resolvedMd = Resolve-SpecFilePath -RawPath $sPath

        $nodeMatchedCount = 0
        $nodeAllHaveMarkdownSlice = $true
        foreach ($so in $schemaObjs) {
            if (-not (Test-IsJsonObject -Value $so)) { continue }
            $oName = [string](Get-JsonObjectValue -Obj $so -Key "name" -Default "")
            $oKind = [string](Get-JsonObjectValue -Obj $so -Key "kind" -Default "")
            $oSource = [string](Get-JsonObjectValue -Obj $so -Key "source" -Default "")
            $oSection = [string](Get-JsonObjectValue -Obj $so -Key "spec_section" -Default "")

            $matchesObjName = $true
            if ($FilterObjectNames.Count -gt 0) {
                $matchesObjName = $false
                $oLeaf = if ($oName.Contains(".")) { $oName.Substring($oName.LastIndexOf(".") + 1) } else { $oName }
                foreach ($fn in $FilterObjectNames) {
                    $fnNorm = Normalize-SqlIdentifier -Raw $fn
                    if ($fnNorm.Equals((Normalize-SqlIdentifier -Raw $oName), [System.StringComparison]::OrdinalIgnoreCase) -or
                        $fnNorm.Equals($oLeaf, [System.StringComparison]::OrdinalIgnoreCase)) {
                        $matchesObjName = $true; break
                    }
                }
            }

            $matchesSourcePath = $true
            if ($UseSliceByPaths -and $FilterObjectNames.Count -eq 0) {
                $oSrcNorm = $oSource.Replace("\", "/").Trim()
                if ($oSrcNorm.StartsWith("./")) { $oSrcNorm = $oSrcNorm.Substring(2) }
                $matchesSourcePath = ($normTriggers -contains $oSrcNorm) -or (Test-GlobMatch -PathValue $oSrcNorm -Globs $normTriggers)
            }

            if (-not ($matchesObjName -and $matchesSourcePath)) { continue }
            $sliceKey = "$sid::$oName::$oSource"
            if (-not $seenSliceKeys.Add($sliceKey)) { continue }

            $nodeMatchedCount++
            $mdSlice = if ($resolvedMd) { Extract-MarkdownSectionSlice -MdFilePath $resolvedMd -ObjectName $oName -SpecSection $oSection } else { $null }
            if ([string]::IsNullOrWhiteSpace($mdSlice)) { $nodeAllHaveMarkdownSlice = $false }

            $srcSig = $null
            if ($includeExtractedSigs) {
                $resolvedSrc = Resolve-SourceFilePath -RawPath $oSource
                if ($resolvedSrc -and (Test-Path -LiteralPath $resolvedSrc -PathType Leaf)) {
                    $sigObj = Get-LiveSchemaObjectSignature -SchemaObject $so -ResolvedSourcePath $resolvedSrc
                    if ($null -ne $sigObj -and $sigObj.Found) { $srcSig = $sigObj }
                }
            }

            $slices.Add([PSCustomObject]@{
                SpecId             = $sid
                SpecPath           = $sPath
                ObjectName         = $oName
                Kind               = $oKind
                Source             = $oSource
                SpecSection        = if ($oSection) { $oSection } else { $null }
                MarkdownSlice      = $mdSlice
                ExtractedSignature = $srcSig
            })
        }

        $shouldRemoveFullSpec = $SliceObjectsEnabled -and
            ($sLayer -eq "shared") -and
            $nodeMatchedCount -gt 0 -and
            $nodeAllHaveMarkdownSlice -and
            $sPath -and
            ($isScopedSliceQuery -or $nodeMatchedCount -lt $schemaObjs.Count -or ([System.IO.Path]::GetFileName($sPath) -like "schema-*.md"))
        if ($shouldRemoveFullSpec) {
            if ($slicedSpecPaths.Add($sPath)) {
                $invMd = Extract-MarkdownNodeInvariants -MdFilePath $resolvedMd
                if (-not [string]::IsNullOrWhiteSpace($invMd)) {
                    $nodeInvariants.Add([PSCustomObject]@{
                        SpecId             = $sid
                        SpecPath           = $sPath
                        InvariantsMarkdown = $invMd
                    })
                }
            }
        }
    }

    return [PSCustomObject]@{
        Slices          = $slices.ToArray()
        SlicedSpecPaths = $slicedSpecPaths
        NodeInvariants  = $nodeInvariants.ToArray()
    }
}

$blastRadiusHops = New-OrdinalMap
$stateNeighbors = New-OrdinalSet
$changedStandards = New-OrdinalSet
$changedSiblings = New-OrdinalSet
$effectiveChanged = New-Object System.Collections.Generic.List[string]
foreach ($cid in $ChangedSpecIds) {
    if ($specIds -notcontains $cid) {
        $warnings.Add("ChangedSpecId '$cid' not found in graph.json.")
    }
    else {
        $effectiveChanged.Add($cid)
    }
}

if ($effectiveChanged.Count -gt 0) {
    foreach ($cid in $effectiveChanged) {
        $seedIsArch = ((Get-NodeProp -Obj $specsMap[$cid] -Name "layer") -eq "architecture")
        $seedHops = Get-TransitiveDependents -Roots @($cid) -DepthLimit $MaxDepth -ExpandArchitectureNodes:($ExpandArchitecture.IsPresent -or $seedIsArch) -ExpandIndexNodes:($ExpandIndexes.IsPresent)
        foreach ($entry in $seedHops.GetEnumerator()) {
            if ($effectiveChanged -contains $entry.Key) { continue }
            if (-not $blastRadiusHops.ContainsKey($entry.Key) -or $entry.Value -lt $blastRadiusHops[$entry.Key]) {
                $blastRadiusHops[$entry.Key] = $entry.Value
            }
        }
    }
    foreach ($cid in $effectiveChanged) {
        $cNode = $specsMap[$cid]
        $cLayer = Get-NodeProp -Obj $cNode -Name "layer"
        if ($cLayer -eq "standards" -and $effectiveAppliesTo.ContainsKey($cid)) {
            $stdGlobs = $effectiveAppliesTo[$cid]
            foreach ($prop in $specProps) {
                if ($prop.Key -eq $cid -or ($effectiveChanged -contains $prop.Key)) { continue }
                if (Test-SpecMatchesStandardGlobs -SpecNode $prop.Value -StandardGlobs $stdGlobs) {
                    if (-not $blastRadiusHops.ContainsKey($prop.Key)) { $blastRadiusHops[$prop.Key] = 1 }
                }
            }
        }
        foreach ($stdId in $effectiveAppliesTo.Keys) {
            if ($stdId -ne $cid -and (Test-SpecMatchesStandardGlobs -SpecNode $cNode -StandardGlobs $effectiveAppliesTo[$stdId])) {
                $null = $changedStandards.Add($stdId)
            }
        }
        foreach ($sib in (Get-SharedCodePathSiblings -TargetId $cid)) {
            $null = $changedSiblings.Add($sib)
        }
        foreach ($sn in (Get-StateNeighborsForSpec -TargetId $cid)) {
            $null = $stateNeighbors.Add($sn)
            if ($IncludeStateNeighbors.IsPresent -and -not $ExcludeStateNeighbors.IsPresent -and ($effectiveChanged -notcontains $sn) -and -not $blastRadiusHops.ContainsKey($sn)) {
                $blastRadiusHops[$sn] = 1
            }
        }
    }
}

# 8. Context query modes (-QuerySpecId and -ForPaths)
$queryResult = $null
if (-not [string]::IsNullOrWhiteSpace($QuerySpecId)) {
    if ($specIds -notcontains $QuerySpecId) {
        $errors.Add("QuerySpecId '$QuerySpecId' not found in graph.json.")
    }
    else {
        $targetNode = $specsMap[$QuerySpecId]
        $targetLayer = [string](Get-NodeProp -Obj $targetNode -Name "layer" -Default "")
        $expandArch = $ExpandArchitecture.IsPresent -or $IncludeArchFanOut.IsPresent -or ($targetLayer -eq "architecture")
        $depHops = Get-TransitiveDependencies -Roots @($QuerySpecId) -DepthLimit $MaxDepth -ExpandArchitectureNodes $expandArch -ExpandIndexNodes:($ExpandIndexes.IsPresent)
        $revHops = Get-TransitiveDependents -Roots @($QuerySpecId) -DepthLimit $MaxDepth -ExpandArchitectureNodes $expandArch -ExpandIndexNodes:($ExpandIndexes.IsPresent)
        if ($targetLayer -eq "standards" -and $effectiveAppliesTo.ContainsKey($QuerySpecId)) {
            $stdGlobs = $effectiveAppliesTo[$QuerySpecId]
            foreach ($prop in $specProps) {
                if ($prop.Key -eq $QuerySpecId) { continue }
                if (Test-SpecMatchesStandardGlobs -SpecNode $prop.Value -StandardGlobs $stdGlobs) {
                    if (-not $revHops.ContainsKey($prop.Key)) { $revHops[$prop.Key] = 1 }
                }
            }
        }

        $matchedStandards = New-Object System.Collections.Generic.List[string]
        foreach ($stdId in $effectiveAppliesTo.Keys) {
            $stdMatched = Test-SpecMatchesStandardGlobs -SpecNode $targetNode -StandardGlobs $effectiveAppliesTo[$stdId]
            if (-not $stdMatched) {
                foreach ($dId in $depHops.Keys) {
                    if (Test-SpecMatchesStandardGlobs -SpecNode $specsMap[$dId] -StandardGlobs $effectiveAppliesTo[$stdId]) {
                        $stdMatched = $true
                        break
                    }
                }
            }
            if ($stdMatched -and -not ($matchedStandards -contains $stdId)) { $matchedStandards.Add($stdId) }
        }

        $qStateNeighbors = Get-StateNeighborsForSpec -TargetId $QuerySpecId
        $qCodeSiblings = Get-SharedCodePathSiblings -TargetId $QuerySpecId

        $contextFiles = New-OrdinalSet
        $constitutionPath = Join-Path $resolvedSpecRoot "constitution.md"
        if (Test-Path -LiteralPath $constitutionPath) { $null = $contextFiles.Add(".spec/constitution.md") }
        $null = $contextFiles.Add([string](Get-NodeProp -Obj $targetNode -Name "path" -Default ""))
        $tSchema = Get-NodeProp -Obj $targetNode -Name "schema"
        if ($tSchema) { $null = $contextFiles.Add([string]$tSchema) }

        $ctxSpecIds = @($QuerySpecId) + @($depHops.Keys) + @($matchedStandards)
        if ($IncludeStateNeighbors.IsPresent -and -not $ExcludeStateNeighbors.IsPresent) {
            $ctxSpecIds += @($qStateNeighbors)
        }
        foreach ($sid in $ctxSpecIds) {
            if ($sid -eq $QuerySpecId) { continue }
            $sp = Get-NodeProp -Obj $specsMap[$sid] -Name "path"
            $ss = Get-NodeProp -Obj $specsMap[$sid] -Name "schema"
            if ($sp) { $null = $contextFiles.Add([string]$sp) }
            if ($ss) { $null = $contextFiles.Add([string]$ss) }
        }

        $qSliceInfo = Get-ObjectSlicesForSpecs -CandidateSpecIds $ctxSpecIds -FilterObjectNames $ObjectNames -TriggerPaths @() -UseSliceByPaths $false -SliceObjectsEnabled:($SliceObjects.IsPresent)
        if ($SliceObjects.IsPresent) {
            foreach ($sf in $qSliceInfo.SlicedSpecPaths) { $null = $contextFiles.Remove($sf) }
        }

        $queryResult = [PSCustomObject]@{
            QuerySpecId            = $QuerySpecId
            DependsOn              = @($depHops.GetEnumerator() | Sort-Object Value, Key | ForEach-Object { [PSCustomObject]@{ Id = $_.Key; Hop = $_.Value; Path = (Get-NodeProp -Obj $specsMap[$_.Key] -Name "path"); Schema = (Get-NodeProp -Obj $specsMap[$_.Key] -Name "schema") } })
            DependedOnBy           = @($revHops.GetEnumerator() | Sort-Object Value, Key | ForEach-Object { [PSCustomObject]@{ Id = $_.Key; Hop = $_.Value; Path = (Get-NodeProp -Obj $specsMap[$_.Key] -Name "path"); Schema = (Get-NodeProp -Obj $specsMap[$_.Key] -Name "schema") } })
            StateNeighbors         = @($qStateNeighbors | Sort-Object)
            SharedCodePathSiblings = @($qCodeSiblings | Sort-Object)
            ApplicableStandards    = @($matchedStandards | Sort-Object)
            ContextFiles           = @($contextFiles | Sort-Object)
            SlicedFiles            = @($qSliceInfo.SlicedSpecPaths | Sort-Object)
            NodeInvariants         = @($qSliceInfo.NodeInvariants)
            ObjectSlices           = @($qSliceInfo.Slices)
        }
    }
}

$forPathsResult = $null
if ($ForPaths.Count -gt 0) {
    $matchedSpecs = New-OrdinalSet
    $matchedStds = New-OrdinalSet
    foreach ($p in $ForPaths) {
        $pathMatchedAnySpec = $false
        foreach ($prop in $specProps) {
            $cpaths = @(Get-NodeListProp -Obj $prop.Value -Name "code_paths")
            if ($cpaths.Count -gt 0 -and (Test-GlobMatch -PathValue $p -Globs $cpaths)) {
                $null = $matchedSpecs.Add($prop.Key)
                $pathMatchedAnySpec = $true
            }
        }
        foreach ($stdId in $effectiveAppliesTo.Keys) {
            if (Test-GlobMatch -PathValue $p -Globs $effectiveAppliesTo[$stdId]) {
                $null = $matchedStds.Add($stdId)
            }
        }
        if (-not $pathMatchedAnySpec) {
            $normP = $p.Replace("\", "/").Trim()
            if ($normP.StartsWith("./")) { $normP = $normP.Substring(2) }
            if ($normP -match '^(src|tests)/') {
                $warnings.Add("ForPaths '$p' matched 0 specs in graph.json (check code_paths coverage).")
            }
        }
    }

    $allowArchFanOut = $ExpandArchitecture.IsPresent -or $IncludeArchFanOut.IsPresent
    $pathDeps = Get-TransitiveDependencies -Roots @($matchedSpecs) -DepthLimit $MaxDepth -ExpandArchitectureNodes:($ExpandArchitecture.IsPresent) -ExpandIndexNodes:($ExpandIndexes.IsPresent) -StopAtArchitectureAtRoot:(-not $allowArchFanOut)
    $pathConsumers = New-OrdinalSet
    if (-not $NoConsumers) {
        $revMap = Get-TransitiveDependents -Roots @($matchedSpecs) -DepthLimit 1 -ExpandArchitectureNodes:($ExpandArchitecture.IsPresent) -ExpandIndexNodes:($ExpandIndexes.IsPresent) -StopAtArchitectureAtRoot:(-not $allowArchFanOut)
        foreach ($cId in $revMap.Keys) { $null = $pathConsumers.Add($cId) }
    }
    $pathStateNeighbors = New-OrdinalSet
    foreach ($mId in @($matchedSpecs)) {
        foreach ($sn in (Get-StateNeighborsForSpec -TargetId $mId)) {
            $null = $pathStateNeighbors.Add($sn)
        }
    }

    $pathFiles = New-OrdinalSet
    if (Test-Path -LiteralPath (Join-Path $resolvedSpecRoot "constitution.md")) { $null = $pathFiles.Add(".spec/constitution.md") }
    $pathCtxIds = @($matchedSpecs) + @($pathDeps.Keys) + @($pathConsumers) + @($matchedStds)
    if ($IncludeStateNeighbors.IsPresent -and -not $ExcludeStateNeighbors.IsPresent) {
        $pathCtxIds += @($pathStateNeighbors)
    }
    foreach ($sid in $pathCtxIds) {
        $sp = Get-NodeProp -Obj $specsMap[$sid] -Name "path"
        $ss = Get-NodeProp -Obj $specsMap[$sid] -Name "schema"
        if ($sp) { $null = $pathFiles.Add([string]$sp) }
        if ($ss) { $null = $pathFiles.Add([string]$ss) }
    }

    $pSliceInfo = Get-ObjectSlicesForSpecs -CandidateSpecIds $pathCtxIds -FilterObjectNames $ObjectNames -TriggerPaths $ForPaths -UseSliceByPaths:($SliceObjects.IsPresent) -SliceObjectsEnabled:($SliceObjects.IsPresent)
    if ($SliceObjects.IsPresent) {
        foreach ($sf in $pSliceInfo.SlicedSpecPaths) { $null = $pathFiles.Remove($sf) }
    }

    $forPathsResult = [PSCustomObject]@{
        Paths               = @($ForPaths)
        MatchedSpecs        = @($matchedSpecs | Sort-Object)
        Consumers           = @($pathConsumers | Sort-Object)
        StateNeighbors      = @($pathStateNeighbors | Sort-Object)
        ApplicableStandards = @($matchedStds | Sort-Object)
        Dependencies        = @($pathDeps.Keys | Sort-Object)
        ContextFiles        = @($pathFiles | Sort-Object)
        SlicedFiles         = @($pSliceInfo.SlicedSpecPaths | Sort-Object)
        NodeInvariants      = @($pSliceInfo.NodeInvariants)
        ObjectSlices        = @($pSliceInfo.Slices)
    }
}

$result = [PSCustomObject]@{
    IsValid                = ($errors.Count -eq 0)
    SpecCount              = $specIds.Count
    SchemaValidatorModes   = @($schemaValidatorModes | Sort-Object)
    Errors                 = @($errors)
    Warnings               = @($warnings)
    OrphanSharedNodes      = @($orphanNodes)
    BlastRadius            = @($blastRadiusHops.Keys | Sort-Object)
    BlastRadiusByHop       = @($blastRadiusHops.GetEnumerator() | Sort-Object Value, Key | ForEach-Object { [PSCustomObject]@{ Id = $_.Key; Hop = $_.Value } })
    StateNeighbors         = @($stateNeighbors | Sort-Object)
    ApplicableStandards    = @($changedStandards | Sort-Object)
    SharedCodePathSiblings = @($changedSiblings | Sort-Object)
    Query                  = $queryResult
    PathQuery              = $forPathsResult
}

if (-not $result.IsValid) {
    if ($Json) { $result | ConvertTo-Json -Depth 15 }
    Write-Error ("Tier 1 Spec Graph validation failed:`n - " + ($errors -join "`n - "))
}

if ($Json) {
    $result | ConvertTo-Json -Depth 15
}
else {
    $result
}
