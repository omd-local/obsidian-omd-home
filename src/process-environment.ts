import { aiProviderEnvVar, type HostedApiProvider } from "./ai-provider.ts";

// Read named settings only. Never copy the parent environment and try to
// guess which unrelated variables might hold tokens or user identifiers.
const DESKTOP_VARIABLES = [
  "PATH", "HOME", "TMPDIR", "TMP", "TEMP", "LANG", "LANGUAGE", "LC_ALL", "LC_CTYPE", "LC_TIME", "TZ",
  "USERPROFILE", "SystemRoot", "SystemDrive", "WINDIR", "ComSpec", "PATHEXT", "APPDATA", "LOCALAPPDATA",
  "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)",
];

const TOOL_VARIABLES = [
  "CONDA_PREFIX", "VIRTUAL_ENV", "DEVELOPER_DIR", "HOMEBREW_NO_ANALYTICS", "HOMEBREW_NO_AUTO_UPDATE",
  "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "TESSDATA_PREFIX", "CUDA_VISIBLE_DEVICES",
  "OMD_CONFIG", "OMD_TOOL_PATH", "OMD_CACHE_DIR", "OMD_NETWORK_POLICY", "OMD_MAX_DOWNLOAD_MB",
  "OMD_OCR_LANGUAGE", "OMD_PREFERRED_LANGUAGES", "OMD_SPOKEN_LANGUAGE_MODE", "OMD_SPOKEN_LANGUAGE_HINT",
  "OMD_POLISH_MODEL", "OMD_POLISH_TIMEOUT", "OMD_POLISH_MD_TIMEOUT", "OMD_OLLAMA_KEEP_ALIVE",
  "OMD_WHISPER_BACKEND", "OMD_FASTER_WHISPER_DEVICE", "OMD_FASTER_WHISPER_COMPUTE_TYPE",
  "HF_HOME", "HF_HUB_CACHE", "HUGGINGFACE_HUB_CACHE", "HF_HUB_OFFLINE", "HF_HUB_DISABLE_TELEMETRY",
  "TRANSFORMERS_CACHE", "TRANSFORMERS_OFFLINE", "DO_NOT_TRACK",
];

const NETWORK_VARIABLES = [
  "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "all_proxy", "no_proxy",
  "SSL_CERT_FILE", "SSL_CERT_DIR", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE",
];

function copySettings(env: NodeJS.ProcessEnv, names: string[]): void {
  for (const name of names) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
}

export function desktopProcessEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  copySettings(env, DESKTOP_VARIABLES);
  return env;
}

export function omdProcessEnvironment(network: boolean, provider?: HostedApiProvider): NodeJS.ProcessEnv {
  const env = desktopProcessEnvironment();
  copySettings(env, TOOL_VARIABLES);
  // The launcher and bridge exchange UTF-8 JSON over pipes regardless of locale.
  env.PYTHONIOENCODING = "utf-8";
  if (network) copySettings(env, NETWORK_VARIABLES);
  if (provider) copySettings(env, [aiProviderEnvVar(provider)]);
  return env;
}
