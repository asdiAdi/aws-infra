# @asdi/aws-infra

Reusable AWS CDK constructs for deployments.

## Install

```bash
npm install @asdi/aws-infra
npm i -g @asdi/aws-infra   # provides the `asdi` command
```

## Quickstart

From your website project root:

```bash
asdi init
asdi add static-website
asdi add sync
```

- `init` creates `cdk.json` (`{ "app": "npx tsx infra/index.ts" }`) and installs `@asdi/aws-infra`, `aws-cdk-lib`, `tsx`.
- `add static-website` copies `infra/static-website.ts` starter stack.
- `add sync` copies `.github/workflows/sync.yml` deploy workflow.

Then:

```bash
npx cdk synth
npx cdk diff
npx cdk deploy
```

### CLI reference

```bash
asdi <command>

Commands:
  list          List templates, workflows and tools.
  init          Scaffold cdk.json and install dependencies.
  add <name>    Add a template or workflow by name.
  param <push|pull|delete> [options]  Sync .env files with SSM Parameter Store.
  help          Show help.
```

Examples:

```bash
asdi list
asdi init
asdi add static-website
asdi add sync --force
asdi param push --file .env
asdi param pull --prefix /myapp --file .env --overwrite
```

## Certificates

Certificates are created for **exact hostnames** only — wildcards are not
supported. Each created certificate's ARN is saved in SSM Parameter Store at
`<parameterPrefix>/<hostname>`. `parameterPrefix` is optional and defaults to
`/external-dns/certifications` (so `www.example.com` is saved at
`/external-dns/certifications/www.example.com`). Override it on
`SiteCertificate`, `StaticSite`, or `StaticSiteStack` when needed. Route53
sites do not use SSM.

### Automatic

```ts
new StaticSiteStack(app, "site", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
  secondLevelDomain: "example.com",
  subDomain: "www",
});
```

The certificate and validation DNS record are created automatically.

### Create and look up separately

```ts
import { SiteCertificate } from "@asdi/aws-infra";

// Create the certificate and save its ARN under the hostname.
const cert = new SiteCertificate(stack, "Cert", {
  secondLevelDomain: "example.com",
  subDomain: "www",
  hostedZone, // omit for manual DNS validation at an external provider
  parameterPrefix: "/myapp/certificates",
});

// Later, in another stack, find it by hostname. Pass the same prefix used
// when creating the certificate.
const certificate = SiteCertificate.fromDomain(
  stack,
  "SiteCert",
  "www.example.com",
  { parameterPrefix: "/myapp/certificates" },
);
```

`SiteCertificate` and `StaticSite` must be deployed to `us-east-1` for
CloudFront certificates. `fromDomain` resolves the saved ARN at deploy time
from the same account and region.

### External DNS

When authoritative DNS is hosted elsewhere, pass `externalDns: true` (and no
`certificate`) to `StaticSite` / `StaticSiteStack`:

```ts
const site = new StaticSiteStack(app, "site", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
  secondLevelDomain: "example.com",
  subDomain: "www",
  externalDns: true,
  // parameterPrefix defaults to "/external-dns/certifications"
});
```

1. Run `npx cdk deploy`. It creates the ACM certificate and waits for DNS
   validation.
2. In the AWS ACM console,
   find the validation CNAME for the hostname and add it at your DNS provider.
   Keep that record in place for renewals.
3. Deployment finishes once ACM validates the certificate.
4. Create a CNAME at your DNS provider pointing the site hostname at the
   CloudFront distribution domain:

```text
www.example.com  CNAME  dxxxx.cloudfront.net
```

Keep the record direct so CloudFront serves TLS with the ACM certificate; do
not put another CDN or proxy in front of CloudFront.

You can still pass a pre-created `certificate` to `StaticSite` if you want to
manage the ACM certificate yourself.

## SSM Parameter Store

One `.env` holds multiple SSM prefixes:

```bash
# path: /myapp/prod
# string
A=42
# secret
C=23
# path: /myapp/shared
# list
E=1,2,3
```

- `push` reads `# path:` sections from the file.
- `pull --prefix /myapp` recursively downloads everything under `/myapp`
  into `# path:` sections.
- `delete --prefix /myapp/prod` deletes everything under that prefix.

Tools (`tools/param`):

```bash
asdi param push --file .env
npx asdi param push --file .env
```

Background:

## Useful commands (this repo)

- `npm run build`
- `npm run typecheck`
- `npm run test`
- `npx cdk synth`
- `npm run pack:dry`
