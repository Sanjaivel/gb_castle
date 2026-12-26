Add-Type -AssemblyName System.Drawing

$assets = Join-Path $PSScriptRoot '..\assets'
$ink = [System.Drawing.ColorTranslator]::FromHtml('#141922')
$accent = [System.Drawing.ColorTranslator]::FromHtml('#B7F2E5')
$clear = [System.Drawing.Color]::Transparent

function Write-CastleIcon([string]$fileName, [int]$size, [System.Drawing.Color]$background, [float]$markWidth) {
  $bitmap = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $brush = [System.Drawing.SolidBrush]::new($ink)
  try {
    $graphics.Clear($background)
    if ($markWidth -gt 0) {
      # The website's 48 x 32 mountain mark, centered within the launcher mask.
      $scale = $size * $markWidth / 48
      $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
      $graphics.TranslateTransform(($size - 48 * $scale) / 2, ($size - 33 * $scale) / 2)
      $graphics.ScaleTransform($scale, $scale)
      $graphics.FillPolygon($brush, [System.Drawing.PointF[]]@(
        [System.Drawing.PointF]::new(0,30), [System.Drawing.PointF]::new(16,3),
        [System.Drawing.PointF]::new(23,3), [System.Drawing.PointF]::new(7,30)
      ))
      $graphics.FillPolygon($brush, [System.Drawing.PointF[]]@(
        [System.Drawing.PointF]::new(12,30), [System.Drawing.PointF]::new(28,3),
        [System.Drawing.PointF]::new(33,3), [System.Drawing.PointF]::new(48,30),
        [System.Drawing.PointF]::new(40,30), [System.Drawing.PointF]::new(30.5,13),
        [System.Drawing.PointF]::new(21,30)
      ))
      $graphics.FillEllipse($brush, 27, 23, 7, 7)
    }
    $bitmap.Save((Join-Path $assets $fileName), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $brush.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

Write-CastleIcon 'icon.png' 1024 $accent 0.68
Write-CastleIcon 'android-icon-background.png' 1024 $accent 0
Write-CastleIcon 'android-icon-foreground.png' 1024 $clear 0.51
Write-CastleIcon 'android-icon-monochrome.png' 1024 $clear 0.51
Write-CastleIcon 'splash-icon.png' 1024 $clear 0.68
Write-CastleIcon 'favicon.png' 64 $accent 0.75

