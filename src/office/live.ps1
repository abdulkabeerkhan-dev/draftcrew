# DraftCrew's hands in Microsoft Office. Reads one JSON command per line, answers with one JSON line.
# Everything sent to it is plain ASCII JSON, so console encodings don't matter.
# It only touches windows it opened itself. It never saves over, changes or closes your own files.
$ErrorActionPreference = 'Stop'

$script:excel = $null; $script:word = $null; $script:ppt = $null
$script:source = $null; $script:sourcePath = ''; $script:book = $null; $script:doc = $null; $script:deck = $null

# If you closed an app since the last job, forget it and start a new one.
function Alive($o) { if ($null -eq $o) { return $false }; try { [void]$o.Name; $true } catch { $false } }
function Has($id) { $null -ne [Type]::GetTypeFromProgID($id) }

function Get-Excel {
  if (-not (Alive $script:excel)) { $script:source = $null; $script:sourcePath = ''; $script:excel = New-Object -ComObject Excel.Application; $script:excel.Visible = $true }
  $script:excel
}
function Get-Word {
  if (-not (Alive $script:word)) { $script:word = New-Object -ComObject Word.Application; $script:word.Visible = $true; $script:word.Activate() }
  $script:word
}
function Get-Ppt {
  if (-not (Alive $script:ppt)) { $script:ppt = New-Object -ComObject PowerPoint.Application; $script:ppt.Visible = -1; $script:ppt.Activate() }
  $script:ppt
}

# Open the person's spreadsheet read-only and show which columns are being added up.
function Show-Source($c) {
  $x = Get-Excel
  if (($script:sourcePath -ne $c.path) -or -not (Alive $script:source)) {
    if (Alive $script:source) { $script:source.Close($false) }
    $script:source = $x.Workbooks.Open($c.path, 0, $true)
    $script:sourcePath = $c.path
  }
  $script:source.Activate()
  if ($c.sheet) { try { $script:source.Worksheets.Item([string]$c.sheet).Activate() } catch { } }
  $s = $script:source.ActiveSheet
  $all = $null
  foreach ($a in $c.ranges) {
    $s.Range([string]$a).Select() | Out-Null
    Start-Sleep -Milliseconds 450
    if ($null -eq $all) { $all = $s.Range([string]$a) } else { $all = $x.Union($all, $s.Range([string]$a)) }
  }
  if ($null -ne $all) { $all.Select() | Out-Null; Start-Sleep -Milliseconds 700 }
}

function Start-File($c) {
  if ($c.kind -eq 'sheet') { $script:book = (Get-Excel).Workbooks.Add() }
  elseif ($c.kind -eq 'report') { $script:doc = (Get-Word).Documents.Add() }
  else {
    $script:deck = (Get-Ppt).Presentations.Add(-1)
    $script:deck.PageSetup.SlideWidth = 960; $script:deck.PageSetup.SlideHeight = 540
  }
}

function Add-Slides($c) {
  $at = $script:deck.Slides.Count
  $n = $script:deck.Slides.InsertFromFile($c.path, $at)
  for ($i = 1; $i -le $n; $i++) { $script:deck.Windows.Item(1).View.GotoSlide($at + $i); Start-Sleep -Milliseconds 500 }
}

# Copies the new section in piece by piece, so you see the page being written.
function Add-Section($c) {
  $from = $script:word.Documents.Open($c.path, $false, $true, $false, '', '', $false, '', '', 0, 0, $false)
  try {
    $pos = 0; $end = $from.Content.End
    while ($pos -lt $end - 1) {
      $r = $from.Range($pos, $pos)
      if ($r.Information(12)) { $piece = $r.Tables.Item(1).Range } else { $piece = $r.Paragraphs.Item(1).Range }
      $to = $script:doc.Content; $to.Collapse(0)
      $to.FormattedText = $piece.FormattedText
      if ($piece.End -le $pos) { break }
      $pos = $piece.End
      $tail = $script:doc.Content; $tail.Collapse(0)
      $script:doc.ActiveWindow.ScrollIntoView($tail, $true)
      Start-Sleep -Milliseconds 220
    }
  } finally { $from.Close(0) }
}

function Add-Sheet($c) {
  $script:book.Activate()
  if ($c.index -eq 0) { $s = $script:book.Worksheets.Item(1) } else { $s = $script:book.Worksheets.Add([Type]::Missing, $script:book.Worksheets.Item($script:book.Worksheets.Count)) }
  try { $s.Name = [string]$c.name } catch { }
  $s.Activate()
  $r = 1
  foreach ($row in $c.rows) {
    $k = 1
    foreach ($v in $row) {
      $cell = $s.Cells.Item($r, $k)
      if ($null -ne $v) {
        # Text goes in as text, so nothing from a file can run as a formula.
        if ($v -is [string]) { $cell.NumberFormat = '@'; $cell.Value2 = $v } else { $cell.Value2 = [double]$v; $cell.NumberFormat = '#,##0.##' }
      }
      if ($r -eq 1) { $cell.Font.Bold = $true; $cell.Interior.Color = [int]$c.fill; $cell.Font.Color = 16777215 }
      $k++
    }
    $s.Cells.Item($r, 1).Select() | Out-Null
    if ($r -lt 30) { Start-Sleep -Milliseconds 90 }
    $r++
  }
  $s.UsedRange.Columns.AutoFit() | Out-Null
}

# Close our unsaved working copy and open the finished file in its place.
function Complete-File($c) {
  if ($c.kind -eq 'sheet') {
    $x = Get-Excel
    $done = $x.Workbooks.Open($c.path)
    if ($null -ne $script:book) { $script:book.Close($false); $script:book = $null }
    $done.Activate()
  } elseif ($c.kind -eq 'report') {
    $w = Get-Word
    $done = $w.Documents.Open($c.path)
    if ($null -ne $script:doc) { $script:doc.Close(0); $script:doc = $null }
    $done.Activate()
  } else {
    $p = Get-Ppt
    $done = $p.Presentations.Open($c.path, 0, 0, -1)
    if ($null -ne $script:deck) { $script:deck.Saved = -1; $script:deck.Close(); $script:deck = $null }
  }
}

# Stopped half way: put away the unsaved working copy.
function Undo-File {
  if ($null -ne $script:book) { $script:book.Close($false); $script:book = $null }
  if ($null -ne $script:doc) { $script:doc.Close(0); $script:doc = $null }
  if ($null -ne $script:deck) { $script:deck.Saved = -1; $script:deck.Close(); $script:deck = $null }
}

function Reply($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $c = $line | ConvertFrom-Json
  $answer = @{ id = $c.id; ok = $true }
  try {
    switch ($c.do) {
      'check' { $answer.excel = Has 'Excel.Application'; $answer.word = Has 'Word.Application'; $answer.powerpoint = Has 'PowerPoint.Application' }
      'source' { Show-Source $c }
      'begin' { Start-File $c }
      'slides' { Add-Slides $c }
      'section' { Add-Section $c }
      'sheet' { Add-Sheet $c }
      'end' { Complete-File $c }
      'undo' { Undo-File }
      default { throw "Unknown command $($c.do)" }
    }
    Reply $answer
  } catch { Reply @{ id = $c.id; ok = $false; error = [string]$_.Exception.Message } }
}
