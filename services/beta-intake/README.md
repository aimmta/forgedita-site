# Beta Application Intake

An isolated public form endpoint for the static ForgeDITA website. It never modifies Cognito, product authentication, permissions, tenant configuration or evaluation assignments.

## Storage and alerts

Validated applications are saved as individual JSON files in the dedicated PRIVATE `aimmta/forgedita-beta-applications` repository. The application and pending notification reference share one fast-forward Git commit. A GitHub visibility check is required before writing or reading applicant records.

After saving, the handler asynchronously invokes its serialized notification worker and returns a receipt. SES sends a plain-text owner alert only to `aimmta@forgedita.com`; no applicant email or automatic account provisioning is implemented. A sent receipt and pending-reference removal share another Git commit. The worker retries pending references every 15 minutes, at most five per pass. A failed invocation uses an encrypted SQS dead-letter queue, and pending delivery events have a CloudWatch metric/alarm.

Delivery is at-least-once. If SES accepts mail but the receipt commit fails, the next attempt can send a duplicate. The request reference identifies the same application. Do not claim exactly-once delivery or mailbox arrival from an SES acceptance alone.

The HTTP response is successful only after private GitHub storage. A failed email does not discard the application. Reusing a request reference with different application contents is rejected rather than overwriting the original. No contact fields, request bodies, token values, IP addresses or user-agent strings are logged by application code. WAF sampled requests and API body tracing are disabled.

## Credentials

Create a GitHub fine-grained token with access only to the private applications repository and Contents read/write (Metadata read is implicit). Store `{"token":"..."}` through the AWS console in `us-east-2`. The owner-created secret is `forgedita-beta-applications-token`; the deployment script also supports the originally prepared empty `forgedita/beta-applications/github` entry if explicitly selected. The execution role receives access to only the actual selected ARN, not both. Never use a general CLI token or put credentials in client code, Git, shell arguments or reports. The application reads Secrets Manager through its dedicated execution role and caches the credential for at most one minute. Track and rotate token expiry.

Verify `aimmta@forgedita.com` in SES, `us-east-2`. SES sandbox status is sufficient for owner-to-owner alerts once that address is verified. Sending to unverified applicants is deliberately not implemented and would require a separate mail-readiness decision.

## Build and validation

```powershell
npm ci --ignore-scripts
npm test
npm run build
npm run template
aws cloudformation validate-template --template-body file://template.json --profile forgedita --region us-east-2
```

SDK and build dependency versions are pinned in `package-lock.json`. Each build creates a fresh temporary artifact directory, bundles a CommonJS `index.js` for Node.js 24, and prints its path/size/SHA-256 as JSON. It never overwrites prior artifacts or starts a development server. Run local CloudFormation schema/security tooling before actual deployment; `validate-template` checks syntax/capabilities, not the full resource schema, IAM safety or WAF effectiveness.

## Deployment

Review `template.json` and validation evidence before running `./deploy.ps1 -Deploy`. It creates a new, isolated `forgedita-beta-intake` stack in `us-east-2`: private retained code-artifact bucket, dedicated execution roles, one Lambda, REST API, regional WAF with body/rate limits, Scheduler, retained encrypted dead-letter queue, logs and an alert metric/alarm. These services incur normal AWS charges, including WAF's standing charges. It does not change existing DNS, product roles, Cognito or account-wide API logging settings.

The first stack operation creates only the artifact bucket; the second references the uploaded content-hashed package and creates the runtime. **The supplied bootstrap procedure is for a fresh stack only.** Do not run it against an existing active runtime with an empty CodeKey: that condition would remove runtime resources. For updates, upload a new immutable package and update CodeKey directly; do not repeat the bootstrap phase. Retain the previous package key for rollback.

After deployment, verify the actual private GitHub record, pending/sent receipts and SES submission for one explicitly marked owner test. Test invalid input, CORS, duplicate retry and WAF/permission boundaries without flooding the endpoint. Confirm the firewall association, exact package identity and credential privacy before enabling the form. Then set the HTTPS endpoint and `enabled:true` in `assets/beta-config.js`, commit only the owned website changes and publish through the existing GitHub Pages workflow. Keep all existing beta links operational until the backend is ready.

## Operational limits

- GitHub repository/branch remains manual-review storage, not an account directory or permission source.
- Pending directory reads stop at a 900-entry safety threshold; investigate and drain pending alerts rather than silently truncating work.
- Store no credentials, confidential content or medical information in form fields. Michael owns retention and correction/removal requests, including Git history/backups.
- No automatic applicant verification, approval, invitation, account creation, license allocation or workspace provisioning.
- CORS and a honeypot are not authentication or a complete anti-bot solution. Server validation, WAF limits and API throttling are separate controls; review abuse metrics before expanding traffic.
- API/network timeout can leave receipt uncertain; the browser retains entered text and reuses its request reference. Do not ask a user to submit a second reference before checking the first.
