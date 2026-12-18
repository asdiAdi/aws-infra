import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";

/** Default SSM Parameter Store prefix for certificate ARNs. */
export const DEFAULT_CERTIFICATE_PARAMETER_PREFIX =
  "/external-dns/certifications";

/**
 * Returns the deterministic SSM Parameter Store name used to store the
 * certificate ARN for an exact hostname.
 *
 * @example
 * ```ts
 * certificateParameterName("www.example.com", "/myapp/certificates");
 * // "/myapp/certificates/www.example.com"
 * ```
 */
export function certificateParameterName(
  domainName: string,
  parameterPrefix = DEFAULT_CERTIFICATE_PARAMETER_PREFIX,
): string {
  return `${parameterPrefix}/${domainName}`;
}

export interface CertificateDomain {
  /** Subdomain label, e.g. `"www"`. */
  subDomain: string;
  /** Apex domain, e.g. `"example.com"`. */
  secondLevelDomain: string;
}

function resolveDomainName(domain: string | CertificateDomain): string {
  return typeof domain === "string"
    ? domain
    : `${domain.subDomain}.${domain.secondLevelDomain}`;
}

/**
 * Stores a certificate ARN in SSM Parameter Store under its exact hostname so
 * it can be found later with {@link SiteCertificate.fromDomain}.
 */
export function registerCertificateParameter(
  scope: Construct,
  domainName: string,
  certificateArn: string,
  parameterPrefix = DEFAULT_CERTIFICATE_PARAMETER_PREFIX,
  id = "CertificateArnParameter",
): ssm.StringParameter {
  return new ssm.StringParameter(scope, id, {
    parameterName: certificateParameterName(domainName, parameterPrefix),
    description: `ACM certificate ARN for ${domainName}`,
    stringValue: certificateArn,
    tier: ssm.ParameterTier.STANDARD,
  });
}

/**
 * Options for looking up a certificate ARN saved in SSM Parameter Store.
 */
export interface CertificateLookupOptions {
  /**
   * SSM Parameter Store prefix under which certificate ARNs are saved.
   *
   * Must match the `parameterPrefix` used when the certificate was created.
   *
   * @default "/external-dns/certifications"
   */
  parameterPrefix?: string;
}

/**
 * Input properties for {@link SiteCertificate}.
 */
export interface SiteCertificateProps {
  /**
   * Subdomain label prepended to {@link SiteCertificateProps.secondLevelDomain}.
   *
   * @example `"www"`, `"app"`, `"docs"`
   */
  subDomain: string;
  /**
   * Apex domain, e.g. `"example.com"`.
   */
  secondLevelDomain: string;
  /**
   * Route53 hosted zone used to create DNS validation records automatically.
   *
   * When omitted, the certificate is created with DNS validation but the
   * validation CNAME must be added manually at your DNS provider. The stack
   * waits until validation completes.
   */
  hostedZone?: route53.IHostedZone;
  /**
   * SSM Parameter Store prefix under which the certificate ARN is saved.
   *
   * @default "/external-dns/certifications"
   */
  parameterPrefix?: string;
}

/**
 * Creates an ACM certificate for an exact hostname and saves its ARN in SSM
 * Parameter Store under `<parameterPrefix>/<hostname>`.
 *
 * Look it up later by hostname with {@link SiteCertificate.fromDomain}:
 *
 * ```ts
 * const certificate = new SiteCertificate(this, "Cert", {
 *   secondLevelDomain: "example.com",
 *   subDomain: "www",
 *   hostedZone, // omit when DNS is managed outside Route53
 *   parameterPrefix: "/myapp/certificates",
 * });
 *
 * const lookedUp = SiteCertificate.fromDomain(
 *   this,
 *   "SiteCert",
 *   "www.example.com",
 *   { parameterPrefix: "/myapp/certificates" },
 * );
 * ```
 *
 * Wildcard certificates are intentionally not supported.
 */
export class SiteCertificate extends Construct {
  /** Fully qualified hostname the certificate covers. */
  public readonly domainName: string;
  /** The ACM certificate. */
  public readonly certificate: acm.ICertificate;
  /** ARN of {@link SiteCertificate.certificate}. */
  public readonly certificateArn: string;
  /** SSM Parameter Store prefix where the ARN is saved. */
  public readonly parameterPrefix: string;
  /** SSM Parameter Store name where the ARN is saved. */
  public readonly parameterName: string;

  /**
   * Returns the certificate ARN stored for an exact hostname.
   *
   * The value is resolved by CloudFormation at deploy time. The consuming
   * stack must be in the same account and region as the stack that created
   * the certificate (usually `us-east-1` for CloudFront).
   */
  static certificateArnFromDomain(
    scope: Construct,
    domain: string | CertificateDomain,
    options: CertificateLookupOptions,
  ): string {
    const domainName = resolveDomainName(domain);
    return ssm.StringParameter.valueForStringParameter(
      scope,
      certificateParameterName(domainName, options.parameterPrefix),
    );
  }

  /**
   * Looks up a previously registered certificate by exact hostname.
   *
   * @example
   * ```ts
   * const certificate = SiteCertificate.fromDomain(
   *   this,
   *   "SiteCertificate",
   *   "www.example.com",
   *   { parameterPrefix: "/myapp/certificates" },
   * );
   * ```
   */
  static fromDomain(
    scope: Construct,
    id: string,
    domain: string | CertificateDomain,
    options: CertificateLookupOptions,
  ): acm.ICertificate {
    const arn = SiteCertificate.certificateArnFromDomain(scope, domain, options);
    return acm.Certificate.fromCertificateArn(scope, id, arn);
  }

  constructor(scope: Construct, id: string, props: SiteCertificateProps) {
    super(scope, id);

    this.domainName = `${props.subDomain}.${props.secondLevelDomain}`;
    this.parameterPrefix =
      props.parameterPrefix ?? DEFAULT_CERTIFICATE_PARAMETER_PREFIX;
    this.parameterName = certificateParameterName(
      this.domainName,
      this.parameterPrefix,
    );

    const validation = props.hostedZone
      ? acm.CertificateValidation.fromDns(props.hostedZone)
      : acm.CertificateValidation.fromDns();

    const certificate = new acm.Certificate(this, "Resource", {
      domainName: this.domainName,
      validation,
    });
    this.certificate = certificate;
    this.certificateArn = certificate.certificateArn;

    registerCertificateParameter(
      this,
      this.domainName,
      certificate.certificateArn,
      this.parameterPrefix,
    );
  }
}
