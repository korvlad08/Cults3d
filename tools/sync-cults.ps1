# Завантажує ваші моделі з Cults3D у public\models.json.
# Ваші інструкції зі збірки та описи зберігаються.
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$file = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\public\models.json'))
$utf8 = New-Object Text.UTF8Encoding $false

# Перетворення відповіді Cults3D на записи каталогу
function ConvertTo-Catalog($creations, $old) {
  $byId = @{}
  foreach ($m in $old) { $byId[$m.id] = $m }
  foreach ($c in $creations) {
    if ($c.visibility -and "$($c.visibility)" -notmatch '^public$') { continue }
    $id = ("$($c.url)".Split('?')[0].TrimEnd('/') -split '/')[-1]
    $prev = $byId[$id]
    $price = 'Безкоштовно'
    if ($c.price.value -gt 0) { $price = ('{0:0.00}' -f [double]$c.price.value).Replace('.', ',') + ' €' }
    $m = [ordered]@{
      id = $id; title = $c.name; description = ''; tags = @($c.tags | Select-Object -First 4)
      price = $price; url = $c.url; image = $c.illustrationImageUrl
    }
    if ($prev) {
      if ($prev.description) { $m.description = $prev.description }
      if ($prev.titleUk) { $m.titleUk = $prev.titleUk }
      foreach ($k in 'descriptionEn', 'assembly', 'assemblyEn') { if ($prev.$k) { $m[$k] = $prev.$k } }
    }
    [pscustomobject]$m
  }
}
if ($env:SYNC_TEST) { return }

try {
  Write-Host 'Ключ API створюється тут: https://cults3d.com/en/api/keys'
  $nick = Read-Host 'Ваш нік на Cults3D'
  $secret = Read-Host 'Ключ API (символи не показуються)' -AsSecureString
  $key = (New-Object Net.NetworkCredential('', $secret)).Password
  $auth = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("${nick}:$key"))
  $all = @(); $offset = 0
  do {
    $query = "{ myself { creationsBatch(limit: 50, offset: $offset) { total results { name(locale: EN) url(locale: EN) illustrationImageUrl price(currency: EUR) { value } tags(locale: EN) visibility } } } }"
    $body = [Text.Encoding]::UTF8.GetBytes((@{ query = $query } | ConvertTo-Json))
    $res = Invoke-WebRequest 'https://cults3d.com/graphql' -Method Post -Headers @{ Authorization = $auth; Accept = 'application/json' } -ContentType 'application/json' -Body $body -UseBasicParsing
    $data = [Text.Encoding]::UTF8.GetString($res.RawContentStream.ToArray()) | ConvertFrom-Json
    if ($data.errors) { throw ('Cults3D відповів: ' + ($data.errors.message -join '; ')) }
    $batch = $data.data.myself.creationsBatch
    $page = @($batch.results); $all += $page; $offset += $page.Count
    Write-Host "Отримано $offset з $($batch.total)"
  } while ($page.Count -and $offset -lt $batch.total)
  if (-not $all.Count) { throw 'У профілі не знайдено моделей. Каталог не змінено.' }

  $old = @([IO.File]::ReadAllText($file) | ConvertFrom-Json | ForEach-Object { $_ })
  $list = @(ConvertTo-Catalog $all $old)
  if (-not $list.Count) { throw 'Немає опублікованих моделей. Каталог не змінено.' }
  Copy-Item $file (Join-Path $PSScriptRoot '..\models.json.bak') -Force
  [IO.File]::WriteAllText($file, (ConvertTo-Json -InputObject $list -Depth 12), $utf8)
  Write-Host "Готово. У каталозі моделей: $($list.Count). Попередня версія: models.json.bak" -ForegroundColor Green
} catch {
  Write-Host "Не вдалося: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'Каталог не змінено. Перевірте нік, ключ та інтернет.'
}
