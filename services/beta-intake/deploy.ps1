param(
    [string] $Profile = 'forgedita',
    [ValidateSet('us-east-2')] [string] $Region = 'us-east-2',
    [ValidatePattern('^forgedita-beta-intake(?:-[a-z0-9-]+)?$')] [string] $StackName = 'forgedita-beta-intake',
    [ValidateSet('forgedita-beta-applications-token','forgedita/beta-applications/github')] [string] $GitHubSecretId = 'forgedita-beta-applications-token',
    [switch] $Deploy
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = $PSScriptRoot
function Invoke-AwsJson([string[]] $Arguments) {
    $text = & aws @Arguments --profile $Profile --region $Region --output json
    if ($LASTEXITCODE -ne 0) { throw "AWS operation failed: $($Arguments[0]) $($Arguments[1])" }
    if ($text) { return ($text | ConvertFrom-Json) }
}
if (-not $Deploy) { throw 'Preparation only. Review validation and resource scope, then pass -Deploy explicitly to provision this isolated intake.' }
$inventory = Invoke-AwsJson -Arguments @('cloudformation','list-stacks')
if (@($inventory.StackSummaries | Where-Object { $_.StackName -eq $StackName -and $_.StackStatus -ne 'DELETE_COMPLETE' }).Count) {
    throw 'This bootstrap script is for a new stack only. Preserve the existing runtime and update its CodeKey directly; never reset CodeKey to empty.'
}
$identity = Invoke-AwsJson -Arguments @('sesv2','get-email-identity','--email-identity','aimmta@forgedita.com')
if (-not $identity.VerifiedForSendingStatus) { throw 'Owner email is not verified; do not deploy or enable the form.' }
$secret = Invoke-AwsJson -Arguments @('secretsmanager','describe-secret','--secret-id',$GitHubSecretId)
$versions = Invoke-AwsJson -Arguments @('secretsmanager','list-secret-version-ids','--secret-id',$secret.ARN)
if (@($versions.Versions).Count -eq 0) { throw 'GitHub credential is missing. Set the repository-scoped token in Secrets Manager, never in this script or chat.' }
$repository = & gh api repos/aimmta/forgedita-beta-applications | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $repository.private) { throw 'Private application repository is not confirmed.' }
$main = & gh api repos/aimmta/forgedita-beta-applications/git/ref/heads/main --jq '.object.sha'
if ($LASTEXITCODE -ne 0 -or -not $main) { throw 'The private application branch is not initialized.' }
Push-Location $root
try {
    $bundleText = & node build.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
    $bundle = $bundleText | ConvertFrom-Json
    $templateText = & node make-template.cjs --stdout
    if ($LASTEXITCODE -ne 0) { throw 'Template generation failed' }
    $templateFile = Join-Path $bundle.directory 'template.json'
    [IO.File]::WriteAllText($templateFile, ($templateText -join "`n"), [Text.UTF8Encoding]::new($false))
    $null = Invoke-AwsJson -Arguments @('cloudformation','validate-template','--template-body',"file://$templateFile")
    & aws cloudformation deploy --template-file $templateFile --stack-name $StackName --parameter-overrides "GitHubSecretArn=$($secret.ARN)" 'CodeKey=' --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset --profile $Profile --region $Region
    if ($LASTEXITCODE -ne 0) { throw 'Artifact bootstrap failed; inspect the stack and do not reset or delete retained resources.' }
    $stack = Invoke-AwsJson -Arguments @('cloudformation','describe-stacks','--stack-name',$StackName)
    $bucket = ($stack.Stacks[0].Outputs | Where-Object OutputKey -eq 'ArtifactBucket').OutputValue
    if (-not $bucket) { throw 'Owned artifact bucket was not returned.' }
    $package = Join-Path $bundle.directory 'intake.zip'
    if (Test-Path -LiteralPath $package) { throw 'An existing package is retained. Move it to a verified archive path before rebuilding; do not overwrite prior delivery evidence.' }
    Compress-Archive -LiteralPath $bundle.entry -DestinationPath $package
    $sha = (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash.ToLowerInvariant()
    $key = "code/$sha.zip"
    $null = Invoke-AwsJson -Arguments @('s3api','put-object','--bucket',$bucket,'--key',$key,'--body',$package,'--server-side-encryption','AES256','--checksum-algorithm','SHA256')
    & aws cloudformation deploy --template-file $templateFile --stack-name $StackName --parameter-overrides "GitHubSecretArn=$($secret.ARN)" "CodeKey=$key" --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset --profile $Profile --region $Region
    if ($LASTEXITCODE -ne 0) { throw 'Intake deployment failed. Preserve evidence and inspect stack events; do not reset the stack.' }
    $delivered = Invoke-AwsJson -Arguments @('cloudformation','describe-stacks','--stack-name',$StackName)
    [pscustomobject]@{ StackName=$StackName;Region=$Region;PackageSha256=$sha;PackageKey=$key;Outputs=$delivered.Stacks[0].Outputs } | ConvertTo-Json -Depth 5
} finally { Pop-Location }
