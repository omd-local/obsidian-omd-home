export interface CalendarHelperBuildInfo {
  plugin_version: string;
  source_commit: string;
  workflow_source_commit: string;
  workflow_run_url: string;
  protocol_version: 3;
  minimum_macos_version: "14.0";
  architectures: ["arm64", "x86_64"];
  signing: "ad-hoc";
  notarized: false;
  executable_sha256: string;
  qa_kit_source_commit: string;
  qa_kit_file_sha256: Record<string, string>;
  source_file_sha256: Record<string, string>;
}

export interface PackageCalendarHelperOptions {
  sourceDir: string;
  sourceCommit: string;
  binaryPath: string;
  outputDir: string;
  environment?: Record<string, string | undefined>;
}

export function validateSourceIdentity(sourceDir: string, expectedCommit: string): string;
export function packageHelper(options: PackageCalendarHelperOptions): CalendarHelperBuildInfo;
export function buildAndPackage(sourceDir: string, expectedCommit: string, outputDir: string): CalendarHelperBuildInfo;
