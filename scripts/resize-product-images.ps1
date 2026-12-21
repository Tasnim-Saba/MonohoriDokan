# Resizes every product photo so its longest side is at most 700px, keeping the aspect ratio.
# Files are re-encoded in place (JPEG quality 85, PNG kept as PNG).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/resize-product-images.ps1
param(
  [int]$MaxSize = 700,
  [string]$Folder = (Join-Path $PSScriptRoot "..\public\images\products")
)

Add-Type -AssemblyName System.Drawing

$folderPath = (Resolve-Path -LiteralPath $Folder).Path
$files = Get-ChildItem -LiteralPath $folderPath -File | Where-Object { $_.Extension -in ".jpg", ".jpeg", ".png" }
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }

foreach ($file in $files) {
  $source = [System.Drawing.Image]::FromFile($file.FullName)
  $bitmap = $null
  try {
    $longest = [Math]::Max($source.Width, $source.Height)
    if ($longest -le $MaxSize) {
      Write-Host ("skipped " + $file.Name + " (" + $source.Width + "x" + $source.Height + ")")
    } else {
      $scale = $MaxSize / $longest
      $width = [int][Math]::Round($source.Width * $scale)
      $height = [int][Math]::Round($source.Height * $scale)
      $bitmap = New-Object System.Drawing.Bitmap $width, $height
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.DrawImage($source, (New-Object System.Drawing.Rectangle 0, 0, $width, $height))
      } finally {
        $graphics.Dispose()
      }
    }
  } finally {
    $source.Dispose()
  }
  if ($null -eq $bitmap) { continue }
  if ($file.Extension.ToLower() -eq ".png") {
    $bitmap.Save($file.FullName, [System.Drawing.Imaging.ImageFormat]::Png)
  } else {
    $parameters = New-Object System.Drawing.Imaging.EncoderParameters 1
    $parameters.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 85
    $bitmap.Save($file.FullName, $jpegCodec, $parameters)
    $parameters.Dispose()
  }
  Write-Host ("resized " + $file.Name + " -> " + $bitmap.Width + "x" + $bitmap.Height)
  $bitmap.Dispose()
}