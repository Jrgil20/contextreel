param(
  [Parameter(Mandatory = $true)][string]$TextFile,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [string]$Language = "es",
  [string]$Voice = "",
  [int]$Rate = 0
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

$text = [System.IO.File]::ReadAllText($TextFile, [System.Text.Encoding]::UTF8)
if ([string]::IsNullOrWhiteSpace($text)) {
  throw "El archivo de texto está vacío."
}

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voices = @($synth.GetInstalledVoices())
  $chosen = $null
  if ($Voice) {
    $chosen = $voices | Where-Object { $_.VoiceInfo.Name -eq $Voice } | Select-Object -First 1
  }
  if (-not $chosen) {
    $chosen = $voices | Where-Object { $_.VoiceInfo.Culture.Name -like "$Language*" -and $_.Enabled } | Select-Object -First 1
  }
  if (-not $chosen) {
    $chosen = $voices | Where-Object { $_.Enabled } | Select-Object -First 1
  }
  if ($chosen) {
    $synth.SelectVoice($chosen.VoiceInfo.Name)
  }
  $synth.Rate = [Math]::Max(-10, [Math]::Min(10, $Rate))
  $dir = Split-Path -Parent $OutFile
  if ($dir -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  $synth.SetOutputToWaveFile($OutFile)
  $synth.Speak($text)
  $synth.SetOutputToNull()
  $picked = if ($chosen) { $chosen.VoiceInfo.Name } else { "default" }
  Write-Output ("OK " + $picked)
}
finally {
  $synth.Dispose()
}
