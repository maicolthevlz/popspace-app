# POPSPACE — descarga las tipografias del diseno y genera src/fonts.css.
#
#   cd frontend
#   pwsh ./scripts/fetch-fonts.ps1      (o powershell -File .\scripts\fetch-fonts.ps1)
#
# Por que existe: el build de Angular incrusta las fuentes en tiempo de
# compilacion, asi que `ng build` necesitaba descargar de
# fonts.googleapis.com. Eso rompe el build en cualquier CI aislado y enviaba la
# IP de cada visitante a un tercero. Las fuentes ahora viven en public/fonts y
# se versionan con el repositorio; este script solo hace falta si cambian las
# familias o los pesos.
#
# Se ejecuta en PowerShell y no en Node a proposito: en redes con
# interceptacion TLS, Node rechaza el certificado ("self-signed certificate in
# certificate chain") porque usa su propia lista de CA, mientras que PowerShell
# confia en el almacen de Windows.

$ErrorActionPreference = "Stop"

$frontend = Split-Path -Parent $PSScriptRoot
$fontDir  = Join-Path $frontend "public\fonts"
$cssOut   = Join-Path $frontend "src\fonts.css"

$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

# Debe coincidir con las familias que usa src/styles.scss (--font-display,
# --font-editorial, --font-mono, --font-body y la capa manuscrita 'Caveat').
$url = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=Caveat:wght@500;600;700&family=DM+Mono:wght@400;500&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&display=swap"

# El espanol entra entero en latin + latin-ext. Cirilico y vietnamita se
# descartan: son 9 ficheros que nadie pediria.
$keep = @("latin", "latin-ext")

New-Item -ItemType Directory -Force -Path $fontDir | Out-Null

Write-Output "Descargando hoja de estilos de Google..."
$css = (Invoke-WebRequest -Uri $url -UseBasicParsing -Headers @{"User-Agent" = $ua} -TimeoutSec 30).Content

$pattern = "/\*\s*(?<subset>[a-z0-9\-]+)\s*\*/\s*(?<block>@font-face\s*\{[^}]*\})"
$found = [regex]::Matches($css, $pattern)
Write-Output "bloques encontrados: $($found.Count)"

$urlToFile = @{}
$blocks = New-Object System.Collections.Generic.List[string]
$kept = 0
$skipped = 0

foreach ($m in $found) {
    $subset = $m.Groups['subset'].Value
    $block  = $m.Groups['block'].Value

    if ($keep -notcontains $subset) { $skipped++; continue }
    if ($block -notmatch "font-family:\s*'(?<fam>[^']+)'") { continue }
    $family = $Matches['fam']
    if ($block -notmatch "font-weight:\s*(?<w>[^;]+);") { continue }
    $weight = $Matches['w'].Trim()
    if ($block -notmatch "url\((?<u>https://[^)]+)\)") { continue }
    $remote = $Matches['u']

    # Las fuentes variables sirven el MISMO woff2 para varios pesos: se
    # descarga una vez y varios @font-face lo referencian, igual que hace
    # Google. Sin esta deduplicacion bajariamos los mismos bytes tres veces.
    if (-not $urlToFile.ContainsKey($remote)) {
        $slug = ($family.ToLower() -replace '[^a-z0-9]+', '-').Trim('-')
        $wslug = ($weight -replace '[^0-9]+', '-').Trim('-')
        $name = "$slug-$wslug-$subset.woff2"
        $urlToFile[$remote] = $name
        Write-Output "  descargando $name"
        Invoke-WebRequest -Uri $remote -UseBasicParsing -Headers @{"User-Agent" = $ua} `
            -OutFile (Join-Path $fontDir $name) -TimeoutSec 60
    }

    # El bloque se conserva tal cual (familia, estilo, peso, stretch,
    # unicode-range, font-display): solo cambia de donde salen los bytes.
    $rewritten = $block -replace [regex]::Escape($remote), "/fonts/$($urlToFile[$remote])"
    $blocks.Add("/* $subset */`r`n$rewritten") | Out-Null
    $kept++
}

if ($kept -eq 0) { throw "No se conservo ningun bloque: revisa la URL o los subsets." }

$header = @"
/* POPSPACE — tipografias auto-hospedadas. GENERADO: no editar a mano.
 *
 * Son las MISMAS familias y pesos del diseno original (Bricolage Grotesque
 * para el logotipo y los titulos, Caveat para la capa manuscrita, DM Mono para
 * las etiquetas, DM Sans para el cuerpo): la identidad no cambia, cambia de
 * donde se descargan.
 *
 * Tres razones para no depender de fonts.googleapis.com:
 *   1. El build de Angular incrusta las fuentes en tiempo de compilacion, asi
 *      que necesitaba red; fallaba en cualquier entorno aislado y fallaba en
 *      redes con interceptacion TLS.
 *   2. Cada visita enviaba la IP del usuario a un tercero. POPSPACE no quiere
 *      trackers, y eso incluye los involuntarios (RGPD).
 *   3. Un salto de red menos en la primera pintada.
 *
 * Subsets: latin y latin-ext. Regenerar con scripts/fetch-fonts.ps1.
 */

"@

Set-Content -Path $cssOut -Value ($header + ($blocks -join "`r`n`r`n") + "`r`n") -Encoding utf8

Write-Output ""
Write-Output "bloques conservados: $kept, descartados: $skipped"
Write-Output "ficheros: $($urlToFile.Count)"
$total = (Get-ChildItem $fontDir -Filter *.woff2 | Measure-Object -Property Length -Sum).Sum
Write-Output ("peso total: {0:N0} KB" -f ($total / 1KB))
