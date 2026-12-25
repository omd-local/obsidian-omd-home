export interface CompanionManifest {
  schema_version: 1;
  companion_version: "1.0.0";
  helper_protocol_version: 3;
  calendar_safety_contract: 1;
  helper_sha256: string;
  source_commit: string;
  minimum_macos_version: "14.0";
  architectures: ["arm64", "x86_64"];
}

export interface CompanionBuildInfo extends CompanionManifest {
  workflow_source_commit: string;
  workflow_run_url?: string;
  helper_signing: "ad-hoc";
  installer_signing: "unsigned";
  notarized: false;
}

export interface PackageCompanionOptions {
  sourceDir: string;
  sourceCommit: string;
  binaryPath: string;
  outputDir: string;
  environment?: Record<string, string | undefined>;
  run?: (command: string, args: string[]) => string;
}

export function validateCompanionBinary(binaryPath: string, run?: (command: string, args: string[]) => string): void;
export function packageCompanion(options: PackageCompanionOptions): CompanionBuildInfo;
