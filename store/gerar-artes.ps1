# Gera as imagens da Chrome Web Store em store/imagens:
#   print-1-um-dia.png, print-2-periodo.png, print-3-alunos.png  (1280x800)
#   bloco-promocional-440x280.png                                (440x280)
#   letreiro-1400x560.png                                        (1400x560)
# Todas em PNG de 24 bits, sem canal alfa, como a loja pede.
# Precisa de: Google Chrome, Python 3 e Pillow (pip install pillow).
$ErrorActionPreference = 'Stop'

$raiz = Split-Path -Parent $PSScriptRoot
$saida = Join-Path $PSScriptRoot 'imagens'
New-Item -ItemType Directory -Force $saida | Out-Null

$chrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Google Chrome não encontrado.' }

$pecas = @(
  @{ peca = 'print1';   arquivo = 'print-1-um-dia.png';            w = 1280; h = 800 },
  @{ peca = 'print2';   arquivo = 'print-2-periodo.png';           w = 1280; h = 800 },
  @{ peca = 'print3';   arquivo = 'print-3-alunos.png';            w = 1280; h = 800 },
  @{ peca = 'bloco';    arquivo = 'bloco-promocional-440x280.png'; w = 440;  h = 280 },
  @{ peca = 'letreiro'; arquivo = 'letreiro-1400x560.png';         w = 1400; h = 560 }
)

# A página das artes lê o popup com fetch, então precisa de um servidor http local
$porta = 8767
$servidor = Start-Process python -ArgumentList '-m', 'http.server', $porta, '--bind', '127.0.0.1', '--directory', "`"$raiz`"" -PassThru -WindowStyle Hidden
$perfil = Join-Path $env:TEMP 'apontamento-artes-chrome'
try {
  Start-Sleep -Seconds 1
  foreach ($p in $pecas) {
    $arquivo = Join-Path $saida $p.arquivo
    $url = "http://127.0.0.1:$porta/store/arte/arte.html?peca=$($p.peca)"
    # Start-Process: o Chrome escreve avisos no stderr, que o PowerShell 5 trataria como erro
    Start-Process -FilePath $chrome -Wait -WindowStyle Hidden -ArgumentList @(
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      "--user-data-dir=`"$perfil`"", "--window-size=$($p.w),$($p.h)", '--virtual-time-budget=5000',
      "--screenshot=`"$arquivo`"", $url
    )
    Write-Host "Gerado: $($p.arquivo)"
  }
} finally {
  Stop-Process -Id $servidor.Id -ErrorAction SilentlyContinue
}

# Tira o canal alfa (a loja recusa PNG com transparência) e confere o tamanho
$py = @'
import sys
from PIL import Image
for caminho, w, h in zip(sys.argv[1::3], sys.argv[2::3], sys.argv[3::3]):
    im = Image.open(caminho)
    if im.size != (int(w), int(h)):
        raise SystemExit(f"{caminho}: tamanho {im.size}, esperado {w}x{h}")
    im.convert('RGB').save(caminho, optimize=True)
    print(f"OK {caminho.split(chr(92))[-1]}: {im.size[0]}x{im.size[1]}, RGB")
'@
$argumentos = foreach ($p in $pecas) { (Join-Path $saida $p.arquivo); $p.w; $p.h }
$py | python - @argumentos
