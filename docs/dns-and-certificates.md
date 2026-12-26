---
title: DNS and certificates
nav_order: 4
---

# DNS and certificates

Every site needs a certificate for its hostname, and a DNS record that points the hostname at CloudFront. How much of this is automatic depends on where your DNS is hosted.

| Your situation | What to do |
| --- | --- |
| DNS in Route 53, in the same AWS account | Nothing. The certificate and the records are created for you |
| DNS in Route 53, but you want to choose the zone | [Pass the hosted zone](#choose-the-hosted-zone) |
| DNS at another provider | [Set `externalDns`](#dns-hosted-outside-route-53), and add two records yourself |
| Certificate needed before the site exists | [Create the certificate separately](#create-the-certificate-separately) |
| Site in a Region other than `us-east-1` | [Bring your own certificate](#deploy-to-another-region) |

Each certificate covers exactly one hostname. Wildcard certificates aren't supported.

## Choose the hosted zone

By default, the package looks up the public hosted zone that's named after `secondLevelDomain`. Pass `hostedZone` if there's more than one zone with that name, or if you don't want CDK to look it up:

```ts
import * as cdk from "aws-cdk-lib";
import * as route53 from "aws-cdk-lib/aws-route53";
import { StaticSite } from "@asdi/aws-infra";

const app = new cdk.App();
const stack = new cdk.Stack(app, "site", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
});

new StaticSite(stack, "Site", {
  secondLevelDomain: "example.com",
  subDomain: "www",
  hostedZone: route53.HostedZone.fromHostedZoneAttributes(stack, "Zone", {
    hostedZoneId: "Z0123456789ABCDEFGHIJ",
    zoneName: "example.com",
  }),
});
```

## DNS hosted outside Route 53

Use this for providers such as Cloudflare or Namecheap. You add two records at your provider: one that proves you own the domain, and one that points it at CloudFront.

1. Replace the contents of `infra/static-website.ts` with this code. It sets `externalDns: true`, and prints the CloudFront address that you need in the last step:

   ```ts
   import * as cdk from "aws-cdk-lib";
   import { StaticSiteStack } from "@asdi/aws-infra";

   const app = new cdk.App();

   const site = new StaticSiteStack(app, "site", {
     env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
     secondLevelDomain: "example.com",
     subDomain: "www",
     externalDns: true,
   });

   new cdk.CfnOutput(site, "DistributionDomain", {
     value: site.staticSite.distribution.distributionDomainName,
   });
   ```

2. Start the deployment, and leave it running. It waits until you finish the next step:

   ```bash
   npx cdk deploy site
   ```

3. In the AWS Certificate Manager console, in the `us-east-1` Region, open the certificate for your hostname. Copy its CNAME name and value into a new CNAME record at your DNS provider. The deployment continues when AWS finds the record.

   You have 72 hours to add it. Don't delete the record afterwards, because AWS checks it again each time it renews the certificate.

4. When the deployment finishes, copy the `DistributionDomain` value that it prints, and create a second CNAME record:

   ```text
   www.example.com  CNAME  d111111abcdef8.cloudfront.net
   ```

   Point the record straight at CloudFront, without another proxy or CDN in between. On Cloudflare, set the record to **DNS only**.

To upload your files, continue with [Publish your site](getting-started.md#5-publish-your-site).

The certificate's ARN is also saved in Parameter Store, at `/external-dns/certifications/www.example.com`. To save it under another path, set `parameterPrefix`.

## Create the certificate separately

`SiteCertificate` creates a certificate without a site. Use it to finish DNS validation ahead of time, so that the site deployment doesn't have to wait.

It saves the certificate's ARN in Parameter Store under the hostname. In another stack, `SiteCertificate.fromDomain` finds the certificate again:

```ts
import * as cdk from "aws-cdk-lib";
import { SiteCertificate, StaticSite } from "@asdi/aws-infra";

const app = new cdk.App();
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" };
const parameterPrefix = "/myapp/certificates";

const certificateStack = new cdk.Stack(app, "certificate", { env });
new SiteCertificate(certificateStack, "Certificate", {
  secondLevelDomain: "example.com",
  subDomain: "www",
  parameterPrefix,
});

const siteStack = new cdk.Stack(app, "site", { env });
siteStack.addDependency(certificateStack); // the ARN must be saved first
new StaticSite(siteStack, "Site", {
  secondLevelDomain: "example.com",
  subDomain: "www",
  externalDns: true,
  certificate: SiteCertificate.fromDomain(
    siteStack,
    "Certificate",
    "www.example.com",
    { parameterPrefix },
  ),
});
```

How the certificate is validated depends on your DNS:

- **At another provider:** Run `npx cdk deploy certificate`, and add the CNAME record that the AWS Certificate Manager console shows for the certificate.
- **In Route 53:** Pass `hostedZone` to `SiteCertificate`, and it's validated automatically. Leave out `externalDns: true`, so that the site's DNS records are created for you as well.

{: .warning }
Always set `parameterPrefix` on `SiteCertificate` when the site uses `externalDns: true`. The site saves the ARN as well, so if both use the default prefix, the site fails to deploy because the parameter already exists.

## Deploy to another Region

CloudFront only accepts certificates from `us-east-1`. To put the site's stack in another Region, create the certificate in `us-east-1` first, and pass its ARN:

```ts
import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import { StaticSite } from "@asdi/aws-infra";

const app = new cdk.App();
const stack = new cdk.Stack(app, "site", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "eu-central-1" },
});

new StaticSite(stack, "Site", {
  secondLevelDomain: "example.com",
  subDomain: "www",
  certificate: acm.Certificate.fromCertificateArn(
    stack,
    "Certificate",
    "arn:aws:acm:us-east-1:123456789012:certificate/11112222-3333-4444-5555-666677778888",
  ),
});
```

`SiteCertificate.fromDomain` doesn't work here, because it only searches the Region of the stack that calls it.
