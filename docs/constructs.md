---
title: Constructs
nav_order: 6
---

# Constructs

Import everything from `@asdi/aws-infra`.

| Construct | Stack | Creates |
| --- | --- | --- |
| [`StaticSite`](#staticsite) | `StaticSiteStack` | A static website |
| [`SiteCertificate`](#sitecertificate) | None | A certificate that other stacks can look up |
| [`GithubDeploy`](#githubdeploy) | `GithubDeployStack` | An IAM role for GitHub Actions |

Each stack class puts the construct of the same name in a stack of its own. It takes the same props, plus the standard [`StackProps`](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.StackProps.html) such as `env`. Use the construct itself when you want to add it to a stack that you already have.

## StaticSite

Hosts a static website at `<subDomain>.<secondLevelDomain>`.

```ts
import * as cdk from "aws-cdk-lib";
import { StaticSite } from "@asdi/aws-infra";

const app = new cdk.App();
const stack = new cdk.Stack(app, "web", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
});

const site = new StaticSite(stack, "Site", {
  secondLevelDomain: "example.com",
  subDomain: "www",
});
```

With `StaticSiteStack`, the construct is available as the `staticSite` property of the stack.

### StaticSite props

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `secondLevelDomain` | `string` | Required | Your domain, such as `example.com`. Also the name of the Route 53 hosted zone to look up |
| `subDomain` | `string` | Required | The part in front of the domain, such as `www` |
| `spaFallback` | `boolean` | Off | Serve `index.html` for paths that don't exist. See [Single-page apps](#single-page-apps) |
| `hostedZone` | `route53.IHostedZone` | Looked up | Hosted zone for the DNS records. Can't be combined with `externalDns: true` |
| `certificate` | `acm.ICertificate` | Created | Certificate to use. It must be in `us-east-1` and cover the site's hostname |
| `externalDns` | `boolean` | `false` | Set to `true` if your DNS isn't in Route 53. No hosted zone is looked up, and no DNS records are created |
| `parameterPrefix` | `string` | `/external-dns/certifications` | Parameter Store path for the certificate's ARN. Only allowed with `externalDns: true` |

For complete examples of the last four, see [DNS and certificates](dns-and-certificates.md).

### StaticSite read-only properties

| Name | Type | Description |
| --- | --- | --- |
| `domainName` | `string` | The site's hostname, such as `www.example.com` |
| `bucket` | `s3.Bucket` | The bucket that holds your files |
| `distribution` | `cloudfront.Distribution` | The CloudFront distribution in front of the bucket |
| `certificate` | `acm.ICertificate` | The certificate in use |
| `managedPolicy` | `iam.ManagedPolicy` | Permission to publish this site: change the files in the bucket, and clear the cache of the distribution. Pass it to [`GithubDeploy`](#githubdeploy) |
| `hostedZone` | `route53.IHostedZone` | The hosted zone in use. `undefined` with `externalDns: true` |
| `aRecord`, `aaaaRecord` | `route53.ARecord`, `route53.AaaaRecord` | The DNS records for IPv4 and IPv6. `undefined` with `externalDns: true` |

### What it creates

| Resource | Settings |
| --- | --- |
| S3 bucket | Named after the hostname. Private, encrypted, and only reachable over TLS. Deleted together with its files when you delete the stack |
| CloudFront distribution | Redirects HTTP to HTTPS and requires TLS 1.2 or later. Supports HTTP/2, HTTP/3, and IPv6. Compresses files, and uses price class 200 |
| Certificate | Covers the hostname only, and is validated through DNS. Not created if you pass `certificate` |
| DNS records | `A` and `AAAA` alias records in Route 53. Not created with `externalDns: true` |
| IAM policy | Named `<hostname>-SyncPolicy`. Allows publishing to this bucket and distribution only |
| Parameter | The certificate's ARN, saved at `<parameterPrefix>/<hostname>`. Only created with `externalDns: true` |

{: .warning }
Changing `subDomain` or `secondLevelDomain` replaces the bucket. CloudFormation creates a new, empty bucket, and deletes the old one with all its files. Publish the site again after a change like this.

### Single-page apps

In a single-page app, a path such as `/settings` exists only in the browser. There's no file for it in the bucket, so opening the link directly returns an error. To serve `index.html` for these paths, turn on `spaFallback`:

```ts
new StaticSite(stack, "Site", {
  secondLevelDomain: "example.com",
  subDomain: "www",
  spaFallback: true,
});
```

This applies to every missing file. A broken link to an image also returns `index.html` with status 200, not an error.

## SiteCertificate

Creates a certificate for one hostname, and saves its ARN in Parameter Store at `<parameterPrefix>/<hostname>`. See [Create the certificate separately](dns-and-certificates.md#create-the-certificate-separately) for a complete example.

```ts
new SiteCertificate(stack, "Certificate", {
  secondLevelDomain: "example.com",
  subDomain: "www",
  parameterPrefix: "/myapp/certificates",
});
```

Create it in `us-east-1` if you want to use it with CloudFront.

### SiteCertificate props

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `secondLevelDomain` | `string` | Required | Your domain, such as `example.com` |
| `subDomain` | `string` | Required | The part in front of the domain, such as `www` |
| `hostedZone` | `route53.IHostedZone` | None | Hosted zone to validate the certificate in. Without it, you add the validation record at your DNS provider, and the deployment waits for it |
| `parameterPrefix` | `string` | `/external-dns/certifications` | Parameter Store path for the certificate's ARN |

### SiteCertificate read-only properties

| Name | Type | Description |
| --- | --- | --- |
| `domainName` | `string` | The hostname that the certificate covers |
| `certificate` | `acm.ICertificate` | The certificate |
| `certificateArn` | `string` | The certificate's ARN |
| `parameterPrefix` | `string` | The Parameter Store path in use |
| `parameterName` | `string` | The full name of the parameter that holds the ARN |

### Look up a certificate

| Method | Returns |
| --- | --- |
| `SiteCertificate.fromDomain(scope, id, domain, options)` | The certificate, as `acm.ICertificate` |
| `SiteCertificate.certificateArnFromDomain(scope, domain, options)` | The certificate's ARN, as `string` |

- `domain` is a hostname such as `"www.example.com"`, or an object with `subDomain` and `secondLevelDomain`.
- `options` is required. Set `parameterPrefix` to the value that you used to create the certificate, or pass `{}` if you used the default.

CloudFormation reads the ARN when you deploy. The certificate must already exist, in the same account and Region as the stack that looks it up.

### Helpers

These are the building blocks that `SiteCertificate` uses. You only need them to save or find an ARN yourself.

| Export | Description |
| --- | --- |
| `DEFAULT_CERTIFICATE_PARAMETER_PREFIX` | The default path, `/external-dns/certifications` |
| `certificateParameterName(domainName, parameterPrefix?)` | Returns the parameter name for a hostname |
| `registerCertificateParameter(scope, domainName, certificateArn, parameterPrefix?, id?)` | Saves the ARN of an existing certificate, and returns the `ssm.StringParameter` |

## GithubDeploy

Creates an IAM role that one GitHub repository can use from GitHub Actions. For the complete setup, see [Deploy from GitHub Actions](github-actions.md).

```ts
const deploy = new GithubDeploy(stack, "Deploy", {
  roleName: "MyAppGithubDeploy",
  github: {
    owner: "my-org",
    ownerId: "123456",
    repo: "my-app",
    repoId: "789012",
    branch: "main",
  },
  managedPolicies: [site.managedPolicy],
});
```

The role is available as the `role` property, on both the construct and `GithubDeployStack`. Its type is `iam.Role`.

Two things must exist in the AWS account before you deploy. [Prepare your AWS account](github-actions.md#1-prepare-your-aws-account) shows how to create them:

- The IAM identity provider for `token.actions.githubusercontent.com`
- A managed policy named `GithubCdkDeploy`, which is attached to every role

The role works in standard AWS Regions, but not in AWS GovCloud (US) or the China Regions.

### GithubDeploy props

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `roleName` | `string` | Required | Name of the IAM role. Must be unique in the account |
| `github` | `GithubRepoIdentity` | Required | The [repository that can use the role](#repository-settings) |
| `managedPolicies` | `iam.IManagedPolicy[]` | `[]` | Policies to attach in addition to `GithubCdkDeploy` |
| `ssmParameterPrefixes` | `string[]` | `[]` | Parameter Store paths that the role can read, such as `/myapp/prod`, in the Region of the stack. Includes nested paths |
| `inlinePolicyStatements` | `iam.PolicyStatement[]` | `[]` | Any other permissions. For example, `kms:Decrypt` to read secrets that are encrypted with your own KMS key |
| `maxSessionDuration` | `cdk.Duration` | 2 hours | The longest session that a workflow can request |

### Repository settings

The `github` prop has these fields. All of them are strings, including the IDs.

| Name | Required | Description |
| --- | --- | --- |
| `owner` | Yes | The organization or user that owns the repository |
| `ownerId` | Yes | The owner's numeric ID |
| `repo` | Yes | The repository name, without the owner |
| `repoId` | Yes | The repository's numeric ID |
| `branch` | Yes | The branch that can use the role, such as `main`. Ignored if you set `environment` |
| `environment` | No | The GitHub environment that can use the role, instead of a branch |

To find both IDs, run `gh api repos/my-org/my-app --jq '{ownerId: .owner.id, repoId: .id}'`.

### Who can use the role

GitHub describes each workflow run in the `sub` claim of its token. The role accepts these values only, so other branches and pull requests can't use it:

| Setting | Accepted `sub` claims |
| --- | --- |
| `branch: "main"` | `repo:my-org/my-app:ref:refs/heads/main`<br>`repo:my-org@123456/my-app@789012:ref:refs/heads/main` |
| `environment: "prod"` | `repo:my-org/my-app:environment:prod`<br>`repo:my-org@123456/my-app@789012:environment:prod` |

There are two forms because GitHub [added the numeric IDs](https://docs.github.com/en/actions/reference/security/oidc) for repositories created after July 15, 2026. Older repositories keep the short form unless they opt in.

## Types

The package also exports these TypeScript types:

| Type | Describes |
| --- | --- |
| `StaticSiteConstructProps`, `StaticSiteStackProps` | The props of `StaticSite` and `StaticSiteStack` |
| `StaticSiteRoute53Props`, `StaticSiteExternalDnsProps` | The two forms of `StaticSiteConstructProps`: without and with `externalDns: true` |
| `SiteCertificateProps` | The props of `SiteCertificate` |
| `CertificateDomain`, `CertificateLookupOptions` | The `domain` object and the `options` for looking up a certificate |
| `GithubDeployProps`, `GithubDeployStackProps` | The props of `GithubDeploy` and `GithubDeployStack` |
| `GithubRepoIdentity` | The `github` prop |
