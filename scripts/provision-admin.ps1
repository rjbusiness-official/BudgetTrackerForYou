$ErrorActionPreference = 'Stop'
$projectRef = 'ntvaylvjqeculcgdsanw'
$adminEmail = 'rj.business0416@gmail.com'
$keyRows = & npx.cmd --yes supabase projects api-keys "--remote=$projectRef" --reveal --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Unable to obtain the project server key.' }
$serverKey = ($keyRows | Where-Object { $_.name -eq 'service_role' } | Select-Object -First 1).api_key
if (-not $serverKey) { throw 'The project server key is unavailable.' }
$headers = @{ apikey = $serverKey; Authorization = "Bearer $serverKey" }
$baseUrl = "https://$projectRef.supabase.co/auth/v1/admin"

# This one-time bootstrap is intentionally limited to the named project/account.
# Never reset an existing account's password or print credentials to the terminal.
$existing = Invoke-RestMethod -Uri "$baseUrl/users?page=1&per_page=1000" -Headers $headers
$admin = $existing.users | Where-Object { $_.email -eq $adminEmail } | Select-Object -First 1
if ($admin) {
    $metadata = @{}
    if ($admin.app_metadata) { $admin.app_metadata.PSObject.Properties | ForEach-Object { $metadata[$_.Name] = $_.Value } }
    $metadata.role = 'admin'
    $body = @{ app_metadata = $metadata } | ConvertTo-Json -Depth 4
    $null = Invoke-RestMethod -Uri "$baseUrl/users/$($admin.id)" -Method Put -Headers $headers -ContentType 'application/json' -Body $body
    Write-Output 'Existing account promoted to admin; its password was preserved.'
} else {
    $outputDir = Join-Path $PSScriptRoot '../outputs'
    $null = New-Item -ItemType Directory -Force -Path $outputDir
    $randomBytes = New-Object byte[] 32
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($randomBytes) } finally { $generator.Dispose() }
    $password = 'Bt!' + [Convert]::ToBase64String($randomBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_') + '9aZ'
    $body = @{ email = $adminEmail; password = $password; email_confirm = $true; app_metadata = @{ role = 'admin' }; user_metadata = @{ display_name = 'Administrator' } } | ConvertTo-Json -Depth 4
    $null = Invoke-RestMethod -Uri "$baseUrl/users" -Method Post -Headers $headers -ContentType 'application/json' -Body $body
    $credentialFile = Join-Path $outputDir 'admin-login.txt'
    @("BudgetTrackerForYou admin login", "Email: $adminEmail", "Password: $password", 'Sign in, then use Account > Change password. This file is ignored by Git.') | Set-Content -LiteralPath $credentialFile
    Write-Output 'Admin created. Login details saved to outputs/admin-login.txt (Git ignored).'
}
$serverKey = $null
$headers = $null
$keyRows = $null
$password = $null
$body = $null
